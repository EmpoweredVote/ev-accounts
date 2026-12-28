"""Reach gate for repeal clauses and the official title (D47, 2026-12-20): does the reader prompt keep every clause of
the bill that repeals law, and show the bill's official long title, when its saved copy holds them?

usage: python3 -I scripts/stage5/cut_reach.py [<bill>... | --bills <file>] [--truth <tsv>] [--store <dir>]
                                              [--saved-root <dir>] [--defects <tsv>]

For each bill (default: the bills of the gun-policy answer key, --truth's `bill` column) it reads the uncut saved copy
(bill_readers.full_copy with no size limit), the whole-bill text the prompt shows (bill_readers.full_copy) and the prompt's official
title line (bill_readers.official_title), and prints one row:
  bill | copy length -> shown length | repeal clauses in the copy, and how many the prompt lacks | title | verdict
Repeal clauses and the title are found by this file's own detectors, built apart from the code under test (see
clauses()): each line with "repealed" (after is/are/be), "Repealer", "This bill repeals" or "This act repeals" (a law's
own end date, "remain in effect ... as of that date is repealed", is left out), with the list below a line ending in a
colon (Utah's "This bill repeals:"); the title from its first line ("To amend", "AN ACT", "A bill to be entitled", ...)
to the enacting clause, compared word for word with a copy's printed line numbers left out. A clause is kept when its
words, whitespace and printed line numbers left out, are in the shown text.

Verdicts: `ok`; `loss-repeal` (a clause the copy holds is not in the prompt, from the start of its sentence);
`loss-title` (the copy has a title and neither the title line nor the shown text holds it); `over-long` (the repeal
clauses shown beyond the cut, by full_copy's note, are more than twice the clauses found here plus 2,000 characters: a
list run on past its end); `no-copy`. A loss passes only when --defects (default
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

# This file's own detectors, built a different way from bill_readers.repealer_spans (review of #2327: copies of the code's
# patterns could not see a shape the code misses). They work on LINES, with a copy's printed line numbers taken off:
# a line that carries a repeal keyword is a hit; what must reach the prompt is the hit's words around the keyword (the
# line, or 150 characters either side in a line over 400), plus, after a line ending in a colon, the list lines below it
# up to the next bill section ("Section 146.") or 40 lines.
KEYWORDS = ('repealed', 'repealer', 'this bill repeals', 'this act repeals')
END_DATE = ('remain in effect', 'as of that date')   # a law's own end date: not an act of the bill
NUMBER_EDGE = re.compile(r'^\s*\d+\s+|\s+\d+\s*$')
BILL_SECTION = re.compile(r'^\s*[\uf000-\uf8ff]?(?:\{\+)?\s*(?:new section\.\s*(?:\+\})?\s*)?(?:section|sec\.)\s+\d+(?:\.\d+)*\.(?:\s|$)|^\s*-+\s*end\s*-+\s*$', re.I)


def fold(s): return re.sub(r'\s+', ' ', s).strip()
def words(s): return re.sub(r'(?<!\S)\d+(?!\S)', ' ', s).split()   # printed line numbers left out


ABBREV = {'supp.', 'stat.', 'no.', 'ann.', 'rev.', 'sec.', 'ch.', 'art.', 'subd.', 'par.', 'pub.', 'c.', 's.', 'l.', 'v.'}
HEADING = re.compile(r'^\s*[\uf000-\uf8ff]?(?:\{\+|\[-)?\s*(?:new section\.\s*(?:\+\})?\s*)?(?:section|sec\.|§|\(\w{1,4}\)|article)\s*', re.I)


def starts_sentence(line, prev):
    """This file's own rule: a line starts a sentence when it opens with a heading or a list mark, or the line before it
    ends in . ; : after a word that is not an abbreviation (a dotted run like "K.S.A." or "U.S.C.", "Supp.", "No.")."""
    if HEADING.match(line) or not prev.strip(): return True
    parts = prev.rstrip().rstrip('-]+}').split()
    if not parts: return True   # a line of marks only ("-]") ends what came before
    last = parts[-1]
    if last[-1] not in '.;:': return False
    return not (re.fullmatch(r'(?:[A-Za-z]\.){2,}', last) or last.lower() in ABBREV)


def over_long(extra, found):
    """True when the repeal clauses a prompt shows beyond its cut (`extra` characters, from full_copy's note) are far more
    than the clauses this file finds (`found`): a list run on past its end (second review of #2327)."""
    return extra > 2 * sum(len(c) for c in found) + 2_000


def clauses(t):
    """The stretches of words the prompt must hold: one per keyword hit (end dates left out), list lines included."""
    lines = [NUMBER_EDGE.sub(' ', l) for l in t.split('\n')]
    out = []
    for k, line in enumerate(lines):
        low, prev = line.lower(), (lines[k - 1].lower().rstrip() if k else '')
        split = re.match(r'\s*(?:hereby\s+)?repealed\b', low) and re.search(r'\b(?:is|are|be|hereby)$', prev)
        hit = (re.search(r'\b(?:is|are|be)\s+(?:hereby\s+|each\s+)?repealed\b', low) or split
               or ('repealer' in low and re.search(r'\b(?:section|sec\.)\s*\d', low))   # a "Sec. 170. REPEALERS." head, not a part title
               or 'this bill repeals' in low or 'this act repeals' in low)
        if not hit: continue
        back = ' '.join(lines[max(0, k - 2):k + 1]).lower()
        if any(w in back for w in END_DATE): continue
        x = min(low.find(w) for w in KEYWORDS + ('repeals',) if w in low)
        part = fold(line if len(line) <= 400 else line[max(0, x - 150):x + 150])
        if len(line) <= 400:   # the clause from the start of its sentence (second review of #2327: "... and K.S.A. / 21-6304 are ...")
            j = k
            while j > max(0, k - 8) and not starts_sentence(lines[j], lines[j - 1]): j -= 1
            part = fold(' '.join(lines[j:k + 1]))
        out.append(part)
        if line.rstrip().endswith(':'):
            for nxt in lines[k + 1:k + 41]:
                if BILL_SECTION.match(nxt): break
                if nxt.strip(): out.append(fold(nxt[:400]))
    return [c for c in out if c]


ENACT = re.compile(r'(?i)\bbe\s+it\s+enacted\b|\bdo\s+enact\b|\benacts?\s*:')
TSTART = re.compile(r'(?im)^[ \t]*(?:\d+[ \t]+)?(?:A\s+BILL\b|AN\s+ACT\b|To\s+(?:amend|enact|repeal|create|provide|prohibit|establish|require)\b'
                    r'|relating\s+to\b|A\s+bill\s+to\s+be\s+entitled\b|CONCERNING\b)')


def title_words(t):
    e = ENACT.search(t, 0, 20000)
    s = TSTART.search(t, 0, e.start()) if e else None
    return words(t[s.start():e.start()])[:40] if s else []


def main():
    if '--help' in sys.argv or '-h' in sys.argv: print(__doc__); return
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
        shown, note, _ = br.full_copy(inst, b, root)
        beyond = re.search(r'([\d,]+) characters beyond the', note or '')
        tline = br.official_title(u) if not label and hasattr(br, 'official_title') else ''
        fo = ' '.join(words(shown)); cl = clauses(u); lost = [c for c in cl if ' '.join(words(c)) not in fo]
        tw = title_words(u); tw_s = ' '.join(tw[:-1])
        t_ok = not tw or tw_s in ' '.join(words(tline)) or tw_s in ' '.join(words(shown))
        long_ = bool(beyond) and over_long(int(beyond.group(1).replace(',', '')), cl)
        verdicts = (['loss-repeal'] if lost else []) + ([] if t_ok else ['loss-title']) + (['over-long'] if long_ else [])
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
