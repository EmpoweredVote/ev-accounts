"""The reader's record: an OPTION of the bill readers, OFF by default (trail D125, D130). With it on, each reader also
returns `record`: every change the bill makes (words, before, after), every rule that fits it, which one decides, why the
neighbouring rungs do not fit, and the direction. The prompt text is templates/stage5-bill-reader-record.md.

The setting works like the run's models (_models.py): it belongs to the run and stands in its exam.json,

    "reader_record": true

  setting(path, flag)   on or off for a run folder: the nearest exam.json at or above it that names `reader_record`; with
                        none, off. --with-record turns it on for a run that has no exam yet; where an exam exists and does
                        not name it (or says false), the flag is refused: an exam always says what its prompts asked.
  exam_fields(D)        {'reader_record': true} for an exam.json a tool writes, read from the prompts themselves.
  check_prompts(D, bs)  stops (exit 2) when the prompts and the exam disagree, or when a run holds both kinds.
  asked(prompt)         did THIS prompt ask for the record? The prompt is the proof, not the setting.
  problems(...)         what is wrong with a returned record. It never changes `answer`: a bad record is reported by
                        `checker.py decide`, `bill_readers.py calibrate` and build_record.py, and the gates go on as before.
"""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir

TEMPLATE = 'stage5-bill-reader-record.md'
KEY, FLAG = 'reader_record', '--with-record'
HEAD = '### `record`: how you reached the answer.'   # the first words of the section: how a prompt shows it asked
NO_RULE, LADDER = 'NO RULE', 'ladder'
RESULTS = ('direction-only', 'not-counted', 'other-topic', NO_RULE)   # beside rung 1..rung <n>; k4.py's list (proof E1b)
CHANGE_SIDES, BILL_SIDES = ('restricting', 'loosening', 'neither'), ('restricting', 'loosening', 'both', 'neither')


def refuse(msg):
    print(msg, file=sys.stderr); raise SystemExit(2)


# ---- the prompt ----

def add(template, section):
    """The reader template with the record asked for: a `record` key in the answer's JSON and the section that explains it,
    both inside "## Your output". Refused when the template no longer has the two places."""
    i = template.find('\n## Your output\n'); head, out = template[:i], template[i:]
    key, para = '{"bill": "{{BILL_ID}}", "answer"', '\n`answer` is exactly one of'
    if i < 0 or out.count(key) != 1 or out.count(para) != 1 or not section.startswith(HEAD):
        refuse('stage5-bill-reader-prompt.md: no place for the reader\'s record in "## Your output". Nothing written.')
    out = out.replace(key, '{"bill": "{{BILL_ID}}", "record": {<filled in as shown below>}, "answer"')
    return head + out.replace(para, '\n' + section.strip('\n') + '\n' + para)


def asked(prompt):
    i = prompt.rfind('\n## Your output\n')
    return i >= 0 and '\n' + HEAD in prompt[i:]


# ---- the setting ----

def _exams(path):
    d = os.path.abspath(path)
    while True:
        f = os.path.join(d, 'exam.json')
        if os.path.exists(f):
            try: yield f, json.load(open(f))
            except (OSError, ValueError) as e: refuse(f'{f} does not read ({type(e).__name__}): whether this run asks for the reader\'s record cannot be told. Nothing run.')
        if os.path.dirname(d) == d: return
        d = os.path.dirname(d)


def recorded(path, key=KEY):
    """(on, the exam that says so or the nearest exam or None). _hide.py asks for its own key."""
    first = None
    for f, ex in _exams(path):
        first = first or f
        if isinstance(ex, dict) and key in ex:
            if not isinstance(ex[key], bool): refuse(f'{f}: "{key}" must be true or false, not {json.dumps(ex[key])[:80]}. Nothing run.')
            return ex[key], f
    return False, first


def setting(path, flag=None, key=KEY, name=FLAG):
    flag = name in sys.argv if flag is None else flag
    on, f = recorded(path, key)
    if flag and not on and f: refuse(f'{name}: {f} does not say "{key}": true. The exam must record what the readers are asked: write it there first, or drop the flag. Nothing written.')
    return on or flag


def _asked_in(D, bills):
    out = {}
    for b in bills:
        for n in (1, 2):
            f = os.path.join(D, b, f'reader-{n}.md')
            if os.path.exists(f): out[f'{b} reader {n}'] = asked(open(f, encoding='utf-8').read())
    return out


def _one_kind(D, got):
    if len(set(got.values())) > 1:
        yes, no = ([k for k, v in got.items() if v is x] for x in (True, False))
        refuse(f'{D}: {len(yes)} prompt(s) ask for the reader\'s record (e.g. {yes[0]}) and {len(no)} do not (e.g. {no[0]}): one run, one kind of prompt. Nothing run.')
    return any(got.values())


def exam_fields(D):
    return {KEY: True} if _one_kind(D, _asked_in(D, os.listdir(D) if os.path.isdir(D) else [])) else {}


def check_prompts(D, bills):
    got = _asked_in(D, bills); on = _one_kind(D, got)
    said, f = recorded(D)
    if got and f and said != on: refuse(f'{D}: the prompts {"ask" if on else "do not ask"} for the reader\'s record, but {f} {"says so" if said else "does not say so"} ("{KEY}"). Nothing decided.')
    return on


# ---- what a reader returned ----

def _text(x): return isinstance(x, str) and bool(x.strip())


def shape(rec, answer, rungs):
    """What is missing or malformed. [] = the record can be read."""
    if rec is None: return ['record is missing']
    if not isinstance(rec, dict): return ['record is not an object']
    bad = []; ladder = [f'rung {n}' for n in range(1, rungs + 1)]
    ch = rec.get('changes')
    if not isinstance(ch, list): bad.append('changes is missing or not a list'); ch = []
    elif not ch and answer != 'cannot-read': bad.append('changes is empty, but the answer is not cannot-read')
    for k, c in enumerate(ch, 1):
        no = lambda w: bad.append(f'change {k}: {w}')
        if not isinstance(c, dict): no('not an object'); continue
        if type(c.get('change')) is not int or c['change'] != k: no(f'change is {c.get("change")!r}, not {k}')
        for f in ('words', 'before', 'after', 'why'):
            if not _text(c.get(f)): no(f'{f} is missing or empty')
        if c.get('direction') not in CHANGE_SIDES: no(f'direction {c.get("direction")!r}')
        if c.get('result') not in (*ladder, *RESULTS): no(f'result {c.get("result")!r}')
        R = c.get('rules')
        if not isinstance(R, list) or any(not isinstance(q, dict) or not _text(q.get('id')) or not _text(q.get('quote')) for q in R):
            no('rules is not a list of {id, quote}'); continue
        ids = [q['id'] for q in R]
        if len(set(ids)) != len(ids): no('a rule is listed twice')
        if 'decides' not in c: no('decides is missing')
        elif c.get('result') == NO_RULE:
            if R or c['decides'] is not None: no(f'{NO_RULE} with a rule')
        elif c['decides'] not in ids: no(f'decides {c["decides"]!r} is not one of its rules')
    if rec.get('direction') not in BILL_SIDES: bad.append(f'direction {rec.get("direction")!r}')
    if not _text(rec.get('deciding_rule')): bad.append('deciding_rule is missing or empty')
    O = rec.get('other_rungs')
    if not isinstance(O, list) or any(not isinstance(o, dict) or o.get('rung') not in ladder or not _text(o.get('why_not')) for o in O):
        bad.append('other_rungs is not a list of {rung, why_not}')
    else:
        have = {o['rung'] for o in O}
        if answer in ladder:
            n = int(answer[5:]); miss = [r for r in (f'rung {n - 1}', f'rung {n + 1}') if r in ladder and r not in have]
            if miss: bad.append(f'other_rungs says nothing about {" and ".join(miss)}')
            if answer in have: bad.append(f'other_rungs names {answer}, the answer itself')
        elif answer == 'no-rung' and not O: bad.append('other_rungs is empty for no-rung')
    return bad


def content(rec, answer, rulings, prompt):
    """What a well-formed record says that the prompt does not bear out: words that are not in the bill, a rule that is not
    on the page, a quote that is not in its rule, a deciding rule the record does not name, an answer no change gives."""
    import _reclib as rl
    bad = []; rules = rl.rules_part(prompt); lines = rl.rule_lines(rules); v = rl.views(rl.bill_section(prompt))
    for c in rec['changes']:
        no = lambda w: bad.append(f'change {c["change"]}: {w}')
        if not rl.found(c['words'], v): no('its words are not in the bill as shown')
        for q in c['rules']:
            if q['id'] != LADDER and q['id'] not in lines: no(f'{q["id"]} is not a ruling on the page')
            elif not rl.found(q['quote'], [rl.fold(rl.rule_text(rules, lines, q['id'], c['result']))]): no(f'the quoted words are not in {q["id"]}')
    d, named = rec['deciding_rule'], {c['decides'] for c in rec['changes']} | set(rulings or [])
    if d == NO_RULE:
        if any(c['decides'] and c['result'] == answer for c in rec['changes']): bad.append(f'deciding_rule is {NO_RULE}, but a rule gives the answer')
    elif d not in named: bad.append(f'deciding_rule {d!r} decides no change and is not in rulings')
    if answer.startswith('rung ') and answer not in {c['result'] for c in rec['changes']}: bad.append(f'no change gives {answer}')
    return bad


def problems(reader, rungs, prompt):
    """(malformed, not borne out) for one reader's answer file, already read by bill_readers.read_answer."""
    bad = shape(reader.get('record'), reader['answer'], rungs)
    return (bad, []) if bad else ([], content(reader['record'], reader['answer'], reader.get('rulings'), prompt))


def faults(folder, answers, rungs):
    """{'reader 1': [what is wrong], ...} for the readers of one bill whose prompt asked for the record; None when neither did.
    `answers`: the two files as bill_readers.pair gives them."""
    out = None
    for n, d in enumerate(answers or [], 1):
        f = os.path.join(folder, f'reader-{n}.md')
        if not os.path.exists(f): continue
        prompt = open(f, encoding='utf-8').read()
        if not asked(prompt): continue
        out = out or {}; a, b = problems(d, rungs, prompt); out[f'reader {n}'] = [f'malformed: {x}' for x in a] + b
    return out


def report(bill, got):
    """The lines to print for faults(): one a reader with something wrong."""
    return [f'READER RECORD {bill} {who}: {"; ".join(bad)}' for who, bad in (got or {}).items() if bad]
