#!/usr/bin/env python3
"""Votes that may belong to a predecessor with the same surname: a person with a vote years before others who entered at the same time.
  python3 -I scripts/stage5/early_votes.py --findings <source-store/findings> --member-ids <member-ids.tsv> [--near 60]
Open States puts a surname-only vote on whoever holds that surname today, so a son can carry the father's votes (2026-12-23: four
people had votes from before they took office). LegiScan numbers people in the order they first appear. Someone whose first vote is
more than a year before that of nearly everyone with a neighbouring number is listed. This is a list to look up, not a verdict: a member
who came back, changed name or has a second LegiScan record is listed too. Check the date the person took office. People with no LegiScan
id cannot be judged and are counted. One file = one person, named <politician id>.json. Exit 1 when anyone is listed, or nobody was judged."""
import argparse, glob, json, os, re, sys

NOTE = re.compile(r'\s*([A-Z]{2}) (House|Senate|Assembly)\b')


def main():
    p = argparse.ArgumentParser(); p.add_argument('--findings', required=True); p.add_argument('--member-ids', required=True); p.add_argument('--near', type=int, default=60); a = p.parse_args()
    ids = {}
    for line in open(a.member_ids):
        c = line.rstrip('\n').split('\t')
        if len(c) > 2 and c[1] == 'legiscan' and c[2].isdigit(): ids[c[0]] = min(int(c[2]), ids.get(c[0], int(c[2])))
    if not ids: sys.exit(f'no legiscan ids in {a.member_ids}')
    files = sorted(glob.glob(os.path.join(a.findings, '*.json')))
    if not files: sys.exit(f'no findings files in {a.findings}')
    people, no_id = [], 0
    for f in files:
        d = sorted((x['date'], x.get('instrument_id') or '') for x in json.load(open(f))['findings']
                   if x.get('act') in ('yea', 'nay') and NOTE.match(x.get('note') or '') and re.fullmatch(r'\d{4}-\d\d-\d\d', x.get('date') or ''))
        if not d: continue
        u = os.path.basename(f)[:-5]
        if u in ids: people.append((ids[u], int(d[0][0][:4]), u, d[0]))
        else: no_id += 1
    people.sort(); listed = 0
    for i, (n, year, u, first) in enumerate(people):
        near = sorted(q[1] for q in people[max(0, i - a.near):i] + people[i + 1:i + 1 + a.near])
        if near and year < near[len(near) // 20] - 1:
            listed += 1; print(f'EARLY {u} LegiScan id {n}: first vote {first[0]} {first[1]}; nearly everyone with a neighbouring id starts in {near[len(near) // 20]} or later')
    if not people: sys.exit(f'nobody could be judged ({no_id} file(s) with no LegiScan id): each file must hold one person and be named <politician id>.json')
    print(f'{len(people)} people judged, {no_id} with no LegiScan id not judged; {listed} listed: look up when each took office')
    sys.exit(1 if listed else 0)


if __name__ == '__main__': main()
