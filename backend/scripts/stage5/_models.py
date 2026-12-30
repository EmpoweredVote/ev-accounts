"""Which Claude generation a run's measured reads use (2026-12-21, trail D97/D98): one setting, read by wave.py,
checker.py, _panel.py and _claude_jobs.py from the run's own exam.json:

    "models": {"opus": "claude-opus-5-6", "sonnet": "claude-sonnet-5-6"}

The run's exam is the nearest exam.json above the run's files (the run folder, a jobs file, a wave's --out). An exam
that names no generation, or no exam at all, uses DEFAULT and behaves as before this setting existed. An exam that
names one is strict: every saved answer in its folders must have been written by one of its two models, by the result
file's own modelUsage, and anything else stops the tool (exit 2) instead of being skipped as already done; so two
generations can never mix in one run. Haiku (Claude Code's tool summariser) stays allowed beside the answering model
and never answers.

Refused too: a malformed setting; an exam that names no generation inside a run whose outer exam names one; paths of one
command that sit under different settings; and any use while the exam is still a draft (exam.draft.json beside no
exam.json), so a run cannot start on the default before its exam is written."""
import glob, json, os, re, sys

DEFAULT = {'opus': 'claude-opus-5-5', 'sonnet': 'claude-sonnet-5-5'}
HAIKU = 'claude-haiku-5-5'
_run = {'models': dict(DEFAULT), 'named': False, 'exam': None, 'used': False}


def refuse(msg):
    print(msg, file=sys.stderr); raise SystemExit(2)


def named_in(ex, where='exam.json'):
    """The generation an exam names, or None. Exams written before the setting used `models` for a description of the
    route (it has a `readers` entry): those name none. Any other shape is refused, never guessed."""
    m = ex.get('models') if isinstance(ex, dict) else None
    if m is None or (isinstance(m, dict) and 'readers' in m and not set(m) & set(DEFAULT)): return None
    if not isinstance(m, dict) or set(m) != set(DEFAULT) or \
            any(not re.fullmatch(rf'claude-{k}-\d+-\d{{1,2}}', str(m[k])) for k in DEFAULT):
        refuse(f'{where}: "models" must be {{"opus": "claude-opus-N-N", "sonnet": "claude-sonnet-N-N"}}, not {json.dumps(m)[:200]}. Nothing run.')
    return dict(m)


def run_exam(path):
    """(models, named, exam path) for a file or folder of a run: the nearest exam.json at or above it."""
    d, first = os.path.abspath(path), None
    while True:
        f = os.path.join(d, 'exam.json')
        if os.path.exists(f):
            try: ex = json.load(open(f))
            except (OSError, ValueError) as e: refuse(f'{f} does not read ({type(e).__name__}): which models this run uses cannot be told. Nothing run.')
            m = named_in(ex, f)
            if m and first: refuse(f'{first} names no "models", but it sits inside the run of {f}, which names {", ".join(m.values())}: write the same "models" into it. Nothing run.')
            if m: return m, True, f
            first = first or f
        elif first is None and os.path.exists(os.path.join(d, 'exam.draft.json')):
            refuse(f'{d}/exam.draft.json is still a draft: write exam.json before anything runs. Nothing run.')
        up = os.path.dirname(d)
        if up == d: return dict(DEFAULT), False, first
        d = up


def use(*paths):
    """Fix this process's generation from the run its paths belong to; every path must name the same one."""
    for p in paths:
        if not p: continue
        m, named, f = run_exam(p)
        if _run['used'] and (m, named) != (_run['models'], _run['named']):
            say = lambda models, n, e: f'{", ".join(models.values())} ({e if n else "no generation named" + (" in " + e if e else "")})'
            refuse(f'one command, two model settings: {say(_run["models"], _run["named"], _run["exam"])} and, for {p}, {say(m, named, f)}. '
                   'Every folder of a run sits under an exam.json with the same "models". Nothing run.')
        if not _run['used']: _run.update(models=m, named=named, exam=f, used=True)
    return current()


def current(): return dict(_run['models'])
def named(): return _run['named']
def wave_names(): return {**_run['models'], 'haiku': HAIKU}   # wave.py's short names -> exact ids


def stamp():
    """{'run_models': ...} to write into a saved record of a run whose exam names its generation, else {}."""
    return {'run_models': current()} if named() else {}


def exam_fields():
    """{'models': ...} for an exam.json a tool writes inside (or for) a run whose exam names its generation, else {}."""
    return {'models': current()} if named() else {}


def check_stamp(record, where):
    """Stop when a saved record (a decision line, panel.json) of a strict run was not made under this run's generation."""
    if named() and (record or {}).get('run_models') != current():
        refuse(f'{where}: made under {json.dumps((record or {}).get("run_models")) if (record or {}).get("run_models") else "no recorded generation"}, '
               f'but {_run["exam"]} names {", ".join(current().values())}: another run\'s answer is never read here. Move it out. Nothing run.')


def check_wave(out, want=None):
    """Stop when a strict run's wave folder holds an answer by any model but this run's (`want`: {job: short model
    name} for the jobs whose model is known). Failed calls hold no answer and are asked again."""
    if not named(): return
    import _claude_jobs as cj
    bad = []
    for f in sorted(glob.glob(os.path.join(out, '*.result.json'))):
        job = os.path.basename(f)[:-len('.result.json')]
        text, _, models = cj.wave_result(out, job)
        if text is None: continue
        who = [(want or {}).get(job)] if (want or {}).get(job) else list(DEFAULT)
        why = [cj.model_check(models, w) for w in who]
        if all(why): bad.append(f'{job}: {why[0] if len(who) == 1 else "answered by " + (", ".join(sorted(models)) or "no named model") + ", not by " + " or ".join(current().values())}')
    if bad: refuse(f'{out}: {len(bad)} saved answer(s) not by the models {_run["exam"]} names:\n  ' + '\n  '.join(bad[:40])
                   + ('\n  ...' if len(bad) > 40 else '') + '\nThey are not skipped as done and not read. Move them out of the run. Nothing run.')


def check_readers(D, bills):
    """Stop when a strict run's reader file (<D>/<bill>/reader-N.json) has no wave result showing this run's Opus wrote it."""
    if not named(): return
    import _claude_jobs as cj
    bad = []
    for b in bills:
        for n in (1, 2):
            if os.path.exists(os.path.join(D, b, f'reader-{n}.json')):
                why = cj.judged_by(os.path.join(D, 'wave'), f'read-{b}-{n}')
                if why: bad.append(f'{b} reader {n}: {why}')
    if bad: refuse(f'{D}: {len(bad)} reader answer(s) refused; {_run["exam"]} names {current()["opus"]}:\n  ' + '\n  '.join(bad[:40])
                   + ('\n  ...' if len(bad) > 40 else '') + '\nNothing decided.')
