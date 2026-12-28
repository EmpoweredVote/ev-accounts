#!/usr/bin/env python3
"""Votes that may belong to a namesake: one person recorded in both chambers of one state on one day.
  python3 -I scripts/stage5/two_chambers.py --findings <source-store/findings> [--days N] [--against <findings already on file>]
One file = one person: a file that holds everybody's votes is read as one person.
Exit 1 when a person has a House (or Assembly) and a Senate vote on the same day: nobody sits in both. With --days N it also lists,
without failing, people whose votes in the two chambers lie within N days: a real mid-session move, or a namesake. Reads the chamber
from the front of each vote's note ("KS House, ..."); a vote whose note names no chamber cannot be judged and is counted.
--against: exit 1 too when a new Yea or Nay contradicts the only vote on file for the same person, bill and day. A procedural motion was
probably taken for the final vote (2026-12-23: four explanations gave the wrong side)."""
import argparse, collections, datetime as dt, glob, json, os, re, sys

NOTE = re.compile(r'\s*([A-Z]{2}) (House|Senate|Assembly)\b')


def votes(findings):
    out, skipped = [], 0
    for x in findings:
        if x.get('act') not in ('yea', 'nay'): continue
        m = NOTE.match(x.get('note') or ''); d = (x.get('date') or '')[:10]
        if not m or not re.fullmatch(r'\d{4}-\d\d-\d\d', d): skipped += 1; continue
        out.append((d, m[1], 'Senate' if m[2] == 'Senate' else 'House', x.get('instrument_id'), x['id'][:8]))
    return sorted(out, key=lambda v: v[:3]), skipped


def pairs(vs, days):
    for i, a in enumerate(vs):
        for b in vs[i + 1:]:
            gap = (dt.date.fromisoformat(b[0]) - dt.date.fromisoformat(a[0])).days
            if gap > days: break
            if a[1] == b[1] and a[2] != b[2]: yield gap, a, b


def by_bill(path):
    out = collections.defaultdict(list)
    for x in json.load(open(path))['findings']:
        if x.get('act') in ('yea', 'nay') and x.get('instrument_id') and re.fullmatch(r'\d{4}-\d\d-\d\d', x.get('date') or ''): out[x['instrument_id'], x['date']].append(x)
    return out


def contradictions(files, filed_dir):
    found = compared = 0
    for f in files:
        g = os.path.join(filed_dir, os.path.basename(f))
        if not os.path.exists(g): continue
        filed = by_bill(g)
        for key, new in by_bill(f).items():
            old = {x['act'] for x in filed.get(key, [])}
            if not old: continue
            compared += len(new)
            for x in new:
                if x['act'] in old: continue
                found += 1; o = filed[key][0]
                print(f"OPPOSITE {os.path.basename(f)[:-5]} {key[0]} {key[1]}: new {x['act']} ({(x.get('motion') or '')[:80]}), on file {o['act']} ({(o.get('motion') or '')[:80]})")
    print(f'{compared} votes compared with the votes on file; {found} say the opposite')
    return found


def main():
    p = argparse.ArgumentParser(); p.add_argument('--findings', required=True); p.add_argument('--days', type=int, default=0); p.add_argument('--against'); a = p.parse_args()
    files = sorted(glob.glob(os.path.join(a.findings, '*.json')))
    if not files: sys.exit(f'no findings files in {a.findings}')
    if a.against and not glob.glob(os.path.join(a.against, '*.json')): sys.exit(f'no findings files in {a.against}')
    same = near = read = skipped = 0
    for f in files:
        vs, s = votes(json.load(open(f))['findings']); read += len(vs); skipped += s
        got = list(pairs(vs, a.days)); day = [g for g in got if g[0] == 0]
        if not got: continue
        same += bool(day); near += not day; _, x, y = (day or got)[0]
        n = dict(collections.Counter(f'{v[1]} {v[2]}' for v in vs))
        print(f"{'SAME DAY' if day else 'near   '} {os.path.basename(f)[:-5]} {n} {x[0]} {x[3]} {x[2]} ({x[4]}) / {y[0]} {y[3]} {y[2]} ({y[4]})")
    print(f'{len(files)} files, {read} votes read, {skipped} votes with no chamber or full date not judged; {same} people in both chambers on one day' + (f', {near} within {a.days} days' if a.days else ''))
    opposite = contradictions(files, a.against) if a.against else 0
    sys.exit(1 if same or opposite else 0)


if __name__ == '__main__': main()
