"""Who on our roster signed a letter: match the letter's signature block to the roster by name AND state.

  letter_signers.py <letter.txt> --roster <roster.tsv> [--codes <stage5/codes>] [--state-name before|after | --one-state CA]

A letter from a group of mayors or council members is one page with hundreds of signers. Run this before searching person
by person: in guns step 63 two such letters placed 11 of the 14 people that step placed. Give it plain text
that reads each signer in one line ("Ann Able Alderperson, District 13 Madison, WI"): the text the verifier makes of a PDF,
not `pdftotext -layout`, which prints columns side by side. A hit needs the full name (middle initials ignored) and the
person's own state code within 80 characters after it. It prints those characters: check the CITY and the office yourself,
because two people in one state can share a name. With --codes it adds the saved result, so that signers with nothing
found stand out.

The match is exact, so a nickname, a title or a second given name hides a signer. Those with the same surname and state and a
like first name are printed on stderr as LOOK lines: read each by hand (guns step 67: six of nine were real signers).

Letters print the state in three more ways (fossil-fuels step 33): its full name before the signer ("Maine Representative
Ann Able (ME-101)", --state-name before), right after the signer ("Senator Ann Able Maine", --state-name after), or not at
all because every signer is from one state (--one-state CA). With --one-state the city is your only check: read every line.
"""
import argparse, csv, json, os, re, sys, unicodedata

STATES = dict(zip(
    'AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC PR'.split(),
    ('Alabama,Alaska,Arizona,Arkansas,California,Colorado,Connecticut,Delaware,Florida,Georgia,Hawaii,Idaho,Illinois,Indiana,Iowa,Kansas,Kentucky,'
     'Louisiana,Maine,Maryland,Massachusetts,Michigan,Minnesota,Mississippi,Missouri,Montana,Nebraska,Nevada,New Hampshire,New Jersey,New Mexico,'
     'New York,North Carolina,North Dakota,Ohio,Oklahoma,Oregon,Pennsylvania,Rhode Island,South Carolina,South Dakota,Tennessee,Texas,Utah,Vermont,'
     'Virginia,Washington,West Virginia,Wisconsin,Wyoming,District of Columbia,Puerto Rico').split(',')))
STATE_NAME = re.compile(r'(?<!\w)(' + '|'.join(sorted(STATES.values(), key=len, reverse=True)) + r')(?!\w)')
INITIAL = re.compile(r'(?<=\s)[A-Z]\.\s+')


def plain(s):
    s = ''.join(c for c in unicodedata.normalize('NFKD', s) if not unicodedata.combining(c)).replace('’', "'")
    return INITIAL.sub('', re.sub(r'\s+', ' ', s)).strip()


def state_ok(t, m, state, where, one_state, reach):
    """The words to show when the letter ties this name to `state`, else None. The nearest state on the asked side decides."""
    after = t[m.end():m.end() + reach]
    if one_state:
        return after.strip() if state == one_state else None
    if where == 'before':
        near = STATE_NAME.findall(t[max(0, m.start() - reach):m.start()])
        return t[max(0, m.start() - 40):m.end() + 15].strip() if near and near[-1] == STATES.get(state) else None
    if where == 'after':
        near = STATE_NAME.search(after)
        return after[:near.end()].strip() if near and near.group(1) == STATES.get(state) else None
    first = re.search(r',\s*([A-Z]{2})(?!\w)', after)
    return after[:first.end()].strip() if first and first.group(1) == state else None


def signers(text, roster, reach=80, where=None, one_state=None):
    """[(roster row, the letter's words)] for each roster person whose name the letter ties to their own state."""
    t = plain(text)
    out = []
    for r in roster:
        name = re.sub(r',? (Jr|Sr|II|III|IV)\.?$', '', plain(r['full_name']))
        if ' ' not in name or not r.get('state'):
            continue
        for m in re.finditer(r'(?<!\w)' + re.escape(name) + r'(?!\w)', t):
            words = state_ok(t, m, r['state'], where, one_state, reach)
            if words is not None:
                out.append((r, words))
                break
    return out


def look_alikes(text, roster, found, reach=80, where=None, one_state=None):
    """[(roster row, the letter's words)] for people not in `found`: same surname and state, and a first name that starts alike."""
    t = plain(text)
    out = []
    for r in roster:
        given = re.sub(r'[^\w\s\'-]', ' ', re.sub(r',? (Jr|Sr|II|III|IV)\.?$', '', plain(r['full_name']))).split()
        if r['politician_id'] in found or len(given) < 2 or not r.get('state'):
            continue
        starts = {g[:3].lower() for g in given[:-1] if len(g) > 2}
        for m in re.finditer(r'(\S+ (?:\S+ )?)' + re.escape(given[-1]) + r'(?!\w)', t):
            words = state_ok(t, m, r['state'], where, one_state, reach)
            if words is not None and any(w[:3].lower() in starts for w in m.group(1).split()):
                out.append((r, words if where == 'before' else m.group(0) + ' ' + words))
                break
    return out


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('letter'); a.add_argument('--roster', required=True); a.add_argument('--codes')
    g = a.add_mutually_exclusive_group(); g.add_argument('--state-name', choices=['before', 'after']); g.add_argument('--one-state', choices=sorted(STATES))
    o = a.parse_args()
    with open(o.roster, encoding='utf-8', newline='') as f:
        roster = list(csv.DictReader(f, delimiter='\t', quoting=csv.QUOTE_NONE))
    text = open(o.letter, encoding='utf-8', errors='replace').read()
    hits = signers(text, roster, where=o.state_name, one_state=o.one_state)
    print('politician_id\tfull_name\tlevel\tstate\toffice\tsigned_as\tresult')
    for r, after in hits:
        res = ''
        if o.codes:
            p = os.path.join(o.codes, r['politician_id'] + '.json')
            c = json.load(open(p, encoding='utf-8')) if os.path.exists(p) else {}
            res = ' '.join(str(x) for x in (c.get('outcome', 'no code file'), c.get('value')) if x is not None)
        print('\t'.join([r['politician_id'], r['full_name'], r.get('level', ''), r['state'], r.get('office', ''), after, res]))
    for r, words in look_alikes(text, roster, {r['politician_id'] for r, _ in hits}, where=o.state_name, one_state=o.one_state):
        print('\t'.join(['LOOK', r['politician_id'], r['full_name'], r['state'], r.get('office', ''), words]), file=sys.stderr)
    if not hits:
        raise SystemExit('nobody matched: check that the text reads "Name Office City, ST" in one line before you say nobody signed')


if __name__ == '__main__':
    main()
