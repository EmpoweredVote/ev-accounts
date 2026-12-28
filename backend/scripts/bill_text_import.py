"""bill-text import: bring the bill files already on this Mac into the shared store (plan step 2). One-time tool.

  python3 -I scripts/bill_text_import.py plan --out <abs dir>             reads only: manifest.jsonl, left-out.tsv, summary
  python3 -I scripts/bill_text_import.py apply --manifest <file> [--limit N] [--jobs 6]     uploads; safe to run again

A file goes in only when its bill is proven. In order:
  hash      its md5 and size equal a document LegiScan lists for that very bill (the dataset names session, version, address)
  document  the file's own note (the .txt beside it: version, date, official address, sha256) matches the file, one session bill
            holds the number, and the document prints that number, words of a bill and half of the title's words
Everything else is left out, with its reason. No local file is changed or deleted. *.wrong files are never read."""
import collections, datetime, glob, hashlib, json, os, re, sys
from concurrent.futures import ProcessPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bill_text as bt  # noqa: E402

R = bt.RESEARCH
NAME = re.compile(r'^([A-Z]{2}-[A-Z]+-?\d+[A-Z]?(?:-SP?\d)?-\d{4})(?:\.(.*?))?\.?(?:(pdf|html?|xml))?$')
FOLDERS = ['s3-prep-gun-policy/stage5/legiscan/texts', 's3-prep-voting-rights/stage5/legiscan/texts', 's3-prep-homelessness-response/stage5/bills/raw',
           'bill-reader-calibration/live-bill-supply-2026-12-21/texts', 's3-prep-gun-policy/stage5/bills', 's3-prep-ranked-choice-voting/stage5/early/official',
           's3-prep-ranked-choice-voting/stage1/raw/docs', 's3-prep-education-library-books/stage5/bills/raw', 's3-prep-education-library-books/stage5/bills/raw2']
# saved under a wrong version or holding another document (.planning/data-errors-RUNNING-LIST.md)
KNOWN_BAD = {'MS-SB-2367': 'DE-21: introduced and passed texts are swapped', 'CO-SB-210-2024': 'DE-23: the file is the signed act, not the introduced text', 'CO-SB24-210': 'DE-23',
             'ME-LD-1917': 'DE-25: not the bill text', 'ME-LD-1213': 'DE-25: not the bill text', 'ME-LD-1447': 'DE-25: not the bill text'}


def note_of(path):
    """{version, date, url, sha, how} from the note beside a file, or None."""
    p = re.sub(r'\.(pdf|html?|xml)$', '', path) + '.txt'
    if not os.path.exists(p): return None
    with open(p, errors='replace') as f: line = f.readline().strip()
    c = [x.strip() for x in line.split(' | ')]
    if not line.startswith('# ') or len(c) < 4: return None
    u = re.search(r'https?://[^\s|)]+', ' '.join(c[2:])); s = re.search(r'sha256 ([0-9a-f]{64})', line)
    return {'version': c[1], 'date': c[2], 'url': u[0] if u else None, 'sha': s[1] if s else None, 'how': c[3]}


def logged(folder):
    """The same, from a topic's fetch-log.tsv (id, state, number, session, version, date, url, status, file)."""
    out = {}
    for p in glob.glob(os.path.join(os.path.dirname(folder), 'fetch-log*.tsv')):
        with open(p, errors='replace') as f:
            for l in f:
                r = l.rstrip('\n').split('\t')
                if len(r) >= 9 and (r[7].startswith('200') or r[7] == 'on disk') and r[6].startswith('http'): out[os.path.basename(r[8])] = {'version': r[4], 'date': r[5], 'url': r[6], 'sha': None, 'how': 'curl'}
    T = os.path.dirname(folder); p = os.path.join(T, 'latest.json')   # homelessness: the newest version, saved as <name>.latest
    if os.path.exists(p):
        names = {x['id']: x['file'] for x in json.load(open(os.path.join(T, 'texts.json'))) if x.get('file')}
        for x in json.load(open(p)):
            if x.get('ok') and x['id'] in names:
                for e in ('', '.pdf', '.html'): out[names[x['id']] + '.latest' + e] = {'version': None, 'date': '', 'url': x['url'], 'sha': None, 'how': 'curl'}
    p = os.path.join(T, 'bills.tsv')   # ranked-choice: address and sha256 of what was read
    if os.path.exists(p):
        with open(p, errors='replace') as f:
            for l in f:
                r = l.rstrip('\n').split('\t')
                if len(r) > 10 and r[8].startswith('http') and len(r[10]) == 64: out['sha:' + r[10]] = {'version': None, 'date': '', 'url': r[8], 'sha': r[10], 'how': 'curl'}
    return out


def source_of(how):
    if re.search(r'(?i)internet archive', how): return 'archive-copy', re.search(r'(?i)internet archive snapshot \d*', how)[0]
    if re.search(r'(?i)via LegiScan getBillText', how): return 'legiscan-copy', re.search(r'LegiScan getBillText doc \d+', how)[0]
    if how == 'bulk': return 'state-site', "the California Legislature's bulk data (pubinfo)"
    return 'state-site', 'saved by a topic run'


def judge(item):
    """('in', row) or ('out', reason) for one file."""
    path, n = item
    m = NAME.match(os.path.basename(path)); bid = (n or {}).get('bid') or re.sub(r'^(CO-[A-Z]+)(\d\d)(\d{4})-20\2$', r'\1\3-20\2', m[1])   # CO-HB181292-2018 is HB 1292 of 2018
    if m and 'summary' in (m[2] or '').lower(): return path, 'out', 'a summary page, not the text'
    bad = next((v for k, v in KNOWN_BAD.items() if bid.startswith(k)), None)
    if bad: return path, 'out', bad
    with open(path, 'rb') as f: blob = f.read()
    try: b = bt.parse_id(bid)
    except bt.Stop as e: return path, 'out', str(e)
    if b['state'] == 'US': return path, 'out', 'federal: read from the official bulk files instead'
    if len(blob) > 50 * 2**20: return path, 'out', 'over 50 MB'
    cands = bt.dataset_candidates(b); md5 = hashlib.md5(blob).hexdigest(); ft = bt.file_type(blob)
    if ft == 'txt': return path, 'out', 'not a PDF or a web page'
    if n and n['sha'] and n['sha'] != bt.sha(blob): return path, 'out', 'the file is not the one its own note describes (sha256 differs)'
    c = t = None; ev = None
    for x in cands:
        for y in x['texts']:
            if x['legiscan_id'] and y.get('text_hash') == md5 and y.get('text_size') == len(blob): c, t = x, y; ev = f"md5 and size equal LegiScan's document {y['doc_id']} for this bill"
    if not ev:
        if not n or not n['url'] or 'legiscan.com' in n['url']: return path, 'out', 'no recorded official address'
        same = [(x, y) for x in cands for y in x['texts'] if bt.norm_url(y['state_link']) == bt.norm_url(n['url'])]
        fit = [x for x in {bt.key_of(x): x for x, _ in same}.values()] or cands
        if b['special'] is not None: fit = [x for x in fit if x['special'] == b['special']]
        if not fit: return path, 'out', 'no session bill with this number in the data on this Mac'
        if len({bt.key_of(x) for x in fit}) > 1: return path, 'out', 'several sessions hold this number and its address fits none'
        c = fit[0]; t = next((y for x, y in same if x is c), None)
        try: ev = 'document: ' + bt.check_identity(c, blob, ft, bt.make_text_for_check(blob, c['state']), n['url'], 'its address is listed for this bill' if t else None)
        except bt.Refusal as e: return path, 'out', f'{e.kind}: {e}'
    T = t or {}; url = (n or {}).get('url') or ''
    if not url or 'legiscan.com' in url: url = T.get('state_link') or ''
    if not url or 'legiscan.com' in url: return path, 'out', 'no recorded official address'
    src, method = source_of(n['how']) if n else ('state-site', 'saved by a topic run')
    if not n and t: src, method = 'state-site', 'saved by a topic run; address from the dataset'
    ver = (n or {}).get('version') or T.get('type')
    if not ver: return path, 'out', 'which version it is was not recorded and its address is not listed'
    date = next((d for d in ((n or {}).get('date'), T.get('date')) if re.fullmatch(r'[12]\d{3}-\d\d-\d\d', d or '')), '')
    if n and T.get('type') and ev.startswith('md5') and t['type'].lower().split()[0] != ver.lower().split()[0] and not bt.is_final(ver): ver = t['type']   # the proven document's own name wins
    return path, 'in', {'path': path, 'id': bid, 'sha256': bt.sha(blob), 'size': len(blob), 'type': ft, 'version': ver, 'date': date, 'url': url.replace(' ', '%20'), 'from': src, 'method': method, 'evidence': ev,
                        'at': datetime.datetime.fromtimestamp(os.path.getmtime(path), datetime.timezone.utc).isoformat(), 'key': bt.key_of(c),
                        'c': {k: c[k] for k in ('state', 'kind', 'number', 'start', 'end', 'special', 'title', 'title2', 'legiscan_id')}}


def voting_rights():
    """The voting-rights readers' full texts: texts.tsv names each file's bill, version, address and sha256."""
    p = os.path.join(R, 'bill-readers-voting-rights-2026-12-22/fulltext/texts.tsv'); out = {}
    if not os.path.exists(p): return []
    with open(p, errors='replace') as f: head, *rows = [l.rstrip('\n').split('\t') for l in f]
    for r in (dict(zip(head, x)) for x in rows):
        if r['role'] != 'bill' or not r.get('file') or not r['url'].startswith('http') or not os.path.isfile(r['file']) or '/fulltext/' not in r['file']: continue
        v = {'intro': 'Introduced', 'billintroduced': 'Introduced', '00_IN': 'As Introduced (00_IN)'}.get(r['version'], r['version'])
        if not re.search(r'(?i)introduc|filed|enrol|engross|chapter|amend|sub|act|reprint|passed|edition', v): v = None   # "text", "00_0000": the list's own name is used, or the file stays out
        out[r['file']] = {'bid': r['bill'], 'version': v, 'date': '', 'url': r['url'], 'sha': r['sha256'], 'how': 'curl'}
    return sorted(out.items())


def california_bulk():
    """Homelessness: XML from the Legislature's own bulk files. The file names its session, number and version; ca.json its date."""
    d = os.path.join(R, 's3-prep-homelessness-response/stage5/bills'); p = os.path.join(d, 'ca.json'); out = []
    if not os.path.exists(p): return []
    with open(p) as f: rows = [x for x in json.load(f).values() if x.get('file')]
    for x in rows:
        q = f"{d}/raw/{x['file']}.xml"; m = re.match(r'(\d{4})\d{4}(\d)([A-Z]+)(\d+)$', x['bill'])
        if not m or not os.path.isfile(q): continue
        with open(q, encoding='utf-8', errors='replace') as f: t = f.read()
        tag = lambda k: (re.search(rf'<caml:{k}\b[^>]*>([^<]+)<', t) or [0, ''])[1]
        if (tag('SessionYear'), tag('SessionNum'), tag('MeasureType'), tag('MeasureNum'), tag('VersionNum')) != (m[1], m[2], m[3], m[4], str(x['num'])): continue
        out.append((q, {'bid': f"CA-{m[3]}-{m[4]}-{m[1]}", 'version': x['version'], 'date': x['date'], 'sha': None, 'how': 'bulk',
                        'url': f"https://leginfo.legislature.ca.gov/faces/billTextClient.xhtml?bill_id={x['bill']}#{x['num']}{tag('MeasureState')}"}))
    return out


def plan(out):
    items, skipped = [], collections.Counter()
    for d in FOLDERS:
        d = os.path.join(R, d); log = logged(d)
        for f in sorted(os.listdir(d)) if os.path.isdir(d) else []:
            p = os.path.join(d, f)
            if not os.path.isfile(p) or re.search(r'\.(wrong|txt|json|links|pwtxt|bak.*|tsv|part|png)$', f): continue
            if not NAME.match(f): skipped[os.path.relpath(d, R)] += 1; continue
            n = note_of(p) or log.get(f)
            if not n and any(k.startswith('sha:') for k in log):
                with open(p, 'rb') as fh: n = log.get('sha:' + bt.sha(fh.read()))
            items.append((p, n))
    items += voting_rights() + california_bulk()
    os.makedirs(out, exist_ok=True); rows, left, seen, dup = [], [], {}, 0
    with ProcessPoolExecutor(6) as ex:
        for p, v, x in ex.map(judge, items, chunksize=20):
            if v == 'out': left.append((p, x)); continue
            x['url'] = bt.version_url(x['url'], x['version'], x['date']); k = (x['key'], bt.norm_url(x['url']), x['sha256'])
            if k in seen: dup += 1; continue
            seen[k] = 1; rows.append(x)
    # one bill, one address, two files (California's address names no version): the latest version goes last, so it is the current row
    rows.sort(key=lambda r: (r['key'], r['url'], bt.is_final(r['version']), r['date'], r['at']))
    with open(f'{out}/manifest.jsonl', 'w') as f: f.writelines(json.dumps(r) + '\n' for r in rows)
    with open(f'{out}/left-out.tsv', 'w') as f: f.writelines(f'{os.path.relpath(p, R)}\t{why}\n' for p, why in left)
    C = collections.Counter
    print(f"files read {len(items)} = in {len(rows)} + same bill and file twice {dup} + left out {len(left)}; names that are not a bill id {dict(skipped)}")
    print('bills', len({r['key'] for r in rows}), 'files', len({r['sha256'] for r in rows}), 'MB', round(sum({r['sha256']: r['size'] for r in rows}.values()) / 1e6))
    print('proof', C(r['evidence'].split(' ')[0].strip(':') for r in rows)); print('from', C(r['from'] for r in rows)); print('states', C(r['c']['state'] for r in rows).most_common())
    print('left out', C(re.sub(r'\d+%?', 'N', re.sub(r'[A-Z]{1,4} \d+', 'BILL', w)) for _, w in left).most_common(25))


_store = None


def the_store():
    global _store
    folder = os.environ.get('BILL_TEXT_STORE')
    if _store is None or (folder and getattr(_store, 'made_for', None) != folder):
        _store = bt.FolderStore(folder) if folder else bt.LiveStore()
        if folder: _store.made_for = folder
    return _store


def put_bill(arg):
    """All files of one bill, in order, in one worker process."""
    rs, ids = arg; res = []
    for r in rs:
        try:
            store = the_store()
            with open(r['path'], 'rb') as f: blob = f.read()
            if bt.sha(blob) != r['sha256']: res.append(('FAILED', r['path'], 'changed since the plan')); continue
            if any(d['sha256'] == r['sha256'] and bt.norm_url(d['source_url']) == bt.norm_url(r['url']) for d in store.docs(r['key'])): res.append(('held', r['path'], '')); continue
            c = dict(r['c'], bill_uuid=ids.get(r['key']))
            bt.save(store, c, r['version'], r['date'], r['url'], blob, r['from'], r['method'], r['evidence'], r['at']); res.append(('saved', r['path'], ''))
        except Exception as e: res.append(('FAILED', r['path'], f'{type(e).__name__}: {e}'[:300]))
    return res


def apply(manifest, limit, jobs):
    with open(manifest) as f: rows = [json.loads(l) for l in f][:limit]
    groups = collections.defaultdict(list)
    for r in rows: groups[r['key']].append(r)
    ids, store = {}, the_store()
    if not isinstance(store, bt.FolderStore):
        want = sorted({f"legiscan-{r['c']['legiscan_id']}" for r in rows if r['c']['legiscan_id']}); got = {}
        for i in range(0, len(want), 500):
            for x in store._json("select external_id, jurisdiction, id from essentials.legislative_bills where external_id = any(string_to_array(:'x', ','))", x=','.join(want[i:i + 500])): got[(x['external_id'], x['jurisdiction'])] = x['id']
        ids = {k: got.get((f"legiscan-{v[0]['c']['legiscan_id']}", bt.STATE_NAMES[v[0]['c']['state']])) for k, v in groups.items()}
        print('bills linked to our bill rows:', sum(1 for v in ids.values() if v), 'of', len(groups), flush=True)
    n = collections.Counter()
    with ProcessPoolExecutor(jobs) as ex, open(manifest + '.applied.tsv', 'a') as log:
        for res in ex.map(put_bill, [(v, {k: ids.get(k)}) for k, v in groups.items()]):
            for s, p, why in res:
                n[s] += 1; log.write(f'{s}\t{p}\t{why}\n'); log.flush()
                if s == 'FAILED': print(s, os.path.basename(p), why, flush=True)
                if sum(n.values()) % 200 == 0: print(dict(n), flush=True)
    print(dict(n)); return 1 if n['FAILED'] else 0


if __name__ == '__main__':
    import argparse
    ap = argparse.ArgumentParser(); ap.add_argument('cmd', choices=['plan', 'apply']); ap.add_argument('--out'); ap.add_argument('--manifest'); ap.add_argument('--limit', type=int); ap.add_argument('--jobs', type=int, default=6)
    a = ap.parse_args()
    if not (a.out if a.cmd == 'plan' else a.manifest): ap.error('plan needs --out, apply needs --manifest')
    sys.exit(plan(a.out) if a.cmd == 'plan' else apply(a.manifest, a.limit, a.jobs))
