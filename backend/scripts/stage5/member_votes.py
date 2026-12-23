"""Is each saved vote the vote of the person it is filed under? Every yea and nay finding of one topic and state, by member id.

  python3 -I scripts/stage5/member_votes.py --topic <key> --state XX --roster <roster.tsv> --findings <dir>
      --member-ids <member-ids.tsv> --datasets <legiscan-cache/datasets>

Why (fossil-fuels va-01, 2026-12-23): the Open States file for Virginia's 2020 and 2021 sessions names "Campbell, R.R."
(Ronnie Campbell) as Ellen Campbell, his successor, now Ellen H. McLaughlin, who first sat in 2023. Nine of his votes were
filed under McLaughlin and coded. Step 7's cross-check did not see it: it reads only the votes a seat cites, and McLaughlin
was a blank. A name check cannot see it either, since the name was right for the id.

`--member-ids` is the tab-separated copy of essentials.legislative_politician_id_map that link_check.py reads
(politician_id, id_type, id_value); that file holds the last state it was run for, so export one with every state you check. Only real LegiScan copies (folder number under 900000) are evidence: the 9000xx
folders are converted from the same Open States data under test. Each finding is matched to a roll call by bill, date and
the tally in its note, then to the member by LegiScan id.
Prints counts and every bad row. `not checked` = no real copy holds that roll call, or the person has no LegiScan id; it
is not a pass. Exit 1: a vote is not this member's, or differs. Exit 2: nothing could be checked.
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from _args import opt
import collections, csv, glob, json, re

USAGE = 'member_votes.py --topic <key> --state XX --roster <tsv> --findings <dir> --member-ids <tsv> --datasets <dir>'
TOPIC, ST, ROSTER, FIND, MAP, DS = (opt(f, required=True, usage=USAGE) for f in ('--topic', '--state', '--roster', '--findings', '--member-ids', '--datasets'))
ST = ST.upper()
ids = collections.defaultdict(set)
for r in csv.DictReader(open(MAP), delimiter='\t'):
    if r['id_type'] == 'legiscan' and r['id_value'].isdigit(): ids[r['politician_id']].add(int(r['id_value']))
real = [d for d in glob.glob(os.path.join(DS, f'{ST}-*')) if d.rsplit('-', 1)[1].isdigit() and int(d.rsplit('-', 1)[1]) < 900000]
load = lambda f: json.load(open(f))
bills, calls = {}, {}
files = collections.defaultdict(list)   # Utah writes HB0144 where our id says HB-144: the padding is dropped
for d in real:
    for f in glob.glob(os.path.join(d, '*', '*', 'bill', '*.json')):
        m = re.fullmatch(r'([A-Z]+)0*(\d+)\.json', os.path.basename(f))
        if m: files[m.group(1) + m.group(2)].append(f)


def votes_on(bill, day, tally):
    """{LegiScan people id: vote text} for each roll call on this bill, day and tally, one dict per roll call."""
    if bill not in bills:
        bills[bill] = [(f, v) for f in files.get(bill, []) for v in load(f)['bill'].get('votes') or []]
    out = []
    for f, v in bills[bill]:
        if v['date'] != day or (int(v['yea']), int(v['nay'])) != tally: continue
        g = os.path.join(os.path.dirname(os.path.dirname(f)), 'vote', f"{v['roll_call_id']}.json")
        if not os.path.exists(g): continue
        if g not in calls: calls[g] = {x['people_id']: x['vote_text'].lower() for x in load(g)['roll_call']['votes']}
        out.append(calls[g])
    return out


n = collections.Counter(); bad = []; skipped = collections.Counter()
for r in csv.DictReader(open(ROSTER), delimiter='\t'):
    f = os.path.join(FIND, r['politician_id'] + '.json')
    if r['state'] != ST or r['level'] != 'state' or not os.path.exists(f): continue
    for g in load(f)['findings']:
        m = re.match(rf'{ST}-([A-Z]+)-(\d+)-', g.get('instrument_id') or '')
        if g.get('act') not in ('yea', 'nay') or TOPIC not in (g.get('topic_keys') or []) or not m: continue
        t = re.search(r'\btally (\d+)\D(\d+)', g.get('note') or '')
        rolls = votes_on(m.group(1) + m.group(2), g.get('date'), (int(t.group(1)), int(t.group(2)))) if t else []
        if not ids[r['politician_id']]: n['not checked'] += 1; skipped['no LegiScan id: ' + r['full_name']] += 1; continue
        if not rolls: n['not checked'] += 1; skipped[f"no real copy of the roll call: {g['instrument_id']} {g.get('date')}"] += 1; continue
        got = {x for c in rolls for i, x in c.items() if i in ids[r['politician_id']]}
        if g['act'] in got: n['ok'] += 1
        else: n['bad'] += 1; bad.append((r['full_name'], g['instrument_id'], g['date'], g['act'], ', '.join(sorted(got)) or 'this member is not in the roll call'))
for why in ('no LegiScan id', 'no real copy of the roll call'):
    hit = [(k.split(': ', 1)[1], v) for k, v in sorted(skipped.items()) if k.startswith(why)]
    if hit: print(f"not checked, {why}: {sum(v for _, v in hit)} vote(s), {len(hit)} name(s) or roll call(s): " + '; '.join(k for k, _ in hit[:15]) + (' ...' if len(hit) > 15 else ''))
for b in bad: print('NOT THIS PERSON\'S VOTE:', ' | '.join(b))
print(f"{ST}: ok {n['ok']}, bad {n['bad']}, not checked {n['not checked']} (real LegiScan copies: {len(real)})")
sys.exit(1 if bad else 0 if n['ok'] else 2)
