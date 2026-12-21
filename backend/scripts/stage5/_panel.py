"""The panel (spec 2026-12-17, "proving the decision checker without Chris"): outside models read a bill's reader
prompt, then a judge reads every opinion twice, in opposite orders. Used by the audit of applied decisions
(`checker.py spot audit`; its judge is an outside model through OpenRouter since 2026-12-21, judge_reply_prompt, because
the audit judge is never a company that decided the bill) and by the answer review of disputed answers (an Opus judge). Moved here from the answer review's research
scripts of 2026-12-17 (panel.py, final.py, load.py).

A bill is decided only when both judge reads agree and every bill with identical text agrees: on 2026-12-17 the judge
gave HI-SB-416-2023 rung 4 and HI-SB-416-2024 no rung on the same words. Anything else is unsettled, never a guess.
The OpenRouter key is read by _openrouter.key() and never printed. _openrouter is imported only by ask_all, the
outside path (`independence: outside`): a Claude-only run never loads it (2026-12-21, D83).

Claude only (D83): every Claude id shares the company `anthropic`, so a company comparison would refuse every pair.
A Claude-only run compares IDENTITIES instead: the model and the method it read with (identity(); clash(by='identity'))."""
import re
import _models

RUNGS = 5
# Spec 2026-12-18: the companies that decide a G0 hold. Never G3's company (_openrouter.MODEL) nor an audit company
# (checker.AUDIT_MODELS): no company both decides a bill and checks or audits it. The second is set by the bake-off.
DECISION_MODELS = ['deepseek/deepseek-v4-pro', 'google/gemini-4-argon']   # bake-off 2026-12-18 on the 30 tuning bills: argon 27/27 (3 abstained), mistral-large-4-0 20/26 (4 errors), deepseek 22/29


CLAUDE = ('opus', 'sonnet', 'haiku', 'fable')   # wave.py's model names: Anthropic's, as the readers and the panel judge run


def company(model):
    """'deepseek/deepseek-v4-pro' -> 'deepseek': the model id before its '/'. A wave.py model name with no company
    ('opus', 'sonnet', 'claude-opus-5-5') is Anthropic's (2026-12-21: the old audit judge was 'opus')."""
    m = str(model).strip().lower()
    if '/' not in m and (m in CLAUDE or m.startswith('claude')): return 'anthropic'
    return m.split('/')[0]


# Claude-only identities (2026-12-21, D83; design claude-only-design-2026-12-21 section 1). A plain model id is a
# blind read of the reader prompt, answer only; `method/<name>@<model>` is that model answering through a method.
# The generation (5.5, 5.6) is the run's: _models.py reads it from the run's exam.json; 'opus' and 'sonnet' mean that one.
METHOD = 'method/question-list@opus'   # fact questions, then the fixed rung table (question-list-2026-12-20)
QUOTE_CHECK = 'mechanical/quote-check'
CLAUDE_DECISION_MODELS = ['sonnet', METHOD]   # the panel's deciders in a Claude-only run (identity() resolves them); the judge stays Opus x2
METHODS = ('question-list',)   # the methods a Claude identity may name (method/<name>@<Claude model>)
MECHANICAL = (QUOTE_CHECK,)


class UnknownModel(ValueError):
    pass


def short_names():
    """{exact id: wave.py's short name} of this run's models."""
    return {v: k for k, v in _models.wave_names().items()}


def claude_model(name):
    """The canonical Claude model of one spelling, or None (a model of another generation than the run's is None too): 'sonnet', 'Claude-Sonnet-5.5', 'claude-sonnet-5-5[1m]',
    'claude-sonnet-5-5-20261201', 'anthropic/claude-sonnet-5-5' -> 'claude-sonnet-5-5' (review of #2344, D89 item 7)."""
    m = re.sub(r'\s+', '', str(name or '')).lower()
    m = re.sub(r'\[1m\]$', '', m)
    if m.startswith('anthropic/'): m = m[len('anthropic/'):]
    m = re.sub(r'(\d)\.(\d)', r'\1-\2', m)       # 5.5 -> 5-5
    m = re.sub(r'-\d{8}$', '', m)                 # a dated snapshot
    names = _models.wave_names()
    return names.get(m) or (m if m in names.values() else None)


def identity(model):
    """The model and method of one read, as one canonical id; UnknownModel for anything else (D89 item 7: unknown ids
    are refused, never guessed). A Claude model -> 'anthropic/claude-sonnet-5-5' (a blind read); a method ->
    'method/question-list@opus' (@ a Claude model, any spelling); 'mechanical/quote-check'."""
    m = re.sub(r'\s+', '', str(model or '')).lower()
    if m in MECHANICAL: return m
    if m.startswith('method/'):
        name, at, who = m[len('method/'):].partition('@')
        if not at: raise UnknownModel(f'{model!r}: a method id names its model after "@" (method/<name>@<Claude model>)')
        if name not in METHODS: raise UnknownModel(f'{model!r}: unknown method {name!r} (known: {", ".join(METHODS)})')
        c = claude_model(who)
        if not c: raise UnknownModel(f'{model!r}: a method must be answered by a Claude model, not {who!r}')
        return f'method/{name}@{short_names()[c]}'
    c = claude_model(m)
    if c: return f'anthropic/{c}'
    raise UnknownModel(f'{model!r}: not a known Claude model or method (Claude only, D83)')


def stored_identity(model):
    """identity(), or the id lower-cased when it is not a Claude read (an outside model on an old record): for reading
    records, never for choosing who reads."""
    try: return identity(model)
    except UnknownModel: return re.sub(r'\s+', '', str(model or '')).lower()


def wave_model(ident):
    """wave.py's model name for a Claude identity: 'anthropic/claude-sonnet-5-5' -> 'sonnet'; 'method/x@opus' -> 'opus'."""
    i = identity(ident)
    if i.startswith('method/'): return i.rsplit('@', 1)[1]
    if i in MECHANICAL: raise UnknownModel(f'{i} is not a model')
    return short_names()[i.split('/', 1)[1]]


def is_claude(ident):
    """True for a Claude model, a known method answered by a Claude model, or the mechanical quote check."""
    try: identity(ident); return True
    except UnknownModel: return False


def clash(a, b, by='company'):
    """The companies (by='identity': the model+method identities) in both lists of model ids, sorted."""
    key = stored_identity if by == 'identity' else company
    return sorted({key(x) for x in a} & {key(x) for x in b})


def g0_opinions(g0, outside, label='outside model'):
    """The judge's opinions on a G0 hold: [(who, answer, argument)]: reader 1, reader 2 (an abstain's reason
    included), then each deciding model in the order given (its reasoning, else its error). A Claude-only run labels
    its deciders 'deciding read'."""
    ans, why = list(g0.get('answers') or []), list(g0.get('reasoning') or [])
    ops = [(f'reader {n + 1}', ans[n] if n < len(ans) else None, why[n] if n < len(why) else None) for n in range(2)]
    return ops + [(f'{label} {m}', r.get('answer'), r.get('reasoning') or r.get('error')) for m, r in outside.items()]


def norm(answer):
    """'3', 'rung 3', ' Rung 3 ' -> 'rung 3'; 'no rung' / 'no-rung' -> 'no-rung'; anything else -> ''."""
    a = re.sub(r'\s+', ' ', str(answer or '')).strip().lower()
    m = re.fullmatch(r'(?:rung )?([1-9])', a)
    if m: return f'rung {m.group(1)}' if 1 <= int(m.group(1)) <= RUNGS else ''
    return 'no-rung' if a in ('no rung', 'no-rung') else ''


def settle(read1, read2, twins=None):
    """{'answer', 'status', 'why'} from the judge's two reads and {twin bill: its decided answer}."""
    a1, a2 = norm((read1 or {}).get('answer')), norm((read2 or {}).get('answer'))
    if not a1 or not a2:
        return {'answer': None, 'status': 'unsettled', 'why': f'a judge read gave no usable answer ({a1 or "none"}, {a2 or "none"})'}
    if a1 != a2:
        return {'answer': None, 'status': 'unsettled', 'why': f'the two judge reads disagree ({a1} and {a2})'}
    split = sorted(b for b, a in (twins or {}).items() if norm(a) != a1)
    if split:
        return {'answer': None, 'status': 'unsettled', 'why': f'a bill with the same text was decided differently ({", ".join(split)})'}
    return {'answer': a1, 'status': 'decided', 'why': 'both judge reads agree' + (' and every identical-text bill agrees' if twins else '')}


def ask_all(prompt, models, key, seed=20261217, base=None, bill=None, wait=5):
    """One call per model on the reader prompt (its output section replaced): {model: _openrouter.ask's reply}. The
    outside path only: the import is here so a Claude-only run never loads _openrouter."""
    import _openrouter as orr
    p = orr.for_third(prompt)
    return {m: orr.ask(p, m, seed, key, base=base, bill=bill, rungs=RUNGS, wait=wait) for m in models}


OUTPUT = ('## Your task: the final decision\n\nYou are the final judge. Decide which rung (or no rung) a Yes on this bill '
          'supports, on the bill text and the rulings. Weigh the opinions by their arguments, not their number: models that '
          'read the same way can share one mistake. Quote the exact words the decision rests on. If the decision needs a rule '
          'no ruling states, write it as one sentence a coder could follow.\n\n## Your output\n\nWrite one file, `{out}`, and '
          'nothing else:\n\n```json\n{{"answer": "<rung 1-5 or no-rung>", "direction": "<restricting | loosening | null>", '
          '"decisive_clause": "<the exact words from the bill>", "explanation": "<3-5 plain-English sentences for a reader with '
          'no legal training>", "why_not_others": "<1-3 sentences on each answer you did not choose>", "rulings": ["<ruling id>"], '
          '"proposed_rule": "<one sentence, or empty>", "confidence": "<high | medium | low>"}}\n```\n\nThen reply with one line: the answer.\n')


def _judge_head(reader_prompt, opinions, reverse):
    cut = min([i for i in (reader_prompt.find('## What to answer'), reader_prompt.find('## Your output')) if i >= 0] or [len(reader_prompt)])
    ops = list(reversed(opinions)) if reverse else list(opinions)
    lines = [f'- {who}: `{ans or "no answer"}`. {arg or ""}'.rstrip() for who, ans, arg in ops]
    return reader_prompt[:cut].rstrip() + '\n\n## Opinions given\n\n' + ('\n'.join(lines) or '(none)') + '\n\n'


def judge_prompt(reader_prompt, opinions, out, reverse=False):
    """The judge's prompt: the reader prompt up to its answer section, then [(who, answer, argument)] in order (or
    reversed, for the second read), then the task and the file to write."""
    return _judge_head(reader_prompt, opinions, reverse) + OUTPUT.format(out=out)


REPLY = ('## Your task: the final decision\n\nYou are the final judge. Decide which rung (or no rung) a Yes on this bill '
         'supports, on the bill text and the rulings. Weigh the opinions by their arguments, not their number: models that '
         'read the same way can share one mistake.\n\n## Your output\n\nReply with only the JSON object below, filled in, '
         'and nothing else: no file to write, no text before or after it.\n\n```json\n{"bill": "<the bill id>", "answer": '
         '"<rung 1-5 or no-rung>", "quote": "<the exact words from the bill the decision rests on>", "rulings": ["<ruling id>"], '
         '"reasoning": "<3-5 plain-English sentences: why this rung or none, and why not the other answers given>"}\n```\n\n'
         '`answer` is exactly `rung 1`, `rung 2`, `rung 3`, `rung 4`, `rung 5` or `no-rung`. `rulings` lists the ids of the '
         'rulings you applied (`[]` for none).\n')


def judge_reply_prompt(reader_prompt, opinions, reverse=False):
    """The audit judge's prompt for an outside model through OpenRouter (2026-12-21, D66: the audit judge is never a
    deciding company, so never Opus): the same reader prompt and opinions as judge_prompt, but the decision comes back
    as the JSON reply _openrouter.ask reads, not as a file."""
    return _judge_head(reader_prompt, opinions, reverse) + REPLY
