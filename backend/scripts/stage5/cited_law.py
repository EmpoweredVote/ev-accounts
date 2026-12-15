"""Cited law for the bill readers (spec docs/superpowers/specs/2026-12-15-cited-law-wording-design.md): a bill that only
repeals a section, or deletes it in its entirety, shows the readers a citation and nothing else. This tool finds those
sections; later steps look up and prove their wording from before the bill.

usage: python3 -I scripts/stage5/cited_law.py needs --table <bill-table-xx.json> (--flagged | --all | --bills <ids> | --truth <tsv>)
                                                    [--store <dir>] [--ds <dir>] [--dates <tsv>] [--state xx] --out <needs.tsv> [--audit]
       python3 -I scripts/stage5/cited_law.py prove --needs <needs.tsv> --located <dir> --research <root> [--store <dir>] [--ds <dir>]
                                                    [--topic <key>]

needs      For each chosen bill of the table (--flagged: rows with a flag; --all; --bills: ids, comma-separated, the
           flag may repeat; --truth: the `bill` column of a tab-separated file, bills of other tables left out), reads
           the stored operative text (<store>/instruments/*/<bill>.json, default this checkout's source store) and
           splits it into sections at `SECTION n`, `Section n`, `Sec. n` and `SEC. n`, as the design session's
           measurement did. A section is a need when it removes a cited unit AND carries no replacement words:
             removal   "is repealed", "are hereby repealed", ": repealed", "amended by deleting the section|subsection|
                       subdivision|... in its entirety", "deleted in its entirety", "Act N of YYYY is repealed". A
                       sunset of the bill's own words ("This section ... is repealed on January 1, 2030") is the
                       bill's text, not a cited unit: it is stripped before the test.
             no words  every stretch of the section's text outside its citations (before the first, between two,
                       after the last) is under MAX_GAP (200) characters; a ", which ...," clause of at most
                       WHICH_MAX (300) characters right before the removal verb only describes the section, and counts
                       with the citation. A label the stored text gives the section ("Section 1 (s. 870.044, F.S.):
                       ...") is not counted; its citations are used only when the section's own text cites nothing
                       ("Sec. 1 (25 MRSA §2003-A): repealed.").
             its verb  each citation is a need only when the verb that governs it (the first after it, else the last
                       before it, as in "is repealed: 237.115") removes it. In "790.33 is repealed, and 790.335 is
                       amended to read: ..." 790.335 is changed, not removed (AMEND: amended, to read:, created,
                       reenacted, added, enacted). Its kind is the governing verb's: delete-entire or repeal.
           Citations are read by a small grammar per state (GRAMMAR: fl tn me oh mn or ky ut sc wa ca us, and nv ms
           nd). A removal section no grammar parses (no grammar for the state, a chapter, a session law), under
           MAX_UNPARSED (400) characters, is printed `UNPARSED <bill> <section text>` on stderr, never dropped; a longer
           one `UNPARSED-LONG <bill> <first 200 characters>`. A removal section whose citations are all governed by
           an amending verb is UNPARSED too. A session law named next to a parsed citation ("ORS 166.435 and section
           1, chapter 50, Oregon Laws 2015", "chapter 2011-109, Laws of Florida") prints the section as UNPARSED too,
           besides the need.
           Writes --out, a TSV with the header `bill scope citation_key citation unit kind bill_date`:
             citation_key  `<state>:<section>` (fl:790.33, tn:39-17-1313, me:25-2003-A, ca:penal-12021.5, us:18-922) or
                           `<state>:act-<n>-<year>`: the same section in any form is one key, so it is looked up once.
                           A deleted subsection keys to its section.
             unit          section, subsection (h), subdivision (a)(4), subdivisions 1a, 1b, and 16, act: what the bill
                           removes, for the label.
             kind          repeal | delete-entire | act-repeal.
             bill_date     the earliest texts[].date of the bill's dataset file, LegiScan or our Open States conversion
                           (<ds>/<XX>-<sid>/<XX>/*/bill/<number>.json; a dataset bill is our id as bill_skeletons.py
                           builds it: <XX>-<type>-<n>-<session year_start>, plus -S<special>); when that file has exactly
                           one text and no text date, its earliest history[].date (the introduced date of an as-filed
                           text; controller ruling R6, 2026-12-15); else the --dates TSV (`bill  date  source`); else
                           empty with `NO DATE <bill>` on stderr. Each date found is printed `DATE <bill> <date> <source>`
                           (texts | history-first-action | --dates). Never from provenance prose. Step 3 refuses an
                           empty one.
           scope is state:<xx> (federal for us), xx from --state or the table's name. --audit prints every section
           scanned on stdout as `HIT|MISS <bill> <first 120 characters>`. A chosen bill with no instrument file is
           printed `NO INSTRUMENT <bill>`. Exit 0; 2 on a usage error.

prove      For each need of --needs (one per bill and citation_key; a repeated pair is proven once), in order:
             1. the store (--store, default this checkout's source store): a version of law/<scope-dir>/<key>.json that
                covers() the bill's date is REUSED and the bill joins cited_by.
             2. else the located record, <located>/<key, ':' to '-'>@<bill_date>.json, else <located>/<key>.json (the
                flat shape of _cited_proof.py; `{citation_key, none}` when a collector found nothing). The script
                fetches the page(s) itself into <research>/cited-law/raw/<scope-dir>/<key>@<date>.<sha8>.<ext> and
                proves the wording is from before bill_date (edition: bracket or the no-session rule over the LegiScan datasets at --ds; history;
                act). A proof writes or merges law/<scope-dir>/<key>.json.
             3. a ProofError, no located record, a `none` record or an empty bill_date appends one dead end to
                <store>/dead-ends.jsonl ({at, scope, topic_key (--topic), query_or_url "cited-law <key> for <bill>
                (<bill_date>): <reason>", result nothing, by "cited_law.py prove"}), unless one younger than 183 days
                for that key, bill and date is on file.
           Prints one line per need: `PROVEN <bill> <key> <kind>: <detail>`, `REUSED <bill> <key>`, or `DEAD END <bill>
           <key>: <reason>` (plus ` (already on file)`). Exit 0; 2 on a broken input (a needs file without the header or
           with a row that does not parse, or a --located that is not a readable folder).
"""
import csv, glob, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from _args import opt, opts
import bill_table
import _cited_proof

HERE = os.path.dirname(os.path.abspath(__file__))
USAGE = ('cited_law.py needs --table <bill-table-xx.json> (--flagged | --all | --bills <ids> | --truth <tsv>) [--store <dir>] '
         '[--ds <dir>] [--dates <tsv>] [--state xx] --out <needs.tsv> [--audit]')
COLS = ['bill', 'scope', 'citation_key', 'citation', 'unit', 'kind', 'bill_date']
MAX_GAP = 200        # characters of text outside the citations: at or above this a section carries new words (spec step 1)
MAX_UNPARSED = 400   # a removal section longer than this with no citation parsed is new words, not an UNPARSED citation
AUDIT_CHARS = 120
LONG_CHARS = 200     # characters of an UNPARSED-LONG section printed

SPLIT = re.compile(r'(?:^|\n|(?<=\.)\s+)(?=(?:SECTION|Section|Sec\.|SEC\.)\s*\d)')
HEAD = re.compile(r'(?:SECTION|Section|Sec\.|SEC\.)\s*\d+[A-Za-z]?(?![.-]?\d)\.?')   # a bill section number, not a cited 790.33 or 39-17-1313
UNITS = r'(?:section|subsection|subdivision|subparagraph|paragraph|item|chapter|part|article)'
DELETE = re.compile(rf'amended by deleting (?:the |said )?\s*{UNITS}s?\b[^.]*entirety|deleted in (?:its|their) entirety', re.I)
REMOVE = re.compile(rf'(?:is|are)\s+(?:hereby\s+)?repealed|:\s*repealed\b|{DELETE.pattern}', re.I)
DELETING = re.compile(rf'deleting (?:the |said )?({UNITS})s?\b\s*((?:\(\w{{1,5}}\))+)?', re.I)
# a sunset of the bill's own words: "This chapter shall remain in effect only until January 1, 2030, and as of that date is repealed."
SELF = re.compile(rf'\b[Tt]his {UNITS}\b(?:\s*\([\w()]+\))?(?:[^.]|\.(?=\d))*?\b(?:is|are)\s+(?:hereby\s+)?repealed(?:[^.]|\.(?=\d))*\.?')
SESSION_LAW = re.compile(r'Oregon Laws \d{4}|Session Laws|Public Acts of \d{4}|Laws of \d{4}|Laws of [A-Z][a-z]+|Statutes of \d{4}|\b\d{4} c \d+ s \d+|\bP\.?L\.? \d{4}', re.I)
# a clause that only describes the cited section before its removal verb ("Section 97-37-31, ..., which creates the
# misdemeanor offense of ..., is repealed."): counted with the citation, not as new words (MS-HB-912-2023, 2026-12-15)
WHICH_MAX = 300      # a describing clause longer than this is new words (MS-HB-912-2023's is about 205; fix round 1, I1)
WHICH = re.compile(rf',\s*which\b[^\n]{{0,{WHICH_MAX}}}?,\s*(?=(?:is|are)\s+(?:hereby\s+)?repealed)')
# a verb that changes a unit rather than removing it: a citation it governs is not a need (fix round 1, I2)
AMEND = re.compile(r'\b(?:is|are)\s+(?:hereby\s+)?(?:further\s+)?amended\b(?!\s+by\s+deleting\b[^.]*?entirety)|\bto read:|'
                   r'\b(?:is|are)\s+(?:hereby\s+)?(?:created|reenacted|added|enacted)\b', re.I)
AS_AMENDED = re.compile(r'as (?:amended|enacted|added|renumbered|repealed and replaced)(?: and \w+)? by [^,]*(?:,\s*(?:c\.|ch\.|§|s\.|sec\.|chapter|section)[^,]*)*,?', re.I)

PAR = r'(?:\(\w{1,5}\))*'                      # (h)(1)(C)
SEP = r'(?:\s*,\s*(?:and\s+)?|\s+and\s+)'


def L(n): return rf'(?P<list>{n}(?:{SEP}{n})*)'


DOT = r'\d{1,4}[A-Z]?\.\d{1,5}'                 # 790.33, 166.377, 9.68
DASH = r'\d{1,3}[A-Z]?-\d{1,3}[a-z]?-\d{1,5}(?:\.\d+)?'   # 39-17-1313, 53-5a-502, 63I-1-253
ND = r'\d{1,3}(?:\.\d+)?-\d{1,3}(?:\.\d+)?-\d{1,3}(?:\.\d+)?'
# GRAMMAR[state]: forms tried in order; the first that finds a citation in a text is the one used for it.
# A form is (regex with a `list` group of numbers, format of one citation, number pattern). Special forms are functions.
GRAMMAR = {
    'fl': [(rf'\b(?:[Ss]ections?|ss?\.)\s+{L(DOT + PAR)},?\s+(?:Florida Statutes|F\.\s?S\.)', 's. {n}, F.S.', DOT + PAR)],
    'tn': [(rf'Tennessee Code Annotated,?\s+(?:[Ss]ections?|§§?)\s*{L(DASH + PAR)}', 'Tennessee Code Annotated, Section {n}', DASH + PAR),
           (rf'\bT\.?C\.?A\.?\s*(?:§\s*)?{L(DASH + PAR)}', 'TCA {n}', DASH + PAR)],
    'me': ['me'],
    'oh': [(rf'\b[Ss]ections?\s+{L(DOT)}\s+of the (?:Ohio )?Revised Code', 'section {n} of the Revised Code', DOT),
           (rf'\bR\.\s?C\.\s*(?:§\s*)?{L(DOT)}', 'R.C. {n}', DOT)],
    'mn': ['mn', (rf'Minnesota Statutes(?:\s+\d{{4}})?,\s+sections?\s+{L(DOT)}', 'Minnesota Statutes, section {n}', DOT),
           (rf'\bMinn\.\s*Stat\.\s*(?:§\s*)?{L(DOT)}', 'Minn. Stat. {n}', DOT)],
    'or': [(rf'\bORS\s+{L(DOT + PAR)}', 'ORS {n}', DOT + PAR)],
    'nv': [(rf'\bNRS\s+{L(DOT + PAR)}', 'NRS {n}', DOT + PAR)],
    'ky': ['ky', (rf'\bKRS\s+(?:§\s*)?{L(DOT + PAR)}', 'KRS {n}', DOT + PAR)],
    'ut': [(rf'\b(?:[Ss]ections?|[Ss]ubsections?)\s+{L(DASH + PAR)}', 'Section {n}', DASH + PAR),
           (rf'\bUtah Code(?: Ann\.)?,?\s+(?:[Ss]ection\s+)?{L(DASH + PAR)}', 'Utah Code {n}', DASH + PAR)],
    'sc': ['act', (rf'\b[Ss]ections?\s+{L(DASH + PAR)}\s+of the (?:1976 Code|S\.\s?C\.\s+Code|South Carolina Code|Code of Laws of South Carolina)',
                   'Section {n} of the 1976 Code', DASH + PAR)],
    'ms': [(rf'\b[Ss]ections?\s+{L(DASH + PAR)},?\s+Mississippi Code of 1972', 'Section {n}, Mississippi Code of 1972', DASH + PAR)],
    'nd': [(rf'\b[Ss]ections?\s+{L(ND)}\s+of the North Dakota Century Code', 'Section {n} of the North Dakota Century Code', ND)],
    'wa': [(r'\bRCW\s+' + L(r'\d{1,3}[A-Z]?\.\d{1,3}[A-Z]?\.\d{1,4}' + PAR), 'RCW {n}', r'\d{1,3}[A-Z]?\.\d{1,3}[A-Z]?\.\d{1,4}' + PAR)],
    'ca': ['ca'],
    'us': ['us'],
}


def _paren(s): return re.sub(r'\((\w)X(\w+)\)', r'(\1)(\2)', s or '')   # "(aX5)", a scan of "(a)(5)"


def _split_num(item):
    """'39-17-1366(h)' -> ('39-17-1366', '(h)')."""
    m = re.match(r'(.*?)((?:\(\w{1,5}\))*)$', item.strip()); return m.group(1), _paren(m.group(2))


def _form(state, form, text):
    """Citations of one form in text: [(start, end, key, raw, extra unit or '', suffix)]."""
    out = []
    if form == 'act':      # Act 111 of 2024
        for m in re.finditer(r'\bAct (?:No\.\s*)?(\d+) of (\d{4})', text):
            out.append((m.start(), m.end(), f'{state}:act-{m.group(1)}-{m.group(2)}', m.group(0), 'act', ''))
        return out
    if form == 'me':       # 25 MRSA §2003-A ; 25 MRSA §2004, sub-§5
        for m in re.finditer(r'\b(\d+)\s*M\.?R\.?S\.?A\.?\s*§+\s*(\d+(?:-[A-Z]+)?)(?:,\s*sub-§\s*(\w+))?', text):
            out.append((m.start(), m.end(), f'me:{m.group(1)}-{m.group(2)}', m.group(0), f'subsection {m.group(3)}' if m.group(3) else '', ''))
        return out
    if form == 'mn':       # Minnesota Statutes 2018, sections 624.714, subdivisions 1a, 1b, and 16; and 624.7181, are repealed.
        for m in re.finditer(r'Minnesota Statutes(?:\s+\d{4})?,\s+sections?\s+(?P<list>.+?),?\s+(?:is|are)\s+(?:hereby\s+)?repealed', text):
            for item in re.split(r'\s*;\s*(?:and\s+)?', m.group('list')):
                im = re.match(rf'({DOT})(?:,\s*(subdivisions?\s+.+?))?\s*,?\s*$', item.strip())
                if im: out.append((m.start('list'), m.end('list'), f'mn:{im.group(1)}', f'Minnesota Statutes, section {im.group(1)}', (im.group(2) or '').strip(), ''))
        return out
    if form == 'ky':       # The following KRS section is repealed: 237.115 Construction of KRS 237.110 -- ... penalties.
        m = re.search(r'following KRS sections?\s+(?:is|are)\s+(?:hereby\s+)?repealed:\s*', text)
        if m:
            for im in re.finditer(rf'(?:^|(?<=\.)\s+|;\s*)({DOT})\b(?:\s+[^\n]*?\.(?=\s|$))?', text[m.end():]):
                out.append((m.end() + im.start(1), m.end() + im.end(), f'ky:{im.group(1)}', f'KRS {im.group(1)}', '', ''))
        return out
    if form == 'ca':       # Section 12021.5 of the Penal Code ; Sections 12022 and 12022.4 of the Penal Code
        for m in re.finditer(rf'\b[Ss]ections?\s+{L(r"\d+(?:\.\d+)?")}\s+of\s+the\s+(?P<code>[A-Z][A-Za-z]+(?:\s+(?:and\s+)?[A-Z][A-Za-z]+)*?)\s+Code\b', text):
            code = m.group('code').lower().replace(' ', '-')
            for n in re.findall(r'\d+(?:\.\d+)?', m.group('list')):
                out.append((m.start(), m.end(), f'ca:{code}-{n}', f'Section {n} of the {m.group("code")} Code', '', ''))
        return out
    if form == 'us':       # 18 U.S.C. 922 ; section 922 of title 18, United States Code
        for m in re.finditer(r'\b(\d+)\s+U\.\s?S\.\s?C\.?\s*(?:§+\s*)?(\d+[a-z]?(?:-\d+)?)', text):
            out.append((m.start(), m.end(), f'us:{m.group(1)}-{m.group(2)}', m.group(0), '', ''))
        for m in re.finditer(r'\b[Ss]ection\s+(\d+[a-z]?)\s+of\s+title\s+(\d+),?\s+United States Code', text):
            out.append((m.start(), m.end(), f'us:{m.group(2)}-{m.group(1)}', m.group(0), '', ''))
        return sorted(out)
    rx, fmt, num = form
    for m in re.finditer(rx, text):
        items = [i.group(0) for i in re.finditer(num, m.group('list'))]
        for item in items:
            n, suf = _split_num(item)
            raw = m.group(0).strip().rstrip(',') if len(items) == 1 else fmt.format(n=n + suf)
            extra = ''
            if suf and re.match(r'\s*[Ss]ubsections?\b', m.group(0)):   # Utah: Subsections 53-5a-502(7) and (10)(d)
                more = re.match(r'(?:,?\s*and\s+(?:\(\w{1,5}\))+)*', text[m.end():]).group(0)
                extra = ('subsections ' if more else 'subsection ') + suf + more
            out.append((m.start(), m.end(), f'{state}:{n}', raw, extra, suf))
    return out


def citations(state, text):
    """The citations the first form of the state's grammar that finds any reads in text, in order."""
    for form in GRAMMAR.get(state, []):
        got = _form(state, form, text)
        if got: return sorted(got, key=lambda c: c[0])
    return []


def citation_key(state, raw):
    """The normalised key of the first citation in raw: citation_key('fl', 's. 790.33, F.S.') == 'fl:790.33'. None when
    the state's grammar reads none."""
    c = citations(state.lower(), raw)
    return c[0][2] if c else None


def head_body(part):
    """('Section 1 (s. 870.044, F.S.)', 'Section 870.044, ...') for a part the stored text labels; ('', part) otherwise."""
    m = HEAD.match(part)
    if not m: return '', part
    j = m.end()
    while j < len(part) and part[j] == ' ': j += 1
    if j < len(part) and part[j] == '(':
        d = 0
        for k in range(j, len(part)):
            d += {'(': 1, ')': -1}.get(part[k], 0)
            if d == 0: j = k + 1; break
        else: return '', part
    c = part.find(':', j)
    if c == -1 or c - j > 100 or '\n' in part[j:c]: return '', part
    return part[:c].strip(), part[c + 1:].strip()


def unit_of(body, extra, suf, act):
    if act: return 'act'
    d = DELETING.search(body)
    if d and DELETE.search(body):
        word, par = d.group(1).lower(), _paren(d.group(2))
        if par: return f'{word} {par}'
        if word != 'section': return f'{word} {suf}' if suf else word
        return 'section'
    if extra: return extra
    if suf: return ('subsection ' if suf.count('(') == 1 else 'subdivision ') + suf
    return 'section'


def verbs(text):
    """[(start, end, removes, deletes)] of every removal or amending verb in text, in order."""
    v = [(m.start(), m.end(), True, bool(DELETE.match(text, m.start()) or DELETE.fullmatch(m.group(0)))) for m in REMOVE.finditer(text)]
    v += [(m.start(), m.end(), False, False) for m in AMEND.finditer(text)]
    return sorted(v)


def governing(vs, start, end):
    """The verb that governs a citation at [start, end): the first after it, else the last before it ("is repealed: 237.115")."""
    after = [x for x in vs if x[0] >= end]
    if after: return after[0]
    before = [x for x in vs if x[1] <= start]
    return before[-1] if before else None


def scan(bill, state, operative_text):
    """[(needs, (tag, text) or None, hit, section text)] for each section of the bill; tag UNPARSED or UNPARSED-LONG."""
    txt = (operative_text or '').strip()
    parts = [x.strip() for x in SPLIT.split(txt) if x.strip()] or [txt]
    out = []
    for part in parts:
        label, body = head_body(part)
        rest = SELF.sub('', part)
        if not REMOVE.search(rest): out.append(([], None, False, part)); continue
        body_t = SELF.sub('', body)
        cites, base, from_label = citations(state, body_t), body_t, False
        if not cites: cites, from_label = citations(state, label), True
        if not cites:
            un = ('UNPARSED', part) if len(part) < MAX_UNPARSED else ('UNPARSED-LONG', one_line(part)[:LONG_CHARS])
            out.append(([], un, False, part)); continue
        if from_label: gaps = [body_t]
        else:
            spans = sorted([(c[0], c[1]) for c in cites] + [(m.start(), m.end()) for m in WHICH.finditer(base)])
            ends = [0] + [e for _, e in spans]; starts = [s for s, _ in spans] + [len(base)]
            gaps = [base[a:b] for a, b in zip(ends, starts) if b > a]
        if any(len(g.strip()) >= MAX_GAP for g in gaps): out.append(([], None, False, part)); continue
        vs = verbs(rest) if from_label else verbs(base)   # a label's citation: the section's own verb (": repealed")
        needs = []
        for start, end, key, raw, extra, suf in cites:
            g = vs[0] if from_label and vs else governing(vs, start, end)
            if not g or not g[2]: continue          # governed by an amending verb: the section changes it, not removes it
            act = extra == 'act'
            needs.append(dict(bill=bill, citation_key=key, citation=raw, unit=unit_of(body_t, '' if act else extra, suf, act),
                              kind='act-repeal' if act else ('delete-entire' if g[3] else 'repeal')))
        if not needs: out.append(([], ('UNPARSED', part), False, part)); continue
        other = SESSION_LAW.search(AS_AMENDED.sub('', body_t))
        out.append((needs, ('UNPARSED', part) if other else None, True, part))
    return out


def find_needs(bill_id, operative_text, state=None, tagged=False):
    """(needs, unparsed section texts) of one bill; a Need is dict(bill, scope, citation_key, citation, unit, kind,
    bill_date), bill_date left None (filled by bill_date()). tagged: the unparsed come as (UNPARSED|UNPARSED-LONG, text)."""
    state = (state or bill_id.split('-')[0]).lower()
    scope = 'federal' if state == 'us' else f'state:{state}'
    needs, seen, unparsed = [], set(), []
    for ns, un, _, _ in scan(bill_id, state, operative_text):
        for n in ns:
            k = (n['citation_key'], n['unit'], n['kind'])
            if k in seen: continue
            seen.add(k); needs.append({**n, 'scope': scope, 'bill_date': None})
        if un: unparsed.append(un if tagged else un[1])
    return needs, unparsed


ID = re.compile(r'([A-Z]{2})-([A-Z]+)-(\d+)-(\d{4})(?:-S(\d+))?$')
DATE = re.compile(r'\d{4}-\d{2}-\d{2}$')


def dataset_iid(b, XX):
    """Our id for a LegiScan dataset bill, as bill_skeletons.py builds it."""
    m = re.match(r'([A-Z]+)(\d+)$', b.get('bill_number') or ''); s = b.get('session') or {}
    if not m: return None
    return f"{XX}-{m.group(1)}-{int(m.group(2))}-{s.get('year_start')}" + (f"-S{s['special']}" if s.get('special') else '')


def bill_date_source(bill_id, ds_root, dates_tsv):
    """(date, source) of a bill: source `texts` (the earliest texts[].date of its dataset file), `history-first-action`
    (that file has exactly one text and no text date: the earliest history[].date, controller ruling R6), `--dates`
    (its row there); (None, None) when none gives one."""
    m = ID.match(bill_id)
    if m and ds_root and os.path.isdir(ds_root):
        XX, typ, n = m.group(1), m.group(2), m.group(3)
        got, hist = [], []
        for f in glob.glob(os.path.join(ds_root, f'{XX}-*', XX, '*', 'bill', f'{typ}*{n}.json')):
            try: b = json.load(open(f))['bill']
            except (OSError, ValueError, KeyError): continue
            if dataset_iid(b, XX) != bill_id: continue
            texts = b.get('texts') or []
            dated = [t['date'] for t in texts if DATE.match(str(t.get('date') or ''))]
            got += dated
            if not dated and len(texts) == 1:
                hist += [str(h.get('date')) for h in b.get('history') or [] if DATE.match(str(h.get('date') or ''))]
        if got: return min(got), 'texts'
        if hist: return min(hist), 'history-first-action'
    if dates_tsv and os.path.exists(dates_tsv):
        for r in csv.DictReader(open(dates_tsv), delimiter='\t'):
            if (r.get('bill') or '').strip() == bill_id and DATE.match((r.get('date') or '').strip()): return r['date'].strip(), '--dates'
    return None, None


def bill_date(bill_id, ds_root, dates_tsv):
    """The date of bill_date_source(), or None."""
    return bill_date_source(bill_id, ds_root, dates_tsv)[0]


def one_line(s): return re.sub(r'\s+', ' ', s or '').strip()


def needs_cmd():
    tp = opt('--table', required=True, usage=USAGE); out = opt('--out', required=True, usage=USAGE)
    st = opt('--state') or (re.match(r'bill-table-([a-z]{2})\.json$', os.path.basename(tp)) or [None, None])[1]
    if not st: print('cited_law: the state comes from --state xx or a table named bill-table-<xx>.json', file=sys.stderr); sys.exit(2)
    st = st.lower()
    table = json.load(open(tp))['bills']
    picks = [f for f in ('--flagged', '--all', '--bills', '--truth') if f in sys.argv]
    if len(picks) != 1: print(f'cited_law: choose one of --flagged, --all, --bills, --truth. usage: {USAGE}', file=sys.stderr); sys.exit(2)
    if picks[0] == '--all': chosen = sorted(table)
    elif picks[0] == '--flagged': chosen = sorted(b for b, r in table.items() if (r.get('flag') or '').strip())
    elif picks[0] == '--bills':
        want = [x for v in opts('--bills') for x in re.split(r'[,\s]+', v) if x]
        for b in want:
            if b not in table: print(f'NOT IN TABLE {b}', file=sys.stderr)
        chosen = [b for b in want if b in table]
    else:
        chosen = sorted({(r.get('bill') or '').strip() for r in csv.DictReader(open(opt('--truth', required=True, usage=USAGE)), delimiter='\t')} & set(table))
    paths = bill_table.instrument_paths(opt('--store', bill_table.STORE))
    ds, dates, audit = opt('--ds'), opt('--dates'), '--audit' in sys.argv
    rows, n_un, n_nodate = [], 0, 0
    for b in chosen:
        if b not in paths: print(f'NO INSTRUMENT {b}', file=sys.stderr); continue
        text = json.load(open(paths[b])).get('operative_text') or ''
        if audit:
            for ns, un, hit, part in scan(b, st, text): print(f"{'HIT' if hit else 'MISS'} {b} {one_line(part)[:AUDIT_CHARS]}")
        needs, unparsed = find_needs(b, text, st, tagged=True)
        for tag, u in unparsed: print(f'{tag} {b} {one_line(u)}', file=sys.stderr); n_un += 1
        if not needs: continue
        d, src = bill_date_source(b, ds, dates)
        if d: print(f'DATE {b} {d} {src}', file=sys.stderr)
        else: print(f'NO DATE {b}', file=sys.stderr); n_nodate += 1
        for n in needs: rows.append({**n, 'bill_date': d or ''})
    with open(out, 'w') as fh:
        fh.write('\t'.join(COLS) + '\n')
        for r in rows: fh.write('\t'.join(one_line(str(r[c])) for c in COLS) + '\n')
    print(f'cited_law needs: {len(chosen)} bills scanned, {len({r["bill"] for r in rows})} with needs, {len(rows)} needs, '
          f'{len({r["citation_key"] for r in rows})} citation keys, {n_un} unparsed, {n_nodate} without a date -> {out}', file=sys.stderr)


PROVE_USAGE = 'cited_law.py prove --needs <needs.tsv> --located <dir> --research <root> [--store <dir>] [--ds <dir>] [--topic <key>]'


def located_record(located, key, bill_date):
    """The located record for key: <key>@<bill_date>.json first (a record for that bill's date), then <key>.json; None
    when neither exists. A file that is not a JSON object for this key raises ProofError."""
    base = key.replace(':', '-')
    for name in ([f'{base}@{bill_date}.json'] if bill_date else []) + [f'{base}.json']:
        p = os.path.join(located, name)
        if not os.path.exists(p): continue
        try: rec = json.load(open(p))
        except (OSError, ValueError) as e: raise _cited_proof.ProofError(f'the located record {name} is unreadable: {e}')
        if not isinstance(rec, dict) or rec.get('citation_key') != key:
            raise _cited_proof.ProofError(f'the located record {name} is not for {key}')
        return rec
    return None


def prove_cmd():
    needs_f = opt('--needs', required=True, usage=PROVE_USAGE); located = opt('--located', required=True, usage=PROVE_USAGE)
    research = opt('--research', required=True, usage=PROVE_USAGE)
    store, ds, topic = opt('--store', bill_table.STORE), opt('--ds'), opt('--topic')
    try:
        rows = list(csv.DictReader(open(needs_f), delimiter='\t'))
        head = open(needs_f).readline().rstrip('\n').split('\t')
    except OSError as e: print(f'cited_law prove: cannot read {needs_f}: {e}', file=sys.stderr); sys.exit(2)
    if head != COLS: print(f'cited_law prove: {needs_f} is not a needs file (header {head}, want {COLS})', file=sys.stderr); sys.exit(2)
    bad = [i + 2 for i, r in enumerate(rows) if None in r or any(r.get(c) is None for c in COLS) or not (r['bill'] or '').strip()
           or not (r['citation_key'] or '').strip() or not (r['scope'] or '').strip()]
    if bad: print(f'cited_law prove: {needs_f} does not parse at line(s) {bad[:10]} (want {len(COLS)} tab-separated fields)', file=sys.stderr); sys.exit(2)
    if not os.path.isdir(located) or not os.access(located, os.R_OK | os.X_OK):
        print(f'cited_law prove: --located {located} is not a readable folder', file=sys.stderr); sys.exit(2)
    seen, n = set(), {'PROVEN': 0, 'REUSED': 0, 'DEAD END': 0}
    for r in rows:
        bill, scope, key, d = r['bill'].strip(), r['scope'].strip(), r['citation_key'].strip(), (r['bill_date'] or '').strip()
        if (bill, key) in seen: continue
        seen.add((bill, key))
        law = _cited_proof.load_law(store, scope, key)
        if d and law and any(_cited_proof.covers(v, d) for v in law['versions']):
            _cited_proof.add_cited_by(store, scope, key, bill); print(f'REUSED {bill} {key}'); n['REUSED'] += 1; continue
        try:
            if not d: raise _cited_proof.ProofError('no bill_date (from a structured field only): cannot be proven')
            loc = located_record(located, key, d)
            if loc is None: raise _cited_proof.ProofError('no located record after the collector\'s tries')
            if 'none' in loc: raise _cited_proof.ProofError(f'the collector found nothing: {one_line(str(loc["none"]))}')
            v = _cited_proof.prove(loc, d, os.path.join(research, 'cited-law', 'raw', scope.replace(':', '-')), ds)
        except _cited_proof.ProofError as e:
            reason = one_line(str(e))
            got = _cited_proof.append_dead_end(store, scope, key, bill, d, reason, topic)
            print(f'DEAD END {bill} {key}: {reason}' + (' (already on file)' if got == 'already on file' else '')); n['DEAD END'] += 1; continue
        _cited_proof.upsert_law(store, scope, key, r['citation'].strip(), v, bill)
        print(f"PROVEN {bill} {key} {v['proof']['kind']}: {v['proof']['detail']}"); n['PROVEN'] += 1
    print(f"cited_law prove: {len(seen)} needs, {n['PROVEN']} proven, {n['REUSED']} reused, {n['DEAD END']} dead ends -> {store}", file=sys.stderr)


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'needs': needs_cmd()
    elif cmd == 'prove': prove_cmd()
    else: print(f'usage: {USAGE}\n       {PROVE_USAGE}', file=sys.stderr); sys.exit(2)
