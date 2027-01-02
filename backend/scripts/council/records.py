"""One shape for what every reader finds."""
import re
from dataclasses import dataclass, field


@dataclass
class Query:
    words: list = field(default_factory=list)   # any of these phrases
    start: str = ''                             # YYYY-MM-DD, '' = no limit
    end: str = ''
    file: str = ''                              # a file number instead of words
    limit: int = 10                             # read at most this many records in full
    text: bool = False                          # also the full text of each record
    read: int = 60                              # open at most this many minutes
    boards: bool = False                        # also the minutes of planning boards, committees and the like


@dataclass
class Action:
    date: str = ''
    body: str = ''
    what: str = ''
    result: str = ''
    mover: str = ''
    seconder: str = ''
    tally: str = ''
    votes: dict = field(default_factory=dict)   # {'Yea': [names]}, in the words of the council
    worked_out: str = ''                        # how names were worked out, when the record does not print them itself
    page: str = ''                              # the page of this vote that a person can read
    name: str = ''                              # the action in the council's own two or three words


@dataclass
class Item:
    number: str = ''
    title: str = ''
    status: str = ''
    body: str = ''
    dates: dict = field(default_factory=dict)   # {'introduced': ..., 'agenda': ..., 'passed': ...}
    cite: str = ''                              # the page a person can read, checked to be this record; '' = not found
    sponsors: list = field(default_factory=list)
    actions: list = field(default_factory=list)
    papers: list = field(default_factory=list)  # [(name, address)]
    notes: list = field(default_factory=list)
    text: str = ''
    quotes: list = field(default_factory=list)  # [(page, the words with what stands around them)], from minutes
    full: bool = True                           # False: listed only, over the limit


@dataclass
class Answer:
    items: list = field(default_factory=list)
    first: str = ''                             # the system covers first..last; '' = not known
    last: str = ''
    skipped: str = ''                           # other boards, whose files were not read
    searched: str = ''                          # what was searched: 'titles', '12 minutes'
    notes: list = field(default_factory=list)   # what this search did not read
    unread: list = field(default_factory=list)  # what may hold a match and was not read: with any of these, "no match" is not true
    more: int = 0                               # records that match and were not listed


def word_start(phrase):
    """`rent` matches "rental" and never "concurrent". A space or a dash matches a space, a dash or a line break, and ' matches the curly one."""
    one = lambda x: re.sub("['‘’]", "['‘’]", re.escape(x)); parts = [x for x in re.split(r'[\s–—-]+', phrase) if x] or [phrase]
    return re.compile(r'(?<!\w)' + r'(?:\s*[-–—]\s*|\s+)'.join(map(one, parts)), re.I)


PRINTED = re.compile(r'\b(yeas?|ayes?|nays?|noes|not present|present|absent|abstain(?:ed|ing)?|abstentions?|recused)[ :-]*(\d+) ?\(([^()]+)\)', re.I)


def printed_votes(text):
    """{'yeas': [names]} where a council prints them in a sentence: "yeas 8 (Breadon, ...), nays 3 (...)". Only when every list is as long as its number says,
    and both sides are there when both are counted."""
    out = {}
    for what, n, names in PRINTED.findall(text or ''):
        L = [x for x in re.split(r'\s*[,;]\s*(?:and\s+)?|\s+and\s+', re.sub(r'\s+', ' ', names).strip()) if x]
        if len(L) != int(n) or what.lower() in out: return {}
        out[what.lower()] = L
    numbers = len(re.findall(r'\b(?:yeas?|ayes?|nays?|noes)[ :-]*[1-9]\d*\b', text or '', re.I)); sides = sum(k[0] in 'yan' and k[:3] in ('yea', 'aye', 'nay', 'noe') for k in out)
    return out if sides and numbers == sides else {}   # "yeas 2 (A, B), nays 1: C" is half a vote, and "present 3 (...)" alone is none


def inside(day, q): return bool(day) and (not q.start or day >= q.start) and (not q.end or day <= q.end)
