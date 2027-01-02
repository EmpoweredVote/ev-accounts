"""For systems that only list meetings with their files: open the minutes of the period and look for the words in them.
A site's own search is not used to say "no match": on 2027-01-01 it missed a word that stood in 2 of 6 minutes."""
import datetime, re
from collections import Counter
from dataclasses import dataclass

import ask as A
from records import Item, inside, word_start

GOVERNS = re.compile(r'\b(council|commissioners|(county|city|town) commission|(board of|county) (supervisors|education|trustees|aldermen|alderpersons|selectmen|county)|(school|town|village|select|county|governing) ?(board|committee)|aldermen|selectmen|city commission|assembly|legislature|board of directors)\b', re.I)
ADVISES = re.compile(r'\b(advisory|planning|zoning|youth|arts?|cultural|library|historic|housing authority|appeals|adjustment|neighbou?rhood council|sub-?committee)\b', re.I)
ITSELF = re.compile(r'\b(city|town|county|village|common|metro) council\b(?! *(and \w+ )?(advisory|sub-?committee|youth|committee))', re.I)   # "City Council and Planning Commission" is a meeting of the council
SHORT = 200        # letters: a file with less is a scan
AROUND = 300, 900  # letters printed before and after the words: a vote stands after the item
QUOTES = 5
REFUSED = 2


@dataclass
class Doc:
    day: str     # of the meeting, YYYY-MM-DD
    body: str    # the board, in the site's words
    kind: str    # 'minutes', or 'summary' or 'agenda' where the site has no minutes of that meeting
    url: str            # '' = the meeting is listed without a file
    other: str = ''     # a second address of the same file: which one works depends on the site
    get: object = None  # how to reach it, when our fetcher cannot: () -> bytes
    pdf: bool = False   # the file must be a PDF: a page in its place is an error page


def governs(body): return bool(ITSELF.search(body)) or bool(GOVERNS.search(body)) and not ADVISES.search(body)


def period(q, out, today=None):
    """(start, end) to read. Minutes are opened one by one, so a search without --from would never end."""
    end = q.end or today or str(datetime.date.today())
    if q.start: return q.start, end
    start = str(datetime.date.fromisoformat(end) - datetime.timedelta(365)); out.unread.append(f'without --from only the minutes from {start} on are read')
    return start, end


def years(start, end):
    """[(first day, last day)] of every calendar year of the period."""
    return [(max(start, f'{y}-01-01'), min(end, f'{y}-12-31')) for y in range(int(start[:4]), int(end[:4]) + 1)]


def quotes(text, patterns):
    """[(page of the file, the words with what stands around them)]"""
    spans = []
    for a, b in sorted(m.span() for p in patterns for m in p.finditer(text)):
        a, b = max(0, a - AROUND[0]), b + AROUND[1]
        if spans and a <= spans[-1][1]: spans[-1][1] = b
        else: spans.append([a, b])
    return [(text.count('\f', 0, a + AROUND[0]) + 1, re.sub(r'\s*\n\s*', '\n', re.sub(r'[ \t\f]+', ' ', text[a:b])).strip()) for a, b in spans]


def read(docs, q, ask, out, today=None):
    """Fill `out` (records.Answer) from the listed files `docs`, newest first. What was not read goes to out.unread."""
    start, end = q.start or min((d.day for d in docs), default=''), min(q.end or '9999', today or str(datetime.date.today()))
    docs = [d for d in docs if inside(d.day, q)]; mine = [d for d in docs if q.boards or governs(d.body)]; other = Counter(d.body for d in docs if d not in mine)
    start = max(start, out.first) if start else ''   # before the records start there is nothing to miss: the outcome says where they start
    if not mine and (not out.first or end >= out.first): out.unread.append('no minutes of the council or board itself are listed for this period' + (f'. Listed: {", ".join(sorted(other))}. Add --all-boards to read these' if other else ''))
    elif other: out.notes.append(f'Not read, the files of other boards: {", ".join(sorted(other))}. Add --all-boards to read them too.')
    if mine and start:
        empty = [a[:4] for a, b in years(start, end) if (datetime.date.fromisoformat(b) - datetime.date.fromisoformat(a)).days > 60 and not any(a <= d.day <= b for d in mine)]
        if empty: out.unread.append('no meeting of the council or board is listed for ' + ', '.join(empty))
    bare = [d for d in mine if not d.url]; mine = [d for d in mine if d.url]
    if bare: out.unread.append(f'{len(bare)} meetings are listed without any file, {min(d.day for d in bare)} to {max(d.day for d in bare)}')
    mine.sort(key=lambda d: (d.day, d.url), reverse=True); todo, rest = mine[:q.read], mine[q.read:]
    if rest: out.unread.append(f'{len(rest)} more files, of {rest[-1].day} to {rest[0].day}: ask again with --to {rest[0].day}, or with --read {len(mine)}')
    want = [word_start(w) for w in q.words or [q.file]]; done, scans, bad, shut, second = Counter(), [], [], [], False
    for d in todo:
        if len(shut) >= REFUSED and not done: break   # it gives the list and keeps the files: asking on is no use
        text = why = None
        for u in sorted(filter(None, (d.url, d.other)), key=lambda u: u == d.url if second else u != d.url):
            try: text = ask.text(u, pdf=d.pdf, get=d.get); second = u != d.url; d.url, d.other = u, ''; break
            except (A.Down, A.Closed) as e: why = why or e
        if isinstance(why, A.Closed) and text is None: shut.append(d); continue
        if text is None: bad.append(f'{d.day} {d.url} ({why})'); continue
        if len(re.sub(r'\s', '', text)) < SHORT: scans.append(f'{d.day} {d.url}'); continue
        done[d.kind] += 1; L = quotes(text, want)
        if not L: ask.opened.pop(d.url, None); continue
        x = Item(title=f'{d.body}, {d.kind} of {d.day}', body=d.body, dates={'meeting': d.day}, cite=d.url, quotes=L[:QUOTES], full=len(out.items) < q.limit, text=text if q.text else '')
        if d.kind == 'summary': x.notes.append('A summary of what was done, not the minutes themselves.')
        if d.kind == 'motions': x.title = f'{d.body}, {d.day}: agenda with its motions and votes'
        if d.kind == 'agenda': x.notes.append('An agenda says what was planned, not what was done.')
        if len(L) > QUOTES: x.notes.append(f'{len(L) - QUOTES} more places in this file have the words.')
        out.items.append(x)
    if shut and not done: raise A.Closed(f'it lists {len(mine)} meetings of this period and refuses their files ({why}). To open by hand: ' + '; '.join(f'{d.day} {d.kind} {d.url}' for d in todo[:10]) + (' ...' if len(todo) > 10 else ''))
    for what, L in (('were refused', [f'{d.day} {d.url}' for d in shut]), ('have no text (scans)', scans), ('could not be opened', bad)):
        if L: out.unread.append(f'{len(L)} files {what}: ' + '; '.join(L[:5]) + (' ...' if len(L) > 5 else ''))
    out.searched = ' and '.join(f'{n} {w}' for w, n in (('minutes', done['minutes']), ('summaries', done['summary']), ('agendas', done['agenda']), ('agendas with their motions and votes', done['motions'])) if n) or 'no files'
    out.notes.insert(0, f'Read: {out.searched}.' + ('' if done['motions'] else ' An agenda or summary is read only where a meeting has no minutes.') + ' The attached files and packets were not read.')
    return out
