"""One list of the web pages saved for any topic, so that the next topic reads them before it searches.

  saved_pages.py add  --manifest <tsv>            columns: file, url, people (ids, spaces), topic, how, date
  saved_pages.py find --words "<regex>" (--people <file of ids> | --person <id>) [--out <tsv>] [--context 1]

`add` writes to <root>/hand-pages.tsv: pages a person saved, or a session opened with the runner present. `find` reads that
file and <root>/pages.tsv (the scan of every topic's folder; its README says how to make it again). A scanned page is read
only when its robots answer starts with "allowed"; a hand-added page always. A hit shows that a page saved for this person
has the words. It never shows who said them: read the page, and check the name, the office and the place.
The scan names nobody on thousands of pages (a guide prints "Doe, Jane"). With --out, those that have the words go to
<out>.nobody.tsv: match them by the name in the address or on the page.
Pages stay where they are and out of the repo; both files hold addresses, hashes and paths under the research folder.
"""
import argparse, csv, hashlib, html, multiprocessing, os, re, sys

csv.field_size_limit(sys.maxsize)
COLS = ['address', 'file', 'hash', 'topic', 'people', 'how', 'date_saved']


def ids_of(cell):
    """pages.tsv parts people with commas, a manifest with spaces. Splitting on spaces alone hid every page listed for more
    than one person: 107,048 of 158,957 person-and-page pairs, until 2026-12-27."""
    return re.findall(r'[^\s,]+', cell)


def text_of(path):
    raw = open(path, encoding='utf-8', errors='replace').read()
    if raw.startswith('%PDF'):
        return ''
    if re.search(r'<(html|body|div|p)\b', raw[:20000], re.I):
        raw = re.sub(r'(?is)<(script|style|noscript)\b.*?</\1>', ' ', raw)
        raw = html.unescape(re.sub(r'<[^>]+>', '\n', raw))
    return raw


def rows(path):
    if not os.path.exists(path):
        return []
    with open(path, encoding='utf-8', newline='') as f:
        return list(csv.DictReader(f, delimiter='\t', quoting=csv.QUOTE_NONE))


def add(root, research, manifest):
    out = os.path.join(root, 'hand-pages.tsv')
    have = rows(out)
    seen = {(r['address'], r['hash']) for r in have}
    new = []
    for r in rows(manifest):
        p = os.path.realpath(r['file'])
        if not p.startswith(os.path.realpath(research) + os.sep):
            sys.exit(f'outside the research folder: {p}')
        if not ids_of(r['people']) or not r['url'].startswith('http') or not r['how'].strip():
            sys.exit(f'people, url and how are needed: {r["file"]}')
        body = open(p, 'rb').read()
        if not text_of(p).strip():
            sys.exit(f'no text in {p}: save the text beside a PDF or picture and add that file')
        k = (r['url'], hashlib.sha256(body).hexdigest())
        if k in seen:
            continue
        seen.add(k)
        new.append(dict(zip(COLS, [k[0], os.path.relpath(p, os.path.realpath(research)), k[1], r['topic'], r['people'], r['how'], r['date']])))
    with open(out, 'w', encoding='utf-8', newline='') as f:
        w = csv.DictWriter(f, COLS, delimiter='\t', quoting=csv.QUOTE_NONE, escapechar='\\', lineterminator='\n')
        w.writeheader()
        w.writerows(have + new)
    print(f'{len(new)} added, {len(have) + len(new)} in {out}')


def scan(job):
    path, words, ctx = job
    try:
        lines = [x.strip() for x in text_of(path).split('\n') if x.strip()]
    except OSError:
        return None
    hits = [i for i, x in enumerate(lines) if re.search(words, x, re.I)]
    return [' / '.join(lines[max(0, i - ctx):i + ctx + 1])[:600] for i in hits[:5]]


def find(root, research, words, people, ctx, out):
    todo, nobody = [], []
    for r in rows(os.path.join(root, 'hand-pages.tsv')):
        todo += [(p, r['address'], r['file'], r['how']) for p in ids_of(r['people']) if p in people]
    for r in rows(os.path.join(root, 'pages.tsv')):
        if r['best'] == 'yes' and r['state'] == 'text' and r['robots'].startswith('allowed'):
            todo += [(p, r['address'], r['file'], r['topic']) for p in ids_of(r['people']) if p in people]
            if not ids_of(r['people']):
                nobody.append(('', r['address'], r['file'], r['topic']))
    files = sorted({t[2] for t in todo + nobody})
    with multiprocessing.Pool() as pool:
        got = dict(zip(files, pool.map(scan, [(os.path.join(research, f), words, ctx) for f in files], 50)))
    gone = [f for f in files if got[f] is None]
    lines, apart = ([(p, a, f, s, h) for p, a, f, s in t for h in (got[f] or [])] for t in (todo, nobody))
    for name, found in ((out, lines), (out and out + '.nobody.tsv', apart)):
        if found is apart and not out:
            continue
        with (open(name, 'w', encoding='utf-8') if name else os.fdopen(os.dup(1), 'w', encoding='utf-8')) as dest:
            print('politician_id\taddress\tfile\tsaved_for\twords', file=dest)
            for x in found:
                print('\t'.join(y.replace('\t', ' ') for y in x), file=dest)
    print(f'{len(people)} people asked, {len({t[0] for t in todo})} have saved pages, {len({t[2] for t in todo})} pages read, '
          f'{len({x[0] for x in lines})} people with the words, {len(gone)} files gone; '
          f'{len({x[1] for x in apart})} pages with the words name nobody' + (f', see {out}.nobody.tsv' if out else ''), file=sys.stderr)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('cmd', choices=['add', 'find'])
    ap.add_argument('--research', default=os.path.expanduser('~/Documents/GitHub/.planning/research'))
    ap.add_argument('--root', help='default: <research>/person-pages')
    for o in ('--manifest', '--words', '--people', '--person', '--out'):
        ap.add_argument(o)
    ap.add_argument('--context', type=int, default=1)
    a = ap.parse_args()
    root = a.root or os.path.join(a.research, 'person-pages')
    if a.cmd == 'add':
        if not a.manifest:
            ap.error('add needs --manifest')
        return add(root, a.research, a.manifest)
    if not a.words or not (a.people or a.person):
        ap.error('find needs --words and --people or --person')
    ids = {a.person} if a.person else {x.split('\t')[0].strip() for x in open(a.people, encoding='utf-8') if x.strip()}
    find(root, a.research, a.words, ids, a.context, a.out)


if __name__ == '__main__':
    main()
