"""packed.py: read a bill session from its packed copy, in memory, at the path where its folder would be.

WHY: 710 sessions take 25 GB as folders (millions of tiny files) and 0.65 GB packed. A scan of every state used to put all
of them back on the disk. With this on, a session that has no folder here is unpacked in memory, and nothing is written.

ON for every Python tool that imports `sessions` (or `_door`, or .planning/tools/bill_sessions.py). BILL_SESSIONS_PACKED=0: off, folders
    come back to the disk as before. BILL_SESSIONS_PACKED=force also ignores the folders that are here: to compare the two ways, not for work.
HOW: install() wraps open, os.stat, os.lstat, os.listdir and os.scandir, which glob, os.path, os.walk and pathlib use. Only a
path inside a listed session without a folder is answered here; every other path goes to the real function untouched.
STOPS (sessions.Missing), never "no votes": no copy, a copy that differs from the list, a write into a session, and a session
path given to another program, which could not see it. The command line of sessions.py still puts folders back: TypeScript needs them.
The packs are in legiscan-cache/packed-copies; one that is not there comes from our storage once, and is checked first."""
import builtins, collections, errno, hashlib, io, json, os, re, stat, sys, tarfile, tempfile, threading, zipfile

ROOM = int(os.environ.get('BILL_SESSIONS_MEMORY_MB') or 300) * 2**20   # unpacked sessions kept in memory; the oldest goes first
real = dict(open=builtins.open, stat=os.stat, lstat=os.lstat, listdir=os.listdir, scandir=os.scandir)
S = None            # the sessions module, set by install()
_force = False
_NAMED = re.compile(r'(?:^|/)(?:[A-Z]{2}-)?\d+(?:/|$)')
_SESSION = re.compile(r'(?:[A-Z]{2}-)?\d+')
_homes, _bases, _parents = {}, set(), {}   # real path of the folder -> line of the list; the last part of those paths
_where = {}         # path up to the session folder -> line of the list, or None when the real folder is to be used
_real_only = threading.local()   # set while a path is resolved: realpath itself asks lstat
_open = collections.OrderedDict()   # name -> Pack


class Pack:
    def __init__(self, r, files, dirs):
        self.name, self.files, self.size = r['name'], files, sum(len(b) for b in files.values())
        self.tree = {'': {}}      # folder -> {name: True for a folder}
        for d in dirs: self._add(d, True)
        for f in files: self._add(f, False)

    def _add(self, path, folder):
        while path:
            up, _, n = path.rpartition('/')
            if folder: self.tree.setdefault(path, {})
            known = up in self.tree and n in self.tree[up]
            self.tree.setdefault(up, {})[n] = folder
            if known: return
            path, folder = up, True


def _listed_copy(r):
    """(place of the pack under packed-copies, function that gets it from our storage, line of its own list)."""
    if r['kind'] == 'openstates':
        import cache_copies as cc
        c = cc.index().get('session-' + r['name'])
        if not c: raise S.Missing('no line in cache-copies.tsv')
        return f"openstates/{r['name']}/{c['contents_sha256']}.tar.zst", lambda: cc.stored(c), c
    c, path = r, r['version']
    if r['kind'] in ('mac', 'partial'):
        c = next((c for c in S.mc.read_index() if f"{c['state']}-{c['session_id']}" == r['name']), None)
        if not c: raise S.Missing('no line in mac-copies.tsv')
        path = c['path']
    def get():
        status, b = S.mc.http('GET', path)
        if status != 200: raise S.Missing(f'our storage answered {status or "nothing (no network?)"} for {path}')
        return b
    return path, get, c


def _unpack(r, b, c):
    """({name: bytes}, [folders]) of a pack, compared with the list every time."""
    files, dirs = {}, []
    if b[:2] == b'PK':
        with zipfile.ZipFile(io.BytesIO(b)) as z:
            for i in z.infolist():
                if i.is_dir(): dirs.append(i.filename.strip('/'))
                else: files[i.filename] = z.read(i)
    else:
        raw = S.fetch.unzstd(b); part = memoryview(raw)   # the files are windows on it, not copies
        with io.BytesIO(raw) as whole, tarfile.open(fileobj=whole, mode='r:') as t:   # closed at the end: a tarfile is a ring of references and would hold the bytes
            for m in t:
                n = m.name.rstrip('/')
                if m.isdir(): dirs.append(n)
                elif m.isreg() and not m.issparse(): files[n] = part[m.offset_data:m.offset_data + m.size]
                else: raise S.Missing(f'{n} is not a plain file')
    if r['marker']: files['.legiscan.json'] = json.loads(r['marker']).encode()
    sha = lambda x: hashlib.sha256(x).hexdigest()
    if r['kind'] == 'openstates':   # its names start with the session, and its list counts the empty folders
        import cache_copies as cc
        same = cc.contents([(n, sha(x), len(x)) for n, x in files.items()] + [(d + '/', 'empty folder', 0) for d in dirs]) == (c['contents_sha256'], int(c['files']), int(c['bytes']))
        cut = r['name'] + '/'; files = {n.removeprefix(cut): x for n, x in files.items()}; dirs = [d.removeprefix(cut) for d in dirs]
    else:
        same = S.mc.fingerprint({n: sha(x) for n, x in files.items()}) == c['files_sha256']; dirs += [e for e in r['empty_folders'].split('|') if e]
    if not same: raise S.Missing('the packed copy does not match the list')
    return files, dirs


def load(r, note=True):
    """The session in memory. Its pack comes from our storage when packed-copies has none, and is kept only after the check."""
    n = r['name']
    if n in _open: _open.move_to_end(n); return _open[n]
    while _open and sum(x.size for x in _open.values()) > ROOM // 2: _open.popitem(last=False)   # room first, then the next one
    try:
        place, get, c = _listed_copy(r); at = S.root() / 'research/legiscan-cache/packed-copies' / place
        here = at.is_file(); b = at.read_bytes() if here else get()
        p = Pack(r, *_unpack(r, b, c))
        if not here:
            at.parent.mkdir(parents=True, exist_ok=True); fd, tmp = tempfile.mkstemp(dir=at.parent, prefix='.coming-')
            with os.fdopen(fd, 'wb') as f: f.write(b)
            os.replace(tmp, at)
    except (Exception, SystemExit) as e: raise S.Missing(f'{n}: no folder on this computer, and not brought back: {e if isinstance(e, SystemExit) else repr(e)}') from e
    if note: S.used(n)
    _open[n] = p
    while len(_open) > 1 and sum(x.size for x in _open.values()) > ROOM: _open.popitem(last=False)
    return p


def _find(path):
    """(line of the list, name inside the session) for a path of a session that has no folder here; else None."""
    if isinstance(path, int) or getattr(_real_only, 'on', False): return None
    try: p = os.fspath(path)
    except TypeError: return None
    if isinstance(p, bytes): p = os.fsdecode(p)
    if not _NAMED.search(p): return None   # quick no for every other path
    parts = p.split('/')
    for i, x in enumerate(parts):
        if x not in _bases: continue
        top = '/'.join(parts[:i + 1])
        if top not in _where:
            _real_only.on = True
            try: home = os.path.realpath(top)   # follows a link whose folder is gone
            finally: _real_only.on = False
            r = _homes.get(home); key = top if top.startswith('/') else None   # a relative path means another place after a chdir
            use = r if r and (_force or not _whole(home)) else None
            if key: _where[key] = use
        else: use = _where[top]
        if use:
            rest = os.path.normpath('/'.join(parts[i + 1:]) or '.')
            if rest.startswith('..'): raise S.Missing(f'{p}: a path out of a packed session')
            return use, '' if rest == '.' else rest
    return None


def _whole(home):
    """The same question as sessions.whole, asked of the real disk."""
    try: return any(re.fullmatch('[A-Z]{2}', n) and any(e.is_dir() for e in real['scandir'](f'{home}/{n}')) for n in real['listdir'](home))
    except OSError: return False


def _gone(path): return FileNotFoundError(errno.ENOENT, os.strerror(errno.ENOENT), os.fspath(path))


def _stat(r, name, path):
    p = load(r)
    if name in p.tree: return os.stat_result((stat.S_IFDIR | 0o555, 0, 0, 2, os.getuid(), os.getgid(), 0, 0, 0, 0))
    if name not in p.files: raise _gone(path)
    return os.stat_result((stat.S_IFREG | 0o444, 0, 0, 1, os.getuid(), os.getgid(), len(p.files[name]), 0, 0, 0))


class Entry:
    """What os.scandir gives for one name."""
    def __init__(self, r, folder, path, name, is_folder, link=None):   # link: None inside a session, else this is the session folder itself
        self._r, self._in, self.path, self.name, self._d, self._link = r, f'{folder}/{name}' if folder else name, os.path.join(path, name), name, is_folder, link
    def is_dir(self, *, follow_symlinks=True): return self._d
    def is_file(self, *, follow_symlinks=True): return not self._d
    def is_symlink(self): return bool(self._link)
    def is_junction(self): return False
    def stat(self, *, follow_symlinks=True): return _stat(self._r, '' if self._link is not None else self._in, self.path)
    def __fspath__(self): return self.path


class Scan:
    def __init__(self, entries): self._e = iter(entries)
    def __iter__(self): return self
    def __next__(self): return next(self._e)
    def __enter__(self): return self
    def __exit__(self, *a): self.close()
    def close(self): self._e = iter(())


def _names(r, name, path):
    p = load(r)
    if name in p.files: raise NotADirectoryError(errno.ENOTDIR, os.strerror(errno.ENOTDIR), os.fspath(path))
    if name not in p.tree: raise _gone(path)
    return sorted(p.tree[name].items())


def _v_open(file, mode='r', buffering=-1, encoding=None, errors=None, newline=None, closefd=True, opener=None):
    hit = _find(file)
    if not hit: return real['open'](file, mode, buffering, encoding, errors, newline, closefd, opener)
    if set(mode) & set('wax+'): raise S.Missing(f'{file}: a session is never written to')
    p = load(hit[0])
    if hit[1] in p.tree: raise IsADirectoryError(errno.EISDIR, os.strerror(errno.EISDIR), os.fspath(file))
    if hit[1] not in p.files: raise _gone(file)
    b = io.BytesIO(p.files[hit[1]]); b.name = os.fspath(file)
    return b if 'b' in mode else io.TextIOWrapper(b, encoding=encoding, errors=errors, newline=newline)


def _v_stat(path, *, dir_fd=None, follow_symlinks=True):
    hit = _find(path) if dir_fd is None else None
    return _stat(*hit, path) if hit else real['stat'](path, dir_fd=dir_fd, follow_symlinks=follow_symlinks)


def _v_lstat(path, *, dir_fd=None):
    hit = _find(path) if dir_fd is None else None
    return _stat(*hit, path) if hit else real['lstat'](path, dir_fd=dir_fd)


def _gone_from(path):
    """Names of the packed sessions whose own place is this real folder: a search of the folder must find them."""
    if isinstance(path, (int, bytes)) or getattr(_real_only, 'on', False): return []
    _real_only.on = True
    try: names = _parents.get(os.path.realpath(path), ())
    finally: _real_only.on = False
    return [n for n in names if _find(os.path.join(os.path.abspath(path), n))]


def _v_listdir(path='.'):
    hit = _find(path)
    if hit: return [n for n, _ in _names(*hit, path)]
    got = real['listdir'](path); more = _gone_from(path)
    return got + [n for n in more if n not in set(got)] if more else got


def _v_scandir(path='.'):
    hit = _find(path)
    if hit: return Scan([Entry(hit[0], hit[1], os.fspath(path), n, d) for n, d in _names(*hit, path)])
    if isinstance(path, (int, bytes)): return real['scandir'](path)
    more, path = _gone_from(path), os.fspath(path)
    with real['scandir'](path) as it: got = list(it)
    out = []
    for e in got:   # a link to a session that is packed: a folder, where the disk says "a link to nothing"
        r = _find(os.path.join(os.path.abspath(path), e.name)) if _SESSION.fullmatch(e.name) else None
        out.append(Entry(r[0], '', path, e.name, True, e.is_symlink()) if r else e)
    have = {e.name for e in got}
    return Scan(out + [Entry(_find(os.path.join(os.path.abspath(path), n))[0], '', path, n, True, False) for n in more if n not in have])


def _watch(event, args):
    """Another program sees only the disk: a session path given to it would be "no such file", or worse, no result."""
    if event == 'subprocess.Popen':
        a = args[1]; words = [a] if isinstance(a, (str, bytes, os.PathLike)) else list(a or [])
        for w in words:
            for x in os.fsdecode(w).split():
                if _find(x.split('=', 1)[-1].strip('\'"')): raise S.Missing(f'{x}: this session is packed, and another program cannot read it. Bring it back first: npm run session --prefix backend -- session <ST>-<id>')


def reload():
    """Read the list again (the tests change it)."""
    _where.clear(); _open.clear(); _homes.clear(); _bases.clear(); _parents.clear()
    for r in S.listed().values():
        h = os.path.realpath(S.root() / r['home']); _homes[h] = r; _bases.add(os.path.basename(h)); _bases.add(r['name'])
        _parents.setdefault(os.path.dirname(h), []).append(os.path.basename(h))


def install(sessions, force=False):
    global S, _force
    first = S is None; S, _force = sessions, force; reload()
    if not first: return
    builtins.open = io.open = _v_open
    os.stat, os.lstat, os.listdir, os.scandir = _v_stat, _v_lstat, _v_listdir, _v_scandir
    sys.addaudithook(_watch)
