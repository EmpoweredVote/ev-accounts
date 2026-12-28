#!/usr/bin/env python3
"""List the bills that saved pages name beside the topic's words and that no bill table of the topic holds. No model, no request.

  cited_bills.py --windows '<search folder>/u*/windows.json' --tables '<stage5 folder>/bill-table-*.json' --near '<regex>' --out <tsv>

A bill list made from titles misses a law that sits inside a bill on something else. School library books (2026-12-28): Missouri's
rule on explicit pictures in schools is a part of SB 775 (2022), "judicial proceedings", and nobody had read it.
--windows  passages cut from the pages of the person searches: a list of {pid, state, url, win: [text]}
--near     words of the topic; a bill counts only within 160 characters of one
Out: state, bill, people, sites, the words around it; most sites first. A lead list, never a result: the state is the person's, so a page
about another state gives a false lead, and the year is not known. Look each up before the topic's record work is called complete.
Exit 0 = list written; 2 = no passages or no bill table read, so no verdict."""
import argparse, collections, glob, json, re, sys
from urllib.parse import urlparse

BILL = re.compile(r'\b(Senate Bill|House Bill|Assembly Bill|SB|HB|AB|HF|SF|LD|S\.B\.|H\.B\.|A\.B\.|H|S)\.? ?(?:No\. ?)?(?:\d\d-)?(\d{1,5})\b')
BARE = {'SC', 'ID', 'MA', 'NC', 'VT'}   # states whose bills are printed H 710 or S 2696
NAME = {'Senate Bill': 'SB', 'House Bill': 'HB', 'Assembly Bill': 'AB', 'S.B.': 'SB', 'H.B.': 'HB', 'A.B.': 'AB'}


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    for x in ('windows', 'tables', 'near', 'out'): a.add_argument('--' + x, required=True)
    a = a.parse_args(); near = re.compile(a.near, re.I)
    held = collections.defaultdict(set); tables = glob.glob(a.tables)
    for f in tables:
        for k in json.load(open(f, encoding='utf-8'))['bills']:
            st, kind, num = k.split('-')[:3]; held[st].add((kind[0], num))
    found = {}; passages = 0
    for f in glob.glob(a.windows):
        for w in json.load(open(f, encoding='utf-8')):
            for t in w['win']:
                passages += 1
                for m in BILL.finditer(t):
                    if m[1] in ('H', 'S') and w['state'] not in BARE: continue
                    around = t[max(0, m.start() - 160):m.end() + 160]
                    if not near.search(around): continue
                    kind, num = NAME.get(m[1], m[1]), str(int(m[2]))
                    if (kind[0], num) in held[w['state']]: continue
                    x = found.setdefault((w['state'], kind, num), (set(), set(), around)); x[0].add(w['pid']); x[1].add(urlparse(w['url']).netloc)
    if not passages or not tables:
        print(f'no passages or no bill table read ({passages} passages, {len(tables)} tables): no verdict', file=sys.stderr); sys.exit(2)
    rows = sorted(found.items(), key=lambda z: (-len(z[1][1]), -len(z[1][0]), z[0]))
    with open(a.out, 'w', encoding='utf-8') as f:
        f.write('state\tbill\tpeople\tsites\twords\n')
        f.writelines(f"{s}\t{k} {n}\t{len(p)}\t{len(u)}\t{' '.join(c.split())}\n" for (s, k, n), (p, u, c) in rows)
    print(f'{passages} passages, {len(tables)} tables; {len(rows)} bills no table holds, {sum(len(v[1]) > 1 for _, v in rows)} of them on two or more sites -> {a.out}')


if __name__ == '__main__': main()
