#!/usr/bin/env python3
"""Copies of the LegiScan session folders that existed only on one Mac (2026-12-27). It never calls LegiScan.

  mac_copies.py save  <folder>... [--dry-run]    pack each session folder and store it, then add a line to mac-copies.tsv
  mac_copies.py check [<folder>...]              read every stored copy back and compare each file inside with the folder
  mac_copies.py get   <ST>-<session_id> --out <new folder>        unpack a stored copy on any computer

WHY: LegiScan ends our access for good at the next repeat download (its last warning, 2026-12-17). These sessions were
downloaded before the bucket existed, unpacked, and their ZIPs thrown away. Lose the folder and the session is gone.

These are NOT LegiScan's own ZIPs. They are the unpacked files, packed again (tar, then zstd). So they live under a
prefix of their own in the private bucket `legiscan-datasets`: mac-copies/<ST>/<session_id>/<version>.tar.zst. The weekly
job (getDatasetZip) and job-health's gap check look only for <ST>/<session_id>/<hash>, so neither takes one for an original.
<version> is the dataset hash in LegiScan's own hash.md5 file inside the folder. A folder without that file (answers of
single API calls, or part of a session) gets partial-<fingerprint of its files>.

mac-copies.tsv, beside this file and in git, is the list: any computer can find a copy from it. `save` leaves out a folder
whose exact version is already in the bucket as an original, and our own Open States conversions (session 9000xx).
Folders are only read: never moved, renamed or changed.
"""
import argparse, concurrent.futures, csv, hashlib, io, json, os, re, sys, tarfile, urllib.error, urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import fetch  # noqa: E402  (env_value, unzstd: the same folder)

BUCKET, PREFIX = 'legiscan-datasets', 'mac-copies'
INDEX = HERE / 'mac-copies.tsv'
COLS = ['state', 'session_id', 'version', 'files', 'bytes', 'files_sha256', 'packed_bytes', 'packed_sha256', 'path', 'saved', 'folder']
MAX_PACKED = 45 * 1_048_576  # Storage refuses more than 50 MB


def http(method, path, body=None):
    base, key = fetch.env_value('SUPABASE_URL').rstrip('/'), fetch.env_value('SUPABASE_SERVICE_ROLE_KEY')
    h = {'apikey': key, 'Authorization': f'Bearer {key}'}
    if body is not None:
        h |= {'Content-Type': 'application/zstd', 'x-upsert': 'false'}
    req = urllib.request.Request(f'{base}/storage/v1/object/{BUCKET}/{path}', data=body, method=method, headers=h)
    for left in (2, 1, 0):
        try:
            with urllib.request.urlopen(req, timeout=300) as r:
                return r.status, r.read()
        except urllib.error.HTTPError as e:
            if e.code < 500 and e.code != 429 or not left:
                return e.code, e.read()[:300]
        except OSError as e:
            if not left:
                return 0, str(e)[:300].encode()


def folder_files(folder):
    """[(name inside the folder, path)] in name order. A link or an odd file stops the run: a copy must be whole."""
    out = []
    for d, subs, names in os.walk(folder):
        for n in subs + names:
            p = os.path.join(d, n)
            if os.path.islink(p) or not (os.path.isdir(p) or os.path.isfile(p)):
                raise SystemExit(f'not a plain file: {p}')
        out += [(os.path.relpath(os.path.join(d, n), folder), os.path.join(d, n)) for n in names if n != '.DS_Store']
    return sorted(out)


def fingerprint(entries):
    """One sha256 over (name, sha256) of every file, so two sets of files compare as one value."""
    h = hashlib.sha256()
    for name, digest in sorted(entries.items()):
        h.update(f'{name}\0{digest}\n'.encode())
    return h.hexdigest()


def disk_entries(folder):
    return {n: hashlib.sha256(Path(p).read_bytes()).hexdigest() for n, p in folder_files(folder)}


def tar_entries(packed):
    with tarfile.open(fileobj=io.BytesIO(fetch.unzstd(packed)), mode='r:') as t:
        return {m.name: hashlib.sha256(t.extractfile(m).read()).hexdigest() for m in t if m.isfile()}


def identify(folder):
    """(state, session id, version or None). The version is LegiScan's own hash.md5, never the marker's word for it."""
    m = re.fullmatch(r'(?:([A-Z]{2})-)?(\d+)', os.path.basename(os.path.normpath(folder)))
    states = [d for d in os.listdir(folder) if re.fullmatch('[A-Z]{2}', d)]
    if not m or len(states) != 1 or m[1] not in (None, states[0]):
        raise SystemExit(f'not a session folder: {folder}')
    found = {Path(p).read_text().strip() for n, p in folder_files(folder) if os.path.basename(n) == 'hash.md5'}
    if len(found) > 1 or any(not re.fullmatch('[0-9a-f]{32}', x) for x in found):
        raise SystemExit(f'more than one version, or an odd one, in {folder}: {found}')
    return states[0], m[2], next(iter(found), None)


def pack(folder):
    from compression import zstd  # Python 3.14+: only the Mac that holds the folders packs
    buf = io.BytesIO()
    with zstd.ZstdFile(buf, 'w', options={zstd.CompressionParameter.compression_level: 15,
                                          zstd.CompressionParameter.checksum_flag: 1}) as z, \
            tarfile.open(fileobj=z, mode='w|', format=tarfile.PAX_FORMAT) as t:
        for name, p in folder_files(folder):
            i = t.gettarinfo(p, name)
            i.uid = i.gid = 0
            i.uname = i.gname = ''
            with open(p, 'rb') as f:
                t.addfile(i, f)
    return buf.getvalue()


def save_one(folder, dry):
    st, sid, version = identify(folder)
    if re.fullmatch(r'9\d{5}', sid):
        return 'left-out: our Open States conversion', folder, None
    if version:
        for ext in ('zip', 'tar.zst'):
            if http('HEAD', f'{st}/{sid}/{version}.{ext}')[0] == 200:
                return 'left-out: the original of this version is in the bucket', folder, None
    entries = disk_entries(folder)
    whole = fingerprint(entries)
    version = version or f'partial-{whole[:16]}'
    path = f'{PREFIX}/{st}/{sid}/{version}.tar.zst'
    row = {'state': st, 'session_id': sid, 'version': version, 'files': len(entries),
           'bytes': sum(os.path.getsize(p) for _, p in folder_files(folder)), 'files_sha256': whole, 'path': path,
           'folder': os.path.realpath(folder).split('/.planning/')[-1]}
    if dry:
        return 'would-save', folder, row
    packed = pack(folder)
    if fingerprint(tar_entries(packed)) != whole:
        return 'FAILED: the pack does not hold the same files', folder, None
    if len(packed) > MAX_PACKED:
        return f'FAILED: {len(packed)} bytes packed, over the limit', folder, None
    status, body = http('POST', path, packed)
    if status != 200 and not (status in (400, 409) and b'exists' in body):
        return f'FAILED: upload {status} {body[:150]!r}', folder, None
    got = http('GET', path)[1]
    if fingerprint(tar_entries(got)) != whole:  # also when an older copy was there already
        return 'FAILED: the stored copy does not hold the same files', folder, None
    row |= {'packed_bytes': len(got), 'packed_sha256': hashlib.sha256(got).hexdigest(), 'saved': fetch.datetime.now(fetch.timezone.utc).strftime('%Y-%m-%d')}
    return 'saved' if status == 200 else 'already-there', folder, row


def read_index():
    if not INDEX.exists():
        return []
    with open(INDEX, encoding='utf-8', newline='') as f:
        return list(csv.DictReader(f, delimiter='\t'))


def write_index(rows):
    rows = sorted(rows, key=lambda r: (r['state'], int(r['session_id']), r['version']))
    tmp = INDEX.with_suffix('.tmp')
    with open(tmp, 'w', encoding='utf-8', newline='') as f:
        w = csv.DictWriter(f, COLS, delimiter='\t', lineterminator='\n')
        w.writeheader()
        w.writerows(rows)
    os.replace(tmp, INDEX)


def check_one(row, root):
    status, got = http('GET', row['path'])
    if status != 200:
        return f'FAILED: read {status}', row
    if hashlib.sha256(got).hexdigest() != row['packed_sha256']:
        return 'FAILED: the stored bytes changed', row
    stored = tar_entries(got)
    if len(stored) != int(row['files']) or fingerprint(stored) != row['files_sha256']:
        return 'FAILED: the files inside do not match the list', row
    folder = os.path.join(root, row['folder'])
    if not os.path.isdir(folder):
        return 'ok, folder not on this computer', row
    disk = disk_entries(folder)
    bad = [n for n in disk.keys() | stored.keys() if disk.get(n) != stored.get(n)]
    return (f'FAILED: {len(bad)} files differ from the folder, first {sorted(bad)[0]}' if bad else 'ok'), row


def get(name, out):
    st, sid = name.split('-', 1)
    rows = [r for r in read_index() if (r['state'], r['session_id']) == (st, sid)]
    if not rows:
        raise SystemExit(f'{name}: no copy in {INDEX.name}. Try fetch.py {st} --sessions {sid} (it reads the originals first).')
    for r in rows:
        dest = os.path.join(out, f"{name}{'' if len(rows) == 1 else '.' + r['version'][:16]}")
        if os.path.exists(dest):
            raise SystemExit(f'{dest} exists')
        packed = http('GET', r['path'])[1]
        if hashlib.sha256(packed).hexdigest() != r['packed_sha256']:
            raise SystemExit(f"{r['path']}: not the stored bytes")
        with tarfile.open(fileobj=io.BytesIO(fetch.unzstd(packed)), mode='r:') as t:
            t.extractall(dest, filter='data')
        print(dest, r['files'], 'files')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('cmd', choices=['save', 'check', 'get'])
    ap.add_argument('what', nargs='*')
    ap.add_argument('--dry-run', action='store_true')
    ap.add_argument('--out')
    ap.add_argument('--root', default=os.path.expanduser('~/Documents/GitHub/.planning'), help='the folder names in the list start here')
    ap.add_argument('--jobs', type=int, default=4)
    a = ap.parse_args()
    if a.cmd == 'get':
        if len(a.what) != 1 or not a.out:
            ap.error('get needs one <ST>-<session_id> and --out')
        return get(a.what[0], a.out)
    failed = 0
    with concurrent.futures.ProcessPoolExecutor(a.jobs) as pool:
        if a.cmd == 'save':
            if not a.what:
                ap.error('save needs folders')
            index = {r['path']: r for r in read_index()}
            jobs = [pool.submit(save_one, f, a.dry_run) for f in a.what]
            for j in concurrent.futures.as_completed(jobs):
                said, folder, row = j.result()
                failed += said.startswith('FAILED')
                print(said, folder, *(f"{row['files']} files {row['bytes']} -> {row.get('packed_bytes', '?')} bytes",) if row else (), sep='\t', flush=True)
                if row and not a.dry_run:
                    index[row['path']] = row
                    write_index(index.values())
        else:
            rows = [r for r in read_index() if not a.what or r['folder'] in a.what]
            files = 0
            for j in concurrent.futures.as_completed([pool.submit(check_one, r, a.root) for r in rows]):
                said, row = j.result()
                failed += said.startswith('FAILED')
                files += int(row['files'])
                if said != 'ok':
                    print(said, row['path'], sep='\t', flush=True)
            print(f'{len(rows)} copies read back, {files} files compared, {failed} failed')
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    main()
