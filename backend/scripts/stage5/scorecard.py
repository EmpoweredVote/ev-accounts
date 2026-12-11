"""Append one scorecard row for one run (spec 2026-12-11 section 6.7). Stage 5 calls this from close_state.py (leg B);
every other stage calls it by hand at its lessons step.

usage: python3 -I scripts/stage5/scorecard.py add --topic k --stage s [--unit xx] --session <jsonl>...
           [--in-scope N --placed N --blank N] [--proposals id,id] [--one-person N] [--lessons N] [--out <tsv>]

--session   each main transcript of the run. Weighted units add up the sessions and their subagents; hours = the
            last turn minus the first turn across the sessions; questions and waits of 5 minutes or more are what
            close_state.read_session counts.
--out       default ~/Documents/GitHub/.planning/research/scorecard.tsv
A count nobody gave is an empty cell, never 0. The header is written only when the file is new or empty; a file whose
header differs is refused (exit 2) so rows never land misaligned.
"""
import datetime, glob, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from _args import opt, opts
import stage5_usage as U
import close_state as CS

USAGE = 'scorecard.py add --topic k --stage s [--unit xx] --session <jsonl>... [--in-scope N --placed N --blank N] [--proposals id,id] [--one-person N] [--lessons N] [--out <tsv>]'
COLS = 'date topic stage unit sessions weighted_units hours questions proposal_ids waits_5min in_scope placed blank one_person lessons'.split()
DEFAULT_OUT = '~/Documents/GitHub/.planning/research/scorecard.tsv'


def count(name):
    v = opt(name)
    if v is None: return ''
    if not v.isdigit(): raise SystemExit(f'{name} {v!r}: not a whole number. usage: {USAGE}')
    return str(int(v))


def cell(v): return str(v).replace('\t', ' ').replace('\n', ' ')


def main():
    if len(sys.argv) < 2 or sys.argv[1] != 'add': raise SystemExit(USAGE)
    topic, stage = opt('--topic', required=True, usage=USAGE), opt('--stage', required=True, usage=USAGE)
    sessions = [os.path.abspath(os.path.expanduser(s)) for s in opts('--session')]
    if not sessions: raise SystemExit(f'--session is required. usage: {USAGE}')
    for s in sessions:
        if not os.path.exists(s): raise SystemExit(f'--session {s}: no such file')
    out = os.path.expanduser(opt('--out') or DEFAULT_OUT)
    header = '\t'.join(COLS)
    if os.path.exists(out) and os.path.getsize(out):
        have = open(out).readline().rstrip('\n')
        if have != header:
            print(f'{out}: the header differs from the scorecard header; nothing was written.\n  has:  {have}\n  want: {header}', file=sys.stderr)
            return 2
    total, firsts, lasts, asked, waits = 0.0, [], [], 0, 0
    for s in sessions:
        t, _, _, _ = U.read(s); total += U.units(t)
        for p in glob.glob(os.path.join(s[:-6], 'subagents', '*.jsonl')):
            t, _, _, _ = U.read(p); total += U.units(t)
        f, l, a, w = CS.read_session(s)
        if f: firsts.append(f)
        if l: lasts.append(l)
        asked += len(a); waits += len(w)
    hours = round((CS.ts(max(lasts)) - CS.ts(min(firsts))).total_seconds() / 3600, 2) if firsts and lasts else ''
    row = {'date': datetime.date.today().isoformat(), 'topic': topic, 'stage': stage, 'unit': opt('--unit') or '',
           'sessions': len(sessions), 'weighted_units': round(total), 'hours': hours, 'questions': asked,
           'proposal_ids': opt('--proposals') or '', 'waits_5min': waits, 'in_scope': count('--in-scope'),
           'placed': count('--placed'), 'blank': count('--blank'), 'one_person': count('--one-person'), 'lessons': count('--lessons')}
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    new = not (os.path.exists(out) and os.path.getsize(out))
    with open(out, 'a') as fh:
        if new: fh.write(header + '\n')
        fh.write('\t'.join(cell(row[c]) for c in COLS) + '\n')
    print(f'scorecard row added to {out}: {topic} stage {stage}' + (f' {row["unit"]}' if row['unit'] else ''))
    return 0


if __name__ == '__main__':
    sys.exit(main())
