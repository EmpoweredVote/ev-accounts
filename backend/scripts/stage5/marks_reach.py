"""Reach gate for change marks (W1 C1, 2026-12-18): do the struck and added words a bill's saved copies carry on disk
reach the whole-bill text the reader prompt is built from (bill_readers.full_copy)?

usage: python3 -I scripts/stage5/marks_reach.py [<bill>... | --bills <file>] [--truth <tsv>] [--store <dir>]
                                                [--saved-root <dir>] [--texts <dir>]... [--defects <tsv>]

For each bill (default: the bills of the gun-policy answer key, --truth's `bill` column) it prints one row:
  bill | marks on disk (add, strike) and the file holding them | marks in the prompt's whole-bill text (add, strike) |
  verdict | reason
Marks on disk are counted by this file's own detectors, not by the converter under test, over EVERY saved version of
the bill: `<bill>.*` beside the instrument's saved copy and in each --texts folder (default the gun-policy LegiScan
texts folder). HTML: <s>/<strike>/<del>, line-through (inline or a stylesheet class); <u>/<ins>, underline (inline, or
a stylesheet class on a page that also strikes by class, never a head/title class), California's `blue_text`; an
element counts only when it holds a letter or digit. PDF: its `.marks.json` sidecar's struck/added counts. Text (.txt,
and a PDF read with pdftotext): `{+ +}` / `[+ +]` adds and `[- -]` strikes (the `# ` header line is skipped), plus,
only when the document prints its own legend, lines of CAPITALS in the law text as adds (Maryland, Colorado) and
[bracketed] runs as strikes (Maryland). Colorado's dashed-through deletions are not readable from the text: the
reason column says so.

Verdicts: `ok` (each kind of mark found on disk is in the prompt); `loss-add` / `loss-strike` (a kind found on disk is
missing from the prompt); `none` (no marks on disk nor in the prompt). A `loss-*` or `none` row passes only when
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
MD_ADD = re.compile(r'CAPITALS INDICATE MATTER ADDED TO EXISTING LAW')
MD_DEL = re.compile(r'\[Brackets\] indicate matter deleted from existing law', re.I)
CO_ADD = re.compile(r'Capital letters(?: or bold & italic numbers)? indicate new material added to existing law', re.I)
CO_DASH = re.compile(r'dashes\s+through words(?: or numbers)? indicate deletions', re.I)
BOILER = re.compile(r'^\s*(?:SECTION \d|SEC\. \d|(?:HOUSE|SENATE) BILL|PAGE \d|EXPLANATION|\[Brackets\]|BE IT ENACTED|\*[hs]b\d)', re.I)
CAPS_LINE = re.compile(r'(?:\b[A-Z][A-Z\'’–-]+\b[\s,;:.()0-9–-]*){3,}')


def _inner_has_word(s): return bool(WORDY.search(re.sub(r'<[^>]+>', '', s)))


def html_counts(page):
    """(add, strike) elements with a letter or digit in them, read from the markup itself."""
    css = ' '.join(re.findall(r'(?is)<style[^>]*>(.*?)</style\s*>', page))
    strike_cls, under_cls = set(), set()
    for sel, body in re.findall(r'([^{}]+)\{([^}]*)\}', css):
        names = {c.lower() for c in re.findall(r'\.([\w-]+)', sel)}
        if re.search(r'(?i)line-through', body): strike_cls |= names
        elif re.search(r'(?i)text-decoration[^;]*underline', body): under_cls |= names
    add_cls = {c for c in under_cls if not re.search(r'head|title', c)} - strike_cls if strike_cls else set()
    add_cls |= {'blue_text'}
    body = re.sub(r'(?is)<(script|style)\b.*?</\1\s*>', ' ', page)
    if re.search(r'(?i)</head\s*>', body): body = re.sub(r'(?is)<head\b.*?</head\s*>', ' ', body)
    add = strike = 0
    for m in re.finditer(r'(?is)<(s|strike|del|u|ins|span|font|div|p)\b([^>]*)>(.*?)</\1\s*>', body):
        tag, attrs, inner = m.group(1).lower(), m.group(2).lower(), m.group(3)
        if not _inner_has_word(inner): continue
        cm = re.search(r'class\s*=\s*(?:"([^"]*)"|\'([^\']*)\'|([^\s>]+))', attrs)
        cls = set(''.join(g or '' for g in cm.groups()).split()) if cm else set()
        if tag in ('s', 'strike', 'del') or 'line-through' in attrs or cls & strike_cls: strike += 1
        elif tag in ('u', 'ins') or re.search(r'text-decoration\s*:[^;"]*underline', attrs) or cls & add_cls: add += 1
    return add, strike


def legend_counts(text):
    """(add, strike, why) from a document's own printed legend: lines of CAPITALS in the law text (after 'as follows:')
    as adds, [bracketed] runs as strikes. (0, 0, '') without a legend."""
    add_legend, del_legend = MD_ADD.search(text) or CO_ADD.search(text), MD_DEL.search(text)
    if not (add_legend or del_legend): return 0, 0, ''
    add = strike = 0
    for region in re.split(r'as follows:', text)[1:]:
        region = re.split(r'(?m)^SECTION \d+\.', region)[0]
        for line in region.split('\n'):
            if BOILER.match(line): continue
            if add_legend and CAPS_LINE.search(line): add += 1
            if del_legend: strike += len([b for b in re.findall(r'\[([^\[\]]{1,400})\]', line) if WORDY.search(b) and b != 'Brackets'])
    why = 'legend: ' + ('capitals added' if add_legend else '') + (' + brackets deleted' if del_legend else '')
    if CO_DASH.search(text): why += '; dashed-through deletions not readable'
    return add, strike, why


def text_counts(text):
    if text.startswith('# '): text = text.split('\n', 1)[1] if '\n' in text else ''
    add = len([m for m in re.findall(r'\{\+(.*?)\+\}|\[\+(.*?)\+\]', text, re.S) if WORDY.search(''.join(m))])
    strike = len([m for m in re.findall(r'\[-(.*?)-\]', text, re.S) if WORDY.search(m)])
    la, ls, why = legend_counts(text)
    return add + la, strike + ls, why


def disk_files(bill, saved, dirs):
    seen, out = set(), []
    for d in ([os.path.dirname(saved)] if saved else []) + dirs:
        for f in sorted(glob.glob(os.path.join(d, glob.escape(bill) + '.*'))):
            if f.endswith('.marks.json') or os.path.realpath(f) in seen: continue
            seen.add(os.path.realpath(f)); out.append(f)
    if saved and os.path.exists(saved) and os.path.realpath(saved) not in seen: out.append(saved)
    return out


def file_counts(f):
    ext = f.rsplit('.', 1)[-1].lower()
    if ext in ('htm', 'html'):
        raw = open(f, 'rb').read()
        try: page = raw.decode('utf-8')
        except UnicodeDecodeError: page = raw.decode('cp1252', errors='replace')
        return (*html_counts(page), '')
    if ext == 'pdf':
        add = strike = 0
        try:
            d = json.load(open(f + '.marks.json')); add, strike = int(d.get('added') or 0), int(d.get('struck') or 0)
        except (OSError, ValueError): pass
        r = subprocess.run(['pdftotext', '-enc', 'UTF-8', f, '-'], capture_output=True, text=True)
        la, ls, why = legend_counts(r.stdout) if r.returncode == 0 else (0, 0, '')
        return add + la, strike + ls, why
    if ext == 'txt': return text_counts(open(f, errors='replace').read())
    return 0, 0, ''


def prompt_counts(text):
    if not text: return 0, 0
    return (len([m for m in re.findall(r'\{\+(.*?)\+\}', text, re.S) if WORDY.search(m)]),
            len([m for m in re.findall(r'\[-(.*?)-\]', text, re.S) if WORDY.search(m)]))


def read_defects(path):
    out = {}
    if not os.path.exists(path): return out
    for line in open(path):
        if not line.strip() or line.startswith('#') or line.startswith('bill\t'): continue
        p = line.rstrip('\n').split('\t')
        if len(p) < 3 or not p[2].strip(): sys.exit(f'{path}: a defect needs bill, verdict and a reason: {line!r}')
        out[(p[0], p[1])] = p[2]
    return out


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
            best = (0, 0, '', '')
            for f in disk_files(b, saved, dirs):
                a, s, why = file_counts(f)
                if (a > 0) + (s > 0) > (best[0] > 0) + (best[1] > 0) or ((a > 0) + (s > 0) == (best[0] > 0) + (best[1] > 0) and a + s > best[0] + best[1]):
                    best = (a, s, os.path.basename(f), why)
            whole, note, _ = br.full_copy(inst, b, root)
            pa, ps = prompt_counts(whole)
            v, reasons = [], []
            if best[0] and not pa: v.append('loss-add'); reasons.append(f'added words marked in {best[3] or best[2]} are not in the prompt')
            if best[1] and not ps: v.append('loss-strike'); reasons.append(f'struck words marked in {best[3] or best[2]} are not in the prompt')
            if not (best[0] or best[1] or pa or ps): v.append('none'); reasons.append('no change marks on disk' + ('' if whole is not None else f'; no whole copy: {note}'))
            if not v: v.append('ok')
            if best[3]: reasons.append(best[3])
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
