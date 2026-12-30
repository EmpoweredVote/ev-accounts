"""link_copies.py: give a finding a pointer to our private copy of its page. The body of `saved_pages.py link`.

`url` stays the original address and is all a voter ever sees. The pointer is provenance.saved_copy = {path: "saved-pages/<sha256>",
sha256}: the file in the private store (CA_0799) that proves the words when the site changes. It is written only when the
finding's own passage stands on that copy, letter for letter apart from punctuation, case and spacing; an ellipsis parts it into pieces
that must all be there, in order. What the page itself puts between the words is read past (`clean`): "he said" between two halves of a
quotation, page, footnote and line numbers. A PDF is read a second time column by column. The speaker's own words are never
read past: a passage that leaves some out needs an ellipsis (2026-12-27, 98 quotes looked at one by one). A finding without a passage gets none: nothing would show that the copy holds what it says.
A new finding on a site that bars our tools may stand only on a page a person opened. Two sessions read such a copy and wrote
`curl` as the method (2026-12-27, 8 findings), so when the words stand on a hand-saved copy the method is set right here too.
Runs again at any time: a finding that has a pointer is left alone. It opens no web page."""
import collections, html, json, os, re, subprocess, sys, unicodedata
import multiprocessing
import page_store as ps
from _barred import refused_from  # noqa: E402


def flat(t): return ' '.join(re.sub(r'[^\w]+', ' ', unicodedata.normalize('NFKC', t).lower().replace('\u2019', '').replace("'", '')).split())


def pieces(passage): return [p for p in (flat(x) for x in re.split(r'\u2026|\.\s?\.\s?\.|\[[^\]]*\]|\s/\s', passage)) if p]


def letters(t): return re.sub(r'[\W_]+', '', t)


def stands(want, text):
    """Every piece, in order, letter for letter; and enough words to prove anything. Spaces do not count: a tag or an
    apostrophe parts a word on one side only ("that ' s"). `text` holds letters only."""
    at = 0
    if sum(len(p.split()) for p in want) < 4: return False
    for p in map(letters, want):
        i = text.find(p, at)
        if i < 0: return False
        at = i + len(p)
    return True


SAYS = re.compile(r"\b(said|says|say|told|wrote|writes|added|adds|argued|argues|posted|tweeted|continued|explained|stated)\b", re.I)
TAG = re.compile(r'(?<=[,.?!\u2013\u2014-])["\u201d]([^"\u201c\u201d]{2,220})["\u201c](?=\s*[\w\'\u2018])')


def clean(t):
    """The page without what is not the speaker's: [[Page H1]], footnote numbers, the line numbers of a transcript, and "he said"
    between a closing and an opening quotation mark. One verb of saying only: with two, the second half may be another person's."""
    t = re.sub(r'\[\[Page [^\]]*\]\]', ' ', t); t = re.sub(r'(?<=[a-z][.,;])\d{1,2}(?=\s)', '', t)
    L, run = t.split('\n'), []
    def drop():
        if len(run) >= 5:
            for i in run: L[i] = re.sub(r'^\s*\d+', '', L[i])
    for i, l in enumerate(L):   # 1, 2, 3 ... at the start of at least five lines: figures of a table do not count up
        m = re.match(r'\s*(\d{1,2})(\s{2,}|$)', l)
        if not m: continue
        if not run or int(m[1]) != last + 1: drop(); run = []
        run.append(i); last = int(m[1])
    drop()
    return TAG.sub(lambda m: ' ' if len(SAYS.findall(m[1])) == 1 and len(m[1].split()) <= 30 else m[0], '\n'.join(L))


def on_page(passage, text, ready=None):
    """Does the passage stand on this page? Three words prove something only as a whole line: a heading, an answer in a survey."""
    want = pieces(passage)
    if len(want) == 1 and len(want[0].split()) == 3: return any(letters(flat(l)) == letters(want[0]) for l in text.split('\n') if len(l) < 200)
    return any(stands(want, t) for t in ready or readings(text))


def readings(text): return [letters(flat(text)), letters(flat(clean(text)))]


def by_column(pdf):
    try: return subprocess.run(['pdftotext', '-', '-'], input=pdf, capture_output=True).stdout.decode('utf-8', 'replace')
    except FileNotFoundError: return ''   # as ps.page_text: without the program a PDF has no text here


def too_short(passage): return sum(len(p.split()) for p in pieces(passage)) < 4   # "pro-choice", "Yes.": somebody reads it on the page


def look(job):
    """(sha256, [finding keys whose passage stands on this copy])"""
    sha, path, text, wants = job
    if text is None:
        try:
            with open(path, 'rb') as f: b = f.read()
        except OSError: return sha, None
        if ps.sha(b) != sha: return sha, None
        text = ps.page_text(b)
    text = html.unescape(html.unescape(text))   # older scans kept a page's text with its web codes in it ("I&#8217;m&nbsp;also"), some written twice
    ready = readings(text)
    return sha, [k for k, w in wants if on_page(w, text, ready)]


def mislabelled(x):
    v = x['provenance']; d = refused_from(x['url']); return bool(d) and v.get('method') not in ('hand-saved', 'api') and v.get('fetched_at', '') >= d


def dump(d): return json.dumps(d, ensure_ascii=False, indent=2) + '\n'


def link(research, folder, store, people=None, write=False, report=None):
    copies, keys = collections.defaultdict(list), set()
    for name in os.listdir(folder):
        if not name.endswith('.json') or people and name[:-5] not in people: continue
        with open(os.path.join(folder, name), encoding='utf-8') as f: keys |= {ps.address_key(x['url']) for x in json.load(f)['findings']}
    for h in store.held_at(sorted(keys)): copies[h[0]].append((h[6], h[2], h[4], h[9], h[3]))   # a page marked not usable too: it is proof of what is already cited, never a new source
    n, todo, where, lost = collections.Counter(), collections.defaultdict(list), {}, []; relabel, short = set(), set()
    for name in sorted(os.listdir(folder)):
        if not name.endswith('.json') or people and name[:-5] not in people: continue
        with open(os.path.join(folder, name), encoding='utf-8') as f: d = json.load(f)
        for x in d['findings']:
            k = (name, x['id']); n['findings'] += 1
            c = copies.get(ps.address_key(x['url'])); hand = [y for y in c or [] if y[3] == 'hand'] if mislabelled(x) else []
            if hand: c = hand; relabel.add(k)
            elif x['provenance'].get('saved_copy'): n['had a copy'] += 1; continue
            own = x['kind'] == 'own-words'
            if not c: n['own words, page not in the store' if own else 'other, page not in the store'] += 1; lost.append((name[:-5], x['kind'], ','.join(x['topic_keys']), x['url'], 'page not in the store')); continue
            if not x.get('passage'): n['no passage to compare'] += 1; continue
            n['to compare'] += 1; w = x['passage']
            if too_short(w): short.add(k)
            for day, sha, local, *_ in c: todo[sha].append((k, w)); where[sha] = local
            lost.append((name[:-5], x['kind'], ','.join(x['topic_keys']), x['url'], k))
    day = {sha: d for c in copies.values() for d, sha, *_ in c}; found = {}
    def take(got):
        for sha, ks in got:
            for k in ks or []:
                if k not in found or (day[sha], sha) > (day[found[k]], found[k]): found[k] = sha
        return [s for s, ks in got if ks is None]
    with multiprocessing.get_context('spawn').Pool(6) as pool:
        away = take(list(pool.imap_unordered(look, [(s, os.path.join(research, where[s] or '-'), None, w) for s, w in todo.items()], 20)))
        for i in range(0, len(away), 200):   # not on this computer, or changed here since: read from the store
            t = store.texts(away[i:i + 200]); take(pool.map(look, [(s, None, t.get(s) or '', todo[s]) for s in away[i:i + 200]]))
        pdfs = store.originals({c[4] for v in copies.values() for c in v if c[4] and any(k not in found for k, _ in todo.get(c[1], ()))}, 'pdf')
        take(pool.map(look, [(s, None, by_column(pdfs[o]), [(k, w) for k, w in todo[s] if k not in found]) for v in copies.values() for _, s, _, _, o in v if o in pdfs and s in todo]))
    n['method set to hand-saved'] = len(relabel & found.keys()); n['pointer'] = len(found); n['under four words, too short to prove'] = len(short - found.keys()); n['words not on our copy'] = n['to compare'] - len(found.keys() | short)
    odd = []
    for name in sorted({k[0] for k in found}) if write else []:
        p = os.path.join(folder, name)
        with open(p, encoding='utf-8') as f: raw = f.read()
        d = json.loads(raw)
        if dump(d) != raw: odd.append(name); continue   # never reformat a file: only the pointers may change
        for x in d['findings']:
            s = found.get((name, x['id']))
            if s and (name, x['id']) in relabel:
                x['provenance'].update(method='hand-saved', saved_copy={'path': f'saved-pages/{s}', 'sha256': s})
                x['note'] += f' Read on the copy of the page that a person opened and saved, {day[s]}.'
            elif s and not x['provenance'].get('saved_copy'): x['provenance']['saved_copy'] = {'path': f'saved-pages/{s}', 'sha256': s}
        with open(p + '.tmp', 'w', encoding='utf-8') as f: f.write(dump(d))
        os.replace(p + '.tmp', p)
    if report:
        with open(report, 'w', encoding='utf-8') as f:
            print('politician_id\tkind\ttopics\turl\twhy', file=f)
            for *a, why in lost:
                if isinstance(why, str) or why not in found: print('\t'.join([*a, why if isinstance(why, str) else 'under four words, too short to prove by script' if why in short else 'the words are not on our copy']), file=f)
    for k, v in n.most_common(): print(f'{v:8} {k}')
    if odd: print(f'{len(odd)} files are not in our usual layout and were left alone:', odd[:5], file=sys.stderr)
    return 1 if odd else 0
