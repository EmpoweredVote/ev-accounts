"""Official sponsors and cosponsors of federal bills, compared with a topic's own act list.

Why: essentials.legislative_bill_cosponsors holds only part of the cosponsors of many House bills (data errors DE-75
and DE-373). On same-sex-marriage that hid 1,865 cosponsorships, 16 of them on a constitutional amendment, and people
with a clear record were filed under "no record".

usage (from backend/):
  python3 scripts/stage5/federal_cosponsors.py --bills <ids.txt> --acts <acts.tsv> --people <bio.json> --cache <dir> --out <missing.tsv>
--bills   one store id a line, with the SESSION's or filing year: US-HR-5-2019, US-HJRES-32-2015
--acts    tab-separated, with politician_id, bill, act; a row with act "sponsor" is a sponsorship we already hold
--people  [{"p": politician_id, "b": bioguide id}, ...]
Reads api.congress.gov with CONGRESS_GOV_API_KEY from .env; the key is never printed. Exit 1 when a bill could not be read."""
import argparse, collections, csv, json, os, re, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor

ID = re.compile(r'^US-(HR|S|HJRES|SJRES|HCONRES|SCONRES|HRES|SRES)-(\d+)-(\d{4})$')


def api_path(bill):
    """US-HR-5-2019 -> 116/hr/5. A Congress starts in January of an odd year."""
    m = ID.match(bill)
    if not m: raise ValueError(f'not a federal store id: {bill}')
    return f'{(int(m[3]) - 1787) // 2}/{m[1].lower()}/{m[2]}'


def missing(bill, record, by_bioguide, held):
    """People of ours who sponsored the bill and have no sponsorship in `held`. A withdrawn name is never one."""
    out = []
    for c in record['sponsors'] + record['cosponsors']:
        if c.get('sponsorshipWithdrawnDate'): continue
        for p in by_bioguide.get(c['bioguideId'], []):
            if (p, bill) not in held: out.append((p, bill, c.get('sponsorshipDate') or record['introduced']))
    return out


def fetch(path, key):
    def get(p):
        r = urllib.request.Request('https://api.congress.gov/v3/' + p, headers={'X-Api-Key': key, 'Accept': 'application/json', 'User-Agent': 'research-client'})
        return json.load(urllib.request.urlopen(r, timeout=30))
    b = get(f'bill/{path}?format=json')['bill']; n = b.get('cosponsors', {}).get('count', 0); cos = []
    while len(cos) < n:
        page = get(f'bill/{path}/cosponsors?format=json&limit=250&offset={len(cos)}')['cosponsors']
        if not page: raise RuntimeError(f'{len(cos)} of {n} cosponsors')
        cos += page
    return dict(title=b['title'], introduced=b.get('introducedDate', ''), sponsors=b.get('sponsors', []), cosponsors=cos)


def main():
    a = argparse.ArgumentParser()
    for f in ('bills', 'acts', 'people', 'cache', 'out'): a.add_argument('--' + f, required=True)
    a = a.parse_args(); os.makedirs(a.cache, exist_ok=True)
    key = os.environ.get('CONGRESS_GOV_API_KEY') or next((l.split('=', 1)[1].strip().strip('"\'') for l in open('.env') if l.startswith('CONGRESS_GOV_API_KEY=')), '')
    if not key: sys.exit('CONGRESS_GOV_API_KEY is not set')
    by = collections.defaultdict(list)
    for x in json.load(open(a.people)):
        if x.get('b'): by[x['b']].append(x['p'])
    held = {(r['politician_id'], r['bill']) for r in csv.DictReader(open(a.acts), delimiter='\t', quoting=csv.QUOTE_NONE) if r['act'] == 'sponsor'}

    def one(bill):
        f = os.path.join(a.cache, bill + '.json')
        if os.path.exists(f): return bill, json.load(open(f))
        for _ in range(3):
            try: d = fetch(api_path(bill), key)
            except Exception as e: err = f'{type(e).__name__}: {str(e)[:80]}'; continue
            json.dump(d, open(f, 'w')); return bill, d
        return bill, err

    bills = sorted({l.strip() for l in open(a.bills) if l.strip()}); rows = []; bad = []; listed = 0
    with ThreadPoolExecutor(12) as ex:
        for bill, d in ex.map(one, bills):
            if isinstance(d, str): bad.append((bill, d)); continue
            listed += sum(len(by.get(c['bioguideId'], [])) for c in d['sponsors'] + d['cosponsors']); rows += missing(bill, d, by, held)
    with open(a.out, 'w') as f: f.write('politician_id\tbill\tdate\n' + ''.join('\t'.join(r) + '\n' for r in rows))
    print(f'{len(bills)} bills, {listed} official sponsorships by our people, {len(rows)} not in the act list -> {a.out}')
    for b in bad: print('NOT READ', *b)
    sys.exit(1 if bad else 0)


if __name__ == '__main__': main()
