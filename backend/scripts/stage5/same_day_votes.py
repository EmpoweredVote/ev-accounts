"""Which votes in the source store may be the wrong roll call of the day?

A state often votes several times on one bill in one day (previous question, amendment, passage), and a dataset can give
all of them the same label. MO HB 194 (2017) was stored with the previous-question vote (110-45) under the passage
label; passage was 117-40, and one member's side was wrong (abortion step 16, 2026-12-24).

usage: python3 -I same_day_votes.py --store <source-store dir> --datasets <dir with LegiScan datasets> [--all]
Lists each stored vote whose dataset holds another roll call of the same bill, chamber and day with the same label
(numbers ignored) and another tally. Open the official page or journal for each and store the passage vote.
--all also lists the days where the labels differ. Exit 1 when a vote is listed, 3 when nothing could be compared.
"""
import collections
import glob
import json
import os
import re
import sys

ROLL = re.compile(r'LegiScan roll call (\d+)')


def label(desc):
    return re.sub(r'\s+', ' ', re.sub(r'\d+', '#', desc or '')).strip().lower()


def doubtful(stored, votes, every=False):
    """stored: {roll_call_id: instrument id}; votes: one bill's roll calls. Returns [(ours, others)]."""
    days = collections.defaultdict(dict)
    for v in votes:
        days[(v['date'], v['chamber'])][v['roll_call_id']] = v
    out = []
    for day in days.values():
        for i, v in day.items():
            if i not in stored:
                continue
            others = [o for k, o in day.items() if k not in stored and (o['yea'], o['nay']) != (v['yea'], v['nay'])
                      and (every or label(o['desc']) == label(v['desc']))]
            if others:
                out.append((v, others))
    return out


def main(argv):
    arg = lambda n: argv[argv.index(n) + 1]
    store, data = arg('--store'), arg('--datasets')
    stored, unread = {}, 0
    for f in glob.glob(store + '/instruments/**/*.json', recursive=True):
        d = json.load(open(f))
        for v in d.get('votes') or []:
            m = ROLL.search(v.get('note') or '')
            if m:
                stored[int(m[1])] = d['id']
            else:
                unread += 1
    where = collections.defaultdict(set)
    for root, _, files in os.walk(data):
        if os.path.basename(root) != 'vote':
            continue
        for f in files:
            i = f[:-5]
            if i.isdigit() and int(i) in stored:
                where[os.path.dirname(root)].add(int(i))
    found = set().union(*where.values()) if where else set()
    n = 0
    for session, ids in sorted(where.items()):
        bills = {json.load(open(f'{session}/vote/{i}.json'))['roll_call']['bill_id'] for i in ids}
        for f in glob.glob(session + '/bill/*.json'):
            t = open(f).read()
            m = re.search(r'"bill_id":\s*(\d+)', t)
            if not m or int(m[1]) not in bills:
                continue
            for v, others in doubtful(stored, json.loads(t)['bill'].get('votes', []), '--all' in argv):
                n += 1
                print(f"{stored[v['roll_call_id']]} {v['date']} {v['chamber']}: stored {v['roll_call_id']} {v['yea']}-{v['nay']} \"{v['desc']}\"")
                for o in others:
                    print(f"    also {o['roll_call_id']} {o['yea']}-{o['nay']} \"{o['desc']}\"")
    print(f'{len(stored)} stored dataset votes, {len(found)} found in the datasets, {n} to look at')
    print(f'NOT COMPARED: {len(stored) - len(found)} not in these datasets, {unread} whose note names no "LegiScan roll call". This run says nothing about them.')
    return 3 if not found else 1 if n else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
