"""research_copies.py: the working files of a CLOSED topic, kept in private storage so the Mac can let them go (2026-12-27).

  research_copies.py save   <topic folder>              pack, store and read back every file of the folder (small pieces, can stop and go on)
  research_copies.py check  <topic folder>              read every stored piece back and compare it with the list
  research_copies.py free   <topic folder> [--go]       delete the loose files whose stored copy was read back JUST NOW and is equal; plan only without --go
  research_copies.py find   <topic folder> <regex>      which piece holds a file
  research_copies.py restore <topic folder> <piece>     put one piece back; never writes over a file

<topic folder> is its real name under .planning/research, for example s3-prep-fossil-fuel-policy.

What this is NOT: the store of web pages. A page goes there with `npm run page -- save`, and only with its address
(SOURCE-STORE.md). First `npm run page -- check --topic <key>` must say 0 wait and 0 are not in the store. This keeps the rest:
notes, readers' answers, undo files, before-and-after copies, and old page files that no record gives an address for.
Such a file proves nothing and is never cited; it is kept so that nothing is lost.

It uses the pack, store and read-back of cache_copies.py, in the same private bucket, under mac-copies/research/<topic>/.
research-copies.tsv, beside this file and in git, is the list. Links are never followed or deleted: they point at the LegiScan
sessions other topics read. `save` refuses a file that holds a value of our own .env. `free` keeps what KEEP names.
"""
import argparse, concurrent.futures as cf, datetime, io, os, re, sys, tarfile, threading
from compression import zstd
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import cache_copies as cc
import mac_copies as mc

INDEX = Path(__file__).resolve().parent / 'research-copies.tsv'
ROOT = Path(os.path.expanduser('~/Documents/GitHub/.planning/research'))
COLS = ['topic', *cc.COLS]
BATCH = 150 * 2**20      # bytes of files in one piece, before packing
# read by our tools or by people after a topic is closed: stays on this computer as well
KEEP = re.compile(r'^(?:[^/]+|stage\d[^/]*/[^/]+|stage5/(?:codes|blind-check|legiscan)/.*)$')
NOT_SECRET = {'EV_AUTO_EDITOR_ID'}


def files_of(folder):
    """Every plain file, in name order. A link is left out and never followed."""
    out = []
    for d, subs, names in os.walk(folder):
        out += [Path(d) / n for n in names if n != '.DS_Store' and not (Path(d) / n).is_symlink()]
    return sorted(out, key=lambda p: str(p.relative_to(folder)))


def pieces(folder):
    """{piece name: files}. The name says the first folder it covers, so a person can guess where to look."""
    out, now, size = {}, [], 0
    def close():
        nonlocal now, size
        if now: out[f'{len(out):03d}'] = now
        now, size = [], 0
    for f in files_of(folder):
        n = f.stat().st_size
        if now and size + n > BATCH: close()
        now.append(f); size += n
    close(); return out


def sha_of(f):
    with open(f, 'rb') as h: return cc.digest(h)[0]


def index():
    if not INDEX.exists(): return {}
    L = [l.split('\t') for l in INDEX.read_text().splitlines()]
    return {(x[0], x[1]): dict(zip(L[0], x)) for x in L[1:]}


def write_index(have):
    INDEX.write_text('\n'.join('\t'.join(x) for x in [COLS, *([y[c] for c in COLS] for _, y in sorted(have.items()))]) + '\n')


def place(topic, sha, i): return f'{mc.PREFIX}/research/{topic}/{sha}.tar.zst.{i:03d}'
def stored(r): return b''.join(cc.ask('GET', place(r['topic'], r['contents_sha256'], i)) for i in range(int(r['parts'])))


def entries_checked(r):
    """{file: (sha256, bytes)} of the stored piece. Stops when the piece is not what the list says."""
    e = list(cc.in_tar(stored(r)))
    if cc.contents(e) != (r['contents_sha256'], int(r['files']), int(r['bytes'])): raise RuntimeError(f"{r['topic']} {r['name']}: the stored copy does not match the list")
    return {n: (h, k) for n, h, k in e}


def secrets():
    env = Path(__file__).resolve().parents[2] / '.env'
    env = env if env.exists() else Path(os.path.expanduser('~/Documents/GitHub/ev-accounts/backend/.env'))
    out = {}
    for l in env.read_text().splitlines():
        k, _, v = l.partition('='); v = v.strip().strip('"\'')
        if len(v) >= 20 and not l.startswith('#') and k not in NOT_SECRET and not (v.startswith('http') and '@' not in v): out[k] = v.encode()
    if not out: sys.exit(f'no values read from {env}: the check for secrets is blind, nothing was stored')
    return out


def save_piece(topic, folder, name, files, bad_values):
    for f in files:
        b = f.read_bytes(); hit = [k for k, v in bad_values.items() if v in b]
        if hit: raise RuntimeError(f'{f} holds the value of {hit[0]}: not stored')
    sha, k, size = cc.contents(cc.on_disk(files, folder))
    buf = io.BytesIO()
    with zstd.open(buf, 'wb', level=9) as z, tarfile.open(fileobj=z, mode='w|', format=tarfile.PAX_FORMAT) as t:
        for f in files: t.add(f, str(f.relative_to(folder)), recursive=False)
    b = buf.getvalue(); parts = [b[i:i + cc.PART] for i in range(0, len(b), cc.PART)]
    for i, x in enumerate(parts): cc.ask('POST', place(topic, sha, i), x)
    r = dict(zip(COLS, map(str, (topic, name, k, size, len(b), len(parts), sha, datetime.date.today()))))
    entries_checked(r); return r


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('cmd', choices=['save', 'check', 'free', 'find', 'restore']); p.add_argument('topic'); p.add_argument('what', nargs='?')
    p.add_argument('--go', action='store_true'); p.add_argument('--root', default=str(ROOT)); p.add_argument('--jobs', type=int, default=3); a = p.parse_args(argv)
    folder = Path(a.root) / a.topic
    if folder.is_symlink() or not folder.is_dir(): sys.exit(f'{folder} is not a folder (a link is not taken: give the real name)')
    have = index(); mine = {n: r for (t, n), r in have.items() if t == a.topic}; lock = threading.Lock(); bad = 0
    if a.cmd == 'save':
        known = {r['contents_sha256'] for r in mine.values()}; todo = {}
        next_free = max([int(n) for n in mine] or [-1]) + 1
        done_files = set()
        if mine:
            for r in mine.values(): done_files |= {(n, h) for n, (h, _) in entries_checked(r).items()}
        for _, fs in pieces(folder).items():
            fs = [f for f in fs if not done_files or (str(f.relative_to(folder)), sha_of(f)) not in done_files]
            if fs and cc.contents(cc.on_disk(fs, folder))[0] not in known: todo[f'{next_free:03d}'] = fs; next_free += 1
        sec = secrets(); print(f'{len(todo)} piece(s) to store', flush=True)
        with cf.ThreadPoolExecutor(a.jobs) as ex:
            for fut in cf.as_completed({ex.submit(save_piece, a.topic, folder, n, fs, sec): n for n, fs in todo.items()}):
                try: r = fut.result()
                except Exception as e: bad += 1; print('FAILED', str(e)[:300], flush=True); continue
                with lock: have = index(); have[(r['topic'], r['name'])] = r; write_index(have)
                print('stored and read back', r['name'], r['files'], 'files', f"{int(r['bytes']) / 1e6:.0f} MB -> {int(r['packed']) / 1e6:.0f} MB", flush=True)
        return 1 if bad else 0
    if not mine: sys.exit(f'{a.topic}: nothing is stored')
    if a.cmd == 'restore':
        r = mine.get(a.what or '') or sys.exit(f'which piece? {", ".join(sorted(mine))}'); names = entries_checked(r)
        there = [n for n in names if (folder / n).exists()]
        with zstd.open(io.BytesIO(stored(r))) as z, tarfile.open(fileobj=z, mode='r|') as t:
            for m in t:
                if m.name not in there: t.extract(m, folder, filter='data')
        print(f'{len(names) - len(there)} files put back, {len(there)} were already here and were not touched'); return 0
    with cf.ThreadPoolExecutor(a.jobs) as ex: got = dict(zip(mine, ex.map(entries_checked, mine.values())))
    if a.cmd == 'find':
        rx = re.compile(a.what or '.'); [print(n, f) for n, e in sorted(got.items()) for f in e if rx.search(f)]; return 0
    print(f'{len(got)} pieces read back and equal to the list, {sum(map(len, got.values()))} files')
    if a.cmd == 'check': return 0
    safe = {(n, h) for e in got.values() for n, (h, _) in e.items()}; go, kept, new = [], 0, []
    for f in files_of(folder):
        n = str(f.relative_to(folder))
        if KEEP.match(n): kept += 1
        elif (n, sha_of(f)) in safe: go.append(f)
        else: new.append(n)
    print(f'{len(go)} files can go ({sum(f.stat().st_blocks for f in go) * 512 / 1e9:.2f} GB); {kept} stay for our tools; {len(new)} are not stored in this form and stay', *new[:5], sep='\n  ')
    if a.go:
        for f in go: f.unlink()
        for d, _, _ in sorted(os.walk(folder), key=lambda x: -len(x[0])):
            if d != str(folder) and not os.listdir(d): os.rmdir(d)
        print('deleted', len(go))
    return 0


if __name__ == '__main__': sys.exit(main())
