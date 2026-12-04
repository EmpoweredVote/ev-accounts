"""The Stage 0a scoreboard: every Season 3 topic's Season 2 seat rate in one read-only run, to rank which topics to prep.

  python3 -I scripts/stage5/s3_scoreboard.py [--out <dir>] [--coverage <tracker data.json>]

Why (2026-12-03): the order of work across 59 topics needs one comparable number per topic before any Stage 0a
session spends tokens on it. This runs `topic:seat-rate --season open --json` (the Season 2 answers, a small table)
for every topic the draft season asks, with no model and no judgment: blanks stay "unclassified" here, because
classifying them is Stage 0a's own work (SKILL.md, reference/stage0a-audit.md).

Columns: Season 2 rows, seated, seat rate, the share of seats on the most-used rung (a ladder that puts most seats on
one rung separates people poorly), and people in scope by level from the Season 3 tracker's coverage (levels.mts),
when its data.json is on this machine. Rows are sorted by federal plus state people in scope (Stage 5's reach), then
by seat rate, lowest first. Scope depends only on the levels a topic is asked at (measured 2026-12-03: 38 topics
share 5,734 federal and state people), so it groups topics and the seat rate ranks them within a group.

Writes `<out>/SCOREBOARD-<date>.md` and `.json` (default out: <research root>/s3-scoreboard). Never writes the
database. Exit 2 when seat-rate fails for a topic (the run stops; no partial file).
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from _args import opt
import json, subprocess
from next_step import BACKEND, RESEARCH, HOME_GH, pins

USAGE = 's3_scoreboard.py [--out <dir>] [--coverage <data.json>]'


def seat_rate(key):
    p = subprocess.run(['npm', 'run', '-s', 'topic:seat-rate', '--', '--topic', key, '--season', 'open', '--json'],
                       cwd=BACKEND, capture_output=True, text=True)
    if p.returncode: print(f'STOP: topic:seat-rate failed for {key}: {(p.stdout + p.stderr)[-300:]}'); sys.exit(2)
    return json.loads(p.stdout[p.stdout.index('{'):])


def row(key, sr, cov):
    t = sr['total']; seats = t['seated']; per = {k: v for k, v in t['perRung'].items() if k != 'between'}
    lv = (cov or {}).get(key, {}).get('levels', {})
    n = lambda L: lv.get(L, {}).get('inScope', 0) if lv.get(L, {}).get('asked') else 0
    return {'topic': key, 'rows': t['rows'], 'seated': seats, 'rate': round(100 * seats / t['rows']) if t['rows'] else None,
            'top_rung': max(per, key=per.get) if seats else '', 'top_share': round(100 * max(per.values()) / seats) if seats else None,
            'fed_state': n('federal') + n('state'), 'local': n('local') + n('school'), 'judges': n('judicial'),
            'by_level': {L: {'rows': v['rows'], 'seated': v['seated']} for L, v in sr['byLevel'].items() if v['rows']}}


def main():
    out = opt('--out') or os.path.join(RESEARCH, 's3-scoreboard')
    cpath = opt('--coverage') or os.path.join(HOME_GH, '.planning', 's3-tracker', 'data.json')
    cov = json.load(open(cpath))['coverage']['topics'] if os.path.exists(cpath) else None
    keys = sorted(k for k, p in pins().items() if p.get('id3'))
    rows = [row(k, seat_rate(k), cov) for k in keys]
    if not any(r['rows'] for r in rows): print('STOP: every topic shows 0 Season 2 rows: the read is blind'); sys.exit(2)
    rows.sort(key=lambda r: (-r['fed_state'], r['rate'] if r['rate'] is not None else -1, r['topic']))
    day = subprocess.run(['date', '+%Y-%m-%d'], capture_output=True, text=True).stdout.strip()
    os.makedirs(out, exist_ok=True)
    pct = lambda x: '—' if x is None else f'{x}%'
    L = [f'# Season 3 Stage 0a scoreboard ({day})', '',
         'Read-only: Season 2 answers per topic (`topic:seat-rate --season open`), no model. Blanks are not classified',
         'here; that is each topic\'s Stage 0a. People in scope come from the tracker\'s coverage'
         + ('' if cov else ' (not found on this machine: columns are 0)') + '.',
         'Everyone at a level the topic is asked at is in scope, so the scope columns group topics by the levels they',
         'are asked at; within a group, the seat rate ranks them (lowest first: the most people a fix could place).',
         'A topic with 0 Season 2 rows has no history: Stage 0a path row 7 (a census, for a baseline). A rate of 100% can',
         'mean Season 2 wrote a row only when it found a seat (gun-policy\'s Stage 0a, 2026-10-29): it says nothing about coverage.', '',
         '| # | Topic | S2 rows | Seated | Seat rate | Most-used rung (share of seats) | Federal + state in scope | Local + school | Judges |',
         '|---|---|---|---|---|---|---|---|---|']
    L += [f"| {i} | {r['topic']} | {r['rows']} | {r['seated']} | {pct(r['rate'])} | {r['top_rung'] or '—'} ({pct(r['top_share'])}) | {r['fed_state']:,} | {r['local']:,} | {r['judges']:,} |"
          for i, r in enumerate(rows, 1)]
    md = os.path.join(out, f'SCOREBOARD-{day}.md')
    open(md, 'w').write('\n'.join(L) + '\n'); json.dump(rows, open(md[:-3] + '.json', 'w'), indent=1)
    print(f'{len(rows)} topics read; written {md} and .json')


if __name__ == '__main__':
    main()
