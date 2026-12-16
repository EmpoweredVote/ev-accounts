"""The decision checker (spec docs/superpowers/specs/2026-12-16-bill-readers-decision-checker-design.md): it decides each
flagged bill the rulings do not settle, tests the decision, applies what passes, holds the rest, and reverses a
decision a later precedent contradicts. It takes Chris out of stop 1 once he turns the readers on.

usage: python3 -I scripts/stage5/checker.py decide  --profile <json> --table <bill-table-xx.json> --dir <reader run dir>
                                                    [--store <dir>] [--rulings <dir>] [--model <id>] [--seed <n>]
                                                    [--no-third] [--leave-out --row-dir <dir>]
       python3 -I scripts/stage5/checker.py apply   --profile <json> --table <bill-table-xx.json> --dir <reader run dir>
                                                    [--store <dir>] [--rulings <dir>] [--saved-root <dir>]
       python3 -I scripts/stage5/checker.py reverse --profile <json> [--rulings <dir>]

decide   For every bill flagged in --table (a flag about an earlier version, per_vote, is left for the runner, as the
         readers leave it), the gates in order, free before paid; the first that fails holds the bill:
           G0 readers   both reader files valid and the same answer, neither ask-chris nor cannot-read
                        (bill_readers.sort_pair). Reader 2 read the prompt re-ordered, so agreement is also stability.
           G1 precedent the rulings both readers cite (else the union): the answer must be among the answers of each
                        one's example bills (_precedent.py). No example: "no precedent", not a block.
           G2 impact    rule_impact.impact() on the change: any warning sign but `gated` holds; a run that cannot read
                        (NoVerdict) holds.
           G3 third     another vendor's model through OpenRouter (_openrouter.py; default google/gemini-4-argon) reads
                        reader 1's prompt and must give the same answer. --no-third skips it and holds every bill
                        that reached it (a decision is never applied with a gate unrun).
         Writes <dir>/decisions.jsonl, one line per bill (rewritten whole each run): bill, answer, result
         (apply|hold), held_by (G0..G3|null), why, g0..g3, sampled (sha256(seed+bill) in the lowest tenth: the blind
         spot-check, spec 5.2), tokens. A bill whose G3 answer is on file for the same answer and model is not asked
         again. --leave-out (the replay): the bill is left out of the precedent index, and G2 reads
         <row-dir>/<bill>.json as its row and its backers as uncoded. Prints the tokens used; exit 0, 2 on bad input.
apply    Refused (exit 2) unless the profile says "bill_readers_calibrated": true: Chris's switch, which this tool
         never sets. Settles each `apply` line still flagged with `bill_table.py settle --by checker --checks
         <dir>/<bill>/checks.json` (--rung with a reader's quote, then the third model's, when the rung changes). A
         held bill keeps its flag (its people stay out of the record), gets `checker` on its row, and one list item,
         blocks none: a split is a bill-split, both cannot-read a fault, anything else a question with the reasons.
         Then runs reverse.
reverse  G1 again on every row settled by the checker in the topic's stage5 tables, with today's precedent; a
         conflict reopens the row (`bill_table.py reopen`): flagged again, people held, history kept. Run it after any
         new ruling or any settle by Chris.
"""
import glob, hashlib, json, os, re, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from _args import opt
import bill_readers as br, bill_table, rule_impact as ri, _precedent, _openrouter

HERE = os.path.dirname(os.path.abspath(__file__))
USAGE = 'checker.py decide|apply|reverse (see the file header)'
RULINGS = os.path.abspath(os.path.join(HERE, '..', '..', '..', '.claude', 'skills', 'season-topic-prep', 'rulings'))
SEED = 20261216
SAMPLE_BELOW = 0x19999999   # first 8 hex digits of sha256(seed + bill) below this: the lowest tenth


def die(msg, code=2):
    print(msg, file=sys.stderr); sys.exit(code)


def sampled(seed, bill): return int(hashlib.sha256(f'{seed}{bill}'.encode()).hexdigest()[:8], 16) < SAMPLE_BELOW


def g2_holds(signs): return any(s['kind'] != 'gated' for s in signs)


def rung_of(answer): return None if answer == 'no-rung' else int(answer.split()[1])


def profile():
    from session_card import load_profile
    import stage5_prompts as sp
    prof = load_profile(os.path.abspath(opt('--profile', required=True, usage=USAGE)))
    return prof, sp.config(prof)['rungs']


def reader_tokens(D, b):
    n = 0
    for f in glob.glob(os.path.join(D, 'wave', f'read-{b}-*.result.json')):
        try: u = json.load(open(f)).get('usage') or {}
        except (OSError, ValueError): continue
        n += sum(int(u.get(k) or 0) for k in ('input_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens', 'output_tokens'))
    return n


def read_decisions(D):
    p = os.path.join(D, 'decisions.jsonl')
    return {d['bill']: d for d in map(json.loads, open(p))} if os.path.exists(p) else {}


def decide():
    prof, rungs = profile()
    tpath = os.path.abspath(opt('--table', required=True, usage=USAGE)); D = os.path.abspath(opt('--dir', required=True, usage=USAGE))
    table = json.load(open(tpath)); topic = table['topic_key']
    S5 = prof['stage5'].rstrip('/'); store = opt('--store', bill_table.STORE); RD = opt('--rulings', RULINGS)
    model, seed = opt('--model', _openrouter.MODEL), int(opt('--seed', str(SEED)))
    leave, row_dir, third = '--leave-out' in sys.argv, opt('--row-dir'), '--no-third' not in sys.argv
    if leave and not row_dir: die('--leave-out needs --row-dir (the pre-stop-1 rows)')
    if not prof.get('sides'): die(f'{opt("--profile")}: no "sides" (e.g. "1,2,3/4,5"): the impact check needs them')
    sides = ri.parse_sides(prof['sides'])
    flagged = sorted(b for b, r in table['bills'].items() if (r.get('flag') or '').strip())
    runner = [b for b in flagged if br.for_the_runner(table['bills'][b])]
    flagged = [b for b in flagged if b not in runner]
    old = read_decisions(D)
    base_rows, findings, index, key = ri.load_rows(S5), None, None, None
    out, asked, third_tokens = {}, 0, 0
    for b in flagged:
        folder = os.path.join(D, b)
        ans, bad = br.pair(folder, b, rungs)
        kind, answer = br.sort_pair(ans, bad)
        d = {'bill': b, 'answer': answer, 'result': 'hold', 'held_by': None, 'why': '', 'sampled': sampled(seed, b),
             'g0': {'kind': kind, 'answers': [x['answer'] for x in ans] if ans else [], 'rulings': [x.get('rulings') or [] for x in ans] if ans else [],
                    'reasoning': [(x.get('reasoning') or '').strip() for x in ans] if ans else [], 'quotes': [(x.get('quote') or '').strip() for x in ans] if ans else [],
                    'faults': bad},
             'g1': None, 'g2': None, 'g3': None, 'tokens': {'readers': reader_tokens(D, b), 'third': 0}}
        out[b] = d
        if kind != 'agree':
            d['held_by'], d['why'] = 'G0', f'readers: {kind}' + (f' ({"; ".join(bad)})' if bad else f' ({" / ".join(d["g0"]["answers"])})'); continue
        if index is None or leave:
            index = _precedent.Index(RD, S5, topic, exclude={b} if leave else frozenset())
        d['g1'] = index.g1(answer, d['g0']['rulings'], b)
        if d['g1']['result'] == 'conflict':
            d['held_by'], d['why'] = 'G1', f'precedent: {answer} is not among the examples of {", ".join(d["g1"]["conflicts"])}'; continue
        rows = dict(base_rows)
        if leave:
            rows[b] = (json.load(open(os.path.join(row_dir, f'{b}.json'))), topic)
        elif b not in rows: rows[b] = (table['bills'][b], topic)
        try:
            if findings is None: findings = ri.load_findings(store, topic)
            imp = ri.impact(rows, {b: rung_of(answer)}, sides, findings, S5, topic, {b} if leave else set())
            d['g2'] = {'signs': [{k: v for k, v in s.items() if k != 'who'} for s in imp['signs']], 'people': imp['people'], 'control': imp['control']}
        except ri.NoVerdict as e:
            d['g2'] = {'signs': [], 'error': str(e)}
        if d['g2'].get('error') or g2_holds(d['g2']['signs']):
            d['held_by'], d['why'] = 'G2', 'impact: ' + (d['g2'].get('error') or ', '.join(s['text'] for s in d['g2']['signs'] if s['kind'] != 'gated')); continue
        if not third:
            d['held_by'], d['why'] = 'G3', 'third model not run (--no-third)'; continue
        prev = (old.get(b) or {}).get('g3') or {}
        if prev.get('answer') and not prev.get('error') and prev.get('model_asked') == model and (old.get(b) or {}).get('answer') == answer:
            g3 = prev
        else:
            if key is None:
                try: key = _openrouter.key()
                except _openrouter.NoKey as e: die(str(e))
            try: prompt = _openrouter.for_third(open(os.path.join(folder, 'reader-1.md')).read())
            except (OSError, ValueError) as e: prompt, g3 = None, {'answer': None, 'error': f'no reader-1.md prompt to send ({type(e).__name__})', 'model_asked': model}
            if prompt is not None:
                g3 = _openrouter.ask(prompt, model, seed, key, bill=b, rungs=rungs)
                g3['model_asked'] = model; asked += 1
            d['tokens']['third'] = sum(int(v or 0) for v in (g3.get('usage') or {}).values()); third_tokens += d['tokens']['third']
        d['g3'] = g3
        if g3.get('error') or g3.get('answer') != answer:
            d['held_by'], d['why'] = 'G3', f'third model: {g3.get("error") or g3.get("answer")}'; continue
        d['result'], d['why'] = 'apply', 'all four gates passed'
    os.makedirs(D, exist_ok=True)
    keep = {b: x for b, x in old.items() if b not in out and b not in flagged}   # bills settled since stay on file
    with open(os.path.join(D, 'decisions.jsonl'), 'w') as fh:
        for b in sorted({**keep, **out}): fh.write(json.dumps({**keep, **out}[b], ensure_ascii=False) + '\n')
    for b in runner: print(f'left for the runner: {b} (a reading of a vote on an earlier version)')
    for b, d in out.items(): print(f'{d["result"]:5} {b}: {d["answer"] or "-"}' + (f'  [{d["held_by"]}] {d["why"]}' if d['held_by'] else ''))
    n_apply = sum(d['result'] == 'apply' for d in out.values())
    held = {g: sum(d['held_by'] == g for d in out.values()) for g in ('G0', 'G1', 'G2', 'G3')}
    rt = sum(d['tokens']['readers'] for d in out.values())
    print(f'{len(out)} decided: {n_apply} pass, held {held}; {len(runner)} left for the runner')
    print(f'tokens: readers {rt:,} (from the wave results), third model {third_tokens:,} in {asked} call(s) to {model}')


def item_for(d, b, tpath, folder):
    kind = d['g0']['kind']
    how = (f'python3 -I scripts/stage5/bill_table.py settle {tpath} {b} --answer "<your reading>" --by "<Chris Andrews|Chris Cantrell>" '
           '[--rung <n|none> --deciding-words "<words of the bill>"]')
    why = ' '.join(f'Reader {k + 1}: {x}' for k, x in enumerate(d['g0'].get('reasoning') or []) if x)
    slug = re.sub(r'[^a-z0-9-]+', '-', b.lower()).strip('-')
    if kind == 'split':
        return 'bill-split', f'bill-{slug}', (f'The two bill readers disagree on {b}: {" / ".join(d["g0"]["answers"])}. {why} Their files: {folder}. '
                                               'The bill stays flagged, so its people stay out of the record script and the write.'), how
    if kind == 'cannot-read':
        return 'fault', f'no-text-{slug}', f'no readable text (both readers): {b}: the bill\'s people held; the flag stays. Readers\' files: {folder}.', how
    return 'question', f'ask-{slug}', (f'the checker held {b} at {d["held_by"]}: {d["why"]}. {why} The bill\'s people held; the flag stays. '
                                       f'Files: {folder}.').replace('  ', ' '), how


def apply():
    prof, rungs = profile()
    if prof.get('bill_readers_calibrated') is not True:
        die(f'{opt("--profile")}: "bill_readers_calibrated" is not true. The checker applies nothing until Chris turns the readers '
            'on for this topic; its decisions stay on file (record-only). Nothing written.')
    brake = globals().get('brake_reason', lambda prof: None)(prof)
    tpath = os.path.abspath(opt('--table', required=True, usage=USAGE)); D = os.path.abspath(opt('--dir', required=True, usage=USAGE))
    store = opt('--store', bill_table.STORE); dec = read_decisions(D)
    if not dec: die(f'{D}/decisions.jsonl: none. Run checker.py decide first.')
    import waiting
    table = json.load(open(tpath)); R = prof['research']; xx = br.unit_of(tpath)
    settled, held, failed = [], [], []
    for b, d in sorted(dec.items()):
        row = table['bills'].get(b)
        if not row or not (row.get('flag') or '').strip(): continue
        folder = os.path.join(D, b)
        if d['result'] == 'apply' and not brake:
            os.makedirs(folder, exist_ok=True)
            json.dump({k: d[k] for k in ('answer', 'g0', 'g1', 'g2', 'g3', 'sampled', 'tokens')} | {'run': D}, open(os.path.join(folder, 'checks.json'), 'w'), indent=1, ensure_ascii=False)
            want, have = rung_of(d['answer']), row.get('rung')
            base = [sys.executable, '-I', os.path.join(HERE, 'bill_table.py'), 'settle', tpath, b, '--answer', f'checker: {d["answer"]} (all four gates)',
                    '--by', 'checker', '--quotes', folder, '--checks', os.path.join(folder, 'checks.json'), '--store', store, '--rungs', str(rungs)] \
                + (['--saved-root', opt('--saved-root')] if opt('--saved-root') else [])
            if want == have: tries = [base]
            else:
                qs = list(dict.fromkeys(q for q in (d['g0']['quotes'] + [(d.get('g3') or {}).get('quote') or '']) if q.strip()))
                if want is None: qs.append('')
                tries = [base + ['--rung', 'none' if want is None else str(want), '--deciding-words', q] for q in qs]
            msgs = []
            for cmd in tries:
                p = subprocess.run(cmd, capture_output=True, text=True)
                if p.returncode == 0: settled.append((b, d['answer'])); break
                msgs.append((p.stdout + p.stderr).strip().replace('\n', ' | '))
            else: failed.append((b, ' || '.join(msgs) or 'no quote to use'))
            table = json.load(open(tpath)); continue
        if (row.get('checker') or {}).get('run') == D and (row.get('checker') or {}).get('held') == (d['held_by'] or 'brake'): continue
        kind, short, what, how = item_for(d if d['held_by'] else {**d, 'held_by': 'brake', 'why': brake}, b, tpath, folder)
        try: waiting.add(R, kind, table['topic_key'], 'none', what, how, unit=xx, short=short, bills=[b])
        except (ValueError, waiting.BadList) as e: die(f'{b}: waiting.py add refused: {e}')
        row['checker'] = {'held': d['held_by'] or 'brake', 'why': d['why'] if d['held_by'] else brake, 'run': D}
        json.dump(table, open(tpath, 'w'), indent=1, ensure_ascii=False); open(tpath, 'a').write('\n')
        held.append((b, row['checker']['held'], kind))
    for b, a in settled: print(f'settled {b} by checker: {a}')
    for b, g, k in held: print(f'held {b} at {g}: the flag stays (its people held) -> list item ({k})')
    for b, why in failed: print(f'NO VERDICT {b}: bill_table.py settle refused: {why} (still flagged)')
    print(f'{len(settled)} settled by checker, {len(held)} held, {len(failed)} refused' + (f'; BRAKE: {brake}' if brake else ''))
    reverse_rows(prof, opt('--rulings', RULINGS))
    sys.exit(1 if failed else 0)


def reverse_rows(prof, RD):
    S5 = prof['stage5'].rstrip('/'); topic = prof['topic_key']
    index = _precedent.Index(RD, S5, topic); n = 0
    for f in sorted(glob.glob(os.path.join(S5, 'bill-table-*.json'))):
        if not re.fullmatch(r'bill-table-[a-z]{2}\.json', os.path.basename(f)): continue
        for b, r in json.load(open(f))['bills'].items():
            if r.get('settled_by') != 'checker': continue
            n += 1
            cited = ((r.get('checks') or {}).get('g0') or {}).get('rulings') or [[], []]
            g = index.g1(_precedent.label(r.get('rung')), cited, b)
            if g['result'] != 'conflict': continue
            why = f'{_precedent.label(r.get("rung"))} is no longer among the examples of {", ".join(g["conflicts"])}'
            p = subprocess.run([sys.executable, '-I', os.path.join(HERE, 'bill_table.py'), 'reopen', f, b, '--why', why, '--by', 'checker'],
                               capture_output=True, text=True)
            print(f'reopened {b}: {why}' if p.returncode == 0 else f'REOPEN REFUSED {b}: {(p.stdout + p.stderr).strip()}')
    print(f'reverse: {n} checker-settled row(s) checked against today\'s precedent')


def reverse():
    prof, _ = profile()
    reverse_rows(prof, opt('--rulings', RULINGS))


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    {'decide': decide, 'apply': apply, 'reverse': reverse}.get(cmd, lambda: die('usage: ' + USAGE))()


if __name__ == '__main__':
    main()
