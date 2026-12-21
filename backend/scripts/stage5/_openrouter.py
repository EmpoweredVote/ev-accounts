"""The decision checker's third model, gate G3 (spec 2026-12-16 §4.4): another vendor's model, through OpenRouter, reads
reader 1's prompt (same blindness, same scrub) and must give the readers' answer.

ask() sends one chat request: temperature 0, a fixed seed, a JSON schema for the answer. A reply is read even with prose
around the JSON object; an answer outside the reader values, a reply with no JSON, or an HTTP error after one retry
(429 and 5xx) comes back with `answer` None and `error` set: the checker holds the bill. Token use is read from the
response's `usage`. The key comes from OPENROUTER_API_KEY, else backend/.env; it is never printed or returned.
OPENROUTER_BASE_URL overrides the endpoint (check_tools.py points it at a local stand-in). Every ask() is refused
(Refused) unless EV_ALLOW_OPENROUTER=1 (D89: Chris stopped all outside spend).
"""
import json, os, re, sys, time, urllib.error, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir

BASE = 'https://openrouter.ai/api/v1'
MODEL, FALLBACK = 'qwen/qwen4-max', 'deepseek/deepseek-v4-pro'   # bake-off 2026-12-16; never an audit vendor (spec 2026-12-17)
MAX_TOKENS = 16000   # an uncapped reply makes OpenRouter reserve its whole cost: HTTP 402 on a $5 key (2026-12-16)
ENV_FILE = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '.env'))
OUTPUT = ('## Your output\n\nReply with only the JSON object below, filled in, and nothing else: no file to write, no text '
          'before or after it.\n\n```json\n{"bill": "<the bill id>", "answer": "<one of the values above>", "quote": "<one '
          'sentence copied from the text>", "rulings": ["<ruling id>"], "reasoning": "<one or two sentences: the act that '
          'decided your answer, and why that rung or none>"}\n```\n\n`answer` is exactly one of the values above. `rulings` '
          'lists the ids of the rulings you applied (`[]` for none).\n')
SCHEMA = {'name': 'bill_answer', 'strict': True, 'schema': {
    'type': 'object', 'additionalProperties': False, 'required': ['bill', 'answer', 'quote', 'rulings', 'reasoning'],
    'properties': {'bill': {'type': 'string'}, 'answer': {'type': 'string'}, 'quote': {'type': 'string'},
                   'rulings': {'type': 'array', 'items': {'type': 'string'}}, 'reasoning': {'type': 'string'}}}}


class NoKey(Exception):
    pass


class Refused(RuntimeError):
    """D83/D89: Chris stopped all outside spend; no call goes to OpenRouter unless EV_ALLOW_OPENROUTER=1."""


def allowed(environ=None):
    environ = os.environ if environ is None else environ
    if environ.get('EV_ALLOW_OPENROUTER') != '1':
        raise Refused('OpenRouter calls are off (Chris 2026-12-21, D83/D89): set EV_ALLOW_OPENROUTER=1 only on his say-so')


def key(env_file=ENV_FILE, environ=None):
    environ = os.environ if environ is None else environ
    if environ.get('OPENROUTER_API_KEY'): return environ['OPENROUTER_API_KEY']
    try:
        for ln in open(env_file):
            m = re.match(r'\s*OPENROUTER_API_KEY\s*=\s*(.*?)\s*$', ln)
            if m and m.group(1): return m.group(1).strip('\'"')
    except OSError: pass
    raise NoKey(f'no OPENROUTER_API_KEY in the environment or in {env_file} (a worktree copies backend/.env, byte-compared)')


def for_third(reader_md):
    """Reader 1's prompt with its output section ("## Your output" to the end) replaced: reply with the JSON object."""
    i = reader_md.find('## Your output')
    if i < 0: raise ValueError('the reader prompt has no "## Your output" section')
    return reader_md[:i] + OUTPUT


def _json_in(text):
    try: return json.loads(text)
    except ValueError: pass
    m = re.search(r'\{.*\}', text or '', re.S)
    if not m: return None
    try: return json.loads(m.group(0))
    except ValueError: return None


def ask(prompt, model, seed, api_key, base=None, bill=None, rungs=5, wait=5, timeout=600):
    allowed()   # before anything is built or sent
    import bill_readers as br
    base = (base or os.environ.get('OPENROUTER_BASE_URL') or BASE).rstrip('/')
    body = json.dumps({'model': model, 'temperature': 0, 'seed': seed, 'max_tokens': MAX_TOKENS, 'messages': [{'role': 'user', 'content': prompt}],
                       'response_format': {'type': 'json_schema', 'json_schema': SCHEMA}}).encode()
    out = {'answer': None, 'quote': '', 'rulings': [], 'reasoning': '', 'model': model, 'usage': {}, 'cost': None, 'error': None}
    for attempt in (1, 2):
        req = urllib.request.Request(f'{base}/chat/completions', data=body, method='POST',
                                     headers={'Authorization': f'Bearer {api_key}', 'Content-Type': 'application/json'})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r: resp = json.loads(r.read())
            break
        except urllib.error.HTTPError as e:
            if attempt == 1 and (e.code == 429 or e.code >= 500): time.sleep(wait); continue
            out['error'] = f'HTTP {e.code} from OpenRouter'; return out
        except (urllib.error.URLError, OSError, ValueError) as e:
            if attempt == 1: time.sleep(wait); continue
            out['error'] = f'no reply from OpenRouter ({type(e).__name__})'; return out
    out['model'] = resp.get('model') or model
    u = resp.get('usage') or {}
    out['usage'] = {k: u.get(k) for k in ('prompt_tokens', 'completion_tokens') if k in u}
    out['cost'] = u.get('cost')   # US dollars, as OpenRouter reports it; kept apart so token sums stay tokens
    # a router fallback to another model is not G3 (m7, fixed 2026-12-18); a dated or tagged id of the same model is
    if out['model'] != model and not out['model'].startswith((model + '-', model + ':')):
        out['error'] = f'answered by {out["model"]}, asked {model}'; return out
    try: content = resp['choices'][0]['message']['content']
    except (KeyError, IndexError, TypeError): out['error'] = 'the reply has no message'; return out
    if not isinstance(content, str) or not content.strip():
        fin = ((resp.get('choices') or [{}])[0] or {}).get('finish_reason')
        out['error'] = f'the reply has no text (finish reason {fin!r})'; return out
    d = _json_in(content)
    if not isinstance(d, dict): out['error'] = 'the reply holds no JSON object'; return out
    a = d.get('answer')
    if not isinstance(a, str) or not br.answer_ok(a, rungs): out['error'] = f'answer {a!r} is not a reader value'; return out
    if bill and d.get('bill') not in (bill, None, ''): out['error'] = f'the reply is for {d.get("bill")!r}'; return out
    out.update({'answer': a, 'quote': str(d.get('quote') or ''), 'rulings': [str(x) for x in d.get('rulings') or []],
                'reasoning': str(d.get('reasoning') or '')})
    return out
