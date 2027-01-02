"""For systems that only list meetings with their files: open the minutes of the period and look for the words in them.
A site's own search is not used to say "no match": on 2027-01-01 it missed a word that stood in 2 of 6 minutes."""
import datetime, re, unicodedata
from collections import Counter
from dataclasses import dataclass
from datetime import date

import ask as A
from records import Item, inside, word_start

BODY = (r"(?:(?:city|town|county|village|common|metro(?:politan)?|borough|municipal) council|(?:mayor|commissioners?) ?(?:and|&|/) ?(?:the )?council|council ?(?:and|&) ?commissioners?"
        r"|(?:county|city|town) commission(?:ers?)?|board of (?:(?:county|city|town|township) )?(?:commissioners|supervisors|selectmen)|board of (?:school )?(?:education|trustees|directors|alder(?:s|men|persons))"
        r"|(?:school|town(?:ship)?|village|select|county|governing) ?board|school committee|board of selectmen|governing body|fiscal court|quorum court|police jury|commissioners?)")
STARTS = re.compile(rf"^(?:(?:special|joint|regular|adjourned|main|meeting|of|the|\d+\.) )*(?:{BODY}|(?:council|commission)(?! (?:on|of|for)\b)|assembly|legislature|aldermen|selectmen)\b(?! *(?:advisory|youth|sub-?committee|building|\w+ sub-?committee))", re.I)
NAMES = re.compile(rf"\b{BODY}\b", re.I)
OTHER = re.compile(r'\b(advisory|planning|zoning|youth|arts?|cultural|library|historic|aviation|airport|parks?|police|appeals|adjustment|sub-?committee|foundation|board of (directors|trustees))\b', re.I)
PART = re.compile(r'\b(authority|agency|district|committee|comments|hearing officer)\b', re.I)
SHORT = 200        # letters: a file with less is a scan
AROUND = 300, 900  # letters printed before and after the words: a vote stands after the item
QUOTES = 5
GAP = 75           # days without a meeting: longer than a summer break
REFUSED = 2


@dataclass
class Doc:
    day: str     # of the meeting, YYYY-MM-DD
    body: str    # the board, in the site's words
    kind: str    # 'minutes', or 'summary' or 'agenda' where the site has no minutes of that meeting
    url: str            # '' = the meeting is listed without a file
    other: str = ''     # a second address of the same file: which one works depends on the site
    get: object = None  # how to reach it, when our fetcher cannot: () -> bytes
    own: str = ''       # 'board': the site itself says that this is a meeting of the governing board
    pdf: bool = False   # the file must be a PDF: a page in its place is an error page


def governs(body): return bool(STARTS.search(body)) or bool(NAMES.search(body)) and not OTHER.search(body)


def which(body):
    """'council', 'commissioners' or 'board': each must cover the period by itself. '' for a committee, or the council sitting as another body."""
    if not governs(body) or re.search(r'council (sub-?)?committee', body, re.I) or PART.search(re.sub('school committee', '', body, flags=re.I)) and not STARTS.search(body) or re.match('governing body of fire', body, re.I): return ''
    return 'council' if re.search('council', body, re.I) else 'commissioners' if re.search('commission', body, re.I) else 'board'


def period(q, out, today=None):
    """(start, end) to read. Minutes are opened one by one, so a search without --from would never end."""
    end = q.end or today or str(date.today())
    if q.start: return q.start, end
    start = str(date.fromisoformat(end) - datetime.timedelta(365)); out.unread.append(f'without --from only the minutes from {start} on are read')
    return start, end


def years(start, end):
    """[(first day, last day)] of every calendar year of the period."""
    return [(max(start, f'{y}-01-01'), min(end, f'{y}-12-31')) for y in range(int(start[:4]), int(end[:4]) + 1)]


def unbroken(text):
    """"stabili-" at the end of a line and "zation" on the next, as one word. No letter changes its page: the length stays the same."""
    return re.sub(r'(?<=\w)[-\u00ad]([ \t]*\n\s*)(\w+)', r'\2\1 ', text)


def quotes(text, patterns):
    """[(page of the file, the words with what stands around them)]"""
    text = unicodedata.normalize('NFKC', text); spans = []
    for a, b in sorted({m.span() for t in (text, unbroken(text)) for p in patterns for m in p.finditer(t)}):
        page = text.count('\f', 0, a) + 1; a, b = max(0, a - AROUND[0]), b + AROUND[1]
        if spans and a <= spans[-1][1]: spans[-1][1] = b
        else: spans.append([a, b, page])
    return [(page, re.sub(r'\s*\n\s*', '\n', re.sub(r'[ \t\f]+', ' ', text[a:b])).strip()) for a, b, page in spans]


def holes(days, start, end):
    """[(from, to)] of the period without a meeting for more than GAP days."""
    gone = lambda a, b: (date.fromisoformat(b) - date.fromisoformat(a)).days; L = [start, *sorted(d for d in days if start <= d <= end), end]
    return [(a, b) for a, b in zip(L, L[1:]) if gone(a, b) > GAP or len(L) == 2 and gone(a, b) > 45]


def read(docs, q, ask, out, known=(), today=None):
    """Fill `out` (records.Answer) from the listed files `docs`, newest first. What was not read goes to out.unread.
    `known`: the boards this system has (names), also those without a meeting in the period."""
    today = today or str(date.today()); start, end = q.start or min((d.day for d in docs), default=''), min(q.end or today, today); kind = lambda d: d.own or which(d.body)
    docs = list({(d.day, d.body, d.url): d for d in docs if inside(d.day, q)}.values()); mine = [d for d in docs if q.boards or d.own or governs(d.body)]; other = Counter(d.body for d in docs if d not in mine)
    if other: out.skipped = ', '.join(sorted(other)); out.notes.append(f'Not read, the files of other boards: {out.skipped}. Add --all-boards to read them too.')
    start = max(start, out.first) if start else ''   # before the records start there is nothing to miss: the outcome says where they start
    kinds = {k for d in docs if (k := kind(d))} | {k for b in known if (k := which(b))}
    if start and start <= end:
        for k in sorted(kinds):
            out.unread += [f'no meeting of the {k} is listed from {a} to {b}' for a, b in holes([d.day for d in docs if kind(d) == k], start, end)]
    if not any(map(kind, docs)) and not out.unread and (not out.first or end >= out.first): out.unread.append('no minutes of the council or board itself are listed for this period' + (f'. Listed: {out.skipped}. Add --all-boards to read these' if other else ''))
    bare = [d for d in mine if not d.url]; mine = [d for d in mine if d.url]
    if bare: out.unread.append(f'{len(bare)} meetings are listed without any file, {min(d.day for d in bare)} to {max(d.day for d in bare)}')
    mine.sort(key=lambda d: (d.day, d.url), reverse=True); todo, rest = mine[:q.read], mine[q.read:]
    if rest: out.unread.append(f'{len(rest)} more files, of {rest[-1].day} to {rest[0].day}: ask again with --to {rest[0].day}, or with --read {len(mine)}')
    want = [word_start(w) for w in q.words] or [re.compile(word_start(q.file).pattern + r'(?!\w)', re.I)]; done, scans, part, bad, shut, second, no = Counter(), [], [], [], [], False, 0
    for n, d in enumerate(todo):
        if no >= REFUSED: out.unread.append(f'{len(todo) - n} more files were not asked for, because the site refused the last {no}'); break
        text = why = None
        for u in sorted(filter(None, (d.url, d.other)), key=lambda u: u == d.url if second else u != d.url):
            try: text = ask.text(u, pdf=d.pdf, get=d.get, settled=d.day); second = u != d.url; d.url, d.other = u, ''; break
            except A.Closed as e: why = e; break   # a refusal: the second address is for a broken one only
            except A.Down as e: why = why or e
        if isinstance(why, A.Closed) and text is None: shut.append(d); no += 1; continue
        no = 0
        if text is None: bad.append(f'{d.day} {d.url} ({why})'); continue
        if len(re.sub(r'\s', '', text)) < SHORT: scans.append(f'{d.day} {d.url}'); continue
        if n := text.count(A.MARK): part.append(f'{d.day} {d.url} ({n} pages without text)')
        done[d.kind] += 1; L = quotes(text, want)
        if not L: ask.opened.pop(d.url, None); continue
        x = Item(title=f'{d.body}, {d.kind} of {d.day}', body=d.body, dates={'meeting': d.day}, cite=d.url, quotes=L[:QUOTES], full=len(out.items) < q.limit, text=text if q.text else '')
        if d.kind == 'summary': x.notes.append('A summary of what was done, not the minutes themselves.')
        if d.kind == 'motions': x.title = f'{d.body}, detailed agenda of {d.day}'; 'otion' in text or x.notes.append('This agenda prints no motion and no vote.')
        if d.kind == 'agenda': x.notes.append('An agenda says what was planned, not what was done.')
        if len(L) > QUOTES: x.notes.append(f'{len(L) - QUOTES} more places in this file have the words.')
        out.items.append(x)
    if shut and not done: raise A.Closed(f'it lists {len(mine)} meetings of this period and refuses their files ({why}). To open by hand: ' + '; '.join(f'{d.day} {d.kind} {d.url}' for d in todo[:10]) + (' ...' if len(todo) > 10 else ''))
    for what, L in (('were refused', [f'{d.day} {d.url}' for d in shut]), ('have no text (scans)', scans), ('were read only in part', part), ('could not be opened', bad)):
        if L: out.unread.append(f'{len(L)} files {what}: ' + '; '.join(L[:5]) + (' ...' if len(L) > 5 else ''))
    out.searched = ' and '.join(f'{n} {w}' for w, n in (('minutes', done['minutes']), ('summaries', done['summary']), ('agendas', done['agenda']), ('detailed agendas', done['motions'])) if n) or 'no files'
    out.notes.insert(0, f'Read: {out.searched}.' + ('' if done['motions'] else ' An agenda or summary is read only where a meeting has no minutes.') + ' The attached files and packets were not read.')
    return out
