"""CivicPlus Agenda Center: a page of boards, each with its meetings. One year at a time: a longer period shows, without a word, only each board's newest year."""
import html, re, urllib.parse
from datetime import date

import ask as A
import minutes
from records import Answer

clean = lambda s: re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()
us = lambda d: f'{d[5:7]}/{d[8:]}/{d[:4]}'


def boards(t):
    """[(board, its part of the page)]"""
    return [(clean(x.partition('</h2>')[0].partition('>')[2]), x) for x in re.split(r'(?=<h2\b[^>]*data-cp-toggle)', t)[1:]]


def listed(t, where):
    """[Doc] of a page of meetings: the minutes, or the agenda when there are none."""
    out = []
    for board, part in boards(t):
        for row in part.split('catAgendaRow')[1:]:
            links = {k: u for u, k in re.findall(r'href="([^"]*/ViewFile/(Agenda|Minutes)/_\d{8}-\d+)["?]', row)}
            if not links:
                if m := re.search(r'id="_(\d\d)(\d\d)(\d{4})-', row): out.append(minutes.Doc(f'{m[3]}-{m[1]}-{m[2]}', board, 'nothing', ''))
                continue
            k = 'Minutes' if 'Minutes' in links else 'Agenda'; m = re.search(r'_(\d\d)(\d\d)(\d{4})-', links[k])
            out.append(minutes.Doc(f'{m[3]}-{m[1]}-{m[2]}', board, k.lower(), urllib.parse.urljoin(where, html.unescape(links[k])), pdf=True))
    return out


def search(system, q, ask):
    base = system['base'].rstrip('/'); today = str(date.today())
    def page(url, days):
        return ask.page(url, days, 'AgendaCenter', 'the page is not an Agenda Center')
    def year(a, b):
        final, t = page(f'{base}/Search/?term=&CIDs=all&startDate={us(a)}&endDate={us(b)}&dateRange=&dateSelector=', A.SEARCH if b >= f'{int(today[:4]) - 1}-01-01' else A.RECORD)
        return [d for d in listed(t, final) if a <= d.day <= b]
    final, t = page(base, A.SEARCH); out = Answer()
    have = {b: sorted(set(re.findall(r'changeYear\((\d{4})', part))) for b, part in boards(t)}
    mine = sorted({y for b, L in have.items() if q.boards or minutes.governs(b) for y in L})
    if mine:
        out.first = min((d.day for d in year(f'{mine[0]}-01-01', f'{mine[0]}-12-31') if q.boards or minutes.governs(d.body)), default=f'{mine[0]}-01-01')
        past = [d.day for y in mine[:-3:-1] for d in year(f'{y}-01-01', f'{y}-12-31') if d.day <= today and (q.boards or minutes.governs(d.body))]; out.last = max(past, default=f'{mine[-1]}-01-01')
    start, end = minutes.period(q, out); docs = [d for a, b in minutes.years(start, end) if (every := sorted({y for L in have.values() for y in L})) and every[0] <= a[:4] <= today[:4] for d in year(f'{a[:4]}-01-01', f'{a[:4]}-12-31') if start <= d.day <= min(end, today)]
    return minutes.read(docs, q, ask, out, have)
