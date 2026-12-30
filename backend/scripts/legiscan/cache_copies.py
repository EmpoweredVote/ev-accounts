"""cache_copies.py: the parts of the bill-history cache that exist only on one Mac, kept in the private bucket (2026-12-27).

  cache_copies.py save  [--cache <dir>]            pack, store and read back each piece not stored yet in its present form
  cache_copies.py check                            read every stored piece back and compare it with the fingerprint in the list
  cache_copies.py get <name> --out <empty dir>     unpack one piece
  cache_copies.py restore <name>                   put one piece back where the tools read it; never writes over a file

Pieces: openstates/id_registry.json and name_overrides.json (which member id we gave to whom: nothing can rebuild them), and
each state folder of openstates/supplements (votes read from journals and roll-call files). And extracts-<month>-<state>: the Open
States tables of one state, cut from the 11 GB monthly dump. The Mac's copies were deleted on 2026-12-27 to make room, so a step
that needs openstates/extracts/2026-11/<st> first runs `restore extracts-2026-11-<st>`. And session-<ST>-<id>: one session folder of
datasets-openstates, as it is, with its empty folders (a rebuild may differ: the converter and the id registry moved on). cache = .planning/research/legiscan-cache.
Stored as legiscan-datasets/mac-copies/openstates/<name>/<sha256 of the contents>.tar.zst.<part>, parts under 45 MiB (the
project's limit is 50 MB a file). cache-copies.tsv, beside this file, is the list. Never moves or deletes anything here.
LegiScan's own sessions are in mac-copies.tsv or stored as originals; web downloads are not kept, they are still online."""
import argparse, concurrent.futures as cf, datetime, functools, hashlib, io, os, shutil, sys, tarfile, tempfile
from compression import zstd
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import mac_copies as mc

INDEX = Path(__file__).resolve().parent / 'cache-copies.tsv'
PART = 45 * 2**20
COLS = ['name', 'files', 'bytes', 'packed', 'parts', 'contents_sha256', 'saved_on']


def base_of(cache, name): return Path(cache) / ('datasets-openstates' if name.startswith('session-') else 'openstates')


def session_files(d):
    """Every file and every empty folder of a session. A link or an odd file stops the run: a copy must be whole."""
    out = []
    for x in d.rglob('*'):
        if x.is_symlink() or not (x.is_dir() or x.is_file()): sys.exit(f'not a plain file: {x}')
        if x.is_file() and x.name != '.DS_Store' or x.is_dir() and not any(x.iterdir()): out.append(x)
    return sorted(out)


def pieces(cache):
    """{name: a function that lists its files}. The 400 sessions hold 1.7 million files, so each is listed by the worker that packs it."""
    o = Path(cache) / 'openstates'
    old = {**{f: [o / f] for f in ('id_registry.json', 'name_overrides.json')},
            **{f'supplements-{d.name}': sorted(x for x in d.rglob('*') if x.is_file() and x.name != '.DS_Store') for d in sorted((o / 'supplements').iterdir()) if d.is_dir()},
            'supplements-top': sorted(x for x in (o / 'supplements').iterdir() if x.is_file() and x.name != '.DS_Store'),
            **{f'extracts-{d.parent.name}-{d.name}': sorted(x for x in d.rglob('*') if x.is_file() and x.name != '.DS_Store') for d in sorted((o / 'extracts').glob('*/*')) if d.is_dir()}}
    return {**{n: functools.partial(list, f) for n, f in old.items()},
            **{f'session-{d.name}': functools.partial(session_files, d) for d in sorted(base_of(cache, 'session-').glob('[A-Z][A-Z]-*')) if d.is_dir()}}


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
        if f.is_dir(): yield f'{f.relative_to(base)}/', 'empty folder', 0; continue
        with open(f, 'rb') as h: yield str(f.relative_to(base)), *digest(h)


def in_tar(packed):
    with zstd.open(io.BytesIO(packed)) as z, tarfile.open(fileobj=z, mode='r|') as t:
        for m in t:
            if m.isfile(): yield m.name, *digest(t.extractfile(m))
            elif m.isdir(): yield m.name.rstrip('/') + '/', 'empty folder', 0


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


def save_one(n, listing, base, known):
    """(what to print, the new line of the list or None)."""
    try:
        files = listing()
        if not files: return None, None
        sha, k, size = contents(on_disk(files, base))
        if known == sha: return f'already there {n}', None
        buf = io.BytesIO()
        with zstd.open(buf, 'wb', level=12) as z, tarfile.open(fileobj=z, mode='w|', format=tarfile.PAX_FORMAT) as t:
            for f in files: t.add(f, str(f.relative_to(base)), recursive=False)
        b = buf.getvalue(); parts = [b[i:i + PART] for i in range(0, len(b), PART)]
        for i, x in enumerate(parts): ask('POST', place(n, sha, i), x)
        r = dict(zip(COLS, map(str, (n, k, size, len(b), len(parts), sha, datetime.date.today()))))
        if contents(in_tar(stored(r))) != (sha, k, size): return f'FAILED the read-back {n}', None
        return f'saved {n} {k} files {size / 1e6:.0f} MB -> {len(b) / 1e6:.0f} MB in {len(parts)} part(s), read back equal', r
    except (RuntimeError, OSError) as e: return f'FAILED {n}: {e}', None


def check_one(r):
    try: return contents(in_tar(stored(r))) == (r['contents_sha256'], int(r['files']), int(r['bytes']))
    except (RuntimeError, OSError, EOFError, tarfile.TarError, zstd.ZstdError): return False


def each(jobs, fn, *lists):
    if jobs == 1: yield from map(fn, *lists); return
    with cf.ProcessPoolExecutor(jobs) as ex: yield from ex.map(fn, *lists)


def restore_session(r, base):
    """Unpack beside, compare with the list, then rename: half a session never stands at the path the tools read."""
    d = r['name'].removeprefix('session-')
    if os.path.lexists(base / d): sys.exit(f'{base / d} is already on this computer: nothing was written')
    packed = fetch_checked(r); base.mkdir(parents=True, exist_ok=True); tmp = Path(tempfile.mkdtemp(prefix='.unpacking-', dir=base))
    try:
        with zstd.open(io.BytesIO(packed)) as z, tarfile.open(fileobj=z, mode='r|') as t: t.extractall(tmp, filter='data')
        if contents(on_disk(session_files(tmp), tmp)) != (r['contents_sha256'], int(r['files']), int(r['bytes'])): sys.exit(f'{d}: what was unpacked does not match the list; nothing was put back')
        os.rename(tmp / d, base / d)
    finally: shutil.rmtree(tmp, ignore_errors=True)


def index():
    if not INDEX.exists(): return {}
    L = [l.split('\t') for l in INDEX.read_text().splitlines()]; return {x[0]: dict(zip(L[0], x)) for x in L[1:]}


def write_index(have): INDEX.write_text('\n'.join('\t'.join(x) for x in [COLS, *([y[c] for c in COLS] for y in have.values())]) + '\n')


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('cmd', choices=['save', 'check', 'get', 'restore']); p.add_argument('name', nargs='?'); p.add_argument('--out'); p.add_argument('--only', help='save or check only the pieces whose name starts with this')
    p.add_argument('--jobs', type=int, default=6)
    p.add_argument('--cache', default=os.path.expanduser('~/Documents/GitHub/.planning/research/legiscan-cache')); a = p.parse_args()
    have, bad = index(), 0; mine = lambda n: n.startswith(a.only or '')
    if a.cmd in ('get', 'restore') and a.name not in have: sys.exit(f'{a.name}: not in the list. It holds: ' + ', '.join(have))
    if a.cmd == 'restore':
        base = base_of(a.cache, a.name)
        if a.name.startswith('session-'): restore_session(have[a.name], base); print('restored', a.name, 'to', base); return 0
        packed = fetch_checked(have[a.name])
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
        for (n, r), ok in zip(have.items(), each(a.jobs, check_one, have.values())): bad += not ok; print('ok    ' if ok else 'FAILED', n, r['files'], 'files', flush=True)
        print(f'{len(have)} pieces read back, {bad} failed'); return 1 if bad or not have else 0
    todo = {n: f for n, f in pieces(a.cache).items() if mine(n)}
    for said, r in each(a.jobs, save_one, todo, todo.values(), [base_of(a.cache, n) for n in todo], [have.get(n, {}).get('contents_sha256') for n in todo]):
        if said: print(said, flush=True); bad += said.startswith('FAILED')
        if r: have[r['name']] = r; write_index(have)
    return 1 if bad else 0


if __name__ == '__main__': sys.exit(main())
