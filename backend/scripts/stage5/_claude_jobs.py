"""Claude-only reads for the decision checker (2026-12-21, D83: "only use Claude models"; design
.planning/research/bill-reader-calibration/claude-only-design-2026-12-21/CLAUDE-ONLY-DESIGN.md section 1).

Every read here is a wave.py job (`claude -p`, tool Write only, so the agent can read nothing but its prompt) whose
reply is one JSON object; this module writes the prompts and reads the replies from <wave out>/<job>.result.json.
Nothing here calls a network or imports _openrouter.

Two kinds of read, named by identity (_panel.identity):
  anthropic/claude-sonnet-5-5   (the run's Sonnet: _models.py) blind: reader 1's prompt (or reader 2's, re-ordered), its output section replaced by
                                "reply with the JSON object"; the answer only.
  method/question-list@opus     the fact-question method: the bill section of reader 1's prompt, answered as fact
                                questions by Opus, then the method's fixed rung table maps the answers to a rung, to
                                no-rung or to hold. The method is NOT in this repo: it is gun-policy specific and lives in
                                its research folder (question-list-2026-12-20: render.py, rung_table.py,
                                questionnaire.json, answer-prompt-template.md, background-facts.md). The checker
                                references that folder by path and pins the sha256 of its files when it writes the
                                prompts; a changed file holds the bill (method_changed).
"""
import hashlib, importlib.util, json, os, re
import _models

OUTPUT = ('## Your output\n\nReply with only the JSON object below, filled in, and nothing else: no file to write, no text '
          'before or after it.\n\n```json\n{"bill": "<the bill id>", "answer": "<one of the values above>", "quote": "<one '
          'sentence copied from the text>", "rulings": ["<ruling id>"], "reasoning": "<one or two sentences: the act that '
          'decided your answer, and why that rung or none>"}\n```\n\n`answer` is exactly one of the values above. `rulings` '
          'lists the ids of the rulings you applied (`[]` for none).\n')
METHOD_FILES = ('render.py', 'rung_table.py', 'questionnaire.json', 'answer-prompt-template.md', 'background-facts.md')
METHOD_NEEDS = ('render.py', 'rung_table.py')
sha = lambda s: hashlib.sha256(s.encode() if isinstance(s, str) else s).hexdigest()


def slug(ident):
    """A file-name form of an identity: 'method/question-list@opus' -> 'method__question-list_at_opus'."""
    return ident.replace('/', '__').replace('@', '_at_')


def blind_prompt(reader_md):
    """Reader 1's (or 2's) prompt with its output section ("## Your output" to the end) replaced: reply with the JSON
    object. The same blindness and scrub as the reader's; the readers' answers are never in it."""
    i = reader_md.find('## Your output')
    if i < 0: raise ValueError('the reader prompt has no "## Your output" section')
    return reader_md[:i] + OUTPUT


def json_in(text):
    """The JSON object in a reply (a ```json block, or the outermost braces), or None."""
    text = text or ''
    m = re.search(r'```(?:json)?\s*(\{.*\})\s*```', text, re.S)
    for s in ([m.group(1)] if m else []) + [text]:
        try: d = json.loads(s)
        except ValueError:
            k = re.search(r'\{.*\}', s, re.S)
            try: d = json.loads(k.group(0)) if k else None
            except ValueError: d = None
        if isinstance(d, dict): return d
    return None


def wave_result(out_dir, job):
    """(reply text, tokens, models) of one wave.py job: models = {canonical Claude model (unknown names kept as written):
    output tokens} from its modelUsage. (None, 0, {}) when it has not run or did not succeed."""
    import _panel
    f = os.path.join(out_dir, f'{job}.result.json')
    try: r = json.load(open(f))
    except (OSError, ValueError): return None, 0, {}
    u = r.get('usage') or {}
    tokens = sum(int(u.get(k) or 0) for k in ('input_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens', 'output_tokens'))
    models = {}   # canonical model -> output tokens (two spellings of one model add up)
    for m, u in (r.get('modelUsage') or {}).items():
        k = _panel.claude_model(m) or m
        models[k] = models.get(k, 0) + int((u or {}).get('outputTokens') or 0) if isinstance(u, dict) else models.get(k, 0)
    if r.get('is_error') is not False: return None, tokens, models
    return r.get('result') or '', tokens, models


SIDE_MODELS = (_models.HAIKU,)   # may appear beside the answering model: Claude Code's tool summariser (D91e)


def model_check(models, want):
    """None when `want` (a wave model name or a Claude id) answered: it is in modelUsage ({model: output tokens}) with
    the most output tokens, and nothing but Haiku appears beside it (D89 item 6, D91e); else why."""
    import _panel
    w = _panel.claude_model(want)
    if not models: return 'the result names no model (modelUsage): who answered cannot be checked'
    if w not in models: return f'answered by {", ".join(sorted(models))}, not {w}'
    other = sorted(m for m in models if m != w and m not in SIDE_MODELS)
    if other: return f'{", ".join(other)} also answered beside {w}'
    if any(models[m] >= models[w] for m in models if m != w): return f'{w} did not write most of the answer (output tokens {models})'
    return None


def judged_by(out_dir, job, want='opus'):
    """None when wave job `job` ran and was answered by `want` alone, else why (a judge that writes its own file)."""
    text, _, models = wave_result(out_dir, job)
    if text is None: return f'no wave result for {job}: who answered cannot be checked'
    return model_check(models, want)


def wave_reply(out_dir, job):
    """(reply text, tokens) of one wave.py job, or (None, 0) when it has not run or did not succeed."""
    text, tokens, _ = wave_result(out_dir, job)
    return text, tokens


def blind_answer(out_dir, job, ident, bill, rungs):
    """One blind read as {'answer', 'quote', 'rulings', 'reasoning', 'model', 'tokens', 'error'}: an answer outside the
    reader values, a reply for another bill, no reply or no JSON comes back with `answer` None and `error` set."""
    import bill_readers as br
    import _panel
    out = {'answer': None, 'quote': '', 'rulings': [], 'reasoning': '', 'model': ident, 'tokens': 0, 'error': None}
    text, out['tokens'], models = wave_result(out_dir, job)
    if text is None: out['error'] = f'no answer on file ({job}: run wave.py on the jobs file)'; return out
    try: why = model_check(models, _panel.wave_model(ident))
    except _panel.UnknownModel: why = f'{ident} is not a model of this run ({", ".join(_models.current().values())})'
    if why: out['error'] = why; return out
    d = json_in(text)
    if d is None: out['error'] = 'the reply holds no JSON object'; return out
    a = d.get('answer')
    if not isinstance(a, str) or not br.answer_ok(a, rungs): out['error'] = f'answer {a!r} is not a reader value'; return out
    if d.get('bill') not in (bill, None, ''): out['error'] = f'the reply is for {d.get("bill")!r}'; return out
    out.update({'answer': a, 'quote': str(d.get('quote') or ''), 'rulings': [str(x) for x in d.get('rulings') or []],
                'reasoning': str(d.get('reasoning') or '')})
    return out


# ---- the fact-question method (referenced, not copied: see the module header) ----

def method_files(mdir):
    """{file: sha256} of the method's files in mdir; ValueError when render.py or rung_table.py is missing."""
    missing = [f for f in METHOD_NEEDS if not os.path.exists(os.path.join(mdir, f))]
    if missing: raise ValueError(f'{mdir}: not a fact-question method folder ({", ".join(missing)} missing)')
    return {f: sha(open(os.path.join(mdir, f), 'rb').read()) for f in METHOD_FILES if os.path.exists(os.path.join(mdir, f))}


def method_tag(pinned):
    """8 hex digits naming one set of method files (their sha256s): part of every method job's name, so an answer
    made with other files is never read as this one's (D89 item 5)."""
    return sha(json.dumps(pinned or {}, sort_keys=True))[:8]


def job_name(prefix, ident, bill, prompt_text, pins=None):
    """A wave job's name: its identity, its bill, the sha256 of its prompt and, for a method, of the method's files."""
    import _panel
    i = _panel.identity(ident)
    return f'{prefix}-{slug(i)}-{bill}-{sha(prompt_text)[:8]}' + (f'-m{method_tag(pins)}' if i.startswith('method/') else '')


def method_changed(mdir, pinned):
    """Why the method's files differ from the sha256s pinned when the prompts were written, or None."""
    try: now = method_files(mdir)
    except ValueError as e: return str(e)
    diff = sorted(f for f in set(now) | set(pinned or {}) if now.get(f) != (pinned or {}).get(f))
    return f'the fact-question method changed since its prompts were written ({", ".join(diff)})' if diff else None


def _render(mdir):
    spec = importlib.util.spec_from_file_location('fact_method_render', os.path.join(mdir, 'render.py'))
    m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
    return m


def bill_texts(reader_md, texts, bill):
    """The method's inputs, from reader 1's prompt (as question-list-2026-12-20/build_texts.py step 2): <texts>/<bill>.txt
    = "## The bill" up to "## What to answer", less its heading, the official-title line and the "why it was sent"
    line (it names the ladder); <texts>/<bill>.title.txt = the official title. Unlike build_texts.py, a copy the
    builder cut stays cut (the reader saw the same). ValueError when the prompt has no bill section."""
    i, j = reader_md.find('\n## The bill\n'), reader_md.find('\n## What to answer')
    if i < 0 or j < i: raise ValueError('reader-1.md has no "## The bill" .. "## What to answer" section')
    sec = reader_md[i + 1:j]
    m = re.search(r"(?m)^- Official title, from the head of the bill's text: (.*)$", sec)
    lines = [l for l in sec.splitlines() if not l.startswith(('## The bill', '- Official title, from the head', '- Why it was sent to you:'))]
    sec = '\n'.join(lines).strip('\n') + '\n'
    sec = sec.replace("It is not the\nbill's text: never quote it as your sentence.", "It is not the\nbill's text.")
    os.makedirs(texts, exist_ok=True)
    open(os.path.join(texts, f'{bill}.txt'), 'w').write(sec)
    open(os.path.join(texts, f'{bill}.title.txt'), 'w').write(m.group(1) if m else '')


def method_prompt(mdir, texts, bill):
    return _render(mdir).prompt(texts, bill, 'frozen')


def method_answer(mdir, texts, out_dir, job, bill):
    """One fact-question read as {'answer', 'quote', 'rulings', 'reasoning', 'model', 'tokens', 'error', 'table'}: the
    method's quote check and rung table (render.score_answers, rung_table.decide). A table result of `hold` is a final
    read with `answer` None (the table could not settle it); no reply or no JSON is an `error`."""
    out = {'answer': None, 'quote': '', 'rulings': [], 'reasoning': '', 'model': 'method/question-list@opus', 'tokens': 0, 'error': None}
    text, out['tokens'], models = wave_result(out_dir, job)
    if text is None: out['error'] = f'no answer on file ({job}: run wave.py on the jobs file)'; return out
    why = model_check(models, 'opus')
    if why: out['error'] = why; return out
    d = json_in(text)
    if d is None or not isinstance(d.get('answers'), dict): out['error'] = 'the reply holds no answers object'; return out
    r = _render(mdir)
    used, audit = r.score_answers(d['answers'], r.haystack(texts, bill), r.questionnaire())
    t = r.load_table().decide(used)
    out['table'] = {'result': t['result'], 'fired': t.get('fired'), 'decisive': t.get('decisive'),
                    'quote_fail': sorted(q for q, v in audit.items() if v.get('why') == 'quote not in text')}
    out['reasoning'] = f'fact questions and the rung table: {t["result"]}. {t.get("why") or ""}'.strip()
    if t['result'] != 'hold': out['answer'] = t['result']
    return out
