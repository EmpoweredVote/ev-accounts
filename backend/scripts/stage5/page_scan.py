"""page_scan.py: is every page this topic saved in the store? The body of `saved_pages.py check`.

Three things keep a topic open: a page that waits for the store, a line of the two shared lists that the store lacks, and a page
file in the topic's folders, saved since the store exists, that no saved page explains (a script or a person saved it another
way, so nobody knows its address). Older files without an address are counted and do not block: they were there before the rule.
The folder rules are those of the scan that built pages.tsv (person-pages/common.py)."""
import datetime, hashlib, json, os, re, sys
import page_store as ps

SAME = {'library': 'education-library-books', '2020-presidential-election': '2020-election', 'fossil-fuel-policy': 'fossil-fuels'}
# Bulk legislature data and bill texts: they have stores of their own.
BULK = re.compile(r'/congress/|/legiscan|openstates|/os-out|/os-work|/votes?(/|$)|node_modules|__pycache__|/robots(/|$)|/state-get/|/remaining-states/|/bulk|/bill|/ds/|/prior-law|/journal|/rolls')
HEX = re.compile(r'[0-9a-f]{8,64}(\.\d{4}-\d\d-\d\d)?$')
PDIR = re.compile(r'(^|/)(pages[\w-]*|saved-pages|raw|src|own|fetched|fetch|official[\w-]*|orig|html|sources|outside|papers|desk[\w-]*)(/|$)')


def topic_of(folder):
    """The topic a research folder belongs to: s3-prep-gun-policy -> gun-policy."""
    if folder.startswith('bill-readers-voting'): return 'voting-rights'
    a = re.sub(r'^s3-(prep|pilot|census)-', '', folder); a = re.sub(r'^homelessness.*', 'homelessness-response', a)
    a = re.sub(r'-(stage\w*|raw|supplement\d*|c|supp|results|v\d\w*)(?=-|$).*', '', a)
    return SAME.get(a, a)


def is_page(rel):
    d, b = os.path.split(rel); s, e = os.path.splitext(b); e = e.lower()
    if BULK.search('/' + d + '/') or b.startswith(('robots', '.')): return False
    if e in ('.html', '.htm', '.raw', '.pdf'): return True
    return e in ('.txt', '') and bool(HEX.match(s) or PDIR.search(d))


def topic_files(research, topic):
    tops = [d for d in os.listdir(research) if os.path.isdir(os.path.join(research, d)) and not os.path.islink(os.path.join(research, d))
            and (d.startswith('s3-') or d.startswith('bill-readers-voting')) and topic_of(d) == topic]
    for top in [*tops, os.path.join('saved-pages', topic)]:
        for d, ds, fs in os.walk(os.path.join(research, top)):
            if BULK.search('/' + os.path.relpath(d, research) + '/'): ds[:] = []; continue
            for f in fs:
                rel = os.path.relpath(os.path.join(d, f), research)
                if is_page(rel): yield rel


def mapped_keys(research, rels):
    """The address keys that mapped_copies could match for `rels`: those in the pagemap.json files beside their folders."""
    out = set()
    for top in {os.path.dirname(os.path.dirname(r)) for r in rels}:
        try:
            with open(os.path.join(research, top, 'pagemap.json'), encoding='utf-8') as f: out |= {ps.address_key(u) for u in json.load(f)}
        except (OSError, ValueError): pass
    return out


def mapped_copies(research, rels, keys):
    """The files of `rels` that are working copies: a search script writes pages/<first 24 of sha256(address)>.txt from a saved page and
    lists the addresses in pagemap.json beside that folder; the write tools name theirs <sha1(address)>.txt (a batch's pages/ and
    fallback/pages/), and a pagemap.json beside such a folder counts the same way. Known only when the store has that very address. A Congressional Record page
    keeps its own name (CREC-2014-09-09-pt1-PgS5409.htm), which no other page has: known when the store has a page of that name."""
    maps, out = {}, set(); record = {k.rsplit('/', 1)[-1] for k in keys if '/CREC-' in k}
    for rel in rels:
        if os.path.basename(rel) in record: out.add(rel); continue
        top = os.path.dirname(os.path.dirname(rel))
        if top not in maps:
            try:
                with open(os.path.join(research, top, 'pagemap.json'), encoding='utf-8') as f: urls = list(json.load(f))
            except (OSError, ValueError): urls = []
            maps[top] = {h for u in urls if ps.address_key(u) in keys for h in (hashlib.sha256(u.encode()).hexdigest()[:24], hashlib.sha1(u.encode()).hexdigest())}
        if os.path.splitext(os.path.basename(rel))[0] in maps[top]: out.add(rel)
    return out


def check(root, research, topic, wait, missing_lines, store, since, words=lambda c: re.findall(r'[^\s,]+', c)):
    held = store.held(topic)   # this topic's rows only: the whole index is 115,000 rows, and nine checks at once lost their connections (2026-12-27)
    of_topic = lambda h: [(k, r) for k, r in missing_lines(root, h) if topic in words(r['topic'])]
    lines = of_topic(held)
    if lines: held = held + store.held_at([ps.address_key(r['address']) for _, r in lines]); lines = of_topic(held)   # a page may be stored under another topic's name only
    waits = [r for r in wait if topic in r['topics']]
    start = datetime.datetime.fromisoformat(since).timestamp()
    known = {h[4] for h in held if h[4]} | {r['local_file'] for r in wait}; stems = {os.path.splitext(k)[0] for k in known}
    n, old, new = 0, 0, []
    for rel in topic_files(research, topic):
        n += 1
        if rel in known or os.path.splitext(rel)[0] in stems: continue
        try: st = os.stat(os.path.join(research, rel))
        except OSError: continue
        if min(st.st_mtime, getattr(st, 'st_birthtime', st.st_mtime)) < start: old += 1
        elif st.st_size: new.append(rel)
    shas = {}
    for rel in new:
        try:
            with open(os.path.join(research, rel), 'rb') as f: shas[rel] = ps.sha(f.read())
        except FileNotFoundError: continue   # the cleanup deletes originals that the store has, also while this check runs
    have = store.known_files(sorted(set(shas.values()))) if shas else set()
    have |= store.known_bills(sorted(set(shas.values()) - have))   # a bill text in the bill store, byte for byte, is kept there with its address
    new = [r for r in new if r in shas and shas[r] not in have]
    keys = {h[0] for h in held} | {h[0] for h in store.held_at(sorted(mapped_keys(research, new)))}   # a copy of a page stored under another topic counts too
    copies = mapped_copies(research, new, keys); new = [r for r in new if r not in copies]
    print(f'{topic}: {n} page files in its folders; {len(waits)} wait for the store, {len(lines)} list lines are not in the store, '
          f'{len(new)} files saved since {since} have no saved page; {old} older files are in no list (kept on this computer only)' + (f'; {len(copies)} are working copies of pages in the store' if copies else ''))
    for r in waits[:10]: print('  WAITS    ', r['address'])
    for _, r in lines[:10]: print('  NOT SENT ', r['address'], r['file'])
    for r in new[:10]: print('  NO ADDRESS', r)
    if waits or lines: print('  run: npm run page -- sync --lists')
    if new: print('  give each file its address with `npm run page -- save --manifest <tsv>`; a page without an address is not saved')
    if not n and not any(topic in words(','.join(r['topics'])) for r in wait) and not held:
        print(f'  no folder and no page of a topic named {topic!r}: is the name right?', file=sys.stderr); return 2
    return 1 if waits or lines or new else 0
