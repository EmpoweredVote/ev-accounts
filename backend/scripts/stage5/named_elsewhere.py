#!/usr/bin/env python3
"""named_elsewhere.py - saved pages that NAME a person but were saved for somebody else.

  python3 -I scripts/stage5/named_elsewhere.py --words "<regex>" --people <tsv: politician_id, full_name> --out <json>
          [--tied <tsv of `page -- find`>] [--research <folder>] [--near 4500]

`npm run page -- find` knows only the people a page was saved for, and a reader who gets passages cut near a name misses
an answer that stands further down. Homelessness, 2026-12-28: a newspaper questionnaire saved for one candidate held the
answers of another (listed with a middle initial), and a third person's own questionnaire never matched the word filter
of the topic it was saved for. Reads every text file in a `pages` or `saved-pages` folder under --research once.
A page counts when it prints the first and last name (middle names, initials and accents ignored) and one of the words
up to --near characters after the name, or anywhere on it when the name stands in the first 400 characters.
Local files only: a page that is only in the store is not read here. A hit is a lead: check the speaker and the state.
"""
import argparse, collections, csv, html, json, multiprocessing, os, re, sys, unicodedata

SUFFIX = re.compile(r',?\s+(jr|sr|ii|iii|iv)\.?$', re.I)
SKIP = ('.pdf', '.png', '.jpg', '.json', '.tsv')


def fold(s):
    return unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()


def ends(full):
    """First and last name, lower case: 'Michael W. Sugar' -> ('michael', 'sugar')."""
    n = fold(re.sub(r'"[^"]*"', '', SUFFIX.sub('', full.strip()))).split()
    return (n[0], n[-1]) if len(n) > 1 else None


def pattern(names):
    alt = lambda k: '|'.join(sorted({re.escape(n[k]) for n in names}, key=len, reverse=True))
    return re.compile(rf'\b({alt(0)})\s+(?:[a-z.\'"()-]{{1,14}}\s+){{0,2}}?({alt(1)})\b')


def plain(raw):
    if '<' in raw[:3000]:
        raw = re.sub(r'(?s)<(script|style)\b.*?</\1>|<[^>]{0,400}>', ' ', raw)
    return re.sub(r'\s+', ' ', html.unescape(raw))


def hits(text, words, by, big, near):
    """{politician_id: [(distance, passage)]} for one page."""
    # Folding must not move a character: it is done one character at a time.
    t = ''.join(c if c.isascii() else (fold(c) or ' ')[:1] for c in text).lower()
    at = [m.start() for m in words.finditer(t)]
    out = {}
    if not at:
        return out
    for m in big.finditer(t):
        for p in by.get((m[1], m[2]), ()):
            for k in at:
                d = k - m.start()
                if -400 < d < near or (m.start() < 400 and d >= near):
                    out.setdefault(p, {}).setdefault(k, (d, text[max(0, k - 300):k + 500]))
                    if abs(d) < abs(out[p][k][0]):
                        out[p][k] = (d, out[p][k][1])
    return {p: [v[k] for k in sorted(v)] for p, v in out.items()}


def files(research):
    best = {}
    for d, dirs, names in os.walk(research):
        dirs[:] = [x for x in dirs if not os.path.islink(os.path.join(d, x))]
        if not any(x.startswith(('pages', 'saved-pages')) for x in os.path.relpath(d, research).split(os.sep)):
            continue
        for f in names:
            if not f.endswith(SKIP):
                stem = os.path.join(d, re.sub(r'\.(txt|html?|raw)$', '', f))
                if stem not in best or f.endswith('.txt'):
                    best[stem] = os.path.join(d, f)
    return sorted(best.values())


def start(words, by, big, near):
    global JOB
    JOB = (re.compile(words, re.I), by, big, near)


def one(path):
    words, by, big, near = JOB
    try:
        with open(path, errors='replace') as f:
            raw = f.read(4_000_000)
    except OSError:
        return path, None
    return path, hits(plain(raw), words, by, big, near) if words.search(raw) else {}


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--words', required=True); a.add_argument('--people', required=True); a.add_argument('--out', required=True)
    a.add_argument('--tied'); a.add_argument('--near', type=int, default=4500)
    a.add_argument('--research', default=os.path.expanduser('~/Documents/GitHub/.planning/research'))
    a = a.parse_args()
    csv.field_size_limit(10 ** 9)
    read = lambda p: list(csv.DictReader(open(p, encoding='utf-8'), delimiter='\t', quoting=csv.QUOTE_NONE))
    people = {r['politician_id']: r['full_name'] for r in read(a.people)}
    by = collections.defaultdict(list)
    for p, n in people.items():
        if ends(n):
            by[ends(n)].append(p)
    if not by:
        sys.exit('no names in --people (columns politician_id and full_name)')
    tied = {(r['politician_id'], r['file']) for r in read(a.tied)} if a.tied else set()
    F = files(a.research)
    if not F:
        sys.exit(f'no saved pages under {a.research}: this is not "nothing found"')
    with multiprocessing.Pool(initializer=start, initargs=(a.words, dict(by), pattern(list(by)), a.near)) as pool:
        got = list(pool.imap_unordered(one, F, 200))
    rows = [dict(politician_id=p, full_name=people[p], file=os.path.relpath(f, a.research), passages=v)
            for f, h in got if h for p, v in h.items() if (p, os.path.relpath(f, a.research)) not in tied]
    with open(a.out, 'w', encoding='utf-8') as f:
        json.dump(rows, f, indent=0, ensure_ascii=False)
    print(f'{len(F)} pages read, {sum(h is None for _, h in got)} could not be opened; {len(rows)} new person-pages, {len({r["politician_id"] for r in rows})} people')


if __name__ == '__main__':
    main()
