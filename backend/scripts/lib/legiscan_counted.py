"""legiscan_counted.py: the only way a Python script may call the LegiScan API.

Every call first reserves one query in production's essentials.legiscan_query_counter through
essentials.legiscan_take_query (CA_0459), the same gate src/lib/legiscan/client.ts uses. Python callers
are always RESEARCH: they stop at 1,500 queries of their own a month, and everyone stops at 9,900.
Why: in November 2026 research scripts called the API directly, uncounted (LegiScan 10,015 vs our counter
8,137), and the weekly production job failed for two weeks.

    sys.path.insert(0, '<backend>/scripts/lib'); from legiscan_counted import query
    data = query('getDatasetList', state='US')        # dict; raises LegiscanRefused past the share

Needs LEGISCAN_API_KEY and DATABASE_URL, from the environment or backend/.env. Never prints either.
"""
import json, os, subprocess, time, urllib.parse, urllib.request

ENV_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '.env')
MIN_GAP_S = 0.6
_last = [0.0]


class LegiscanRefused(RuntimeError):
    """The month's budget (overall or the research share) is spent; no call was made."""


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


def query(op, timeout=600, **params):
    """One counted LegiScan call. Returns the parsed JSON; raises on HTTP or LegiScan errors."""
    take_query()
    wait = MIN_GAP_S - (time.time() - _last[0])
    if wait > 0:
        time.sleep(wait)
    _last[0] = time.time()
    url = 'https://api.legiscan.com/?' + urllib.parse.urlencode(dict(params, key=_env('LEGISCAN_API_KEY'), op=op))
    req = urllib.request.Request(url, headers={'User-Agent': 'EmpoweredVoteBot/1.0'})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        data = json.load(r)
    if data.get('status') != 'OK':
        # Never echo the URL: it carries the key.
        raise RuntimeError(f'LegiScan {op} error: ' + json.dumps(data.get('alert', data))[:300])
    return data
