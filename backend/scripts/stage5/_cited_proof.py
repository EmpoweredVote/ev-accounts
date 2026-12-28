"""The proofs of cited_law.py prove (spec 2026-12-15-cited-law-wording-design.md, step 3 item 4, and step 4): that a
statute section's saved official wording is the wording from BEFORE a bill's date, and the store writes.

A located record (one per citation, written by `locate` or a collector; controller ruling R3) is flat:
  {citation_key, kind: edition|history|act, url, start_words, end_words,
   edition: url2 (edition N+1, may be absent), cutoff, cutoff2   history: quote, cutoff (only for an older edition)
   act: act_date}                                                 or {citation_key, none: "<what was tried>"}

  prove_edition(loc, bill_date, pages, ds_root)  only for EDITION_SITES cut-offs (never the collector's); `cutoff <
                                                 bill_date < cutoff2` and N's whole wording == N+1's under norm; else the
                                                 no-session rule: sessions_active(...) == []; else the no-law rule
                                                 (no_law_proof, 2026-12-16): every law enacted in the window is on
                                                 file and names neither the section nor its chapter. On each page the anchors
                                                 must span the whole section the site's pattern marks (whole_section)
  prove_history(loc, bill_date, pages, ds_root)  the page shows the section as of a date at or after bill_date, quote is
                                                 on it, every year in quote < the bill's year, every full date < bill_date;
                                                 a current page needs its state's HISTORY_MARKER right after end_words,
                                                 and start_words right after its SECTION_HEADING (one first label at most)
  Every page is judged by the URL that served it (fetch's final URL; _save refuses another edition year).
  prove_act(loc, bill_date, pages, ds_root)      act_date < bill_date and on the page (the act's own text, cut at 60,000)
  covers(version, bill_date)                     the reuse rule (Review Focus 5, controller ruling R9)
  sessions_active(state, start, end, ds_root)    sessions with a bill action strictly inside (start, end), or None when
                                                 the LegiScan datasets on disk do not cover the window (ruling R8)

Each prove_* returns a LawVersion dict (the zod LawVersionSchema of backend/scripts/lib/sourceStore.ts) or raises
ProofError. `pages` is the raw folder `<research root>/cited-law/raw/<scope-dir>`; a page is saved there as
`<citation_key, ':' to '-'>@<proof date>.<html|pdf>`, and saved_copy.path is that path from `cited-law/` on.
"""
import datetime, glob, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import _door  # noqa: E402
from _cited_page import ProofError, extract, fetch, norm, page_text   # noqa: E402

SECTION_CAP, ACT_CAP = 12_000, 60_000
UNCAPPED = 10 ** 9   # extract() with no display cut: the bracket compares whole sections
FETCHED_BY = 'cited_law.py prove'
DEAD_END_DAYS = 183           # a dead end older than one season counts as absent
OPEN_STATES = re.compile(r'^9000\d\d$')   # <XX>-9000xx folders are our Open States conversions, not LegiScan (ruling R8)
DAY = re.compile(r'^\d{4}-\d{2}-\d{2}$')
YEAR = re.compile(r'(?<!\d)(1[6-9]\d\d|20\d\d)(?!\d)')
MONTHS = {m: i + 1 for i, m in enumerate(['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'])}
MON = r'(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?'
FULL_DATES = [   # (regex, (year group, month group, day group)); a month group that is a name is looked up in MONTHS
    (re.compile(r'(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)'), (1, 2, 3)),
    (re.compile(rf'\b{MON}\s+(\d{{1,2}}),?\s+(\d{{4}})', re.I), (3, 1, 2)),
    (re.compile(rf'(?<!\d)(\d{{1,2}})(?:st|nd|rd|th)?\s+(?:day of\s+)?{MON},?\s+(\d{{4}})', re.I), (3, 2, 1)),
    (re.compile(r'(?<!\d)(\d{1,2})/(\d{1,2})/(\d{4})(?!\d)'), (3, 1, 2)),
]


def today(): return datetime.date.today().isoformat()


def _day(s, what):
    if not DAY.match(str(s or '')): raise ProofError(f'{what} is not a YYYY-MM-DD date: {s!r}')
    return s


def section_number(key):
    """The number the section heading carries: fl:790.33 -> 790.33, me:25-2003-A -> 2003-A, us:18-922 -> 922,
    ca:penal-12021.5 -> 12021.5, sc:act-111-2024 -> 111, tn:39-17-1313 -> 39-17-1313."""
    state, rest = key.split(':', 1)
    if rest.startswith('act-'): return rest.split('-')[1]
    if state in ('me', 'us'): return rest.split('-', 1)[1]
    if state == 'ca': return rest.rsplit('-', 1)[1]
    return rest


def full_dates(s):
    """Every full date written in s, as YYYY-MM-DD (unreadable ones are skipped; years are checked separately)."""
    out = []
    for rx, (y, m, d) in FULL_DATES:
        for g in rx.finditer(s or ''):
            mon = g.group(m)
            mon = MONTHS.get(mon[:3].lower()) if not mon.isdigit() else int(mon)
            try: out.append(datetime.date(int(g.group(y)), int(mon), int(g.group(d))).isoformat())
            except (TypeError, ValueError): continue
    return out


def _save(loc, pages, url, when):
    """Fetch url into pages as <key>@<when>.<sha8>.<ext> (the sha in the name: a refetch never overwrites the file an
    older version's saved_copy points to); (page text, saved_copy dict, saved path, final URL). Final review I4: the
    page is judged by the URL that served it. When that final URL names an edition year (edition_year) and it is not
    the year the record's URL names, the page is another edition than the record claims: refused. Final review N3: for
    an EDITION_SITES state a final URL that names no edition year (a redirect to the site's undated page, its current
    edition) is refused too; other states (act pages, current-law pages) skip this."""
    state = loc['citation_key'].split(':')[0]
    ext = 'pdf' if url.lower().split('?')[0].endswith('.pdf') else 'html'
    base = f"{loc['citation_key'].replace(':', '-')}@{when}"
    path, sha, final = fetch(url, pages, f'{base}.fetching.{ext}', state)
    fy, ry = edition_year(state, final), edition_year(state, url)
    if fy is None and state in EDITION_SITES:
        os.remove(path)
        raise ProofError(f'the page was served from {final}, which names no edition year ({state} publishes by edition year; the '
                         f'record\'s URL names {ry or "none"}): {url}')
    if fy is not None and fy != ry:
        os.remove(path)
        raise ProofError(f'the page was served from {final}, which names the edition year {fy}, not the year of the record\'s URL '
                         f'({ry or "none"}): {url}')
    name = f'{base}.{sha[:8]}.{ext}'
    os.replace(path, os.path.join(pages, name))
    rel = '/'.join(['cited-law', 'raw', os.path.basename(os.path.normpath(pages)), name])
    return page_text(os.path.join(pages, name))[0], {'path': rel, 'sha256': sha}, os.path.join(pages, name), final


def effective_url(url):
    """The URL a page is judged by: the URL itself, or in test mode (STAGE5_TEST=1) for a file:// URL the
    STAGE5_TEST_EFFECTIVE stand-in that fetch() also uses."""
    if url.startswith('file://') and os.environ.get('STAGE5_TEST') == '1': return os.environ.get('STAGE5_TEST_EFFECTIVE') or url
    return url


YEAR_SEGMENT = re.compile(r'/(\d{4})(?=/|$)')


def url_years(url):
    """The 4-digit path segments of url (/Laws/Statutes/2019/790.33 -> ['2019'])."""
    from urllib.parse import urlsplit
    return YEAR_SEGMENT.findall(urlsplit(url).path)


# ---------- dated editions (Task 5; controller ruling R13a) ----------
# A site that publishes the code by edition year. For each: url(year, key rest) builds the edition's page for a
# section; cutoff(year) is the date of the last law that edition holds, or None where it is not verified (then neither
# `locate` nor `prove` uses that edition); year_of reads the edition year from the site's own URL form; start(num) and
# end are the raw-HTML patterns of the section on that page, from which `locate` takes the anchors (None: not used).
# Every cut-off was checked on the live site with curl on 2026-12-15, judged by content (never WebFetch):
#
# fl  https://www.flsenate.gov/Laws/Statutes says "The Florida Statutes are updated annually after the conclusion of a
#     regular legislative session, typically published in July/August", and the Preface
#     (/PublishedContent/Laws/Statutes/Links/Preface_to_the_Florida_Statutes__2025_.pdf) says the standing provisions
#     "are combined with the laws of a general and permanent nature enacted during the current legislative session.
#     The final product is the Florida Statutes." So an edition counts from its year's LAST law, which is not June 30.
#     The event that counts is the governor's approval ("Approved by Governor", or "Became Law without Signature"): the
#     day the law is enacted. The chapter number is assigned days later and is not the event. On a bill page
#     (/Session/Bill/<year>/<number>) the history is a table, and the date is the cell BEFORE the action: HB 385 (2019)
#     reads "7/3/2019 • Approved by Governor" then "7/8/2019 • Chapter No. 2019-169"; HB 7015 (2020) "9/18/2020 •
#     Approved by Governor" then "9/21/2020 • Chapter No. 2020-183"; SB 892 (2025) "7/2/2025 • Approved by Governor".
#     Ch. 2020-183 is in the history of s. 119.071 in the 2020 edition (/Laws/Statutes/2020/119.071), so the edition
#     holds laws approved in September. Each date below is the latest approval among the laws of the sessions held in
#     that year before July 31 (the edition is "typically published in July/August", so a November or December
#     special session's laws are in the next edition; 2020: its regular session, presented late). Every date is the
#     approval cell of that bill's own page on flsenate.gov (fetched 2026-12-15, one request at a time, waiting out
#     every 429), and the year's highest-numbered chapter law of those sessions is quoted beside it, approved no later:
#       2018 /Session/Bill/2018/1383 "4/6/2018 • Approved by Governor" (ch. 2018-160); top chapter /2018/6545 ch. 2018-193
#            "3/23/2018 • Approved by Governor"
#       2019 /Session/Bill/2019/385 "7/3/2019 • Approved by Governor" (ch. 2019-169)
#       2020 /Session/Bill/2020/7015 "9/18/2020 • Approved by Governor" (ch. 2020-183)
#       2021 /Session/Bill/2021/6511 "6/29/2021 • Approved by Governor" (ch. 2021-267); top chapter /2021A/8 ch. 2021-271
#            "5/25/2021 • Approved by Governor"
#       2022 /Session/Bill/2022/226 "6/10/2022 • Approved by Governor" (ch. 2022-188); top chapter /2022D/4 ch. 2022-269
#            "5/26/2022 ... Approved by Governor"
#       2023 /Session/Bill/2023/1121 "6/30/2023 • Approved by Governor" (ch. 2023-316); top chapter /2023/1645 ch.
#            2023-348 "6/28/2023 • Approved by Governor"
#       2024 /Session/Bill/2024/1347 "6/28/2024 • Approved by Governor" (ch. 2024-276); top chapter /2024/6007 ch.
#            2024-299 "6/21/2024 • Approved by Governor"
#       2025 /Session/Bill/2025/892 "7/2/2025 • Approved by Governor"
#       2026 /Session/Bill/2026/4105 "6/30/2026 • Approved by Governor" (ch. 2026-226); top chapter /2026F/4 ch.
#            2026-240 "6/24/2026 • Approved by Governor"; /2026E/7031 ch. 2026-239 "6/29/2026 • Approved by Governor"
#     Which bill is the year's last approval was found in the LegiScan datasets on disk (every approval action of
#     those sessions); flsenate.gov confirms its date, and chapter numbers do not follow approval order (2018-193 was
#     approved before 2018-160), so the top chapter alone would not show it. Years before 2018 and after 2026 are not
#     verified: no pattern, and prove refuses those editions.
FL_CUTOFF = {2018: '2018-04-06', 2019: '2019-07-03', 2020: '2020-09-18', 2021: '2021-06-29', 2022: '2022-06-10',
             2023: '2023-06-30', 2024: '2024-06-28', 2025: '2025-07-02', 2026: '2026-06-30'}
# mn  Each edition's Preface (https://www.revisor.mn.gov/statutes/<year>/document/misc/Preface/, a PDF) names the
#     sessions it holds. 2017 and 2019: "enacted at the <year> Regular Session and the <year> First Special Session"; 2021: "the 2020
#     Seventh Special Session ... the 2021 Regular Session and the 2021 First Special Session"; 2023: "the 2023 Regular
#     Session"; 2025: "the 2025 Regular Session and the 2025 First Special Session"; 2018, 2022, 2024, 2026: "in force or to be
#     in force after the <year> regular session". All end by July 31 except 2020: "after the 2020 regular session and
#     the 2020 first, second, third, fourth, and fifth special sessions". Laws 2020, 5th Sp. Sess. chapters 2 to 4 were
#     "Signed by the governor October 21, 2020" (/laws/2020/5/Session+Law/Chapter/2/ to /4/): 2020's cut-off is then.
MN_CUTOFF = {y: f'{y}-07-31' for y in range(2017, 2027)}
MN_CUTOFF[2020] = '2020-10-21'
# us  uscode.house.gov serves no edition pages today ("currently operating in a temporary format"; view.xhtml answers
#     404), so the annual editions come from govinfo.gov (GPO, also on the federal host list): the link service
#     /link/uscode/<title>/<section>?year=<y>&link-type=html redirects to /content/pkg/USCODE-<y>-title<t>/html/....
#     Each page carries the edition's own "currentthrough:" date (18 U.S.C. 922 and 42 U.S.C. 1983 agree for every
#     year below). 2025: the link service answers 400 (not published).
US_CUTOFF = {2016: '2017-01-06', 2017: '2018-01-12', 2018: '2019-01-14', 2019: '2020-01-24', 2020: '2021-01-13',
             2021: '2022-01-02', 2022: '2023-01-05', 2023: '2024-01-03', 2024: '2025-01-06'}
# or  https://www.oregonlegislature.gov/bills_laws/Pages/ORSarchive.aspx: "The Office of Legislative Counsel compiles
#     and updates ORS after each odd-numbered year regular session. Each edition of ORS incorporates new statutory
#     provisions and amendments to statutory provisions passed by the Legislative Assembly in the preceding two
#     years." The archive editions are one PDF per chapter, /bills_laws/Archive/<year>ors<chapter>.pdf (2017, 2019,
#     2021, 2023 load; 2025 is the current HTML edition, /bills_laws/ors/ors<chapter>.html). Not used: the PDFs are set
#     in two columns and pdftotext -layout (page_text) interleaves them, so a section's text is not one run of words;
#     and whether an edition holds the December special sessions of its year is not settled (the 2021 chapter 90 holds
#     "2020 s.s.3" laws, none of 2021's). cutoff is None, so prove refuses an Oregon edition record.
OR_WHY = ('Oregon archive editions are two-column PDFs that page_text interleaves, and their cut-offs are not verified '
          '(spec "Limits and what we tried", Oregon)')
EDITION_SITES = {
    'fl': {'url': lambda y, s: f'https://www.flsenate.gov/Laws/Statutes/{y}/{s}', 'cutoff': FL_CUTOFF.get,
           'year_of': re.compile(r'/Laws/Statutes/(\d{4})/'),
           'start': lambda n: rf'<span class="SectionNumber">\s*{re.escape(n)}(?:&#x2003;|&#8195;|&nbsp;|\u2003|\s)*</span>',
           'end': r'<div class="History">.*?</div>', 'hist': r'<div class="History">'},
    'mn': {'url': lambda y, s: f'https://www.revisor.mn.gov/statutes/{y}/cite/{s}', 'cutoff': MN_CUTOFF.get,
           'year_of': re.compile(r'/statutes/(\d{4})/cite/'),
           'start': lambda n: rf'<h1 class="shn">\s*{re.escape(n)}\s+', 'end': r'<div class="history"[^>]*>.*?</div>', 'hist': r'<div class="history"'},
    'us': {'url': lambda y, s: 'https://www.govinfo.gov/link/uscode/{}/{}?year={}&link-type=html'.format(*s.split('-', 1), y),
           'cutoff': US_CUTOFF.get, 'year_of': re.compile(r'[?&]year=(\d{4})(?:&|$)|/USCODE-(\d{4})-'),
           'start': lambda n: rf'<h3 class="section-head">\s*(?:&sect;|§)\s*{re.escape(n)}\.\s*', 'end': r'<!-- field-end:sourcecredit -->',
           'hist': r'<!-- field-start:sourcecredit -->'},
    'or': {'url': lambda y, s: f'https://www.oregonlegislature.gov/bills_laws/Archive/{y}ors{int(s.split(".")[0]):03d}.pdf',
           'cutoff': lambda y: None, 'year_of': re.compile(r'/Archive/(\d{4})ors'), 'start': None, 'end': None, 'why_none': OR_WHY},
}


def edition_year(state, url):
    """The edition year a URL names: by the site's own form for an EDITION_SITES state (govinfo's ?year=, so a 4-digit
    section such as 42 U.S.C. 1983 is not read as a year), else its single 4-digit path segment; None when unclear."""
    site = EDITION_SITES.get(state)
    m = site and site['year_of'].search(url)
    if m: return next(g for g in m.groups() if g)
    # a plausible year only: scstatehouse.gov serves bills/3594.htm from bills/3594 (live, 2026-12-15), a bill number
    ys = sorted(y for y in set(url_years(url)) if re.fullmatch(r'(?:19|20)\d\d', y))
    return ys[0] if len(ys) == 1 else None


def _edition_year(url, cutoff, which, state=''):
    """Ruling I2: an edition record's cut-off year must be the year the edition its URL names is cut off in: the edition
    year itself, or for an EDITION_SITES state the year of the site's own cut-off (a US Code edition is current through
    January of the next year: the 2018 edition's is 2019-01-14; found by the live run of locate, 2026-12-15)."""
    site = EDITION_SITES.get(state)
    m = site and site['year_of'].search(url)
    ys = [next(g for g in m.groups() if g)] if m else url_years(url)
    def cut_year(y):
        c = site['cutoff'](int(y)) if site else None
        return c[:4] if c else y
    if not ys or any(cut_year(y) != cutoff[:4] for y in ys):
        raise ProofError(f'{which} URL names edition year(s) {ys or "none"}, not the cut-off year {cutoff[:4]}: {url}')


def _site_cutoff(state, url, cutoff, which):
    """Ruling R13a: the record's cut-off must be the site's own for the edition year in the URL; the day is never taken
    from the record. Final review C1: a state with no verified cut-offs (not in EDITION_SITES, or its cut-off for that
    year is None) has no edition proof at all: a collector's cut-off is never used."""
    site = EDITION_SITES.get(state)
    if not site:
        raise ProofError(f'no verified edition cut-offs for {state} (EDITION_SITES: {", ".join(sorted(EDITION_SITES))}): {which}\'s '
                         f'cut-off would be the collector\'s own, which is never proof')
    y = edition_year(state, url)
    want = site['cutoff'](int(y)) if y else None
    if want is None:
        raise ProofError(f'no verified cut-off for the {state} {y or "?"} edition in EDITION_SITES: {which} is not proof'
                         + (f' ({site["why_none"]})' if site.get('why_none') else ''))
    if cutoff != want:
        raise ProofError(f'{which}\'s cut-off {cutoff} is not the {state} {y} edition\'s cut-off {want} (EDITION_SITES, from the site\'s own statement)')


def section_words(raw, num, site, history=False):
    """The words of the section's text on an edition page, by the site's heading pattern: from after the heading's number
    to the end pattern (Florida's History line, Minnesota's history block, the US Code's source credit). history=True:
    only up to where the site's history element starts (site['hist']), the words a history record's anchors span."""
    from bill_readers import html_marked
    m = re.search(site['start'](num), raw)
    if not m: raise ProofError(f'the page has no section heading for {num} (the site\'s pattern)')
    e = re.compile(site['end'], re.S).search(raw, m.end())
    if not e: raise ProofError(f'the section {num} has no end on the page (the site\'s pattern)')
    stop = e.end()
    if history:
        h = re.compile(site['hist']).search(raw, m.end(), e.end())
        if not h: raise ProofError(f'the section {num} has no history element on the page (the site\'s pattern)')
        stop = h.start()
    words = re.sub(r'\s+', ' ', html_marked(raw[m.end():stop])).strip().split(' ')
    return [w for w in words if w]


def whole_section(state, path, num, got, which, history=False):
    """Final review I3: on an edition page the anchors must span the WHOLE section the site's own pattern marks (heading
    to history line or source credit; for a history record, heading to where the history element starts). A
    collector's anchors that stop at the end of subsection 1 would otherwise show part of the section as the whole.
    The extract (got, uncapped) must equal the pattern's words under norm()."""
    site = EDITION_SITES.get(state) or {}
    if not site.get('start'): raise ProofError(f'no section pattern for {state} in EDITION_SITES: {which} cannot be shown to be the whole section')
    raw = open(path, 'rb').read().decode('utf-8', 'replace')
    want = norm(' '.join(section_words(raw, num, site, history)))
    if norm(got) != want:
        raise ProofError(f'{which}: the anchors do not span the whole section the site\'s pattern marks ({len(norm(got)):,} of {len(want):,} '
                         f'characters; the section runs "{want[:60]} ... {want[-60:]}"): part of a section is never shown as the whole')


def _need(loc, *fields):
    for f in fields:
        if not str(loc.get(f) or '').strip(): raise ProofError(f'the located record has no {f}')


def _version(loc, bill_date, proof, text, saved, covers_until=None):
    v = {'as_of': bill_date}
    if covers_until: v['covers_until'] = covers_until
    v.update({'proof': proof, 'text': text, 'url': loc['url'],
              'provenance': {'fetched_by': FETCHED_BY, 'fetched_at': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
                             'method': 'curl', 'saved_copy': saved}})
    return v


# A history proof with no `cutoff` must be on the state's CURRENT-law page; these are its URL forms, read off the live
# sites with curl on 2026-12-15 (HTTP status never judged; content checked):
#   me  https://legislature.maine.gov/statutes/25/title25sec2003-A.html -> the section, "SECTION HISTORY PL 2015, c. 327,
#       §4 (NEW)." (per-year archives live elsewhere, so this form is today's law)
#   ky  https://apps.legislature.ky.gov/law/statutes/statute.aspx?id=49020 -> the current KRS section as a PDF
#   oh  https://codes.ohio.gov/ohio-revised-code/section-9.68 -> "Section 9.68 ... Effective: April 9, 2025 Latest
#       Legislation: Senate Bill 58"
#   ut  https://le.utah.gov/xcode/Title76/Chapter10/76-10-S500.html -> "Utah Code Section 76-10-500" (a dated version
#       carries a ?v= query, or is a file named C<section>_<dates>.html, which this form refuses; the page itself is a
#       script shell with no section text, so HISTORY_MARKER has no Utah entry and Utah proves nothing here today)
# Florida, Minnesota, Oregon and the US Code publish by edition year: a history proof there needs `cutoff`.
CURRENT_PAGE = {
    'me': re.compile(r'^https?://(?:www\.)?legislature\.maine\.gov/statutes/(\d+[A-Z-]*)/title\1sec[\w.-]+\.html$'),
    'ky': re.compile(r'^https?://apps\.legislature\.ky\.gov/law/statutes/statute\.aspx\?id=\d+$'),
    'oh': re.compile(r'^https?://codes\.ohio\.gov/ohio-revised-code/section-[\d.]+$'),
    'ut': re.compile(r'^https?://le\.utah\.gov/xcode/Title\w+/Chapter\w+/(?![\w-]*_\d{8,})[\w-]+\.html$'),   # not a dated version file
}
HISTORY_CHARS = 2000   # a history block longer than this, with no end marker, is refused (fix round 2)
# Where a site's page goes on, after a section's history, to page furniture that is not history: the history block ends
# at the marker, else at the end of the page (fix rounds 1 and 2; there is no cut at a next heading). Maine's page goes
# on to "The Revisor's Office cannot provide legal advice ... Data for this page extracted on 10/05/2026" (live,
# 2026-12-15): without this marker that 2026 date would refuse every Maine bill before 2026.
# Kentucky needs none (controller ruling R13c, checked live 2026-12-15): a KRS section is a one-page PDF
# (statute.aspx?id=48603 is KRS 237.115, id=49020 KRS 275.345) that ends with "Effective: ...", "History: ..." and the
# section's own notes ("Legislative Research Commission Note (7/15/2010) ...", "2026-2028 Budget Reference. See ...
# 2026 Ky. Acts ch. 168 ..."), with no furniture after them, so the page end closes the block. The notes are about the
# section (a budget act can suspend it), so they stay in the block and their years count.
HISTORY_END = {'me': ["The Revisor's Office cannot provide legal advice"]}
# Final review I3: on a current-law page the collector's end_words must be the END of the section, not of one
# subsection: the page's own history marker must follow them straight away. Each marker was read off the live page
# with curl on 2026-12-15 (content judged; saved in the fix-wave report):
#   me  title25sec2003-A.html: "... carrying a concealed handgun. [PL 2015, c. 327, §4 (NEW).] SECTION HISTORY PL 2015,
#       c. 327, §4 (NEW)." and title25sec2004.html: "... may be adjudged. [PL 2015, c. 327, §5 (NEW).] SECTION HISTORY
#       PL 1985 ...": the last subsection's bracketed history, then "SECTION HISTORY".
#   ky  statute.aspx?id=49020 (KRS 275.345) and id=48603 (KRS 237.115), one-page PDFs: "... domestic nonprofit
#       corporation. Effective: June 27, 2019 History: Amended 2019 Ky. Acts ...".
#   oh  section-9.68 and section-2923.12: "... industrial uses. Last updated January 21, 2025 at 4:49 PM Available
#       Versions of this Section ...".
#   ut  none: the current-law page (xcode/Title76/Chapter10/76-10-S500.html) serves a script shell with no section text,
#       and a dated version file (C76-7-S313_2023050320230503.html, "Amended by Chapter 330, 2023 General Session") is
#       not today's law. A state with no marker here refuses every current-page history proof.
HISTORY_MARKER = {
    'me': re.compile(r'(?:\[[^\]]{0,300}\]\s*)?SECTION HISTORY\b'),
    'ky': re.compile(r'(?:Effective|History):'),
    'oh': re.compile(r'Last updated\b'),
}


def history_marker(text, state, end_words):
    """ProofError unless the state's history marker (HISTORY_MARKER) follows end_words straight away on the page: the
    anchors end at the end of the whole section (final review I3)."""
    rx = HISTORY_MARKER.get(state)
    if not rx: raise ProofError(f'no verified history marker for {state} (HISTORY_MARKER): the end of the section cannot be checked, so a '
                                'current-page history proof is refused')
    page, e = norm(text), norm(end_words)
    rest = page[page.index(e) + len(e):].lstrip()
    if not rx.match(rest):
        raise ProofError(f'end_words is not the end of the section: the {state} history marker does not follow it (the page goes on '
                         f'"{rest[:80]}"): part of a section is never shown as the whole')


# Final review N1: on a current-law page the collector's start_words must be the START of the section, not of a later
# subsection (the 300-character heading window alone let "2. Exception ..." pass as the whole section). Each state's
# section heading, and where the section's text begins after it, was read off the live official page with curl on
# 2026-12-15 (content judged; the fetches met no 429 and no block page):
#   me  title25sec2004.html: `<h3 class="heading_section">\n §2004. Penalty</h3>` then `<span class="headnote">1.\xa0
#       False statements.\xa0</span>A person who intentionally ...`; title25sec2003-A.html: `<h3 class="heading_section">
#       §2003-A. Duty to inform law enforcement</h3>` then `When an individual who is carrying ...` (no subsections);
#       title25sec2001-A.html: `§2001-A. Threatening display of or carrying concealed weapon</h3>` then `1.\xa0 Display or
#       carrying prohibited.` The text begins straight after </h3>.
#   ky  statute.aspx?id=49020, a PDF, pdftotext -layout: "275.345 Right of company to merge with other business entities
#       -- Exception -- No" / "     right of dissent." / "(1)   Unless otherwise provided ..."; id=48603 "237.115
#       Construction of KRS 237.110 -- ..." over three lines, the last "     criminal penalties."; id=48601 "237.109
#       Authorization to carry concealed deadly weapons without a license." on one line, then "(1)   Persons age ...";
#       id=48610 "2.350 Official saddle of Kentucky." then "The Kentucky Springseat Saddle ..." (no subsections). The
#       heading starts the page with the number, runs on in indented lines, and ends with the first line that ends in
#       "."; the text begins on the next line, at the left margin.
#   oh  section-9.68: `<h1>Section 9.68 <span class='codes-separator'>|</span> Regulation of arms prohibited -
#       challenging political subdivisions.</h1>`, then breadcrumbs, "Effective: April 9, 2025", "Latest Legislation:
#       ...", "PDF: Download Authenticated PDF", then `<section class="laws-body"><span><p>(A) The individual right to
#       keep and bear arms ...`; section-2923.12 the same, `<h1>Section 2923.12 <span class='codes-separator'>|</span>
#       Carrying concealed weapons.</h1>` ... `<section class="laws-body"><span><p>(A) No person shall knowingly carry`.
#       The text begins at the laws-body element, after the heading (the page furniture between them is not text).
#   ut  none: the current-law page is a script shell with no section text (see CURRENT_PAGE).
# A state with no entry here refuses every current-page history proof.
SECTION_HEADING = {
    'me': {'html': lambda n: rf'<h3 class="heading_section">\s*§\s*{re.escape(n)}\.\s[^<]*</h3>', 'body': None},
    'oh': {'html': lambda n: rf'<h1>\s*Section\s+{re.escape(n)}\s*<span class=[\'"]codes-separator[\'"]>\s*\|\s*</span>[^<]*</h1>',
           'body': r'<section class="laws-body">'},
    'ky': {'layout': True},
}
FIRST_LABEL = r'(?:1\.\s+|\(1\)\s*|\(a\)\s*|\(A\)\s*)'   # at most one FIRST-subsection label may precede start_words


def _ky_section_text(path, num):
    """The text of a Kentucky section PDF after its heading (SECTION_HEADING, ky), from pdftotext -layout: the first
    non-blank line starts with the number, the heading runs on in indented lines to the first line that ends in ".",
    and the next non-blank line starts at the left margin. ProofError when the page is not in that form."""
    import subprocess
    try: p = subprocess.run(['pdftotext', '-enc', 'UTF-8', '-layout', path, '-'], capture_output=True)
    except OSError as e: raise ProofError(f'pdftotext could not run on {path}: {e}')
    if p.returncode != 0: raise ProofError(f'pdftotext failed on {path}')
    lines = [l.replace('\f', '') for l in p.stdout.decode('utf-8', 'replace').splitlines()]
    k = next((i for i, l in enumerate(lines) if l.strip()), None)
    if k is None or not re.match(rf'{re.escape(num)}\s+\S', lines[k]):
        raise ProofError(f'the page does not start with the ky section heading for {num} (SECTION_HEADING): start_words is not the start of the section')
    first, indent = k, None
    while not lines[k].rstrip().endswith('.'):
        k += 1
        if k >= len(lines) or not re.match(r'[ \t]+\S', lines[k]):
            raise ProofError(f'the ky section heading for {num} does not end with "." in its indented lines (SECTION_HEADING): start_words is '
                             'not the start of the section')
        # review follow-up: the live headings run on in at most 3 lines, every run-on line at one indent (5 spaces at
        # id=49020 and 48603, 4 at id=48600); a subsection's own run-on lines sit at 6. Capped at 4 lines, one indent.
        here = len(lines[k]) - len(lines[k].lstrip())
        if indent is None: indent = here
        if here != indent or k - first + 1 > 4:
            raise ProofError(f'the ky section heading for {num} runs on in lines of different indents or past 4 lines (SECTION_HEADING): '
                             'start_words is not the start of the section')
    nxt = next((l for l in lines[k + 1:] if l.strip()), '')
    if not nxt or nxt[0].isspace():
        raise ProofError(f'the text after the ky section heading for {num} does not start at the left margin (SECTION_HEADING): start_words '
                         'is not the start of the section')
    return ' '.join(lines[k + 1:])


def section_start(state, path, num, start_words):
    """Final review N1: ProofError unless start_words begins the section's text on a current-law page: between the end of
    the state's section heading (SECTION_HEADING) and start_words only whitespace and at most one first-subsection label
    (1. (1) (a) (A)) may stand. A state with no verified heading pattern refuses."""
    site = SECTION_HEADING.get(state)
    if not site:
        raise ProofError(f'no verified section heading for {state} (SECTION_HEADING): the start of the section cannot be checked, so a '
                         'current-page history proof is refused')
    if site.get('layout'): rest = _ky_section_text(path, num)
    else:
        from bill_readers import html_marked
        raw = open(path, 'rb').read().decode('utf-8', 'replace')
        heads = list(re.finditer(site['html'](num), raw))
        if len(heads) != 1:
            raise ProofError(f'the page has {len(heads)} {state} section headings for {num}, not one (SECTION_HEADING): start_words is not '
                             'the start of the section')
        cut = heads[0].end()
        if site.get('body'):
            b = re.compile(site['body']).search(raw, cut)
            if not b: raise ProofError(f'the {state} page has no section text element after the heading (SECTION_HEADING)')
            cut = b.end()
        rest = html_marked(raw[cut:])
    rest = norm(rest)
    if not re.match(FIRST_LABEL + '?' + re.escape(norm(start_words)), rest):
        raise ProofError(f'start_words is not the start of the section: after the {state} section heading the page reads "{rest[:80]}" '
                         '(only one first-subsection label may come before start_words): part of a section is never shown as the whole')


def history_block(text, key, end_words):
    """The page's history block (fix rounds 1 and 2): the normalised page text after end_words up to a per-state end
    marker (HISTORY_END) or the end of the page. There is no heading cut: every listed site serves one section per
    page, and a number in a history line ("82 Stat. 228", "§2001 Subsection 3") is not a heading. Over-inclusion only
    refuses more. A block that neither marker nor page end closes within HISTORY_CHARS is refused, never cut: a
    history lists oldest first, so a cut would drop the newest entries."""
    page, e = norm(text), norm(end_words)
    i = page.index(e) + len(e)
    rest = page[i:]
    ends = [j for j in (rest.find(norm(m)) for m in HISTORY_END.get(key.split(':')[0], [])) if j >= 0]
    blk = rest[:min(ends)] if ends else rest
    if len(blk) > HISTORY_CHARS:
        raise ProofError(f'the history block does not end within {HISTORY_CHARS:,} characters (no end marker; the page goes on): '
                         'a cut would drop the newest entries')
    return blk.strip()


# ---------- the no-session rule ----------

def dataset_date(ds_root, XX, sid, entry):
    """The date the on-disk copy of a LegiScan dataset can be shown to hold (fix round 1, I3), or None:
    (a) its <session>/hash.md5 equals the _lists entry's dataset_hash -> that entry's dataset_date (the date LegiScan
        built the copy); (b) <XX>-<sid>/.legiscan.json has downloaded_at and the same dataset_hash as hash.md5;
    (c) a _downloads.log line `<time> <XX>-<sid> <hash>` with that hash. The latest shown wins. A copy marked partial,
    or with no hash.md5, has no date."""
    folder = os.path.join(ds_root, f'{XX}-{sid}')
    hs = glob.glob(os.path.join(folder, XX, '*', 'hash.md5'))
    if len(hs) != 1: return None
    try: h = open(hs[0]).read().strip()
    except OSError: return None
    meta = {}
    if os.path.exists(os.path.join(folder, '.legiscan.json')):
        try: meta = json.load(open(os.path.join(folder, '.legiscan.json')))
        except (OSError, ValueError): return None
    if meta.get('partial'): return None
    got = []
    if entry and entry.get('dataset_hash') == h and DAY.match(str(entry.get('dataset_date') or '')): got.append(entry['dataset_date'])
    if meta.get('downloaded_at') and meta.get('dataset_hash') == h: got.append(str(meta['downloaded_at'])[:10])
    log = os.path.join(ds_root, '_downloads.log')
    if os.path.exists(log):
        for line in open(log).read().splitlines():
            parts = line.split()
            if len(parts) >= 3 and parts[1] == f'{XX}-{sid}' and parts[2] == h: got.append(parts[0][:10])
    got = [d for d in got if DAY.match(d)]
    return max(got) if got else None


def session_coverage(state, start, end, ds_root):
    """(sessions with a bill action dated inside the window start < date <= end, why). The window includes `end` (the
    bill's date) itself: an action on that day counts (fix round 1). The first is None (not proof) when the LegiScan
    datasets on disk do not cover the window (ruling R8 and fix round 1, I3): no ds_root, no _lists/<XX>.json, a listed
    session overlapping the window's years with no <XX>-<session_id> folder, or such a folder that holds no bill file,
    has a bill file that does not read, or cannot be shown (dataset_date) to hold a copy dated on or after `end`.
    <XX>-9000xx folders (our Open States conversions) never count toward coverage, but an action inside the window in
    one still marks its session active, and a bill file there that does not read is None too. A session is named
    `<folder id> <session name>`."""
    XX = state.upper()
    if not ds_root or not (os.path.lexists(ds_root) or _door.homes(ds_root)): return None, f'no dataset folder ({ds_root or "no --ds given"})'
    _door.files(ds_root, XX)   # every session the folder names is here from now on: what is missing below we never had
    lf = os.path.join(ds_root, '_lists', f'{XX}.json')
    if not os.path.exists(lf): return None, f'no LegiScan session list for {XX} ({lf}): the datasets do not cover the window'
    try: listed = json.load(open(lf))
    except (OSError, ValueError) as e: return None, f'the session list {lf} is unreadable: {e}'
    y0, y1 = int(start[:4]), int(end[:4])
    names, covering, problems = {}, set(), []
    for s in listed:
        sid = str(s.get('session_id')); names[sid] = s.get('session_name') or s.get('session_title') or ''
        a, b = int(s.get('year_start') or 0), int(s.get('year_end') or s.get('year_start') or 0)
        if not (a <= y1 and b >= y0): continue
        covering.add(sid); label = f'{sid} {names[sid]}'.strip()
        if not os.path.isdir(os.path.join(ds_root, f'{XX}-{sid}')): problems.append(f'no dataset on disk for the listed session {label}'); continue
        if not glob.glob(os.path.join(ds_root, f'{XX}-{sid}', XX, '*', 'bill', '*.json')): problems.append(f'the dataset of {label} holds no bill files'); continue
        d = dataset_date(ds_root, XX, sid, s)
        if not d: problems.append(f'the dataset copy of {label} has no date on record (hash.md5 vs the list, .legiscan.json, _downloads.log)')
        elif d < end:
            still = masterlist_quiet(ds_root, XX, sid, d, end)
            if still is not True: problems.append(f'the dataset copy of {label} is dated {d}, before {end}' + (f' ({still})' if still else ''))
    if problems: return None, '; '.join(problems) + ': the datasets do not cover the window'
    active = []
    for folder in sorted(_door.files(ds_root, XX)):
        sid = os.path.basename(folder)[len(XX) + 1:]
        hit = None
        for sess in sorted(glob.glob(os.path.join(folder, XX, '*'))):
            for f in sorted(glob.glob(os.path.join(sess, 'bill', '*.json'))):
                try: b = json.load(open(f))['bill']
                except (OSError, ValueError, KeyError, TypeError) as e:
                    if sid in covering or OPEN_STATES.match(sid):
                        return None, f'a bill file of the dataset {XX}-{sid} does not read ({os.path.basename(f)}: {e}): the datasets do not cover the window'
                    continue
                sinfo = b.get('session') or {}
                ya, yb = int(sinfo.get('year_start') or y0), int(sinfo.get('year_end') or sinfo.get('year_start') or y1)
                if sid not in covering and (ya > y1 or yb < y0 - 1): break   # a session wholly outside the window's years
                for h in b.get('history') or []:
                    d = str(h.get('date') or '')
                    if DAY.match(d) and start < d <= end and not hit:
                        hit = f"{sid} {names.get(sid) or sinfo.get('session_name') or os.path.basename(sess)}".strip()
        if hit: active.append(hit + (' (Open States conversion)' if OPEN_STATES.match(sid) else ''))
    return active, 'datasets cover the window'


def masterlist_quiet(ds_root, XX, sid, copy_date, end):
    """True when <ds_root>/_masterlists/<XX>-<sid>.json, a LegiScan getMasterListRaw taken on or after `end` (its
    `fetched_at`), lists no bill of the session with a last action after copy_date: the copy then holds every action
    the session has, so it covers the window (2026-12-16, Florida session 2059: the copy is dated 2024-12-22 and the
    1,902 bills of the master list taken 2026-12-16 have no action after it). Else a reason, or None when there is no
    master list on file."""
    f = os.path.join(ds_root, '_masterlists', f'{XX}-{sid}.json')
    if not os.path.exists(f): return None
    try: m = json.load(open(f))
    except (OSError, ValueError) as e: return f'the master list {f} is unreadable: {e}'
    at = str(m.get('fetched_at') or '')[:10]
    if not DAY.match(at) or at < end: return f'the master list on file was taken {at or "on no recorded date"}, before {end}'
    ml = (m.get('data') or {}).get('masterlist') or {}
    rows = [v for k, v in ml.items() if k != 'session' and isinstance(v, dict)]
    if str((ml.get('session') or {}).get('session_id')) != str(sid) or not rows: return f'the master list {f} is not session {sid}\'s, or lists no bill'
    late = sorted(r.get('number') or '?' for r in rows if str(r.get('last_action_date') or '') > copy_date)
    if late: return f'the master list taken {at} shows {len(late)} bill(s) with an action after {copy_date}, e.g. {late[0]}'
    return True


# An action that makes a bill law, or records that it did (Florida's wording; the no-law rule reads the first per bill).
ENACTED = re.compile(r'(?i)approved by (the )?governor|signed by (the )?governor|became law|chapter no\.|chaptered|veto(es)? overrid|override of veto')


def laws_enacted(state, start, end, ds_root):
    """(laws, why): every bill of the datasets on disk whose FIRST enacting action (ENACTED) is dated start < date <=
    end, as [(session folder id, bill_number, date)], or (None, why) when the datasets do not cover the window
    (session_coverage). A law whose first enacting action is on or before `start` is in edition N; its later paperwork
    (a chapter number) does not count, and a filing, a vote or a veto makes no law."""
    active, why = session_coverage(state, start, end, ds_root)
    if active is None: return None, why
    XX, laws = state.upper(), []
    for folder in sorted(_door.files(ds_root, XX)):
        sid = os.path.basename(folder)[len(XX) + 1:]
        for f in sorted(glob.glob(os.path.join(folder, XX, '*', 'bill', '*.json'))):
            try: b = json.load(open(f))['bill']
            except (OSError, ValueError, KeyError, TypeError) as e: return None, f'a bill file of {XX}-{sid} does not read ({os.path.basename(f)}: {e})'
            days = sorted(str(h.get('date') or '') for h in b.get('history') or [] if ENACTED.search(str(h.get('action') or '')) and DAY.match(str(h.get('date') or '')))
            if days and start < days[0] <= end: laws.append((sid, str(b.get('bill_number') or ''), days[0]))
    return laws, 'datasets cover the window'


def cites_section(text, num):
    """The words of a law that name section `num` or its chapter ("870.044", "s. 870.044", "chapter 870"): any is a
    change the no-law rule cannot rule out. Empty when it names neither."""
    t = re.sub(r'\s+', ' ', text)
    hits = [m.group(0) for m in re.finditer(rf'(?<![\d.]){re.escape(num)}(?![\d])', t)]
    ch = num.split('.')[0] if re.fullmatch(r'\d+\.\d+', num) else None
    if ch: hits += [m.group(0) for m in re.finditer(rf'(?i)\bchapters? {re.escape(ch)}(?![\d.])', t)]
    return hits


def no_law_proof(loc, state, num, cutoff, bill_date, pages, ds_root):
    """The no-law rule (2026-12-16, Chris's standing instruction "go with your recommendations ... test them and keep
    them consistent"; spec 2026-12-15 "ideas not tried"): edition N alone is proof when every law enacted between its
    cut-off and bill_date (laws_enacted) is on file and names neither the section nor its chapter. Each such law's text
    comes from the located record's `laws` ([{"session_id", "bill_number", "url"}], an official host) and is saved
    beside the edition pages. Returns the proof detail, or raises ProofError."""
    laws, why = laws_enacted(state, cutoff, bill_date, ds_root)
    if laws is None: raise ProofError(f'no-law rule: {why}')
    given = {(str(x.get('session_id')), str(x.get('bill_number'))): x.get('url') for x in loc.get('laws') or []}
    missing = [f'{sid} {bn} ({d})' for sid, bn, d in laws if not given.get((sid, bn))]
    if missing: raise ProofError(f'no-law rule: laws enacted between {cutoff} and {bill_date} with no text in the located record: {", ".join(missing)}')
    seen = []
    for sid, bn, d in laws:
        url = given[(sid, bn)]
        path, sha, final = fetch(url, pages, f'law-{state}-{sid}-{bn}@{d}.{"pdf" if url.lower().rstrip("/").endswith("pdf") else "html"}', state)
        text, _ = page_text(path)
        if len(text) < 500: raise ProofError(f'no-law rule: the text of {sid} {bn} reads as {len(text)} characters: not a law\'s text ({final})')
        hit = cites_section(text, num)
        if hit: raise ProofError(f'no-law rule: {sid} {bn}, enacted {d}, names {hit[0]!r}: it may change the section')
        seen.append(f'{sid} {bn} ({d}, {final}, sha256 {sha[:12]})')
    return (f'no law: edition with cut-off {cutoff} alone; the laws enacted between {cutoff} and {bill_date} (LegiScan datasets on '
            f'disk) name neither s. {num} nor its chapter: {"; ".join(seen) or "none"}')


def sessions_active(state, start, end, ds_root):
    """Session names with any bill action dated start < date <= end; None when no dataset covers the window (None is
    not proof)."""
    return session_coverage(state, start, end, ds_root)[0]


# ---------- the proofs ----------

def prove_edition(loc, bill_date, pages, ds_root):
    """Edition N's wording, proven by the bracket (N+1 holds the same wording and bill_date < N+1's cut-off) or by the
    no-session rule (no session met between N's cut-off and bill_date). Final review C1: the cut-offs are the site's
    own (EDITION_SITES), checked for N and N+1 before anything else; a state without verified cut-offs is refused.
    Final review I3: on each edition page the anchors must span the whole section the site's pattern marks."""
    _need(loc, 'citation_key', 'url', 'start_words', 'end_words', 'cutoff')
    num, state = section_number(loc['citation_key']), loc['citation_key'].split(':')[0]
    _site_cutoff(state, loc['url'], loc['cutoff'], 'edition N')
    if loc.get('url2') and loc.get('cutoff2'): _site_cutoff(state, loc['url2'], loc['cutoff2'], 'edition N+1')
    bill_date, cutoff = _day(bill_date, 'bill_date'), _day(loc['cutoff'], 'cutoff')
    if not cutoff < bill_date: raise ProofError(f'edition N\'s cut-off {cutoff} is not before the bill ({bill_date})')
    _edition_year(loc['url'], cutoff, 'edition N', state)
    if loc.get('url2'):
        if loc['url2'].strip() == loc['url'].strip(): raise ProofError('url2 is the same URL as url: one page cannot bracket a date')
        if loc.get('cutoff2'): _edition_year(loc['url2'], _day(loc['cutoff2'], 'cutoff2'), 'edition N+1', state)
        y1, y2 = edition_year(state, loc['url']), edition_year(state, loc['url2'])
        if y1 is None or y2 is None:
            raise ProofError(f'the edition year of {"edition N" if y1 is None else "edition N+1"} cannot be read from its URL: '
                             f'{loc["url"] if y1 is None else loc["url2"]}')
        if not int(y2) > int(y1):
            raise ProofError(f'edition N+1\'s year {y2} is not after edition N\'s {y1}')
    text, saved, path, _ = _save(loc, pages, loc['url'], cutoff)
    words = extract(text, num, loc['start_words'], loc['end_words'], SECTION_CAP)
    whole = extract(text, num, loc['start_words'], loc['end_words'], UNCAPPED)   # fix round 1 (Task 5), I2: compare it all
    whole_section(state, path, num, whole, 'edition N')
    proof = {'kind': 'edition', 'from': cutoff, 'url': loc['url']}
    why = []
    if not loc.get('url2') or not loc.get('cutoff2'): why.append('no edition N+1 located')
    else:
        cutoff2 = _day(loc['cutoff2'], 'cutoff2')
        if not bill_date < cutoff2: why.append(f'the bill ({bill_date}) is not before edition N+1\'s cut-off {cutoff2}')
        else:
            try: text2, saved2, path2, _ = _save(loc, pages, loc['url2'], cutoff2)
            except ProofError as e: text2, saved2, path2 = None, None, None; why.append(f'edition N+1 did not load ({e})')
            if saved2 and saved2['sha256'] == saved['sha256']:
                raise ProofError('editions N and N+1 are the same saved page (same sha256): one page cannot bracket a date')
            try:
                words2 = extract(text2, num, loc['start_words'], loc['end_words'], UNCAPPED) if text2 is not None else None
                if words2 is not None: whole_section(state, path2, num, words2, 'edition N+1')
            except ProofError as e: words2 = None; why.append(f'edition N+1 does not hold the section ({e})')   # a gone section: the index, HTTP 200
            if words2 is not None:
                if norm(words2) == norm(whole):   # the whole section: a change past the 12,000-character display cut counts
                    return _version(loc, bill_date, {**proof, 'detail': f'editions with cut-offs {cutoff} and {cutoff2}, same wording', 'url2': loc['url2']},
                                    words, saved, covers_until=cutoff2)
                why.append(f'the wording of edition N ({cutoff}) and N+1 ({cutoff2}) differ')
    active = sessions_active(state, cutoff, bill_date, ds_root)
    if active is None or active:
        no_session = (session_coverage(state, cutoff, bill_date, ds_root)[1] if active is None
                      else f'sessions with a bill action between {cutoff} and {bill_date}: {", ".join(active)}')
        try: detail = no_law_proof(loc, state, num, cutoff, bill_date, pages, ds_root)
        except ProofError as e: raise ProofError(f'bracket: {"; ".join(why)}; no-session rule: {no_session}; {e}')
        return _version(loc, bill_date, {**proof, 'detail': detail + f'; {"; ".join(why)}'}, words, saved, covers_until=bill_date)
    return _version(loc, bill_date, {**proof, 'detail': f'no session: edition with cut-off {cutoff} alone; no session had a bill action between '
                                                        f'{cutoff} and {bill_date} (LegiScan datasets on disk); {"; ".join(why)}'},
                    words, saved, covers_until=bill_date)


def _quote_ok(quote, bill_date):
    """None when every year in quote is before the bill's year and every full date before bill_date; else the reason."""
    years = YEAR.findall(quote or '')
    if not years: return f'the history quote holds no year: {quote!r}'
    late = [y for y in years if int(y) >= int(bill_date[:4])]
    if late: return f'the history quote has the year {late[0]}, not before the bill\'s year ({bill_date[:4]})'
    late = [d for d in full_dates(quote) if d >= bill_date]
    if late: return f'the history quote has the date {late[0]}, not before the bill ({bill_date})'
    return None


def prove_history(loc, bill_date, pages, ds_root=None):
    """The section's own history, on a page showing it as of a date at or after bill_date: the state's current-law page
    (CURRENT_PAGE, as of today), or an older edition (`cutoff`) of an EDITION_SITES state, whose cut-off must be the
    site's own for that edition and at or after bill_date (another state's `cutoff` is refused). The history
    block is taken from the page by the script (history_block); `quote` must lie inside it, and the year and date rule
    runs over the WHOLE block, which is stored as proof.quote so reuse runs on it too (fix round 1, C1).
    covers_until is the as-of date: an older page's history is silent about later changes."""
    _need(loc, 'citation_key', 'url', 'start_words', 'end_words', 'quote')
    bill_date, state = _day(bill_date, 'bill_date'), loc['citation_key'].split(':')[0]
    if loc.get('cutoff'):
        # fix round 1 (Task 5), I1: an older edition's cut-off is never taken from the record. Only an EDITION_SITES
        # state has verified cut-offs, and the record's must be the site's own for the edition year in the URL; any
        # other state proves history only on its current-law page (CURRENT_PAGE).
        if state not in EDITION_SITES:
            raise ProofError(f'a history record with a cut-off (an older edition) is accepted only for a state with verified edition '
                             f'cut-offs (EDITION_SITES: {", ".join(sorted(EDITION_SITES))}); {state} needs its current-law page')
        as_of = _day(loc['cutoff'], 'cutoff')
        _edition_year(loc['url'], as_of, 'the history page', state)
        _site_cutoff(state, loc['url'], as_of, 'the history page')
    else:
        eff = effective_url(loc['url'])
        if state not in CURRENT_PAGE or not CURRENT_PAGE[state].match(eff):
            raise ProofError(f'no cutoff, and the URL is not the {state} current-law page form: {eff}')
        as_of = today()
    if as_of < bill_date: raise ProofError(f'the page is an edition with cut-off {as_of}, before the bill ({bill_date}): its history says nothing about later changes')
    text, saved, path, final = _save(loc, pages, loc['url'], as_of)
    num = section_number(loc['citation_key'])
    words = extract(text, num, loc['start_words'], loc['end_words'], SECTION_CAP)
    if loc.get('cutoff'):   # an edition page: the anchors must span the whole section the site's pattern marks (final review I3)
        whole_section(state, path, num, extract(text, num, loc['start_words'], loc['end_words'], UNCAPPED), 'the history page', history=True)
    else:
        if not CURRENT_PAGE[state].match(final):   # final review I4: the URL that served the page, not the one asked for
            raise ProofError(f'the page was served from {final}, which is not the {state} current-law page form')
        history_marker(text, state, loc['end_words'])
        section_start(state, path, num, loc['start_words'])   # final review N1: and from its start
    block = history_block(text, loc['citation_key'], loc['end_words'])
    if norm(loc['quote']) not in block: raise ProofError(f'the history quote is not in the history block on the page after the section: {loc["quote"]!r}')
    bad = _quote_ok(block, bill_date)
    if bad: raise ProofError(bad.replace('history quote', 'history block'))
    page = 'the current page' if not loc.get('cutoff') else f'the edition with cut-off {as_of}'
    return _version(loc, bill_date, {'kind': 'history', 'detail': f'history on {page} ({as_of}), nothing at or after {bill_date[:4]}',
                                     'url': loc['url'], 'quote': block}, words, saved, covers_until=as_of)


def prove_act(loc, bill_date, pages, ds_root=None):
    """The cited act itself, dated (ratified) before bill_date, its act_date written on its page. Cut at 60,000 characters."""
    _need(loc, 'citation_key', 'url', 'start_words', 'end_words', 'act_date')
    bill_date, act_date = _day(bill_date, 'bill_date'), _day(loc['act_date'], 'act_date')
    m = re.search(r':act-\d+-(\d{4})$', loc['citation_key'])
    if not m: raise ProofError(f'the act key {loc["citation_key"]} names no year (want <state>:act-<n>-<YYYY>)')
    if m.group(1) != act_date[:4]: raise ProofError(f'act_date {act_date} is not in the year of the act {loc["citation_key"]}')
    if not act_date < bill_date: raise ProofError(f'the act is dated {act_date}, not before the bill ({bill_date})')
    text, saved, _, _ = _save(loc, pages, loc['url'], act_date)
    words = extract(text, section_number(loc['citation_key']), loc['start_words'], loc['end_words'], ACT_CAP)
    if act_date not in full_dates(text):   # fix round 1 (Task 5): the date is the page's, never only the record's
        raise ProofError(f'act_date {act_date} is not written on the act\'s page (as YYYY-MM-DD, M/D/YYYY, "Month D, YYYY" or "Dth day of Month, YYYY")')
    return _version(loc, bill_date, {'kind': 'act', 'from': act_date, 'detail': f'the act itself, dated {act_date}', 'url': loc['url']}, words, saved)


PROVE = {'edition': prove_edition, 'history': prove_history, 'act': prove_act}


def prove(loc, bill_date, pages, ds_root):
    kind = loc.get('kind')
    if kind not in PROVE: raise ProofError(f'the located record has kind {kind!r}, not one of {", ".join(PROVE)}')
    return PROVE[kind](loc, bill_date, pages, ds_root)


# ---------- reuse ----------

def covers(version, bill_date):
    """Whether a stored version is proof for a bill dated bill_date (Review Focus 5, ruling R9).
    edition  proof.from < bill_date < covers_until; a no-session version (covers_until == as_of) only its own bill_date.
    history  bill_date <= covers_until (the page's as-of date) and the quote has no year >= the bill's year and no full
             date >= bill_date.
    act      proof.from (the act's date) < bill_date."""
    p = version.get('proof') or {}
    if not DAY.match(str(bill_date or '')): return False
    kind, frm, until = p.get('kind'), p.get('from') or '', version.get('covers_until') or ''
    if kind == 'edition':
        if not frm or not until: return False
        if until == version.get('as_of'): return bill_date == until and frm < bill_date
        return frm < bill_date < until
    if kind == 'history':
        return bool(until) and bill_date <= until and _quote_ok(p.get('quote') or '', bill_date) is None
    if kind == 'act':
        return bool(frm) and frm < bill_date
    return False


# ---------- the store ----------

def law_path(store, scope, key):
    return os.path.join(store, 'law', scope.replace(':', '-'), key.replace(':', '-') + '.json')


def _write(path, value):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w') as fh: fh.write(json.dumps(value, indent=2, ensure_ascii=False) + '\n')   # as JSON.stringify(v, null, 2)


def load_law(store, scope, key):
    p = law_path(store, scope, key)
    return json.load(open(p)) if os.path.exists(p) else None


def upsert_law(store, scope, key, citation, version, bill):
    """Write or merge law/<scope-dir>/<key>.json by mergeLaw's rules: versions union by (url, saved_copy.sha256), the
    newer fetched_at wins a clash; cited_by a union in first-seen order. 'created' or 'merged'."""
    old = load_law(store, scope, key)
    if old is None:
        _write(law_path(store, scope, key), {'citation_key': key, 'scope': scope, 'citation': citation, 'versions': [version], 'cited_by': [bill]})
        return 'created'
    k = lambda v: f"{v['url']}|{(v['provenance'].get('saved_copy') or {}).get('sha256', '')}"
    versions = list(old['versions'])
    for i, v in enumerate(versions):
        if k(v) == k(version):
            if version['provenance']['fetched_at'] >= v['provenance']['fetched_at']: versions[i] = version
            break
    else: versions.append(version)
    cited = list(dict.fromkeys(old['cited_by'] + [bill]))
    _write(law_path(store, scope, key), {'citation_key': key, 'scope': scope, 'citation': citation, 'versions': versions, 'cited_by': cited})
    return 'merged'


def add_cited_by(store, scope, key, bill):
    law = load_law(store, scope, key)
    if bill not in law['cited_by']:
        law['cited_by'].append(bill); _write(law_path(store, scope, key), law)


def dead_end_prefix(key, bill, bill_date): return f'cited-law {key} for {bill} ({bill_date or "no date"}): '


def recent_dead_end(store, key, bill, bill_date, now=None):
    """The date of a dead end on file for (key, bill, bill_date) younger than DEAD_END_DAYS, or None: `locate` does not
    look such a need up again, and an older one counts as absent (retried after one season)."""
    f = os.path.join(store, 'dead-ends.jsonl'); now = now or today()
    if not os.path.exists(f): return None
    pre, got = dead_end_prefix(key, bill, bill_date), []
    for line in open(f).read().splitlines():
        try: d = json.loads(line)
        except ValueError: continue
        if not str(d.get('query_or_url') or '').startswith(pre): continue
        at = str(d.get('at') or '')[:10]
        try: age = (datetime.date.fromisoformat(now) - datetime.date.fromisoformat(at)).days
        except ValueError: age = 0
        if age < DEAD_END_DAYS: got.append(at)
    return max(got) if got else None


def append_dead_end(store, scope, key, bill, bill_date, reason, topic=None, now=None):
    """Append one dead end unless one for (key, bill, bill_date) younger than DEAD_END_DAYS is on file. An older one is
    retried: the new line names the earlier date, so it is not a duplicate of it. 'written' or 'already on file'."""
    f = os.path.join(store, 'dead-ends.jsonl'); now = now or today()
    pre = dead_end_prefix(key, bill, bill_date)
    older = []
    if os.path.exists(f):
        for line in open(f).read().splitlines():
            try: d = json.loads(line)
            except ValueError: continue
            if not str(d.get('query_or_url') or '').startswith(pre): continue
            at = str(d.get('at') or '')[:10]
            try: age = (datetime.date.fromisoformat(now) - datetime.date.fromisoformat(at)).days
            except ValueError: age = 0
            if age < DEAD_END_DAYS: return 'already on file'
            older.append(at)
    q = pre + reason + (f' [retried after the dead end of {max(older)}]' if older else '')
    d = {'at': now, 'scope': scope}
    if topic: d['topic_key'] = topic
    d.update({'query_or_url': q, 'result': 'nothing', 'by': FETCHED_BY})
    os.makedirs(store, exist_ok=True)
    with open(f, 'a') as fh: fh.write(json.dumps(d, ensure_ascii=False) + '\n')
    return 'written'
