"""legiscan_counted.py: the only way a Python script may call the LegiScan API.

Every call first reserves one query in production's essentials.legiscan_query_counter through
essentials.legiscan_take_query (CA_0459), the same gate src/lib/legiscan/client.ts uses. Python callers
are always RESEARCH: they stop at 1,500 queries of their own a month, and everyone stops at 9,900.
Why: in November 2026 research scripts called the API directly, uncounted (LegiScan 10,015 vs our counter
8,137), and the weekly production job failed for two weeks.

    sys.path.insert(0, '<backend>/scripts/lib'); from legiscan_counted import query
    data = query('getDatasetList', state='US')        # dict; raises LegiscanRefused past the share
    zip_bytes = dataset(d['session_id'], d['dataset_hash'], d['access_key'], state='US', caller='my-script')

🔴 query() refuses op='getDataset'. A dataset comes only through dataset(), which first claims the session_id +
dataset_hash in ops.legiscan_dataset_served (CA_0753) and refuses a version LegiScan has sent us before: that repeat
is what got dataset access suspended (2026-11-13, 2026-12-09). There is no override. Read our copy first
(scripts/legiscan/fetch.py from_production_archive: the legiscan-datasets bucket).

Needs LEGISCAN_API_KEY and DATABASE_URL, from the environment or backend/.env. Never prints either.
"""
import json, os, subprocess, sys, time, urllib.parse, urllib.request

ENV_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '.env')
MIN_GAP_S = 0.6
_last = [0.0]
# LegiScan's suspension reply, once seen in this process: no further dataset is asked for (CA_0754).
_suspended = []


class LegiscanRefused(RuntimeError):
    """The month's budget (overall or the research share) is spent; no call was made."""


class DatasetRefused(RuntimeError):
    """A dataset download that must not be made. kind: 'repeat' (ops.legiscan_dataset_served has the pair; no call
    made), 'legiscan' (LegiScan refused: a suspension), 'gate' (the claim could not be checked; no call made)."""
    def __init__(self, kind, message):
        super().__init__(message)
        self.kind = kind


def _env(name):
    if os.environ.get(name):
        return os.environ[name]
    if os.path.exists(ENV_FILE):
        for ln in open(ENV_FILE):
            if ln.startswith(name + '='):
                return ln.split('=', 1)[1].strip().strip('"').strip("'")
    raise RuntimeError(f'{name} is not set (environment or backend/.env)')


def _pg_env():
    """libpq variables from DATABASE_URL, so the password never appears in argv."""
    u = urllib.parse.urlparse(_env('DATABASE_URL'))
    return dict(os.environ, PGHOST=u.hostname or '', PGPORT=str(u.port or 5432),
                PGUSER=urllib.parse.unquote(u.username or ''), PGPASSWORD=urllib.parse.unquote(u.password or ''),
                PGDATABASE=(u.path or '/postgres').lstrip('/') or 'postgres',
                PGSSLMODE=os.environ.get('PGSSLMODE', 'require'))


def take_query():
    """Reserve one research query. Returns (queries, research_queries) this month; raises LegiscanRefused."""
    r = subprocess.run(['psql', '-X', '-A', '-t', '-q', '-F', '\t', '-v', 'ON_ERROR_STOP=1', '-c',
                        'select queries, research_queries from essentials.legiscan_take_query(true)'],
                       env=_pg_env(), capture_output=True, text=True, timeout=60)
    if r.returncode:
        raise RuntimeError('LegiScan counter: database error: ' + r.stderr.strip()[:300])
    rows = [ln for ln in r.stdout.splitlines() if ln.strip()]
    if not rows:
        raise LegiscanRefused('LegiScan budget refused (research share of 1,500 a month, or 9,900 overall): '
                              'no call made. Read the datasets on disk instead.')
    q, rq = rows[0].split('\t')
    return int(q), int(rq)


def _psql_vars(sql_text, **vars_):
    """Run one statement with psql variables (:'name'), so no value is pasted into the SQL. Returns stdout lines."""
    args = ['psql', '-X', '-A', '-t', '-q', '-v', 'ON_ERROR_STOP=1']
    for k, v in vars_.items():
        args += ['-v', f'{k}={v}']
    r = subprocess.run(args, input=sql_text, env=_pg_env(), capture_output=True, text=True, timeout=60)
    if r.returncode:
        raise RuntimeError(r.stderr.strip()[:300])
    return [ln.strip() for ln in r.stdout.splitlines() if ln.strip()]


def claim_dataset(session_id, dataset_hash, state, caller):
    """True if this session_id + dataset_hash was claimed now (never sent to us before); False if it is a repeat."""
    try:
        rows = _psql_vars("select ops.legiscan_claim_dataset(:'sid'::integer, :'h', nullif(:'st', ''), :'caller')",
                          sid=int(session_id), h=str(dataset_hash), st=state or '', caller=caller)
    except Exception as e:
        raise DatasetRefused('gate', f'LegiScan dataset {session_id}: could not check ops.legiscan_dataset_served '
                                     f'({str(e)[:200]}); no call made')
    return rows == ['t']


def dataset(session_id, dataset_hash, access_key, state, caller, timeout=600):
    """Download one dataset ZIP from LegiScan, once ever per session_id + dataset_hash (CA_0753). Returns the ZIP bytes.
    The claim stands even if the download then fails: LegiScan may have counted it, so a retry would be a repeat."""
    if _suspended:
        raise DatasetRefused('legiscan', f'LegiScan dataset {session_id}: not asked, because LegiScan refused a dataset '
                             f'earlier in this run ({_suspended[0][:200]})')
    if not claim_dataset(session_id, dataset_hash, state, caller):
        raise DatasetRefused('repeat', f'LegiScan dataset {session_id} hash {str(dataset_hash)[:10]} was sent to us '
                             'before (ops.legiscan_dataset_served): downloading it again is a repeat LegiScan suspends '
                             'us for. No call made. Read the legiscan-datasets bucket or a Mac copy; if neither has '
                             'it, ask LegiScan in writing first (CA_0753)')
    data = _call('getDataset', timeout, id=session_id, access_key=access_key)
    if data.get('status') != 'OK':
        msg = json.dumps(data.get('alert', data))[:300]
        if 'suspended' in msg or 'excessive downloads' in msg:
            _suspended.append(msg)
            # LegiScan sent nothing, so the pair may be claimed again once access returns (CA_0754).
            try:
                _psql_vars("select ops.legiscan_mark_refused(:'sid'::integer, :'h')", sid=int(session_id), h=str(dataset_hash))
            except Exception as e:
                print(f'legiscan_counted: dataset {session_id} refused by LegiScan; could not mark it refused ({str(e)[:200]}), '
                      'so this version stays claimed')
            raise DatasetRefused('legiscan', f'LegiScan getDataset refused: {msg}')
        raise RuntimeError(f'LegiScan getDataset error: {msg}')
    import base64
    zip_bytes = base64.b64decode(data['dataset']['zip'])
    try:
        _psql_vars("select ops.legiscan_mark_received(:'sid'::integer, :'h')", sid=int(session_id), h=str(dataset_hash))
    except Exception as e:
        print(f'legiscan_counted: dataset {session_id} received, but received_at not stamped ({str(e)[:200]})')
    return zip_bytes


def _call(op, timeout, **params):
    """One counted call; returns the parsed JSON whatever its status."""
    take_query()
    wait = MIN_GAP_S - (time.time() - _last[0])
    if wait > 0:
        time.sleep(wait)
    _last[0] = time.time()
    url = 'https://api.legiscan.com/?' + urllib.parse.urlencode(dict(params, key=_env('LEGISCAN_API_KEY'), op=op))
    req = urllib.request.Request(url, headers={'User-Agent': 'EmpoweredVoteBot/1.0'})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.load(r)


def our_copy_root(cwd=None):
    """The LegiScan datasets we hold: LEGISCAN_CACHE, else <workspace>/.planning/research/legiscan-cache/datasets above
    the working folder (the folder scripts/legiscan/fetch.py fills). None on a machine without a legiscan-cache folder,
    or with LEGISCAN_CACHE=none. The datasets folder itself may be gone: its sessions come back (legiscan/sessions.py)."""
    env = os.environ.get('LEGISCAN_CACHE')
    if env == 'none':
        return None
    if env:
        if not os.path.isdir(env):
            raise SystemExit(f'LEGISCAN_CACHE={env}: no such folder. No LegiScan call made.')
        return env
    d = os.path.abspath(cwd or os.getcwd())
    for _ in range(12):
        c = os.path.join(d, '.planning', 'research', 'legiscan-cache')
        if os.path.isdir(c):
            return os.path.join(c, 'datasets')
        up = os.path.dirname(d)
        if up == d:
            break
        d = up
    return None


def _door():
    """scripts/legiscan/sessions.py: a session we hold that is not on this computer comes back, or the program stops."""
    d = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'legiscan')
    if d not in sys.path:
        sys.path.append(d)
    import sessions
    return sessions


def _session_dirs(root, session_id):
    """<root>/<ST>-<session_id>/<ST>/<session folder>/ for one session (usually one). [] only when we do not hold it."""
    import glob
    door = _door()
    for name in [n for n in door.listed() if n.split('-')[1] == str(int(session_id))]:
        return [d for d in glob.glob(os.path.join(str(door.session(name, root)), '*', '*')) if os.path.isdir(os.path.join(d, 'bill'))]
    return [d for d in glob.glob(os.path.join(root, f'*-{int(session_id)}', '*', '*')) if os.path.isdir(os.path.join(d, 'bill'))]


def our_copy(op, params, root=None):
    """Answer from the datasets we hold, or None (then LegiScan is asked). A session we hold that cannot be read stops the
    program (sessions.Missing): it is never a reason to ask LegiScan. Chris, 2026-12-17: "we should always check
    our db first". Same rules as src/lib/legiscan/datasetQuery.ts ourCopyQuery:
      getRollCall: legiscan/rollcalls.gz names the session, then <session>/vote/<id>.json; else any dataset on disk;
      getSessionPeople: <session>/people/*.json;
      getBill: our database names the LegiScan session (legislative_bills.external_id 'legiscan-<id>'), then its file.
    A dataset is a snapshot; LEGISCAN_LIVE=1 skips this."""
    import glob
    root = root if root is not None else our_copy_root()
    if not root:
        return None
    if op == 'getRollCall':
        door = _door(); name = door.session_of_call(params['id'])
        if name:
            hits = glob.glob(os.path.join(str(door.session(name, root)), '*', '*', 'vote', f"{int(params['id'])}.json"))
            if not hits:
                raise door.Missing(f"roll call {params['id']}: {name} should hold it (rollcalls.gz) and does not. No LegiScan call made.")
            return dict(status='OK', **json.load(open(hits[0])))
        if int(params['id']) >= 90_000_000:
            raise door.Missing(f"roll call {params['id']}: a number of our own Open States conversion, in no session we hold; LegiScan does not know it")
        hits = glob.glob(os.path.join(root, '*-*', '*', '*', 'vote', f"{int(params['id'])}.json"))
        return dict(status='OK', **json.load(open(hits[0]))) if hits else None
    if op == 'getSessionPeople':
        dirs = _session_dirs(root, params['id'])
        if not dirs:
            return None
        people = [json.load(open(f)).get('person') for f in sorted(glob.glob(os.path.join(dirs[0], 'people', '*.json')))]
        return {'status': 'OK', 'sessionpeople': {'people': [p for p in people if p]}}
    if op == 'getBill':
        rows = _psql_vars("select s.external_id from essentials.legislative_bills b join essentials.legislative_sessions s "
                          "on s.id = b.session_id where b.external_id = :'ext' and s.source = 'legiscan' limit 1",
                          ext=f"legiscan-{int(params['id'])}")
        if not rows:
            return None
        for d in _session_dirs(root, rows[0]):
            for f in glob.glob(os.path.join(d, 'bill', '*.json')):
                j = json.load(open(f))
                if int(j.get('bill', {}).get('bill_id', -1)) == int(params['id']):
                    return dict(status='OK', **j)
        return None
    return None


def query(op, timeout=600, **params):
    """One counted LegiScan call. Returns the parsed JSON; raises on HTTP or LegiScan errors. Never getDataset.
    Our copy first: a roll call, member list or bill we already hold is read from it and no query is spent."""
    if op == 'getDataset':
        raise RuntimeError('query() refuses getDataset: use dataset(), which claims the version in '
                           'ops.legiscan_dataset_served first and refuses a repeat (CA_0753)')
    if op == 'getBillText':
        raise RuntimeError('query() refuses getBillText: use `npm run bill-text -- get <bill>`, which reads our saved copy first '
                           'and saves what it downloads (CA_0776)')
    if os.environ.get('LEGISCAN_LIVE', '').lower() not in ('1', 'true', 'yes'):
        ours = our_copy(op, params)
        if ours is not None:
            return ours
    data = _call(op, timeout, **params)
    if data.get('status') != 'OK':
        # Never echo the URL: it carries the key.
        raise RuntimeError(f'LegiScan {op} error: ' + json.dumps(data.get('alert', data))[:300])
    return data


def bill_text_document(doc_id, timeout=120):
    """LegiScan's copy of one bill document. Only scripts/bill_text.py calls this: it looks in the shared store first, holds
    the bill's claim, and saves the bytes, so one document is asked for once."""
    data = _call('getBillText', timeout, id=int(doc_id))
    if data.get('status') != 'OK':
        raise RuntimeError('LegiScan getBillText error: ' + json.dumps(data.get('alert', data))[:300])
    return data
