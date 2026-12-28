#!/usr/bin/env python3
"""Votes cast before the bill's text on file existed.
  python3 -I scripts/stage5/vote_version.py --store <source-store> (--topic <topic_key> | --bills A,B,...)
A bill's store file holds one text, most often the enrolled one. A chamber that voted once, before the other chamber amended the bill,
voted on another text: South Dakota HB 1239 (2025) passed the House as an end to legal defenses, and the Senate then replaced the whole
bill with an appeal process (education-library-books, 2026-12-28: one explanation gave House members the Senate's text).
Lists each such vote. "amended": a vote to amend is on file after it, so read the text that chamber had (exit 1). "possible": the other
chamber voted later and no amendment vote is on file, so compare the two texts before you describe the vote (exit 0)."""
import argparse, glob, json, os, re, sys

LATE = re.compile(r"enrolled|chaptered|\bact\b|ratified|final|passed|engrossed", re.I)
AMEND = re.compile(r'\bamend(ment)?\b(?! *ed)|\bto amend\b', re.I)
AGREE = re.compile(r'\bconcur|as amended by the|\bveto|passed in enrolled', re.I)  # a vote on the text the other chamber passed


def moved(bill):
    """[(body, date of its last vote, date of the later vote elsewhere, 'amended' | 'possible')]"""
    if not LATE.search(bill.get('version') or ''): return []
    votes = [(v.get('date') or '', v.get('body') or '', v.get('motion') or '') for v in bill.get('votes') or []]
    last = {}
    for d, b, _ in votes: last[b] = max(d, last.get(b, ''))
    out = []
    for b, d in sorted(last.items()):
        later = [(x, m) for x, o, m in votes if o != b and x > d and not AGREE.search(m)]
        if not later: continue
        am = [x for x, m in later if AMEND.search(m)]
        out.append((b, d, max(am) if am else max(x for x, _ in later), 'amended' if am else 'possible'))
    return out


def main(argv=None):
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('--store', required=True); g = a.add_mutually_exclusive_group(required=True); g.add_argument('--topic'); g.add_argument('--bills')
    o = a.parse_args(argv); want = set((o.bills or '').split(',')) - {''}
    if o.topic:
        for f in glob.glob(os.path.join(o.store, 'findings', '*.json')):
            with open(f) as h: want |= {x['instrument_id'] for x in json.load(h)['findings'] if o.topic in x['topic_keys'] and x.get('instrument_id') and x.get('act') in ('yea', 'nay')}
    seen, bad = set(), 0
    for f in sorted(glob.glob(os.path.join(o.store, 'instruments', '**', '*.json'), recursive=True)):
        i = os.path.basename(f)[:-5]
        if i not in want: continue
        seen.add(i)
        with open(f) as h: b = json.load(h)
        for body, d, x, how in moved(b): bad += how == 'amended'; print(f'{how:8} {i}: {body} voted {d}, before {x}; text on file: {b.get("version")}')
    if want - seen: print('no store file for', ', '.join(sorted(want - seen)))
    print(f'{len(seen)} bills looked at, {bad} with a vote before a later amendment')
    return 2 if not seen else 1 if bad else 0


if __name__ == '__main__': sys.exit(main())
