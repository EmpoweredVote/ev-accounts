"""Append one scorecard row for one run (spec 2026-12-11 section 6.7). Stage 5 calls this from close_state.py (leg B);
every other stage calls it by hand at its lessons step.

usage: python3 -I scripts/stage5/scorecard.py add --topic k --stage s [--unit xx] --session <jsonl>...
           [--in-scope N --placed N --blank N] [--proposals id,id] [--one-person N] [--lessons N] [--question-files N]
           [--auto-writes N --checks-held N --checks-failed N --list-items N --blocking-items N --reader-settled N --bill-splits N]
           [--out <tsv>]
       python3 -I scripts/stage5/scorecard.py migrate --out <tsv>

--session   each main transcript of the run. Weighted units add up the sessions and their subagents; hours = the
            last turn minus the first turn across the sessions; waits of 5 minutes or more are what
            close_state.read_session counts.
questions   AskUserQuestion calls in the --session transcripts (close_state.read_session), plus --question-files N
            (the STOP question files the run wrote; close_state.py counts <xx>/desk/QUESTION-*.md written in the
            sessions' window). A question asked in plain chat text is not counted.
--out       default ~/Documents/GitHub/.planning/research/scorecard.tsv. Refused (exit 2) when STAGE5_TEST=1, which
            check_tools.py sets for its whole run, so a check never writes the real scorecard.
The last seven columns (stance-skills project 2, spec 2026-12-12 section 10) are what Chris's stops per season are
measured against: auto_writes (automatic writes), checks_held / checks_failed (auto_yes.py check logs), list_items /
blocking_items / bill_splits (waiting.jsonl items raised in the run) and reader_settled (bills the readers settled).
close_state.py measures them for Stage 5; see its docstring for the exact rules.
migrate    rewrites a file that has the OLD header (the columns up to `lessons`) with the new header and pads every old
           row with empty cells. A file already on the new header is left as it is. Any other header, or no file, is
           refused (exit 2) and nothing is written. It is never run by `add`: an old file is refused there until migrated.
A count nobody gave is an empty cell, never 0. The header is written only when the file is new or empty; a file whose
header differs is refused (exit 2) so rows never land misaligned.
"""
import datetime, glob, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from _args import opt, opts
import stage5_usage as U
import close_state as CS

USAGE = 'scorecard.py add --topic k --stage s [--unit xx] --session <jsonl>... [--in-scope N --placed N --blank N] [--proposals id,id] [--one-person N] [--lessons N] [--question-files N] [--auto-writes N --checks-held N --checks-failed N --list-items N --blocking-items N --reader-settled N --bill-splits N] [--out <tsv>] | scorecard.py migrate --out <tsv>'
COLS = 'date topic stage unit sessions weighted_units hours questions proposal_ids waits_5min in_scope placed blank one_person lessons'.split()
NEW = 'auto_writes checks_held checks_failed list_items blocking_items reader_settled bill_splits'.split()
COLS = COLS + NEW
OLD_COLS = COLS[:-len(NEW)]
DEFAULT_OUT = '~/Documents/GitHub/.planning/research/scorecard.tsv'


def count(name):
    v = opt(name)
    if v is None: return ''
    if not v.isdigit(): raise SystemExit(f'{name} {v!r}: not a whole number. usage: {USAGE}')
    return str(int(v))


def cell(v): return str(v).replace('\t', ' ').replace('\n', ' ')


def migrate():
    out = os.path.expanduser(opt('--out', required=True, usage=USAGE))
    if not os.path.exists(out) or not os.path.getsize(out):
        print(f'{out}: no scorecard file to migrate; nothing written.', file=sys.stderr); return 2
    lines = open(out, encoding='utf-8').read().split('\n')
    have = lines[0]
    if have == '\t'.join(COLS):
        print(f'{out}: already has the new header; nothing to do.'); return 0
    if have != '\t'.join(OLD_COLS):
        print(f'{out}: the header is neither the old scorecard header nor the new one; nothing was written.\n  has:  {have}\n  old:  {chr(9).join(OLD_COLS)}', file=sys.stderr)
        return 2
    rows = [l for l in lines[1:] if l != '']
    for i, l in enumerate(rows, start=2):
        if len(l.split('\t')) != len(OLD_COLS):
            print(f'{out} line {i}: {len(l.split(chr(9)))} cells, not {len(OLD_COLS)}; nothing was written.', file=sys.stderr); return 2
    body = [l + '\t' * len(NEW) for l in rows]
    tmp = out + '.migrating'
    with open(tmp, 'w', encoding='utf-8') as fh: fh.write('\n'.join(['\t'.join(COLS)] + body) + '\n')
    os.replace(tmp, out)
    print(f'{out}: header migrated, {len(rows)} old row(s) padded with {len(NEW)} empty cells.')
    return 0


def main():
    if len(sys.argv) >= 2 and sys.argv[1] == 'migrate': return migrate()
    if len(sys.argv) < 2 or sys.argv[1] != 'add': raise SystemExit(USAGE)
    topic, stage = opt('--topic', required=True, usage=USAGE), opt('--stage', required=True, usage=USAGE)
    sessions = [os.path.abspath(os.path.expanduser(s)) for s in opts('--session')]
    if not sessions: raise SystemExit(f'--session is required. usage: {USAGE}')
    for s in sessions:
        if not os.path.exists(s): raise SystemExit(f'--session {s}: no such file')
    if not opt('--out') and os.environ.get('STAGE5_TEST') == '1':
        print(f'STAGE5_TEST=1 (a check run): refusing the default scorecard {DEFAULT_OUT}; pass --out <tsv>. Nothing written.', file=sys.stderr)
        return 2
    out = os.path.expanduser(opt('--out') or DEFAULT_OUT)
    header = '\t'.join(COLS)
    if os.path.exists(out) and os.path.getsize(out):
        have = open(out).readline().rstrip('\n')
        if have != header:
            if have == '\t'.join(OLD_COLS): print(f'{out} has the old scorecard header: run `scorecard.py migrate --out {out}` once, then add again.', file=sys.stderr)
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
           'sessions': len(sessions), 'weighted_units': round(total), 'hours': hours, 'questions': asked + int(count('--question-files') or 0),
           'proposal_ids': opt('--proposals') or '', 'waits_5min': waits, 'in_scope': count('--in-scope'),
           'placed': count('--placed'), 'blank': count('--blank'), 'one_person': count('--one-person'), 'lessons': count('--lessons'),
           'auto_writes': count('--auto-writes'), 'checks_held': count('--checks-held'), 'checks_failed': count('--checks-failed'),
           'list_items': count('--list-items'), 'blocking_items': count('--blocking-items'), 'reader_settled': count('--reader-settled'),
           'bill_splits': count('--bill-splits')}
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    new = not (os.path.exists(out) and os.path.getsize(out))
    with open(out, 'a') as fh:
        if new: fh.write(header + '\n')
        fh.write('\t'.join(cell(row[c]) for c in COLS) + '\n')
    print(f'scorecard row added to {out}: {topic} stage {stage}' + (f' {row["unit"]}' if row['unit'] else ''))
    return 0


if __name__ == '__main__':
    sys.exit(main())
