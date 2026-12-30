#!/usr/bin/env python3
"""sessions.py: the one door to a bill session (LegiScan or converted Open States). It never calls LegiScan.

  sessions.py session <ST>-<id>...  [--in <folder>]    print the path of each session, one a line
  sessions.py sessions <ST> [--in <folder>]            list every session we hold for the state (restores nothing)
  sessions.py all <ST> [--in <folder>]                 the same sessions, each one on this computer, one path a line
  sessions.py rollcall <id>                            print the name of the session that holds this roll call
  sessions.py tidy [--go] [--hours 24]                 delete folders equal to their packed copy that no tool asked for lately
  sessions.py relist                                   add new sessions of this computer to sessions.tsv and rollcalls.gz

WHY: the session folders take 20 GB on one Mac, and each has a stored copy in our private bucket. A tool that opens the
folders itself and finds one gone sees "no votes", or goes on to ask LegiScan, and one more repeat download ends our access.
PACKED (2026-12-29): in Python a session without a folder is read from its packed copy, in memory, at the same path (packed.py), and nothing
is put on the disk. BILL_SESSIONS_PACKED=0 turns that off. So does datasetQuery.ts (packedSession.ts). This command line and sessionPath in TypeScript still get a real folder; `tidy` takes it away again.
So: a session on this computer = its path. Not here = our stored copy, put back at its OLD path (hundreds of links in the
topic folders point there), compared with the list first. No stored copy, or no network = Missing, never an empty answer.

--in <folder>: a topic's own folder of sessions (`<topic>/stage5/legiscan/ds`). It holds links; a link whose session is
gone still counts, and comes back. Without it: everything we hold, by the list. A folder that names no session of the state
stops `sessions` and `all`; with --or-none they print nothing (the reader then says itself that it has none).

sessions.tsv, beside this file, says for each session where it belongs, its years, and which folders in it are empty: an
empty `vote` folder means "no votes were taken", and the packs of mac_copies.py do not carry it. The stored copies are in
mac-copies.tsv (kind mac, or partial: only some bills of the session were ever fetched), cache-copies.tsv (kind openstates), or LegiScan's own ZIP in the bucket (kind original).
Last use: an empty file per session in legiscan-cache/last-used, its date is the last time a tool asked for the session.

rollcalls.gz: every roll call number of every session (`<name> <tab> first number, then the steps`), since a roll call is
asked for by its number alone.

Python: `sys.path` to this folder (stage5: `import _door`), then sessions.session(name), sessions.held(state),
sessions.on_hand(state, folder), and sessions.files(folder, state, 'XX', '*', 'bill', '*.json') in the place of
glob(<folder>/<ST>-*/...).
TypeScript: src/lib/legiscan/sessionDoor.ts, which runs this file."""
import argparse, csv, functools, glob, gzip, hashlib, io, json, os, re, shutil, sys, tarfile, tempfile, time, zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path: sys.path.insert(0, str(HERE))
import fetch, mac_copies as mc  # noqa: E402

LIST = HERE / 'sessions.tsv'
CALLS = HERE / 'rollcalls.gz'
MADE_UP = 900000  # session numbers from here on are our Open States conversions, not LegiScan's
COLS = ['name', 'kind', 'home', 'year_start', 'year_end', 'bytes', 'empty_folders', 'version', 'files_sha256', 'marker']
NAME = re.compile(r'[A-Z]{2}-\d+')
ROOM = 2 * 2**30  # leave this much free on the disk


class Missing(SystemExit):
    """The session is not here and could not be brought back. Stop: never go on as if it were empty, never ask LegiScan.
    A SystemExit, so a reader's `except Exception` cannot turn it into "no votes"."""


def root(): return Path(os.environ.get('BILL_SESSIONS_ROOT') or fetch._CACHE_HOME.parents[1])   # the .planning folder


def listed():
    if not LIST.exists(): return {}
    with open(LIST, encoding='utf-8', newline='') as f: return {r['name']: r for r in csv.DictReader(f, delimiter='\t')}


def whole(d):
    """A restore is renamed into place, so a folder with a session inside is a whole one."""
    try: return any(x.is_dir() for x in (d / d_state(d)).iterdir())
    except OSError: return False


def d_state(d):
    """The state folder inside: Kentucky's sessions are in folders named by the number alone."""
    return next((x.name for x in d.iterdir() if re.fullmatch('[A-Z]{2}', x.name)), '-')


def used(name):
    try:
        d = root() / 'research/legiscan-cache/last-used'; d.mkdir(parents=True, exist_ok=True); (d / name).touch()
    except OSError: pass   # a date we could not write must not stop a reader


def unpack(r, tmp):
    """Put the stored copy in tmp and prove it is the listed one."""
    st, sid = r['name'].split('-')
    if r['kind'] in ('mac', 'partial'):
        c = next((c for c in mc.read_index() if (c['state'], c['session_id']) == (st, sid)), None)
        if not c: raise Missing('no line in mac-copies.tsv')
        path, want = c['path'], c['files_sha256']
    else: path, want = r['version'], r['files_sha256']
    status, b = mc.http('GET', path)
    if status != 200: raise Missing(f'our storage answered {status or "nothing (no network?)"} for {path}')
    if b[:2] == b'PK':
        with zipfile.ZipFile(io.BytesIO(b)) as z: z.extractall(tmp)
    else:
        with tarfile.open(fileobj=io.BytesIO(fetch.unzstd(b)), mode='r:') as t: t.extractall(tmp, filter='data')
    if r['marker']: (tmp / '.legiscan.json').write_text(json.loads(r['marker']), encoding='utf-8')
    if mc.fingerprint(mc.disk_entries(tmp)) != want: raise Missing('the stored copy does not match the list; nothing was put back')
    for e in filter(None, r['empty_folders'].split('|')): (tmp / e).mkdir(parents=True, exist_ok=True)


def restore(r, home):
    free = shutil.disk_usage(next(p for p in home.parents if p.exists())).free
    need = int(r['bytes']) * 3   # thousands of small files take more room than their bytes; the pack is unpacked beside
    if free - need < ROOM: raise Missing(f'the disk is too full to bring it back: {free / 1e9:.1f} GB free, {need / 1e9:.1f} GB needed and 2 GB must stay free')
    print(f"{r['name']}: not on this computer, bringing back our stored copy", file=sys.stderr, flush=True)
    if r['kind'] == 'openstates':
        import cache_copies as cc
        c = cc.index().get('session-' + r['name'])
        if not c: raise Missing('no line in cache-copies.tsv')
        return cc.restore_session(c, home.parent)
    home.parent.mkdir(parents=True, exist_ok=True); tmp = Path(tempfile.mkdtemp(prefix='.unpacking-', dir=home.parent))
    try: unpack(r, tmp); tmp.chmod(0o755); os.rename(tmp, home)
    finally: shutil.rmtree(tmp, ignore_errors=True)


def session(name, folder=None):
    """The path of one session, brought back if it is not here. With `folder`: its path in that topic folder."""
    if not NAME.fullmatch(name): raise Missing(f'{name}: not a session name (<ST>-<number>)')
    here = Path(folder) / name if folder else None
    r = listed().get(name)
    home = root() / r['home'] if r else None
    if here and whole(here): used(name); return here
    if not r: raise Missing(f'{name}: not on this computer{f" ({here})" if here else ""}, and we hold no stored copy of it (sessions.tsv). Do not download it: tell Chris.')
    if here and os.path.lexists(here) and here.resolve() != home.resolve(): raise Missing(f'{here}: empty, or a link to a place that is not {home}')
    if not whole(home):
        if os.path.lexists(home): raise Missing(f'{home}: there is something at this path and it is not a session; look at it, nothing was changed')
        try: restore(r, home)
        except (Missing, SystemExit, OSError, RuntimeError, EOFError, ValueError, tarfile.TarError, zipfile.BadZipFile) as e:
            if not whole(home): raise Missing(f'{name}: not on this computer and not brought back: {e}') from e   # else another tool was first
    used(name)
    return here if here and whole(here) else home


def held(state, folder=None, or_none=False):
    """[line of the list] of every session of the state, oldest first. By the list, not by what is on the disk.
    With `folder`: only those the folder names (a link to a session that is gone counts), and those that belong in it.
    `or_none`: [] when the folder is there and names no session of the state, for a reader that says so itself."""
    state, L = state.upper(), listed()
    names = {n for n in L if n.startswith(state + '-')}
    if folder:
        there = {n for n in os.listdir(folder) if NAME.fullmatch(n) and n.startswith(state + '-')} if os.path.isdir(folder) else set()
        names = there | (names & homes(folder))
        if not names and not os.path.isdir(folder): raise Missing(f'{folder}: no such folder')
        if not names and or_none: return []
    if not names: raise Missing(f'{state}: we hold no session of this state' + (f' in {folder}' if folder else ''))
    blank = lambda n: dict.fromkeys(COLS, '') | {'name': n, 'kind': 'not in the list'}
    return sorted((L.get(n) or blank(n) for n in names), key=lambda r: (r['year_start'] or '9999', r['year_end'], r['name']))


def homes(folder):
    """Names of the listed sessions whose own place is this folder, whether they (or the folder) are here or not."""
    real = Path(folder).resolve()
    return {n for n, r in listed().items() if (root() / r['home']).name == n and (root() / r['home']).parent.resolve() == real}


def on_hand(state, folder=None, or_none=False, real=False):
    """[path] of the same sessions, every one on this computer. One that cannot come back stops the whole answer.
    `real`: LegiScan's own sessions only, not our Open States conversions."""
    return [session(r['name'], folder) for r in held(state, folder, or_none) if not real or int(r['name'].split('-')[1]) < MADE_UP]


def files(folder, state, *rest, real=False):
    """[path as text] of what glob(<folder>/<ST>-*/<rest>) gives when every session is here; the missing ones come back first.
    [] only when the folder is there and names no session of the state, or nothing in the sessions matches."""
    got = [str(d) for d in on_hand(state, folder, or_none=True, real=real)]
    return [f for d in got for f in glob.glob(os.path.join(glob.escape(d), *rest))] if rest else got


@functools.lru_cache(1)
def calls():
    out = {}
    with gzip.open(CALLS, 'rt', encoding='utf-8') as f:
        for line in f:
            name, steps = line.rstrip('\n').split('\t'); n = 0
            for x in steps.split(): n += int(x); out[n] = name
    return out


def session_of_call(number):
    """The name of the session that holds the roll call, or None when none of ours does."""
    return calls().get(int(number))


def call_line(name, home):
    ids = sorted(int(f[:-5]) for v in glob.glob(f'{glob.escape(str(home))}/*/*/vote') for f in os.listdir(v) if re.fullmatch(r'\d+\.json', f))
    return name + '\t' + ' '.join(str(b - a) for a, b in zip([0] + ids, ids))


def write_calls(names, L, again=()):
    """Add the sessions the file does not have yet. Every session of the list gets a line, an empty one too."""
    have = {}
    if CALLS.exists():
        with gzip.open(CALLS, 'rt', encoding='utf-8') as f: have = {x.split('\t')[0]: x.rstrip('\n') for x in f if x.split('\t')[0] not in again}
    new = [n for n in names if n not in have]
    if not new: return
    for n in new:
        if not whole(root() / L[n]['home']): raise Missing(f'{n}: not on this computer, so its roll calls cannot be listed')
        have[n] = call_line(n, root() / L[n]['home'])
    tmp = CALLS.with_suffix('.tmp'); tmp.write_bytes(gzip.compress(''.join(have[n] + '\n' for n in sorted(have)).encode(), 9, mtime=0)); os.replace(tmp, CALLS); calls.cache_clear()


def years(d):
    """As the readers do it: from the first bill of the session."""
    for b in sorted(d.glob('*/*/bill')):
        for f in sorted(b.glob('*.json')):
            s = json.loads(f.read_text(encoding='utf-8'))['bill']['session']; return str(s['year_start']), str(s.get('year_end') or s['year_start'])
    return '', ''


def describe(name, kind, home):
    """The line of one session that is on this computer."""
    d = root() / home; st, sid = name.split('-'); r = dict.fromkeys(COLS, '') | {'name': name, 'kind': kind, 'home': str(home)}
    r['year_start'], r['year_end'] = years(d)
    size, empty = 0, []
    for p, subs, files in os.walk(d):
        files = [f for f in files if f != '.DS_Store']; size += sum(os.path.getsize(os.path.join(p, f)) for f in files)
        if not subs and not files: empty.append(os.path.relpath(p, d))
    r['bytes'] = size
    if kind != 'openstates': r['empty_folders'] = '|'.join(sorted(empty))   # the Open States packs carry theirs
    if kind == 'original':
        version = mc.identify(str(d))[2]
        path = next((p for x in ('zip', 'tar.zst') if mc.http('HEAD', p := f'{st}/{sid}/{version}.{x}')[0] == 200), None)
        if not path: raise Missing(f'{name}: no stored copy. Run mac_copies.py save {d}')
        r |= {'version': path, 'files_sha256': mc.fingerprint(mc.disk_entries(str(d)))}
        if (d / '.legiscan.json').exists(): r['marker'] = json.dumps((d / '.legiscan.json').read_text(encoding='utf-8'))
        with tempfile.TemporaryDirectory() as t: unpack(r, Path(t))   # the stored file really gives this folder
    return r


def write_list(have):
    tmp = LIST.with_suffix('.tmp')
    with open(tmp, 'w', encoding='utf-8', newline='') as f:
        w = csv.DictWriter(f, COLS, delimiter='\t', lineterminator='\n'); w.writeheader(); w.writerows(have[n] for n in sorted(have))
    os.replace(tmp, LIST)


def keep(folders):
    """Store new or changed sessions of this computer, read each back, and put them in the list. fetch.py and convert.py call it, so
    a download never waits for somebody to remember it. A session that could not be stored is named, stays where it is, and gets no line."""
    import cache_copies as cc
    cache = root() / 'research/legiscan-cache'; cache.mkdir(parents=True, exist_ok=True); bad, done = 0, []
    with open(cache / '.keep-lock', 'w') as lock:
        try: import fcntl; fcntl.flock(lock, fcntl.LOCK_EX)   # two runs side by side would write over each other's lines
        except ImportError: pass
        for folder in folders:
            d = Path(folder).resolve(); name = d.name
            try:
                if name.isdigit(): name = f'{d_state(d)}-{name}'   # Kentucky's folders
                if not NAME.fullmatch(name) or not whole(d): raise Missing(f'{d} is not a session folder')
                if not d.is_relative_to(root().resolve()): raise Missing(f'{d} is not under {root()}')
                home, have = str(d.relative_to(root().resolve())), listed()
                if name in have and (root() / have[name]['home']).resolve() != d: raise Missing(f"the list has it at {have[name]['home']}")
                if int(name.split('-')[1]) >= MADE_UP:
                    kind, C = 'openstates', cc.index(); more = {f'supplements-{name[:2]}', 'supplements-top', 'id_registry.json', 'name_overrides.json'}
                    todo = {f'session-{name}': functools.partial(cc.session_files, d)} | {n: f for n, f in cc.pieces(cache).items() if n in more}
                    for n, f in todo.items():   # its numbers and our corrections go with it: nothing can rebuild them
                        said, r = cc.save_one(n, f, cc.base_of(cache, n), C.get(n, {}).get('contents_sha256'))
                        if said and said.startswith('FAILED'): raise Missing(said)
                        if r: C[n] = r
                    cc.write_index(C)
                else:
                    said, _, row = mc.save_one(str(d), False)
                    if said.startswith('FAILED'): raise Missing(said)
                    kind = 'original' if row is None else 'partial' if row['version'].startswith('partial-') else 'mac'
                    I = mc.read_index(); mine = [r for r in I if f"{r['state']}-{r['session_id']}" == name]
                    if row and [r['files_sha256'] for r in mine] != [row['files_sha256']]: mc.write_index([r for r in I if r not in mine] + [row])   # one line a session: the readers take the first
                have[name] = describe(name, kind, home); write_list(have); write_calls(sorted(have), have, again=(name,)); done.append(name)
                print('stored, read back and listed', name, kind, flush=True)
            except (Missing, SystemExit, OSError, RuntimeError, ValueError, ImportError) as e: bad += 1; print(f'🔴 NOT STORED {name}: {e}. The folder stays; run keep again', flush=True)
    if done: print(f'{len(done)} session(s) in the list. Commit sessions.tsv, rollcalls.gz, cache-copies.tsv and mac-copies.tsv in {HERE}, or other copies of the repo do not know them')
    return 1 if bad else 0


def relist():
    import cache_copies as cc
    have, ds = listed(), root() / 'research/legiscan-cache/datasets'
    want = {f"{c['state']}-{c['session_id']}": ('partial' if c['version'].startswith('partial-') else 'mac', c['folder']) for c in mc.read_index()}
    want |= {n.removeprefix('session-'): ('openstates', f"research/legiscan-cache/datasets-openstates/{n.removeprefix('session-')}") for n in cc.index() if n.startswith('session-')}
    for n in os.listdir(ds) if ds.is_dir() else []:
        if NAME.fullmatch(n) and n not in want and n not in have: want[n] = ('original', str((ds / n).resolve().relative_to(root().resolve())))
    bad = 0
    for n, (kind, home) in sorted(want.items()):
        if n in have: continue
        try:
            if not whole(root() / home): raise Missing(f'{n}: not on this computer, so it cannot be described')
            have[n] = describe(n, kind, home)
        except Missing as e: bad += 1; print('FAILED', e); continue
        print('added', n, kind, flush=True)
    write_list(have); write_calls(sorted(have), have); print(len(have), 'sessions in the list'); return 1 if bad else 0


def where(what, folder, or_none):
    """For TypeScript (packedSession.ts): one line a session, `name, folder, <path>`, or `name, packed, <pack>, <its sha256>, <part of the names to cut>, <marker>`.
    Nothing is put back on the disk. The pack was compared with the list the first time; its sum is kept beside it, and TypeScript compares that."""
    import packed; packed.S = sys.modules[__name__]
    names = [r['name'] for r in held(what[0], folder, or_none)] if re.fullmatch('[A-Za-z]{2}', what[0]) else what; out = []
    for n in names:
        r, here = listed().get(n), Path(folder) / n if folder else None
        place = here if here and whole(here) else root() / r['home'] if r else None
        how = os.environ.get('BILL_SESSIONS_PACKED')
        if not r or how == '0' or place and whole(place) and how != 'force': out.append((n, 'folder', str(session(n, folder)))); continue
        at = root() / 'research/legiscan-cache/packed-copies' / packed._listed_copy(r)[0]; note = at.with_name(at.name + '.sha256')
        if not at.is_file() or not note.is_file():
            packed.load(r); packed._open.clear(); tmp = note.with_name(f'{note.name}.{os.getpid()}'); tmp.write_text(hashlib.sha256(at.read_bytes()).hexdigest()); os.replace(tmp, note)
        used(n); out.append((n, 'packed', str(at), note.read_text().strip(), n + '/' if r['kind'] == 'openstates' else '', r['marker']))
    return out


def tidy(go, hours):
    """Take the session folders off the disk again. Only one that no tool asked for in `hours`, and whose every file equals the packed
    copy on this computer, read at that moment. Links stay, `partial` ones stay, a session that is not in the list stays."""
    import packed; packed.S = sys.modules[__name__]
    n = size = kept = bad = 0; marks = root() / 'research/legiscan-cache/last-used'
    for name, r in sorted(listed().items()):
        home = root() / r['home']
        if r['kind'] == 'partial' or home.is_symlink() or not whole(home): continue
        try: age = (time.time() - (marks / name).stat().st_mtime) / 3600
        except OSError: age = float('inf')
        if age < hours: kept += 1; continue
        try:
            files, dirs = {}, set()
            for d, subs, names in os.walk(home):
                at = Path(d)
                if any((at / x).is_symlink() for x in subs + names): raise Missing('there is a link inside')
                files |= {str((at / x).relative_to(home)): (at / x).read_bytes() for x in names if x != '.DS_Store'}
                dirs |= {str((at / x).relative_to(home)) for x in subs}
            p = packed.load(r, note=False); packed._open.clear()
            if files != p.files or dirs != set(p.tree) - {''}: raise Missing('the folder is not equal to its packed copy')
        except (Missing, OSError) as e: bad += 1; print(f'STAYS {name}: {e}', flush=True); continue
        n += 1; size += int(r['bytes'])
        if go: gone = Path(tempfile.mkdtemp(prefix='.leaving-', dir=home.parent)); os.rename(home, gone / 'x'); shutil.rmtree(gone)   # out of sight in one step, so no reader meets half a session
    print(f"{'deleted' if go else 'would delete'} {n} session folders ({size / 1e9:.1f} GB of content); {kept} asked for in the last {hours:g} hours stay; {bad} stay for another reason" + ('' if go else '. Add --go to delete'))
    return 1 if bad else 0


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('cmd', choices=['session', 'sessions', 'all', 'rollcall', 'relist', 'keep', 'tidy', 'where']); p.add_argument('what', nargs='*'); p.add_argument('--in', dest='folder'); p.add_argument('--or-none', action='store_true'); p.add_argument('--go', action='store_true'); p.add_argument('--hours', type=float, default=24); a = p.parse_args()
    if a.cmd == 'relist': return relist()
    if a.cmd == 'keep': return keep(a.what) if a.what else p.error('keep needs session folders')
    if a.cmd == 'tidy': return tidy(a.go, a.hours)
    if not a.what or a.cmd not in ('session', 'where') and len(a.what) != 1: p.error(f'{a.cmd} needs ' + ({'session': 'a session name', 'rollcall': 'one roll call number'}.get(a.cmd, 'one state')))
    try:
        if a.cmd == 'rollcall':
            n = session_of_call(a.what[0])
            if not n: raise Missing(f'roll call {a.what[0]}: in none of our sessions')
            print(n)
        elif a.cmd == 'where': print('\n'.join('\t'.join(x) for x in where(a.what, a.folder, a.or_none)))
        elif a.cmd == 'sessions':
            for r in held(a.what[0], a.folder, a.or_none):
                here = whole(Path(a.folder) / r['name'] if a.folder else root() / r['home'])
                print(r['name'], r['kind'], f"{r['year_start']}-{r['year_end']}", 'here' if here else 'stored', sep='\t')
        else:
            paths = on_hand(a.what[0], a.folder, a.or_none) if a.cmd == 'all' else [session(n, a.folder) for n in a.what]
            if paths: print('\n'.join(map(str, paths)))   # only when every one is there
    except Missing as e: print(f'STOP. {e}', file=sys.stderr); return 3
    return 0


if __name__ != '__main__' and (_how := os.environ.get('BILL_SESSIONS_PACKED', '1')) != '0':   # read packed copies in memory (packed.py); the command line still puts folders back
    if _how not in ('1', 'force'): raise SystemExit(f'BILL_SESSIONS_PACKED={_how}: 0, 1 or force')
    import packed
    packed.install(sys.modules[__name__], _how == 'force')

if __name__ == '__main__': sys.exit(main())
