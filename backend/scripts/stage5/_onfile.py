"""LegiScan datasets already on disk are the default source for the vote tools; the live API is the exception.

Why: Tennessee, Kentucky and South Carolina (2026-11-14) each ran step 7 against the live API, hit the monthly cap,
stopped, and asked the runner the same question. The datasets were on disk each time. src/lib/legiscan/client.ts reads
them when LEGISCAN_DATASETS is set, and nothing set it.

onfile_env(stage5 dir, state): {} when the caller already chose (LEGISCAN_DATASETS is set), when the runner allowed
the live API for this run (LEGISCAN_LIVE=1), or when <stage5>/legiscan/ds names no session of the state; else the two
variables to set. No ds folder at all while we hold sessions of the state: the run stops (stage5_init.py makes the links). A session it names that is not on this computer comes back from our storage first, or the run stops
(_door.py): a missing folder never leads to the live API. A dataset is a snapshot: newest_roll_call() gives the date of its last roll call, and a vote after
that date is not in it."""
import csv, glob, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _door


def ds_state(recipe):
    """The two letters whose datasets a recipe reads: its state, or US for the federal unit, whose recipe has an empty state.
    Healthcare us-01 (2026-12-28) read one vote of Congress from the live API while the US datasets were on disk."""
    return recipe.get('state') or ('US' if recipe.get('unit') == 'federal' else '')


def onfile_env(stage5, state, env=os.environ):
    if env.get('LEGISCAN_DATASETS') or env.get('LEGISCAN_LIVE') == '1' or not state: return {}
    root = os.path.join(stage5, 'legiscan', 'ds')
    if not os.path.lexists(root) and not _door.homes(root):   # a topic that never had a ds folder: never on to the live API
        if not any(n.startswith(state.upper() + '-') for n in _door.listed()): return {}
        sys.exit(f'{root}: no such folder, and we hold sessions of {state.upper()}. Run: python3 -I scripts/stage5/stage5_init.py sessions --stage5 {stage5}')
    if not _door.files(root, state): return {}
    return {'LEGISCAN_DATASETS': root, 'LEGISCAN_DATASET_STATES': state.upper()}


def newest_roll_call(root, state):
    """(date of the newest roll call on disk, number of sessions on disk); (None, n) when no session holds a roll call.
    Read from the newest year whose sessions hold any roll call: a session just opened has bills and no votes yet
    (Florida, 2026-11-15: the 2027 session's first bills made step 7 print "newest roll call none")."""
    sess = []
    for d in _door.files(root, state, '*', '*'):
        bills = sorted(glob.glob(os.path.join(d, 'bill', '*.json')))
        if bills:
            s = json.load(open(bills[0]))['bill']['session']
            sess.append((int(s.get('year_end') or s.get('year_start') or 0), d))
    if not sess: return None, 0
    for top in sorted({y for y, _ in sess}, reverse=True):
        newest = ''
        for _, d in (x for x in sess if x[0] == top):
            for f in glob.glob(os.path.join(d, 'vote', '*.json')):
                newest = max(newest, json.load(open(f))['roll_call'].get('date') or '')
        if newest: return newest, len(sess)
    return None, len(sess)


ROLLCALL_URL = re.compile(r'^https://legiscan\.com/([A-Z]{2})/rollcall/[A-Za-z0-9]+/id/(\d+)/?$')
BILL_URL = re.compile(r'^https://legiscan\.com/([A-Z]{2})/bill/[A-Za-z0-9]+/(\d{4})(?:/[A-Za-z0-9]+)?/?$')
LINE_HEAD = re.compile(r'^LegiScan [A-Z]{2} (.+?) [A-Z]{1,5}\d+[A-Z]?\b')
LINE_DAY = re.compile(r'\((?:\w+), (\d{4}-\d{2}-\d{2}),')


def sessions_on_disk(root, state):
    """[(first year, last year, session folder)] of the state's datasets on disk, oldest first."""
    out = []
    for d in _door.files(root, state, '*', '*'):
        bills = sorted(glob.glob(os.path.join(d, 'bill', '*.json')))
        if bills:
            s = json.load(open(bills[0]))['bill']['session']
            out.append((int(s['year_start']), int(s.get('year_end') or s['year_start']), d))
    return sorted(out)


def dataset_gaps(root, state, evidence_csv):
    """The cited LegiScan pages the datasets on disk cannot answer: a roll call with no vote/<id>.json in any of the
    state's sessions, or a bill page whose year no session covers. With LEGISCAN_DATASETS set the verifier fails such a
    line WITHOUT saying why (federal-07-held, 2026-12-02: 19 senators' 2013 roll call, datasets from 2017).
    Returns [(url, session named in the line or '', day or '')], each url once."""
    sess = sessions_on_disk(root, state)
    votes = {os.path.basename(f)[:-5] for _, _, d in sess for f in glob.glob(os.path.join(d, 'vote', '*.json'))}
    gaps, seen = [], set()
    if not os.path.exists(evidence_csv): return gaps
    for r in csv.DictReader(open(evidence_csv)):
        u = (r.get('source_url') or '').strip()
        if u in seen: continue
        m, b = ROLLCALL_URL.match(u), BILL_URL.match(u)
        if m and m.group(1) == state.upper(): miss = m.group(2) not in votes
        elif b and b.group(1) == state.upper(): miss = not any(a <= int(b.group(2)) <= z for a, z, _ in sess)
        else: continue
        if not miss: continue
        seen.add(u); h, day = LINE_HEAD.match(r.get('snippet') or ''), LINE_DAY.search(r.get('snippet') or '')
        gaps.append((u, h.group(1) if h else '', day.group(1) if day else ''))
    return gaps


if __name__ == '__main__':   # _onfile.py <stage5 dir> <ST>: prints the datasets folder when it names the state (write-batch.sh)
    got = onfile_env(sys.argv[1], sys.argv[2], env={})
    if got: print(got['LEGISCAN_DATASETS'])
