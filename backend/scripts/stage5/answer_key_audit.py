"""Answer-key audit: which of Chris's past answers (a bill-reader truth file) a later ruling may now decide
differently. Run it after any batch of new rulings, before the next scored reader run (reference/bill-reader-learning.md,
step 2; first run by hand 2026-12-16, .planning/research/bill-reader-calibration/ANSWER-KEY-AUDIT.md: 6 stale rows).

usage: python3 -I scripts/stage5/answer_key_audit.py --truth <tsv> --stage5 <dir> [--pre <dir>] [--rulings <id,id…>]
           [--readers <dir>…] [--patterns <json> --controls <tsv>] [--out <json>]

--truth     the truth TSV: header `bill  chris_answer_value  chris_words  …  unit` (bill_readers.py calibrate's file,
            with the unit column of truth-<topic>.tsv).
--stage5    the topic's stage5 folder: the current bill-table-<unit>.json (or <unit>/bill-table-<unit>.json).
--pre       optional: a folder of the pre-stop-1 tables (bill-table-<unit>.json); their flag and why are screened too.
--rulings   the ruling ids to audit against (the new batch). Needed by the reader part.
--readers   reader run folders: every reader-<n>.json below them is read (symlinked folders are not followed).
--patterns  JSON {key: {"ruling": id, "pattern": regex, "allowed": [answer, …]}}: the kinds of act each ruling names,
            and the truth answers it allows. Written by the runner for the batch; patterns are topic data.
--controls  needed with --patterns: TSV `bill  key`, cases known to fall under the ruling. Each must hit its key, or
            the audit gives no verdict (a screen never seen failing proves nothing).

Three parts, each printing how many rows it examined:
  stale    a truth answer that differs from the current table row: a ruling already moved it and the truth file was
           not updated. Every truth row, always.
  readers  a reader file citing one of --rulings with an answer other than the truth.
  screen   every truth row, with the pattern keys its table text, the stop-1 flag and Chris's words hit; STRONG when the
           ruling allows one answer and the truth is another. Every row is printed, hit or not: read the hits by hand.
Exit 0 nothing to read, 1 candidates (listed), 2 bad input, a control missed, or nothing read.
"""
import csv, glob, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from _args import opt

USAGE = 'answer_key_audit.py --truth <tsv> --stage5 <dir> [--pre <dir>] [--rulings <ids>] [--readers <dir>…] [--patterns <json> --controls <tsv>] [--out <json>]'


def die(msg): print(msg, file=sys.stderr); sys.exit(2)


def opts(name):
    """Every value after `name` up to the next --flag."""
    a = sys.argv; out = []
    for i, x in enumerate(a):
        if x == name:
            for y in a[i + 1:]:
                if y.startswith('--'): break
                out.append(y)
    return out


def label(r): return 'no-rung' if r in (None, '') else f'rung {r}'


def table(folder, unit):
    for p in (os.path.join(folder, f'bill-table-{unit}.json'), os.path.join(folder, unit, f'bill-table-{unit}.json')):
        if os.path.exists(p): return json.load(open(p))['bills']
    return None


def main():
    truth_p, S5 = opt('--truth', required=True, usage=USAGE), opt('--stage5', required=True, usage=USAGE)
    rows = list(csv.DictReader(open(truth_p), delimiter='\t'))
    if not rows: die(f'{truth_p}: no truth rows (an audit that read nothing would report nothing)')
    for k in ('bill', 'chris_answer_value', 'chris_words', 'unit'):
        if k not in rows[0]: die(f'{truth_p}: no {k!r} column')
    pre_dir, cur, pre = opt('--pre'), {}, {}
    for r in rows:
        u = r['unit']
        if u not in cur: cur[u] = table(S5, u)
        if pre_dir and u not in pre: pre[u] = table(pre_dir, u) or {}
    missing = sorted({r['bill'] for r in rows if (cur[r['unit']] or {}).get(r['bill']) is None})
    if len(missing) == len(rows): die(f'{S5}: no truth bill found in any bill table (wrong --stage5?)')
    found, report = 0, {'stale': [], 'readers': [], 'screen': [], 'missing': missing}

    # stale
    for r in rows:
        c = (cur[r['unit']] or {}).get(r['bill'])
        if c is None: continue
        if label(c.get('rung')) != r['chris_answer_value'].strip():
            report['stale'].append({'bill': r['bill'], 'truth': r['chris_answer_value'], 'table': label(c.get('rung'))})
    print(f'stale: {len(rows) - len(missing)} truth row(s) compared with the current table; {len(report["stale"])} differ'
          + (f'; {len(missing)} not in any table: {", ".join(missing[:10])}' if missing else ''))
    for s in report['stale']: print(f'  STALE {s["bill"]}: truth {s["truth"]}, table {s["table"]}')
    found += len(report['stale'])

    # readers
    ids = [x.strip() for x in (opt('--rulings') or '').split(',') if x.strip()]
    dirs = opts('--readers')
    if dirs:
        if not ids: die('--readers needs --rulings: the ids to look for')
        truth = {r['bill']: r['chris_answer_value'].strip() for r in rows}
        files = sorted(os.path.join(w, n) for d in dirs for w, _, ns in os.walk(d)   # never follows a symlinked folder
                       for n in ns if re.fullmatch(r'reader-\d+\.json', n))
        if not files: die(f'--readers {" ".join(dirs)}: no reader-*.json files (an audit that read nothing would report nothing)')
        citing = 0
        for f in files:
            try: j = json.load(open(f))
            except ValueError: continue
            got = [x for x in j.get('rulings') or [] if x in ids]
            citing += bool(j.get('rulings'))
            if got and j.get('bill') in truth and j.get('answer') != truth[j['bill']]:
                report['readers'].append({'bill': j['bill'], 'file': f, 'answer': j.get('answer'), 'truth': truth[j['bill']],
                                          'rulings': got, 'reasoning': j.get('reasoning', '')})
        print(f'readers: {len(files)} reader file(s), {citing} citing any ruling; {len(report["readers"])} cite '
              f'{len(ids)} audited ruling(s) and differ from the truth')
        for x in report['readers']:
            print(f'  READER {x["bill"]}: {x["answer"]} (truth {x["truth"]}) citing {", ".join(x["rulings"])}: {x["file"]}')
        found += len({x['bill'] for x in report['readers']})

    # screen
    pat_p = opt('--patterns')
    if pat_p:
        ctl_p = opt('--controls')
        if not ctl_p: die('--patterns needs --controls: known cases each key must hit (a screen never seen failing proves nothing)')
        P = json.load(open(pat_p))
        try: comp = {k: re.compile(v['pattern'], re.I) for k, v in P.items()}
        except (re.error, KeyError, TypeError) as e: die(f'{pat_p}: {e}')
        hits = {}
        for r in rows:
            c = (cur[r['unit']] or {}).get(r['bill']) or {}
            p = pre.get(r['unit'], {}).get(r['bill']) or {}
            text = ' '.join(str(x or '') for x in (p.get('flag'), p.get('why'), c.get('why'), c.get('deciding_words'),
                                                    c.get('question'), r['chris_words']))
            hits[r['bill']] = [k for k, rx in comp.items() if rx.search(text)]
        controls = [x for x in csv.reader(open(ctl_p), delimiter='\t') if x and not x[0].startswith('#')]
        if not controls: die(f'{ctl_p}: no controls')
        bad = [f'{b} under {k}' for b, k in controls if k not in hits.get(b, [])]
        if bad: die(f'screen: {len(bad)} of {len(controls)} control(s) missed, so no verdict: {"; ".join(bad)}. Widen the pattern.')
        print(f'screen: {len(rows)} truth row(s) scanned; {sum(1 for h in hits.values() if h)} with a hit; '
              f'{len(controls)} control(s) all hit')
        for r in rows:
            h = hits[r['bill']]; t = r['chris_answer_value'].strip()
            strong = [k for k in h if len(P[k].get('allowed', [])) == 1 and t not in P[k]['allowed']]
            report['screen'].append({'bill': r['bill'], 'truth': t, 'hits': h, 'strong': strong})
            print(f'  {r["bill"]} {t} HITS={",".join(h)}' + (f' STRONG={",".join(strong)}' if strong else ''))
        found += sum(1 for x in report['screen'] if x['hits'])

    if opt('--out'): json.dump(report, open(opt('--out'), 'w'), indent=1)
    print(f'{found} candidate(s): read each by hand, then put it on a question sheet for Chris' if found else 'nothing to read')
    sys.exit(1 if found else 0)


if __name__ == '__main__':
    main()
