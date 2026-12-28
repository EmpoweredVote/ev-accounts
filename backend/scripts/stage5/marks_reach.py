"""Reach gate for change marks (W1 C1, 2026-12-18): do the struck and added words a bill's saved copies carry on disk
reach the whole-bill text the reader prompt is built from (bill_readers.full_copy)?

usage: python3 -I scripts/stage5/marks_reach.py [<bill>... | --bills <file>] [--truth <tsv>] [--store <dir>]
                                                [--saved-root <dir>] [--texts <dir>]... [--defects <tsv>]

For each bill (default: the bills of the gun-policy answer key, --truth's `bill` column) it prints one row:
  bill | marks on disk (add, strike) and the file holding them | marks in the prompt's whole-bill text (add, strike) |
  verdict | reason
Marks on disk are counted by this file's own detectors, not by the converter under test, over EVERY saved version of
the bill: `<bill>.*` beside the instrument's saved copy and in each --texts folder (default the gun-policy LegiScan
texts folder); each kind (added, struck) is taken from the version that shows it most. A printed legend (South
Carolina's "Indicates Matter Stricken" / "Indicates New Matter", Florida's CODING line) is never a mark. HTML: <s>/<strike>/<del>, line-through (inline or a stylesheet class); <u>/<ins>, underline (inline, or
a stylesheet class on a page that also strikes by class, never a head/title class), California's `blue_text`, South Carolina's `scinsert`/`scstrike`; an
element is counted on its own (an HTML parser), when it holds a letter or digit. PDF: the runs in its `.marks.json`
sidecar's text. Text (.txt,
and a PDF read with pdftotext): `{+ +}` / `[+ +]` adds and `[- -]` strikes (the `# ` header line is skipped), plus,
only when the document prints its own legend, lines of CAPITALS in the law text as adds (Maryland, Colorado) and
[bracketed] runs as strikes (Maryland), counted apart (the reason column) and never a loss, since the prompt passes them
through unconverted (D27); the disk columns count drawn and HTML marks only. Colorado's dashed-through deletions are not readable from the text: the
reason column says so.

Verdicts: `ok` (each kind of mark found on disk is in the prompt); `loss-add` / `loss-strike` (a kind found on disk is
missing from the prompt); `none` (no marks on disk nor in the prompt); `own-style` (the document marks changes in its
own printed style, MD/CO capitals and brackets, and the prompt shows it unconverted with its legend: decision D27) or
`loss-legend` (such a document's legend is not in the prompt). A `loss-*`, `none` or `own-style` row passes only when
--defects (default fixtures/marks-reach-defects.tsv, columns bill, verdict, reason) lists that bill with that verdict
and a reason; otherwise exit 1. A listed defect that no longer occurs is printed as STALE (exit 0: delete the line).
The whole-bill text is built with STAGE5_NO_NODE=1, so a missing PDF sidecar is never made here."""
import glob, json, os, re, subprocess, sys

os.environ['STAGE5_NO_NODE'] = '1'
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from _args import opt, opts
import bill_readers as br, bill_table

USAGE = __doc__.split('\n\n')[1]
GH = os.path.expanduser('~/Documents/GitHub')
TRUTH = os.path.join(GH, '.planning/research/bill-reader-calibration/truth-gun-policy.tsv')
TEXTS = os.path.join(GH, '.planning/research/s3-prep-gun-policy/stage5/legiscan/texts')
DEFECTS = os.path.join(HERE, 'fixtures', 'marks-reach-defects.tsv')

WORDY = re.compile(r'[A-Za-z0-9]')
# a document's printed legend is not a change: South Carolina's "Indicates Matter Stricken" / "Indicates New Matter",
# Florida House's CODING line ("Words stricken are deletions; words underlined are additions")
LEGEND_WORDS = re.compile(r'(?i)^\s*(?:Indicates Matter Stricken|Indicates New Matter)\s*$')
CODING_WORDS = re.compile(r'(?i)^\s*(?:stricken|underlined)\s*$')


def is_change(inner, line=''):
    plain = re.sub(r'<[^>]+>', '', inner)
    if not WORDY.search(plain) or LEGEND_WORDS.match(plain): return False
    return not (CODING_WORDS.match(plain) and 'CODING' in line)


def runs(text, pattern):
    """The marked runs of `pattern` in text that are changes (not a printed legend), each judged with its own line."""
    out = []
    for m in re.finditer(pattern, text, re.S):
        a = text.rfind('\n', 0, m.start()) + 1; b = text.find('\n', m.end()); b = len(text) if b < 0 else b
        if is_change(next(g for g in m.groups() if g is not None), text[a:b]): out.append(m)
    return out
MD_ADD = re.compile(r'CAPITALS INDICATE MATTER ADDED TO EXISTING LAW')
MD_DEL = re.compile(r'\[Brackets\] indicate matter deleted from existing law', re.I)
CO_ADD = re.compile(r'Capital letters(?: or bold & italic numbers)? indicate new material added to existing law', re.I)
CO_DASH = re.compile(r'dashes\s+through words(?: or numbers)? indicate deletions', re.I)
BOILER = re.compile(r'^\s*(?:SECTION \d|SEC\. \d|(?:HOUSE|SENATE) BILL|PAGE \d|EXPLANATION|\[Brackets\]|BE IT ENACTED|\*[hs]b\d)', re.I)
CAPS_LINE = re.compile(r'(?:\b[A-Z][A-Z\'’–-]+\b[\s,;:.()0-9–-]*){3,}')




def html_counts(page):
    """(add, strike): each mark element (<s>/<strike>/<del>, line-through; <u>/<ins>, underline, an added-words class,
    California's blue_text) counted on its own, read with a parser so a mark inside a <p>/<div>/<font> is seen (review
    of #2319: a regex over outer elements swallowed them). A mark counts when its words hold a letter or digit and are
    not a printed legend; a mark nested in a mark of the same kind is part of it."""
    from html.parser import HTMLParser
    css = ' '.join(re.findall(r'(?is)<style[^>]*>(.*?)</style\s*>', page))
    strike_cls, under_cls = set(), set()
    for sel, body in re.findall(r'([^{}]+)\{([^}]*)\}', css):
        names = {c.lower() for c in re.findall(r'\.([\w-]+)', sel)}
        if re.search(r'(?i)text-decoration(?:-line)?\s*:[^;]*line-through', body): strike_cls |= names
        elif re.search(r'(?i)text-decoration[^;]*underline', body): under_cls |= names
    add_cls = ({c for c in under_cls if not re.search(r'head|title', c)} - strike_cls if strike_cls else set()) | {'blue_text', 'scinsert'}
    strike_cls |= {'scstrike'}
    hidden = {'script', 'style'} | ({'head'} if re.search(r'(?i)</head\s*>', page) else set())
    VOID = {'br', 'img', 'hr', 'meta', 'link', 'input', 'col', 'area', 'base', 'wbr', 'source', 'track', 'param', 'embed'}

    class P(HTMLParser):
        def __init__(self):
            super().__init__(convert_charrefs=True)
            self.text, self.stack, self.add, self.strike, self.skip = [], [], 0, 0, 0

        def handle_starttag(self, tag, attrs):
            tag = tag.lower()
            if tag == 'br': self.text.append('\n')
            if tag in VOID: return
            a = {k.lower(): (v or '') for k, v in attrs}
            style, cls = a.get('style', '').lower(), set(a.get('class', '').lower().split())
            kind = ('s' if tag in ('s', 'strike', 'del') or re.search(r'(?i)text-decoration(?:-line)?\s*:[^;]*line-through', style) or cls & strike_cls else
                    'a' if tag in ('u', 'ins') or re.search(r'text-decoration\s*:[^;]*underline', style) or cls & add_cls else '')
            inside = any(k == kind for _, k, _ in self.stack) if kind else False
            self.stack.append((tag, '' if inside else kind, len(self.text)))
            self.skip += tag in hidden

        def handle_endtag(self, tag):
            tag = tag.lower()
            if tag in VOID or not any(t == tag for t, _, _ in self.stack): return
            while self.stack:
                t, kind, start = self.stack.pop()
                self.skip -= t in hidden
                if kind:
                    words, head, i = ''.join(self.text[start:]), [], start - 1
                    while i >= 0 and '\n' not in self.text[i]: head.append(self.text[i]); i -= 1
                    if i >= 0: head.append(self.text[i].rsplit('\n', 1)[1])
                    line = ''.join(reversed(head)) + words   # the line the mark starts on, to the mark's end
                    if is_change(words, line):
                        if kind == 's': self.strike += 1
                        else: self.add += 1
                if t == tag: break
            if tag in ('p', 'div', 'tr', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'table'): self.text.append('\n')

        def handle_data(self, data):
            if not self.skip: self.text.append(data)

    p = P(); p.feed(re.sub(r'(?i)<(/?)title\b', r'<\1x-title', page)); p.close()
    while p.stack: p.handle_endtag(p.stack[-1][0])
    return p.add, p.strike


def legend_counts(text):
    """(add, strike, why) from a document's own printed legend: lines of CAPITALS in the law text (after 'as follows:')
    as adds, [bracketed] runs as strikes. (0, 0, '') without a legend."""
    add_legend, del_legend = MD_ADD.search(text) or CO_ADD.search(text), MD_DEL.search(text)
    if not (add_legend or del_legend): return 0, 0, ''
    add = strike = 0
    for region in re.split(r'as follows:', text)[1:]:
        region = re.split(r'(?m)^\s*(?:\d+\s+)?SECTION \d+\.', region)[0]
        for line in region.split('\n'):
            if BOILER.match(line): continue
            if add_legend and CAPS_LINE.search(line): add += 1
            if del_legend: strike += len([b for b in re.findall(r'\[([^\[\]]{1,400})\]', line) if WORDY.search(b) and b != 'Brackets'])
    why = 'legend: ' + ('capitals added' if add_legend else '') + (' + brackets deleted' if del_legend else '')
    if CO_DASH.search(text): why += '; dashed-through deletions not readable'
    return add, strike, why


def text_counts(text):
    """(add, strike, legend_add, legend_strike, why): drawn marks apart from a printed legend's capitals/brackets."""
    if text.startswith('# '): text = text.split('\n', 1)[1] if '\n' in text else ''
    add = len(runs(text, r'\{\+(.*?)\+\}|\[\+(.*?)\+\]'))
    strike = len(runs(text, r'\[-(.*?)-\]'))
    return (add, strike, *legend_counts(text))


def disk_files(bill, saved, dirs):
    seen, out = set(), []
    for d in ([os.path.dirname(saved)] if saved else []) + dirs:
        for f in sorted(glob.glob(os.path.join(d, glob.escape(bill) + '.*'))):
            if f.endswith('.marks.json') or os.path.realpath(f) in seen: continue
            seen.add(os.path.realpath(f)); out.append(f)
    if saved and os.path.exists(saved) and os.path.realpath(saved) not in seen: out.append(saved)
    return out


def file_counts(f):
    """(add, strike, legend_add, legend_strike, why). add/strike are drawn or HTML marks; the legend pair is a document's
    printed capitals/brackets (MD/CO), which the prompt passes through unconverted (D27), so they are never a loss."""
    ext = f.rsplit('.', 1)[-1].lower()
    if ext in ('htm', 'html'):
        raw = open(f, 'rb').read()
        try: page = raw.decode('utf-8')
        except UnicodeDecodeError: page = raw.decode('cp1252', errors='replace')
        return (*html_counts(page), 0, 0, '')
    if ext == 'pdf':
        add = strike = 0
        try:   # the sidecar's own counts are characters and include a printed legend: count its text's runs instead
            d = json.load(open(f + '.marks.json')); add, strike = text_counts(d.get('text') or '')[:2]
        except (OSError, ValueError): pass
        r = subprocess.run(['pdftotext', '-enc', 'UTF-8', f, '-'], capture_output=True, text=True)
        la, ls, why = legend_counts(r.stdout) if r.returncode == 0 else (0, 0, '')
        return add, strike, la, ls, why
    if ext == 'txt': return text_counts(open(f, errors='replace').read())
    return 0, 0, 0, 0, ''


def prompt_counts(text):
    if not text: return 0, 0
    return len(runs(text, r'\{\+(.*?)\+\}')), len(runs(text, r'\[-(.*?)-\]'))


def read_defects(path):
    out = {}
    if not os.path.exists(path): return out
    for line in open(path):
        if not line.strip() or line.startswith('#') or line.startswith('bill\t'): continue
        p = line.rstrip('\n').split('\t')
        if len(p) < 3 or not p[2].strip(): sys.exit(f'{path}: a defect needs bill, verdict and a reason: {line!r}')
        out[(p[0], p[1])] = p[2]
    return out


def legend_verdict(v, reasons, why_all, whole, pa, ps):
    """D27: a copy in its own printed style is passed through, its legend quoted. own-style is added BESIDE a real loss
    (loss-add / loss-strike stay), and a prompt that shows our own marks but no legend (it was built from another,
    marked copy) is not a legend loss (third review of #2319)."""
    if not why_all.startswith('legend'): return v, reasons
    shown = bool(whole) and bool(MD_ADD.search(whole) or CO_ADD.search(whole) or MD_DEL.search(whole))
    if not shown and (pa or ps): return v, reasons
    v = [k for k in v if k not in ('ok', 'none')] + (['own-style'] if shown else ['loss-legend'])
    reasons = ['own-style marks; not converted' if shown else "the document's own legend is not in the prompt"] + reasons
    return v, reasons


def main():
    bills = [a for a in sys.argv[1:] if re.match(r'^[A-Z]{2}-', a)]
    if opt('--bills'): bills += [x for x in open(opt('--bills')).read().split() if x]
    if not bills:
        rows = [l.rstrip('\n').split('\t') for l in open(opt('--truth', TRUTH))]
        bills = sorted({r[0] for r in rows[1:] if r and r[0]})
    paths = bill_table.instrument_paths(opt('--store', bill_table.STORE))
    root = opt('--saved-root', br.SAVED_ROOT)
    dirs = opts('--texts') or [TEXTS]
    dpath = opt('--defects', DEFECTS); defects = read_defects(dpath)
    print('bill\tdisk_add\tdisk_strike\tdisk_file\tprompt_add\tprompt_strike\tfull_chars\tverdict\treason')
    tally, unlisted, used = {}, [], set()
    for b in bills:
        if b not in paths:
            print(f'{b}\t-\t-\t-\t-\t-\t0\tnone\tno instrument file in the store'); v, reasons = ['none'], ['no instrument']
        else:
            inst = json.load(open(paths[b]))
            rel = ((inst.get('provenance') or {}).get('saved_copy') or {}).get('path')
            saved = (rel if os.path.isabs(rel) else os.path.join(root, rel)) if rel else None
            # each kind is read from the saved version that shows it most: one version can show the adds, another the strikes
            fa, fs, why_all, leg, legf = (0, ''), (0, ''), '', [0, 0], ['', '']
            for f in disk_files(b, saved, dirs):
                a, s, la, ls, why = file_counts(f)
                if a > fa[0]: fa = (a, os.path.basename(f))
                if s > fs[0]: fs = (s, os.path.basename(f))
                if la > leg[0]: leg[0], legf[0] = la, os.path.basename(f)
                if ls > leg[1]: leg[1], legf[1] = ls, os.path.basename(f)
                why_all = why_all or why
            best = (fa[0], fs[0], ' + '.join(dict.fromkeys(n for n in (fa[1], fs[1]) if n)), why_all)
            whole, note, _ = br.full_copy(inst, b, root)
            pa, ps = prompt_counts(whole)
            # printed capitals/brackets are passed through (D27) only when the prompt shows that copy's legend; when the
            # prompt was built from another copy they must reach it as marks like any other (fourth review of #2319)
            shown = bool(whole) and bool(MD_ADD.search(whole) or CO_ADD.search(whole) or MD_DEL.search(whole))
            if not shown:
                if leg[0] > fa[0]: fa = (leg[0], legf[0])
                if leg[1] > fs[0]: fs = (leg[1], legf[1])
                best = (fa[0], fs[0], ' + '.join(dict.fromkeys(n for n in (fa[1], fs[1]) if n)), why_all)
            v, reasons = [], []
            if best[0] and not pa: v.append('loss-add'); reasons.append(f'added words marked in {fa[1]} are not in the prompt')
            if best[1] and not ps: v.append('loss-strike'); reasons.append(f'struck words marked in {fs[1]} are not in the prompt')
            if not (best[0] or best[1] or pa or ps): v.append('none'); reasons.append('no drawn or HTML change marks on disk' + ('' if whole is not None else f'; no whole copy: {note}'))
            if not v: v.append('ok')
            v, reasons = legend_verdict(v, reasons, why_all, whole, pa, ps)
            if best[3]: reasons.append(f'{best[3]} (printed: {leg[0]} capital line(s), {leg[1]} bracket run(s))')
            if whole is None and v != ['none']: reasons.append(f'no whole copy: {note}')
            print(f'{b}\t{best[0]}\t{best[1]}\t{best[2] or "-"}\t{pa}\t{ps}\t{len(whole or "")}\t{",".join(v)}\t{"; ".join(reasons)}')
        for k in v:
            tally[k] = tally.get(k, 0) + 1
            if k == 'ok': continue
            if (b, k) in defects: used.add((b, k))
            else: unlisted.append(f'{b} {k}')
    print(f'\nSUMMARY {len(bills)} bill(s): ' + ', '.join(f'{k} {n}' for k, n in sorted(tally.items())))
    listed = sum(1 for k in used)
    print(f'written defects matched: {listed} (from {dpath})')
    for key in sorted(set(defects) - used):
        if key[0] in bills: print(f'STALE defect {key[0]} {key[1]}: no longer occurs; delete its line')
    if unlisted:
        print(f'NOT A WRITTEN DEFECT ({len(unlisted)}): ' + ', '.join(unlisted)); sys.exit(1)
    print('every loss and every bill with no marks is a written defect')


if __name__ == '__main__':
    main()
