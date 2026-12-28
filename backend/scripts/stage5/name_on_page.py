#!/usr/bin/env python3
"""Is a quote on a saved page really this person's? Run on every quote before the blind readers see it.
  python3 -I scripts/stage5/name_on_page.py <quotes.json>
quotes.json: a list of {"name", "file" (the saved text), "passage", "url"}. No database, no model, no request.
Two people were nearly placed on another person's words (education-library-books, 2026-12-28). A page had answers by "Sarah E. Smith" and
the words were filed for Katrina Smith: the surname was there, the full name was not. A Seattle survey printed two candidates' answers one
after the other, and the words above Dionne Foster's name were the candidate's before. The readers see only the quote, so they cannot tell.
NOT ON PAGE = first name and surname never stand together (it prints the names that do stand before the surname; a nickname shows up here).
ONLY BELOW  = the name first stands more than 400 characters after the quote, so somebody else may be speaking.
NO QUOTE    = the passage is not in the file, so nothing was checked.
WRONG SPEAKER = a Congressional Record page, where "Mr. DURBIN." opens each speech and first names are not printed: the last speaker before
the words is somebody else. One senator held the words of the next speaker in the draft (2026-12-28). A list of signers or a vote list
shows up here too.
OTHER SECTION = the page has a heading for each candidate ("X's Response", "Name: X", "X Party: ...") and the last one above the quote is
              somebody else's. TWO COLUMNS = the saved text runs two columns together: look at the page as a picture, in whose column it stands.
OTHER AUTHOR = a post on a person's own site opens with "Posted <date> By <somebody else>": the words are the author's, not the site owner's. Five
quotes of one post by a student held a state lawmaker's place for six weeks (gun-policy, 2026-12-28).
Four of 95 cited quotes failed OTHER SECTION and TWO COLUMNS on 2026-12-28 (homelessness-response), all with the right full name on the page.
A person or an agent opens each listed page. A clean list does not prove the speaker: another name can stand between the two.
Exit 1 when anything is listed, 2 when there was nothing to check."""
import collections, html, json, re, sys, unicodedata

BELOW = 400  # a news story prints the name just after the words: '"...," said Supervisor Connie Chan'

SPEAKER = re.compile(r"(?:\b(?:(?:Mr|Ms|Mrs|Dr)\.|Miss) ((?:(?:Mc|Mac|De|La|Le|Di|Du|Van |de la )?[A-Z][A-Z'-]+ ?)+)(?: of [A-Z][A-Za-z ]{2,20})?\."
                     r"|\bThe (?:ACTING |Acting )?((?:PRESIDING OFFICER|SPEAKER|PRESIDENT|VICE PRESIDENT|CHAIR)\b)[^.]{0,40}\.)")


def fold(s):
    s = unicodedata.normalize('NFKD', html.unescape(s)).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'\s+', ' ', re.sub(r"[^a-z0-9' -]", ' ', s)).strip()


def parts(name):
    n = re.sub(r'(,? (jr\.?|sr\.?|ii|iii|iv|md))+$', '', re.sub(r'"[^"]*"|\([^)]*\)', '', name).strip().lower())
    w = [x for x in fold(n).split() if len(x) > 1]
    return (w[0], w[-1]) if w else ('', '')


def places(name, text):
    first, last = map(re.escape, parts(name))
    return sorted(m.start() for p in (rf"\b{first}\b[a-z' -]{{0,25}}\b{last}\b", rf"\b{last}\b,? {first}\b") for m in re.finditer(p, text))


HEADS = (r"(?:[A-Z][\w.'’-]+ ){1,3}?[A-Z][\w.-]+['’]s (?:Response|Answers?)\b", r'\b(?:Name|Candidate): [A-Z][\w.-]+ [A-Z][^:]{0,40}', r"(?:[A-Z][\w.'’-]* ){1,3}Party(?: Affiliation)?:")


def other_section(name, passage, text):
    """the heading above the passage when it is another candidate's, else ''. A page with one heading of a kind is one person's form."""
    t = re.sub(r'\s+', ' ', html.unescape(text)); q = re.sub(r'\s+', ' ', html.unescape(passage)).strip(); at = t.find(q); last = parts(name)[1]
    if not q or at < 0: return ''
    for h in HEADS:
        found = [(m.start(), m[0]) for m in re.finditer(h, t)]; above = [x for x in found if x[0] <= at]
        if len(found) > 1 and above and not re.search(rf'\b{re.escape(last)}\b', fold(above[-1][1])): return above[-1][1].strip()
    return ''


MONTH = r'(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? \d{1,2},? \d{4}'
NAME = r"([A-Z][\w'’-]+(?: [A-Z]\.)?(?: (?:de|la|van|von|[A-Z][\w'’-]+)){1,3})"
AUTHOR = re.compile(rf'(?:\b(?:Posted|Published)(?: on)?:? {MONTH}|{MONTH}),? ?[|•·–-]? ?B[Yy]:? {NAME}')
STAFF = re.compile(r"\b(?:Admin|Staff|Office|Team|Campaign|Press|Communications|Webmaster|Editor)\b", re.I)


def own_site(name, url):
    """is the address this person's own site: the surname and the first name, or the surname and a campaign or office word"""
    host = re.sub(r'^www\.', '', re.sub(r'^https?://', '', (url or '').lower()).split('/')[0]); first, last = (re.sub(r'[^a-z]', '', x) for x in parts(name))
    return len(last) > 2 and last in host and (first in host or bool(re.search(r'for|elect|vote|rep|sen|gov|mayor', host.replace(last, ' '))))


def other_author(name, passage, text):
    """the author line above the passage on a person's own site when it names somebody else, else ''"""
    t = re.sub(r'\s+', ' ', html.unescape(text)); at = t.find(re.sub(r'\s+', ' ', html.unescape(passage)).strip()); above = [m[1] for m in AUTHOR.finditer(t, 0, at)] if at > 0 else []
    if not above or STAFF.search(above[-1]): return ''
    return '' if re.search(rf'\b{re.escape(parts(name)[1])}\b', fold(above[-1])) else above[-1]


def two_columns(passage, text):
    """the line that holds a piece of the passage beside a piece of something else, else ''"""
    q = fold(passage)
    for line in text.splitlines():
        cells = [c for c in (fold(x) for x in re.split(r'\s{3,}', line.strip())) if len(c) < 200 and c.count(' ') > 1]
        if len(cells) > 1 and any(c in q or q in c for c in cells) and not all(c in q for c in cells): return ' | '.join(cells)
    return ''


def check(name, passage, text, url=''):
    """(verdict, detail); verdict is None when the name stands where it should"""
    t = fold(text); last = re.escape(parts(name)[1])
    whole = fold(passage); at = t.find(whole)  # the whole passage first: a voter guide prints the same question for every candidate
    if at < 0:  # cut with an ellipsis: the first words of its longest piece
        piece = max((fold(x) for x in re.split(r'\[?(?:\.\.\.|…)\]?', passage)), key=len); at = t.find(' '.join(piece.split()[:8]))
    if not whole or at < 0: return 'NO QUOTE', ''
    if own_site(name, url) and (a := other_author(name, passage, text)): return 'OTHER AUTHOR', a
    found = places(name, t)
    if not found:
        near = collections.Counter(m[1] for m in re.finditer(rf"([a-z'-]+) {last}\b", t)).most_common(5)
        return 'NOT ON PAGE', ', '.join(f'{w} {n}x' for w, n in near)
    end = at + len(whole)
    if found[0] > end + BELOW: return 'ONLY BELOW', f'{found[0] - end} characters after the quote'
    if o := other_section(name, passage, text): return 'OTHER SECTION', o
    if c := two_columns(passage, text): return 'TWO COLUMNS', c
    return None, ''


def record_speaker(name, passage, page):
    """The same verdicts for a Congressional Record page, by who has the floor where the words start"""
    t = re.sub(r'\s+', ' ', re.sub(r'\[\[Page [^\]]*\]\]', ' ', unicodedata.normalize('NFKD', html.unescape(re.sub(r'<[^>]+>', ' ', page))).encode('ascii', 'ignore').decode())); at = []
    flat = ''.join(at.append(i) or c for i, c in enumerate(t.lower()) if c.isalnum())
    want = re.sub(r'[^a-z0-9]', '', unicodedata.normalize('NFKD', passage).encode('ascii', 'ignore').decode().lower()); starts = [m.start() for m in re.finditer(re.escape(want), flat)] if want else []
    if not starts: return 'NO QUOTE', ''
    said = []
    for i in starts:
        # a passage may open with the speaker's own "Mr. STEUBE."
        own = SPEAKER.match(t, at[i]); before = [own] if own else list(SPEAKER.finditer(t, 0, at[i])); m = before[-1] if before else None
        said.append((m[1] or m[2]).strip() if m else 'nobody named')
    last = re.sub(r'[^a-z]', '', parts(name)[1])
    return (None, '') if any(last == re.sub(r'[^a-z]', '', fold(w).split()[-1]) or last == re.sub(r'[^a-z]', '', fold(w)) for w in said) else ('WRONG SPEAKER', said[0])


def main(argv):
    rows = json.load(open(argv[0])); listed = collections.Counter()
    for r in rows:
        text = open(r['file'], errors='ignore').read(); url = r.get('url') or ''
        v, d = record_speaker(r['name'], r['passage'], text) if re.search(r'/CREC-\d{4}-', url) else check(r['name'], r['passage'], text, url)
        if v: listed[v] += 1; print(v, r['name'], d, r.get('url', r['file']), sep='\t')
    print(f'checked {len(rows)} quotes; listed {sum(listed.values())}', dict(listed))
    return 2 if not rows else 1 if listed else 0


if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit(__doc__)
    sys.exit(main(sys.argv[1:]))
