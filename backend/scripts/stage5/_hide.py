"""A second way to hide a bill in the rules (`--leave-out`): an OPTION, OFF by default (trail D133).

Today a rule that names the bill and others keeps "[a bill]" where the name stood, right beside its answer: "rung 4
(MS-SB-2107-2021, [a bill])". A reader can take that as a hint. With this option the whole example goes: the bracket or
clause that holds the bill or one of its twins, so that no marker and no bare number is left. It works like the reader's
record (_reader_record.py): it belongs to the run and stands in its exam.json,

    "hide_whole_example": true

  --hide-whole          turns it on for a run that has no exam yet (refused beside an exam that does not name it)
  --twins <json>        {bill: [its near-identical bills]}: required with it. The same number in another year is always a twin.
  leave_out(...)        bill_readers.leave_out with this rule. As today: the bill's own state section goes, and a line that
                        names no other bill goes whole (the rule exists only because of the bill). New: where today's rule
                        leaves "[a bill]", the example is cut out. A line that cannot be cut cleanly is dropped and recorded.
  exam_fields / check   read what was done from <out>/<bill>/leave-out.json ("hiding": "whole"), never from the setting alone.

How a line is cut. A name inside brackets: the clause of the innermost bracket that holds it, between semicolons, goes; an
empty bracket goes too. A name outside brackets: its sentence goes. NOT clean, so the line is dropped: the sentence is the
line's first (the rule itself), or the next one points back at it ("It ...", "Those ..."); what is left still speaks of
"that bill" or "the twin"; the bill's bare number still stands there; brackets do not pair; or no sentence is left."""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
import _reader_record as rr

KEY, FLAG, TWINS = 'hide_whole_example', '--hide-whole', '--twins'
ABBR = re.compile(r'(?:\b(?:[A-Za-z]|sec|secs|no|nos|art|ch|vs?|pub|stat|rev|ann|tit|subd|subs|para|eg|ie|cf|rep|sen|st)|\.[A-Za-z])\.$', re.I)
END = re.compile(r'[.!?]["”’\')*\]]*\s+(?=["“‘\'(\[*]*[A-Z0-9])')
BACK = re.compile(r'["“*(]*(?:It|Its|That|This|These|Those|They|Their|The same|The other|Both|Neither|Each|So|There)\b')
POINTS = re.compile(r'(?i)\b(?:that|those|the same|both|said|its twin) bills?\b|\btwins?\b')


def on(path, flag=None): return rr.setting(path, flag, KEY, FLAG)


def twins_of(path, bill):
    """The bill's twins from the --twins file. Missing file or a value that is not a list of names stops the command."""
    if not path: rr.refuse(f'{FLAG} needs {TWINS} <json>: {{bill: [its near-identical bills]}} (an empty list says it has none). Nothing written.')
    try: t = json.load(open(path))
    except (OSError, ValueError) as e: rr.refuse(f'{TWINS} {path} does not read ({type(e).__name__}). Nothing written.')
    if not isinstance(t, dict) or bill not in t: rr.refuse(f'{TWINS} {path} does not name {bill}: whether it has twins is not known. Nothing written.')
    if not isinstance(t[bill], list) or any(not isinstance(x, str) or not x.strip() for x in t[bill]): rr.refuse(f'{TWINS} {path}: {bill} must have a list of bill names. Nothing written.')
    return sorted(set(t[bill]) - {bill})


def _level(s):
    """The bracket depth before each character, or None when the brackets do not pair."""
    out, d = [], 0
    for c in s:
        if c == ')': d -= 1
        if d < 0: return None
        out.append(d)
        if c == '(': d += 1
    return out if d == 0 else None


def _sentences(s, lv):
    """[(start, end)] of the sentences of s; no sentence ends inside brackets or at an abbreviation."""
    cuts = [m.end() for m in END.finditer(s) if lv[m.start()] == 0 and not ABBR.search(s[max(0, m.start() - 12):m.start() + 1])]
    return list(zip([0, *cuts], [*cuts, len(s)]))


def cut(line, pats, numbers=()):
    """(the line without every example that names a bill of `pats`, None), or (None, why it cannot be cut cleanly)."""
    m = re.match(r'(?:\s*- )?(?:\[[\w.-]+\]\s+)?', line); head, s = m[0], line[m.end():]
    def named():
        for p in pats:
            m = p.search(s)
            if m: return m
    changed = False
    while True:
        m = named()
        if not m: break
        changed = True; lv = _level(s)
        if lv is None: return None, 'its brackets do not pair'
        if lv[m.start()]:
            d = lv[m.start()]; a = max(i for i in range(m.start()) if s[i] == '(' and lv[i] == d - 1)
            z = next(i for i in range(m.start(), len(s)) if s[i] == ')' and lv[i] == d - 1)
            semi = [a] + [i for i in range(a, z) if s[i] == ';' and lv[i] == d] + [z]
            keep = [s[x + 1:y].strip() for x, y in zip(semi, semi[1:]) if not (x < m.start() < y)]
            s = s[:a] + '(' + '; '.join(keep) + ')' + s[z + 1:] if keep else s[:a].rstrip() + s[z + 1:]
        else:
            S = _sentences(s, lv); k = next(k for k, (x, y) in enumerate(S) if x <= m.start() < y)
            if k == 0: return None, 'the rule itself names it'
            if k + 1 < len(S) and BACK.match(s[S[k + 1][0]:]): return None, 'the next sentence points back at it'
            s = (s[:S[k][0]] + s[S[k][1]:]).rstrip()
    if not changed: return line, None
    if _level(s) is None: return None, 'its brackets do not pair'
    if POINTS.search(s): return None, f'what is left still points at it ("{POINTS.search(s)[0]}")'
    n = next((n for n in numbers if re.search(rf'(?<![\d.§-]){n}(?![\d.-])', s)), None)
    if n: return None, f'its bare number is still there ({n})'
    if marked(s) or re.search(r'\(\s*\)|[:,;]\s*$|[:,;]\s*[.;]', s) or s.count('**') % 2 or not re.search(r'\w{3,}.*\w{3,}', s): return None, 'what is left is not a whole sentence'
    return head + s, None


def marked(s): return '[a bill]' in s


def leave_out(secs, bill, state_tag, twins):
    """bill_readers.leave_out, with whole examples cut: same return, and the same keys in the record, plus what was cut."""
    import bill_readers as br
    names = [bill, *twins]; pats = [br.twin_pattern(b) for b in names]; pats += [re.compile(rf'(?<![A-Za-z0-9])(?i:{re.escape(m[1])})(?!\d)') for b in names if (m := re.match(r'[A-Z]{2}-([A-Z]+\d+-\d+)-\d{4}$', b))]
    numbers = sorted({n for b in names if (m := re.search(r'-0*(\d+)-\d{4}$', b)) and len(n := m[1]) >= 3})   # one or two digits also count things
    rec = {'bill': bill, 'hiding': 'whole', 'twins': list(twins), 'state_section_dropped': False, 'dropped_lines': [], 'redacted_lines': [], 'cut_to': [], 'not_cut_cleanly': []}
    def one(txt):
        if not any(p.search(txt) for p in pats): return txt
        rest = txt
        for p in pats: rest = p.sub(' ', rest)
        if not br.OTHER_BILL.search(rest): rec['dropped_lines'].append(txt); return None
        new, why = cut(txt, pats, numbers)
        if new is None: rec['dropped_lines'].append(txt); rec['not_cut_cleanly'].append({'line': txt, 'why': why}); return None
        rec['redacted_lines'].append(txt); rec['cut_to'].append(new); return new
    kept = []
    for sec in secs:
        if state_tag in (sec.splitlines()[0] if sec else ''): rec['state_section_dropped'] = True; continue
        heading, groups = br._groups(sec); new = []
        for lead, bullets in groups:
            l = one('\n'.join(lead)) if lead else ''
            new.append([[l] if l else [], [[x] for x in (one('\n'.join(b)) for b in bullets) if x is not None]])
        kept.append(br._render(heading, new))
    rec['stratum'] = 'shared' if rec['redacted_lines'] or rec['not_cut_cleanly'] else 'sole' if rec['dropped_lines'] else 'clean'
    return kept, rec


def left(rules, bill, twins):
    """What a finished prompt's rules still show of the bill or a twin: [] when hidden whole."""
    import bill_readers as br
    return [m[0] for b in [bill, *twins] for m in [br.twin_pattern(b).search(rules)] if m] + (['[a bill]'] if marked(rules) else [])


# ---- the run says so ----

def _done(D, bills):
    out = {}
    for b in bills:
        f = os.path.join(D, b, 'leave-out.json')
        if os.path.exists(f): out[b] = json.load(open(f)).get('hiding') == 'whole'
    return out


def _one_kind(D, got):
    if len(set(got.values())) > 1: rr.refuse(f'{D}: {sum(got.values())} bill(s) were hidden with {FLAG} and {len(got) - sum(got.values())} were not: one run, one way to hide. Nothing run.')
    return any(got.values())


def exam_fields(D): return {KEY: True} if _one_kind(D, _done(D, os.listdir(D) if os.path.isdir(D) else [])) else {}


def check(D, bills):
    """Stops (exit 2) when the prompts and the exam disagree on how the bill was hidden."""
    got = _done(D, bills); is_on = _one_kind(D, got); said, f = rr.recorded(D, KEY)
    if got and f and said != is_on: rr.refuse(f'{D}: the bills were hidden {"whole" if is_on else "the usual way"}, but {f} {"says otherwise" if said else "does not say so"} ("{KEY}"). Nothing decided.')
    return is_on
