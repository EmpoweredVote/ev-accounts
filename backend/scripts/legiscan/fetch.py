#!/usr/bin/env python3
"""
fetch.py — the ONLY way research scripts should download LegiScan datasets.

Why this exists: on 2026-11-13 LegiScan paused our API key for repeat downloads of
datasets that had not changed. Research scripts (gun-policy fetch_ds.sh, voting-rights
legiscan_datasets.py) were re-downloading datasets the production weekly job
(Render cron ev-jobs-legiscan) had already downloaded with the same key, and pulling
whole states in bulk. Same key = LegiScan sees one customer.

Rules this tool enforces:
  1. One shared cache for every research topic: <cache>/<ST>-<session_id>/, with a
     .legiscan.json marker holding the dataset_hash it was downloaded at.
  2. A cached session is never downloaded again. One we hold but that is not on this computer is not "new": it comes back
     from our storage (sessions.py), or the run stops. If LegiScan's hash changed, it is still
     skipped unless --refresh-changed is given.
  3. Production's saved copy (bucket legiscan-datasets) is used first, with no LegiScan call.
     If production holds the SAME version but saved no copy (anything it loaded before
     2026-11-13), the download is refused. There is no override: --allow-prod-repeat was removed on 2026-12-17,
     after a repeat was refused by LegiScan's suspension. Read production's essentials.legislative_* tables, a Mac
     copy, or ask LegiScan in writing.
  3b. Every download claims its session_id + dataset_hash in ops.legiscan_dataset_served first (CA_0753,
     legiscan_counted.dataset): a version LegiScan has ever sent our key, to any caller, is refused.
  4. getDatasetList is reused for 24 h per state (cached in <cache>/_lists/).
  5. At most --max (default 3) dataset downloads per run, at most 10 per UTC day across
     all runs (logged in <cache>/_downloads.log), 20 s apart.
  6. Every API call goes through scripts/lib/legiscan_counted.py, which first reserves a RESEARCH query through
     essentials.legiscan_take_query (CA_0459, 2026-12-04): research stops at 1,500 a month, everyone at 9,900.
  7. Nothing downloads without --go. Without it the tool prints what it WOULD do.
  8. A dataset downloaded from LegiScan is saved to the bucket legiscan-datasets too (to_production_archive), at the
     path the weekly job uses, so neither research nor production ever downloads that version again. A ZIP over
     45 MiB is not sent (only the job repacks it); a failed save is printed and never stops the run.

usage: fetch.py <ST> [--from YEAR] [--to YEAR] [--sessions ID,ID] [--go]
                [--max N] [--refresh-changed] [--relist]
Prints one line per session: "<ST>-<id> <status> <path>". Never prints the key.

Where it lives (2026-12-07): here in the repo, so every machine (Mac and Windows) runs the same copy. It used to
live in the local-only workspace folder .planning/research/legiscan-cache/; the file there now forwards to this one.
  - Keys come from backend/.env next to this script (override: LEGISCAN_ENV_FILE).
  - The cache is LEGISCAN_CACHE if set, else <workspace>/.planning/research/legiscan-cache/datasets, where
    <workspace> is the nearest folder above this script that has one. If neither exists, it stops and says so.
  - Needs Python 3.12+, and psql on PATH. The bucket's tar.zst copies need zstd: Python 3.14+ has it built in;
    otherwise `pip install zstandard` or the zstd command-line tool.
"""
import argparse, base64, io, json, os, subprocess, sys, tarfile, time, urllib.error, urllib.parse, urllib.request, zipfile
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent  # backend/scripts/legiscan
ENV = os.environ.get('LEGISCAN_ENV_FILE') or str(HERE.parents[1] / '.env')
# The first folder above this script that holds .planning/research/legiscan-cache (works from a worktree too).
_CACHE_HOME = next((p / '.planning' / 'research' / 'legiscan-cache' for p in HERE.parents
                    if (p / '.planning' / 'research' / 'legiscan-cache').is_dir()),
                   HERE.parents[3] / '.planning' / 'research' / 'legiscan-cache')
WORKSPACE_CACHE = _CACHE_HOME / 'datasets'
CACHE = (os.environ.get('LEGISCAN_CACHE') or str(WORKSPACE_CACHE)).replace('\\', '/')
MONTHLY_CAP, MARGIN = 10_000, 100
DAILY_DOWNLOAD_CAP = 10
GAP_S = 20
LIST_TTL_S = 24 * 3600


def env_value(name):
    if not os.path.isfile(ENV):
        sys.exit(f'no env file at {ENV} (set LEGISCAN_ENV_FILE)')
    for ln in open(ENV, encoding='utf-8'):
        if ln.startswith(name + '='):
            return ln.split('=', 1)[1].strip().strip('"').strip("'")
    return None


def pg_env():
    """libpq env vars parsed from DATABASE_URL, so the password never appears in argv."""
    u = urllib.parse.urlparse(env_value('DATABASE_URL') or '')
    if not u.hostname:
        sys.exit('DATABASE_URL missing in ' + ENV)
    e = dict(os.environ, PGHOST=u.hostname, PGPORT=str(u.port or 5432),
             PGUSER=urllib.parse.unquote(u.username or ''), PGPASSWORD=urllib.parse.unquote(u.password or ''),
             PGDATABASE=(u.path or '/postgres').lstrip('/') or 'postgres', PGSSLMODE='require')
    return e


def sql(q):
    try:
        r = subprocess.run(['psql', '-X', '-A', '-t', '-q', '-v', 'ON_ERROR_STOP=1', '-c', q],
                           env=pg_env(), capture_output=True, text=True, encoding='utf-8', timeout=60)
    except FileNotFoundError:
        sys.exit('psql not found on PATH (install the PostgreSQL client tools)')
    if r.returncode:
        sys.exit('database error: ' + r.stderr.strip()[:300])
    return [ln for ln in r.stdout.splitlines() if ln]


def month():
    return datetime.now(timezone.utc).strftime('%Y-%m')


def queries_this_month():
    rows = sql(f"select queries from essentials.legiscan_query_counter where month = '{month()}'")
    return int(rows[0]) if rows else 0


def api(key, **q):
    """One LegiScan call through the shared counted gate (scripts/lib/legiscan_counted.py, CA_0459): it reserves a
    RESEARCH query first and stops at the research share. The key and database URL go to the gate through this
    process's environment only; neither is printed."""
    sys.path.insert(0, str(HERE.parent / 'lib'))
    import legiscan_counted
    os.environ['LEGISCAN_API_KEY'] = key
    os.environ.setdefault('DATABASE_URL', env_value('DATABASE_URL') or '')
    op = q.pop('op')
    try:
        return legiscan_counted.query(op, **q)
    except legiscan_counted.LegiscanRefused as e:
        sys.exit(f'{e} ({queries_this_month()}/{MONTHLY_CAP} overall this month)')
    except RuntimeError as e:
        sys.exit(str(e)[:300])


def download(key, st, d):
    """One dataset from LegiScan through legiscan_counted.dataset, which claims the version in
    ops.legiscan_dataset_served first and refuses a repeat (CA_0753). Returns the ZIP, or None when refused."""
    sys.path.insert(0, str(HERE.parent / 'lib'))
    import legiscan_counted
    os.environ['LEGISCAN_API_KEY'] = key
    os.environ.setdefault('DATABASE_URL', env_value('DATABASE_URL') or '')
    sid = d['session_id']
    try:
        return legiscan_counted.dataset(sid, d['dataset_hash'], d['access_key'], state=st, caller='fetch.py')
    except legiscan_counted.DatasetRefused as e:
        print(f'{st}-{sid} refused-{e.kind}({str(e)[:200]}) -')
        if e.kind == 'legiscan':
            sys.exit('LegiScan refused a dataset download: stop, and tell Chris. No further downloads this run.')
        return None
    except legiscan_counted.LegiscanRefused as e:
        sys.exit(f'{e} ({queries_this_month()}/{MONTHLY_CAP} overall this month)')


def from_production_archive(st, sid, h):
    """Production's copy (bucket legiscan-datasets, written by ev-accounts src/lib/legiscan/archive.ts).
    Returns the ZIP bytes, or None if production never saved this exact version. No LegiScan call."""
    base, key = env_value('SUPABASE_URL'), env_value('SUPABASE_SERVICE_ROLE_KEY')
    if not base or not key:
        return None
    # A ZIP over 45 MiB is kept as <hash>.tar.zst instead (the same files, repacked: Storage's 50 MB upload limit
    # refused the US Congress ZIP; ev-accounts src/lib/legiscan/compactArchive.ts). Try the ZIP first.
    for ext, magic in (('zip', b'PK'), ('tar.zst', ZSTD_MAGIC)):
        url = f"{base.rstrip('/')}/storage/v1/object/legiscan-datasets/{st}/{sid}/{h}.{ext}"
        # Storage needs BOTH headers for an sb_secret_ key (ev-accounts backend/src/CLAUDE.md).
        req = urllib.request.Request(url, headers={'apikey': key, 'Authorization': f'Bearer {key}'})
        try:
            with urllib.request.urlopen(req, timeout=600) as r:
                data = r.read()
        except Exception:
            continue
        if data[:len(magic)] == magic:  # a 200 can still be an error page
            return data
    return from_mac_copy(st, sid, h, base, key)


def from_mac_copy(st, sid, h, base, key):
    """The last place to look: a session folder of one Mac, packed again (mac_copies.py, 2026-12-27). Same version, by
    LegiScan's own hash.md5 inside it; not LegiScan's ZIP. Checked against the sha256 in mac-copies.tsv, or None."""
    import csv, hashlib
    try:
        with open(HERE / 'mac-copies.tsv', encoding='utf-8', newline='') as f:
            row = next((r for r in csv.DictReader(f, delimiter='\t')
                        if (r['state'], r['session_id'], r['version']) == (st, str(sid), h)), None)
    except OSError:
        return None
    if not row:
        return None
    req = urllib.request.Request(f"{base.rstrip('/')}/storage/v1/object/legiscan-datasets/{row['path']}",
                                 headers={'apikey': key, 'Authorization': f'Bearer {key}'})
    try:
        with urllib.request.urlopen(req, timeout=600) as r:
            data = r.read()
    except Exception:
        return None
    return data if hashlib.sha256(data).hexdigest() == row['packed_sha256'] else None


ZSTD_MAGIC = b'\x28\xb5\x2f\xfd'
# Same as ev-accounts src/lib/legiscan/compactArchive.ts: a bigger ZIP must be repacked as tar.zst before Storage's
# 50 MB limit accepts it (fit_for_storage).
COMPACT_ABOVE_BYTES = 45 * 1_048_576


def fit_for_storage(zip_bytes, limit=COMPACT_ABOVE_BYTES):
    """('zip' or 'tar.zst', bytes). A bigger ZIP becomes a tar.zst of the same files, read back and compared first."""
    if len(zip_bytes) <= limit:
        return 'zip', zip_bytes
    from compression import zstd  # Python 3.14+
    with zipfile.ZipFile(io.BytesIO(zip_bytes)) as z:
        files = {i.filename: z.read(i) for i in z.infolist() if not i.is_dir()}  # read() checks each CRC
    buf = io.BytesIO()
    with zstd.ZstdFile(buf, 'w', level=15) as c, tarfile.open(fileobj=c, mode='w|', format=tarfile.PAX_FORMAT) as t:
        for n, x in files.items():
            i = tarfile.TarInfo(n)
            i.size = len(x)
            t.addfile(i, io.BytesIO(x))
    with tarfile.open(fileobj=io.BytesIO(unzstd(buf.getvalue())), mode='r:') as t:
        if {i.name: t.extractfile(i).read() for i in t} != files:
            raise ValueError('the repacked copy does not hold the same files')
    if len(buf.getvalue()) > COMPACT_ABOVE_BYTES:
        raise ValueError('still too big after repacking')
    return 'tar.zst', buf.getvalue()


def to_production_archive(st, sid, h, zip_bytes):
    """Save a dataset research downloaded from LegiScan to the bucket legiscan-datasets, at the path the weekly job
    uses, so nobody (research or production) downloads this version again. Returns 'saved', 'already-saved',
    'too-big' (over 45 MiB and it could not be repacked), 'no-key' or 'failed'. Never raises: the download already
    succeeded."""
    base, key = env_value('SUPABASE_URL'), env_value('SUPABASE_SERVICE_ROLE_KEY')
    if not base or not key:
        return 'no-key'
    try:
        ext, body = fit_for_storage(zip_bytes)
    except Exception:
        return 'too-big'
    url = f"{base.rstrip('/')}/storage/v1/object/legiscan-datasets/{st}/{sid}/{h}.{ext}"
    req = urllib.request.Request(url, data=body, method='POST', headers={
        'apikey': key, 'Authorization': f'Bearer {key}', 'Content-Type': 'application/zip' if ext == 'zip' else 'application/zstd', 'x-upsert': 'false'})
    try:
        with urllib.request.urlopen(req, timeout=600) as r:
            r.read()
        return 'saved'
    except urllib.error.HTTPError as e:
        body = e.read()[:500].decode('utf-8', 'replace')
        # Same session and hash = same bytes, so an existing object is the copy we wanted.
        if e.code == 409 or 'already exists' in body.lower() or 'duplicate' in body.lower():
            return 'already-saved'
        return 'failed'
    except Exception:
        return 'failed'


def unzstd(data):
    try:
        from compression import zstd  # Python 3.14+
        out = io.BytesIO()   # in pieces: zstd.decompress(data) never gives its memory back (Python 3.15.3, 2026-12-29: 400 MB more for each session of Congress)
        with zstd.ZstdFile(io.BytesIO(data)) as z:
            while piece := z.read(2**22): out.write(piece)
        return out.getvalue()
    except ImportError:
        pass
    try:
        import zstandard  # pip install zstandard
        return zstandard.ZstdDecompressor().stream_reader(io.BytesIO(data)).read()
    except ImportError:
        pass
    try:
        return subprocess.run(['zstd', '-d', '-c'], input=data, capture_output=True, check=True).stdout
    except FileNotFoundError:
        sys.exit('this copy is tar.zst and no zstd reader was found: use Python 3.14+, '
                 '`pip install zstandard`, or install the zstd command-line tool')


def read_marker(path):
    try:
        with open(os.path.join(path, '.legiscan.json'), encoding='utf-8') as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def downloads_today():
    today = datetime.now(timezone.utc).strftime('%Y-%m-%d')
    try:
        with open(f'{CACHE}/_downloads.log', encoding='utf-8') as f:
            return sum(1 for ln in f if ln.startswith(today))
    except OSError:
        return 0


def dataset_list(key, st, relist, go):
    os.makedirs(f'{CACHE}/_lists', exist_ok=True)
    f = f'{CACHE}/_lists/{st}.json'
    if os.path.exists(f) and not relist and (not go or time.time() - os.path.getmtime(f) < LIST_TTL_S):
        with open(f, encoding='utf-8') as fh:
            return json.load(fh), False  # a plan run never calls the API, so an old list is fine
    if not go:
        sys.exit(f'{st}: no cached dataset list. Re-run with --go to fetch it (1 query).')
    lst = api(key, op='getDatasetList', state=st)['datasetlist']
    with open(f, 'w', encoding='utf-8') as fh:
        json.dump(lst, fh, indent=1)
    return lst, True


def save(path, st, d, zip_bytes, source):
    tmp = path + '.partial'
    if zip_bytes[:4] == ZSTD_MAGIC:  # the bucket's tar.zst form of a big dataset
        with tarfile.open(fileobj=io.BytesIO(unzstd(zip_bytes)), mode='r:') as t:
            t.extractall(tmp, filter='data')
    else:
        zipfile.ZipFile(io.BytesIO(zip_bytes)).extractall(tmp)
    with open(f'{tmp}/.legiscan.json', 'w', encoding='utf-8') as f:
        json.dump({'session_id': d['session_id'], 'state': st, 'dataset_hash': d['dataset_hash'],
                   'year_start': d['year_start'], 'year_end': d['year_end'], 'source': source,
                   'downloaded_at': datetime.now(timezone.utc).isoformat()}, f, indent=1)
    try:
        os.rename(path, f'{path}.old-{int(time.time())}')
    except FileNotFoundError:
        pass  # new, or held only as a packed copy (packed.py shows that one as a folder)
    os.rename(tmp, path)


def keep(path):
    """Store the session, read it back and list it (sessions.py keep). A failure is printed and never stops the run."""
    if os.environ.get('LEGISCAN_CACHE'):
        return print(f'{path}: a cache folder of your own, so it is not in our list', file=sys.stderr)
    r = subprocess.run([sys.executable, '-W', 'ignore', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sessions.py'), 'keep', path],
                       stdout=sys.stderr)
    if r.returncode:
        print(f'🔴 {path} is only on this computer. Keep the folder and run: sessions.py keep {path}', file=sys.stderr)


def main():
    p = argparse.ArgumentParser()
    p.add_argument('state')
    p.add_argument('--from', dest='yfrom', type=int, default=0, help='keep sessions ending in or after this year')
    p.add_argument('--to', dest='yto', type=int, default=9999, help='keep sessions starting in or before this year')
    p.add_argument('--sessions', default='', help='comma-separated session_ids (overrides years)')
    p.add_argument('--go', action='store_true', help='actually download (default: plan only)')
    p.add_argument('--max', type=int, default=3)
    p.add_argument('--refresh-changed', action='store_true')
    p.add_argument('--relist', action='store_true', help='refetch getDatasetList even if <24 h old')
    a = p.parse_args()
    st = a.state.upper()
    key = env_value('LEGISCAN_API_KEY')
    if not key:
        sys.exit('LEGISCAN_API_KEY missing in ' + ENV)
    if not os.environ.get('LEGISCAN_CACHE') and not WORKSPACE_CACHE.parent.is_dir():
        sys.exit(f'no cache folder: {WORKSPACE_CACHE.parent} does not exist. Set LEGISCAN_CACHE to the folder '
                 'that holds (or should hold) the <ST>-<session_id> dataset folders.')
    os.makedirs(CACHE, exist_ok=True)

    lst, fresh = dataset_list(key, st, a.relist, a.go)
    print(f"{st}: dataset list {'fetched (1 query)' if fresh else 'reused from cache'}, {len(lst)} sessions", file=sys.stderr)
    ids = {int(s) for s in a.sessions.split(',') if s.strip()}
    want = [d for d in lst if d['session_id'] in ids] if ids else \
           [d for d in lst if d['year_end'] >= a.yfrom and d['year_start'] <= a.yto]

    prod = {}
    if want:
        rows = sql('select legiscan_session_id, dataset_hash from essentials.legiscan_dataset_state '
                   f"where legiscan_session_id in ({','.join(str(d['session_id']) for d in want)})")
        prod = {int(r.split('|')[0]): r.split('|')[1] for r in rows}

    import sessions  # here, not at the top: sessions.py reads this module
    budget = min(a.max, DAILY_DOWNLOAD_CAP - downloads_today())
    done = 0
    for d in sorted(want, key=lambda x: -x['year_start']):
        sid, h = d['session_id'], d['dataset_hash']
        path = f'{CACHE}/{st}-{sid}'
        if not os.path.isdir(path) and f'{st}-{sid}' in sessions.listed():
            if not a.go:
                print(f'{st}-{sid} stored(ours; comes back from our storage, no download) {path}')
                continue
            path = str(sessions.session(f'{st}-{sid}', CACHE))
        m = read_marker(path) if os.path.isdir(path) else None
        if os.path.isdir(path) and (m is None or m.get('dataset_hash') == h or not a.refresh_changed):
            status = 'cached' if (m is None or m.get('dataset_hash') == h) else 'cached-but-changed-upstream(skip; --refresh-changed to update)'
            print(f'{st}-{sid} {status} {path}')
            continue
        if not a.go:
            print(f'{st}-{sid} would-{"copy-from-production-or-refuse" if prod.get(sid) == h else "download"}'
                  f'({d["year_start"]}-{d["year_end"]}) {path}')
            continue
        archived = from_production_archive(st, sid, h)
        if archived is not None:
            save(path, st, d, archived, 'production-archive')
            keep(path)
            print(f'{st}-{sid} copied-from-production {path}')
            continue
        if prod.get(sid) == h:
            print(f'{st}-{sid} refused-production-already-has-this-version(no copy in the bucket; no override, CA_0753) -')
            continue
        if done >= budget:
            print(f'{st}-{sid} deferred(run/day download cap reached) -')
            continue
        if done:
            time.sleep(GAP_S)
        zip_bytes = download(key, st, d)
        if zip_bytes is None:
            continue
        save(path, st, d, zip_bytes, 'legiscan-api')
        # Keep a copy in the bucket, so this version is never downloaded again by anyone (rule 8).
        print(f'{st}-{sid} bucket-copy:{to_production_archive(st, sid, h, zip_bytes)}', file=sys.stderr)
        keep(path)
        with open(f'{CACHE}/_downloads.log', 'a', encoding='utf-8') as log:
            log.write(f"{datetime.now(timezone.utc).isoformat()} {st}-{sid} {h}\n")
        done += 1
        print(f'{st}-{sid} downloaded {path}')
    print(f'{st}: {done} downloaded this run; {downloads_today()}/{DAILY_DOWNLOAD_CAP} today; '
          f'queries this month {queries_this_month()}/{MONTHLY_CAP}', file=sys.stderr)


if __name__ == '__main__':
    main()
