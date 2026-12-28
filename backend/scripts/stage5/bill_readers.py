"""The two bill readers (stance-skills project 2, spec 2026-12-12 §7): a flagged bill the rulings do not settle is read
by two separate Opus agents instead of stopping the run for Chris (stop 1). They must agree; a split goes on his list
(waiting.py, kind bill-split) and the bill stays flagged, so its people stay out of the record script.

usage: python3 -I scripts/stage5/bill_readers.py prompts   --profile <json> --table <bill-table-xx.json> --out <dir>
                                                           [--store <dir>] [--state xx] [--worktree <dir>]
                                                           [--ds <dir>] [--dates <tsv>] [--with-record]
                                                           [--leave-out <bill> [--hide-whole --twins <json>]]
       python3 -I scripts/stage5/bill_readers.py calibrate --truth <tsv> --dir <dir> (--profile <json> | --rungs <n>)

prompts    for every bill still flagged in the table, writes <out>/<bill>/reader-1.md and reader-2.md from
           templates/stage5-bill-reader-prompt.md, and <out>/jobs.tsv (also printed on stdout) for wave.py: two
           separate jobs per bill, model opus, tool Write only (a reader can open nothing but its prompt). Run it after
           card A step A5 has settled the flags the rulings in coder-rulings.md settle (`bill_table.py settle`), so
           what is still flagged is what the rulings do not settle. Run the wave with `--add-dir <out>`.
           Each prompt holds the ladder (<stage5>/coder-config.json), the coder sheet's {all} sections and the unit's
           own ({state:xx}, or {federal} for us), the bill's id and title, its official long title from the head of its
           saved copy (official_title, D47 2026-12-20; "(not found ...)" when there is none), the earliest act on file (act_date,
           D61 2026-12-21: a vote, sponsorship, signature or veto in the store's findings or a roll call in the instrument, a
           prime sponsor's sponsorship dated by the bill's filing from --ds/--dates; then the days with votes; "(no dated act
           on file)" when there is none), its operative text (or the saved summary,
           said as such), the saved copy of the whole bill (provenance.saved_copy, relative to --saved-root, default
           ~/Documents/GitHub; one legend for every source, struck words as [-...-] and added words as {+...+} (W1
           2026-12-18): HTML marks and California's blue italics; a PDF's drawn marks from <pdf>.marks.json (pdf_marks,
           pdf-change-marks.ts, 2026-12-16); a .txt copy's own marks (Mississippi's [+...+] read as {+...+}); a copy
           that marks changes in its own printed style (Maryland/Colorado CAPITALS and [brackets]) passed through
           unchanged, its legend quoted at the top and the note saying no marks were added (own_legend, D27); a copy with
           no marks gives way to a marked saved copy of the same bill (marked_sibling), and the note says which; a copy
           with none anywhere is said to show none; a copy over FULL_MAX shows each section that repeats an earlier one as its
           differences (collapse_repeats, 2026-12-16; never one with a mark of its own), then is cut keeping its marked
           lines and every repeal clause (_cut_keeping_marks; repeal clauses the marks cut left out are shown on a budget of
           their own, PROTECT_MAX, the note says how many and how long, and a clause with no room is named in its gap line:
           D47 2026-12-20). Reach gates: marks_reach.py (marks), cut_reach.py (repeal clauses and the official title); a file named for another state's bill is refused with a STORE
           FAULT, one named for another bill of the same state is shown with a label and a STORE NOTE), and one fixed
           line for why it was sent: "The bill table found no readable operative text."
           (a summary-only or empty text) or "The bill table could not place this bill on the ladder." Never the flag's
           own words: on real flags the author's answer survived any redaction (fix round 1, 149 of 377 rows).
           A flag about a vote on an earlier version (the row has per_vote, or the flag says "earlier version",
           "earlier text", "amended version" or "per_vote") is out of the readers' scope: no prompt, printed as
           "left for the runner: <bill>". Blindness: it never holds a person, the other reader's answer, or the table
           author's guess. People: every id and name in <stage5>/roster.tsv and <stage5>/batches/*-roster.tsv, and
           every name or id in the bill's own record (votes, sponsors), is replaced by "[a person]"; surnames too, in
           the rulings. The author's guess: `why`, `rung`, `deciding_words` and the flag are never put in, and
           in the rulings the bill being read is never named: its row key, or "SB 915" / "SB-915" / "SB915" /
           "S.B. 915" / "S 915", becomes "[a bill]" (one token for every bill), and the rest of the line stays (fix
           rounds 2 and 3: a sheet can hold an earlier answer on that very bill, and a general rule can list it as
           an example). The prompt is then checked: an id, a full name or the row's `why` still in it is exit 2, and nothing is
           written. No roster: exit 2 (the scrub would be blind). A bill with no instrument file: exit 2. A prompt
           over 400,000 bytes (the wave passes it on the command line) is skipped with a warning: that bill stays
           flagged, and `settle` reports it.
           The law the bill repeals or deletes (cited-law spec 2026-12-15, step 5): cited_block() finds the bill's needs
           (cited_law.find_needs) and its date (cited_law.bill_date, from --ds then --dates, as `cited_law.py needs`).
           Each need shows the store's version (<store>/law/<scope>/<key>.json) that _cited_proof.covers() that date:
           "<citation>[, <unit>] — <proof detail>, before this bill (<date>).", its Source URL and its whole wording
           (for a deleted subsection, the whole section, labelled with the subsection); or, with a dead end younger
           than 183 days for that key, bill and date in <store>/dead-ends.jsonl, "not found ... answer cannot-read".
           Prior law (W1 C3b, ruling gun-policy.s5-unshown-change-prior-law): each `<bill>.prior-law.<section>.txt`
           beside the bill's instrument comes first in the block, "<section> — PRIOR LAW: the law as it stood before
           this bill, as of <date>. Source kind: <kinds>.", a "Source, <kind>: <url>" line per source in its `# `
           header, and its quoted text whole (the header lines are not quoted, nor our own "What the bill changes"
           paragraphs: drop_our_prose). Prior law has its own budget, PRIOR_MAX (80,000 characters), cut and named
           the same way (D34). A need whose unit such a file quotes
           is shown once, from the file, and says so (prior_covers). Check: prior_law_reach.py.
           Text faults (ruling gun-policy.s5-unshown-change-prior-law, 2026-12-19): a bill whose prompt would show no
           change marks and no prior law, and whose change the text cannot show (text_fault: its row in
           <store>/prior-law-status.tsv, or with no row its action lines), gets NO reader prompt: <out>/<bill>/text-fault.json
           ({bill, kind: text-fault, reason}) instead, printed "TEXT FAULT <bill>: cannot read the change: ...";
           `checker.py decide` holds it at G0, kind text-fault, which the panel never takes.
           A bill with no needs and no prior law gets "(none)". The block is cut at CITED_MAX (30,000) characters, said so (the
           note names each item cut short or left out), goes through the person scrub, and counts as the bill's own section for the bill-naming check. A need with
           neither a covering version nor a dead end means the lookup was skipped: exit 2, nothing written,
           "cited law not looked up for <bill>: <keys>. Run cited_law.py needs / locate / prove first."
settle     RETIRED (decision checker spec 2026-12-16 §4.5): exit 2, nothing written. Two readers agreeing is gate G0 of
           `checker.py decide`; `checker.py apply` settles (when "bill_readers_calibrated" is true, Chris's switch) and
           files the hold items this command used to: a split is a bill-split item, both cannot-read a fault, an
           abstain (ask-chris, or one cannot-read) a question with both readers' reasoning. Reader files:
             {"bill": str, "answer": "rung 1".."rung <rungs>"|"no-rung"|"cannot-read"|"ask-chris", "quote": str, "rulings": [id],
              "reasoning": str}
           Reader 2's prompt is reader 1's re-ordered: the bill before the rulings, the rulings reversed (stability).
           `prompts --leave-out <bill>` (the replay): only that bill, its own state section left out, a rulings line
           naming only it dropped, one naming it among others blanked; <out>/<bill>/leave-out.json says which.
           With --hide-whole --twins <json>, or "hide_whole_example": true in the exam.json at or above --out (off by
           default; _hide.py), such a line loses the whole example instead, the bill's twins too, and shows no "[a bill]".
           --with-record, or "reader_record": true in the exam.json at or above --out (off by default; _reader_record.py,
           templates/stage5-bill-reader-record.md): each reader also returns `record`, every change with every rule that
           fits it, which one decides, the neighbouring rungs and the direction. Off: the prompts are byte for byte what
           they were without the option. A bad record is reported (calibrate, `checker.py decide`), never a no-verdict.
calibrate  The answers allowed are rung 1..rung <n>, n the ladder length from --profile (coder-config.json) or
           --rungs; neither given is exit 2. --truth is a TSV with the header `bill  chris_answer_value  chris_words`: Chris's past stop-1 answer on
           each bill, as one of the reader values, with his words beside it. For each truth bill it reads both reader
           files in --dir and prints:
             examined                every truth bill (a bill with a missing or malformed reader file is examined
                                     and counts as not agreed);
             reader-reader agreement bills where both readers gave the same valid answer / examined bills not held
                                     (bar of 2026-12-16);
             reader-Chris agreement  bills the readers settled (both valid and equal, and not cannot-read) whose
                                     answer is Chris's / bills the readers settled (blanks, splits and held bills are
                                     NOT in this denominator: they are in the first rate's);
             held                    bills where either reader abstained (cannot-read or ask-chris; before
                                     2026-12-16: both readers cannot-read): `settle` keeps them flagged for Chris,
                                     so they are listed, never counted as settled against him;
           and every miss (a split, a no verdict, or a settled bill against Chris), with both readers' answers, Chris's
           value and his words. Exit 0 only when the readers settled >= 30 bills, both rates are >= 95%, and at most
           1 examined bill in 10 is held where Chris gave a reading (Chris 2026-12-15); 1 otherwise; 2 on a truth
           file that does not read (wrong header, a value not in the list, a bill twice, empty words).
"""
import csv, glob, html, json, os, re, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from _args import opt
import bill_table, _hide, _reader_record as rr

HERE = os.path.dirname(os.path.abspath(__file__))
USAGE = 'bill_readers.py prompts|settle|calibrate (see the file header)'
TEMPLATE = 'stage5-bill-reader-prompt.md'
MAX_PROMPT = 400_000
FULL_MAX = 60_000   # characters of the saved whole-bill copy put in a prompt (second calibration, 2026-12-12)
CITED_MAX = 30_000  # characters of the cited-law items of the {{CITED}} block (cited-law spec step 5)
PRIOR_MAX = 80_000  # characters of the prior-law items, a budget of their own (D34, 2026-12-18: the largest file, SC Act 111, is 72,314)
SAVED_ROOT = os.path.expanduser('~/Documents/GitHub')   # a saved_copy path is relative to it (".planning/research/...")
PERSON = '[a person]'
SUFFIX = {'jr', 'jr.', 'sr', 'sr.', 'ii', 'iii', 'iv', 'v'}
MIN_EXAMINED, BAR = 30, 95
# Chris 2026-12-15 (final review): the 30 counts bills the readers SETTLED, and at most a share of examined bills may be
# held while Chris gave a reading (1 in 10 then; 1 in 4 from 2026-12-16, below) (readers who duck the hard bills must not pass on the easy ones).
MAX_DUCKED = 25   # percent; Chris 2026-12-16 (practice sheet Q7 A): 1 in 4, now that a reader can answer ask-chris


def die(msg, code=2):
    print(msg, file=sys.stderr); sys.exit(code)


ABSTAIN = ('cannot-read', 'ask-chris')   # answers that settle nothing: the bill is held for Chris


def answer_ok(a, rungs, truth=False):
    """A reader's answer, or (truth=True) Chris's: he answers, so ask-chris is never a truth value."""
    if a in ('no-rung', 'cannot-read') or (a == 'ask-chris' and not truth): return True
    m = re.fullmatch(r'rung ([1-9]\d*)', a or '')
    return bool(m) and 1 <= int(m.group(1)) <= rungs


def read_answer(path, bill, rungs):
    """(answer dict, None) or (None, why it is no verdict)."""
    if not os.path.exists(path): return None, f'{os.path.basename(path)} missing'
    try: d = json.load(open(path))
    except (OSError, ValueError) as e: return None, f'{os.path.basename(path)} is not JSON ({e})'
    if not isinstance(d, dict): return None, f'{os.path.basename(path)} is not an object'
    if d.get('bill') != bill: return None, f'{os.path.basename(path)} is for {d.get("bill")!r}'
    if not isinstance(d.get('answer'), str) or not answer_ok(d['answer'], rungs):
        return None, f'{os.path.basename(path)} answer {d.get("answer")!r} is not rung 1..rung {rungs}, no-rung, cannot-read or ask-chris'
    if not isinstance(d.get('quote', ''), str) or not isinstance(d.get('rulings', []), list):
        return None, f'{os.path.basename(path)}: quote must be text and rulings a list'
    if not isinstance(d.get('reasoning', ''), str):   # optional: files before 2026-12-15 have none
        return None, f'{os.path.basename(path)}: reasoning must be text'
    return d, None


def pair(folder, bill, rungs):
    """([answer 1, answer 2] or None, the no-verdict reasons)."""
    got = [read_answer(os.path.join(folder, f'reader-{n}.json'), bill, rungs) for n in (1, 2)]
    bad = [why for _, why in got if why]
    return (None if bad else [d for d, _ in got]), bad


def sort_pair(ans, bad):
    """G0 of the decision checker (spec 2026-12-16 §4.1), shared with calibrate: (kind, answer) for two reader answers
    as `pair` returns them. kind: agree (both the same valid answer, neither abstains), split, abstain (either says
    ask-chris, or one cannot-read), cannot-read (both), no-verdict (a file missing or malformed)."""
    if ans is None: return 'no-verdict', None
    a1, a2 = ans[0]['answer'], ans[1]['answer']
    if a1 == a2 == 'cannot-read': return 'cannot-read', 'cannot-read'
    if a1 in ABSTAIN or a2 in ABSTAIN: return 'abstain', None
    if a1 != a2: return 'split', None
    return 'agree', a1


# ---- the re-ordered prompt for reader 2 (decision checker spec §4.1: stability under a re-read) ----

def reorder_template(T):
    """The reader template with "## The bill" (through the cited-law block) moved before "## The rulings that apply"."""
    a, b, c = T.index('## The rulings that apply'), T.index('## The bill'), T.index('## What to answer')
    if not a < b < c: die(f'{TEMPLATE}: the rulings, the bill and what to answer are not in that order')
    return T[:a] + T[b:c] + T[a:b] + T[c:]


def _groups(section):
    """(heading, groups) of one rulings section. heading: the "## " line. A group is a lead-in (column-0 lines that are
    not bullets, such as "Indiana rulings (runner, 2026-10-31), applied:", with any column-0 line that continues it)
    and the bullets after it; a bullet is a "- " line with its indented continuation lines. A section that starts with
    bullets has a group with an empty lead-in."""
    heading, groups, blank = '', [], False
    for l in section.split('\n'):
        if l.startswith('## ') and not heading and not groups: heading = l; continue
        if not l.strip(): blank = True; continue
        if l.startswith('- '):
            if not groups: groups.append([[], []])
            groups[-1][1].append([l])
        elif l[:1] in (' ', '\t') and groups and groups[-1][1]: groups[-1][1][-1].append(l)
        elif groups and not groups[-1][1] and not blank: groups[-1][0].append(l)
        else: groups.append([[l], []])   # a blank line ends a lead-in paragraph (m9, fixed 2026-12-18)
        blank = False
    return heading, groups


def _render(heading, groups):
    out = [heading, ''] if heading else []
    for lead, bullets in groups:
        out += lead + ['\n'.join(b) for b in bullets] + ['']
    return '\n'.join(out)


def reverse_rulings(text):
    """The rulings text with its sections in reverse order, the groups of each section reversed, and the bullets of
    each group reversed (a lead-in stays first in its group)."""
    secs = [x for x in re.split(r'(?m)^(?=## )', text) if x.strip()]
    out = []
    for sec in reversed(secs):
        heading, groups = _groups(sec)
        out.append(_render(heading, [[lead, list(reversed(bullets))] for lead, bullets in reversed(groups)]))
    return '\n'.join(out).strip()


# ---- leave one out (decision checker spec §5.1: the replay on Chris's past answers) ----

OTHER_BILL = re.compile(r'\b[A-Z]{2}-[A-Z]+-\d+-\d{4}\b|(?<![A-Za-z0-9])(?:H\.?\s?[BFJRC]?\.?|S\.?\s?[BFJRC]?\.?|AB|LD|SJR|HJR|SCR|HCR)\s?-?\d{1,5}(?!\d)')


def twin_pattern(bill):
    """bill_pattern plus the bill's twins: the same state, type and number in another year (a bill carried over
    between the years of one session has two keys, as HI-SB-122-2023/2024). A twin's answer is Chris's answer on the
    same bill, so the replay hides it as the bill itself (final review 2026-12-16, C1)."""
    m = re.match(r'([A-Za-z]{2})-([A-Za-z]+)-(\d+)-\d{4}$', bill)
    if not m: return bill_pattern(bill)
    twin = r'(?i:\b' + re.escape(f'{m[1]}-{m[2]}-{m[3]}-') + r'\d{4}\b)'
    return re.compile(twin + '|' + bill_pattern(bill).pattern)


def twin_key(bill):
    return re.sub(r'-\d{4}$', '', bill.upper())


def leave_out(secs, bill, state_tag):
    """(sections, record) with what holds Chris's answer on `bill` left out: the bill's own state section (its stop-1
    notes) entirely; in the rest, a bullet or lead-in that names the bill and no other bill is dropped (the rule exists
    only because of the bill); one that names it among others keeps its wording with the bill blanked (fix round 3)."""
    pat = twin_pattern(bill); kept, dropped, redacted, gone_state = [], [], [], False
    def one(txt):
        if not pat.search(txt): return txt
        if OTHER_BILL.search(pat.sub(' ', txt)): redacted.append(txt); return redact_bill(txt, pat)
        dropped.append(txt); return None
    for sec in secs:
        first = sec.splitlines()[0] if sec else ''
        if state_tag in first: gone_state = True; continue
        heading, groups = _groups(sec); new = []
        for lead, bullets in groups:
            l = one('\n'.join(lead)) if lead else ''
            bs = [x for x in (one('\n'.join(b)) for b in bullets) if x is not None]
            new.append([[l] if l else [], [[x] for x in bs]])
        kept.append(_render(heading, new))
    stratum = 'shared' if redacted else 'sole' if dropped else 'clean'
    return kept, {'bill': bill, 'state_section_dropped': gone_state, 'dropped_lines': dropped, 'redacted_lines': redacted, 'stratum': stratum}


def unit_of(table_path):
    st = opt('--state') or (re.match(r'bill-table-([a-z]{2})\.json$', os.path.basename(table_path)) or [None, None])[1]
    if not st: die('the unit comes from --state xx or a table named bill-table-<xx>.json')
    return st.lower()


def load(prof_path, table_path):
    from session_card import load_profile
    prof = load_profile(os.path.abspath(prof_path))
    table = json.load(open(table_path))
    if table.get('topic_key') != prof['topic_key']: die(f'{table_path} is for {table.get("topic_key")!r}, the profile for {prof["topic_key"]!r}')
    return prof, table


# ---- prompts ----

def people(S, inst):
    """(ids, full names) the prompt must not hold: the rosters, and every name or id in the bill's own record."""
    ids, names = set(), set()
    rosters = [f for f in [os.path.join(S, 'roster.tsv')] + sorted(glob.glob(os.path.join(S, 'batches', '*-roster.tsv'))) if os.path.exists(f)]
    for f in rosters:
        for r in csv.DictReader(open(f), delimiter='\t'):
            if (r.get('politician_id') or '').strip(): ids.add(r['politician_id'].strip())
            if (r.get('full_name') or '').strip(): names.add(r['full_name'].strip())
    def walk(x, key=''):
        if isinstance(x, dict):
            for k, v in x.items():
                if k not in ('operative_text', 'title'): walk(v, k)
        elif isinstance(x, list):
            for v in x: walk(v, key)
        elif isinstance(x, str) and x.strip():
            if key in ('politician_id', 'people_id', 'person_id'): ids.add(x.strip())
            elif key in ('name', 'full_name', 'sponsor', 'member'): names.add(x.strip())
    walk(inst)
    return rosters, ids, names


def scrubber(ids, names):
    ids = sorted((i for i in ids if len(i) >= 3), key=len, reverse=True)
    names = sorted((n for n in names if len(n) >= 3), key=len, reverse=True)
    surnames = set()
    for n in names:
        parts = [p for p in re.split(r'[\s,]+', n) if p and p.lower() not in SUFFIX]
        if len(parts) >= 2 and len(parts[-1]) >= 3: surnames.add(parts[-1])
    # A name of one word (a surname-only roll call: "May", "Person", "Day") is matched with its case as written: matched
    # without case it turned "such elector may vote" into "such elector [a person] vote" (GA-SB-84-2005). Names of two or
    # more words still match in any case (final review 2026-12-15).
    full = [re.compile(r'(?<![\w-])' + re.escape(i) + r'(?![\w-])') for i in ids] + [
        re.compile(r'(?<!\w)' + re.escape(n) + r'(?!\w)', 0 if len(re.split(r'[\s,]+', n.strip())) == 1 else re.I) for n in names]
    sur = [re.compile(r'(?<!\w)' + re.escape(s) + r"(?:'s)?(?!\w)") for s in sorted(surnames, key=len, reverse=True)]
    def scrub(text, surnames_too=False):
        for p in full + (sur if surnames_too else []): text = p.sub(PERSON, text)
        return text
    return scrub, full


NO_TEXT = 'The bill table found no readable operative text.'
NOT_PLACED = 'The bill table could not place this bill on the ladder.'
EARLIER = re.compile(r'earlier (?:version|text)|per_vote|amended version', re.I)


_VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'}
_BLOCK_END = {'p', 'div', 'tr', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'table', 'ul', 'ol'}


def _change_classes(s):
    """(struck, added) class names from the page's stylesheet. Struck: a rule that strikes text through (Arizona `O`,
    Michigan `mibillstrike` and `FormattedStrike`, South Carolina `sc_strike`). Added: a rule that underlines, but only
    on a page that also strikes by class (South Carolina `sc_insert`), or a bold SPAN class on such a page (Michigan
    `mibillnew`), and never a heading's class: Arizona `SECHEAD` and
    Michigan `mibillheader` underline headings, not added words."""
    struck, under = set(), set()
    for css in re.findall(r'(?is)<style[^>]*>(.*?)</style\s*>', s):
        for sel, body in re.findall(r'([^{}]+)\{([^}]*)\}', css):
            names = {c.lower() for c in re.findall(r'\.([\w-]+)', sel)}
            if re.search(r'(?i)text-decoration(?:-line)?\s*:[^;]*line-through', body): struck |= names   # the property: Michigan's added words say text-line-through:none
            elif re.search(r'(?i)text-decoration[^;]*underline', body): under |= names
            elif re.search(r'(?i)font-weight\s*:\s*(?:bold|[6-9]00)\b', body):
                # an inline bold class: Michigan prints added words as span.mibillnew {font-weight:bold} (11 of 27 MI
                # texts on 2026-12-21 showed struck words only). Only span classes: a bold PARAGRAPH class is a heading
                # (Michigan's p.mibillenactment, "ENACTING SECTION 1.")
                under |= {c.lower() for c in re.findall(r'(?i)\bspan\.([\w-]+)', sel)}
    added = {c for c in under if not re.search(r'head|title', c)} if struck else set()
    return struck, added - struck


def html_marked(s):
    """A saved HTML bill as text, with its change marks kept: struck words as [-...-], added words as {+...+}. The stored
    operative text drops them, so a change of "may" to "shall" was invisible to the readers (HI-HB-1747-2024).

    Struck: <s>, <strike>, <del>, an inline `text-decoration: line-through`, or a class the page's stylesheet strikes
    through. Added: <u>, <ins>, an inline `text-decoration: underline`, an added-words class (_change_classes), or
    California's `blue_text` class (blue italics: 0 adds were shown on 21 CA answer-key bills, W1 2026-12-18); South
    Carolina's `scinsert` / `scstrike` classes are read by name too (a page whose stylesheet defines scinsert alone
    showed none of its added words: SC-S-115-2025). Read with a parser that keeps the nesting, so
    a span inside a struck span does not end the mark (Minnesota puts a line-number span inside each struck run:
    MN-HF-1270-2023); screen-reader labels (`sr-only`, "deleted text begin") are dropped (final review 2026-12-15)."""
    from html.parser import HTMLParser
    strike_cls, add_cls = _change_classes(s)
    # skipped only when the document closes them, as the regex this replaced did: Michigan's Acrobat HTML opens <HEAD>
    # and never closes it (MI-SB-219-2017), and in Congress's bill XML <title> is a division of the bill, not a page title
    hidden = {'script', 'style'} | ({'head'} if re.search(r'(?i)</head\s*>', s) else set())

    class P(HTMLParser):
        def __init__(self):
            super().__init__(convert_charrefs=True)
            self.out, self.stack, self.strike, self.add, self.skip = [], [], 0, 0, 0

        def handle_starttag(self, tag, attrs):
            tag = tag.lower()
            if tag == 'br': self.out.append('\n'); return
            if tag in _VOID: return
            a = {k.lower(): (v or '') for k, v in attrs}
            style, cls = a.get('style', '').lower(), set(a.get('class', '').lower().split())
            skip = tag in hidden or 'sr-only' in cls
            st = tag in ('s', 'strike', 'del') or bool(re.search(r'(?i)text-decoration(?:-line)?\s*:[^;]*line-through', style)) or bool(cls & strike_cls) or 'scstrike' in cls
            ad = not st and (tag in ('u', 'ins') or bool(re.search(r'text-decoration\s*:[^;]*underline', style)) or bool(cls & add_cls)
                             or 'blue_text' in cls or 'scinsert' in cls)   # California's blue_text italics; South Carolina's scinsert
            self.stack.append((tag, skip, st, ad))
            self.skip += skip
            if st:
                if not self.strike and not self.skip: self.out.append('\x01')
                self.strike += 1
            if ad:
                if not self.add and not self.skip: self.out.append('\x03')
                self.add += 1

        def handle_endtag(self, tag):
            tag = tag.lower()
            if tag in _VOID: return
            if tag in _BLOCK_END and not self.skip: self.out.append('\n')   # every closing block breaks the line, as before
            if not any(t == tag for t, *_ in self.stack): return   # a stray end tag closes nothing
            while self.stack:
                t, skip, st, ad = self.stack.pop()
                if ad:
                    self.add -= 1
                    if not self.add and not self.skip: self.out.append('\x04')
                if st:
                    self.strike -= 1
                    if not self.strike and not self.skip: self.out.append('\x02')
                self.skip -= skip
                if t == tag: break

        def handle_data(self, data):
            if not self.skip: self.out.append(data)

    # html.parser reads <title> as raw text (its inner tags would print as words); renamed, its contents parse as markup
    p = P(); p.feed(re.sub(r'(?i)<(/?)title\b', r'<\1x-title', s)); p.close()
    while p.stack: p.handle_endtag(p.stack[-1][0])
    t = ''.join(p.out)
    # line breaks at a mark's edge go outside it ("[-(29)-]\n", not "[-(29)\n-]")
    t = re.sub(r'([\x01\x03])(\n+)', r'\2\1', re.sub(r'(\n+)([\x02\x04])', r'\2\1', t))
    t = t.replace('\x01', '[-').replace('\x02', '-]').replace('\x03', '{+').replace('\x04', '+}')
    t = re.sub(r'\[-\s*-\]|\{\+\s*\+\}', '', t)
    lines = [re.sub(r'[ \t\xa0]+', ' ', l).strip() for l in t.split('\n')]
    return re.sub(r'\n{3,}', '\n\n', '\n'.join(lines)).strip()


MARK_RUN = re.compile(r'\[-.*?-\]|\{\+.*?\+\}', re.S)
MARKS_NOTE = 'Struck words show as [-like this-] and added words as {+like this+}.'
LEGEND_CAPS = re.compile(r'CAPITALS INDICATE MATTER ADDED TO EXISTING LAW|Capital letters(?: or bold & italic numbers)? '
                         r'indicate new material added to existing law', re.I)
LEGEND_BRACKETS = re.compile(r'\[Brackets\] indicate matter deleted from existing law', re.I)
AMENDED_VERSION = re.compile(r'(?i)\bAmended\s+IN\s+(?:Assembly|Senate)\b')


LEGEND_RUN = re.compile(r'(?i)^\s*(?:Indicates Matter Stricken|Indicates New Matter)\s*$')   # South Carolina's printed legend
CODING_RUN = re.compile(r'(?i)^\s*(?:stricken|underlined)\s*$')   # Florida House: "CODING: Words stricken are deletions; ..."
LEGEND_WORD = re.compile(r'(?i)^\s*(?:underscores?|overstrikes?|strike\s*out|underlin(?:ed|ing)|stricken)\s*$')   # a legend's own sample word


def change_spans(text):
    """(start, end) of each mark run of a text that marks a change: a run with a letter or digit, never a document's
    printed legend (South Carolina's struck "Indicates Matter Stricken" and underlined "Indicates New Matter"; Florida's
    CODING line; South Dakota's and Maryland's legend words on a LEGEND_LINE line). On 11 SC answer-key copies the legend was the only mark (W1 C1 follow-up, 2026-12-18)."""
    out = []
    for m in MARK_RUN.finditer(text or ''):
        inner = m.group(0)[2:-2]
        if not re.search(r'[A-Za-z0-9]', inner) or LEGEND_RUN.match(inner): continue
        e = text.find('\n', m.start())   # the line the run starts on, never the lines a long run crosses (review of #2321)
        line = text[text.rfind('\n', 0, m.start()) + 1:len(text) if e < 0 else e]
        if CODING_RUN.match(inner) and 'CODING' in line: continue
        if LEGEND_WORD.match(inner) and LEGEND_LINE.search(line): continue   # SD "Underscores"/"Overstrikes", MD "Strike out"
        out.append(m.span())
    return out


def change_runs(text): return [text[a:b] for a, b in change_spans(text)]


def has_marks(text): return bool(change_runs(text))


OWN_STYLE_NOTE = 'This copy marks changes in its own style (quoted above); no {+ +}/[- -] marks were added by us.'


def own_legend(text):
    """The sentences of a document's own printed change legend, quoted as printed (Maryland: "CAPITALS INDICATE MATTER
    ADDED TO EXISTING LAW." and "[Brackets] indicate matter deleted from existing law."; Colorado: "Capital letters or
    bold & italic numbers indicate new material added to existing law; dashes through words ... not part of the act."),
    or []. Decision D27 (2026-12-18): such a copy is passed through unchanged, capitals and [brackets] as printed, with
    its legend quoted at the top. Converting the capitals by rule left one-word additions unmarked ("RESPONDENT",
    "CONCEALED"), which a reader takes for old law, and marked existing names (MK–IV) as new: a part-converted text is
    worse than none, and a reader given the legend reads the capitals better than a regex."""
    out = []
    for rx in (LEGEND_CAPS, LEGEND_BRACKETS):
        m = rx.search(text)
        if not m: continue
        end = text.find('.', m.end())
        quote = re.sub(r'\s+', ' ', text[m.start():len(text) if end < 0 else end + 1]).strip()
        if quote not in out: out.append(quote)
    return out


def _read_copy(path, make_sidecar=True):
    """(text, note) for one saved copy, or (None, why). HTML keeps <s>/<u> and the other marks (html_marked); a PDF shows
    its drawn marks from its sidecar (pdf_marks), else its pdftotext text; plain text keeps its marks, Mississippi's
    [+added+] read as {+added+}. A PDF or text copy that prints its own legend (CAPITALS added, [brackets] deleted:
    Maryland, Colorado) is passed through unchanged with that legend quoted at the top (own_legend, D27)."""
    name = os.path.basename(path)
    ext = name.rsplit('.', 1)[-1].lower()
    legend_ok = False
    if ext in ('htm', 'html'):
        raw = open(path, 'rb').read()
        try: page = raw.decode('utf-8')
        except UnicodeDecodeError: page = raw.decode('cp1252', errors='replace')   # Hawaii's saved pages are Windows-1252
        text = html_marked(page)
        note = MARKS_NOTE if has_marks(text) else 'This copy shows no change marks, so a change may not show.'
        if has_marks(text) and AMENDED_VERSION.search(re.sub(r'<[^>]+>', ' ', page[:20000])):
            note += (' This is an amended version: its marks compare it with the version before it, not with the law as it '
                     'stood, so words an earlier version already added or struck show unmarked.')
    elif ext == 'pdf':
        marked = pdf_marks(path, make_sidecar)
        if marked:
            text, unsure = marked
            note = ('It comes from a PDF. The lines drawn through deleted words and under added words were read from its '
                    'pages: struck words show as [-like this-] and added words as {+like this+}.')
            if unsure: note += f' {unsure} character(s) were only partly covered by a line and are shown unmarked.'
        else:
            r = subprocess.run(['pdftotext', '-enc', 'UTF-8', path, '-'], capture_output=True, text=True)
            if r.returncode: return None, f'the saved PDF could not be read ({name})'
            text, note = r.stdout.strip(), 'It comes from a PDF: struck and added words are NOT marked, so a change may not show.'
        legend_ok = True
    elif ext == 'txt':
        text = re.sub(r'\[\+(.*?)\+\]', r'{+\1+}', open(path, errors='replace').read().strip(), flags=re.S)   # MS prints [+added+]
        note = ('It is plain text with the change marks kept: ' + MARKS_NOTE[0].lower() + MARKS_NOTE[1:] if has_marks(text)
                else 'It is plain text and shows no change marks, so a change may not show.')
        legend_ok = True
    else: return None, f'the saved copy is a .{ext} file, which is not read'
    if not text: return None, f'the saved copy is empty ({name})'
    if legend_ok:
        legend = own_legend(text)
        if legend:
            text = 'Legend printed in this copy: ' + ' '.join(f'"{q}"' for q in legend) + '\n\n' + text
            note = ((note + ' This copy also marks changes in its own style (quoted above), which were not converted: the '
                     '{+ +}/[- -] marks shown come only from lines drawn on its pages.') if 'drawn' in note else
                    ('It comes from a PDF. ' if ext == 'pdf' else 'It is plain text. ') + OWN_STYLE_NOTE)
    return text, note


def _mark_kinds(text):
    """0, 1 or 2: how many of the two kinds of mark (struck, added) the text shows."""
    runs = change_runs(text)
    return any(r.startswith('[-') for r in runs) + any(r.startswith('{+') for r in runs)


def _version_of(name, bill):
    """The part of a saved file's name after the bill id, without the extension ("introduced", "amended-2021-08-26")."""
    stem = name[len(bill) + 1:] if name.upper().startswith(bill.upper() + '.') else name
    return re.sub(r'(\.(?:html?|pdf|txt))+$', '', stem, flags=re.I)


def marked_sibling(path, bill):
    """(path, text, note) of another saved copy of the same bill beside `path` (`<bill>.*`: another version, or the same
    version as text) that shows change marks, or None. The same version as `path` wins, then the most kinds of marks
    (both struck and added over one), then the most marks. PDF sidecars are read, never made here. W1 2026-12-18: on 3
    answer-key bills the marks sat only in another saved file (KS-SB-137-2025, ME-LD-1049-2025, ME-LD-598-2017)."""
    import glob
    best, key_best = None, None
    for f in sorted(glob.glob(os.path.join(os.path.dirname(path), glob.escape(bill) + '.*'))):
        if os.path.realpath(f) == os.path.realpath(path) or f.endswith('.json') or f.rsplit('.', 1)[-1].lower() not in ('htm', 'html', 'pdf', 'txt'):
            continue
        text, note = _read_copy(f, make_sidecar=False)
        if not has_marks(text): continue
        runs = change_runs(text)
        key = (_version_of(os.path.basename(f), bill) == _version_of(os.path.basename(path), bill), _mark_kinds(text), len(runs))
        if key_best is None or key > key_best: best, key_best = (f, text, note), key
    return best


PIECE_MAX = 1_000   # a line longer than this is cut into pieces of at most this many characters for _cut_keeping_marks


def _pieces(text):
    """(start, end) spans covering the text: its lines, a line over PIECE_MAX split at a space (or hard) into pieces."""
    out, pos = [], 0
    for line in text.split('\n'):
        end = pos + len(line)
        while end - pos > PIECE_MAX:
            cut = text.rfind(' ', pos + PIECE_MAX // 2, pos + PIECE_MAX)
            cut = cut + 1 if cut > 0 else pos + PIECE_MAX
            out.append((pos, cut)); pos = cut
        out.append((pos, end)); pos = end + 1
    return out


def _cut_marks_only(text, limit):
    """(text, n, dropped, kept): a copy over `limit` cut so its change marks stay (kept: the (start, end) spans shown). When a plain cut at `limit` would drop or
    split a mark (any change run ending past `limit`), the copy is cut into pieces (_pieces) and kept in units: all the
    pieces one mark run covers, with one piece either side, are kept whole or not at all; then the other pieces from the
    start, in order, while room is left (a mark over several pieces only whole). Each stretch left out shows as one line, "[... N characters with no change
    marks left out ...]", or "[... N characters left out, including change marks ...]" when a mark had no room; the cut
    is made at piece edges, never inside a mark or a gap line. n = stretches left out, dropped = those holding marks
    (0, 0: a plain cut kept every mark). CA-AB-2629-2024 and CA-SB-1002-2024 lost their marks to the 60,000 cut (W1
    2026-12-18); reviews of #2319: a copy with no line breaks came out as 36 characters, a marked line that did not fit
    stopped the fill, and a mark crossing the limit was cut open."""
    spans = change_spans(text)
    if not any(e > limit for _, e in spans): return text[:limit], 0, 0, [(0, limit)]
    pieces = _pieces(text)
    marked = [False] * len(pieces)
    units, groups, j = [], [], 0
    for ra, rb in spans:
        while j < len(pieces) and pieces[j][1] < ra: j += 1
        k = j
        while k < len(pieces) and pieces[k][0] < rb: marked[k] = True; k += 1
        lo, hi = max(0, j - 1), min(len(pieces) - 1, max(k - 1, j) + 1)
        if units and lo <= units[-1][1] + 1: units[-1][1] = max(units[-1][1], hi)
        else: units.append([lo, hi])
        if k - 1 > j:   # a run over several pieces: the fill adds them all or none (third review of #2319)
            if groups and j <= groups[-1][1]: groups[-1][1] = max(groups[-1][1], k - 1)
            else: groups.append([j, k - 1])
    group_of = {i: g for g in groups for i in range(g[0], g[1] + 1)}
    size_of = lambda i: pieces[i][1] - pieces[i][0] + 1

    def build(budget):
        keep, size = set(), 0
        for lo, hi in units:
            ln = sum(size_of(i) for i in range(lo, hi + 1))
            if size + ln <= budget: keep.update(range(lo, hi + 1)); size += ln
        i = 0
        while i < len(pieces):
            g = group_of.get(i)
            if g:
                rest = [x for x in range(g[0], g[1] + 1) if x not in keep]
                ln = sum(size_of(x) for x in rest)
                if size + ln <= budget: keep.update(rest); size += ln
                i = g[1] + 1; continue
            if i not in keep and size + size_of(i) <= budget: keep.add(i); size += size_of(i)
            i += 1
        out, gap, has, n, dropped, last = [], 0, False, 0, 0, None
        for i, (a, b) in enumerate(pieces + [(len(text), len(text))]):
            if i == len(pieces) or i in keep:
                if gap:
                    out.append(f'\n[... {gap:,} characters left out, including change marks ...]\n' if has
                               else f'\n[... {gap:,} characters with no change marks left out ...]\n')
                    n += 1; dropped += has; gap, has = 0, False
                elif last is not None and i < len(pieces): out.append(text[last:a])   # the break between two kept pieces
                if i < len(pieces): out.append(text[a:b]); last = b
            else: gap += size_of(i); has = has or marked[i]; last = None
        return ''.join(out).rstrip('\n'), n, dropped, [pieces[i] for i in sorted(keep)]
    budget = limit
    while True:
        out, n, dropped, kept = build(budget)
        if len(out) <= limit or budget <= 0: return out, n, dropped, kept
        budget -= len(out) - limit


REPEAL_WORDS = re.compile(r'(?i)\b(?:is|are|be)\s+(?:\d+\s+)?(?:hereby\s+(?:\d+\s+)?)?(?:each\s+)?repealed\b|\bthis\s+(?:bill|act)\s+repeals\s*:')   # Utah: "This bill repeals:" and a list
SUNSET_WORDS = re.compile(r'(?i)remain\s+in\s+effect|as\s+of\s+that\s+date')   # a law's own end date, not an act of the bill
CLAUSE_HEAD = re.compile(r'(?m)^[ \t]*(?:\d+[ \t]+)?[\uf000-\uf8ff]?(?:\{\+|\[-)?[ \t]*(?:NEW SECTION\.[ \t]*(?:\+\}[ \t]*)?)?(?:Section|SECTION|Sec\.|SEC\.)[ \t]+\d')
CLAUSE_END = re.compile(r'(?<![0-9A-Z])(?<!Supp)(?<!Stat)(?<!Sec)(?<!sec)(?<!Ann)(?<!Rev)(?<!No)(?<!subd)(?<!art)(?<!ch)(?<!par)(?<!Pub)[.;:](?=\s)')
# a sentence end: never "3." nor "R.C." / "S.B." / "U.S.C.", nor an abbreviation inside a citation ("K.S.A. 2020 Supp. 21-5914")
LINE_END = re.compile(r'(?m)(?<![A-Z])(?<!Supp)(?<!Stat)(?<!Sec)(?<!sec)(?<!Ann)(?<!Rev)(?<!No)(?<!subd)(?<!art)(?<!ch)(?<!par)(?<!Pub)[.;:](?:-\]|\+\})*\]*(?:[ \t]+\d+)?[ \t]*\n')   # "... 2025.\n4553 (12) Section ...", never "K.S.A.\n" / "U.S.C.\n"
INLINE_HEAD = re.compile(r'\b(?:Section|SECTION|Sec\.|SEC\.)[ \t]+\d+(?:\.\d+)*\.[ \t]+(?=[A-Z])')   # "Section 3. That ..." inside a line
LIST_END = re.compile(r'(?m)^[ \t]*(?:\d+[ \t]+)?[\uf000-\uf8ff]?(?:\{\+)?[ \t]*(?:NEW SECTION\.[ \t]*(?:\+\}[ \t]*)?)?(?:Section|SECTION|Sec\.|SEC\.)[ \t]+\d+(?:\.\d+)*\.(?=\s|$)')   # the next bill section, never a listed "Section 76-8-314,"
ADDED_NEXT = re.compile(r'(?i)\s*(?:(?:SEC(?:TION)?\.?|Sec\.)[ \t]*\d+(?:\.\d+)*\.?\s*)?[^\n.:]{0,250}?\bis\s+(?:hereby\s+)?added\b[^.:\n]{0,200}[.:]')
FURNITURE = re.compile(r'^\s*(?:-\s*\d+\s*-|.*\bEnrolled Copy\b|.*\bPage \d+|\d+)\s*$')   # a page number or running head


def _item_kind(line):
    """The kind of list item a line starts with ("(1)" num, "(a)" alpha, "Section 76-8-314," / "RCW" / "§" cite), or None."""
    line = re.sub(r'^\s*(?:\d+\s+(?=\S))?(?:\{\+|\[-)?\s*', '', line)
    if re.match(r'\(\d+\)|\d+\.\s', line): return 'num'
    if re.match(r'\([a-z]{1,3}\)', line): return 'alpha'
    if re.match(r'(?:Section|Sections|§|RCW|K\.S\.A\.|IC|Minnesota Statutes)\s|\d+[A-Z]?\.\d+[A-Za-z0-9.-]*\s', line): return 'cite'   # "65.870 Local ..." (KRS)
    return None


def _list_blank_end(text, start):
    """Where a list after a repeal clause's colon ends at a blank line: the first blank line whose next line of text (page
    numbers and running heads skipped) is not an item of the list's first kind (federal "(b) Repeals.--... repealed:
    (1) ... (2) ... / blank / (c) Effective Date"); len(text) when none does within REPEAL_LIST (second review of #2327)."""
    lines, pos, kind = [], start, None
    for m in re.finditer(r'[^\n]*\n?', text[start:start + REPEAL_LIST]):
        if not m.group(0): break
        lines.append((start + m.start(), m.group(0).rstrip('\n')))
    if len(lines) >= 10 and sum(not l.strip() for _, l in lines) >= 0.4 * len(lines): return len(text)   # a double-spaced copy (Kentucky): blank lines end nothing
    for i, (at, line) in enumerate(lines):
        if kind is None and line.strip() and not FURNITURE.match(line): kind = _item_kind(line)
        if line.strip() or i == 0: continue
        follow = [l for _, l in lines[i + 1:i + 6] if l.strip() and not FURNITURE.match(l)]
        if follow and kind is None: kind = _item_kind(follow[0])   # the list starts after a page break
        if not follow or kind is None or _item_kind(follow[0]) != kind: return at
    return len(text)


REPEAL_BACK, REPEAL_LIST = 1_500, 8_000   # characters a clause may start before its "is repealed", and a list after its colon
PROTECT_MAX = 12_000   # characters of repeal clauses shown beyond FULL_MAX when the cut left them out (D47, 2026-12-20)


def repealer_spans(text):
    """(start, end) of each clause of the text that repeals law: a sentence with "is/are/be (hereby) repealed" (a PDF's line
    numbers may sit between the words), from its section head ("Section 3.", "SEC. 2.", "Sec. 39.") or the end of the
    sentence before it, to its full stop; a clause that ends in a colon ("The following KRS section is repealed:") runs
    on to the list it names, up to the next bill section ("Section 146.", never a listed "Section 76-8-314,") or
    REPEAL_LIST characters, Utah's "Section 145. Repealer. / This bill repeals: / Section 76-8-314, ..." included; a clause that adds a section right after it
    ("SEC. 28. Section 30400 is added to the Penal Code, to read:") is part of it, so a repeal-and-add never shows as a
    bare repeal. A law's own end date ("shall remain in effect
    only until ..., and as of that date is repealed") is not a clause of the bill and is left out. Spans that overlap
    are merged. D47 (2026-12-20): OH-HB-348-2025's "Section 3. That section 2923.111 of the Revised Code is hereby
    repealed." was cut from the prompt, and both reads missed the bill's only rung act."""
    out = []
    for m in REPEAL_WORDS.finditer(text):
        lo = max(0, m.start() - REPEAL_BACK)
        heads = [h.start() for h in CLAUSE_HEAD.finditer(text, lo, m.start())] + \
                [h.start() for h in INLINE_HEAD.finditer(text, lo, m.start())]   # a copy with no line breaks
        heads.sort()
        ends = [e.end() for e in CLAUSE_END.finditer(text, lo, m.start())] + \
               [e.end() for e in LINE_END.finditer(text, lo, m.start())]   # a line ending in a full stop, even after a digit
        start = max(heads + ends) if heads + ends else max(lo, text.rfind('\n', 0, m.start()) + 1)
        if heads and heads[-1] < start and start - heads[-1] <= 40: start = heads[-1]   # "Sec. 39. 2019 c 244 s 1 is repealed."
        e = re.compile(r'[.:](?=\s|$|-\]|\+\})').search(text, m.end() - (m.group(0).endswith(':')))
        end = e.end() if e else min(len(text), m.end() + 200)
        if SUNSET_WORDS.search(text[start:end]): continue
        if text[end - 1] == ':':
            nxt = LIST_END.search(text, end, end + REPEAL_LIST)
            end = min(nxt.start() if nxt else min(len(text), end + REPEAL_LIST), _list_blank_end(text, end))
            while end > 0 and text[end - 1].isspace(): end -= 1
        else:
            added = ADDED_NEXT.match(text, end)   # "SEC. 27. Section 30400 ... is repealed. SEC. 28. Section 30400 is added ..., to read:"
            if added: end = added.end()
        while start < end and text[start].isspace(): start += 1
        if out and start <= out[-1][1]: out[-1] = (out[-1][0], max(out[-1][1], end))
        else: out.append((start, end))
    return out


def _cut_keeping_marks(text, limit):
    """(text, n, dropped, (shown, chars, short)): _cut_marks_only's cut, then every repeal clause (repealer_spans) that cut
    left out is shown in its place, in order while PROTECT_MAX allows: a budget of its own on top of `limit`, so nothing
    the marks-only cut shows is taken away. A clause is shown as whole pieces (_pieces: its lines, a line over PIECE_MAX
    split), widened to every mark run it touches and to pieces again until nothing changes, so no mark is left open
    (review of #2327: a one-line copy widened to the whole text; a second widening reached a +} whose {+ stayed out).
    shown = clauses added, chars = the characters they added, short = clauses there was no room for, each in a gap line
    "[... N characters including a repeal clause there was no room for left out ...]". When the marks-only cut already
    shows every clause, its text comes back unchanged. D47 (2026-12-20)."""
    out, n, dropped, kept = _cut_marks_only(text, limit)

    def extra(a, b, ivs): return b - a - sum(max(0, min(b, y) - max(a, x)) for x, y in ivs)

    def bare(a, b):   # the text of a..b outside the kept spans
        out, pos = [], a
        for x, y in sorted(kept):
            if y <= pos or x >= b: continue
            if x > pos: out.append(text[pos:x])
            pos = max(pos, y)
        if pos < b: out.append(text[pos:b])
        return ''.join(out)
    clauses = [c for c in repealer_spans(text) if bare(*c).strip()]
    if not clauses: return out, n, dropped, (0, 0, 0)
    runs, pieces = change_spans(text), _pieces(text)
    starts = [p[0] for p in pieces]
    import bisect

    def widen(a, b):
        while True:
            i = max(0, bisect.bisect_right(starts, a) - 1); k = max(i, bisect.bisect_left(starts, b) - 1)
            na, nb = min(a, pieces[i][0]), max(b, pieces[k][1])
            for ra, rb in runs:   # a mark run the stretch touches is shown whole, never cut open
                if ra < nb and rb > na: na, nb = min(na, ra), max(nb, rb)
            if (na, nb) == (a, b): return a, b
            a, b = na, nb
    ivs, used, shown, missing = list(kept), 0, 0, []
    for a, b in clauses:
        a, b = widen(a, b)
        more = extra(a, b, ivs)
        if used + more > PROTECT_MAX: missing.append((a, b)); continue
        ivs.append((a, b)); used += more; shown += 1
    merged = []
    for a, b in sorted(ivs):
        if merged and a <= merged[-1][1]: merged[-1][1] = max(merged[-1][1], b)
        else: merged.append([a, b])
    res, pos, n, dropped = [], 0, 0, 0
    for a, b in merged + [[len(text), len(text)]]:
        if a > pos:
            gap = text[pos:a]
            if gap.strip():
                has = any(ra < a and rb > pos for ra, rb in runs)
                if any(x < a and y > pos for x, y in missing): what = 'characters including a repeal clause there was no room for left out'
                elif has: what = 'characters left out, including change marks'
                else: what = 'characters with no change marks left out'
                res.append(f'\n[... {len(gap) - (0 < pos and a < len(text)):,} {what} ...]\n'); n += 1; dropped += has
            else: res.append(gap)
        res.append(text[a:b]); pos = max(pos, b)
    return ''.join(res).rstrip('\n'), n, dropped, (shown, used, len(missing))


def _whole_copy(inst, bill, root=None):
    """(text, note, label) for the saved copy of the whole bill, uncut, or (None, why there is none, ''). The file name decides
    whose copy it is: this bill's (any naming style: ME_LD652_item19.pdf is ME-LD-652; CO-SB25-003-signed.pdf is
    CO-SB25-003; Congress's BILLS-118hjres44eh.txt is US-HJRES-44), another bill of the same state
    (shown, labelled: in Tennessee a bill and its companion share one printed document, so TN-SB-1568-2023's copy is
    TN-HB-1575-2023's; the label tells the reader, and the run prints a STORE NOTE), or another state's (refused).
    One legend everywhere (W1 2026-12-18): struck words [-...-], added words {+...+}, from HTML marks, California's
    blue italics, a PDF's drawn lines and Mississippi's [+...+]; a copy marked in its own printed style (CAPITALS,
    [brackets]) is passed through with its legend quoted (_read_copy, own_legend, D27). A copy with no marks gives way to a marked saved copy of the same bill (marked_sibling; the
    note names both). The cut over FULL_MAX is full_copy's; official_title reads this uncut text."""
    rel = ((inst.get('provenance') or {}).get('saved_copy') or {}).get('path')
    if not rel: return None, 'no saved copy of the whole bill is on file', ''
    path = rel if os.path.isabs(rel) else os.path.join(root or SAVED_ROOT, rel)
    if not os.path.exists(path): return None, f'the saved copy is not on this machine ({rel})', ''
    name = os.path.basename(path)
    m = re.match(r'([A-Z]{2})-([A-Z]+\d*)-0*(\d+)-', bill.upper())
    compact = re.sub(r'[^A-Z0-9]', '', name.upper())
    if name.upper().startswith(bill.upper() + '.') or (m and re.match(re.escape(m.group(1) + m.group(2)) + r'0*' + m.group(3) + r'(?!\d)', compact)) \
            or (m and m.group(1) == 'US' and re.search(r'-(\d{4})$', bill) and re.match(
                rf'BILLS-{(int(bill[-4:]) - 1789) // 2 + 1}' + re.escape(m.group(2)) + r'0*' + m.group(3) + r'(?!\d)', name.upper())):
        label = ''
    elif m and compact.startswith(m.group(1)):
        label = f'This copy is filed as {name}, not under this bill\'s own number: in some legislatures a bill and its companion share one printed document. If it does not match the bill above, answer from the operative text. '
    else: return None, f'the saved copy on file is another state\'s bill ({name})', ''
    text, note = _read_copy(path)
    if text is None: return None, note, ''
    kinds = _mark_kinds(text)
    own = text.startswith('Legend printed in this copy:')   # D27: an own-style copy is kept, never swapped (third review of #2319)
    if kinds < 2 and not own:
        sib = marked_sibling(path, bill)
        if sib:
            f, stext, sib_note = sib
            other = os.path.basename(f)
            same = _version_of(other, bill) == _version_of(name, bill)
            if not kinds and same:
                text, note = stext, (f'The copy on file ({name}) shows no change marks; this is another saved copy of the same bill '
                                     f'({other}), the same version, and it does. ' + sib_note)
            elif not kinds:
                # another version: the reader is told, and the label makes it count as not this copy's text, so
                # bill_table.words_source never takes deciding words from it (review of #2319)
                text, note = stext, sib_note
                label = (f'This copy is another version of this bill, saved as {other}: the copy on file ({name}) shows no change '
                         f'marks, and this one does. Its wording may differ from the version the votes were on. ')
            elif same and _mark_kinds(stext) > kinds:
                text, note = stext, (f'The copy on file ({name}) shows only {"added" if "{+" in text else "struck"} words; this is the same '
                                     f'version saved as {other}, which shows both struck and added words. ' + sib_note)
    return text, label + note, label


def full_copy(inst, bill, root=None):
    """(text, note, label) for the saved copy of the whole bill as the prompt shows it, or (None, why there is none, '').
    _whole_copy's text; over FULL_MAX, repeated sections are collapsed (never one that holds a mark the earlier one does
    not), then the copy is cut keeping its marked lines and its repeal clauses (_cut_keeping_marks, D47)."""
    text, note, label = _whole_copy(inst, bill, root)
    if text is None: return text, note, label
    note = note[len(label):]
    if len(text) > FULL_MAX:
        short, n = collapse_repeats(text)
        if n: text, note = short, note + f' {n} section(s) that repeat an earlier one are shown only as their differences from it.'
    if len(text) > FULL_MAX:
        text, n, dropped, (shown, chars, short) = _cut_keeping_marks(text, FULL_MAX)
        note += (f' It is cut at {FULL_MAX:,} characters.' if not n else
                 f' It is over {FULL_MAX:,} characters: {n} stretch(es) with no change marks are left out, each shown as "[...]".' if not dropped else
                 f' It is over {FULL_MAX:,} characters: {n} stretch(es) are left out, each shown as "[...]"; {dropped} of them hold change '
                 f'marks there was no room for, so not every change is shown.')
        if shown: note += (f' {shown} repeal clause(s) that fell in a stretch left out are shown anyway, {chars:,} characters beyond the '
                           f'{FULL_MAX:,} (a budget of their own, at most {PROTECT_MAX:,}).')
        if short: note += f' {short} repeal clause(s) had no room even so and are left out, each gap saying so: not every repeal is shown.'
    return text, label + note, label


ENACTING = re.compile(r'(?i)\bthe\s+people\s+of\s+the\s+(?:state|commonwealth)\s+of\s+[^:\n]{3,150}?\s(?:do\s+)?enacts?\b|\bB\s?E\s+I\s?T\s+(?:F\s?U\s?R\s?T\s?H\s?E\s?R\s+)?E\s?N\s?A\s?C\s?T\s?E\s?D\b|\bdo(?:es)?\s+enact\b'
                      r'|\b(?:state|commonwealth)\s+of\s+[A-Za-z ]{3,30}\s+enacts?\s*:|\benact\s*:')
TITLE_START = re.compile(r'(?im)^[ \t]*(?:\d+[ \t]+)?(?:LONG TITLE\b|A\s+BILL\b|AN\s+ACT\b|A\s+bill\s+(?:to|for)\b|To\s+(?:amend|enact|repeal|'
                         r'create|provide|prohibit|establish|require|modify|make|authorize|allow|permit)\b|Relating\s+to\b|CONCERNING\b)')
TITLE_STOP = re.compile(r"(?i)LEGISLATIVE\s+COUNSEL'?S\s+DIGEST")
TITLE_HEAD, TITLE_TAIL = 3_000, 1_000   # characters of a longer official title shown from its start and its end


def official_title(text):
    """The bill's official long title from the head of its copy, as one line, or '': from its first line ("To amend
    ...", "AN ACT relating to ...", "A bill to be entitled", "CONCERNING ...", Utah's "LONG TITLE") to the line of the
    enacting clause ("BE IT ENACTED", "do enact", "... enact:"; spaced letters too) or California's digest, both within
    the first 20,000 characters; the title ends where the enacting clause starts, on its line too (less a "SECTION 1."
    before it). Printed line numbers (at the start or end of at least 3 and most lines, counting up by one) are taken
    out; Utah's lists of sections affected end their lines in chapter numbers, which stay. A title over
    TITLE_HEAD + TITLE_TAIL characters keeps its start and end, the middle said to be left out. D47 (2026-12-20): the
    prompt showed only LegiScan's short title of OH-HB-348-2025 ("Regards duty to carry a concealed handgun license,
    notify police"); its official title says it repeals sec. 2923.111 "to repeal the changes made by S.B. 215"."""
    head = (text or '')[:20_000]
    e = ENACTING.search(head)
    s = TITLE_START.search(head, 0, e.start()) if e else None
    if not s: return ''
    end = e.start()
    last = head.rfind('\n', s.start(), end) + 1   # the enacting clause's own line: keep its words before the clause, less a section head
    if re.fullmatch(r'[ \t]*(?:\d+[ \t]+)?(?:SECTION|Section|SEC\.|Sec\.)[ \t]*\d+\.?[ \t]*', head[last:end]): end = last
    stop = TITLE_STOP.search(head, s.start(), end)
    if stop: end = stop.start()
    lines = [l for l in head[s.start():end].split('\n') if l.strip()]
    if not lines: return ''
    for pat in (r'^\s*(\d+)\s', r'\s(\d+)\s*$'):   # printed line numbers: on most lines, counting up by one
        nums = [int(m.group(1)) for m in (re.search(pat, l) for l in lines) if m]
        if len(nums) >= 3 and len(nums) >= 0.6 * len(lines) and sum(b == a + 1 for a, b in zip(nums, nums[1:])) >= 0.6 * (len(nums) - 1):
            lines = [re.sub(pat, ' ', l) for l in lines]
    lines = [l for l in lines if not re.fullmatch(r'\s*\d+\s*', l)]   # Florida numbers its blank lines too ("... date. 5")
    title = re.sub(r'\s+', ' ', ' '.join(lines)).strip()
    if len(title) > TITLE_HEAD + TITLE_TAIL:
        title = f'{title[:TITLE_HEAD]} [... {len(title) - TITLE_HEAD - TITLE_TAIL:,} characters of the title left out ...] {title[-TITLE_TAIL:]}'
    return title


FILED_FROM = {'texts': 'its first dated text', 'history-first-action': 'its first recorded action', '--dates': 'its date on file'}
NO_ACT_DATE = '(no dated act on file)'
ACT_VOTE, ACT_SPONSOR, ACT_OTHER = {'yea', 'nay'}, {'sponsor', 'author'}, {'signed', 'vetoed'}
PRIME = ('prime sponsor', 'author sponsor')   # a findings motion that opens so is the bill's prime sponsor (co sponsor lines name "prime" later)


def act_index(store, bills):
    """{bill: [finding]} for `bills`: every record finding in <store>/findings whose act is a vote, a sponsorship, a
    signature or a veto (abstentions and "other" are not acts on the bill), on any topic. Read once per run."""
    want, out = set(bills), {}
    for fp in sorted(glob.glob(os.path.join(store, 'findings', '*.json'))):
        try: fs = json.load(open(fp)).get('findings') or []
        except (OSError, ValueError): continue
        for f in fs:
            if f.get('kind') == 'record' and f.get('instrument_id') in want and (f.get('act') or '').lower() in ACT_VOTE | ACT_SPONSOR | ACT_OTHER:
                out.setdefault(f['instrument_id'], []).append(f)
    return out


def act_date(bill, inst, ds, dates, acts=()):
    """(earliest day or None, the prompt's act-date line value): the earliest act on file. Acts are the bill's record
    findings (`acts`, from act_index: the people we track, each act with its date and precision) and the roll calls in
    its instrument (votes[].date). A prime sponsor's sponsorship dated only to a year or month (the store's sponsor
    lists carry no day: the year is the bill id's, and a two-year session files a bill in the year before or after it,
    TN-SB-1830-2023 on 2024-01-23, HI-SB-416-2024 on 2023-01-20) takes the bill's filing date when that falls within a
    year of it (cited_law.bill_date_source: its first dated text in the LegiScan dataset under --ds, its first action,
    or its --dates row); a co-sponsor's never does (co-sponsors join later: TN-HB-1018-2022's three were added
    2022-04-18). An act still dated only to a period that could come before the earliest day is said so, unless that
    day is the filing (no act comes before it). Then the days with votes on file. D61 (2026-12-21):
    TN-SB-890-2021 was filed and sponsored 2021-02-10, before Tennessee's permitless carry took effect (2021-07-01),
    but its only saved copy is the 2022 chaptered act; with no date in the prompt the readers read it as a 2022 bill,
    under the optional permit (ruling gun-policy.s5-optional-permit-act-date decides by the date of the act)."""
    import cited_law
    filed, src = cited_law.bill_date_source(bill, ds, dates)
    day, coarse, vote_days = [], [], set()
    for v in inst.get('votes') or []:
        if isinstance(v, dict) and cited_law.real_date(v.get('date')):
            d = str(v['date']).strip(); day.append((d, 'a vote')); vote_days.add(d)
    for f in acts or ():
        act, d = (f.get('act') or '').lower(), str(f.get('date') or '').strip()
        kind = 'a vote' if act in ACT_VOTE else 'a sponsorship' if act in ACT_SPONSOR else f'a {"signature" if act == "signed" else "veto"}'
        if cited_law.real_date(d):
            day.append((d, kind))
            if act in ACT_VOTE: vote_days.add(d)
        elif re.fullmatch(r'\d{4}(?:-\d{2})?', d):
            prime = (f.get('motion') or '').strip().lower().startswith(PRIME)   # the store writes "prime sponsor, sponsor list (prime / co-sponsor)"
            if act in ACT_SPONSOR and prime and filed and abs(int(filed[:4]) - int(d[:4])) <= 1:   # the store's year is the bill id's: one session can span two
                day.append((filed, f"a sponsorship (the prime sponsor's, dated by the bill's filing: {FILED_FROM.get(src, 'its date on file')})"))
            else: coarse.append((d, kind))
    first = min(day)[0] if day else None
    if first:
        kinds = {k for d, k in day if d == first}
        what = ' / '.join(sorted(k for k in kinds if not any(o != k and o.startswith(k + ' ') for o in kinds)))   # "a sponsorship" inside "a sponsorship (the prime sponsor's ...)" is one (KY-HB-45-2020)
    early = [] if first and first == filed else sorted({(d, k) for d, k in coarse if not first or d < first[:len(d)] or first.startswith(d)})   # no act comes before the filing
    if not first and not early: return None, NO_ACT_DATE
    note = '; '.join(f'{k} on file is dated only to {d}' for d, k in early)
    vd = sorted(vote_days)
    tail = 'none' if not vd else f'on 1 day, {vd[0]}' if len(vd) == 1 else f'on {len(vd)} days, from {vd[0]} to {vd[-1]}'
    head = f'{first}, {what}' + (f'; {note}' if note else '') if first else f'no act on file is dated to the day; {note}'
    return first, f'{head}. Votes on file: {tail}.'


LEGEND_LINE = re.compile(r'(?i)\bCODING:|words (?:\W*\w+\W*){0,2}are (?:deletions|additions)|\bindicates? (?:new|deleted|matter)|\b(?:underscores|overstrikes)\W*\s+indicate')


def change_marks(text):
    """The bill's own change marks (change_runs) as a sorted tuple of runs, repeats kept, each with its whitespace folded and trimmed
    inside the marks ("[- prison or jail. -]" == "[-prison or jail.-]"), for comparing two bills."""
    return tuple(sorted(text[a:a + 2] + re.sub(r'\s+', ' ', text[a + 2:b - 2]).strip() + text[b - 2:b] for a, b in change_spans(text)))   # a list: a repeat counts


EXCERPT_CONTEXT = 1   # unchanged paragraphs kept either side of a marked one in marked_excerpt (W1 C2, DESIGN.md: ±1)


def marked_excerpt(inst, bill, root=None):
    """(text, note) for the bill-table author (W1 C2, 2026-12-18): the paragraphs of full_copy() that hold a change mark,
    with EXCERPT_CONTEXT paragraph(s) either side, each stretch left out shown as one "[... N characters with no change
    marks left out ...]" line. A paragraph is a block between blank lines (a copy with fewer than three: its lines);
    a mark that runs across paragraphs keeps every paragraph it touches. (None, why) when there is no copy, the copy is
    filed under another bill (it is not this bill's text: bill_table.words_source refuses it too), or it has no marks
    but a legend's (change_runs).
    The fill wave dropped the marks from operative_text on 12 states' briefs, so the table author never saw them
    (MS-SB-2105-2019 adds "pocket,"; DESIGN.md 2026-12-18)."""
    whole, note, label = full_copy(inst, bill, root)
    if whole is None: return None, note
    if label: return None, 'the saved copy is filed under another bill'
    runs = change_spans(whole)
    if not runs: return None, 'the saved copy shows no change marks'
    sep = r'\n[ \t]*\n' if len(re.findall(r'\n[ \t]*\n', whole)) >= 2 else r'\n'
    cuts = [(m.start(), m.end()) for m in re.finditer(sep, whole)]
    spans, at = [], 0
    for a, b in cuts: spans.append((at, a)); at = b
    spans.append((at, len(whole)))
    hit = [i for i, (a, b) in enumerate(spans) if any(s < b and e > a for s, e in runs)]
    keep = {j for i in hit for j in range(i - EXCERPT_CONTEXT, i + EXCERPT_CONTEXT + 1) if 0 <= j < len(spans)}
    out, gap, joiner = [], 0, '\n\n' if sep != r'\n' else '\n'
    for i, (a, b) in enumerate(spans):
        if i in keep:
            if gap: out.append(f'[... {gap:,} characters with no change marks left out ...]'); gap = 0
            out.append(whole[a:b])
        else: gap += b - a + len(joiner)
    if gap: out.append(f'[... {gap:,} characters with no change marks left out ...]')
    return joiner.join(out), note


SECTION_HEAD = re.compile(r'(?m)^(?:SECTION|SEC\.|Section|Sec\.)\s+\d+(?:\.\d+)*\.')
REPEAT_MIN = 0.8      # a section this alike (difflib ratio, words as passed) to an earlier one is shown as its differences
REPEAT_CONTEXT = 8    # words of unchanged text shown either side of each difference


def _as_passed(s):
    """The words of a marked text as it reads once passed: struck runs dropped, added marks taken off."""
    return re.sub(r'\[-.*?-\]', ' ', s, flags=re.S).replace('{+', '').replace('+}', '').split()


def _marks_of(s): return {re.sub(r'\s+', ' ', r) for r in MARK_RUN.findall(s)}


def collapse_repeats(text):
    """(text, n): a whole-bill copy with each section that repeats an earlier section (ratio >= REPEAT_MIN on the words
    as passed) replaced by its head line and its differences from that section; n is how many were replaced. California
    prints one code section up to eight times (SECTION 1, SEC. 1.1, 1.3, 1.5 for the bills it may be chaptered with,
    then SEC. 2 ... 2.5 for the version operative later): CA-AB-2629-2024's copy is 210,000 characters, and the 60,000
    cut dropped SEC. 2, whose one change (adding s. 1370.02, the new group) the readers then saw only in the digest
    (exam of 53, 2026-12-16). Used only when the copy is over FULL_MAX; an unchanged copy is returned with n = 0. A section
    holding a repeal clause (repealer_spans) is never collapsed: Ohio's "Section 2. That existing sections ... are hereby
    repealed." read as a repeat of "Section 1. That sections ... be amended", and California's "SEC. 27. Section 30400 of
    the Penal Code is repealed." as a repeat of the SEC. before it (D47, 2026-12-20)."""
    import difflib
    starts = [m.start() for m in SECTION_HEAD.finditer(text)]
    if len(starts) < 2: return text, 0
    parts = [text[:starts[0]]] + [text[a:b] for a, b in zip(starts, starts[1:] + [len(text)])]
    heads = [None] + [SECTION_HEAD.match(p).group(0) for p in parts[1:]]
    words = [None] + [_as_passed(p[len(h):]) for p, h in zip(parts[1:], heads[1:])]   # the head line is shown, not compared
    out, n = [parts[0]], 0
    for i in range(1, len(parts)):
        best, ratio = None, 0.0
        for j in range(1, i):
            if heads[j] is None or len(words[j]) == 0: continue
            if min(len(words[i]), len(words[j])) / max(len(words[i]), len(words[j])) < REPEAT_MIN: continue
            sm = difflib.SequenceMatcher(None, words[j], words[i], autojunk=False)
            if sm.quick_ratio() < REPEAT_MIN: continue
            r = sm.ratio()
            if r > ratio: best, ratio = j, r
        if best is None or ratio < REPEAT_MIN or _marks_of(parts[i]) - _marks_of(parts[best]) or repealer_spans(parts[i]):
            out.append(parts[i]); continue   # a mark of its own (W1 2026-12-18) or a repeal clause (D47) is never collapsed away
        a, b = words[best], words[i]
        lines = [f'{heads[i]} [This section repeats {heads[best]} above word for word (as passed), except:]']
        for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
            if op == 'equal': continue
            before = ' '.join(a[max(0, i1 - REPEAT_CONTEXT):i1]); after = ' '.join(a[i2:i2 + REPEAT_CONTEXT])
            lines.append(f'- where {heads[best]} reads "...{before} >>{" ".join(a[i1:i2])}<< {after}...", '
                         f'{heads[i]} reads ">>{" ".join(b[j1:j2])}<<".')
        out.append('\n'.join(lines) + '\n\n'); n += 1
    return ''.join(out), n


BACKEND = os.path.normpath(os.path.join(HERE, '..', '..'))
PDF_MARKS_TOOL = 'pdf-change-marks/1'


def pdf_marks(path, make=True):
    """(text, uncertain) from the PDF's `<pdf>.marks.json` (scripts/stage5/pdf-change-marks.ts), or None: no sidecar, one
    for other bytes (its pdf_sha256 is not the PDF's), another tool version, or no mark found (a PDF that draws no lines
    is read with pdftotext and said to carry no marks, as before). A missing or stale sidecar is made first with npx tsx
    from the backend folder, unless STAGE5_NO_NODE is set (the checks run without node_modules); a failure there is
    printed and the PDF is read as before. Exam of 53, 2026-12-16: ND-SB-2034-2019's added words were invisible."""
    import hashlib
    side = path + '.marks.json'
    sha = hashlib.sha256(open(path, 'rb').read()).hexdigest()

    def read():
        try: d = json.load(open(side))
        except (OSError, ValueError): return None
        return d if d.get('tool') == PDF_MARKS_TOOL and d.get('pdf_sha256') == sha else None
    d = read()
    if d is None and make and not os.environ.get('STAGE5_NO_NODE'):
        r = subprocess.run(['npx', 'tsx', 'scripts/stage5/pdf-change-marks.ts', os.path.abspath(path)], cwd=BACKEND,
                           capture_output=True, text=True)
        if r.returncode: print(f'PDF MARKS not read for {os.path.basename(path)}: {(r.stdout + r.stderr).strip()[-300:]}', file=sys.stderr)
        d = read()
    if not d or not (int(d.get('struck') or 0) + int(d.get('added') or 0)) or not (d.get('text') or '').strip(): return None
    return d['text'].strip(), int(d.get('uncertain') or 0)


def neutral_line(inst):
    """What a reader is told about why the bill was sent: a fixed line by category, never the flag's words (fix round
    1: on 149 of 377 past flags the author's answer survived any redaction). Category from structured fields only."""
    summary = 'NO BILL TEXT READ' in str((inst.get('provenance') or {}).get('fetched_by') or '')
    return NO_TEXT if summary or not (inst.get('operative_text') or '').strip() else NOT_PLACED


def bill_pattern(bill):
    """A regex for every form the rulings sheets name `bill` in: the row key (case folded), and the human form, type
    and number, as "SB 915", "SB-915", "SB915", "S.B. 915" or "H.R. 1" (leading zeros allowed). As in cite_named.py
    (and strangeBills in stage5Ingest.ts), a House or Senate "B" may be left out: "S 915" is SB 915. The year is not
    in the human form, so a same-numbered bill of another session is matched too: it is redacted as well, which
    hides one id too many, never one too few. The human form never matches inside another bill's full id: reading
    ND-HB-1365-2025 once turned IN-HB-1365-2023 into "IN-[a bill]-2023" (step lesson 2026-12-13, gun-policy 5-2), so a
    type right after a two-letter state code and a hyphen is not matched. Another session's full id stays whole too."""
    forms = [r'(?i:' + re.escape(bill) + r')']
    m = re.match(r'([A-Z]{2})-([A-Z]+)-(\d+)-', bill)
    if m:
        typ, num = m.group(2), str(int(m.group(3)))
        letters = lambda t: r'\.?\s?'.join(re.escape(c) for c in t) + r'\.?'
        types = [letters(typ)] + ([letters(typ[0])] if re.fullmatch(r'[HS]B', typ) else [])
        forms.append(r'(?<![A-Za-z0-9])(?<!\b[A-Za-z]{2}-)(?:' + '|'.join(types) + r')[\s.-]*0*' + num + r'(?![\d])')
    return re.compile('|'.join(forms))


REDACTED_BILL = '[a bill]'   # one token for every redacted bill: the reader cannot tell which bill a line was about


def redact_bill(text, pat):
    """The rulings text with the bill's own id, in every form `pat` matches, replaced by "[a bill]". The line, its rule
    text and its continuation lines stay. Fix round 3: dropping whole lines also dropped general rules that list
    example bills ("new duties for people the law already bars ... are direction only. CA-AB-732-2023, ..."), and the
    readers then read those bills at a rung (6 of 10 calibration-pilot misses)."""
    return pat.sub(REDACTED_BILL, text)


def for_the_runner(row):
    """A flag about a vote on an earlier version (a per_vote reading) is out of the readers' scope (spec §7)."""
    return row.get('per_vote') is not None or bool(EARLIER.search(row.get('flag') or ''))


# ---- the law a held bill repeals or deletes (cited-law spec 2026-12-15, step 5) ----

CITED_FOUND = '- {label} — {detail}, before this bill ({date}).'
CITED_NOT_FOUND = ('- {label} — not found: no wording proven to be from before this bill is on file. If the bill cannot be read '
                   'without it, answer cannot-read.')


# ---- the prior law on file (W1 C3b, 2026-12-18) ----
# Ruling gun-policy.s5-unshown-change-prior-law: when a bill's text cannot show what it changes (Tennessee prints no
# marks: "delete and substitute"; some CA/CO/SC/OR/MD copies), the law as it stood before the bill is quoted beside it.
# Chunk W1-C3 saved it from official state sources as `<bill>.prior-law.<section>.txt` beside the bill's instrument;
# until this chunk no tool read those files, so the readers never saw them.

PRIOR_FOUND = '- {section} — PRIOR LAW: the law as it stood before this bill, as of {as_of}. Source kind: {kinds}.'
CITED_AS_PRIOR = '- {label} — shown above as prior law ({section}), from the file on record; not repeated.'
PRIOR_KINDS = [   # (pattern on a `# source` line, kind); the first that matches
    (re.compile(r'(?i)web\.archive\.org|official-archived'), 'official code page, archived capture'),
    (re.compile(r"(?i)the bill's own"), "the bill's own official text"),
    (re.compile(r'(?i)public chapter|\bact \d+ of \d{4}|oregon laws|session laws?'), 'session law (an enacted act)'),
    (re.compile(r'(?i)as introduced|bill text'), "another bill's official text"),
    (re.compile(r'(?i)\bstatutes?\b|statute_web|codes?\.\w+\.gov|code of laws|revised code|\bcode\b'), 'official code'),
    (re.compile(r'(?i)fiscal note'), 'fiscal note'),
]


def prior_law_files(inst_path, bill):
    """The `<bill>.prior-law.*.txt` files beside the bill's instrument file, sorted."""
    if not inst_path: return []
    return sorted(glob.glob(os.path.join(os.path.dirname(inst_path), glob.escape(bill) + '.prior-law.*.txt')))


def prior_kind(line):
    return next((k for p, k in PRIOR_KINDS if p.search(line)), 'official document')


# A paragraph that begins "What the bill changes" (54 files; one "What the bill changes for someone with a gun in a
# vehicle:") is the researcher's summary of the bill, not the law, and can carry a reading of it: the readers see only
# the state's words (D34). It stays in the file. Every other paragraph stays: the neutral labels ("Md. Code ... as
# printed in the 2020 session statute text:", "T.C.A. ... (from Public Chapter ...)") and the state's own notes
# (C.R.S. "Source: L. 2003: ...", ORS "Note: ...").
OUR_PROSE = re.compile(r'^\s*What the bill changes\b')


def drop_our_prose(text):
    """text without its blank-line-separated paragraphs that OUR_PROSE matches; the rest byte for byte."""
    parts = re.split(r'(\n[ \t]*\n)', text)   # paragraphs at even indexes, their separators at odd ones
    keep, i = [], 0
    while i < len(parts):
        if OUR_PROSE.match(parts[i]):
            # the separator after it goes with it; at the end of the text, the one before (review of #2323: dropping both
            # glued the law paragraphs around a summary together)
            if i + 1 < len(parts): i += 2
            else:
                if keep: keep.pop()
                i += 1
            continue
        keep.append(parts[i]); i += 1
    return ''.join(keep)


def read_prior_law(path):
    """{section, as_of, sources: [(kind, url)], text} of a prior-law file. Header: every line that starts with `# `
    (first: `bill | prior law | section | as of ...`; `# source N: <what> | official <url> | ...`). Text: every other
    line, verbatim, less our own summary paragraphs (drop_our_prose), blank lines at either end left out."""
    lines = open(path, encoding='utf-8').read().split('\n')
    head = [l[2:] for l in lines if l.startswith('# ')]
    text = drop_our_prose('\n'.join(l for l in lines if not l.startswith('# '))).strip('\n')
    first = head[0].split(' | ') if head else []
    section = first[2].strip() if len(first) > 2 else os.path.basename(path).split('.prior-law.', 1)[-1][:-4]
    as_of = re.sub(r'^as of\s+', '', first[3].strip()) if len(first) > 3 else ''
    sources = []
    for h in head[1:]:
        m = re.match(r'source(?:\s+\d+)?(?:\s*\((?:[^()]|\([^()]*\))*\))?:\s*(.*)', h)
        if not m: continue
        url = re.search(r'https?://[^\s|]+', h)
        sources.append((prior_kind(m.group(1)), url.group(0).rstrip('.,;)') if url else ''))
    return {'section': section, 'as_of': as_of or 'not stated', 'sources': sources, 'text': text}


def prior_item(p):
    kinds = '; '.join(dict.fromkeys(k for k, _ in p['sources'])) or 'not stated'
    src = '\n'.join(f'  Source, {k}: {u or "no web address in the file"}' for k, u in p['sources']) or '  Source: not stated in the file'
    body = '\n'.join('  ' + l if l else l for l in p['text'].split('\n'))
    return PRIOR_FOUND.format(section=p['section'], as_of=p['as_of'], kinds=kinds) + f'\n{src}\n  ```text\n{body}\n  ```'


def prior_covers(section, need):
    """Does a prior-law file whose header names `section` quote the unit `need` (cited_law.find_needs) asks for? The
    section number of the need's key must stand in the header, whole (no subsection after it, or "(whole)") or with the
    need's own subsection; a California key also needs its code's name ("Penal Code 16520"); an act key "Act N of YYYY".
    What the header lists as not on file ("(partial: ... not on file)") is cut off first."""
    sec = re.split(r'(?i)\(partial\b', section)[0]
    key, unit = need['citation_key'], need.get('unit') or 'section'
    num = key.split(':', 1)[-1]
    m = re.fullmatch(r'act-(\d+)-(\d{4})', num)
    if m: return bool(re.search(rf'(?i)\bAct {m[1]} of {m[2]}\b', sec))
    m = re.fullmatch(r'([a-z][a-z-]*?)-(\d[\w.-]*)', num)
    code = None
    if m and key.startswith('ca:'): code, num = m[1].replace('-', ' '), m[2]
    want = re.findall(r'\(([^)]+)\)', unit) if unit not in ('section', 'act') else []
    for hit in re.finditer(rf'(?<![\w.-]){re.escape(num)}(?![\w-]|\.\d)', sec):
        if code and not re.search(rf'(?i)\b{re.escape(code)} code\s*$', sec[:hit.start()].rstrip(' §')): continue
        after = sec[hit.end():]
        if re.match(r'\s*\(whole\)', after) or not re.match(r'\s*\(', after): return True
        # review of #2323: a header lists chains, "(b)(5), (d) and (j)", "(b) lead-in, (b)(1) and (b)(2)"; one covers the
        # need when it is the need's chain or a broader part of it; a lead-in covers no deeper part
        if want and any(c == want[:len(c)] for c in header_chains(after)): return True
    return False


def header_chains(after):
    """The subsection chains a prior-law header lists right after a section number: "(b)(5), (d) and (j)" ->
    [['b', '5'], ['d'], ['j']]; a chain followed by "lead-in" quotes only its opening words and is left out."""
    out, pos = [], 0
    while True:
        m = re.match(r'\s*(?:,\s*and\s+|,\s*|and\s+)?((?:\([^)]+\))+)(\s+lead-in)?', after[pos:])
        if not m: return out
        if not m[2]: out.append(re.findall(r'\(([^)]+)\)', m[1]))
        pos += m.end()


def cited_block(bill, inst, store, ds, dates, state=None, saved_root=None, inst_path=None, stats=None):
    """(block text or "(none)", unresolved citation keys) for one bill. First, each prior-law file on record for the bill
    (read_prior_law: `<bill>.prior-law.*.txt` beside its instrument, W1 C3b) with its section, as-of date, source kind
    and URL, and its quoted text whole. Then each need of cited_law.find_needs is shown with a
    stored version that _cited_proof.covers() the bill's date (its proof detail, source URL and whole wording: for a
    deleted subsection, the whole section, labelled with the subsection), or as "not found" when a dead end younger than
    183 days is on file for that key, bill and date (a bill with no date: its "no date" dead end). A need whose unit a
    prior-law file quotes (prior_covers) is shown once, from the file, and says so. A need with none of these is
    unresolved: the lookup was skipped. The prior law is cut at PRIOR_MAX characters and the cited law at CITED_MAX,
    each on its own (D34), said so, naming the items cut. `stats`, a dict, gets 'needs' (the removal needs, reference
    kinds left out) and 'shown' (those shown whole: a covering version, or a prior-law file): text_fault reads them."""
    import cited_law, _cited_proof as pf
    if inst_path is None: inst_path = bill_table.instrument_paths(store).get(bill)
    priors = [read_prior_law(f) for f in prior_law_files(inst_path, bill)]
    needs, _ = cited_law.find_needs(bill, inst.get('operative_text') or '', state, marked=cited_law.marked_copy(inst, bill, saved_root))
    if stats is not None: stats.update(needs=sum(n['kind'] not in cited_law.REFERENCE_KINDS for n in needs), shown=0)
    if not needs and not priors: return '(none)', []
    d = cited_law.bill_date(bill, ds, dates) if needs else None
    items, labels, unresolved = [], [], []
    prior_items = [prior_item(p) for p in priors]   # their own budget, PRIOR_MAX (D34): prior law never eats the cited law's
    prior_labels = [f'prior law, {p["section"]}' for p in priors]
    whole = whole_prior_items(prior_items, PRIOR_MAX)   # a cut item covers no need (review of #2323)
    for n in needs:
        key, unit = n['citation_key'], n['unit']
        label = n['citation'] + ('' if unit in ('section', 'act') else f', {unit}')
        law = pf.load_law(store, n['scope'], key)
        vs = [v for v in (law or {}).get('versions') or [] if d and pf.covers(v, d)]
        dead = not vs and pf.recent_dead_end(store, key, bill, d)
        cover = next((p for p, w in zip(priors, whole) if w and prior_covers(p['section'], n)), None)
        if stats is not None and n['kind'] not in cited_law.REFERENCE_KINDS and (cover or vs): stats['shown'] += 1
        if cover and (vs or dead or n['kind'] not in cited_law.REFERENCE_KINDS):
            items.append(CITED_AS_PRIOR.format(label=label, section=cover['section'])); labels.append(label)
        elif vs:
            v = max(vs, key=lambda v: (v.get('provenance') or {}).get('fetched_at') or '')
            body = '\n'.join('  ' + l if l else l for l in (v.get('text') or '').split('\n'))
            items.append(CITED_FOUND.format(label=label, detail=v['proof']['detail'], date=d)
                         + f'\n  Source: {v["url"]}\n  ```text\n{body}\n  ```'); labels.append(label)
        elif dead:
            items.append(CITED_NOT_FOUND.format(label=label)); labels.append(label)
        elif n['kind'] in cited_law.REFERENCE_KINDS: continue   # optional (W1 C2): shown once proven, never blocks
        elif key not in unresolved: unresolved.append(key)
    block = '\n'.join(x for x in (cut_block(prior_items, prior_labels, PRIOR_MAX), cut_block(items, labels, CITED_MAX)) if x)
    return block, unresolved


def whole_prior_items(items, maximum):
    """[bool] per item: is it shown whole under `maximum`, counted as cut_block cuts (items joined by one newline)?"""
    at, out = 0, []
    for item in items:
        out.append(at + len(item) <= maximum); at += len(item) + 1
    return out


def cut_block(items, labels, maximum):
    """The items joined, cut at `maximum` characters, said so, naming each item the cut shortens or drops (final
    review T6: none is lost without a word)."""
    block = '\n'.join(items)
    if len(block) <= maximum: return block
    at, cut = 0, []
    for item, label in zip(items, labels):
        if at + len(item) > maximum: cut.append(label)
        at += len(item) + 1
    block = block[:maximum]
    if block.count('```') % 2: block += '\n  ```'
    return block + (f'\n\n(The law above is cut at {maximum:,} characters; the rest is not shown. Cut short or left out: '
                    f'{"; ".join(cut)}.)')


# ---- text faults: "cannot read the change" (ruling gun-policy.s5-unshown-change-prior-law, 2026-12-18) ----
PRIOR_STATUS_FILE = 'prior-law-status.tsv'   # in the source store: bill, status, reason (check_tools checks it against the files)
PRIOR_STATUSES = ('saved', 'partial', 'not-needed', 'not-found')
DECIDING_MISSING = 'deciding part not on file'   # a `partial` row whose reason starts so is held; any other partial is on file
TEXT_FAULT = 'cannot read the change'
TEXT_FAULT_FILE = 'text-fault.json'
# Head decision D38 (2026-12-19): the action-line rule (change_actions) holds a bill with NO status row only in a state
# whose grammar was checked against W1-C3's own calls. A review run over all 4,292 stored instruments found it wrong in
# GA, PA, MA, ND, WA, HI and others (conflict-repeal clauses, "by inserting ... the following section", "are each
# amended", printed line numbers). Elsewhere such a bill is read, with NO_OLD_LAW_NOTE in its prompt (as is any read
# bill with no marks, no prior law and no not-needed row, D39).
TEXT_FAULT_STATES = {
    'tn',   # 2026-12-19: on the 36 TN answer-key bills with no marks, the rule alone agreed with W1-C3 on all (32 needed
            # prior law, 4 not-needed); TN prints no marks at all, so every amending TN bill depends on it
    'sc',   # 2026-12-19: on the 11 SC answer-key bills with no marks, all agreed (3 Act 111 repeals needed, 8 new
            # articles/sections not-needed); round 2 fixed "may be amended" body phrases (SC-H-5202-2017)
}
NO_OLD_LAW_NOTE = ('The law as it stood before this bill is not on file either: if your answer turns on a change this text '
                   'cannot show, answer cannot-read.')   # <out>/<bill>/: written by prompts instead of the reader prompts; checker.py decide holds on it


def prior_law_status(store):
    """{bill: (status, reason)} from <store>/prior-law-status.tsv (`#` lines are notes); {} when the file is absent.
    ValueError on a row with a status not in PRIOR_STATUSES, no reason, or a bill twice."""
    f = os.path.join(store, PRIOR_STATUS_FILE)
    if not os.path.exists(f): return {}
    out = {}
    lines = [l for l in open(f, encoding='utf-8').read().split('\n') if l.strip() and not l.startswith('#')]
    if not lines or lines[0].split('\t')[:3] != ['bill', 'status', 'reason']: raise ValueError(f'{f}: the header must be bill, status, reason')
    for i, l in enumerate(lines[1:], start=2):
        c = l.split('\t')
        if len(c) < 3 or c[1] not in PRIOR_STATUSES or not c[2].strip() or c[0] in out:
            raise ValueError(f'{f}: row {i} ({c[0]}): status must be one of {", ".join(PRIOR_STATUSES)}, with a reason, once per bill')
        out[c[0]] = (c[1], c[2].strip())
    return out


def prior_status_problems(store):
    """[problem] of <store>/prior-law-status.tsv against the prior-law files: a `saved` or `partial` row with no
    `<bill>.prior-law.*.txt` beside the bill's instrument, a file whose bill has no row, or one whose row says it is
    not on file (not-needed, not-found). A file that does not read is one problem."""
    try: st = prior_law_status(store)
    except ValueError as e: return [str(e)]
    if not os.path.exists(os.path.join(store, PRIOR_STATUS_FILE)): return [f'{store}/{PRIOR_STATUS_FILE} is missing']
    have = {}
    for f in glob.glob(os.path.join(store, 'instruments', '*', '*.prior-law.*.txt')):
        have.setdefault(os.path.basename(f).split('.prior-law.')[0], []).append(f)
    out = [f'{b}: status {s} but no prior-law file beside its instrument' for b, (s, _) in sorted(st.items()) if s in ('saved', 'partial') and b not in have]
    out += [f'{b}: {len(fs)} prior-law file(s) but ' + (f'its row says {st[b][0]}' if b in st else 'no row in ' + PRIOR_STATUS_FILE)
            for b, fs in sorted(have.items()) if st.get(b, ('',))[0] not in ('saved', 'partial')]
    return out


_UNIT = r'(?:sections?|subsections?|subdivisions?|paragraphs?|subparagraphs?|items?|articles?|chapters?|parts?|subparts?|titles?|subtitles?)'
# "is" / "are" only: "may be amended", "shall not be repealed" are a bill's own words, never an action line (SC-H-5202-2017,
# HI-SB-1-2023, review of #2324)
_AMENDED = re.compile(r'(?i)\b(?:is|are)\s+(?:hereby\s+)?amended\b')
_TOP_UNIT = r'(?:sections?|articles?|chapters?|subchapters?|parts?|titles?|subtitles?)'   # a unit a reader can read alone
_NEW_UNIT = re.compile(rf'(?i)^\W*(?:and\s+supplemented\s+)?by\s+adding\b(?:(?!\bat\s+the\s+end\b).){{0,160}}?\bnew\s+{_TOP_UNIT}\b'
                       rf'|^\W*by\s+adding\s+(?:a\s+)?(?:sections?|articles?|chapters?|parts?)\s+\d')
_STRIKE = re.compile(r'(?i)\b(?:deleting|delete|striking|strike|substituting|substitute|repealing|removing|replacing|inserting|rewriting)\b')
_REMOVED = re.compile(r'(?i)\b(?:is|are)\s+(?:hereby\s+)?repealed\b|:\s*repealed\b|\bdeleted\s+in\s+(?:its|their)\s+entirety\b'
                      r'|\bamended\s+by\s+deleting\s+(?:the|said)\s+' + _UNIT + r'\s+in\s+(?:its|their)\s+entirety\b(?!\s+and\b)')
_INNER = re.compile(r'(?i)sub-§|¶|\bsub(?:sections?|divisions?|paragraphs?)\b|\bparagraphs?\b|\bitems?\b|\bclauses?\b|\([0-9a-z]{1,4}\)\s*,?\s*$')
_SUNSET = re.compile(r'(?i)^\W*(?:on\b|effective|as\s+of|(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\b)')
_ADDED = re.compile(r'(?i)\b(?:is|are)\s+(?:hereby\s+)?(?:added|enacted|created)\b')
# an action line NAMES the unit it acts on: "Section 16-23-20 of the 1976 Code is amended", "Act 111 of 2024 is repealed",
# "25 MRSA §2003-A ... is repealed"; Georgia's "All laws ... in conflict with this Act are repealed" names none (review of #2324)
_NAMED = re.compile(r'(?i)\b(?:sections?|articles?|chapters?|titles?|parts?|acts?|subsections?|subdivisions?)\s+\(?[0-9IVXLC]|§|\bcode\b'
                    r'|(?<![\w.-])\d+-\d+-\d+')   # a bare TN/SC section number, "2-7-112(c)(1), is amended" (second review of #2324)
_NEGATED = re.compile(r'(?i)\b(?:neither|nor|not|never|no)\b[^.;:]{0,25}$')   # "neither is amended": a note, not an action
# a printed line number inside an action phrase: "is 5 amended", "amended 12 by" (ND, GA, TN PDFs); never after any other
# word, so "Chapter 31, Title 23 of the 1976 Code" keeps its numbers
_LINE_NO = re.compile(r'(?i)\b(is|are|hereby|amended|by|and|repealed|reenacted) \d{1,3} (?=[a-z])')


def _subject(t, at):
    """The words of the sentence before position `at` (back to the last ". " before a capital, at most 200 characters)."""
    return re.split(r'\.\s+(?=[A-Z])', t[max(0, at - 200):at])[-1]
_CLAUSE_END = re.compile(r':|;|\.\s+(?=[A-Z(])')
_BARE_ADD = re.compile(r'(?i)\W*(?:and\s+supplemented\s+)?by\s+adding\s*')
_NEW_HEAD = re.compile(r'(?i):\s*["\u201c]?\s*(?:article|section|chapter|subchapter|part|subtitle|title|§)\s*\d')


def change_actions(text):
    """[(kind, words)] for each action line of a bill's text, its whitespace folded. kind:
      add     a NEW section or larger unit (article, chapter, part, title) printed whole: "Section 27575.1 is added to
              the Penal Code", "is enacted to read", "is created", "is amended by adding (the following as) a new
              section | article ...", "is amended by adding
              Article 2 to Chapter 31", "is amended by adding:" followed by an Article, Section, Chapter or Part heading;
      remove  a unit taken out whole: "is repealed" (never a sunset, "is repealed on July 1, 2030"), "Sec. 1 (...):
              repealed", "amended by deleting the section in its entirety";
      change  every other "is amended" (to read, as follows, by deleting ... and substituting, by inserting, by adding
              words "at the end of" an existing unit, or a new subsection, subdivision or paragraph inside an existing
              section), a subsection "is enacted" or "is added", "is repealed and replaced", "is rewritten".
    An action line uses "is" or "are" and names the unit it acts on (_NAMED: a numbered section, article, chapter, title,
    part or act, a §, or a code); a printed line number inside the verb phrase is skipped (_LINE_NO). Used by text_fault
    for a bill with no row in prior-law-status.tsv, in TEXT_FAULT_STATES only (D38); the evidence is in its docstring."""
    t = _LINE_NO.sub(r'\1 ', re.sub(r'\s+', ' ', text or ''))
    out = []
    for m in _AMENDED.finditer(t):
        if not _NAMED.search(_subject(t, m.start())) or _NEGATED.search(t[max(0, m.start() - 30):m.start()]): continue
        rest = t[m.end():m.end() + 240]
        e = _CLAUSE_END.search(rest); clause = rest[:e.start()] if e else rest
        words = t[max(0, m.start() - 70):m.end() + len(clause)].strip()
        removed = _REMOVED.search(t[max(0, m.start() - 10):m.end() + len(clause)])
        if removed and 'deleting' in removed.group(0).lower(): continue   # counted once, as a remove, below
        heading = bool(e) and _BARE_ADD.fullmatch(clause) and _NEW_HEAD.match(rest[e.start():])   # SC: "is amended by adding: Article 2 ..."
        out.append(('add' if (heading or _NEW_UNIT.match(clause)) and not _STRIKE.search(clause) else 'change', words))
    for m in _REMOVED.finditer(t):
        after = t[m.end():m.end() + 40]
        if _SUNSET.match(after) or not _NAMED.search(_subject(t, m.start()) + t[m.start():m.end()]): continue
        words = t[max(0, m.start() - 70):m.end()].strip()
        out.append(('change' if re.match(r'\W*and\s+(?:replaced|reenacted|re-enacted|the\s+following)\b', after, re.I) else 'remove', words))
    for m in _ADDED.finditer(t):
        subject = re.split(r'\.\s+(?=[A-Z])', t[max(0, m.start() - 160):m.start()])[-1]
        inner = _INNER.search(subject)   # "25 MRSA §2001-A, sub-§2 is enacted": a part of an existing section
        out.append(('change' if inner else 'add', t[max(0, m.start() - 70):m.end() + 30].strip()))
    return out


def text_fault(inst, bill, whole, inst_path, statuses, cited=None):
    """The reason a bill is a text fault, held as "cannot read the change" and never sent to the readers or the panel
    (ruling gun-policy.s5-unshown-change-prior-law: "until [the prior law] is on file the bill is a text fault"), or None.
    `whole` is full_copy()'s text (None: no copy); `statuses` prior_law_status(); `cited` cited_block's stats.
    A bill is read (None) when any of these holds, in order:
      1. the prompt shows change marks: full_copy's text or the stored operative text has a {+ +}/[- -] run
         (change_runs: a printed legend is no mark), or the copy marks changes in its own printed style (D27);
      2. its status is `not-needed` (the bill changes no existing words);
      3. a `<bill>.prior-law.*.txt` file is beside its instrument (prior_law_files), unless its status is `partial` with a
         reason that starts DECIDING_MISSING; a `partial` row whose reason does not say which part decides is on file
         (the W1-C3 rows record what is missing, never which part decides: TN-HB-40-2017, TN-HB-508-2017, TN-SB-445-2017);
      4. every action line of the bill (change_actions) adds or removes a whole unit, and every removal need of
         cited_block is shown whole from the store (a covering version or a prior-law file): the removed law is quoted;
      5. it has NO status row and either its state is not in TEXT_FAULT_STATES (D38: read, with NO_OLD_LAW_NOTE in its
         prompt) or no action line changes existing law: nothing but new units, or no action line.
    Otherwise it is a fault: a status row (`saved` with no file, `partial` with no file, `not-found`), or, with no row,
    an action line of kind change or remove, in a state of TEXT_FAULT_STATES. The rule for a bill with no row (future bills) reads the action lines, not
    the title. Evidence (2026-12-19, the 281 answer-key bills, TEXT-FAULT-RESULTS.md): on the 50 with no marks, the
    rule alone agrees with W1-C3's own call (prior law needed vs not-needed) on every bill but those listed there. A
    bill that only adds new sections prints them whole (CA "is added to the Penal Code", SC "is amended by adding
    Article 2", TN "adding the following as a new section": all not-needed in W1-C3); one that adds words "at the end
    of" an existing unit, swaps words, or adds a new subsection inside an existing section is read against the section
    it edits, which the text does not print: TN-HB-1018-2022 and TN-SB-890-2021 add a new subdivision "(3) The
    department shall charge a renewal fee of fifty dollars" to 39-17-1366(j); whether that raises a fee or sets a first
    one depends on the old (j), and Chris's answer moved from rung 4 to rung 3 once it was on file (a first version of
    this rule counted a new subsection as an add and read both; W1-C3 sought prior law for them, rightly)."""
    op = inst.get('operative_text') or ''
    if has_marks(whole or '') or (whole or '').startswith('Legend printed in this copy:') or has_marks(op): return None
    st, why = statuses.get(bill, (None, ''))
    if st == 'not-needed': return None
    if prior_law_files(inst_path, bill):
        if st == 'partial' and why.startswith(DECIDING_MISSING):
            return f'{TEXT_FAULT}: the text shows no change marks and the prior law on file lacks the part that decides ({why})'
        return None
    acts = change_actions((whole or '') + '\n' + op)
    if not st and bill[:2].lower() not in TEXT_FAULT_STATES: return None   # D38: grammar not verified here; read, with NO_OLD_LAW_NOTE
    if acts and cited and cited.get('needs') and cited.get('shown') == cited['needs'] and all(k != 'change' for k, _ in acts): return None
    if st: return f'{TEXT_FAULT}: the text shows no change marks and no prior law is on file (prior-law-status.tsv: {st}: {why})'
    hit = next((w for k, w in acts if k != 'add'), None)
    if hit: return f'{TEXT_FAULT}: the text shows no change marks, no prior law is on file, and the bill changes existing law ("{hit[:160]}")'
    return None


def old_law_note(inst, bill, whole, inst_path, statuses, cited=None):
    """NO_OLD_LAW_NOTE for a bill that is read although its prompt shows no change marks and no prior law, in every
    state (D38, D39: a TN/SC extract with no action line is read too), unless its status row says not-needed; else ''.
    full_copy's note already says the copy shows no marks. A bill whose cited-law block quotes every removed law (`cited`
    stats, text_fault rule 4) gets no note: it would contradict the law shown below (second review of #2324)."""
    if (statuses.get(bill) or ('',))[0] == 'not-needed' or prior_law_files(inst_path, bill): return ''
    if cited and cited.get('needs') and cited.get('shown') == cited['needs']: return ''
    if has_marks(whole or '') or (whole or '').startswith('Legend printed in this copy:') or has_marks(inst.get('operative_text') or ''): return ''
    return NO_OLD_LAW_NOTE


def fill(T, vals):
    slots = set(re.findall(r'\{\{([A-Z_]+)\}\}', T))
    if slots - set(vals): die(f'{TEMPLATE}: slot(s) with no value: {", ".join(sorted(slots - set(vals)))}. Nothing written.')
    if set(vals) - slots: die(f'{TEMPLATE}: the template lacks slot(s) {", ".join(sorted(set(vals) - slots))}. Nothing written.')
    return re.sub(r'\{\{([A-Z_]+)\}\}', lambda m: vals[m.group(1)], T)   # one pass: a bill text holding "{{" is left as it is


def prompts():
    import stage5_prompts as sp
    prof, table = load(opt('--profile', required=True, usage=USAGE), opt('--table', required=True, usage=USAGE))
    out = os.path.abspath(opt('--out', required=True, usage=USAGE))
    S, xx = prof['stage5'].rstrip('/'), unit_of(opt('--table'))
    cfg = sp.config(prof)
    store = opt('--store', bill_table.STORE); paths = bill_table.instrument_paths(store)
    sheet = os.path.join(S, 'coder-rulings.md')
    if not os.path.exists(sheet): die(f'{sheet} is missing: build it with `npm run rulings --prefix backend -- build --coder-sheet {S} --topic {prof["topic_key"]}`')
    mine = '{federal}' if xx == 'us' else f'state:{xx}'
    secs = [s for s in re.split(r'(?m)^(?=## )', open(sheet).read()) if s.startswith('## ') and ('{all}' in s.splitlines()[0] or mine in s.splitlines()[0])]
    flagged = sorted(b for b, r in table['bills'].items() if (r.get('flag') or '').strip())
    hidden = None
    lo = opt('--leave-out')   # decision checker spec §5.1: one bill, its own state section and sole lines left out
    if lo:
        if lo not in flagged: die(f'--leave-out {lo}: not a flagged bill of {opt("--table")}. Nothing written.')
        flagged = [lo]; cut_whole = _hide.on(out); twins = _hide.twins_of(opt(_hide.TWINS), lo) if cut_whole else []
        secs, lo_rec = _hide.leave_out(secs, lo, mine, twins) if cut_whole else leave_out(secs, lo, mine)
        hidden = cut_whole and [lo, *twins]
    elif _hide.FLAG in sys.argv: die(f'{_hide.FLAG} is a way to hide one bill: it needs --leave-out <bill>. Nothing written.')
    runner = [b for b in flagged if for_the_runner(table['bills'][b])]
    flagged = [b for b in flagged if b not in runner]
    gone = [b for b in flagged if b not in paths]
    if gone: die(f'{len(gone)} flagged bill(s) have no instrument file in {store}, e.g. {gone[0]}. Nothing written.')
    T = sp.template(sp.worktree(), TEMPLATE)
    if rr.setting(out): T = rr.add(T, sp.template(sp.worktree(), rr.TEMPLATE))   # the reader's record: off by default
    made, skipped, faults, faults_warn, unlooked, held = {}, [], [], [], [], {}
    ds, dates = opt('--ds'), opt('--dates')
    try: statuses = prior_law_status(store)
    except ValueError as e: die(f'{e}. Nothing written.')
    acts = act_index(store, flagged)   # D61: the dated acts on file, for the act-date line
    for b in flagged:
        row, inst = table['bills'][b], json.load(open(paths[b]))
        rosters, ids, names = people(S, inst)
        if not rosters: die(f'no roster in {S} (roster.tsv): the prompt cannot be proved to hold no person. Nothing written.')
        scrub, full = scrubber(ids, names)
        summary = 'NO BILL TEXT READ' in str((inst.get('provenance') or {}).get('fetched_by') or '')
        pat = bill_pattern(b)
        kind = ("The text below is the legislature's own SUMMARY of the bill, not the bill's text: no bill text was read."
                if summary else "The text below is the bill's operative text, as stored.")
        vals = {'TOPIC_KEY': prof['topic_key'], 'LADDER_TEXT': cfg['ladder_text'].strip(), 'RUNGS': str(cfg['rungs']),
                'RULINGS': scrub(redact_bill('\n'.join(secs), pat).strip(), True) or '(none)', 'BILL_ID': b,
                'QUESTION': neutral_line(inst), 'TEXT_KIND': kind,
                'TITLE': scrub(str(inst.get('title') or '')).replace('\n', ' '), 'TEXT': scrub(inst.get('operative_text') or '')}
        whole, note, label = full_copy(inst, b, opt('--saved-root'))
        if whole is None and 'another state' in note: faults_warn.append(f'STORE FAULT {b}: {note}: the readers get the stored text only')
        if label: faults_warn.append(f'STORE NOTE {b}: {label.split(":")[0]}')
        vals['FULL_KIND'] = (f'The whole bill, from the saved copy. {note}' if whole is not None else f'No whole-bill copy: {note}.')
        vals['FULL'] = scrub(whole) if whole is not None else '(none)'
        # D47: the official long title, from the head of the uncut copy (the cut may leave the head out); never a companion's
        long_title = official_title(_whole_copy(inst, b, opt('--saved-root'))[0]) if whole is not None and not label else ''
        vals['OFFICIAL_TITLE'] = scrub(long_title) if long_title else "(not found at the head of a saved copy of this bill)"
        vals['ACT_DATE'] = act_date(b, inst, ds, dates, acts.get(b))[1]   # D61: the date the ruling on acts reads (TN-SB-890-2021 class)
        stats = {}
        cited, open_keys = cited_block(b, inst, store, ds, dates, xx, opt('--saved-root'), paths[b], stats=stats)
        if open_keys: unlooked.append(f'cited law not looked up for {b}: {", ".join(open_keys)}. Run cited_law.py needs / locate / prove first.')
        why_fault = text_fault(inst, b, whole, paths[b], statuses, stats)
        if why_fault: held[b] = why_fault; continue   # no reader prompt: held as "cannot read the change" (checker.py decide, G0)
        extra = old_law_note(inst, b, whole, paths[b], statuses, stats)
        if extra: vals['FULL_KIND'] += ' ' + extra
        vals['CITED'] = scrub(cited)
        texts = {}
        vals['OUT'] = os.path.join(out, b, 'reader-1.json'); texts[1] = fill(T, vals)
        # reader 2 reads the same prompt re-ordered: the bill first, the rulings reversed (decision checker spec §4.1)
        r2 = scrub(redact_bill(reverse_rulings('\n'.join(secs)), pat).strip(), True) or '(none)'
        texts[2] = fill(reorder_template(T), {**vals, 'RULINGS': r2, 'OUT': os.path.join(out, b, 'reader-2.json')})
        why = (row.get('why') or '').strip()
        # the bill may be named only in its own section (id, title, text, the file to write): render without those
        rest = fill(T, {**vals, 'BILL_ID': '', 'TITLE': '', 'OFFICIAL_TITLE': '', 'ACT_DATE': '', 'TEXT': '', 'FULL_KIND': '', 'FULL': '', 'CITED': '', 'OUT': ''})
        if pat.search(rest): faults.append(f'{b}: the bill is still named outside its own section ("{pat.search(rest).group(0)}")')
        if hidden and (seen := _hide.left(vals['RULINGS'] + '\n' + r2, hidden[0], hidden[1:])): faults.append(f'{b}: hidden whole, but the rules still show {", ".join(sorted(set(seen)))}')
        # the template is ours and names no one: only what was filled in can hold a person (replay 2026-12-16: a
        # surname-only member "Read" matched the heading "# Read one bill" and refused MS-HB-786-2016)
        filled = {1: list(vals.values()), 2: [*vals.values(), r2]}
        for n, text in texts.items():
            left = [p.pattern for p in full if any(p.search(v) for v in filled[n])]
            if left: faults.append(f'{b} reader-{n}: a person is still in the prompt ({len(left)} pattern(s))')
            if len(why) >= 8 and why.lower() in text.lower(): faults.append(f'{b} reader-{n}: the table author\'s why is in the prompt')
        if len(texts[1].encode()) > MAX_PROMPT: skipped.append(b); continue
        made[b] = texts
    if unlooked: die('\n'.join(unlooked) + '\nNothing written.')
    if faults: die('blindness check failed:\n  ' + '\n  '.join(faults) + '\nNothing written.')
    jobs = ['name\tprompt_file\tmodel\ttools']
    for b, why in held.items():   # the record decide holds on; a prompt left from an earlier run is removed, never read
        os.makedirs(os.path.join(out, b), exist_ok=True)
        for n in (1, 2):
            if os.path.exists(os.path.join(out, b, f'reader-{n}.md')): os.remove(os.path.join(out, b, f'reader-{n}.md'))
        json.dump({'bill': b, 'kind': 'text-fault', 'reason': why}, open(os.path.join(out, b, TEXT_FAULT_FILE), 'w'), indent=1, ensure_ascii=False)
        if lo: json.dump(lo_rec, open(os.path.join(out, b, 'leave-out.json'), 'w'), indent=1, ensure_ascii=False)
    for b, texts in made.items():
        if os.path.exists(os.path.join(out, b, TEXT_FAULT_FILE)): os.remove(os.path.join(out, b, TEXT_FAULT_FILE))
        os.makedirs(os.path.join(out, b), exist_ok=True)
        for n, text in texts.items():
            f = os.path.join(out, b, f'reader-{n}.md'); open(f, 'w').write(text)
            jobs.append(f'read-{b}-{n}\t{f}\topus\tWrite')
        if lo: json.dump(lo_rec, open(os.path.join(out, b, 'leave-out.json'), 'w'), indent=1, ensure_ascii=False)
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, 'jobs.tsv'), 'w').write('\n'.join(jobs) + '\n')
    print('\n'.join(jobs))
    print(f'{len(made)} flagged bill(s), two readers each -> {out}/jobs.tsv; rulings sections {len(secs)}. '
          f'Run: python3 -I scripts/stage5/wave.py {out}/jobs.tsv --out {out}/wave --add-dir {out}', file=sys.stderr)
    for b in runner: print(f'left for the runner: {b} (a reading of a vote on an earlier version: not the readers\' scope)', file=sys.stderr)
    for b in skipped: print(f'SKIPPED {b}: the prompt is over {MAX_PROMPT} bytes; it stays flagged for Chris', file=sys.stderr)
    for w in faults_warn: print(w, file=sys.stderr)
    for b, why in held.items(): print(f'TEXT FAULT {b}: {why}. No reader prompt; checker.py decide holds it at G0 (text-fault).', file=sys.stderr)
    if held: print(f'{len(held)} text fault(s) held, not sent to the readers (ruling gun-policy.s5-unshown-change-prior-law)', file=sys.stderr)


# ---- settle ----

def settle():
    die('bill_readers.py settle is retired (decision checker spec 2026-12-16 §4.5): two readers agreeing is gate G0 of '
        'the checker, which also checks precedent, impact and a third model before it settles anything. Run '
        '`checker.py decide`, then `checker.py apply` (which needs "bill_readers_calibrated": true, Chris\'s switch). Nothing written.')


# ---- calibrate ----

def calibrate():
    truth, D = opt('--truth', required=True, usage=USAGE), opt('--dir', required=True, usage=USAGE)
    if opt('--rungs'):
        if not opt('--rungs').isdigit() or int(opt('--rungs')) < 1: die(f'--rungs {opt("--rungs")!r}: the ladder length')
        rungs = int(opt('--rungs'))
    elif opt('--profile'):
        import stage5_prompts as sp
        from session_card import load_profile
        rungs = sp.config(load_profile(os.path.abspath(opt('--profile'))))['rungs']
    else: die('calibrate needs the ladder length: --profile <json> (its coder-config.json) or --rungs <n>')
    rows = list(csv.DictReader(open(truth), delimiter='\t'))
    head = ['bill', 'chris_answer_value', 'chris_words']
    if not rows or list(rows[0].keys())[:3] != head: die(f'{truth}: the header must be {" ".join(head)} (tab-separated), with one row per bill')
    seen, bad = set(), []
    for i, r in enumerate(rows, start=2):
        b, v, w = (r.get('bill') or '').strip(), (r.get('chris_answer_value') or '').strip(), (r.get('chris_words') or '').strip()
        if not b: bad.append(f'line {i}: no bill')
        elif b in seen: bad.append(f'line {i}: {b} twice')
        if not answer_ok(v, rungs, truth=True): bad.append(f'line {i}: {v!r} is not rung 1..rung {rungs}, no-rung or cannot-read (ask-chris is a reader answer only)')
        if not w: bad.append(f'line {i}: no chris_words (his words go beside the mapping)')
        seen.add(b)
    if bad: die(f'{truth} does not read:\n  ' + '\n  '.join(bad))
    # The prompts write <run>/<xx>/<bill>/; a flat <dir>/<bill>/ is read too. With no truth bill's folder in either, the
    # run is refused, not scored 0 (pilot 2, 2026-12-16: 0/20, every file missing, until the files were copied flat).
    where = lambda b: next((d for d in (os.path.join(D, b), os.path.join(D, b[:2].lower(), b)) if os.path.isdir(d)), os.path.join(D, b))
    if not any(os.path.isdir(where(r['bill'].strip())) for r in rows):
        die(f'no reader file found under {D}: no truth bill has a folder <dir>/<bill>/ or <dir>/<xx>/<bill>/')
    n, agree, settled, right, misses, held, ducked = len(rows), 0, 0, 0, [], [], 0
    records = []
    for r in rows:
        b, v, w = r['bill'].strip(), r['chris_answer_value'].strip(), r['chris_words'].strip()
        ans, why = pair(where(b), b, rungs)
        if ans is None:
            got = [read_answer(os.path.join(where(b), f'reader-{k}.json'), b, rungs)[0] for k in (1, 2)]
            shown = [g['answer'] if g else '-' for g in got]
            misses.append(f'miss {b}: NO VERDICT ({"; ".join(why)}); reader 1 {shown[0]}; reader 2 {shown[1]}; Chris {v} ("{w}")'); continue
        records += rr.report(b, rr.faults(where(b), ans, rungs))
        a1, a2 = ans[0]['answer'], ans[1]['answer']
        if a1 in ABSTAIN or a2 in ABSTAIN:   # either abstains: settle holds the bill for Chris (bar of 2026-12-16)
            held.append(f'held {b}: ' + (f'both readers {a1}' if a1 == a2 else f'reader 1 {a1}, reader 2 {a2}') + f'; Chris {v} ("{w}")')
            if v != 'cannot-read': ducked += 1
            continue
        r1, r2 = (f'{x["answer"]}' + (f' ("{x["reasoning"].strip()}")' if (x.get('reasoning') or '').strip() else '') for x in ans)
        if a1 != a2: misses.append(f'miss {b}: readers split; reader 1 {r1}; reader 2 {r2}; Chris {v} ("{w}")'); continue
        agree += 1
        settled += 1
        if a1 == v: right += 1
        else: misses.append(f'miss {b}: settled against Chris; reader 1 {r1}; reader 2 {r2}; Chris {v} ("{w}")')
    rate = lambda k, d: f'{k}/{d} = {100 * k / d:.1f}%' if d else f'{k}/0 = n/a'
    kept = n - len(held)   # reader-reader agreement is over the bills not held (bar of 2026-12-16)
    ok = (settled >= MIN_EXAMINED and agree * 100 >= BAR * kept and right * 100 >= BAR * settled and ducked * 100 <= MAX_DUCKED * n)
    print(f'examined {n} (every bill in the truth file; a bill with a missing or malformed reader file is examined and not agreed)')
    print(f'reader-reader agreement: {rate(agree, kept)} (denominator: the {kept} examined bill(s) not held; a missing or malformed reader file counts against it)')
    print(f'reader-Chris agreement: {rate(right, settled)} (denominator: the {settled} bill(s) the readers settled, both valid and equal and not cannot-read; splits, no verdicts and held bills are not in it)')
    print(f'held: {len(held)} (a reader abstained, cannot-read or ask-chris: the bill stays flagged for Chris, as settle does); '
          f'{rate(ducked, n)} of the examined bills held where Chris gave a reading (at most {MAX_DUCKED}%)')
    for h in held: print(h)
    for m in misses: print(m)
    for r in records: print(r)   # only when the prompts asked for the record; it changes no count
    print(f'{len(misses)} miss(es). ' + (f'PASS: settled {settled} >= {MIN_EXAMINED}, both rates >= {BAR}%, held where Chris read <= {MAX_DUCKED}%.' if ok else
          f'NOT YET: needs settled >= {MIN_EXAMINED} (now {settled}), both rates >= {BAR}%, and held where Chris read <= {MAX_DUCKED}%. '
          'Stop 1 stays for this topic; file a step lesson on the reader prompt.'))
    sys.exit(0 if ok else 1)


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    {'prompts': prompts, 'settle': settle, 'calibrate': calibrate}.get(cmd, lambda: die('usage: ' + USAGE))()


if __name__ == '__main__':
    main()
