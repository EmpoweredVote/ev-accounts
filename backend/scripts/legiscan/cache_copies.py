"""cache_copies.py: the parts of the bill-history cache that exist only on one Mac, kept in the private bucket (2026-12-27).

  cache_copies.py save  [--cache <dir>]            pack, store and read back each piece not stored yet in its present form
  cache_copies.py check                            read every stored piece back and compare it with the fingerprint in the list
  cache_copies.py get <name> --out <empty dir>     unpack one piece
  cache_copies.py restore <name>                   put one piece back where the tools read it; never writes over a file

Pieces: openstates/id_registry.json and name_overrides.json (which member id we gave to whom: nothing can rebuild them), and
each state folder of openstates/supplements (votes read from journals and roll-call files). And extracts-<month>-<state>: the Open
States tables of one state, cut from the 11 GB monthly dump. The Mac's copies were deleted on 2026-12-27 to make room, so a step
that needs openstates/extracts/2026-11/<st> first runs `restore extracts-2026-11-<st>`. cache = .planning/research/legiscan-cache.
Stored as legiscan-datasets/mac-copies/openstates/<name>/<sha256 of the contents>.tar.zst.<part>, parts under 45 MiB (the
project's limit is 50 MB a file). cache-copies.tsv, beside this file, is the list. Never moves or deletes anything here.
Datasets and web downloads of the cache are not kept: they are built from what is already stored, or still online."""
import argparse, hashlib, io, os, subprocess, sys, tarfile
from compression import zstd
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import mac_copies as mc

INDEX = Path(__file__).resolve().parent / 'cache-copies.tsv'
PART = 45 * 2**20
COLS = ['name', 'files', 'bytes', 'packed', 'parts', 'contents_sha256', 'saved_on']


def pieces(cache):
    o = Path(cache) / 'openstates'
    return {**{f: [o / f] for f in ('id_registry.json', 'name_overrides.json')},
            **{f'supplements-{d.name}': sorted(x for x in d.rglob('*') if x.is_file() and x.name != '.DS_Store') for d in sorted((o / 'supplements').iterdir()) if d.is_dir()},
            'supplements-top': sorted(x for x in (o / 'supplements').iterdir() if x.is_file() and x.name != '.DS_Store'),
            **{f'extracts-{d.parent.name}-{d.name}': sorted(x for x in d.rglob('*') if x.is_file() and x.name != '.DS_Store') for d in sorted((o / 'extracts').glob('*/*')) if d.is_dir()}}, o


def digest(f):
    """(sha256, bytes) of an open file, read in pieces: one California table is 1 GB."""
    h, n = hashlib.sha256(), 0
    while b := f.read(2**22): h.update(b); n += len(b)
    return h.hexdigest(), n


def contents(entries):
    """One fingerprint of names and bytes: (sha256, files, bytes)."""
    h, n, size = hashlib.sha256(), 0, 0
    for name, digest, length in sorted(entries): h.update(f'{name}\t{digest}\t{length}\n'.encode()); n += 1; size += length
    return h.hexdigest(), n, size


def on_disk(files, base):
    for f in files:
        with open(f, 'rb') as h: yield str(f.relative_to(base)), *digest(h)


def in_tar(packed):
    with zstd.open(io.BytesIO(packed)) as z, tarfile.open(fileobj=z, mode='r|') as t:
        for m in t:
            if m.isfile(): yield m.name, *digest(t.extractfile(m))


def place(name, sha, i): return f'{mc.PREFIX}/openstates/{name}/{sha}.tar.zst.{i:03d}'


def ask(method, path, body=None):
    status, b = mc.http(method, path, body)
    if status == 200 or body is not None and status in (400, 409) and (b'exists' in b or b'Duplicate' in b): return b   # stored by an earlier try: the read-back decides
    raise RuntimeError(f'{method} {path}: {status} {b[:160]!r}')


def stored(r): return b''.join(ask('GET', place(r['name'], r['contents_sha256'], i)) for i in range(int(r['parts'])))


def fetch_checked(r):
    b = stored(r)
    if contents(in_tar(b)) != (r['contents_sha256'], int(r['files']), int(r['bytes'])): sys.exit(f"{r['name']}: the stored copy does not match the list; nothing was written")
    return b


def index():
    if not INDEX.exists(): return {}
    L = [l.split('\t') for l in INDEX.read_text().splitlines()]; return {x[0]: dict(zip(L[0], x)) for x in L[1:]}


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('cmd', choices=['save', 'check', 'get', 'restore']); p.add_argument('name', nargs='?'); p.add_argument('--out'); p.add_argument('--only', help='save or check only the pieces whose name starts with this')
    p.add_argument('--cache', default=os.path.expanduser('~/Documents/GitHub/.planning/research/legiscan-cache')); a = p.parse_args()
    have, bad = index(), 0; mine = lambda n: n.startswith(a.only or '')
    if a.cmd in ('get', 'restore') and a.name not in have: sys.exit(f'{a.name}: not in the list. It holds: ' + ', '.join(have))
    if a.cmd == 'restore':
        base, packed = Path(a.cache) / 'openstates', fetch_checked(have[a.name])
        with zstd.open(io.BytesIO(packed)) as z, tarfile.open(fileobj=z, mode='r|') as t: there = [m.name for m in t if (base / m.name).exists()]
        if there: sys.exit(f'{len(there)} of its files are already on this computer, first {there[0]}: nothing was written')
        with zstd.open(io.BytesIO(packed)) as z, tarfile.open(fileobj=z, mode='r|') as t: t.extractall(base, filter='data')
        print('restored', a.name, 'to', base); return 0
    if a.cmd == 'get':
        out = Path(a.out or sys.exit('--out is needed'))
        if out.exists() and any(out.iterdir()): sys.exit(f'{out} is not empty')
        with zstd.open(io.BytesIO(stored(have[a.name]))) as z, tarfile.open(fileobj=z, mode='r|') as t: t.extractall(out, filter='data')
        return 0
    if a.cmd == 'check':
        have = {n: r for n, r in have.items() if mine(n)}
        for n, r in have.items():
            ok = contents(in_tar(stored(r))) == (r['contents_sha256'], int(r['files']), int(r['bytes'])); bad += not ok; print('ok    ' if ok else 'FAILED', n, r['files'], 'files', flush=True)
        print(f'{len(have)} pieces read back, {bad} failed'); return 1 if bad or not have else 0
    todo, base = pieces(a.cache)
    for n, files in todo.items():
        if not files or not mine(n): continue
        sha, k, size = contents(on_disk(files, base))
        if have.get(n, {}).get('contents_sha256') == sha: print('already there', n); continue
        buf = io.BytesIO()
        with zstd.open(buf, 'wb', level=12) as z, tarfile.open(fileobj=z, mode='w|', format=tarfile.PAX_FORMAT) as t:
            for f in files: t.add(f, str(f.relative_to(base)), recursive=False)
        b = buf.getvalue(); parts = [b[i:i + PART] for i in range(0, len(b), PART)]
        for i, x in enumerate(parts): ask('POST', place(n, sha, i), x)
        r = dict(zip(COLS, map(str, (n, k, size, len(b), len(parts), sha, __import__('datetime').date.today()))))
        if contents(in_tar(stored(r))) != (sha, k, size): bad += 1; print('FAILED the read-back', n, flush=True); continue
        have[n] = r; INDEX.write_text('\n'.join('\t'.join(x) for x in [COLS, *([y[c] for c in COLS] for y in have.values())]) + '\n')
        print('saved', n, k, 'files', f'{size / 1e6:.0f} MB -> {len(b) / 1e6:.0f} MB in {len(parts)} part(s), read back equal', flush=True)
    return 1 if bad else 0


if __name__ == '__main__': sys.exit(main())
