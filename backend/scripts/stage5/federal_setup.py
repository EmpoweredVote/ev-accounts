"""The federal set-up's own small steps, each one a hand-written script in the first full federal finish (2026-12-02).
run_setup.py --unit federal runs them in order; each also runs alone.

usage: python3 -I scripts/stage5/federal_setup.py remaining --roster <topic roster.tsv> --done <db:ro json> --out-roster <tsv> --out-ids <file>
       python3 -I scripts/stage5/federal_setup.py split --ids <file> --topic <key> --season <N> --store <source-store dir> --out <dir>
       python3 -I scripts/stage5/federal_setup.py bills --ids <file> --topic <key> --store <source-store dir> --out <bills.json>

remaining  the roster's level-federal rows whose politician has no Season 3 outcome yet. --done is the output of
           `npm run db:ro -- --file <sql> --json` (npm's banner before the JSON is skipped): one object per outcome
           with a politician_id. Prints the count of each kind, because the runner rules on the odd ones (the first
           finish: 25 executive officials and 27 "Candidate for U.S. Senate — <State>" seats): congress (a seat in
           the House or Senate, a delegate or the resident commissioner), executive, candidate office.
split      the people in --ids by what the source store holds for the topic: record-ids.txt (findings, no search
           logged), norecord-ids.txt (no finding, no search), searched-ids.txt (a search already logged for this topic
           in this season: searched.py's rule; another topic's or an earlier season's search does not count).
bills      every US- instrument in those people's findings on the topic, sorted, as a JSON list (stage5_prompts.py
           bill-table --bills). Exit 2, writing nothing, when the store holds no instruments/federal/<id>.json for one.
"""
import csv, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from _args import opt, positional
from searched import searched

USAGE = 'federal_setup.py remaining|split|bills … (see the file header)'


def kind(office):
    o = office or ''
    if o.startswith('Candidate'): return 'candidate office'
    if 'Shadow' in o or 'Trade' in o: return 'executive'
    if any(w in o for w in ('Senat', 'Representative', 'House', 'Delegate', 'Resident Commissioner')): return 'congress'
    return 'executive'


def done_ids(path):
    text = open(path).read()
    i = text.find('[')
    if i < 0: raise SystemExit(f'{path}: no JSON list (expected `db:ro --json` output)')
    return {r['politician_id'] for r in json.loads(text[i:])}


def remaining():
    rows = [r for r in csv.DictReader(open(opt('--roster', required=True, usage=USAGE)), delimiter='\t') if r['level'] == 'federal']
    done = done_ids(opt('--done', required=True, usage=USAGE))
    left = [r for r in rows if r['politician_id'] not in done]
    if not rows: raise SystemExit('the roster has no level-federal row')
    for o in ('--out-roster', '--out-ids'):  # a new topic has no batches/ folder yet
        os.makedirs(os.path.dirname(os.path.abspath(opt(o, required=True, usage=USAGE))), exist_ok=True)
    with open(opt('--out-roster', required=True, usage=USAGE), 'w', newline='') as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0].keys()), delimiter='\t'); w.writeheader(); w.writerows(left)
    open(opt('--out-ids', required=True, usage=USAGE), 'w').write(''.join(r['politician_id'] + '\n' for r in left))
    n = {k: sum(kind(r['office']) == k for r in left) for k in ('congress', 'executive', 'candidate office')}
    print(f'federal roster {len(rows)}; already done {len(rows) - len(left)}; left {len(left)}: ' + ', '.join(f'{k} {v}' for k, v in n.items()))


def findings(store, pid):
    p = os.path.join(store, 'findings', f'{pid}.json')
    return json.load(open(p)) if os.path.exists(p) else {'findings': [], 'searches': []}


def ids(): return open(opt('--ids', required=True, usage=USAGE)).read().split()


def split():
    store, topic, out = opt('--store', required=True, usage=USAGE), opt('--topic', required=True, usage=USAGE), opt('--out', required=True, usage=USAGE)
    season = opt('--season', required=True, usage=USAGE)
    got = {'record': [], 'norecord': [], 'searched': []}
    for p in ids():
        d = findings(store, p)
        if searched(store, p, topic, season): got['searched'].append(p)
        elif any(topic in (f.get('topic_keys') or []) for f in d.get('findings', [])): got['record'].append(p)
        else: got['norecord'].append(p)
    os.makedirs(out, exist_ok=True)
    for k, v in got.items(): open(f'{out}/{k}-ids.txt', 'w').write(''.join(p + '\n' for p in v))
    print(', '.join(f'{k} {len(v)}' for k, v in got.items()) + f' (in {out})')


def bills():
    store, topic = opt('--store', required=True, usage=USAGE), opt('--topic', required=True, usage=USAGE)
    found = sorted({f['instrument_id'] for p in ids() for f in findings(store, p).get('findings', [])
                    if topic in (f.get('topic_keys') or []) and (f.get('instrument_id') or '').startswith('US-')})
    gone = [i for i in found if not os.path.exists(os.path.join(store, 'instruments', 'federal', f'{i}.json'))]
    if gone:
        print(f'{len(gone)} bill(s) named in findings are not in {store}/instruments/federal: {", ".join(gone[:10])}. Nothing written.')
        return 2
    json.dump(found, open(opt('--out', required=True, usage=USAGE), 'w'), indent=1)
    print(f'{len(found)} federal bill(s)')


def main():
    f = {'remaining': remaining, 'split': split, 'bills': bills}.get(positional(1, USAGE)[0])
    if not f: raise SystemExit(USAGE)
    return f() or 0


if __name__ == '__main__':
    sys.exit(main())
