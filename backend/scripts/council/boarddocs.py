"""BoardDocs (school boards). Its detailed agenda holds each motion with the votes by name, so that is what is read.
It is reached only through fetch-boarddocs.sh, which was approved on 2026-12-12 for go.boarddocs.com and www.boarddocs.com and reaches nothing else."""
import html, json, os, re, subprocess, time
from datetime import date

import ask as A
import minutes
from records import Answer

REPO = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
SCRIPT = os.path.join(REPO, '.claude', 'skills', 'scout-jurisdiction', 'scripts', 'fetch-boarddocs.sh')
last = [0.0]   # when it was asked last: 2 seconds between two questions, as everywhere


def run(*args):
    """Bytes of one answer."""
    time.sleep(max(0, last[0] + 2 - time.time())); out = os.path.join(REPO, '.scout-cache', f'council-{os.getpid()}')
    try:
        r = subprocess.run(['bash', SCRIPT, *args, out], capture_output=True, text=True, timeout=310); last[0] = time.time()
        if 'firewall refused' in r.stderr or re.match(r'(401|403) ', r.stdout): raise A.Closed('BoardDocs refused our tools')
        if r.returncode and not r.stdout.startswith('200 '): raise A.Down((r.stdout[:4].strip() and 'HTTP ' + r.stdout[:3]) or r.stderr.strip()[:200])
        with open(out, 'rb') as f: return f.read()
    except subprocess.TimeoutExpired: raise A.Down('no answer')
    finally:
        if os.path.exists(out): os.remove(out)


def committees(t):
    out = {i: html.unescape(n) for i, n in re.findall(r'committeeid="([A-Z0-9]+)"[^>]*aria-label="([^"]*)"', t)}
    if not out: raise A.Down('its page names no board')
    return out


def search(system, q, ask):
    site = re.fullmatch(r'https://go\.boarddocs\.com/([a-z]+/[\w-]+)/Board\.nsf/Public', system['base'])[1]; root = f'https://go.boarddocs.com/{site}/Board.nsf/'; today = str(date.today())
    of = lambda name, days, short, *args: ask.kept(root + name, days, lambda _, b: short(b.decode('utf-8-sig', 'replace')), get=lambda: (root + name, run(*args)))
    there = of('Public', A.SEARCH, committees, 'page', site); boards = {i: n for i, n in there.items() if q.boards or minutes.governs(n)}
    main = set(boards) if not q.boards else {i for i, n in there.items() if minutes.governs(n)}
    if len(there) == 1: boards = there; main = set(there)
    if not boards: raise A.Down('its page names no governing board')
    docs = []
    for i, name in boards.items():
        for m in of(f'BD-GetMeetingsList?open&committee={i}', A.SEARCH, json.loads, 'meetings', site, i):
            d = m.get('numberdate') or ''
            if len(d) != 8 or f'{d[:4]}-{d[4:6]}-{d[6:]}' > today: continue
            docs.append(minutes.Doc(f'{d[:4]}-{d[4:6]}-{d[6:]}', f"{name}, {m['name']}", 'motions', f"{root}goto?open&id={m['unique']}", get=lambda i=i, u=m['unique']: run('agenda', site, i, u), own='board' if i in main else ''))
    days = [d.day for d in docs]; out = Answer(first=min(days, default=''), last=max(days, default='')); start, end = minutes.period(q, out)
    return minutes.read([d for d in docs if start <= d.day <= end], q, ask, out)
