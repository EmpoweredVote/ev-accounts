"""Reach gate for repeal clauses and the official title (D47, 2026-12-20): does the reader prompt keep every clause of
the bill that repeals law, and show the bill's official long title, when its saved copy holds them?

usage: python3 -I scripts/stage5/cut_reach.py [<bill>... | --bills <file>] [--truth <tsv>] [--store <dir>]
                                              [--saved-root <dir>] [--defects <tsv>]

For each bill (default: the bills of the gun-policy answer key, --truth's `bill` column) it reads the uncut saved copy
(bill_readers.full_copy with no size limit), the whole-bill text the prompt shows (bill_readers.full_copy) and the prompt's official
title line (bill_readers.official_title), and prints one row:
  bill | copy length -> shown length | repeal clauses in the copy, and how many the prompt lacks | title | verdict
Repeal clauses and the title are found by this file's own detectors, not the code under test: a sentence with
"is/are/be (hereby) repealed" (a law's own end date, "remain in effect ... as of that date is repealed", is not a
clause of the bill), from the end of the sentence before it (or its section head) to its full stop; the title from its
first line ("To amend", "AN ACT", "A bill to be entitled", ...) to the enacting clause, compared word for word with a
copy's printed line numbers left out. A clause is kept when its words, whitespace folded, are in the shown text.

Verdicts: `ok`; `loss-repeal` (a clause the copy holds is not in the prompt); `loss-title` (the copy has a title and
neither the title line nor the shown text holds it); `no-copy`. A loss passes only when --defects (default
fixtures/cut-reach-defects.tsv, columns bill, verdict, reason) lists that bill with that verdict and a reason;
otherwise exit 1. A listed defect that no longer occurs is printed as STALE (exit 0: delete the line). Positive
control: OH-HB-348-2025, whose "Section 3. That section 2923.111 of the Revised Code is hereby repealed." the cut
dropped before D47 (watched failing on that code: loss-repeal and loss-title)."""
import csv, json, os, re, sys

os.environ['STAGE5_NO_NODE'] = '1'
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from _args import opt
import bill_readers as br, bill_table

USAGE = __doc__.split('\n\n')[1]
GH = os.path.expanduser('~/Documents/GitHub')
TRUTH = os.path.join(GH, '.planning/research/bill-reader-calibration/truth-gun-policy.tsv')
DEFECTS = os.path.join(HERE, 'fixtures', 'cut-reach-defects.tsv')

REPEAL = re.compile(r'(?i)\b(?:is|are|be)\s+(?:\d+\s+)?(?:hereby\s+(?:\d+\s+)?)?repealed\b')
SUNSET = re.compile(r'(?i)remain\s+in\s+effect|as\s+of\s+that\s+date')
HEAD = re.compile(r'(?m)^[ \t]*(?:\d+[ \t]+)?(?:Section|SECTION|Sec\.|SEC\.)\s+\d')
SENT_END = re.compile(r'[.;:](?:[ \t]+\d+)?[ \t]*\n|(?<![0-9A-Z])\.\s+(?=[A-Z])')
STOP = re.compile(r'[.:](?:-\]|\+\})*\]?(?=\s|$)')
ENACT = re.compile(r'(?i)\bbe\s+it\s+enacted\b|\bdo\s+enact\b|\benacts?\s*:')
TSTART = re.compile(r'(?im)^[ \t]*(?:\d+[ \t]+)?(?:A\s+BILL\b|AN\s+ACT\b|To\s+(?:amend|enact|repeal|create|provide|prohibit|establish|require)\b'
                    r'|relating\s+to\b|A\s+bill\s+to\s+be\s+entitled\b|CONCERNING\b)')


def fold(s): return re.sub(r'\s+', ' ', s).strip()
def words(s): return re.sub(r'(?<!\S)\d+(?!\S)', ' ', s).split()   # printed line numbers left out


def clauses(t):
    out = []
    for m in REPEAL.finditer(t):
        lo = max(0, m.start() - 1200)
        cuts = [h.start() for h in HEAD.finditer(t, lo, m.start())] + [e.end() for e in SENT_END.finditer(t, lo, m.start())]
        start = max(cuts) if cuts else t.rfind('\n', 0, max(0, m.start() - 300)) + 1
        e = STOP.search(t, m.end()); end = e.end() if e else min(len(t), m.end() + 200)
        if not SUNSET.search(t[start:end]): out.append(fold(t[start:end]))
    return out


def title_words(t):
    e = ENACT.search(t, 0, 20000)
    s = TSTART.search(t, 0, e.start()) if e else None
    return words(t[s.start():e.start()])[:40] if s else []


def main():
    bills = [a for a in sys.argv[1:] if re.match(r'^[A-Z]{2}-[A-Z]', a)]
    if opt('--bills'): bills += [x for x in open(opt('--bills')).read().split() if x]
    if not bills: bills = [r['bill'] for r in csv.DictReader(open(opt('--truth', TRUTH)), delimiter='\t')]
    paths = bill_table.instrument_paths(opt('--store', bill_table.STORE)); root = opt('--saved-root')
    defects = {}
    if os.path.exists(opt('--defects', DEFECTS)):
        for r in csv.DictReader(open(opt('--defects', DEFECTS)), delimiter='\t'):
            if (r.get('reason') or '').strip(): defects[(r['bill'], r['verdict'])] = r['reason']
    bad, seen, n = [], set(), {}
    for b in bills:
        if b not in paths: print(f'{b} | no instrument | no-copy'); n['no-copy'] = n.get('no-copy', 0) + 1; continue
        inst = json.load(open(paths[b]))
        keep = br.FULL_MAX; br.FULL_MAX = 10 ** 12   # uncut: the same reading of the file, no collapse and no cut
        try: u, _, label = br.full_copy(inst, b, root)
        finally: br.FULL_MAX = keep
        if u is None: print(f'{b} | no saved copy | no-copy'); n['no-copy'] = n.get('no-copy', 0) + 1; continue
        shown = br.full_copy(inst, b, root)[0]
        tline = br.official_title(u) if not label and hasattr(br, 'official_title') else ''
        fo = fold(shown); cl = clauses(u); lost = [c for c in cl if c not in fo]
        tw = title_words(u); tw_s = ' '.join(tw[:-1])
        t_ok = not tw or tw_s in ' '.join(words(tline)) or tw_s in ' '.join(words(shown))
        verdicts = (['loss-repeal'] if lost else []) + ([] if t_ok else ['loss-title'])
        v = ','.join(verdicts) or 'ok'
        print(f'{b} | {len(u):,} -> {len(shown):,} | repeal clauses {len(cl)}, lacking {len(lost)} | title '
              f'{"none found" if not tw else "shown" if t_ok else "MISSING"} | {v}' + ''.join(f'\n    lacking: {c[:200]}' for c in lost))
        n[v] = n.get(v, 0) + 1
        for x in verdicts:
            seen.add((b, x))
            if (b, x) not in defects: bad.append(f'{b} {x}')
    for k in sorted(set(defects) - seen):
        if k[0] in bills: print(f'STALE defect {k[0]} {k[1]}: it no longer occurs; delete the line')
    print('; '.join(f'{k} {v}' for k, v in sorted(n.items())) + f' (examined {len(bills)})')
    if bad: print('UNLISTED LOSS: ' + ', '.join(bad)); sys.exit(1)


if __name__ == '__main__': main()
