"""Legistar: the public data service (webapi.legistar.com/v1/<client>) says what happened; the public page (<client>.legistar.com) is what
we cite. Papers stand on hosts that are closed to our tools (legistar1.com, granicus.com); the same paper is often open at <client>.legistar.com/View.ashx.

What earlier sessions paid for, and this reader now does by itself:
- The data service's MatterId is not the ID of the public page. gateway.aspx?m=l&id=/matter.aspx?key=<MatterId> leads there, and the page must print the file number.
- The votes of an action stand under /eventitems/<MatterHistoryId>/votes. Any other id gives an empty list, which reads as "no vote".
- A search looks at titles only and has no word boundary: `rent` also gives "concurrent".
- One $top is a cap, not a window: pages of 1,000.
- A long search with several phrases was refused; one short phrase a request was not.
- MatterTextPlain hides what an amendment strikes out. The RTF shows it (marked_text).
- Some councils print the names in the title or in a sentence (Boston), or only in the minutes."""
import html, re, urllib.parse
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
import ask as A
from records import Action, Answer, Item, inside, printed_votes, word_start

API, PAGE, PAGES = 'https://webapi.legistar.com/v1/', 1000, 5
day = lambda s: (s or '')[:10]
clean = lambda s: re.sub(r'[ \t]+', ' ', re.sub(r'\s*[\r\n]+\s*', '\n', s or '')).strip()
lit = lambda s: urllib.parse.quote(s.replace("'", "''"), safe='()/,')   # a value inside quotes: ' is doubled, & must not end the search


def search(system, q, ask):
    c = system['client']; site = f'https://{c}.legistar.com/'
    def rows(path, days=A.RECORD):
        try: return ask.json(API + c + '/' + path, days)
        except A.Closed as e: raise A.Closed(f'the data service: {e}. The council has its own search page', site + 'Legislation.aspx')
    def one_end(order):
        r = rows(f"matters?$filter=MatterIntroDate%20ge%20datetime%271950-01-01%27%20and%20MatterIntroDate%20le%20datetime%27{date.today() + timedelta(1)}%27&$orderby=MatterIntroDate%20{order}&$top=1", A.SEARCH)
        return day(r[0]['MatterIntroDate']) if r else ''
    out = Answer(first=one_end('asc'), last=one_end('desc'))
    found, dropped = {}, 0
    if q.file: found = {m['MatterId']: m for m in rows(f"matters?$filter=MatterFile%20eq%20%27{lit(q.file)}%27", A.SEARCH)}
    for w in ([] if q.file else q.words):
        v = lit(w); ok = word_start(w)
        for n in range(PAGES):
            got = rows(f'matters?$filter=substringof(%27{v}%27,MatterTitle)%20or%20substringof(%27{v}%27,MatterName)&$orderby=MatterIntroDate%20desc&$top={PAGE}&$skip={n * PAGE}', A.SEARCH)
            for m in got:
                if not any(inside(day(m[k]), q) for k in ('MatterIntroDate', 'MatterAgendaDate', 'MatterPassedDate')): continue
                if ok.search(m['MatterTitle'] or '') or ok.search(m['MatterName'] or ''): found[m['MatterId']] = m
                else: dropped += 1
            if len(got) < PAGE: break
        else: out.notes.append(f'"{w}" is in more than {PAGE * PAGES:,} titles: only the newest were read. Use more words.')
    L = sorted(found.values(), key=lambda m: max(day(m['MatterPassedDate']), day(m['MatterAgendaDate']), day(m['MatterIntroDate'])), reverse=True)
    if not q.file: out.notes.insert(0, 'Only titles were searched, not the papers or the minutes.')
    if dropped: out.notes.append(f'{dropped} titles have the words only inside a longer word and were left out.')
    with ThreadPoolExecutor(2) as ex:   # the public page comes from another site, so it needs not wait for the data service
        pages = [ex.submit(public_page, site, m, ask, fresh(m)) for m in L[:q.limit]]
        for m, p in zip(L, pages): out.items.append(full(m, rows, p.result(), site, q))
    out.items += [brief(m) for m in L[q.limit:q.limit + 200]]; out.more = max(0, len(L) - q.limit - 200)
    return out


def brief(m):
    return Item(number=m['MatterFile'] or f"(no number, MatterId {m['MatterId']})", title=clean(m['MatterTitle'] or m['MatterName']), status=m['MatterStatusName'] or '', body=m['MatterBodyName'] or '',
                dates={k: day(m[f]) for k, f in (('introduced', 'MatterIntroDate'), ('agenda', 'MatterAgendaDate'), ('passed', 'MatterPassedDate')) if m[f]}, full=False)


def fresh(m):
    """Days an answer about this record is good for: a record that moved in the last two months may still change."""
    new = max(day(m['MatterPassedDate']), day(m['MatterAgendaDate']), day(m['MatterIntroDate']), day(m.get('MatterLastModifiedUtc')))
    return A.SEARCH if new > str(date.today() - timedelta(60)) else A.RECORD


def public_page(site, m, ask, days):
    """(address, page), or (None, why). The gateway serves another file without a word when the number is wrong: the page must print ours."""
    try: final, t = ask.page(f"{site}gateway.aspx?m=l&id=/matter.aspx?key={m['MatterId']}", days)
    except (A.Closed, A.Down) as e: return None, f'the public page was not read: {e}'
    if not re.search(r'LegislationDetail\.aspx\?ID=\d+&GUID=[0-9A-F-]+', final, re.I): return None, 'the council shows no public page of this record'
    said = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', t)))
    if not m['MatterFile'] or m['MatterFile'].strip() not in said: return None, 'the public page shows another file number: not cited'
    return final, t


def full(m, ask_rows, page, site, q):
    days = fresh(m); rows = lambda path: ask_rows(path, days)
    x = brief(m); x.full = True; base = f"matters/{m['MatterId']}/"; cite, t = page
    if cite: x.cite, x.papers = cite, papers(t, site)
    else: x.notes.append(t)
    x.sponsors = list(dict.fromkeys(clean(s['MatterSponsorName']) for s in rows(base + 'sponsors') if s['MatterSponsorName']))
    hist = rows(base + 'histories'); silent = []
    for h in hist:
        a = Action(date=day(h['MatterHistoryActionDate']), body=h.get('MatterHistoryActionBodyName') or '', what=clean(h['MatterHistoryActionName']), result=h.get('MatterHistoryPassedFlagName') or '',
                   mover=clean(h.get('MatterHistoryMoverName')), seconder=clean(h.get('MatterHistorySeconderName')), tally=clean(h.get('MatterHistoryTally')))
        said = clean(h.get('MatterHistoryActionText'))
        if len(said) > len(a.what) + 3: a.what += ': ' + said
        if h.get('MatterHistoryEventId'):
            for v in rows(f"eventitems/{h['MatterHistoryId']}/votes"): a.votes.setdefault(v['VoteValueName'] or 'no value', []).append(clean(v['VotePersonName']))
            if not a.votes: a.votes = printed_votes(a.what)
            if not a.votes and (a.result or a.tally or a.mover or re.search(r'adopt|pass|fail|approv|denied|carried|defeat', a.what, re.I)): silent.append(h)
        x.actions.append(a)
    if silent and (v := printed_votes(x.title)) and len(silent) == 1:   # Boston: in the title, which then tells of the last action
        next(a for a in x.actions if a.date == day(silent[0]['MatterHistoryActionDate']) and not a.votes).votes = v; silent = []
    if cite: vote_pages(x.actions, t, site)
    if silent:
        try: where = rows(f"events/{silent[-1]['MatterHistoryEventId']}").get('EventInSiteURL') or ''
        except (A.Closed, A.Down): where = ''
        x.notes.append('The data gives no names for a vote' + (f': the minutes are linked on {where}' if where else ': look in the minutes of that day') + '. A later meeting approves them.')
    if q.text: x.text = text_of(rows, base)
    return x


def papers(t, site):
    out = {}
    for m in re.finditer(r'<a\b[^>]*href="(View\.ashx\?[^"]+)"[^>]*>(.*?)</a>', t, re.S | re.I):
        name = clean(html.unescape(re.sub(r'<[^>]+>', ' ', m[2])))
        if name: out.setdefault(site + html.unescape(m[1]), name)
    return [(n, u) for u, n in out.items()]


def vote_pages(actions, t, site):
    """The page of each vote, by day and action. Two rows that look the same are paired only when the data has as many: a wrong vote page is worse than none."""
    got = {}
    for tr in re.findall(r'<tr\b.*?</tr>', t, re.S | re.I):
        m = re.search(r'HistoryDetail\.aspx\?ID=\d+&(?:amp;)?GUID=[0-9A-F-]+', tr, re.I); said = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', tr)))
        d = re.search(r'\b(\d{1,2})/(\d{1,2})/(\d{4})\b', said)
        if m and d: got.setdefault(f'{d[3]}-{int(d[1]):02}-{int(d[2]):02}', []).append((said.lower(), site + html.unescape(m[0])))
    used = {}
    for a in actions: used.setdefault((a.date, a.what.split(':')[0].lower()), []).append(a)
    for (d, what), L in used.items():
        hit = [u for s, u in got.get(d, []) if re.sub(r'\s+', ' ', what) in s]
        if len(hit) == len(L) == 1: L[0].page = hit[0]


def text_of(rows, base):
    v = rows(base + 'versions')
    if not v: return ''
    r = rows(f"{base}texts/{v[-1]['Key']}"); rtf = r.get('MatterTextRtf')
    if rtf: return marked_text(rtf)
    t = clean(r.get('MatterTextPlain'))
    return t and 'NOT KNOWN whether words are struck out or new: only the plain text is there.\n' + t


SKIP = {'fonttbl', 'colortbl', 'stylesheet', 'info', 'pict', 'object', 'themedata', 'colorschememapping', 'latentstyles', 'datastore', 'generator', 'listtable', 'listoverridetable', 'header', 'footer', 'pntext', 'pntxtb', 'pntxta', 'fldinst', 'rsidtbl', 'xmlnstbl'}


def marked_text(rtf):
    """RTF to text, with [STRUCK: ...] and [NEW: ...] (underlined) where the paper marks an amendment."""
    out, stack, runs, st, i = [], [], [], dict(skip=False, uc=1), 0   # runs: (mark, character)
    def put(s):
        if not st['skip']: runs.extend(('STRUCK' if st.get('strike') else 'NEW' if st.get('ul') else '', ch) for ch in s)
    while i < len(rtf):
        c = rtf[i]
        if c == '{': stack.append(dict(st)); i += 1
        elif c == '}': st = stack.pop() if stack else st; i += 1
        elif c == '\\':
            m = re.match(r"\\([a-zA-Z]+)(-?\d+)? ?", rtf[i:i + 60])
            if m:
                w, n = m[1], m[2]; i += len(m[0])
                if w in SKIP: st['skip'] = True
                elif w in ('strike', 'striked', 'strikec'): st['strike'] = n != '0'
                elif w == 'ulnone': st['ul'] = False
                elif w in ('ul', 'uld', 'uldb', 'ulw'): st['ul'] = n != '0'
                elif w == 'plain': st['strike'] = st['ul'] = False
                elif w in ('par', 'line', 'row', 'sect', 'page'): put('\n')
                elif w in ('tab', 'cell'): put('\t')
                elif w in ('lquote', 'rquote', 'ldblquote', 'rdblquote', 'endash', 'emdash', 'bullet'): put({'lquote': '‘', 'rquote': '’', 'ldblquote': '“', 'rdblquote': '”', 'endash': '–', 'emdash': '—', 'bullet': '•'}[w])
                elif w == 'uc': st['uc'] = int(n or 1)
                elif w == 'bin': i += int(n or 0)
                elif w == 'u' and n:
                    put(chr(int(n) % 65536))
                    for _ in range(st['uc']): i += 4 if rtf[i:i + 2] == "\\'" else 1 if rtf[i:i + 1] not in '{}\\' else 0
            elif rtf[i:i + 2] == "\\'": put(bytes([int(rtf[i + 2:i + 4], 16)]).decode('cp1252', 'replace')); i += 4
            elif rtf[i:i + 2] == '\\*': st['skip'] = True; i += 2
            elif rtf[i:i + 2] == '\\~': put(' '); i += 2
            elif rtf[i:i + 2] in ('\\-', '\\_'): put('' if rtf[i + 1] == '-' else '-'); i += 2
            elif rtf[i:i + 2] in ('\\\n', '\\\r'): put('\n'); i += 2
            else: put(rtf[i + 1:i + 2]); i += 2
        elif c in '\r\n': i += 1
        else: put(c); i += 1
    was = ''
    for mark, ch in runs:
        if not ch.strip(): mark = was if ch != '\n' else ''   # a space between two struck words belongs to them
        if mark != was: out.append((']' if was else '') + (f'[{mark}: ' if mark else '')); was = mark
        out.append(ch)
    t = ''.join(out) + (']' if was else '')
    return re.sub(r'\n\s*\n+', '\n', re.sub(r'(\s+)\]', r']\1', t)).strip()
