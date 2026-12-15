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
    """Fetch url into pages as <key>@<when>.<ext>; (page text, saved_copy dict)."""
    name = f"{loc['citation_key'].replace(':', '-')}@{when}.{'pdf' if url.lower().split('?')[0].endswith('.pdf') else 'html'}"
    path, sha = fetch(url, pages, name, loc['citation_key'].split(':')[0])
    rel = '/'.join(['cited-law', 'raw', os.path.basename(os.path.normpath(pages)), name])
    return page_text(path)[0], {'path': rel, 'sha256': sha}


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


# ---------- the no-session rule ----------

def session_coverage(state, start, end, ds_root):
    """(sessions active strictly inside (start, end), why). The first is None when the LegiScan datasets on disk do not
    cover the window: no ds_root, no <ds_root>/_lists/<XX>.json, or a listed session overlapping the window's years with
    no <XX>-<session_id> folder (ruling R8). <XX>-9000xx folders (our Open States conversions) never count toward
    coverage, but an action inside the window in one still marks its session active. A session is named
    `<folder id> <session name>`."""
    XX = state.upper()
    if not ds_root or not os.path.isdir(ds_root): return None, f'no dataset folder ({ds_root or "no --ds given"})'
    lf = os.path.join(ds_root, '_lists', f'{XX}.json')
    if not os.path.exists(lf): return None, f'no LegiScan session list for {XX} ({lf}): the datasets do not cover the window'
    try: listed = json.load(open(lf))
    except (OSError, ValueError) as e: return None, f'the session list {lf} is unreadable: {e}'
    y0, y1 = int(start[:4]), int(end[:4])
    names = {}
    missing = []
    for s in listed:
        sid = str(s.get('session_id')); names[sid] = s.get('session_name') or s.get('session_title') or ''
        a, b = int(s.get('year_start') or 0), int(s.get('year_end') or s.get('year_start') or 0)
        if a <= y1 and b >= y0 and not os.path.isdir(os.path.join(ds_root, f'{XX}-{sid}')):
            missing.append(f'{sid} {names[sid]}'.strip())
    if missing: return None, 'no dataset on disk for the listed session(s) ' + '; '.join(missing) + ': the datasets do not cover the window'
    active = []
    for folder in sorted(glob.glob(os.path.join(ds_root, f'{XX}-*'))):
        sid = os.path.basename(folder)[len(XX) + 1:]
        hit = None
        for sess in sorted(glob.glob(os.path.join(folder, XX, '*'))):
            for f in sorted(glob.glob(os.path.join(sess, 'bill', '*.json'))):
                try: b = json.load(open(f)).get('bill') or {}
                except (OSError, ValueError): continue
                sinfo = b.get('session') or {}
                ya, yb = int(sinfo.get('year_start') or y0), int(sinfo.get('year_end') or sinfo.get('year_start') or y1)
                if ya > y1 or yb < y0 - 1: break          # a session wholly outside the window's years (one year of slack)
                for h in b.get('history') or []:
                    d = str(h.get('date') or '')
                    if DAY.match(d) and start < d < end:
                        hit = f"{sid} {names.get(sid) or sinfo.get('session_name') or os.path.basename(sess)}".strip()
                        break
                if hit: break
            if hit: break
        if hit: active.append(hit + (' (Open States conversion)' if OPEN_STATES.match(sid) else ''))
    return active, 'datasets cover the window'


def sessions_active(state, start, end, ds_root):
    """Session names with any bill action dated strictly inside (start, end); None when no dataset covers the window
    (None is not proof)."""
    return session_coverage(state, start, end, ds_root)[0]


# ---------- the proofs ----------

def prove_edition(loc, bill_date, pages, ds_root):
    """Edition N's wording, proven by the bracket (N+1 holds the same wording and bill_date < N+1's cut-off) or by the
    no-session rule (no session met between N's cut-off and bill_date)."""
    _need(loc, 'citation_key', 'url', 'start_words', 'end_words', 'cutoff')
    bill_date, cutoff = _day(bill_date, 'bill_date'), _day(loc['cutoff'], 'cutoff')
    if not cutoff < bill_date: raise ProofError(f'edition N\'s cut-off {cutoff} is not before the bill ({bill_date})')
    num = section_number(loc['citation_key'])
    text, saved = _save(loc, pages, loc['url'], cutoff)
    words = extract(text, num, loc['start_words'], loc['end_words'], SECTION_CAP)
    proof = {'kind': 'edition', 'from': cutoff, 'url': loc['url']}
    why = []
    if not loc.get('url2') or not loc.get('cutoff2'): why.append('no edition N+1 located')
    else:
        cutoff2 = _day(loc['cutoff2'], 'cutoff2')
        if not bill_date < cutoff2: why.append(f'the bill ({bill_date}) is not before edition N+1\'s cut-off {cutoff2}')
        else:
            try: words2 = extract(_save(loc, pages, loc['url2'], cutoff2)[0], num, loc['start_words'], loc['end_words'], SECTION_CAP)
            except ProofError as e: why.append(f'edition N+1 does not hold the section ({e})')   # a gone section: the index, HTTP 200
            else:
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
    """The section's own history line, on a page showing it as of a date at or after bill_date: the current page (as of
    today), or an older edition (`cutoff`) whose cut-off is at or after bill_date. covers_until is that as-of date: an
    older page's history is silent about later changes."""
    _need(loc, 'citation_key', 'url', 'start_words', 'end_words', 'quote')
    bill_date = _day(bill_date, 'bill_date')
    as_of = _day(loc['cutoff'], 'cutoff') if loc.get('cutoff') else today()
    if as_of < bill_date: raise ProofError(f'the page is an edition with cut-off {as_of}, before the bill ({bill_date}): its history says nothing about later changes')
    bad = _quote_ok(loc['quote'], bill_date)
    if bad: raise ProofError(bad)
    text, saved = _save(loc, pages, loc['url'], as_of)
    if norm(loc['quote']) not in norm(text): raise ProofError(f'the history quote is not on the page: {loc["quote"]!r}')
    words = extract(text, section_number(loc['citation_key']), loc['start_words'], loc['end_words'], SECTION_CAP)
    page = 'the current page' if not loc.get('cutoff') else f'the edition with cut-off {as_of}'
    return _version(loc, bill_date, {'kind': 'history', 'detail': f'history line on {page} ({as_of}), nothing at or after {bill_date[:4]}',
                                     'url': loc['url'], 'quote': loc['quote']}, words, saved, covers_until=as_of)


def prove_act(loc, bill_date, pages, ds_root=None):
    """The cited act itself, dated (ratified) before bill_date. Cut at 60,000 characters."""
    _need(loc, 'citation_key', 'url', 'start_words', 'end_words', 'act_date')
    bill_date, act_date = _day(bill_date, 'bill_date'), _day(loc['act_date'], 'act_date')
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
