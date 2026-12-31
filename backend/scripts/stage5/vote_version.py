#!/usr/bin/env python3
"""Votes cast before the bill's text on file existed.
  python3 -I scripts/stage5/vote_version.py --store <source-store> (--topic <topic_key> | --bills A,B,...)
A bill's store file holds one text, most often the enrolled one. A chamber that voted once, before the other chamber amended the bill,
voted on another text: South Dakota HB 1239 (2025) passed the House as an end to legal defenses, and the Senate then replaced the whole
bill with an appeal process (education-library-books, 2026-12-28: one explanation gave House members the Senate's text).
Lists each such vote. "amended": a vote to amend is on file after it, so read the text that chamber had (exit 1). "possible": the other
chamber voted later and no amendment vote is on file, so compare the two texts before you describe the vote (exit 0).
Where the state prints the version beside the vote (Nevada, "1st Reprint"), an older one than the other chamber's is "amended", also when the
text on file is filed as "other": NV AB 291 of 2019 was missed that way, and 11 people were given a part they never voted on (2026-12-31).
"earlier": the chamber voted again on the final text, but these people voted only the first time, so quote the first text for them. Two
Georgia senators of 2021 had the words of the 2022 law in their explanation (GA SB 226, 2026-12-28)."""
import argparse, glob, json, os, re, sys

LATE = re.compile(r"enrolled|chaptered|\bact\b|ratified|final|passed|engrossed", re.I)
AMEND = re.compile(r'\bamend(ment)?\b(?! *ed)|\bto amend\b', re.I)
PRINTED = re.compile(r'\((?:As Introduced|(\d+)(?:st|nd|rd|th) Reprint)\)', re.I)
AGREE = re.compile(r'\bconcur|as amended by the|\bveto|passed in enrolled', re.I)  # a vote on the text the other chamber passed


def moved(bill):
    """[(body, date of its last vote, date of the later vote elsewhere, 'amended' | 'possible')]"""
    votes = [(v.get('date') or '', v.get('body') or '', v.get('motion') or '') for v in bill.get('votes') or []]
    printed = {}  # Nevada prints the version beside each vote: it settles the question, whatever the text on file is called
    for d, o, m in sorted(votes):
        if (r := PRINTED.search(m)): printed[o] = (int(r[1] or 0), d)
    if len(printed) > 1:
        top, day = max(printed.values())
        return [(o, d, day, 'amended') for o, (n, d) in sorted(printed.items()) if n < top]
    if not LATE.search(bill.get('version') or ''): return []
    last = {}
    for d, b, _ in votes: last[b] = max(d, last.get(b, ''))
    out = []
    for b, d in sorted(last.items()):
        later = [(x, m) for x, o, m in votes if o != b and x > d and not AGREE.search(m)]
        if not later: continue
        am = [x for x, m in later if AMEND.search(m)]
        out.append((b, d, max(am) if am else max(x for x, _ in later), 'amended' if am else 'possible'))
    return out


def earlier_only(bill, cast):
    """cast: {person: set of dates they voted on this bill}. [(body, first date, final date, [people])]: who voted only before the other chamber did"""
    votes = [(v.get('date') or '', v.get('body') or '') for v in bill.get('votes') or []]; out = []
    for b in sorted({o for _, o in votes}):
        days = sorted({d for d, o in votes if o == b}); others = {d for d, o in votes if o != b}
        for d in days[:-1]:
            if any(d < x <= days[-1] for x in others) and d not in others:  # a day both chambers voted does not say whose vote it was
                who = sorted(p for p, ds in cast.items() if d in ds and not any(x > d for x in ds))
                if who: out.append((b, d, days[-1], who))
    return out


def main(argv=None):
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('--store', required=True); g = a.add_mutually_exclusive_group(required=True); g.add_argument('--topic'); g.add_argument('--bills')
    o = a.parse_args(argv); want = set((o.bills or '').split(',')) - {''}
    cast = {}
    for f in glob.glob(os.path.join(o.store, 'findings', '*.json')) if o.topic else []:
        with open(f) as h: person = json.load(h)
        for x in person['findings']:
            if o.topic in x['topic_keys'] and x.get('instrument_id') and x.get('act') in ('yea', 'nay'):
                want.add(x['instrument_id']); cast.setdefault(x['instrument_id'], {}).setdefault(person['politician_id'], set()).add(x['date'])
    seen, bad = set(), 0
    for f in sorted(glob.glob(os.path.join(o.store, 'instruments', '**', '*.json'), recursive=True)):
        i = os.path.basename(f)[:-5]
        if i not in want: continue
        seen.add(i)
        with open(f) as h: b = json.load(h)
        for body, d, x, how in moved(b): bad += how == 'amended'; print(f'{how:8} {i}: {body} voted {d}, before {x}; text on file: {b.get("version")}')
        for body, d, last, who in earlier_only(b, cast.get(i, {})): print(f'earlier  {i}: {body} voted {d} and again {last}; {len(who)} voted only the first time: {" ".join(who)}')
    if want - seen: print('no store file for', ', '.join(sorted(want - seen)))
    print(f'{len(seen)} bills looked at, {bad} with a vote before a later amendment')
    return 2 if not seen else 1 if bad else 0


if __name__ == '__main__': sys.exit(main())
