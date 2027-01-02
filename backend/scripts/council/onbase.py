"""OnBase Agenda Online. Its search takes dates and gives at most 50, 100 or 250 meetings, so a full answer is asked again in halves.
Two forms of page: a list kept as data, and a table of links. Two addresses for a file: which one works depends on the site's version."""
import html, json, re, urllib.parse
from datetime import date, timedelta

import ask as A
import minutes
from records import Answer

KINDS = {'2': 'minutes', '3': 'summary', '1': 'agenda'}   # in this order: what was done, before what was planned
iso = lambda s: '{2}-{0:0>2}-{1:0>2}'.format(*s.split('/'))
shift = lambda d, n: str(date.fromisoformat(d) + timedelta(n))


def doc(root, day, body, files):
    k = next((k for k in KINDS if k in files), None)
    if not k: return minutes.Doc(day, body, 'nothing', '')
    u = urllib.parse.quote(files[k], safe="/:?=&%(),'")
    at = lambda how, more='': re.sub(r'/Documents/Download[Ff]ile/', f'/Documents/{how}/', u) + more
    return minutes.Doc(day, body, KINDS[k], at('DownloadFileBytes'), at('ViewDocument', '&itemId=0&publishId=0&isSection=false'), pdf=True)


def listed(t, root):
    """[Doc] of a page of results."""
    if (i := t.find('"Meetings":[')) >= 0:
        out = []
        for m in json.JSONDecoder().raw_decode(t[i + 11:])[0]:
            files = {k: f"{root}/Documents/DownloadFile/{m[n + 'UniqueName']}.pdf?documentType={k}&meetingId={m['ID']}" for k, n in (('1', 'Agenda'), ('2', 'Minutes'), ('3', 'Summary')) if m[f'Is{n}Available'] and m[n + 'UniqueName']}
            out.append(doc(root, m['Time'][:10], f"{m['Name']} ({m['MeetingTypeName']})", files))
        return out
    host = '{0.scheme}://{0.netloc}'.format(urllib.parse.urlsplit(root)); found = {}
    for n, row in re.findall(r'<tr\b[^>]*class="meeting-row"[^>]*data-meeting-id="(\d+)"[^>]*>(.*?)</tr>', t, re.S):
        d = re.search(r'data-sortable-label="(\d+/\d+/\d{4})"', row); names = re.findall(r'data-sortable-type="mtg(?:Name|Type)"[^>]*>(.*?)</td>', row, re.S)
        if d: found[n] = [iso(d[1]), ' '.join(re.sub(r'\s+', ' ', html.unescape(x)).strip() for x in names), {}]
    for a in re.findall(r'<a\b[^>]*>', t):
        h = re.search(r'href="([^"]*/Documents/Download[Ff]ile/[^"]*)"', a); m = re.search(r'title="(?:Download|View)[^"]*? for ([^"]*?) on (\d+/\d+/\d{4})', a)
        if not h or not m: continue
        u = html.unescape(h[1]); k, n = (re.search(x + r'=(\d+)', u) for x in ('documentType', 'meetingId'))
        if k and n: found.setdefault(n[1], [iso(m[2]), html.unescape(m[1]), {}])[2].setdefault(k[1], host + u)
    return [doc(root, *x) for x in found.values()]


def search(system, q, ask):
    root = system['base'].rstrip('/'); today = str(date.today())
    def between(a, b):
        us = lambda d: f'{d[5:7]}%2F{d[8:]}%2F{d[:4]}'
        _, t = ask.page(f'{root}/Meetings/Search?dropid=11&dropsv={us(a)}&dropev={us(b)}', A.SEARCH if b >= shift(today, -365) else A.RECORD)
        if 'Meeting Search Results' not in t: raise A.Down('its search gave an error page')
        L = listed(t, root)
        # the sites that keep the list as data have the sentence in every page, inside a script
        full = re.search(r'"WarningCode": ?"SEARCHLIMITHIT"', t) if '"Meetings":[' in t else 'The Search Limit has been reached' in t
        if a < b and (full or L and len(L) % 50 == 0):
            mid = shift(a, (date.fromisoformat(b) - date.fromisoformat(a)).days // 2); return between(a, mid) + between(shift(mid, 1), b)
        return [d for d in L if a <= d.day <= b]
    out = Answer(); start, end = minutes.period(q, out); end = min(end, today); docs = between(start, end) if start <= end else []
    around = docs + between(shift(start, -60), shift(start, -1)) + (between(shift(end, 1), min(today, shift(end, 60))) if end < today else [])
    days = [d.day for d in around if q.boards or minutes.governs(d.body)]; out.first, out.last = min(days, default=''), max(days, default='')
    out.notes.append('The dates above are only of the meetings seen around this period: the site does not say where its records start.')
    return minutes.read(docs, q, ask, out)
