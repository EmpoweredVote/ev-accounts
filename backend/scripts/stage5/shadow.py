"""Shadow reading: the clean calibration test of the bill readers (2026-12-16). Every bill Chris had answered was used up
by the exam of 53, so a fresh answer is needed for each test bill. When a Stage 5 run raises a stop-1 sheet, the two
readers read its flagged bills FIRST; their answers settle nothing and are sealed (hashed into an append-only, chained
ledger) before Chris answers; Chris then answers the sheet as usual (`bill_table.py settle --by "Chris …"`), never
seeing them; and `score` compares the sealed answers with his, counting only answers given after the seal.

usage: python3 -I scripts/stage5/shadow.py prompts --profile <json> --table <bill-table-xx.json> --root <dir> --run <id>
                                                   [--state xx] [--store <dir>] [--ds <dir>] [--dates <tsv>]
                                                   [--saved-root <dir>] [--exposed <file>]... [--with-record]
       python3 -I scripts/stage5/shadow.py seal    --root <dir> --run <id> --table <bill-table-xx.json> (--profile <json> | --rungs <n>)
       python3 -I scripts/stage5/shadow.py exclude --root <dir> --bill <id> --why "<reason>"
       python3 -I scripts/stage5/shadow.py score   --root <dir> --tables <table>[,<table>...] (--profile <json> | --rungs <n>)
       python3 -I scripts/stage5/shadow.py verify  --root <dir>

<root> is one topic's shadow folder (.planning/research/bill-reader-calibration/shadow/<topic>):
  exam.json       written by the first `prompts` and never changed: the topic, when the exam began, and its
                  checkpoint: the verdict is read once, over the first CHECKPOINT examined bills (by seal order), so
                  a run of luck cannot be stopped on (the running score before it is shown as "not a verdict").
  ledger.jsonl    one JSON object a line, each with `prev`: the sha256 of the line before it ("" for the first), so a
                  line changed or removed breaks every line after it (`verify`). Kinds: prompts, seal, exclude, verdict.
  runs/<run>/     the prompts (bill_readers.py prompts, unchanged) and the readers' answer files, as the wave writes
                  them; table.json, the copy of the table they were made from, with only the fresh bills flagged.
  sealed/<bill>/  reader-1.json, reader-2.json and both prompts, copied at the seal and made read-only: the flat
                  <dir>/<bill>/ layout `bill_readers.py calibrate` reads.

prompts  For every bill flagged in --table that is fresh, writes the two reader prompts with bill_readers.py prompts
         (the same prompt a real run gets) into runs/<run>/, and its jobs.tsv for wave.py (run it with --add-dir
         runs/<run>). Not fresh, so left out and printed: a bill already in the ledger (`SEALED BEFORE`), a row Chris
         has settled (`ANSWERED`: settled_by starts "Chris"), a row with per_vote or an earlier-version flag (`OUT OF
         SCOPE`, as bill_readers leaves it to the runner), and a bill named in an --exposed file or in the topic's
         coder-rulings.md (`EXPOSED <bill>: <file>`): a ruling or an answer that names it already holds his reading.
         Pass the truth files and any answer sheet as --exposed. Exit 2 when no bill is fresh.
seal     For every bill of the run with both reader files valid (bill_readers.read_answer): refused when --table's row
         is already settled by Chris (his answer would exist before the seal) or the bill is already sealed; else its
         four files are copied to sealed/<bill>/, made read-only, and a `seal` line records each file's sha256 and the
         UTC time. Prints counts and bill ids only, never an answer: the runner who records Chris's answer must not see
         the readers'. A bill with a missing or malformed reader file is listed and not sealed (re-run its reader).
exclude  A sealed bill Chris's answer does not test (a conditional answer, an answer split by vote): an `exclude` line
         with the reason. It is listed in every score, so an exclusion is never silent.
score    Checks the ledger (as verify) and, for each sealed bill, its row in --tables: answered by Chris (settled_by
         starts "Chris") AFTER the seal is a truth row, the value from the row as he settled it (rung n -> "rung n",
         null -> "no-rung"), his words from `answered`; answered at or before the seal is `NOT COUNTED` (loud); per_vote
         is excluded; not yet answered is pending. Writes <root>/truth.tsv and runs `bill_readers.py calibrate` on
         sealed/ with it (the running score). When CHECKPOINT bills are examined, the first CHECKPOINT by seal order
         are scored once more as the verdict, a `verdict` line records it and its bills, and every later score prints
         that recorded verdict. Exit 0 on a recorded PASS, 1 otherwise; 2 on a broken ledger or file.
verify   Re-reads the ledger: each line's prev, each sealed file's sha256 against its seal line. Exit 0 or 2.

The readers stay off: nothing here settles a bill or touches the profile; bill_readers_calibrated is Chris's switch.
"""
import csv, datetime, hashlib, json, os, re, shutil, stat, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from _args import opt, opts
import bill_readers as br, _models, _reader_record as rr

HERE = os.path.dirname(os.path.abspath(__file__))
USAGE = 'shadow.py prompts|seal|exclude|score|verify (see the file header)'
CHECKPOINT = 50    # examined bills at which the verdict is read (pre-registered in exam.json at the first prompts)
FILES = ('reader-1.json', 'reader-2.json', 'reader-1.md', 'reader-2.md')


def die(msg, code=2):
    print(msg, file=sys.stderr); sys.exit(code)


def now(): return datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def sha(path): return hashlib.sha256(open(path, 'rb').read()).hexdigest()


def ledger(root):
    """The ledger's entries, each checked against the line before it; dies (exit 2) on a break."""
    f = os.path.join(root, 'ledger.jsonl')
    if not os.path.exists(f): return []
    out, prev = [], ''
    for i, line in enumerate(open(f).read().splitlines(), start=1):
        try: e = json.loads(line)
        except ValueError as err: die(f'ledger line {i} is not JSON ({err}): the ledger is broken')
        if e.get('prev') != prev: die(f'ledger line {i}: prev does not match line {i - 1} (a line was changed, added or removed)')
        prev = hashlib.sha256(line.encode()).hexdigest(); out.append(e)
    return out


def append(root, entry):
    f = os.path.join(root, 'ledger.jsonl')
    lines = open(f).read().splitlines() if os.path.exists(f) else []
    entry = {**entry, 'at': entry.get('at') or now(), 'prev': hashlib.sha256(lines[-1].encode()).hexdigest() if lines else ''}
    with open(f, 'a') as fh: fh.write(json.dumps(entry, sort_keys=True) + '\n')
    return entry


def is_chris(row): return str(row.get('settled_by') or '').startswith('Chris')


def sealed_bills(entries):
    """bill -> its standing `seal` line. A `seal-void` of the seal (its settle was refused, m8) takes the bill out."""
    out = {}
    for e in entries:
        if e.get('kind') == 'seal': out[e['bill']] = e
        elif e.get('kind') == 'seal-void' and e.get('target') == 'seal': out.pop(e['bill'], None)
    return out


def reseals(entries):
    """bill -> its standing `reseal` lines: answers applied after a reopen, beside the first seal (m8). A `seal-void`
    of one (its settle was refused) takes it out; voiding a seal takes its reseals out with it."""
    out = {}
    for e in entries:
        if e.get('kind') == 'reseal': out.setdefault(e['bill'], []).append(e)
        elif e.get('kind') == 'seal-void':
            if e.get('target') == 'seal': out.pop(e['bill'], None)
            else: out[e['bill']] = [r for r in out.get(e['bill'], []) if r['file'] != e.get('file')]
    return {b: r for b, r in out.items() if r}


def exam(root, topic, checkpoint=CHECKPOINT, kind='readers'):
    f = os.path.join(root, 'exam.json')
    if os.path.exists(f):
        e = json.load(open(f))
        if e.get('topic_key') != topic: die(f'{root} is the shadow folder of {e.get("topic_key")!r}, not {topic!r}')
        return e
    e = {'topic_key': topic, 'kind': kind, 'began': now(), 'checkpoint_examined': checkpoint,
         'bar': {'settled_min': br.MIN_EXAMINED, 'rates_min_pct': br.BAR, 'held_where_chris_read_max_pct': br.MAX_DUCKED},
         'note': 'Written once, before any reader ran; the verdict is read over the first checkpoint_examined bills by seal order.',
         **_models.exam_fields(),   # inside a run whose exam names its models: the same ones
         **({rr.KEY: True} if rr.setting(root) else {})}   # --with-record at the first prompts: later runs of this exam follow it
    os.makedirs(root, exist_ok=True); json.dump(e, open(f, 'w'), indent=1)
    return e


def seal_decision(root, run_dir, bill, decision, stratum):
    """Decision checker spec 5.2: seal one checker decision before it is applied or any sheet goes out: both reader
    files and prompts, and the decision record (decision.json), copied to sealed/<bill>/, made read-only, hashed into a
    `seal` line with the stratum (`live`: sampled after the switch; `before-switch`: a record-only run). Raises
    ValueError when the bill is already sealed or a file is missing."""
    if bill in sealed_bills(ledger(root)): raise ValueError(f'{bill} is already sealed')
    src = os.path.join(run_dir, bill)
    missing = [f for f in FILES if not os.path.exists(os.path.join(src, f))]
    if missing: raise ValueError(f'{bill}: {", ".join(missing)} missing')
    dest = os.path.join(root, 'sealed', bill); os.makedirs(dest)
    json.dump(decision, open(os.path.join(dest, 'decision.json'), 'w'), indent=1, ensure_ascii=False)
    hashes = {}
    for f in FILES + ('decision.json',):
        if f != 'decision.json': shutil.copy2(os.path.join(src, f), os.path.join(dest, f))
        os.chmod(os.path.join(dest, f), stat.S_IRUSR | stat.S_IRGRP | stat.S_IROTH)
        hashes[f] = sha(os.path.join(dest, f))
    return append(root, {'kind': 'seal', 'bill': bill, 'run': os.path.abspath(run_dir), 'files': hashes, 'stratum': stratum, 'source': 'checker'})


def reseal_decision(root, run_dir, bill, decision):
    """Deferred minor m8, fixed 2026-12-18: a sealed bill that `reverse` reopened and a later run applies again. The
    first seal stays: an answer that was applied is never taken out of the score. A new answer is sealed beside it
    (sealed/<bill>/decision-<n>.json, read-only, hashed into a `reseal` line); spot score counts the bill right only
    when every answer applied to it is right. Returns None, writing nothing, when the answer is one already sealed."""
    entries = ledger(root); seal = sealed_bills(entries).get(bill)
    if seal is None: raise ValueError(f'{bill} is not sealed: seal it, do not reseal it')
    dest = os.path.join(root, 'sealed', bill)
    have = [json.load(open(os.path.join(dest, 'decision.json')))['answer']] + [r['answer'] for r in reseals(entries).get(bill, [])]
    if decision['answer'] in have: return None
    n = 2
    while os.path.exists(os.path.join(dest, f'decision-{n}.json')): n += 1
    f = os.path.join(dest, f'decision-{n}.json')
    json.dump(decision, open(f, 'w'), indent=1, ensure_ascii=False); os.chmod(f, stat.S_IRUSR | stat.S_IRGRP | stat.S_IROTH)
    return append(root, {'kind': 'reseal', 'bill': bill, 'run': os.path.abspath(run_dir), 'file': os.path.basename(f), 'sha': sha(f),
                         'answer': decision['answer'], 'stratum': seal.get('stratum'), 'source': 'checker'})


def void_seal(root, bill, line, why):
    """Deferred minor m8, fixed 2026-12-18: the settle that follows a seal (or reseal) was refused, so the answer it
    sealed was never applied. A `seal-void` line takes it out of the score; the sealed copy moves to sealed-void/
    (kept, never deleted), so the next run that applies the bill seals it afresh."""
    vd = os.path.join(root, 'sealed-void'); os.makedirs(vd, exist_ok=True)
    stamp = line['at'].replace(':', '')
    if line['kind'] == 'seal':
        os.rename(os.path.join(root, 'sealed', bill), os.path.join(vd, f'{bill}@{stamp}'))
        return append(root, {'kind': 'seal-void', 'bill': bill, 'target': 'seal', 'why': why})
    os.rename(os.path.join(root, 'sealed', bill, line['file']), os.path.join(vd, f'{bill}@{stamp}-{line["file"]}'))
    return append(root, {'kind': 'seal-void', 'bill': bill, 'target': 'reseal', 'file': line['file'], 'why': why})


# ---- prompts ----

def exposed_by(bill, files):
    pat = br.bill_pattern(bill)
    for f in files:
        if pat.search(open(f, errors='replace').read()): return f
    return None


def prompts():
    prof_path, table_path = opt('--profile', required=True, usage=USAGE), opt('--table', required=True, usage=USAGE)
    root, run = opt('--root', required=True, usage=USAGE), opt('--run', required=True, usage=USAGE)
    if not re.fullmatch(r'[\w.-]+', run): die(f'--run {run!r}: letters, digits, . _ - only')
    prof, table = br.load(prof_path, table_path)
    exam(root, prof['topic_key'])
    out = os.path.join(root, 'runs', run)
    if os.path.exists(out): die(f'{out} exists: a run id is used once')
    entries, files = ledger(root), [os.path.abspath(f) for f in opts('--exposed')]
    rulings = os.path.join(prof['stage5'], 'coder-rulings.md')
    if os.path.exists(rulings): files.append(rulings)
    for f in files:
        if not os.path.exists(f): die(f'--exposed {f}: no such file')
    done, fresh, skipped = sealed_bills(entries), [], []
    for b, row in sorted(table['bills'].items()):
        if not (row.get('flag') or '').strip(): continue
        if b in done: skipped.append(f'SEALED BEFORE {b} ({done[b]["at"]})'); continue
        if is_chris(row): skipped.append(f'ANSWERED {b}'); continue
        if br.for_the_runner(row): skipped.append(f'OUT OF SCOPE {b}: per_vote or an earlier-version flag'); continue
        f = exposed_by(b, files)
        if f: skipped.append(f'EXPOSED {b}: {f}'); continue
        fresh.append(b)
    for s in skipped: print(s)
    if not fresh: die('no fresh flagged bill in the table: nothing written', 2)
    os.makedirs(out)
    copy = {**table, 'bills': {b: ({**r} if b in fresh else {**r, 'flag': ''}) for b, r in table['bills'].items()}}
    tcopy = os.path.join(out, 'table.json'); json.dump(copy, open(tcopy, 'w'), indent=1)
    args = ['--profile', prof_path, '--table', tcopy, '--out', out, '--state', br.unit_of(table_path)]
    for k in ('--store', '--ds', '--dates', '--saved-root', '--worktree'):
        if opt(k): args += [k, opt(k)]
    p = subprocess.run([sys.executable, '-I', os.path.join(HERE, 'bill_readers.py'), 'prompts', *args], capture_output=True, text=True)
    sys.stderr.write(p.stderr)
    if p.returncode:
        shutil.rmtree(out); die(f'bill_readers.py prompts exit {p.returncode}: nothing written, no ledger line')
    made = sorted(b for b in fresh if all(os.path.exists(os.path.join(out, b, f'reader-{n}.md')) for n in (1, 2)))
    append(root, {'kind': 'prompts', 'run': run, 'table': os.path.abspath(table_path), 'table_sha256': sha(table_path),
                  'rulings_sha256': sha(rulings) if os.path.exists(rulings) else '', 'bills': made})
    print(f'shadow prompts: {len(made)} fresh bill(s), {len(skipped)} left out -> {out}; jobs: {os.path.join(out, "jobs.tsv")} '
          f'(wave.py ... --add-dir {out})')


# ---- seal ----

def seal():
    root, run, table_path = opt('--root', required=True, usage=USAGE), opt('--run', required=True, usage=USAGE), opt('--table', required=True, usage=USAGE)
    entries = ledger(root)
    started = [e for e in entries if e.get('kind') == 'prompts' and e.get('run') == run]
    if not started: die(f'run {run!r} has no prompts line in the ledger')
    table = json.load(open(table_path))['bills']
    out, done, rungs = os.path.join(root, 'runs', run), sealed_bills(entries), _rungs_of(root, run)
    _models.use(out); _models.check_readers(out, [b for b in started[-1]['bills'] if b not in done])   # only when the run's exam names its models
    n_ok, problems = 0, []
    for b in started[-1]['bills']:
        if b in done: problems.append(f'ALREADY SEALED {b}'); continue
        if is_chris(table.get(b) or {}): problems.append(f'NOT SEALED {b}: Chris has already answered it in {table_path}'); continue
        ans, why = br.pair(os.path.join(out, b), b, rungs)
        if ans is None: problems.append(f'NOT SEALED {b}: {"; ".join(why)}'); continue
        dest = os.path.join(root, 'sealed', b); os.makedirs(dest)
        hashes = {}
        for f in FILES:
            shutil.copy2(os.path.join(out, b, f), os.path.join(dest, f))
            os.chmod(os.path.join(dest, f), stat.S_IRUSR | stat.S_IRGRP | stat.S_IROTH)
            hashes[f] = sha(os.path.join(dest, f))
        append(root, {'kind': 'seal', 'bill': b, 'run': run, 'files': hashes})
        n_ok += 1; print(f'SEALED {b}')
    for p in problems: print(p)
    print(f'shadow seal: {n_ok} sealed, {len(problems)} not; no answer is shown here')
    sys.exit(0 if not problems else 1)


def _rungs_of(root, run):
    """The ladder length: --profile (its coder-config.json) or --rungs, as calibrate takes it."""
    if opt('--profile'):
        import stage5_prompts as sp
        from session_card import load_profile
        return sp.config(load_profile(os.path.abspath(opt('--profile'))))['rungs']
    if (opt('--rungs') or '').isdigit() and int(opt('--rungs')) > 0: return int(opt('--rungs'))
    die('seal needs the ladder length: --profile <json> or --rungs <n>')


# ---- exclude ----

def exclude():
    root, bill, why = opt('--root', required=True, usage=USAGE), opt('--bill', required=True, usage=USAGE), (opt('--why') or '').strip()
    if not why: die('--why "<reason>" is required: an exclusion is never silent')
    entries = ledger(root)
    if bill not in sealed_bills(entries): die(f'{bill} is not sealed')
    if any(e.get('kind') == 'verdict' and bill in e.get('bills', []) for e in entries): die(f'{bill} is in the recorded verdict: too late to exclude')
    append(root, {'kind': 'exclude', 'bill': bill, 'why': why}); print(f'EXCLUDED {bill}: {why}')


# ---- verify and score ----

def check_files(root, entries):
    bad = []
    for b, e in sealed_bills(entries).items():
        for f, h in e['files'].items():
            p = os.path.join(root, 'sealed', b, f)
            if not os.path.exists(p): bad.append(f'{b}/{f} is missing')
            elif sha(p) != h: bad.append(f'{b}/{f} changed since its seal ({e["at"]})')
    for b, rs in reseals(entries).items():
        for e in rs:
            p = os.path.join(root, 'sealed', b, e['file'])
            if not os.path.exists(p): bad.append(f'{b}/{e["file"]} is missing')
            elif sha(p) != e['sha']: bad.append(f'{b}/{e["file"]} changed since its reseal ({e["at"]})')
    return bad


def verify():
    root = opt('--root', required=True, usage=USAGE)
    entries = ledger(root); bad = check_files(root, entries)
    for x in bad: print('BROKEN', x)
    head = hashlib.sha256(open(os.path.join(root, 'ledger.jsonl')).read().splitlines()[-1].encode()).hexdigest() if entries else ''
    print(f'shadow verify: {len(entries)} line(s), {len(sealed_bills(entries))} sealed, head {head}')
    sys.exit(2 if bad else 0)


def truth_rows(root, entries, tables):
    """(rows in seal order, notes): rows [bill, value, words] for each sealed bill Chris answered after its seal."""
    rows, notes, excl = [], [], {e['bill']: e['why'] for e in entries if e.get('kind') == 'exclude'}
    for b, e in sorted(sealed_bills(entries).items(), key=lambda kv: kv[1]['at']):
        if b in excl: notes.append(f'excluded {b}: {excl[b]}'); continue
        row = next((t[b] for t in tables if b in t), None)
        if row is None: notes.append(f'pending {b}: not in the tables given'); continue
        if not is_chris(row): notes.append(f'pending {b}: not answered yet'); continue
        at = str(row.get('settled_at') or '')
        if not at or at <= e['at']: notes.append(f'NOT COUNTED {b}: answered {at or "at no recorded time"}, not after its seal ({e["at"]})'); continue
        if row.get('per_vote'): notes.append(f'excluded {b}: answered with per_vote (a vote read apart from the row)'); continue
        words = re.sub(r'\s+', ' ', str(row.get('answered') or '')).strip()
        if not words: notes.append(f'NOT COUNTED {b}: settled by Chris with no words recorded'); continue
        rows.append([b, f'rung {row["rung"]}' if row.get('rung') is not None else 'no-rung', words])
    return rows, notes


def calibrate_on(root, rows, name, rungs_args):
    f = os.path.join(root, name)
    with open(f, 'w', newline='') as fh:
        w = csv.writer(fh, delimiter='\t', lineterminator='\n'); w.writerow(['bill', 'chris_answer_value', 'chris_words']); w.writerows(rows)
    if not rows: return None, '(no bill answered after its seal yet)'
    p = subprocess.run([sys.executable, '-I', os.path.join(HERE, 'bill_readers.py'), 'calibrate', '--truth', f,
                        '--dir', os.path.join(root, 'sealed'), *rungs_args], capture_output=True, text=True)
    if p.returncode == 2: die(f'calibrate could not read {f}: {p.stderr.strip()}')
    return p.returncode, p.stdout


def score():
    root = opt('--root', required=True, usage=USAGE)
    tables = [json.load(open(t))['bills'] for t in (opt('--tables', required=True, usage=USAGE) or '').split(',') if t]
    rungs_args = ['--profile', opt('--profile')] if opt('--profile') else ['--rungs', opt('--rungs')] if opt('--rungs') else die('score needs --profile or --rungs')
    entries = ledger(root); bad = check_files(root, entries)
    if bad: die('the sealed files do not match their seals:\n  ' + '\n  '.join(bad))
    ex = json.load(open(os.path.join(root, 'exam.json'))); N = int(ex['checkpoint_examined'])
    rows, notes = truth_rows(root, entries, tables)
    for x in notes: print(x)
    code, out = calibrate_on(root, rows, 'truth.tsv', rungs_args)
    print(f'--- running score over {len(rows)} examined bill(s): NOT A VERDICT until {N} are examined ---'); print(out.rstrip())
    verdicts = [e for e in entries if e.get('kind') == 'verdict']
    if not verdicts and len(rows) >= N:
        first = rows[:N]
        code, out = calibrate_on(root, first, 'truth-verdict.tsv', rungs_args)
        verdicts = [append(root, {'kind': 'verdict', 'passed': code == 0, 'bills': [r[0] for r in first], 'summary': out.strip().splitlines()[-1]})]
    if verdicts:
        v = verdicts[0]
        print(f'=== VERDICT (recorded {v["at"]}, first {len(v["bills"])} examined bills by seal order): {"PASSED" if v["passed"] else "NOT PASSED"} ===')
        print(v['summary'])
        print('Readers stay off either way: bill_readers_calibrated is set by Chris alone.')
        sys.exit(0 if v['passed'] else 1)
    print(f'=== no verdict yet: {len(rows)} of {N} examined ===')
    sys.exit(1)


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    {'prompts': prompts, 'seal': seal, 'exclude': exclude, 'score': score, 'verify': verify}.get(cmd, lambda: die(USAGE))()


if __name__ == '__main__':
    main()
