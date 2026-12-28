"""Cited law for the bill readers (spec docs/superpowers/specs/2026-12-15-cited-law-wording-design.md): a bill that only
repeals a section, or deletes it in its entirety, shows the readers a citation and nothing else. This tool finds those
sections; later steps look up and prove their wording from before the bill.

usage: python3 -I scripts/stage5/cited_law.py needs --table <bill-table-xx.json> (--flagged | --all | --bills <ids> | --truth <tsv>)
                                                    [--store <dir>] [--ds <dir>] [--dates <tsv>] [--state xx] --out <needs.tsv> [--audit]
       python3 -I scripts/stage5/cited_law.py locate --needs <needs.tsv> --out <run dir> [--store <dir>] [--tries-file <file>]
                                                    [--refs [--saved-root <dir>]] [--worktree <dir>]
       python3 -I scripts/stage5/cited_law.py prove --needs <needs.tsv> --located <dir> --research <root> [--store <dir>] [--ds <dir>]
                                                    [--topic <key>] [--wave <dir>]

Runbook: needs, then locate -> wave -> prove, repeated until locate writes no jobs (two rounds at most).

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
             not one   Ohio's "That existing section(s) ... of the Revised Code is (are) hereby repealed", which repeals
                       the old text of a section the bill's "amended to read" section replaces (OH_EXISTING). Never
                       dropped silently: each prints `OHIO-EXISTING <bill> <first 120 characters>` on stderr (with
                       --audit on stdout too), and is not a need.
           Citations are read by a small grammar per state (GRAMMAR: fl tn me oh mn or ky ut sc wa ca us, and nv ms
           nd). A removal section no grammar parses (no grammar for the state, a chapter, a session law), under
           MAX_UNPARSED (400) characters, is printed `UNPARSED <bill> <section text>` on stderr, never dropped; a longer
           one `UNPARSED-LONG <bill> <first 200 characters>`. A removal section whose citations are all governed by
           an amending verb is UNPARSED too. A repeal date the bill states, the verb followed straight by a date ("is
           repealed July 1, 2027", Utah's 63I-1-2xx repeal-date lists), removes nothing now: that section is printed
           `SUNSET <bill> <section text>` instead ("is repealed on <date>" stays a need, OH-HB-319-2019), also when
           another citation of the same section is a need. A session law named next to a parsed citation ("ORS 166.435 and section
           1, chapter 50, Oregon Laws 2015", "chapter 2011-109, Laws of Florida") prints the section as UNPARSED too,
           besides the need.
           Writes --out, a TSV with the header `bill scope citation_key citation unit kind bill_date`:
             citation_key  `<state>:<section>` (fl:790.33, tn:39-17-1313, me:25-2003-A, ca:penal-12021.5, us:18-922) or
                           `<state>:act-<n>-<year>`: the same section in any form is one key, so it is looked up once.
                           A deleted subsection keys to its section.
             unit          section, subsection (h), subdivision (a)(4), subdivisions 1a, 1b, and 16, act: what the bill
                           removes, for the label. A leading form is read: "Subsection (3) of section 790.33" ->
                           subsection (3).
             kind          repeal | delete-entire | act-repeal | struck-reference | added-reference.
           --refs (W1 C2, 2026-12-18): the bill's own saved whole copy, with its change marks (bill_readers.full_copy;
           --saved-root, default ~/Documents/GitHub), is read too. A citation inside or touching a [-struck-] or
           {+added+} run whose own words outside citations are under MAX_GAP is a need of kind struck-reference or
           added-reference (marked_refs), unless its key is already a need. Optional: on the 281 answer-key bills it
           adds 210 needs on 43 bills (UT recodifications 117), so the readers' prompt shows such a law once it is
           proven and never waits for one (bill_readers.cited_block).
             bill_date     the earliest texts[].date of the bill's dataset file, LegiScan or our Open States conversion
                           (LegiScan's "0000-00-00" is no date) (<ds>/<XX>-<sid>/<XX>/*/bill/<number>.json; a dataset bill is our id as bill_skeletons.py
                           builds it: <XX>-<type>-<n>-<session year_start>, plus -S<special>); when that file has exactly
                           one text and no text date, its earliest history[].date (the introduced date of an as-filed
                           text; controller ruling R6, 2026-12-15); else the --dates TSV (`bill  date  source`); else
                           empty with `NO DATE <bill>` on stderr. Each date found is printed `DATE <bill> <date> <source>`
                           (texts | history-first-action | --dates). Never from provenance prose. Step 3 refuses an
                           empty one.
           scope is state:<xx> (federal for us), xx from --state or the table's name. --audit prints every section
           scanned on stdout as `HIT|MISS <bill> <first 120 characters>`. A chosen bill with no instrument file is
           printed `NO INSTRUMENT <bill>`. Exit 0; 2 on a usage error.

locate     For each need of --needs (one per bill and citation_key) with a bill_date, no version on file in --store that
           covers() that date (printed `COVERED <bill> <key>`), no dead end for that key, bill and date younger than 183
           days (`DEAD END ON FILE <bill> <key> (<at>)`) and no located record already in <run>/located (`ON FILE`),
           decides where its wording from before the bill can be read, in this order (spec step 2):
             a. act-repeal: the store's one enrolled instrument whose title names the act (Act N, its id or title of the
                act's year) and whose saved copy (provenance.saved_copy, relative to --saved-root, default
                ~/Documents/GitHub) matches its sha256 on record. The anchors run from the copy's "AN ACT" to its last
                "Ratified|Approved the Nth day of Month, YYYY." line; act_date is the latest such date (the act's year
                only); the URL is the instrument's first URL on the state's official host list. Checked with extract()
                on the copy, so a copy whose heading does not carry the act number is not used.
             b. a state in _cited_proof.EDITION_SITES with a section pattern (fl, mn, us): edition N, the latest edition
                whose verified cut-off is before bill_date, and N+1. The script fetches edition N's page into
                <run>/pages and takes the anchors from the site's section heading pattern (the first and last words of
                the section's text, made longer until each occurs once on the page and extract() accepts them). N+1 is
                left out when it has no verified cut-off (not published) or its page does not hold the section's
                heading (prove then tries the no-session rule). In test mode (STAGE5_TEST=1) STAGE5_TEST_PAGES=<dir>
                serves <dir>/<host>/<path>[__<query>] in place of the live page.
             c. anything else: one collector prompt per citation_key, <run>/collect/<key>.md, filled from
                templates/stage5-cited-law-collector-prompt.md (the key's earliest bill_date, the state's official
                hosts, the file it writes: <run>/located/<key>.json), and one row of <run>/collect/jobs.tsv
                (`collect-<key>  <prompt>  sonnet  WebSearch,WebFetch,Write`, the header wave.py reads). A state with
                no official hosts listed gets no job (`NO HOSTS`): prove writes its dead end.
           (a) and (b) write <run>/located/<key>@<bill_date>.json (the flat record prove reads) and print `LOCATED`; a
           failed (a) or (b) prints `NO STORE ACT|PATTERN FAILED <key>@<date>: <why>` and falls to (c).
           The runaway guard counts collector RUNS per key from wave.py's result files on disk (collector_runs):
           <run>/collect/wave/collect-<key>.result.json plus every .result.run<n>.json. For a key that needs a job: with
           GUARD_TRIES (2) runs on file it is a fault: no job, `GUARD <key>` on stderr, exit 3 at the end (every other
           key's records and jobs are still written); else a result on file is moved aside (.result.run<n>.json, with
           its .err; printed `RAN`) so the next wave runs the job again, and the job prints `run <runs+1> of 2`.
           --tries-file (default <run>/tries.json) only reports the counts: rewritten on each locate for every key of
           the needs file. Exit 0; 2 on a broken needs file; 3 on the guard.

prove      For each need of --needs (one per bill and citation_key; a repeated pair is proven once), in order:
             1. the store (--store, default this checkout's source store): a version of law/<scope-dir>/<key>.json that
                covers() the bill's date is REUSED and the bill joins cited_by.
             2. else the located record, <located>/<key, ':' to '-'>@<bill_date>.json, else <located>/<key>.json (the
                flat shape of _cited_proof.py; `{citation_key, none}` when a collector found nothing). The script
                fetches the page(s) itself into <research>/cited-law/raw/<scope-dir>/<key>@<date>.<sha8>.<ext> and
                proves the wording is from before bill_date (edition: bracket or the no-session rule over the LegiScan datasets at --ds; history;
                act). A proof writes or merges law/<scope-dir>/<key>.json.
             3. a ProofError or a `none` record appends one dead end to <store>/dead-ends.jsonl ({at, scope, topic_key
                (--topic), query_or_url "cited-law <key> for <bill> (<bill_date>): <reason>", result nothing, by
                "cited_law.py prove"}), unless one younger than 183 days for that key, bill and date is on file, in
                these cases: an empty bill_date; a record locate wrote itself (<key>@<date>.json, also one that is unreadable or
                for another key); a collector's record
                (<key>.json) with 2 collector runs on file (collector_runs, in --wave, default
                <dirname(located)>/collect/wave); no record at all, for a state with no official hosts or with 2 runs
                on file. Otherwise no dead end is written (final review I1+I2): a collector's `none` or refused record
                with fewer than 2 runs prints `RETRY <bill> <key>: <reason> (collector run <n> of 2)`, and the record is
                moved aside (<key>.json.run<n>) after all needs so locate writes the job again; no record and fewer
                than 2 runs prints `NOT LOOKED UP <bill> <key>` (never looked up: bill_readers.py prompts refuses it).
           Prints one line per need: `PROVEN <bill> <key> <kind>: <detail>`, `REUSED <bill> <key>`, `DEAD END <bill>
           <key>: <reason>` (plus ` (already on file)`), `RETRY ...` or `NOT LOOKED UP ...`. Exit 0; 4 when any RETRY or
           NOT LOOKED UP was printed (run locate, the wave and prove again); 2 on a broken input (a needs file without
           the header or with a row that does not parse, or a --located that is not a readable folder).
"""
import csv, datetime, glob, hashlib, json, os, re, sys
from urllib.parse import urlsplit
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from _args import opt, opts
import bill_table
import _cited_proof
import _door
from _cited_page import ALLOWED_HOSTS, ProofError, extract, fetch, host_ok, page_text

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
# Ohio's boilerplate after an amendment, "That existing sections 9.68 and 2923.12 of the Revised Code are hereby
# repealed.", repeals the old text the bill's own "amended to read" section replaces: no section is removed, so it is
# not a need (final review M4). "That section 9.68 of the Revised Code is hereby repealed" (no "existing") still is.
OH_EXISTING = re.compile(r'\bThat existing sections?\b(?:(?!\bof the (?:Ohio )?Revised Code)[^.;]|\.(?=\d))*?\bof the (?:Ohio )?Revised Code,?\s+(?:is|are)\s+hereby\s+repealed\.?', re.I)
# the unit a citation's lead names: "Subsection (3) of section 790.33", "Paragraph (b) of subsection (3) of section ..."
# (final review M1)
LEAD = re.compile(r'((?:\b(?:sub)?(?:section|paragraph|subparagraph|division|subdivision)\s+(?:\(\w{1,5}\))+\s+of\s+)+)$', re.I)
SESSION_LAW = re.compile(r'Oregon Laws \d{4}|Session Laws|Public Acts of \d{4}|Laws of \d{4}|Laws of [A-Z][a-z]+|Statutes of \d{4}|\b\d{4} c \d+ s \d+|\bP\.?L\.? \d{4}', re.I)
# a clause that only describes the cited section before its removal verb ("Section 97-37-31, ..., which creates the
# misdemeanor offense of ..., is repealed."): counted with the citation, not as new words (MS-HB-912-2023, 2026-12-15)
WHICH_MAX = 300      # a describing clause longer than this is new words (MS-HB-912-2023's is about 205; fix round 1, I1)
WHICH = re.compile(rf',\s*which\b[^\n]{{0,{WHICH_MAX}}}?,\s*(?=(?:is|are)\s+(?:hereby\s+)?repealed)')
# a verb that changes a unit rather than removing it: a citation it governs is not a need (fix round 1, I2)
AMEND = re.compile(r'\b(?:is|are)\s+(?:hereby\s+)?(?:further\s+)?amended\b(?!\s+by\s+deleting\b[^.]*?entirety)|\bto read:|'
                   r'\b(?:is|are)\s+(?:hereby\s+)?(?:created|reenacted|added|enacted)\b', re.I)
# a repeal date the bill states, the verb followed straight by a date: Utah's repeal-date lists (63I-1-2xx) reprint
# "Subsection 76-7-313(6), ..., is repealed July 1, 2027." (UT-SB-14-2025). Not a removal by the bill (Task 7 live run).
MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December'
SUNSET = re.compile(rf'(?:is|are)\s+(?:hereby\s+)?repealed,?\s+(?=(?:{MONTHS})\s+\d{{1,2}},?\s+\d{{4}})', re.I)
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
            lead = LEAD.search(text[:m.start()]) if len(items) == 1 else None
            if lead:   # "Subsection (3) of section 790.33, Florida Statutes, is repealed": the bill removes subsection (3)
                extra = re.sub(r'\s+', ' ', re.sub(r'\s+of\s*$', '', lead.group(1))).strip().lower()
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
    """[(start, end, removes, deletes, sunset)] of every removal or amending verb in text, in order."""
    v = [(m.start(), m.end(), not SUNSET.match(text, m.start()), bool(DELETE.match(text, m.start()) or DELETE.fullmatch(m.group(0))),
          bool(SUNSET.match(text, m.start()))) for m in REMOVE.finditer(text)]
    v += [(m.start(), m.end(), False, False, False) for m in AMEND.finditer(text)]
    return sorted(v)


def governing(vs, start, end):
    """The verb that governs a citation at [start, end): the first after it, else the last before it ("is repealed: 237.115")."""
    after = [x for x in vs if x[0] >= end]
    if after: return after[0]
    before = [x for x in vs if x[1] <= start]
    return before[-1] if before else None


def own_words(text):
    """text without the bill's own sunsets (SELF) and Ohio's "That existing sections ... are hereby repealed" (OH_EXISTING)."""
    return OH_EXISTING.sub('', SELF.sub('', text))


def scan(bill, state, operative_text):
    """[(needs, [(tag, text)], hit, section text)] for each section of the bill; tag UNPARSED, UNPARSED-LONG, SUNSET or
    OHIO-EXISTING.
    A section with needs can carry tags too: a session law beside a parsed citation (UNPARSED), or a citation in it
    whose verb is a repeal date the bill states (SUNSET; final review T7: never a silent skip)."""
    txt = (operative_text or '').strip()
    parts = [x.strip() for x in SPLIT.split(txt) if x.strip()] or [txt]
    out = []
    for part in parts:
        label, body = head_body(part)
        rest = own_words(part)
        if not REMOVE.search(rest): out.append(([], [], False, part)); continue
        body_t = own_words(body)
        cites, base, from_label = citations(state, body_t), body_t, False
        if not cites: cites, from_label = citations(state, label), True
        if not cites:
            un = ('UNPARSED', part) if len(part) < MAX_UNPARSED else ('UNPARSED-LONG', one_line(part)[:LONG_CHARS])
            out.append(([], [un], False, part)); continue
        if from_label: gaps = [body_t]
        else:
            spans = sorted([(c[0], c[1]) for c in cites] + [(m.start(), m.end()) for m in WHICH.finditer(base)])
            ends = [0] + [e for _, e in spans]; starts = [s for s, _ in spans] + [len(base)]
            gaps = [base[a:b] for a, b in zip(ends, starts) if b > a]
        if any(len(g.strip()) >= MAX_GAP for g in gaps): out.append(([], [], False, part)); continue
        vs = verbs(rest) if from_label else verbs(base)   # a label's citation: the section's own verb (": repealed")
        needs, sunset = [], False
        for start, end, key, raw, extra, suf in cites:
            g = vs[0] if from_label and vs else governing(vs, start, end)
            if g and g[4]: sunset = True                # a repeal date the bill states: printed SUNSET below
            if not g or not g[2]: continue          # governed by an amending verb: the section changes it, not removes it
            act = extra == 'act'
            needs.append(dict(bill=bill, citation_key=key, citation=raw, unit=unit_of(body_t, '' if act else extra, suf, act),
                              kind='act-repeal' if act else ('delete-entire' if g[3] else 'repeal')))
        if not needs: out.append(([], [('SUNSET' if SUNSET.search(base) else 'UNPARSED', part)], False, part)); continue
        other = SESSION_LAW.search(AS_AMENDED.sub('', body_t))
        out.append((needs, ([('UNPARSED', part)] if other else []) + ([('SUNSET', part)] if sunset else []), True, part))
    # final review N4: Ohio's "That existing section(s) ... is (are) hereby repealed" is not a need, but never dropped
    # silently: each one is tagged OHIO-EXISTING (its first AUDIT_CHARS characters), on any section (one entry per part)
    return [(ns, tags + [('OHIO-EXISTING', one_line(m.group(0))[:AUDIT_CHARS]) for m in OH_EXISTING.finditer(part)], hit, part)
            for ns, tags, hit, part in out]


MARK_RUN = re.compile(r'\[-.*?-\]|\{\+.*?\+\}', re.S)   # bill_readers' one legend: [-struck-], {+added+}
REFERENCE_KINDS = ('struck-reference', 'added-reference')
REF_WINDOW = 120     # characters read either side of a marked run, so a citation split by the mark still parses


def _unmark(s): return re.sub(r'\[-|-\]|\{\+|\+\}', ' ', s)   # a space, so "Statutes-]{+s. 790.0655" keeps two words


def marked_refs(bill, state, marked):
    """[need] for each citation a change mark in the bill's marked whole copy strikes or adds (W1 C2, 2026-12-18): a
    run of [-struck-] or {+added+} words that holds or touches a citation, with under MAX_GAP characters of its own
    words outside the citations (a changed cross-reference, not a whole new section that happens to cite law). The fill
    dropped the marks from operative_text in 12 states, so "as provided in [-s. 790.33-]" read as a live reference.
    kind struck-reference | added-reference; the readers need the cited wording from before the bill to read the change.
    Read by the same per-state grammar as scan(): a bare "s. 790.06" with no code name is not read."""
    out = []
    for m in MARK_RUN.finditer(marked or ''):
        inner = m.group(0)[2:-2]
        pre = _unmark((marked or '')[max(0, m.start() - REF_WINDOW):m.start()]); post = _unmark((marked or '')[m.end():m.end() + REF_WINDOW])
        text, s0, e0 = pre + ' ' + inner + ' ' + post, len(pre) + 1, len(pre) + 1 + len(inner)
        cites = [c for c in citations(state, text) if c[0] < e0 and c[1] > s0]
        if not cites: continue
        own = ''.join(ch for i, ch in enumerate(text[s0:e0], s0) if not any(a <= i < b for a, b, *_ in cites))
        if len(own.strip()) >= MAX_GAP: continue
        kind = 'struck-reference' if m.group(0).startswith('[-') else 'added-reference'
        for a, b, key, raw, extra, suf in cites:
            out.append(dict(bill=bill, citation_key=key, citation=raw, unit=unit_of('', extra, suf, extra == 'act'), kind=kind))
    return out


def find_needs(bill_id, operative_text, state=None, tagged=False, marked=None):
    """(needs, unparsed section texts) of one bill; a Need is dict(bill, scope, citation_key, citation, unit, kind,
    bill_date), bill_date left None (filled by bill_date()). tagged: the unparsed come as (UNPARSED|UNPARSED-LONG|SUNSET|
    OHIO-EXISTING, text). marked: the bill's own marked whole copy (marked_copy), read for struck or added
    cross-references (marked_refs); a key already needed from the operative text is not added again."""
    state = (state or bill_id.split('-')[0]).lower()
    scope = 'federal' if state == 'us' else f'state:{state}'
    needs, seen, unparsed = [], set(), []
    for ns, un, _, _ in scan(bill_id, state, operative_text):
        for n in ns:
            k = (n['citation_key'], n['unit'], n['kind'])
            if k in seen: continue
            seen.add(k); needs.append({**n, 'scope': scope, 'bill_date': None})
        for u in un: unparsed.append(u if tagged else u[1])
    keys = {n['citation_key'] for n in needs}
    for n in marked_refs(bill_id, state, marked) if marked else []:
        if n['citation_key'] in keys: continue
        keys.add(n['citation_key']); needs.append({**n, 'scope': scope, 'bill_date': None})
    return needs, unparsed


def marked_copy(inst, bill_id, saved_root=None):
    """The bill's own saved whole copy with its change marks (bill_readers.full_copy), or None: no copy, a copy filed
    under another bill, or one with no marks."""
    import bill_readers
    whole, _, label = bill_readers.full_copy(inst, bill_id, saved_root)
    return whole if whole and not label and bill_readers.change_runs(whole) else None


ID = re.compile(r'([A-Z]{2})-([A-Z]+)-(\d+)-(\d{4})(?:-S(\d+))?$')
DATE = re.compile(r'\d{4}-\d{2}-\d{2}$')


def real_date(s):
    """True for a calendar date YYYY-MM-DD. LegiScan writes "0000-00-00" for a text with no date (every Kentucky text):
    that is no date, never a bill's date (Task 7 live run, 2026-12-15)."""
    s = str(s or '').strip()
    if not DATE.match(s): return False
    try: datetime.date.fromisoformat(s); return True
    except ValueError: return False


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
    if m and ds_root and (os.path.lexists(ds_root) or _door.homes(ds_root)):   # a topic with no ds folder has only --dates
        XX, typ, n = m.group(1), m.group(2), m.group(3)
        got, hist = [], []
        for f in _door.files(ds_root, XX, XX, '*', 'bill', f'{typ}*{n}.json'):
            try: b = json.load(open(f))['bill']
            except (OSError, ValueError, KeyError): continue
            if dataset_iid(b, XX) != bill_id: continue
            texts = b.get('texts') or []
            dated = [t['date'] for t in texts if real_date(t.get('date'))]
            got += dated
            if not dated and len(texts) == 1:
                hist += [str(h.get('date')) for h in b.get('history') or [] if real_date(h.get('date'))]
        if got: return min(got), 'texts'
        if hist: return min(hist), 'history-first-action'
    if dates_tsv and os.path.exists(dates_tsv):
        for r in csv.DictReader(open(dates_tsv), delimiter='\t'):
            if (r.get('bill') or '').strip() == bill_id and real_date(r.get('date')): return r['date'].strip(), '--dates'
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
    rows, n_un, n_nodate, n_oh = [], 0, 0, 0
    for b in chosen:
        if b not in paths: print(f'NO INSTRUMENT {b}', file=sys.stderr); continue
        inst = json.load(open(paths[b])); text = inst.get('operative_text') or ''
        marked = marked_copy(inst, b, opt('--saved-root')) if '--refs' in sys.argv else None
        if audit:
            for ns, un, hit, part in scan(b, st, text):
                print(f"{'HIT' if hit else 'MISS'} {b} {one_line(part)[:AUDIT_CHARS]}")
                for tag, u in un:
                    if tag == 'OHIO-EXISTING': print(f'{tag} {b} {u}')
        needs, unparsed = find_needs(b, text, st, tagged=True, marked=marked)
        for tag, u in unparsed:
            print(f'{tag} {b} {one_line(u)}', file=sys.stderr)
            if tag == 'OHIO-EXISTING': n_oh += 1
            else: n_un += 1
        if not needs: continue
        d, src = bill_date_source(b, ds, dates)
        if d: print(f'DATE {b} {d} {src}', file=sys.stderr)
        else: print(f'NO DATE {b}', file=sys.stderr); n_nodate += 1
        for n in needs: rows.append({**n, 'bill_date': d or ''})
    with open(out, 'w') as fh:
        fh.write('\t'.join(COLS) + '\n')
        for r in rows: fh.write('\t'.join(one_line(str(r[c])) for c in COLS) + '\n')
    print(f'cited_law needs: {len(chosen)} bills scanned, {len({r["bill"] for r in rows})} with needs, {len(rows)} needs, '
          f'{len({r["citation_key"] for r in rows})} citation keys, {n_un} unparsed, {n_oh} Ohio existing-section repeals, {n_nodate} without a date -> {out}', file=sys.stderr)


PROVE_USAGE = ('cited_law.py prove --needs <needs.tsv> --located <dir> --research <root> [--store <dir>] [--ds <dir>] [--topic <key>] '
               '[--wave <dir>]')


def load_needs(needs_f, cmd):
    """The rows of a needs file, or exit 2: an unreadable file, a header that is not COLS, a row that does not parse."""
    try:
        rows = list(csv.DictReader(open(needs_f), delimiter='\t'))
        head = open(needs_f).readline().rstrip('\n').split('\t')
    except OSError as e: print(f'cited_law {cmd}: cannot read {needs_f}: {e}', file=sys.stderr); sys.exit(2)
    if head != COLS: print(f'cited_law {cmd}: {needs_f} is not a needs file (header {head}, want {COLS})', file=sys.stderr); sys.exit(2)
    bad = [i + 2 for i, r in enumerate(rows) if None in r or any(r.get(c) is None for c in COLS) or not (r['bill'] or '').strip()
           or not (r['citation_key'] or '').strip() or not (r['scope'] or '').strip()]
    if bad: print(f'cited_law {cmd}: {needs_f} does not parse at line(s) {bad[:10]} (want {len(COLS)} tab-separated fields)', file=sys.stderr); sys.exit(2)
    return rows


def located_record(located, key, bill_date):
    """(record, file name) for key: <key>@<bill_date>.json first (a record locate wrote itself for that bill's date: the
    store's act or the edition pattern), then <key>.json (a collector's); (None, None) when neither exists. A file that
    is not a JSON object for this key raises ProofError."""
    base = key.replace(':', '-')
    for name in ([f'{base}@{bill_date}.json'] if bill_date else []) + [f'{base}.json']:
        p = os.path.join(located, name)
        if not os.path.exists(p): continue
        try: rec = json.load(open(p))
        except (OSError, ValueError) as e: raise _cited_proof.ProofError(f'the located record {name} is unreadable: {e}')
        if not isinstance(rec, dict) or rec.get('citation_key') != key:
            raise _cited_proof.ProofError(f'the located record {name} is not for {key}')
        return rec, name
    return None, None


def prove_cmd():
    needs_f = opt('--needs', required=True, usage=PROVE_USAGE); located = opt('--located', required=True, usage=PROVE_USAGE)
    research = opt('--research', required=True, usage=PROVE_USAGE)
    store, ds, topic = opt('--store', bill_table.STORE), opt('--ds'), opt('--topic')
    wave_dir = opt('--wave') or os.path.join(os.path.dirname(os.path.abspath(located)), 'collect', 'wave')
    rows = load_needs(needs_f, 'prove')
    if not os.path.isdir(located) or not os.access(located, os.R_OK | os.X_OK):
        print(f'cited_law prove: --located {located} is not a readable folder', file=sys.stderr); sys.exit(2)
    seen, n, retry = set(), {'PROVEN': 0, 'REUSED': 0, 'DEAD END': 0, 'RETRY': 0, 'NOT LOOKED UP': 0}, {}
    recs = {}   # final review I1+I2: each key's record is read once
    for r in rows:
        bill, scope, key, d = r['bill'].strip(), r['scope'].strip(), r['citation_key'].strip(), (r['bill_date'] or '').strip()
        if (bill, key) in seen: continue
        seen.add((bill, key))
        law = _cited_proof.load_law(store, scope, key)
        if d and law and any(_cited_proof.covers(v, d) for v in law['versions']):
            _cited_proof.add_cited_by(store, scope, key, bill); print(f'REUSED {bill} {key}'); n['REUSED'] += 1; continue
        runs, name = collector_runs(wave_dir, key), None
        try:
            if not d: raise _cited_proof.ProofError('no bill_date (from a structured field only): cannot be proven')
            if (key, d) not in recs:
                try: recs[(key, d)] = located_record(located, key, d) + (None,)
                except _cited_proof.ProofError as e:
                    # final review N2: the file that raised is named, so a bad dated record (<key>@<date>.json, written by
                    # locate itself) is a dead end like any failed dated record, never a RETRY that nothing moves aside
                    dated = f"{key.replace(':', '-')}@{d}.json"
                    recs[(key, d)] = (None, dated if os.path.exists(os.path.join(located, dated)) else f"{key.replace(':', '-')}.json", e)
            loc, name, bad = recs[(key, d)]
            if bad: raise bad
            if loc is None:
                # final review I1+I2: a need never looked up is not a dead end (spec anti-goal: no silent skip)
                if not ALLOWED_HOSTS.get(key.split(':')[0]):
                    raise _cited_proof.ProofError(f'no official hosts are listed for {key.split(":")[0]} (_cited_page.ALLOWED_HOSTS): nothing can be looked up')
                if runs < GUARD_TRIES:
                    print(f'NOT LOOKED UP {bill} {key}: no located record and {runs} collector run(s) on file ({wave_dir}): run locate and the wave')
                    n['NOT LOOKED UP'] += 1; continue
                raise _cited_proof.ProofError(f'no located record after {runs} collector runs')
            if 'none' in loc: raise _cited_proof.ProofError(f'the collector found nothing: {one_line(str(loc["none"]))}')
            v = _cited_proof.prove(loc, d, os.path.join(research, 'cited-law', 'raw', scope.replace(':', '-')), ds)
        except _cited_proof.ProofError as e:
            reason = one_line(str(e))
            if name and '@' not in name and runs < GUARD_TRIES:
                # a collector's record (undated <key>.json) that is `none` or refused, with its second try left
                print(f'RETRY {bill} {key}: {reason} (collector run {runs} of {GUARD_TRIES})')
                retry[key] = runs; n['RETRY'] += 1; continue
            got = _cited_proof.append_dead_end(store, scope, key, bill, d, reason, topic)
            print(f'DEAD END {bill} {key}: {reason}' + (' (already on file)' if got == 'already on file' else '')); n['DEAD END'] += 1
            bp = os.path.join(located, name) if name and '@' in name and (key, d) in recs and recs[(key, d)][2] else None
            if bp and os.path.exists(bp):
                # N2 follow-up: a bad dated record left in place would read ON FILE to locate after the dead end expires
                to = bp + '.bad'
                while os.path.exists(to): to += '.again'
                os.replace(bp, to); print(f'MOVED ASIDE {key}: {os.path.basename(to)} (locate writes a fresh record once the dead end expires)')
            continue
        _cited_proof.upsert_law(store, scope, key, r['citation'].strip(), v, bill)
        print(f"PROVEN {bill} {key} {v['proof']['kind']}: {v['proof']['detail']}"); n['PROVEN'] += 1
    for key, k in sorted(retry.items()):   # so locate writes the key's job again, for its second run
        p = os.path.join(located, f"{key.replace(':', '-')}.json")
        if os.path.exists(p):
            to = f'{p}.run{k}'
            while os.path.exists(to): to += '.again'
            os.replace(p, to); print(f'MOVED ASIDE {key}: {os.path.basename(to)} (its second collector run comes next)')
    print(f"cited_law prove: {len(seen)} needs, {n['PROVEN']} proven, {n['REUSED']} reused, {n['DEAD END']} dead ends, {n['RETRY']} to retry, "
          f"{n['NOT LOOKED UP']} not looked up -> {store}", file=sys.stderr)
    if n['RETRY'] or n['NOT LOOKED UP']:
        print('cited_law prove: run locate, the wave and prove again (exit 4): bill_readers.py prompts refuses these needs until then', file=sys.stderr)
        sys.exit(4)


LOCATE_USAGE = ('cited_law.py locate --needs <needs.tsv> --out <run dir> [--store <dir>] [--tries-file <file>] [--saved-root <dir>] '
                '[--worktree <dir>]')
GUARD_TRIES = 2          # collector jobs per citation key across re-runs; one more is a fault (spec "Where it runs", Spend)
COLLECT_MODEL, COLLECT_TOOLS = 'sonnet', 'WebSearch,WebFetch,Write'
COLLECT_TEMPLATE = 'stage5-cited-law-collector-prompt.md'
JOB_COLS = ['name', 'prompt_file', 'model', 'tools']   # wave.py's jobs.tsv header
SAVED_ROOT = os.path.expanduser('~/Documents/GitHub')   # a saved_copy path is relative to it (as bill_readers.SAVED_ROOT)
EDITION_SITES = _cited_proof.EDITION_SITES   # the dated-edition sites (fl, mn, us; or listed, not used): in _cited_proof, which prove checks against
ACT_KEY = re.compile(r'^([a-z]{2}):act-(\d+)-(\d{4})$')
ACT_LINE = re.compile(r'\b(?:Ratified|Approved)\s+the\s+\d{1,2}(?:st|nd|rd|th)?\s+day\s+of\s+[A-Z][a-z]+,?\s+\d{4}\.')
ANCHOR_WORDS = (8, 12, 16, 24, 32)   # anchor lengths tried, shortest first, until each occurs once on the page


def _anchors(text, num, words, cap):
    """(start_words, end_words): the first and last words of a section's text, made longer until extract() accepts them
    on the page text (each once, in order, the cited number in the heading). ProofError when no length works."""
    why = 'the section has no words'
    for w in ANCHOR_WORDS:
        w = min(w, max(1, len(words) // 2))
        sw, ew = ' '.join(words[:w]), ' '.join(words[-w:])
        try: extract(text, num, sw, ew, cap); return sw, ew
        except ProofError as e: why = str(e)
    raise ProofError(f'no anchors found: {why}')


def act_from_store(store, scope, key, saved_root):
    """(located act record, None) for an Act N of YYYY the store holds as an enrolled instrument with a saved copy (spec
    step 2a), or (None, why not)."""
    m = ACT_KEY.match(key)
    if not m: return None, f'{key} is not an act key'
    state, n, year = m.groups()
    names = re.compile(rf'\bAct\s+(?:No\.?\s*)?{n}\b', re.I)
    cands = []
    for f in sorted(glob.glob(os.path.join(store, 'instruments', scope.replace(':', '-'), '*.json'))):
        try: inst = json.load(open(f))
        except (OSError, ValueError): continue
        title = inst.get('title') or ''
        if inst.get('version') != 'enrolled' or not names.search(title): continue
        if not (str(inst.get('id') or '').endswith('-' + year) or re.search(rf'\bof {year}\b', title)): continue
        cands.append(inst)
    if not cands: return None, f'no enrolled instrument in the store names Act {n} of {year}'
    if len(cands) > 1: return None, f'{len(cands)} enrolled instruments name Act {n} of {year} ({", ".join(i["id"] for i in cands)}): which is the act is not known'
    inst = cands[0]; sc = (inst.get('provenance') or {}).get('saved_copy') or {}
    rel = sc.get('path')
    if not rel: return None, f'{inst["id"]} has no saved copy'
    path = rel if os.path.isabs(rel) else os.path.join(saved_root, rel)
    if not os.path.exists(path): return None, f'the saved copy of {inst["id"]} is not on this machine ({rel})'
    if hashlib.sha256(open(path, 'rb').read()).hexdigest() != sc.get('sha256'): return None, f'the saved copy of {inst["id"]} does not match its sha256 on record'
    urls = [u for u in inst.get('urls') or [] if host_ok(state, u)]
    if not urls: return None, f'{inst["id"]} has no URL on the {state} list of official hosts'
    try: text = page_text(path)[0]
    except ProofError as e: return None, str(e)
    a, ends = re.search(r'\bAN ACT\b', text), list(ACT_LINE.finditer(text))
    if not a or not ends or ends[-1].start() < a.start(): return None, f'the saved copy of {inst["id"]} has no "AN ACT" title before a "Ratified|Approved the ... day of ..." line'
    dates = sorted(d for x in ends for d in _cited_proof.full_dates(x.group(0)))
    if not dates or dates[-1][:4] != year: return None, f'the act\'s dates {dates} are not in {year}'
    ew = ends[-1].group(0)
    for w in ANCHOR_WORDS:
        sw = ' '.join(text[a.start():].split(' ')[:w])
        try: extract(text, n, sw, ew, _cited_proof.ACT_CAP); break
        except ProofError as e: why = str(e)
    else: return None, f'the saved copy of {inst["id"]}: {why}'
    return {'citation_key': key, 'kind': 'act', 'url': urls[0], 'start_words': sw, 'end_words': ew, 'act_date': dates[-1]}, None


def _edition_page(url, pages, name, state):
    """(raw HTML, page text) of an edition page fetched into pages. In test mode (STAGE5_TEST=1) STAGE5_TEST_PAGES=<dir>
    serves <dir>/<host>/<path>[__<query>] in place of the live page, with the real URL as the effective URL (so the host
    check still runs)."""
    root = os.environ.get('STAGE5_TEST_PAGES') if os.environ.get('STAGE5_TEST') == '1' else None
    if not root: path = fetch(url, pages, name, state)[0]
    else:
        u = urlsplit(url)
        local = os.path.join(root, u.hostname or '', u.path.lstrip('/')) + ('__' + re.sub(r'[^\w.=-]', '_', u.query) if u.query else '')
        old = os.environ.get('STAGE5_TEST_EFFECTIVE'); os.environ['STAGE5_TEST_EFFECTIVE'] = url
        try: path = fetch('file://' + local, pages, name, state)[0]
        finally:
            if old is None: os.environ.pop('STAGE5_TEST_EFFECTIVE', None)
            else: os.environ['STAGE5_TEST_EFFECTIVE'] = old
    return open(path, 'rb').read().decode('utf-8', 'replace'), page_text(path)[0]


_section_words = _cited_proof.section_words   # the site's section pattern; prove checks the anchors against it too (final review I3)


def edition_from_pattern(key, bill_date, pages):
    """(located edition record, note) from the fixed URL pattern of an EDITION_SITES state (spec step 2b), or (None, why)."""
    state, rest = key.split(':', 1); site = _cited_proof.EDITION_SITES[state]
    if not site.get('start'): return None, site.get('why_none') or f'no section pattern for {state}'
    num, base = _cited_proof.section_number(key), key.replace(':', '-')
    N = next((y for y in range(int(bill_date[:4]), int(bill_date[:4]) - 4, -1) if (site['cutoff'](y) or '9') < bill_date), None)
    if N is None: return None, f'no {state} edition with a verified cut-off before {bill_date} (EDITION_SITES)'
    url = site['url'](N, rest)
    try:
        raw, text = _edition_page(url, pages, f'{base}@{N}.html', state)
        sw, ew = _anchors(text, num, _section_words(raw, num, site), _cited_proof.SECTION_CAP)
    except ProofError as e: return None, f'edition {N} ({url}): {e}'
    rec = {'citation_key': key, 'kind': 'edition', 'url': url, 'start_words': sw, 'end_words': ew, 'cutoff': site['cutoff'](N)}
    c2, url2 = site['cutoff'](N + 1), site['url'](N + 1, rest)
    if not c2: return rec, f'edition {N + 1} left out: no verified cut-off (not published)'
    try:
        raw2, _ = _edition_page(url2, pages, f'{base}@{N + 1}.html', state)
        if not re.search(site['start'](num), raw2): raise ProofError(f'the page has no section heading for {num}')
    except ProofError as e: return rec, f'edition {N + 1} left out ({url2}): {e}'
    rec.update(url2=url2, cutoff2=c2)
    return rec, None


def locate_cmd():
    import stage5_prompts as sp
    needs_f = opt('--needs', required=True, usage=LOCATE_USAGE)
    R = os.path.abspath(opt('--out', required=True, usage=LOCATE_USAGE))
    store, saved_root = opt('--store', bill_table.STORE), opt('--saved-root', SAVED_ROOT)
    located, collect, pages = (os.path.join(R, d) for d in ('located', 'collect', 'pages'))
    tries_f = opt('--tries-file') or os.path.join(R, 'tries.json')
    rows = load_needs(needs_f, 'locate')
    records, jobs, seen, done = {}, {}, set(), set()
    for r in rows:
        bill, scope, key, d, kind = (r[c].strip() for c in ('bill', 'scope', 'citation_key', 'bill_date', 'kind'))
        if (bill, key) in seen: continue
        seen.add((bill, key)); state, base = key.split(':')[0], key.replace(':', '-')
        if not d: print(f'NO DATE {bill} {key}: prove writes its dead end'); continue
        law = _cited_proof.load_law(store, scope, key)
        if law and any(_cited_proof.covers(v, d) for v in law['versions']): print(f'COVERED {bill} {key}'); continue
        at = _cited_proof.recent_dead_end(store, key, bill, d)
        if at: print(f'DEAD END ON FILE {bill} {key} ({at})'); continue
        if any(os.path.exists(os.path.join(located, n)) for n in (f'{base}@{d}.json', f'{base}.json')): print(f'ON FILE {key}@{d}'); continue
        if (key, d) in done: continue
        done.add((key, d))
        rec, why, how = None, None, ''
        if kind == 'act-repeal': rec, why = act_from_store(store, scope, key, saved_root); how = 'NO STORE ACT'
        elif state in _cited_proof.EDITION_SITES: rec, why = edition_from_pattern(key, d, pages); how = 'PATTERN FAILED'
        if rec:
            records[f'{base}@{d}.json'] = rec
            print(f"LOCATED {key}@{d} {rec['kind']}: {rec['url']}" + (f" and {rec['url2']}" if rec.get('url2') else '') + (f' ({why})' if why else ''))
            continue
        if why: print(f'{how} {key}@{d}: {one_line(why)}')
        if not ALLOWED_HOSTS.get(state): print(f'NO HOSTS {key}: no official hosts are listed for {state} (_cited_page.ALLOWED_HOSTS): prove writes its dead end'); continue
        j = jobs.setdefault(key, {'scope': scope, 'citation': r['citation'].strip(), 'dates': set()}); j['dates'].add(d)
    # The guard counts collector RUNS from wave.py's result files on disk (final review I1+I2): collector_runs() counts
    # <run>/collect/wave/collect-<key>.result.json and every .result.run<n>.json moved aside before. tries.json only
    # reports those counts. A key that still needs a job after GUARD_TRIES runs is a fault. Otherwise a result on file
    # is moved aside (with its .err) so the next wave runs the job again: wave.py skips a job whose result shows success.
    wave_dir = os.path.join(collect, 'wave')
    runs = {k: collector_runs(wave_dir, k) for k in jobs}
    over = sorted(k for k in jobs if runs[k] >= GUARD_TRIES)
    for k in over: del jobs[k]
    for key in sorted(jobs):
        stem = os.path.join(wave_dir, f"collect-{key.replace(':', '-')}")
        if os.path.exists(f'{stem}.result.json'):
            n = runs[key]
            while os.path.exists(f'{stem}.result.run{n}.json'): n += 1
            os.replace(f'{stem}.result.json', f'{stem}.result.run{n}.json')
            if os.path.exists(f'{stem}.err'): os.replace(f'{stem}.err', f'{stem}.err.run{n}')
            print(f'RAN {key}: collector run {runs[key]} of {GUARD_TRIES} is on file and left no located record; its result is moved aside '
                  f'({os.path.basename(stem)}.result.run{n}.json) so the wave runs the job again')
    os.makedirs(located, exist_ok=True); os.makedirs(collect, exist_ok=True)
    for name, rec in records.items(): _cited_proof._write(os.path.join(located, name), rec)
    T = sp.template(sp.worktree(), COLLECT_TEMPLATE) if jobs else ''
    lines = ['\t'.join(JOB_COLS)]
    for key, j in sorted(jobs.items()):
        state, base = key.split(':')[0], key.replace(':', '-')
        prompt = os.path.join(collect, f'{base}.md')
        open(prompt, 'w').write(sp.fill(T, {'KEY': key, 'CITATION': j['citation'], 'STATE': f'{state.upper()} ({j["scope"]})',
                                            'BILL_DATE': min(j['dates']), 'HOSTS': ', '.join(ALLOWED_HOSTS[state]),
                                            'OUT': os.path.join(located, f'{base}.json')}, COLLECT_TEMPLATE))
        lines.append('\t'.join([f'collect-{base}', prompt, COLLECT_MODEL, COLLECT_TOOLS]))
        print(f'COLLECT {key}: {prompt} (run {runs[key] + 1} of {GUARD_TRIES})')
    jobs_f = os.path.join(collect, 'jobs.tsv')
    open(jobs_f, 'w').write('\n'.join(lines) + '\n')
    # report only: the guard reads the result files, never this. Final review N5: rewritten on each locate for every
    # key of the needs file, from the result files on disk, so a key that got no job this round is not left stale.
    if jobs:
        print(f'NEXT python3 -I scripts/stage5/wave.py {jobs_f} --out {wave_dir} --add-dir {located}, then cited_law.py prove, then '
              f'locate again: repeat until locate writes no jobs (two rounds at most).')
    print(f'cited_law locate: {len(seen)} needs, {len(records)} located records, {len(jobs)} collector jobs, {len(over)} guarded -> {R}', file=sys.stderr)
    for k in over:
        print(f'GUARD {k}: {runs[k]} collector runs are on file for it ({wave_dir}) and it still has no located record, proof or dead '
              f'end. A fault, not a search to repeat: no job written for it, nothing spent on it.', file=sys.stderr)
    # the report-only write comes after the GUARD lines, so an unwritable --tries-file never hides the fault message
    try: _cited_proof._write(tries_f, {k: collector_runs(wave_dir, k) for k in sorted({r['citation_key'].strip() for r in rows})})
    except OSError as e: print(f'cited_law locate: WARNING: {tries_f} was not written (report only): {e}', file=sys.stderr)
    if over: sys.exit(3)


def collector_runs(wave_dir, key):
    """The collector runs on file for key (final review I1+I2): wave.py's result for its job,
    <wave_dir>/collect-<key>.result.json, plus each .result.run<n>.json locate moved aside. Read by locate (the guard)
    and prove (whether a failed collector record gets its second try)."""
    stem = os.path.join(wave_dir, f"collect-{key.replace(':', '-')}")
    return int(os.path.exists(f'{stem}.result.json')) + len(glob.glob(glob.escape(stem) + '.result.run*.json'))


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'needs': needs_cmd()
    elif cmd == 'prove': prove_cmd()
    elif cmd == 'locate': locate_cmd()
    else: print(f'usage: {USAGE}\n       {LOCATE_USAGE}\n       {PROVE_USAGE}', file=sys.stderr); sys.exit(2)
