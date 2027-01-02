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
    full: bool = True                           # False: listed only, over the limit


@dataclass
class Answer:
    items: list = field(default_factory=list)
    first: str = ''                             # the system covers first..last; '' = not known
    last: str = ''
    notes: list = field(default_factory=list)   # what this search did not read
    more: int = 0                               # records that match and were not listed


def word_start(phrase):
    """`rent` matches "rental" and never "concurrent". Spaces match any run of spaces or line breaks."""
    return re.compile(r'(?<!\w)' + r'\s+'.join(re.escape(x) for x in phrase.split()), re.I)


PRINTED = re.compile(r'\b(yeas?|ayes?|nays?|noes|not present|present|absent|abstain(?:ed|ing)?|abstentions?|recused)[ :-]*(\d+) ?\(([^()]+)\)', re.I)


def printed_votes(text):
    """{'yeas': [names]} where a council prints them in a sentence: "yeas 8 (Breadon, ...), nays 3 (...)". Only when every list is as long as its number says."""
    out = {}
    for what, n, names in PRINTED.findall(text or ''):
        L = [x for x in re.split(r'\s*[,;]\s*(?:and\s+)?|\s+and\s+', re.sub(r'\s+', ' ', names).strip()) if x]
        if len(L) != int(n) or what.lower() in out: return {}
        out[what.lower()] = L
    return out


def inside(day, q): return bool(day) and (not q.start or day >= q.start) and (not q.end or day <= q.end)
