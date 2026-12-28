"""Reach count for the act-date line (D61, 2026-12-21): how many bills' reader prompts get a dated earliest act, and how
many lack one.

usage: python3 -I scripts/stage5/act_date_reach.py [<bill>... | --bills <file>] [--truth <tsv>] [--store <dir>]
                                                   [--ds <dir>] [--dates <tsv>]

For each bill (default: the gun-policy answer key, --truth's `bill` column) it prints the value bill_readers.act_date
puts in the prompt, then one summary line: bills dated to the day, by what dated them (the prime sponsor's sponsorship
dated by the filing, a vote, a sponsorship dated to the day, a signature or veto), bills with only a sponsorship
dated to a year or month, and bills with no dated act. --ds and --dates default to the ones the W3 replay passed
(`s3-prep-gun-policy/stage5/legiscan/ds`, `cited-law/run-2026-12-15/dates.tsv`). It changes nothing and always
exits 0 (a count, not a gate): a bill with no dated act gets "(no dated act on file)", which is a true line."""
import csv, json, os, re, sys

os.environ['STAGE5_NO_NODE'] = '1'
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from _args import opt
import bill_readers as br, bill_table

GH = os.path.expanduser('~/Documents/GitHub')
TRUTH = os.path.join(GH, '.planning/research/bill-reader-calibration/truth-gun-policy.tsv')
DS = os.path.join(GH, '.planning/research/s3-prep-gun-policy/stage5/legiscan/ds')
DATES = os.path.join(GH, '.planning/research/cited-law/run-2026-12-15/dates.tsv')


def main():
    if '--help' in sys.argv or '-h' in sys.argv: print(__doc__); return
    bills = [a for a in sys.argv[1:] if re.match(r'^[A-Z]{2}-[A-Z]', a)]
    if opt('--bills'): bills += [x for x in open(opt('--bills')).read().split() if x]
    if not bills: bills = [r['bill'] for r in csv.DictReader(open(opt('--truth', TRUTH)), delimiter='\t')]
    store = opt('--store', bill_table.STORE); paths = bill_table.instrument_paths(store)
    ds, dates = opt('--ds', DS), opt('--dates', DATES)
    acts = br.act_index(store, bills)
    n = {}
    for b in bills:
        if b not in paths: print(f'{b} | no instrument'); n['no instrument'] = n.get('no instrument', 0) + 1; continue
        first, line = br.act_date(b, json.load(open(paths[b])), ds, dates, acts.get(b))
        kind = ('no dated act' if line == br.NO_ACT_DATE else 'only a period' if not first
                else 'filing (prime sponsor)' if "dated by the bill's filing" in line.split(';')[0]
                else line.split(';')[0].split('. Votes')[0].split(', ', 1)[1])
        n[kind] = n.get(kind, 0) + 1
        print(f'{b} | {line}')
    dated = sum(v for k, v in n.items() if k not in ('no dated act', 'only a period', 'no instrument'))
    print(f'dated to the day {dated} of {len(bills)}: ' + '; '.join(f'{k} {v}' for k, v in sorted(n.items())))


if __name__ == '__main__': main()
