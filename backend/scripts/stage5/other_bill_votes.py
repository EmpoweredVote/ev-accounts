#!/usr/bin/env python3
"""Votes filed under a bill whose motion names another bill.
  python3 -I scripts/stage5/other_bill_votes.py --store <source-store> (--topic <topic_key> | --bills A,B,...)
LegiScan filed three House votes on Missouri's budget bill HB 10 (2023) under HB 464, a health plan bill that never reached the
floor. 68 people would have had a position from it (healthcare, 2026-12-29). Lists each such vote (exit 1): look the bill up in the
state's own history, and count the vote for nobody until it shows there. A companion bill named because this one replaced it is fine
(Tennessee: "Senate bill substituted for HB6001"). A motion that names no bill says nothing either way."""
import argparse, glob, json, os, re, sys

NAMED = re.compile(r'\b(?:[HSA]\.? ?(?:[BFR]|[JC]\.? ?[RM])|SJM|HJM|LD|LB)\.? ?(?:No\. ?)?0*(\d{1,5})\b')
ID = re.compile(r'^[A-Z]{2}-[A-Z]+-(\d+)-')


def names_other(bill_id, motion):
    """The bill numbers the motion names, when this bill's own number is not one of them; else []."""
    own = ID.match(bill_id); named = sorted(set(NAMED.findall(motion or '')))
    return named if own and named and str(int(own[1])) not in named else []


def main(argv=None):
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('--store', required=True); g = a.add_mutually_exclusive_group(required=True); g.add_argument('--topic'); g.add_argument('--bills')
    o = a.parse_args(argv); want = set((o.bills or '').split(',')) - {''}
    for f in glob.glob(os.path.join(o.store, 'findings', '*.json')) if o.topic else []:
        with open(f) as h: person = json.load(h)
        want |= {x['instrument_id'] for x in person['findings'] if o.topic in x['topic_keys'] and x.get('instrument_id') and x.get('act') in ('yea', 'nay')}
    bills = votes = bad = 0
    for f in sorted(glob.glob(os.path.join(o.store, 'instruments', '**', '*.json'), recursive=True)):
        i = os.path.basename(f)[:-5]
        if i not in want: continue
        bills += 1
        with open(f) as h: b = json.load(h)
        for v in b.get('votes') or []:
            votes += 1; n = names_other(i, v.get('motion'))
            if n: bad += 1; print(f"{i}  {v.get('date')} {v.get('body')}: the motion names {', '.join(n)}: {v.get('motion')}")
    print(f'{votes} vote(s) on {bills} bill(s) read; {bad} name another bill')
    return 2 if not bills else 1 if bad else 0


if __name__ == '__main__': sys.exit(main())
