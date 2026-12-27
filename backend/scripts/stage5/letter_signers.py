"""Who on our roster signed a letter: match the letter's signature block to the roster by name AND state.

  letter_signers.py <letter.txt> --roster <roster.tsv> [--codes <stage5/codes>]

A letter from a group of mayors or council members is one page with hundreds of signers. Run this before searching person
by person: in guns step 63 two such letters placed 11 of the 14 people that step placed. Give it plain text
that reads each signer in one line ("Ann Able Alderperson, District 13 Madison, WI"): the text the verifier makes of a PDF,
not `pdftotext -layout`, which prints columns side by side. A hit needs the full name (middle initials ignored) and the
person's own state code within 80 characters after it. It prints those characters: check the CITY and the office yourself,
because two people in one state can share a name. With --codes it adds the saved result, so that signers with nothing
found stand out.
"""
import argparse, csv, json, os, re, unicodedata

INITIAL = re.compile(r'(?<=\s)[A-Z]\.\s+')


def plain(s):
    s = ''.join(c for c in unicodedata.normalize('NFKD', s) if not unicodedata.combining(c)).replace('’', "'")
    return INITIAL.sub('', re.sub(r'\s+', ' ', s)).strip()


def signers(text, roster, reach=80):
    """[(roster row, the text after the name)] for each roster person whose name is followed by their own state code."""
    t = plain(text)
    out = []
    for r in roster:
        name = re.sub(r',? (Jr|Sr|II|III|IV)\.?$', '', plain(r['full_name']))
        if ' ' not in name or not r.get('state'):
            continue
        for m in re.finditer(r'(?<!\w)' + re.escape(name) + r'(?!\w)', t):
            after = t[m.end():m.end() + reach]
            first = re.search(r',\s*([A-Z]{2})(?!\w)', after)
            if first and first.group(1) == r['state']:
                out.append((r, after[:first.end()].strip()))
                break
    return out


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('letter'); a.add_argument('--roster', required=True); a.add_argument('--codes')
    o = a.parse_args()
    with open(o.roster, encoding='utf-8', newline='') as f:
        roster = list(csv.DictReader(f, delimiter='\t', quoting=csv.QUOTE_NONE))
    text = open(o.letter, encoding='utf-8', errors='replace').read()
    hits = signers(text, roster)
    print('politician_id\tfull_name\tlevel\tstate\toffice\tsigned_as\tresult')
    for r, after in hits:
        res = ''
        if o.codes:
            p = os.path.join(o.codes, r['politician_id'] + '.json')
            c = json.load(open(p, encoding='utf-8')) if os.path.exists(p) else {}
            res = ' '.join(str(x) for x in (c.get('outcome', 'no code file'), c.get('value')) if x is not None)
        print('\t'.join([r['politician_id'], r['full_name'], r.get('level', ''), r['state'], r.get('office', ''), after, res]))
    if not hits:
        raise SystemExit('nobody matched: check that the text reads "Name Office City, ST" in one line before you say nobody signed')


if __name__ == '__main__':
    main()
