"""The proofs of cited_law.py prove (spec 2026-12-15-cited-law-wording-design.md, step 3 item 4, and step 4): that a
statute section's saved official wording is the wording from BEFORE a bill's date, and the store writes.

A located record (one per citation, written by `locate` or a collector; controller ruling R3) is flat:
  {citation_key, kind: edition|history|act, url, start_words, end_words,
   edition: url2 (edition N+1, may be absent), cutoff, cutoff2   history: quote, cutoff (only for an older edition)
   act: act_date}                                                 or {citation_key, none: "<what was tried>"}

  prove_edition(loc, bill_date, pages, ds_root)  `cutoff < bill_date < cutoff2` and N's wording == N+1's under norm;
                                                 else the no-session rule: sessions_active(...) == []
  prove_history(loc, bill_date, pages, ds_root)  the page shows the section as of a date at or after bill_date, quote is
                                                 on it, every year in quote < the bill's year, every full date < bill_date
  prove_act(loc, bill_date, pages, ds_root)      act_date < bill_date (the act's own text, cut at 60,000)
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
from _cited_page import ProofError, extract, fetch, norm, page_text   # noqa: E402

SECTION_CAP, ACT_CAP = 12_000, 60_000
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
    older version's saved_copy points to); (page text, saved_copy dict)."""
    ext = 'pdf' if url.lower().split('?')[0].endswith('.pdf') else 'html'
    base = f"{loc['citation_key'].replace(':', '-')}@{when}"
    path, sha = fetch(url, pages, f'{base}.fetching.{ext}', loc['citation_key'].split(':')[0])
    name = f'{base}.{sha[:8]}.{ext}'
    os.replace(path, os.path.join(pages, name))
    rel = '/'.join(['cited-law', 'raw', os.path.basename(os.path.normpath(pages)), name])
    return page_text(os.path.join(pages, name))[0], {'path': rel, 'sha256': sha}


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


def _edition_year(url, cutoff, which):
    """Ruling I2: an edition record's cut-off year must be the edition year in its URL path."""
    ys = url_years(url)
    if not ys or any(y != cutoff[:4] for y in ys):
        raise ProofError(f'{which} URL names edition year(s) {ys or "none"}, not the cut-off year {cutoff[:4]}: {url}')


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
#       carries a ?v= query, which this form refuses)
# Florida, Minnesota, Oregon and the US Code publish by edition year: a history proof there needs `cutoff`.
CURRENT_PAGE = {
    'me': re.compile(r'^https?://(?:www\.)?legislature\.maine\.gov/statutes/(\d+[A-Z-]*)/title\1sec[\w.-]+\.html$'),
    'ky': re.compile(r'^https?://apps\.legislature\.ky\.gov/law/statutes/statute\.aspx\?id=\d+$'),
    'oh': re.compile(r'^https?://codes\.ohio\.gov/ohio-revised-code/section-[\d.]+$'),
    'ut': re.compile(r'^https?://le\.utah\.gov/xcode/Title\w+/Chapter\w+/[\w-]+\.html$'),
}
HISTORY_CHARS = 2000   # a history block longer than this, with no end marker, is refused (fix round 2)
# Where the page itself ends a section's history, besides the next section heading (fix round 1, C1). Maine's page goes
# on to "The Revisor's Office cannot provide legal advice ... Data for this page extracted on 10/05/2026" (live,
# 2026-12-15): without this marker that 2026 date would refuse every Maine bill before 2026.
HISTORY_END = {'me': ["The Revisor's Office cannot provide legal advice"]}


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
    if not ds_root or not os.path.isdir(ds_root): return None, f'no dataset folder ({ds_root or "no --ds given"})'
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
        elif d < end: problems.append(f'the dataset copy of {label} is dated {d}, before {end}')
    if problems: return None, '; '.join(problems) + ': the datasets do not cover the window'
    active = []
    for folder in sorted(glob.glob(os.path.join(ds_root, f'{XX}-*'))):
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


def sessions_active(state, start, end, ds_root):
    """Session names with any bill action dated start < date <= end; None when no dataset covers the window (None is
    not proof)."""
    return session_coverage(state, start, end, ds_root)[0]


# ---------- the proofs ----------

def prove_edition(loc, bill_date, pages, ds_root):
    """Edition N's wording, proven by the bracket (N+1 holds the same wording and bill_date < N+1's cut-off) or by the
    no-session rule (no session met between N's cut-off and bill_date)."""
    _need(loc, 'citation_key', 'url', 'start_words', 'end_words', 'cutoff')
    bill_date, cutoff = _day(bill_date, 'bill_date'), _day(loc['cutoff'], 'cutoff')
    if not cutoff < bill_date: raise ProofError(f'edition N\'s cut-off {cutoff} is not before the bill ({bill_date})')
    num = section_number(loc['citation_key'])
    _edition_year(loc['url'], cutoff, 'edition N')
    if loc.get('url2'):
        if loc['url2'].strip() == loc['url'].strip(): raise ProofError('url2 is the same URL as url: one page cannot bracket a date')
        if loc.get('cutoff2'): _edition_year(loc['url2'], _day(loc['cutoff2'], 'cutoff2'), 'edition N+1')
        if not int(url_years(loc['url2'])[0] if url_years(loc['url2']) else 0) > int(url_years(loc['url'])[0]):
            raise ProofError(f'edition N+1\'s year {url_years(loc["url2"]) or "none"} is not after edition N\'s {url_years(loc["url"])}')
    text, saved = _save(loc, pages, loc['url'], cutoff)
    words = extract(text, num, loc['start_words'], loc['end_words'], SECTION_CAP)
    proof = {'kind': 'edition', 'from': cutoff, 'url': loc['url']}
    why = []
    if not loc.get('url2') or not loc.get('cutoff2'): why.append('no edition N+1 located')
    else:
        cutoff2 = _day(loc['cutoff2'], 'cutoff2')
        if not bill_date < cutoff2: why.append(f'the bill ({bill_date}) is not before edition N+1\'s cut-off {cutoff2}')
        else:
            try: text2, saved2 = _save(loc, pages, loc['url2'], cutoff2)
            except ProofError as e: text2, saved2 = None, None; why.append(f'edition N+1 did not load ({e})')
            if saved2 and saved2['sha256'] == saved['sha256']:
                raise ProofError('editions N and N+1 are the same saved page (same sha256): one page cannot bracket a date')
            try: words2 = extract(text2, num, loc['start_words'], loc['end_words'], SECTION_CAP) if text2 is not None else None
            except ProofError as e: words2 = None; why.append(f'edition N+1 does not hold the section ({e})')   # a gone section: the index, HTTP 200
            if words2 is not None:
                if norm(words2) == norm(words):
                    return _version(loc, bill_date, {**proof, 'detail': f'editions with cut-offs {cutoff} and {cutoff2}, same wording', 'url2': loc['url2']},
                                    words, saved, covers_until=cutoff2)
                why.append(f'the wording of edition N ({cutoff}) and N+1 ({cutoff2}) differ')
    state = loc['citation_key'].split(':')[0]
    active = sessions_active(state, cutoff, bill_date, ds_root)
    if active is None: raise ProofError(f'bracket: {"; ".join(why)}; no-session rule: {session_coverage(state, cutoff, bill_date, ds_root)[1]}')
    if active: raise ProofError(f'bracket: {"; ".join(why)}; no-session rule: sessions with a bill action between {cutoff} and {bill_date}: {", ".join(active)}')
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
    (CURRENT_PAGE, as of today), or an older edition (`cutoff`) whose cut-off is at or after bill_date. The history
    block is taken from the page by the script (history_block); `quote` must lie inside it, and the year and date rule
    runs over the WHOLE block, which is stored as proof.quote so reuse runs on it too (fix round 1, C1).
    covers_until is the as-of date: an older page's history is silent about later changes."""
    _need(loc, 'citation_key', 'url', 'start_words', 'end_words', 'quote')
    bill_date, state = _day(bill_date, 'bill_date'), loc['citation_key'].split(':')[0]
    if loc.get('cutoff'): as_of = _day(loc['cutoff'], 'cutoff')
    else:
        eff = effective_url(loc['url'])
        if state not in CURRENT_PAGE or not CURRENT_PAGE[state].match(eff):
            raise ProofError(f'no cutoff, and the URL is not the {state} current-law page form: {eff}')
        as_of = today()
    if as_of < bill_date: raise ProofError(f'the page is an edition with cut-off {as_of}, before the bill ({bill_date}): its history says nothing about later changes')
    text, saved = _save(loc, pages, loc['url'], as_of)
    words = extract(text, section_number(loc['citation_key']), loc['start_words'], loc['end_words'], SECTION_CAP)
    block = history_block(text, loc['citation_key'], loc['end_words'])
    if norm(loc['quote']) not in block: raise ProofError(f'the history quote is not in the history block on the page after the section: {loc["quote"]!r}')
    bad = _quote_ok(block, bill_date)
    if bad: raise ProofError(bad.replace('history quote', 'history block'))
    page = 'the current page' if not loc.get('cutoff') else f'the edition with cut-off {as_of}'
    return _version(loc, bill_date, {'kind': 'history', 'detail': f'history on {page} ({as_of}), nothing at or after {bill_date[:4]}',
                                     'url': loc['url'], 'quote': block}, words, saved, covers_until=as_of)


def prove_act(loc, bill_date, pages, ds_root=None):
    """The cited act itself, dated (ratified) before bill_date. Cut at 60,000 characters."""
    _need(loc, 'citation_key', 'url', 'start_words', 'end_words', 'act_date')
    bill_date, act_date = _day(bill_date, 'bill_date'), _day(loc['act_date'], 'act_date')
    m = re.search(r':act-\d+-(\d{4})$', loc['citation_key'])
    if not m: raise ProofError(f'the act key {loc["citation_key"]} names no year (want <state>:act-<n>-<YYYY>)')
    if m.group(1) != act_date[:4]: raise ProofError(f'act_date {act_date} is not in the year of the act {loc["citation_key"]}')
    if not act_date < bill_date: raise ProofError(f'the act is dated {act_date}, not before the bill ({bill_date})')
    text, saved = _save(loc, pages, loc['url'], act_date)
    words = extract(text, section_number(loc['citation_key']), loc['start_words'], loc['end_words'], ACT_CAP)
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
