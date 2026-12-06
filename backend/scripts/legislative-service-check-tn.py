"""Check a TN legislative_service proposal against the legislature's own member pages.

Each page says e.g. 'House member of the 103rd through 106th General Assemblies, 109th through 115th General
Assemblies'. GA n opens in January of 2023 + 2*(n-113); a TN legislator takes office on general-election day, the
November before. Verdicts, per proposal span:
  OK            its known start falls inside a page range of the same chamber: [Nov before GA a, Dec 31 after GA b]
  UNKNOWN       its start is unknown (nothing to check)
  OUTSIDE       its known start falls inside no page range of that chamber  -> the date is wrong
  WRONG-CHAMBER the page lists no service at all in that chamber            -> the span is wrong
and per person: OFF-ROSTER (the page for our seat names someone else: they have left), and INCOMPLETE (the page's
earliest service in a chamber starts before anything we hold for it; informational — we understate, never overstate).
The pages are fetched (once, 1.5 s apart, browser headers) into <pages dir> for every seat the proposal's open spans
name. Bill-history task 2.1 (2026-12-03); the TN template for the other states' checks.

usage: python3 scripts/legislative-service-check-tn.py <proposal.json> <pages dir> <out check.json>"""
import json, re, html, sys, glob, os, subprocess, time
proposal, pagedir, outp = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(pagedir, exist_ok=True)
UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
for p in json.load(open(proposal))['proposals']:
    for s in p['spans']:
        if s['service_end']: continue
        code = ('S' if s['chamber'] == 'upper' else 'H') + s['district']
        f = f'{pagedir}/{code}.html'
        if os.path.exists(f) and os.path.getsize(f) > 50000: continue
        subprocess.run(['curl', '-sL', '-A', UA, '-H', 'Accept: text/html', '-o', f, f'https://wapp.capitol.tn.gov/apps/legislatorinfo/member.aspx?district={code}'], check=True)
        if os.path.getsize(f) < 50000: sys.exit(f'{code}: page too small ({os.path.getsize(f)} bytes) - blocked or moved; refusing to judge')
        time.sleep(1.5)
def text(f):
    t = re.sub(r'<(script|style).*?</\1>', ' ', open(f, errors='ignore').read(), flags=re.S)
    return html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', t)))
ga_year = lambda n: 2023 + 2 * (n - 113)
lo = lambda a: f'{ga_year(a) - 1}-11-01'
hi = lambda b: f'{ga_year(b) + 1}-12-31'
ORD = r'\d+(?:st|nd|rd|th)'
LIST = rf'(?:the )?{ORD}(?:(?:,? and |, | through | to | - )(?:the )?{ORD})*'
GA = r' (?:Tennessee )?General Assembl(?:y|ies)'
PAT = rf'(House|Senate) member of ({LIST}){GA}((?:,? (?:and )?{LIST}{GA})*)'
pages = {}
for f in sorted(glob.glob(f'{pagedir}/*.html')):
    code = os.path.basename(f)[:-5]; t = text(f)
    m = re.search(r'My Bills (?:Senator|Representative) (.+?) (?:\S+@capitol\.tn\.gov|Email Legislator)', t)
    ranges = {}
    for cm in re.finditer(PAT, t, re.I):
        ch = 'lower' if cm.group(1).lower() == 'house' else 'upper'
        seg = cm.group(2) + ' ' + (cm.group(3) or '')
        for r in re.finditer(r'(\d+)(?:st|nd|rd|th)(?: (?:through|-|to) (?:the )?(\d+)(?:st|nd|rd|th))?', seg):
            ranges.setdefault(ch, []).append((int(r.group(1)), int(r.group(2) or r.group(1))))
    pages[('upper' if code[0] == 'S' else 'lower') + '-' + code[1:]] = {'name': m.group(1) if m else None, 'ranges': ranges, 'code': code}
fold = lambda s: re.sub(r'[^a-z ]', '', (s or '').lower())
d = json.load(open(proposal))
out, tally = {}, {}
def put(v): tally[v] = tally.get(v, 0) + 1
for p in d['proposals']:
    cur = [s for s in p['spans'] if not s['service_end']]
    seat = f"{cur[0]['chamber']}-{cur[0]['district']}" if cur else None
    pg = pages.get(seat)
    sur = [w for w in fold(p['full_name']).split() if w not in ('jr', 'sr', 'ii', 'iii')][-1]
    rec = {'full_name': p['full_name'], 'seat': seat, 'page': pg and f"https://wapp.capitol.tn.gov/apps/legislatorinfo/member.aspx?district={pg['code']}",
           'page_name': pg and pg['name'], 'page_ranges': pg and pg['ranges'], 'person': None, 'spans': [], 'incomplete': []}
    if not pg or not pg['name'] or sur not in fold(pg['name']).split():
        rec['person'] = 'OFF-ROSTER'; put('person OFF-ROSTER')
    else:
        rec['person'] = 'ON-ROSTER'; put('person ON-ROSTER')
        if not pg['ranges']: put('person page-without-ranges')
        for s in p['spans']:
            rng = pg['ranges'].get(s['chamber'], [])
            if not rng: v = 'WRONG-CHAMBER' if pg['ranges'] else 'UNCHECKED'
            elif not s['service_start']: v = 'UNKNOWN'
            else: v = 'OK' if any(lo(a) <= s['service_start'] <= hi(b) for a, b in rng) else 'OUTSIDE'
            rec['spans'].append({**s, 'verdict': v}); put('span ' + v)
        for ch, rng in pg['ranges'].items():
            first = min(a for a, _ in rng)
            ours = [s['service_start'] for s in p['spans'] if s['chamber'] == ch and s['service_start']]
            if not ours or min(ours) > hi(first):
                if not any(s['chamber'] == ch and not s['service_start'] for s in p['spans']):
                    rec['incomplete'].append(f'{ch} from GA {first} ({ga_year(first)})'); put('person INCOMPLETE')
    out[p['politician_id']] = rec
    flagged = [s for s in rec['spans'] if s['verdict'] not in ('OK', 'UNKNOWN')]
    print(f"{rec['person']:10} {p['full_name']:24} {seat or '-':9} page={pg and pg['name']!s:24} ranges={pg and pg['ranges']}"
          f" spans={[(s['chamber'], s['service_start'], s['service_end'], s['verdict']) for s in rec['spans']]} incomplete={rec['incomplete']}")
json.dump({'proposal': proposal, 'checked': len(out), 'tally': tally, 'people': out}, open(outp, 'w'), indent=1)
print('pages', len(pages), '| with ranges', sum(1 for x in pages.values() if x['ranges']), '| people checked', len(out))
print(json.dumps(tally, indent=0))
