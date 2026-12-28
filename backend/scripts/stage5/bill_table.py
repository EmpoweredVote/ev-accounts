"""The bill table: one Opus reading of each core bill, made once per state before coding, then checked here.

usage: python3 -I bill_table.py check <table.json> [--store <source-store dir>] [--ids <ids file>] [--rungs 5] [--saved-root <dir>]
       python3 -I bill_table.py questions <table.json> --ids <ids file> [--store <dir>] [--rungs 5] [--out <questions.md>] [--state xx] [--stage5 <dir>]
       python3 -I bill_table.py join <table.json> <part file>... [--force]
       python3 -I bill_table.py settle <table.json> (<bill id>... | --all) --answer "<the ruling, or the runner's words>"
                                [--by readers|"Chris Andrews"|"Chris Cantrell"] [--quotes <dir>] [--rung <n|none> --deciding-words "…"]
                                [--saved-root <dir>] [--checks <json>]   (--by checker needs --quotes and --checks)
                                [--rulings <dir>] [--copies-checked "<why>"]   (a rung change: stale copies, below)
       python3 -I bill_table.py reopen <table.json> <bill id> --why "<the conflict>" --by checker
Deciding words must be in the operative text (as printed, or as passed when it keeps the change marks) or, failing that, in the bill's own saved copy as it reads once passed
(struck words dropped, added words kept; words_source). --saved-root is where saved_copy paths start (default ~/Documents/GitHub).

<table.json> is what the bill-table prompt (templates/stage5-bill-table-prompt.md) writes:
  {"topic_key": "gun-policy", "bills": {"MO-HB-1-2025": {"rung": 4, "deciding_words": "...", "why": "...", "flag": ""}}}
- rung: the rung a Yes on the bill supports, 1..--rungs, or null when a Yes supports no rung (direction only, off the
  question, or too mixed). A null rung needs a `why`.
- deciding_words: words copied from the bill's operative_text that decide the rung. They must be found there.
- flag: an OPEN question for the runner, or "". Any text here keeps the bill, and every person with an act on it, out
  of the record script (lane `flagged-bill`). Never write the answer into `flag`: use `settle`.
- question, answered (written by `settle`): the question that was asked and the answer that closed it.
- per_vote (optional, round three): {"rungs": [3, null], "note": "..."} when a ruling reads some vote on the bill differently
  from the row (a vote taken on an earlier text). `rungs` lists every rung one of its votes may carry, the row's own
  included. record-script.ts sends a person to Opus when one of those rungs would change their result. Write it at stop 1,
  with the ruling.
  per_vote.votes (optional, 2026-11-19): [{"date": "2018-02-02", "chamber": "House", "tally": "76-44", "rung": null}, ...]: the rung a
  Yes on THAT vote supports. record-script.ts reads a vote that fits exactly one entry (date, chamber, and tally when
  given) at that rung, so the person is not sent to Opus for it. Any other act on the bill is read as above. List every
  floor vote the ruling settles; take date, chamber and tally from the bill's stored votes.

votes      (set-up, before stop 1) lists every bill with a rung that an in-scope person has a Yea or Nay finding on and
           the datasets on disk (--ds, --state) hold no roll call for. Such a vote cannot be cited at the write, so the
           person is held: Maryland 2026-11-18, 20 people held at the write for a 2013 bill older than the data, and a
           second batch. It cannot tell whether the vote's own page is one the verifier reads (Kansas cited a 2015 bill page
           and held no one): it lists the bills, and the session checks. Exit 0 none, 1 some (listed, people to --out), 2 no verdict (no dataset, or no vote examined).
brief      one line per bill, so a session never pages full bill texts to find which ones matter:
           `brief <table.json> [--store <dir>] [--texts <dir>] [--out <md>]`. Title, characters of operative text, the
           saved text versions (introduced, committee amendment ...), the amendment headers the texts print, whether the
           bill has roll calls and whether they name members (a vote with no roster cannot be cited at the write), and the
           table's rung and flag. --texts defaults to legiscan/texts beside the table. Reads only; exit 0, or 2 when a
           table bill has no instrument file.
check      validates the table against the store: each bill has an instrument file, each rung is in range, each
           `deciding_words` is found in the bill's operative_text (whitespace and case folded). With --ids it also lists
           every on-topic bill those people have a finding on that the table leaves out. Exit 2 on any problem.
questions  writes the runner's questions: every flagged bill. Every person with a Yes act (yea, sponsor, author,
           signed) on ungated bills on BOTH sides of the middle rung — e.g. a Yes on a rung 2 bill and a Yes on a
           rung 4 bill — is a one-person case (spec 2026-12-11 section 6.4), not a question: each is appended to
           <stage5>/one-person-cases.tsv (one_person.py add, cause yes-both-sides-of-middle, the state as unit; --stage5
           defaults to the table's folder) and the file only counts them. A person already released (one_person.py
           recode) for the same findings is not added again. The state comes from --state or the table's
           name (bill-table-<xx>.json); with neither, both-sides people are refused (exit 1). Gated votes
           (multi-subject, near-unanimous) are left out, as the coder leaves them out. Exit 0; the counts are printed.
           It also runs `votes` (below) and adds its lines to the file.
settle     closes a flag: moves `flag` to `question`, writes --answer to `answered`, and empties `flag`. Name the bills,
           or pass --all for every flagged bill (one answer that covers them all). A named bill with no flag, an
           unknown bill or an empty answer is refused (exit 2) and nothing is written.
           `settle <table> <ids…> --answer "…" [--by readers|"Chris Andrews"|"Chris Cantrell"] [--quotes <path>]
           [--rung <n|none> --deciding-words "…" [--why "…"]] [--store <dir>]` (spec 2026-12-12 §7):
           (every settle also writes `settled_at`, iso UTC, on the row.)
           --by       who settled it, written to `settled_by` (default `runner`, as before). `readers` needs --quotes:
                      the folder of both bill readers' answer files (bill_readers.py), written to `quotes` as an
                      absolute path. Chris Andrews or Chris Cantrell may also settle a bill that is not flagged:
                      he overturns a reader-settled bill at the season approval, or a row answered at stop 1 on the
                      question sheets (no flag, empty `answered`; lesson 2026-12-13). Nobody else may.
                      When Chris changes the rung of a reader-settled bill, settle logs it in <table dir>/
                      reader-overturns.tsv and files a step lesson with both readers' reasoning (npm run lessons;
                      STAGE5_LESSONS_DIR overrides the folder; reference/bill-reader-learning.md, 2026-12-16).
           --rung     rewrites the row's `rung` (1..--rungs, or `none` for no rung), `deciding_words` (--deciding-words,
                      needed with it) and `why` (--why, else the answer). One bill only. Then `check` runs on the
                      rewritten row: deciding words not in the operative text, a rung out of range or a null rung with
                      no why is exit 2, and nothing is written.
           The values a settle replaces (the old `rung`, `deciding_words` and `why` when --rung is given; the old
           `question`, `answered`, `settled_by` and `quotes` when a settled bill is settled again) are appended to the
           row's `history` list, with the date. A plain settle of a flag with no --rung adds no history.
           Without --rung the rung is not changed: when a runner's answer changes it, pass --rung.
           A --rung that changes the rung first lists the stale copies of the old reading (lesson 2026-12-17 5-3):
           every line of coder-notes.md beside the table or one folder below that names the bill and is not marked
           SUPERSEDED, and every active ruling of the topic (--rulings, default the repo's) whose examples name it. Any
           copy refuses the settle (exit 2, nothing written) until each is marked SUPERSEDED, or --copies-checked "<why
           each still holds>" is passed (written to the row). --by checker never refuses: it writes the list to the
           row's `stale_copies`.
           --by checker (decision checker spec 2026-12-16 §4.5): the checker settles an all-pass decision; --checks is
                      its gate record (a JSON object), written to the row's `checks`. The overturn lesson below fires
                      for a checker-settled row as for a reader-settled one.
reopen     (decision checker §4.6) a checker-settled bill whose decision now conflicts with a precedent goes back on the
           flag ("checker decision reopened: <why>"), so its people are held again; rung, deciding words, why, the
           settle fields and `checks` go to `history`. Only a row settled by `checker`, only `--by checker`; else exit 2.
affected   after bills joined the table late (a searcher named them): `affected <table.json> <bill id>... --ids <ids
           file> [--out <ids file>]` lists who must be coded again: a person with a counted Yes act on one of
           those bills that HAS a rung, and a person whose ONLY findings on the topic are on them (their "no stance"
           can no longer stand, whatever the act). A no-rung bill moves no one else. A flagged bill is
           refused: settle it first. No one holds a finding on a named bill: exit 2, the pre-fill has not run since
           the bills joined the store.

Why: in Georgia the coders read the same 47 bills 204 times, and the rung each bill supports was argued afresh in
each batch; the both-sides people were found only at the early check (review 2026-11-12, change 2).
Florida, 2026-11-14: with no `settle`, a session appended "[Settled ...]" to the `flag` of all 149 rows, the record
script read every bill as unanswered and coded 0 of 154 people. `check` now refuses a flag that reads as answered.
"""
import csv, glob, json, os, re, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from _args import opt, positional
from _against import act_for_bill
import _door

HERE = os.path.dirname(os.path.abspath(__file__))
STORE = os.path.normpath(os.path.join(HERE, '..', '..', 'data', 'source-store'))
RULINGS = os.path.normpath(os.path.join(HERE, '..', '..', '..', '.claude', 'skills', 'season-topic-prep', 'rulings'))
USAGE = 'bill_table.py check|questions|join|settle|affected|votes|brief <table.json> [--ds <datasets dir> --state XX] [<bill id>... | --all] [--answer <text>] [--store <dir>] [--ids <file>] [--rungs 5] [--out <md>]'
ANSWERED = re.compile(r'\[\s*(settled|answered|resolved|ruled)\b|\bas recommended\b', re.I)  # an answer note, not a question that mentions a ruling
YES = {'yea', 'sponsor', 'author', 'signed'}


def fold(s): return re.sub(r'\s+', ' ', (s or '').replace('’', "'").replace('“', '"').replace('”', '"')).strip().lower()


def as_passed(marked):
    """A marked whole-bill copy as the bill reads once it passes: struck [-words-] dropped, added {+words+} kept without
    their marks. A struck word is not law after the bill, so it can never be a deciding word. Texas prints struck words in
    its own brackets too, "[[-21-]]": the pair goes whole (2026-12-21, TX-HB-2470-2025). A space a mark leaves before
    punctuation goes ("education{+, unless" reads "education, unless"; VA-HB-1876-2025)."""
    t = re.sub(r'(?s)\[\[-.*?-\]\]|\[-.*?-\]', ' ', marked or '')
    t = t.replace('{+', ' ').replace('+}', ' ')
    return re.sub(r'\s+(?=[,.;:)\]])', '', t)


def words_source(inst, bid, words, saved_root=None):
    """('operative text' | 'saved copy' | None, the pieces found in neither) for deciding words. The operative text is
    tried first; then the bill's own saved copy, as passed (as_passed), which the readers see whole: a reader's sentence
    from that copy could never settle before (HI-HB-1747-2024, may -> shall; final review 2026-12-15). A copy filed under
    a companion bill's number (bill_readers.full_copy's label) is not this bill's text and is not used."""
    pieces = [x for x in re.split(r'\s*(?:\.\.\.|…|\[…\])\s*', words) if x.strip()]
    text = fold(inst.get('operative_text'))
    passed = fold(as_passed(inst.get('operative_text')))   # a fill that kept the marks (briefs from 2026-12-18, W1 C2)
    missing = [x for x in pieces if fold(x) not in text and fold(as_passed(x)) not in passed]
    if not missing: return 'operative text', []
    import bill_readers   # here, not at the top: bill_readers imports this module
    whole, _, label = bill_readers.full_copy(inst, bid, saved_root)
    if whole and not label:
        law = fold(as_passed(whole))
        # a quote that kept the marks is read as passed too ("the sheriff [-may-] {+shall+} issue")
        if all(fold(x) in text or fold(as_passed(x)) in law for x in pieces): return 'saved copy', []
    return None, missing


# ---- the checker's quote step GQ (Claude only, D83; rules D89, D91) ----
# A quote is split into pieces at an ellipsis ("...", "…", "[…]", "[...]", Mississippi's "* * *"); the pieces may come
# in any order (a cited clause can quote two places: D91a). Matching is token by token on both sides: a whitespace-
# separated chunk loses its outer punctuation; a chunk with a digit is one token matched exactly, inner punctuation
# included ("$1.000" is not "$1,000", "922-g-4" is not "922(g)(4)"); any other chunk splits into its runs of letters, so
# case and quote styles (‘ ’ “ ”) fold. The bill text may carry one stray LOWERCASE lone letter between two of the
# quote's words (a PDF's strike letter: ND-HB-1163-2019 "guilty of r an infraction"), never "a" or "i" and never a
# letter that is a word of the quote: "class felony" does not match "class C felony" (D91d). A piece counts toward the
# anchor at QUOTE_MIN_WORDS tokens and QUOTE_MIN_CHARS characters: a shorter run ("the department shall") is found in
# nearly any bill by chance, so it proves nothing.
QUOTE_MIN_WORDS, QUOTE_MIN_CHARS = 4, 20
ELLIPSIS = re.compile(r'\s*(?:\.\.\.|…|\[…\]|\[\s*\.\.\.\s*\]|\*\s*\*\s*\*)\s*')
# a PDF's printed line numbers (at a line start, or alone on a line) and Tennessee-style page headers ("hb0040 000506 -2-")
_PAGE_HEAD = re.compile(r'(?i)\b[a-z]{1,4}\d{2,6}\s+\d{4,8}\s+-\s*\d{1,3}\s*-')
# Ohio's page head: "H. B. No. 382 Page 24" (or "Sub. S. B. No. 7 Page 3") and the version line under it
_OH_HEAD = re.compile(r'(?mi)^[ \t]*(?:(?:Sub|Am)\.[ \t]*)*[HS]\.[ \t]*[BJR]\.[ \t]*No\.[ \t]*\d+[ \t]+Page[ \t]+\d+[ \t]*\n'
                      r'(?:[ \t]*As (?:Introduced|Passed by the (?:House|Senate)|Reported by the [^\n]{0,80}|Enrolled|Adopted by [^\n]{0,80})[ \t]*$)?')
_MARKED = re.compile(r'\{\+|\+\}|\[-|-\]')
# The enacted official title (D91b) counts as an anchor; a staff summary never does. Per state, from the head of the
# saved copy (bill_readers.official_title, uncut): Utah's LONG TITLE is a General Description and Highlighted
# Provisions, a staff summary: no title. Everywhere else the title runs to the first summary marker (Colorado's "Bill
# Summary", Nevada's and California's "Legislative Counsel's Digest", any "digest", "synopsis", "summary", "highlighted
# provisions", "general description") and must open as a title does ("AN ACT", "A BILL", "To amend ...", "CONCERNING",
# "Relating to"); anything else is treated as a summary (when in doubt, not title).
NO_TITLE_STATES = {'UT'}
_SUMMARY_MARK = re.compile(r'(?i)\b(?:legislative\s+counsel\W{0,2}s?\s+digest|bill\s+summary|summary|digest|synopsis|'
                           r'highlighted\s+provisions|general\s+description)\b')
_TITLE_OPEN = re.compile(r'(?i)^\s*(?:\d+\s+)?(?:A\s+BILL\b|AN\s+ACT\b|To\s+[a-z]+\b|CONCERNING\b|Relating\s+to\b)')


def unpdf(text):
    """The text less printed line numbers and page headers (each is a line-layout fact, not the bill's words)."""
    t = _PAGE_HEAD.sub(' ', text or '')
    t = _OH_HEAD.sub(' ', t)
    t = re.sub(r'(?m)^[ \t]*\d{1,4}[ \t]*$', ' ', t)                 # a numbered empty line
    t = re.sub(r'(?m)^([ \t]*)\d{1,4}[ \t]+(?=\S)', r'\1', t)       # a number at the line start
    return re.sub(r'(?m)(?<=\S)[ \t]+\d{1,4}[ \t]*$', '', t)          # a number at the line end (Ohio)


def state_marks(bid, text):
    """A state's own deletion style as [-...-] marks, so as_passed drops it: Washington ((deleted)), Oregon [deleted]
    (not a [-mark-] or an ellipsis); Mississippi's "* * *" (where struck words were) becomes a space."""
    t = re.sub(r'\*\s*\*\s*\*', ' ', text or '')
    st = (bid or '')[:3]
    if st == 'WA-': t = re.sub(r'(?s)\(\((.*?)\)\)', lambda m: '[-' + m.group(1) + '-]', t)
    if st == 'OR-': t = re.sub(r'\[(?![-\[…])(?!\s*\.\.\.)([^\[\]]*)\]', lambda m: '[-' + m.group(1) + '-]', t)
    return t


def enacted_title(bid, whole):
    """The bill's enacted official title from its saved copy, or '' (see NO_TITLE_STATES above)."""
    import bill_readers
    if not whole or (bid or '')[:2] in NO_TITLE_STATES: return ''
    keep = bill_readers.TITLE_HEAD, bill_readers.TITLE_TAIL
    try:
        bill_readers.TITLE_HEAD = bill_readers.TITLE_TAIL = 10 ** 9   # whole, not the prompt's cut
        t = bill_readers.official_title(whole)
    finally: bill_readers.TITLE_HEAD, bill_readers.TITLE_TAIL = keep
    m = _SUMMARY_MARK.search(t)
    if m: t = t[:m.start()]
    return t if _TITLE_OPEN.match(t) else ''


def _toks(s, case=False):
    """Tokens (see above); `case` keeps a lone letter's case (bill text, for the stray-letter rule)."""
    out = []
    for chunk in (s or '').split():
        c = re.sub(r'^[^0-9A-Za-z]+|[^0-9A-Za-z]+$', '', chunk)
        if not c: continue
        if re.search(r'\d', c): out.append(c.lower()); continue
        out += [w if case and len(w) == 1 else w.lower() for w in re.findall(r'[A-Za-z]+', c)]
    return out


def _hays(texts):
    """' t1 t2 ... ' token strings of each text, with and without the PDF line layout removed (lone letters keep case)."""
    out = []
    for t in texts:
        if not t: continue
        for v in (t, unpdf(t)):
            h = ' ' + ' '.join(_toks(v, case=True)) + ' '
            if h.strip() and h not in out: out.append(h)
    return out


def _piece_re(words, quote_words):
    """A piece as a pattern over a hay string: a lone letter of the piece in either case; one stray lowercase letter
    of the bill allowed between two words, not "a", "i" or a lone-letter word of the quote."""
    stray = ''.join(sorted(set('bcdefghjklmnopqrstuvwxyz') - {w for w in quote_words if len(w) == 1}))
    tok = lambda w: f'[{w}{w.upper()}]' if len(w) == 1 and w.isalpha() else re.escape(w)
    gap = f' (?:[{stray}] )?' if stray else ' '
    # a piece may start inside a subsection chain: "(1) Except ..." quotes "(b)(1) Except ..." (TN-SB-1989-2023, W5)
    first = (r'(?:\S*\)\()?' if re.search(r'\d', words[0]) else '') + tok(words[0])
    return re.compile(' ' + gap.join([first] + [tok(w) for w in words[1:]]) + ' ')


def _passed(texts):
    """Each text as passed (struck words and the state's deletion style dropped), also with line numbers out first."""
    return [as_passed(t) for t in texts if t] + [as_passed(unpdf(t)) for t in texts if t]


def quote_check(inst, bid, quote, saved_root=None):
    """GQ's reading of one quote: {'pieces', 'long', 'found', 'anchored', 'operative', 'all_operative', 'why'}.
    found: every piece is in the bill's text OUTSIDE struck words (its operative text or its saved copy whole, title and
    summary included, as passed); a piece made only of struck words is not found (D91d). anchored (the standard rule,
    D91b): a long-enough piece is in the operative text as passed (the saved copy from its enacting clause on) or in the
    enacted official title (enacted_title; never a staff summary). operative: a long-enough piece is in the operative
    text. all_operative: every long-enough piece is (the strict design rule, --gq strict)."""
    import bill_readers
    pieces = [x for x in ELLIPSIS.split(quote or '') if _toks(x)]
    out = {'pieces': len(pieces), 'long': False, 'found': False, 'anchored': False, 'operative': False, 'all_operative': False, 'why': None}
    if not pieces: out['why'] = 'an empty quote (or only "...")'; return out
    qw = _toks(quote)
    words = [_toks(as_passed(state_marks(bid, x))) for x in pieces]
    pats = [_piece_re(w, qw) if w else None for w in words]
    long_ = [len(w) >= QUOTE_MIN_WORDS and len(' '.join(w)) >= QUOTE_MIN_CHARS for w in words]
    out['long'] = any(long_)
    op = state_marks(bid, inst.get('operative_text') or '')
    whole, _, label = bill_readers.full_copy(inst, bid, saved_root)
    whole = state_marks(bid, whole) if whole and not label else ''
    body = ''
    if whole:
        m = bill_readers.ENACTING.search(whole)
        if m: body = whole[m.start():]
        else:
            t = bill_readers.official_title(whole)
            body = re.sub(r'\s+', ' ', whole).replace(re.sub(r'\s+', ' ', t), ' ', 1) if t else whole
    own, ops, title = _hays(_passed([op, whole])), _hays(_passed([op, body])), _hays(_passed([enacted_title(bid, whole)]))
    hit = lambda p, hays: p is not None and any(p.search(h) for h in hays)
    found = [hit(p, own) for p in pats]
    opr = [lg and hit(p, ops) for p, lg in zip(pats, long_)]
    ttl = [lg and hit(p, title) for p, lg in zip(pats, long_)]
    out['found'] = all(found)
    out['operative'] = any(opr)
    out['anchored'] = any(o or t for o, t in zip(opr, ttl))
    out['all_operative'] = out['long'] and all(o for o, lg in zip(opr, long_) if lg)
    miss = [p for p, f in zip(pieces, found) if not f]
    if miss: out['why'] = 'a piece is not in the bill\'s text outside struck words: "' + re.sub(r'\s+', ' ', miss[0]).strip()[:80] + '"'
    elif not out['long']: out['why'] = f'no piece of the quote is {QUOTE_MIN_WORDS}+ words: too short to check'
    elif not out['anchored']: out['why'] = 'no piece is in the operative text or the enacted title (only in a summary or prior text)'
    return out


def quote_in_operative(inst, bid, quote, saved_root=None):
    """None when the quote passes the strict design rule (found, every long piece operative), else why."""
    r = quote_check(inst, bid, quote, saved_root)
    if r['why']: return r['why'] + ': "' + re.sub(r'\s+', ' ', quote or '').strip()[:120] + '"'
    if not r['all_operative']: return 'a piece of the quote is not in the operative text (strict rule): "' + re.sub(r'\s+', ' ', quote).strip()[:120] + '"'
    return None


def instrument_paths(store):
    return {os.path.basename(p)[:-5]: p for p in glob.glob(os.path.join(store, 'instruments', '*', '*.json'))}


def read_ids(path): return [x for x in open(path).read().split() if x]


def person_findings(store, pid, topic):
    p = os.path.join(store, 'findings', f'{pid}.json')
    if not os.path.exists(p): return []
    return [f for f in json.load(open(p))['findings'] if topic in (f.get('topic_keys') or [])]


def gated(f, topic): return (f.get('gate_by_topic') or {}).get(topic, 'none') != 'none'


def check(table, store, ids, rungs, saved_root=None):
    paths, problems = instrument_paths(store), []
    for bid, row in table['bills'].items():
        if bid not in paths: problems.append(f'{bid}: no instrument file in the store'); continue
        r = row.get('rung')
        if r is not None and (not isinstance(r, int) or not 1 <= r <= rungs): problems.append(f'{bid}: rung {r!r} is not 1..{rungs} or null')
        if r is None and not (row.get('why') or '').strip(): problems.append(f'{bid}: a null rung needs a why')
        pv = row.get('per_vote')
        if pv is not None and not (isinstance(pv, dict) and isinstance(pv.get('rungs'), list) and len(pv['rungs']) >= 2
                                   and all(x is None or (isinstance(x, int) and 1 <= x <= rungs) for x in pv['rungs']) and r in pv['rungs']):
            problems.append(f'{bid}: per_vote needs "rungs": two or more of 1..{rungs} or null, the row\'s own rung among them')
        vs = pv.get('votes') if isinstance(pv, dict) else None
        if vs is not None:
            ok = isinstance(vs, list) and vs and all(isinstance(v, dict) and re.fullmatch(r'\d{4}-\d\d-\d\d', str(v.get('date') or '')) and v.get('chamber') in ('House', 'Senate')
                                                      and 'rung' in v and v['rung'] in (pv.get('rungs') or []) and (v.get('tally') is None or re.fullmatch(r'\d+\D+\d+', str(v['tally']))) for v in vs)
            if not ok: problems.append(f'{bid}: per_vote "votes" needs entries {{"date": "YYYY-MM-DD", "chamber": "House"|"Senate", "rung": one of "rungs", "tally": "76-44" (optional)}}')
            else:
                keys = [(v['date'], v['chamber'], re.sub(r'\D+', '-', str(v.get('tally') or ''))) for v in vs]
                # two votes of one chamber on one day are told apart only by their tallies
                if len(set(keys)) < len(keys) or any(not k[2] and sum(1 for x in keys if x[:2] == k[:2]) > 1 for k in keys):
                    problems.append(f'{bid}: per_vote "votes" has two entries for one chamber on one day; give each its tally')
        flag = row.get('flag') or ''
        # Colorado 2026-11-19: the newest session's texts could not be fetched and seven bills were stored from the
        # legislature's own summary. A rung read from a summary is the runner's to check, bill by bill.
        if not flag.strip() and not (row.get('answered') or '').strip() and 'NO BILL TEXT READ' in str((json.load(open(paths[bid])).get('provenance') or {}).get('fetched_by') or ''):
            problems.append(f'{bid}: stored from a summary, no bill text read: its row needs a flag (the runner checks the rung at stop 1), then `settle`')
        if flag.strip() and ANSWERED.search(flag): problems.append(f'{bid}: the flag reads as answered ("{flag.strip()[-60:]}"); a flag is an open question. Close it with `settle`')
        elif flag and not flag.strip(): problems.append(f'{bid}: the flag is blank space, not ""')
        elif flag.strip() and (row.get('answered') or '').strip(): problems.append(f'{bid}: flagged and answered at once; a new question on a settled bill replaces `answered`')
        words = (row.get('deciding_words') or '').strip()
        if r is not None and not words: problems.append(f'{bid}: rung {r} with no deciding_words')
        if words:
            _, missing = words_source(json.load(open(paths[bid])), bid, words, saved_root)
            for piece in missing:
                problems.append(f'{bid}: deciding_words not in the operative text, nor in the bill\'s saved copy as passed: "{piece.strip()[:80]}"')
    if ids:
        seen = {}
        for pid in ids:
            for f in person_findings(store, pid, table['topic_key']):
                if f.get('instrument_id') and f['instrument_id'] not in table['bills']: seen.setdefault(f['instrument_id'], set()).add(pid)
        for bid, who in sorted(seen.items(), key=lambda x: -len(x[1])):
            problems.append(f'{bid}: {len(who)} person(s) have a finding on it; the table leaves it out')
    return problems


def questions(table, store, ids, rungs):
    """The flagged bills (questions for the runner) and the people with Yes acts on both sides of the middle rung.
    Spec 2026-12-11 section 6.4: a both-sides person is a one-person case, never a question: the caller adds each to
    one-person-cases.tsv and the --out file names none of them."""
    mid, topic, out = (1 + rungs) / 2, table['topic_key'], []
    flagged = [(b, r) for b, r in table['bills'].items() if (r.get('flag') or '').strip()]
    out.append(f'# Bill table questions ({topic})\n\n## Flagged bills ({len(flagged)})\n')
    out += [f"- **{b}** (rung {r.get('rung')}): {r['flag'].strip()}" for b, r in flagged] or ['- none']
    both = []
    for pid in ids:
        lo, hi, fids = set(), set(), set()
        for f in person_findings(store, pid, topic):
            row = table['bills'].get(f.get('instrument_id') or '')
            act = act_for_bill(f)  # a Yea to kill the bill is a No (_against.py)
            if not row or row.get('rung') is None or act not in YES or gated(f, topic): continue
            side = lo if row['rung'] < mid else hi if row['rung'] > mid else None
            if side is None: continue
            side.add(f"{f['instrument_id']} r{row['rung']} {f['act']}" + (' (against the bill)' if f.get('against_bill') else ''))
            if f.get('id'): fids.add(str(f['id']))
        if lo and hi: both.append((pid, sorted(lo), sorted(hi), sorted(fids)))
    out.append(f'\n## Yes on both sides of rung {mid:g}: one-person cases ({len(both)})\n')
    out.append(f'- {len(both)} person(s) added to one-person-cases.tsv (cause yes-both-sides-of-middle); not questions.' if both else '- none')
    return '\n'.join(out) + '\n', len(flagged), both


def affected(table, store, ids, bills):
    """Who must be coded again after `bills` joined the table. (1) A person with a counted Yes act on one of them that
    has a rung: a No, an absence, or any act on a no-rung bill cannot change a rung. Ohio 2026-11-16: three late bills,
    all no rung, 25 people coded again, 0 changed. (2) A person whose only findings on the topic are on these bills:
    before them the person had nothing on file and was coded "no stance", which an on-topic finding ends whatever the act.
    Colorado 2026-11-19: two members who sat only in the newest session voted No on the late bills, were not listed,
    and the early check stopped on their "no stance" codes."""
    unknown = [b for b in bills if b not in table['bills']]
    if unknown: raise SystemExit(f'not in the table: {", ".join(unknown)}')
    open_q = [b for b in bills if (table['bills'][b].get('flag') or '').strip()]
    if open_q: raise SystemExit(f'still flagged, settle first (the rung is not known yet): {", ".join(open_q)}')
    hit, touched, first = {}, set(), set()
    for pid in ids:
        other = False
        for f in person_findings(store, pid, table['topic_key']):
            bid = f.get('instrument_id')
            if bid not in bills:
                other = True  # any other finding on the topic, a vote or the person's own words: they were coded on it
                continue
            touched.add(pid)
            if table['bills'][bid].get('rung') is not None and act_for_bill(f) in YES and not gated(f, table['topic_key']):
                hit.setdefault(pid, set()).add(bid)
        if pid in touched and not other: first.add(pid)
    return hit, touched, first


def join(out, parts):
    """One table from the parts the bill-table wave wrote. Until 2026-11-21 every state joined them with a one-off script."""
    if os.path.exists(out) and '--force' not in sys.argv: raise SystemExit(f'{out} exists: a joined table is edited in place (settle, per_vote). Pass --force to join again; the old one is kept as .bak-join.')
    if len(parts) < 1: raise SystemExit('join needs the part files')
    topic, bills = None, {}
    for p in parts:
        t = json.load(open(p))
        if not isinstance(t.get('bills'), dict) or not t.get('topic_key'): raise SystemExit(f'{p} is not a bill-table part (topic_key and a "bills" object)')
        if topic not in (None, t['topic_key']): raise SystemExit(f'{p} is for {t["topic_key"]!r}, the parts before it for {topic!r}')
        topic = t['topic_key']; twice = sorted(set(bills) & set(t['bills']))
        if twice: raise SystemExit(f'{p} repeats {len(twice)} bill(s) of an earlier part, e.g. {twice[0]}. Nothing written.')
        bills.update(t['bills'])
    if os.path.exists(out): os.replace(out, out + '.bak-join')
    json.dump({'topic_key': topic, 'bills': bills}, open(out, 'w'), indent=2, ensure_ascii=False)
    print(f'joined {len(parts)} part(s): {len(bills)} bill(s) -> {out}')


BY = ('runner', 'readers', 'checker', 'Chris Andrews', 'Chris Cantrell')
CHRIS = ('Chris Andrews', 'Chris Cantrell')


def stale_copies(table_path, bill, topic, rulings_dir):
    """The copies of a bill's reading that a rung change leaves stale (lesson 2026-12-17 5-3: a coder-notes line older
    than the new row blanked two people): coder-notes.md lines that name the bill and are not marked SUPERSEDED, and the
    active rulings of the topic whose examples name it."""
    import _precedent, blocked
    key, out, d = bill.upper(), [], os.path.dirname(os.path.abspath(table_path))
    names = lambda text: any(m.group(0).upper() == key for m in _precedent.KEY.finditer(text))
    for f in sorted(glob.glob(os.path.join(d, 'coder-notes.md')) + glob.glob(os.path.join(d, '*', 'coder-notes.md'))):
        for n, ln in enumerate(open(f, encoding='utf-8'), 1):
            if 'SUPERSEDED' not in ln and names(ln): out.append(f'{f}:{n}: {ln.strip()[:160]}')
    for f in sorted(glob.glob(os.path.join(rulings_dir, '*.md'))):
        try: fm = blocked.front(f)
        except blocked.Unreadable: continue
        tp = fm.get('topics')
        if fm.get('status') == 'active' and (tp == 'all' or (isinstance(tp, list) and topic in tp)) and names(_precedent.instance_text(f)):
            out.append(f'ruling {fm["id"]} names it as an example ({f})')
    return out


def settle(table, bills, every, answer, by='runner', quotes=None, rung=None, words=None, why=None, store=STORE, rungs=5, saved_root=None, checks=None,
           table_path=None, rulings_dir=None, copies_checked=None):
    """Close the flags of `bills` (see the header). `rung` is the --rung text (None: not given). Exits 2, writing nothing,
    on any problem; returns the bills settled, the table changed in place."""
    import copy, datetime
    rows = table['bills']
    if not answer.strip(): raise SystemExit('settle needs --answer: the ruling, or the runner\'s words')
    if every == bool(bills): raise SystemExit('settle takes bill ids or --all, one of the two')
    if every: bills = [b for b, r in rows.items() if (r.get('flag') or '').strip()]
    flagged = lambda b: bool((rows[b].get('flag') or '').strip())
    bad = [f'{b}: not in the table' for b in bills if b not in rows]
    # An unflagged row is settled again only by Chris. That includes a row with an empty `answered`: one answered at
    # stop 1 on the question sheets (step lesson 2026-12-13, gun-policy 5-1: six ruled changes were refused here).
    bad += [f'{b}: has no flag to settle' for b in bills if b in rows and not flagged(b) and by not in CHRIS]
    if by not in BY: bad.append(f'--by {by!r}: one of {", ".join(BY)}')
    if by == 'readers' and not quotes: bad.append('--by readers needs --quotes: the folder of both readers\' answer files')
    if by == 'checker' and not (quotes and checks):
        bad.append('--by checker needs --quotes (the run folder of the bill) and --checks (the gate record, decision checker spec 4.5)')
    if checks is not None and not isinstance(checks, dict): bad.append('--checks: the file must hold a JSON object')
    if quotes and not os.path.exists(quotes): bad.append(f'--quotes {quotes}: no such file or folder')
    new_rung = None
    if rung is None and words is not None: bad.append('--deciding-words is given without --rung')
    if rung is not None:
        if rung.strip().lower() == 'none': new_rung = None
        elif rung.strip().isdigit() and 1 <= int(rung) <= rungs: new_rung = int(rung)
        else: bad.append(f'--rung {rung!r}: 1..{rungs} or none')
        if words is None: bad.append('--rung needs --deciding-words (the words of the operative text that decide it; "" for no rung)')
        if every or len(bills) != 1: bad.append('--rung rewrites one bill: name exactly one')
    if bad or not bills:
        for x in bad or ['no bill is flagged']: print(' ', x)
        sys.exit(2)
    as_int = lambda x: None if x in (None, '') else int(x) if str(x).strip().isdigit() else x
    copies = stale_copies(table_path, bills[0], table['topic_key'], rulings_dir or RULINGS) \
        if rung is not None and table_path and as_int(rows[bills[0]].get('rung')) != new_rung else []
    if copies:
        print(f'{bills[0]}: the rung changes, and {len(copies)} copy(ies) of the old reading name the bill:')
        for x in copies: print(' ', x)
        if by != 'checker' and not (copies_checked or '').strip():
            print('settle: mark each line SUPERSEDED (and fix or confirm each ruling example), or pass --copies-checked "<why each still holds>"; nothing written')
            sys.exit(2)
    new = copy.deepcopy(rows); day = datetime.date.today().isoformat()
    now = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')   # settled_at: close_state.py counts a run's reader-settled bills by it
    for b in bills:
        r = new[b]; old = {}
        if flagged(b): r['question'] = r['flag'].strip(); r['flag'] = ''
        else: old.update({k: r.get(k) for k in ('question', 'answered', 'settled_by', 'quotes', 'checks') if k in r or k != 'checks'})
        if rung is not None:
            old.update({k: r.get(k) for k in ('rung', 'deciding_words', 'why', 'deciding_source')})
            r['rung'], r['deciding_words'], r['why'] = new_rung, words.strip(), (why or answer).strip()
        if old: r.setdefault('history', []).append({**old, 'replaced': day})
        r['answered'] = answer.strip(); r['settled_by'] = by; r['settled_at'] = now
        if quotes: r['quotes'] = os.path.abspath(quotes)
        else: r.pop('quotes', None)
        if checks is not None: r['checks'] = checks
        else: r.pop('checks', None)
        r.pop('stale_copies', None); r.pop('copies_checked', None)
        if copies: r.update({'stale_copies': copies} if by == 'checker' else {'copies_checked': copies_checked.strip()})
    if rung is not None:
        b = bills[0]
        p = check({'topic_key': table['topic_key'], 'bills': {b: new[b]}}, store, [], rungs, saved_root)
        if p:
            for x in p: print(' ', x)
            print('settle: the rewritten row fails `check`; nothing written')
            sys.exit(2)
        if new[b]['deciding_words']:   # which text the words were found in: the operative text, or the saved copy as passed
            new[b]['deciding_source'] = words_source(json.load(open(instrument_paths(store)[b])), b, new[b]['deciding_words'], saved_root)[0]
        else: new[b].pop('deciding_source', None)
    table['bills'] = new
    return bills


def reopen(table, bill, why, by):
    """Decision checker spec 4.6: put a checker-settled bill back on the flag (its people are held again). Only a row
    whose settled_by is `checker`, and only by the checker; the old values go to the row's history. Exits 2, writing
    nothing, on any problem."""
    import datetime
    r = table['bills'].get(bill)
    bad = []
    if r is None: bad.append(f'{bill}: not in the table')
    elif r.get('settled_by') != 'checker': bad.append(f'{bill}: settled by {r.get("settled_by")!r}, not by the checker: only a checker decision is reopened')
    if by != 'checker': bad.append(f'--by {by!r}: only the checker reopens its own decisions')
    if not (why or '').strip(): bad.append('reopen needs --why')
    if bad:
        for x in bad: print(' ', x)
        sys.exit(2)
    keys = ('rung', 'deciding_words', 'why', 'deciding_source', 'question', 'answered', 'settled_by', 'settled_at', 'quotes', 'checks')
    old = {k: r[k] for k in keys if k in r}
    r.setdefault('history', []).append({**old, 'replaced': datetime.date.today().isoformat(), 'reopened': why.strip()})
    for k in ('question', 'answered', 'settled_by', 'settled_at', 'quotes', 'checks'): r.pop(k, None)
    r['flag'] = f'checker decision reopened: {why.strip()}'


OVERTURN_COLS = ['date', 'bill', 'readers', 'owner', 'quotes', 'reasoning_1', 'reasoning_2', 'lesson']


def learn_from_overturns(path, topic, before, after, bills, by):
    """Chris 2026-12-16: the skill learns from each correction. When Chris changes the rung of a bill the readers
    settled, log it in <table dir>/reader-overturns.tsv and file a step lesson (npm run lessons -- add; the folder is
    STAGE5_LESSONS_DIR when set, else the skill's). The settle is already written: a lesson that cannot be filed is
    reported with its command, never an error. Reference: reference/bill-reader-learning.md."""
    import datetime, shlex
    label = lambda r: 'no-rung' if r is None else f'rung {r}'
    for b in bills:
        old, new = before.get(b) or {}, after[b]
        if by not in CHRIS or old.get('settled_by') not in ('readers', 'checker') or old.get('rung') == new.get('rung'): continue
        q = old.get('quotes') or ''
        why = []
        for n in (1, 2):
            try: why.append((json.load(open(os.path.join(q, f'reader-{n}.json'))).get('reasoning') or '').strip())
            except (OSError, ValueError): why.append('')
        unit = (re.match(r'bill-table-([a-z]{2})\.json$', os.path.basename(path)) or [None, None])[1]
        what = (f'The topic owner overturned a reader-settled bill: {b}. The readers agreed on {label(old.get("rung"))}; '
                f'the owner\'s answer is {label(new.get("rung"))}. Reader 1: {why[0] or "(no reasoning)"} '
                f'Reader 2: {why[1] or "(no reasoning)"} Reader files: {q or "(none)"}.')
        change = ('Class this miss by the readers\' reasoning (reference/bill-reader-learning.md) and fix it where its '
                  'cause lives: a stale answer, a missing ruling, a stretched ruling, a text gap or a fact outside the bill.')
        cmd = ['npm', 'run', '-s', 'lessons', '--', 'add', '--topic', topic, '--stage', '5', '--what', what, '--change', change]
        if unit: cmd[cmd.index('--what'):cmd.index('--what')] = ['--unit', unit]
        if os.environ.get('STAGE5_LESSONS_DIR'): cmd += ['--lessons-dir', os.environ['STAGE5_LESSONS_DIR']]
        backend = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
        try:
            p = subprocess.run(cmd, cwd=backend, capture_output=True, text=True, timeout=120)
            m = re.search(r'wrote (\S+\.md)', p.stdout)
            lesson = m.group(1) if p.returncode == 0 and m else ''
        except (OSError, subprocess.TimeoutExpired): lesson, p = '', None
        log = os.path.join(os.path.dirname(os.path.abspath(path)), 'reader-overturns.tsv')
        new_file = not os.path.exists(log)
        with open(log, 'a', newline='') as fh:
            w = csv.writer(fh, delimiter='\t', lineterminator='\n')
            if new_file: w.writerow(OVERTURN_COLS)
            w.writerow([datetime.date.today().isoformat(), b, label(old.get('rung')), label(new.get('rung')), q, why[0], why[1], lesson])
        if lesson: print(f'lesson filed: {lesson} (the readers said {label(old.get("rung"))}; logged in {log})')
        else:
            err = (p.stdout + p.stderr).strip()[-300:] if p else 'npm did not run'
            print(f'lesson NOT filed for {b} ({err}); file it by hand from backend/: {shlex.join(cmd)}')


def votes_on_disk(table, store, ids, ds, state):
    """Votes of in-scope people on a bill WITH a rung, whose bill has no roll call in the datasets on disk.
    Returns (misses {bill: (reason, {person ids}, {those with no other such vote at that rung on disk})}, votes examined, bill files indexed, (first year, last year) with a roll call)."""
    idx, years = {}, set()
    for d in _door.files(ds, state, '*', '*', 'bill'):
        for n in sorted(os.listdir(d)):
            m = re.match(r'([A-Z]+)0*(\d+)\.json$', n)
            if not m: continue
            b = json.load(open(os.path.join(d, n)))['bill']; ss = b['session']
            span = (int(ss['year_start']), int(ss.get('year_end') or ss['year_start']), 1 if int(ss.get('special') or 0) else 0)
            idx.setdefault((m.group(1), int(m.group(2))), []).append((span, len(b.get('votes') or [])))
            if b.get('votes'): years.update(range(span[0], span[1] + 1))
    miss, seen = {}, 0
    for pid in ids:
        off, on_disk = [], set()   # this person's votes: (bill, why) with no roll call; (rung, act) that has one
        for f in person_findings(store, pid, table['topic_key']):
            bid, row = f.get('instrument_id') or '', table['bills'].get(f.get('instrument_id') or '')
            if f.get('act') not in ('yea', 'nay') or not row or row.get('rung') is None or gated(f, table['topic_key']): continue
            m = re.match(state.upper() + r'-([A-Z]+)-(\d+)-(?:SP(\d)-)?(\d{4})$', bid)
            if not m: continue   # another state's bill, or a federal one: not this state's datasets
            seen += 1
            y, sp = int(m.group(4)), 1 if m.group(3) else 0
            on = [v for (a, z, s), v in idx.get((m.group(1), int(m.group(2))), []) if a <= y <= z and s == sp]
            if any(on): on_disk.add((row['rung'], act_for_bill(f)))
            else: off.append((bid, 'the bill is on disk with no roll call' if on else 'the bill is not in the datasets on disk', (row['rung'], act_for_bill(f))))
        for bid, why, k in off:
            # "only": the person has no other vote of that kind at that rung with a roll call, so the seat would rest on it
            e = miss.setdefault(bid, (why, set(), set())); e[1].add(pid)
            if k not in on_disk: e[2].add(pid)
    return miss, seen, sum(len(v) for v in idx.values()), (min(years), max(years)) if years else None


def votes_report(table, store, ids, ds, state):
    """(lines, exit code, people) of the `votes` check: 0 none, 1 some, 2 no verdict."""
    miss, seen, nbills, span = votes_on_disk(table, store, ids, ds, state)
    # blind: no dataset for the state, or not one vote examined, would read as "nothing missing"
    if not nbills or not span: return [f'votes: NO VERDICT. No bill with a roll call for {state.upper()} under {ds}.'], 2, set()
    if not seen: return [f'votes: NO VERDICT. Not one vote of the {len(ids)} people on a bill with a rung was examined (wrong --ids, --store or table?).'], 2, set()
    L = [f'votes: {seen} vote(s) of {len(ids)} people on bills with a rung; roll calls on disk cover {span[0]} to {span[1]} ({nbills} bill files).']
    if not miss: return L + ['Every one is on a bill with a roll call on disk.'], 0, set()
    people = set().union(*(v[1] for v in miss.values()))
    L.append(f'{len(miss)} bill(s) with a rung have votes on file and NO roll call on disk; {len(people)} people ({len(set().union(*(v[2] for v in miss.values())))} have no other such vote at that rung).')
    for b, (why, who, alone) in sorted(miss.items(), key=lambda kv: -len(kv[1][1])): L.append(f'  {b}: {len(who)} people ({len(alone)} with no other such vote at that rung); {why}')
    L.append('CHECK before stop 1: can a vote on each bill be cited on a page the verifier reads (the profile\'s votes.floor_rule and gaps; the finding\'s own url)? '
             'Kansas 2015: yes, the bill page was cited and no one was held. Maryland 2013: no, 20 people were held at the write. '
             'If no, or not known: ask at stop 1 (read these votes now, or hold these people for a later batch).')
    return L, 1, people


AMENDMENT = re.compile(r'(?i)\b(committee|house|senate|floor|conference|substitute)\s+amendment\b(?:\s+((?-i:[A-Z]-[A-Z]\s+[HS]-\d+|[A-Z]\b)))?')  # "Committee Amendment C-A H-659" is Maine's label


def brief(table, store, texts):
    """(markdown, problems) for the `brief` command: one row per table bill, read from its instrument and saved texts."""
    paths, rows, problems = instrument_paths(store), [], []
    for bid in sorted(table['bills']):
        row = table['bills'][bid]
        if bid not in paths: problems.append(bid); rows.append(f'| {bid} | - | - | NO INSTRUMENT FILE | | | | |'); continue
        inst = json.load(open(paths[bid])); op = inst.get('operative_text') or ''
        files = sorted(glob.glob(os.path.join(texts, f'{bid}.*.txt')))
        txt = [f"{os.path.basename(f)[len(bid) + 1:-4]} {os.path.getsize(f) // 1000}k" for f in files]
        pdf = [os.path.basename(f)[len(bid) + 1:-4] + ' (pdf only)' for f in sorted(glob.glob(os.path.join(texts, f'{bid}.*.pdf'))) if not os.path.exists(f[:-3] + 'txt')]
        vers = ', '.join(txt + pdf) or 'none saved'
        heads = []
        for t in [op] + [open(f, errors='replace').read() for f in files]:
            for m in AMENDMENT.finditer(t):
                h = m.group(1).capitalize() + ' amendment' + (f' {m.group(2)}' if m.group(2) else '')
                if h not in heads: heads.append(h)
        heads = [h for h in heads if h.endswith('amendment') is False or not any(o != h and o.startswith(h) for o in heads)]
        votes = inst.get('votes') or []; named = [v for v in votes if v.get('members')]
        vcell = 'none' if not votes else f"{len(votes)} vote(s), {len(named)} with a roster" + ('' if named else ' (NO ROSTER)')
        title = (inst.get('title') or '').split('): ', 1)[-1].replace('|', '/')
        rung = row.get('rung'); flag = 'FLAG' if (row.get('flag') or '').strip() else ''
        rows.append(f"| {bid} | {'-' if rung is None else rung} | {flag} | {title[:70]} | {len(op)} | {vers} | {'; '.join(heads[:4]) or '-'} | {vcell} |")
    head = '| bill | rung | flag | title | op chars | texts | amendment headers | votes |\n|---|---|---|---|---|---|---|---|\n'
    nf = sum(1 for r in table['bills'].values() if (r.get('flag') or '').strip())
    return head + '\n'.join(rows) + f"\n\n{len(rows)} bills, {nf} flagged, {len(problems)} with no instrument file\n", problems


def main():
    every = '--all' in sys.argv
    if every: sys.argv.remove('--all')  # positional() reads the word after any --flag as its value
    cmd, path = positional(2, USAGE)[:2]
    if cmd == 'join': join(path, [a for a in sys.argv[3:] if not a.startswith('--')]); return
    table = json.load(open(path))
    store, rungs = opt('--store', STORE), int(opt('--rungs', '5'))
    ids = read_ids(opt('--ids')) if opt('--ids') else []
    if cmd == 'check':
        p = check(table, store, ids, rungs, opt('--saved-root'))
        for x in p: print(' ', x)
        nf = sum(1 for r in table['bills'].values() if (r.get('flag') or '').strip())
        print(f"{len(table['bills'])} bills, {len(p)} problem(s), {nf} flagged (open questions)" + (': the record script codes nobody with an act on a flagged bill' if nf else ''))
        sys.exit(2 if p else 0)
    if cmd == 'brief':
        texts = opt('--texts', os.path.join(os.path.dirname(os.path.abspath(path)), 'legiscan', 'texts'))
        md, bad = brief(table, store, texts)
        dest = opt('--out')
        if dest: open(dest, 'w').write(md); print(md.strip().splitlines()[-1] + f' -> {dest}')
        else: print(md)
        sys.exit(2 if bad else 0)
    if cmd == 'affected':
        if not ids: raise SystemExit('affected needs --ids')
        bills = positional(3, USAGE)[2:]
        hit, touched, first = affected(table, store, ids, bills)
        if not touched and opt('--none-ok') != 'yes':
            # Colorado 2026-11-19: `affected` said 0 for seven voted bills, because no finding existed on them yet
            print(f'NO VERDICT: none of {len(ids)} people holds a finding on any of the {len(bills)} bill(s). Findings are written by the '
                  'pre-fill: run topic:stage5-prefill for this unit again, now that the bills are in the store, then ask again. '
                  '(Bills nobody in the batch voted on or sponsored: pass `--none-ok yes`.)')
            sys.exit(2)
        again = sorted(set(hit) | first)
        dest = opt('--out')
        if dest: open(dest, 'w').write(''.join(p + '\n' for p in again))
        only_first = sorted(first - set(hit))
        print(f'{len(bills)} bill(s): {len(touched)} of {len(ids)} people hold a finding on one; {len(hit)} hold a counted Yes act on one WITH a rung; '
              f'{len(only_first)} more hold their first finding on the topic here; {len(again)} to code again' + (f' -> {dest}' if dest else ''))
        for b in bills: print(f"  {b}: rung {table['bills'][b].get('rung')}; {sum(1 for v in hit.values() if b in v)} with a counted Yes")
        if only_first: print('  first finding (a "no stance" code cannot stand): ' + ', '.join(only_first))
        print('Code again only the people listed. ' + ('None: no code can change, so no round is needed.' if not again else 'Run them as one round (run_state.py --round …).'))
        return
    if cmd == 'votes':
        ds, state = opt('--ds', required=True, usage=USAGE), opt('--state', required=True, usage=USAGE)
        if not ids: raise SystemExit('votes needs --ids')
        L, code, people = votes_report(table, store, ids, ds, state)
        dest = opt('--out')
        if dest and people: open(dest, 'w').write(''.join(x + '\n' for x in sorted(people))); L.append(f'People -> {dest}')
        print('\n'.join(L)); sys.exit(code)
    if cmd == 'questions':
        if not ids: raise SystemExit('questions needs --ids')
        md, nf, both = questions(table, store, ids, rungs)
        # the `votes` check rides along: the datasets sit beside the table (<stage5>/legiscan/ds) and the table is
        # bill-table-<xx>.json, unless --ds and --state say otherwise. Its lines join the questions file.
        ds = opt('--ds', os.path.join(os.path.dirname(os.path.abspath(path)), 'legiscan', 'ds'))
        st = opt('--state', (re.match(r'bill-table-([a-z]{2})\.json$', os.path.basename(path)) or [None, ''])[1])
        if both:
            # spec 6.4: each both-sides person is a one-person case (the spoke stays blank), never a runner question
            if not st: raise SystemExit('questions: both-sides people need a unit for one-person-cases.tsv: name the table bill-table-<xx>.json or pass --state xx; nothing written')
            import one_person
            s5 = opt('--stage5', os.path.dirname(os.path.abspath(path)))
            for pid, lo, hi, fids in both:
                one_person.add(s5, pid, st, 'yes-both-sides-of-middle', fids, f"r{'/'.join(sorted({x.split()[1][1:] for x in lo}))}|Yes on {', '.join(lo)}",
                               f"r{'/'.join(sorted({x.split()[1][1:] for x in hi}))}|Yes on {', '.join(hi)}", 'bill_table',
                               keep_released=True)   # a person released for these same findings is not held again
        vl, vcode, _ = votes_report(table, store, ids, ds, st) if st and (os.path.lexists(ds) or _door.homes(ds)) else (['votes: NOT CHECKED (no --ds/--state, and none found beside the table).'], 2, set())
        md += '\n## Votes with no roll call on disk\n\n' + '\n'.join(vl) + '\n'
        dest = opt('--out')
        if dest: open(dest, 'w').write(md)
        else: print(md)
        print(f'{nf} flagged bill(s)' + (f' -> {dest}' if dest else '') + f'; {len(both)} one-person case(s) (Yes on both sides of the middle)'
              + (f" -> {os.path.join(opt('--stage5', os.path.dirname(os.path.abspath(path))), 'one-person-cases.tsv')}" if both else ''))
        if vcode: print('\n'.join(vl))
        return
    if cmd == 'settle':
        import copy
        before = copy.deepcopy(table['bills'])
        done = settle(table, positional(2, USAGE)[2:], every, opt('--answer', ''), by=opt('--by', 'runner'), quotes=opt('--quotes'),
                      rung=opt('--rung'), words=opt('--deciding-words'), why=opt('--why'), store=store, rungs=rungs, saved_root=opt('--saved-root'),
                      checks=json.load(open(opt('--checks'))) if opt('--checks') else None,
                      table_path=path, rulings_dir=opt('--rulings'), copies_checked=opt('--copies-checked'))
        json.dump(table, open(path, 'w'), indent=1, ensure_ascii=False); open(path, 'a').write('\n')
        left = sum(1 for r in table['bills'].values() if (r.get('flag') or '').strip())
        print(f'settled {len(done)} bill(s); {left} still flagged')
        learn_from_overturns(path, table['topic_key'], before, table['bills'], done, opt('--by', 'runner'))
        return
    if cmd == 'reopen':
        reopen(table, positional(3, USAGE)[2], opt('--why', ''), opt('--by', ''))
        json.dump(table, open(path, 'w'), indent=1, ensure_ascii=False); open(path, 'a').write('\n')
        print(f'reopened {positional(3, USAGE)[2]}: flagged again; its people are held')
        return
    raise SystemExit(USAGE)


if __name__ == '__main__':
    main()
