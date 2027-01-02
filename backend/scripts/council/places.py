"""Which government is meant. backend/data/council-places.json has one line per government: official place number, name, state,
website, and the record systems it uses, each with how we know that it is this government's. Edit that file by hand.

A name alone is never enough: on 2027-01-01 an older list had 12 governments paired with a namesake's record system (Columbus OH for
Columbus GA, the city of Fresno for the county). So a county is matched only when the word "County" is asked for, and two matches stop the search."""
import json, os, re

FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'data', 'council-places.json')
STATES = dict(x.split(':') for x in ('alabama:AL alaska:AK arizona:AZ arkansas:AR california:CA colorado:CO connecticut:CT delaware:DE district-of-columbia:DC florida:FL georgia:GA '
    'hawaii:HI idaho:ID illinois:IL indiana:IN iowa:IA kansas:KS kentucky:KY louisiana:LA maine:ME maryland:MD massachusetts:MA michigan:MI minnesota:MN mississippi:MS missouri:MO '
    'montana:MT nebraska:NE nevada:NV new-hampshire:NH new-jersey:NJ new-mexico:NM new-york:NY north-carolina:NC north-dakota:ND ohio:OH oklahoma:OK oregon:OR pennsylvania:PA '
    'rhode-island:RI south-carolina:SC south-dakota:SD tennessee:TN texas:TX utah:UT vermont:VT virginia:VA washington:WA west-virginia:WV wisconsin:WI wyoming:WY').split())


def load():
    with open(FILE, encoding='utf-8') as f: return json.load(f)


def plain(s):
    s = re.sub(r'[^a-z0-9 ]+', ' ', re.sub(r"['’.]", '', s.lower().replace('ñ', 'n').replace('é', 'e')))
    return re.sub(r'\bsaint\b', 'st', re.sub(r'\s+', ' ', s)).strip()


def kind(name):
    """(what it says it is, the name without that): 'City of Duluth' -> ('city', 'duluth'); 'Duluth' -> ('', 'duluth')."""
    s = plain(name)
    m = re.match(r'(city and county|city|town|village|borough|township|county|municipality) of (.+)$', s)
    if m: return ('city' if m[1] == 'city and county' else m[1]), m[2]
    if m := re.match(r'(.+?) (county|township)( government)?$', s): return m[2], m[1]
    if re.search(r'\b(school|schools|unified|usd|isd|college|elementary)\b', s): return 'school', s
    return '', s


def find(text, places):
    """(matches, near ones). `text`: "Duluth, MN", "Lake County, Illinois" or a place number."""
    text = text.strip()
    if re.match(r'(place|county|school|township|body):', text) or '/' in text:
        return [p for p in places if text in (p['id'], p.get('held_as'))], []
    name, _, st = text.rpartition(',')   # no state, no match: "Columbus" alone would give Georgia's, because Ohio's is not on the list
    if not name: name, st = text, ''
    st = STATES.get(plain(st).replace(' ', '-'), st.strip().upper())
    what, core = kind(name); here = [p for p in places if not st or p['state'] == st]; hits, near = [], []
    for p in here:
        w, c = kind(p['name'])
        if p.get('kind') == 'school': w = 'school'
        same = c == core or plain(p['name']) == plain(name)
        if st and same and (w == what or plain(p['name']) == plain(name) or (not what and w not in ('county', 'township', 'school'))): hits.append(p)
        elif same or re.search(rf'\b{re.escape(core)}\b', plain(p['name'])): near.append(p)
    return hits, near
