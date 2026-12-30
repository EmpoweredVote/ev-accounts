"""Rule-change impact check: what a change to bill-table rungs would do to the people already coded, measured before
the change is applied (Chris, 2026-12-12: "if a rule change has a lot of that ... might point us to an issue with our
rules"). It reads votes and sponsorships only, never a model, so it is cheap to run on every rung change.

usage: python3 -I scripts/stage5/rule_impact.py unsupported --stage5 <dir> --sides 1,2,3/4,5 [--topic <key>] [--store <dir>]
       python3 -I scripts/stage5/rule_impact.py check  --stage5 <dir> --changes <tsv> --sides 1,2,3/4,5 [--topic <key>]
                                                       [--store <source store>] [--out <run.json>] [--log <tsv>]
                                                       [--row <bill>=<row json>]... [--uncoded <bill>]...
       python3 -I scripts/stage5/rule_impact.py verify --run <run.json>

--changes  one line per bill: `<bill id><TAB><new rung | none>`; `#` lines are notes. Every bill must be in a
           <stage5>/bill-table-xx.json (backups and parts are not read).
The topic profile's `"middle_beside_upper": "further-act"` says rung 3 beside 4 or 5 is not two sides: the further act
decides. A vote named in a row's `per_vote.votes` is read at that vote's own rung, never at the row's.
--sides    the ladder's two sides, as the topic profile's `sides` ("1,2,3/4,5"). They must split 1..n with no gap and no
           overlap: the plain rule has no middle rung, so sides that leave one (1,2/4,5) are refused (exit 2).

--row      the bill's row from a file in place of its table row (decision checker replay: the pre-stop-1 row).
--uncoded  that bill's backers count as having no code on file (live, a flagged bill's people are held and uncoded),
           so they leave the control and `other-side`. impact() and load_findings() are the same check as functions.

check   For every person with a counted Yes act (yea, sponsor, author, signed; not gated; a Yea on a motion to kill the
        bill is a No and a Nay on it a Yes, as `act_for_bill` reads them) on a changed bill, the seat
        before and after under the plain rule: the furthest counted act when every act sits on one side, "two-sided"
        when acts sit on both, "blank" when none has a rung. It prints, per changed bill, its backers and their codes
        on file (<stage5>/codes/<id>.json), and these WARNING SIGNS, each with the people behind it:
          two-sided    a record turns two-sided                                  (any)
          seats-move   seats change rung or are lost                             (>= MOVES_MAX, or >= MOVES_SHARE of
                                                                                  the bill's seated backers)
          other-side   seated backers sit on the other side of the new rung      (>= OTHER_SIDE_SHARE of them)
          new-seats    blanks would seat                                         (>= NEW_SEATS_MAX)
          gated        most Yes acts on the bill are near-unanimous (gated): the bill does not separate stances
                                                                                 (>= GATED_SHARE of them)
          closed-seat  a person left out as closed or dropped holds a saved placement the change moves or takes away
                                                                                 (any)
          control      the plain rule's seat BEFORE the change matches the code on file for too few people, so the
                       predictions cannot be trusted                             (< CONTROL_MIN)
        A sponsorship (sponsor, author) of a bill whose every vote finding on the topic is gated near-unanimous is
        gated like the vote (stage5.sponsorship-near-unanimous; a bill with no vote finding is not), and a person every
        <stage5>/<xx>/scope.tsv marks drop or close (lost or left) is left out and counted (lesson 2026-12-16 5-3). Their
        saved placement still shows, so it is read apart: `closed-seat` names each one that changes (2026-12-22, gun
        policy: two placements lost their only support and the check said nothing moved). They are never in `people`.
        A mismatch on one person is not an error in the code: own words, the licence rule, ruling D and per_vote
        readings decide some seats. Those people are listed to be read by hand. The plain rule never applies those
        exceptions, so `two-sided` may name a record the licence rule keeps seated: read each one. A backer of a
        per_vote bill and a person with no code on file are read by hand and left out of the control's count.
        Exit 0 no warning sign, 1 at least one (show Chris before applying), 2 bad input or a crash, and also when the
        store has no findings file or none on the topic (a run that read nothing would report "no sign"). --out saves
        the run for `verify`, making its folder; --log appends one row per run (date, topic, changes, people, control,
        signs, run file).
unsupported  The net under every rung change, run after the re-code round and before a topic opens: each saved placement
        that rests on the record (evidence_basis own-words and per_vote backers are skipped) with no counted Yes act on its
        own side in today's tables, closed people included. A person with a counted act on a bill no table holds is
        counted as CANNOT TELL, never as supported. Exit 0 none, 1 at least one (each printed), 2 no placement read.
verify  The learning measurement, run after the re-code round: for each person the run named, is the code on file
        now the seat the run predicted? Exit 0 when every prediction outside the control mismatches held, 1 when one
        did not (each printed). Each miss is a step lesson for the check (reference/rule-impact.md).

The thresholds below are starting values (2026-12-12). The learning step moves them through step lessons, never by a
silent edit: a lesson seen in two runs becomes a pull request that changes the number and says why.
"""
import csv, datetime, glob, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from _args import opt, opts
import bill_table
from _against import act_for_bill

USAGE = 'rule_impact.py check|unsupported|verify (see the file header)'
YES = bill_table.YES
MOVES_MAX, MOVES_SHARE = 10, 0.25
OTHER_SIDE_SHARE = 0.25
NEW_SEATS_MAX = 10
GATED_SHARE = 0.5
CONTROL_MIN = 0.85
BLANK_CODES = ('doesnt-fit', 'no-stance')
SPONSOR_ACTS = ('sponsor', 'author')
OUT_OF_SCOPE = ('drop', 'close')   # scope.tsv decisions: lost or left (results_scope.py)


def die(msg): print(msg, file=sys.stderr); sys.exit(2)


def parse_sides(s):
    try:
        a, b = s.split('/')
        lo, hi = {int(x) for x in a.split(',')}, {int(x) for x in b.split(',')}
    except Exception: die(f'--sides {s!r}: write it as the profile does, e.g. 1,2,3/4,5')
    if lo & hi or lo | hi != set(range(1, max(lo | hi) + 1)) or max(lo) > min(hi):
        die(f'--sides {s!r}: the two sides must split 1..n with no gap and no overlap; the plain rule has no middle rung')
    return lo, hi


def further_act(S):
    """True when <stage5>/topic-profile.json says `"middle_beside_upper": "further-act"`: rung 3 beside 4 or 5 is not two
    sides on this topic, the further act decides (2026-12-24: 63 of 86 missed predictions). No setting = two sides."""
    p = os.path.join(S, 'topic-profile.json')
    v = json.load(open(p)).get('middle_beside_upper') if os.path.exists(p) else None
    if v not in (None, 'two-sided', 'further-act'): raise NoVerdict(f'{p}: middle_beside_upper is {v!r}; write "two-sided" or "further-act"')
    return v == 'further-act'


def named_vote(f, row):
    """The entry of the row's `per_vote.votes` a Yea fits, when it fits exactly one (stage5RecordRule.ts perVoteEntry)."""
    if (f.get('act') or '').lower() != 'yea': return None
    note = f.get('note') or ''; ch = re.match(r'\S+ (House|Senate),', note); tally = re.search(r'\(tally ([^)]*)\)', note)
    key = lambda t: re.sub(r'[^0-9]+', '-', t or '').strip('-')
    fits = [v for v in (row.get('per_vote') or {}).get('votes') or [] if v.get('date') == f.get('date') and ch and v.get('chamber') == ch.group(1)
            and (not v.get('tally') or key(v['tally']) == key(tally and tally.group(1)))]
    return fits[0] if len(fits) == 1 else None


def plain_seat(rungs, sides, further=False):
    lo = [r for r in rungs if r in sides[0]]; hi = [r for r in rungs if r in sides[1]]
    if lo and hi and further: lo = [r for r in lo if r != max(sides[0])]   # the middle rung gives way to a further act
    if lo and hi: return 'two-sided'
    if lo: return min(lo)
    if hi: return max(hi)
    return 'blank'


def code_on_file(S, pid):
    p = os.path.join(S, 'codes', f'{pid}.json')
    if not os.path.exists(p): return None
    d = json.load(open(p))
    return d.get('value') if d.get('outcome') == 'seated' else d.get('outcome')


def agrees(seat, code):
    return seat == code or (seat == 'blank' and code in BLANK_CODES) or (seat == 'two-sided' and code == 'doesnt-fit')


def out_of_scope(S):
    """Politician ids that a <stage5>/<xx>/scope.tsv marks drop or close: never re-coded, so never listed (2026-12-16:
    9 such Utah members stopped a re-code round at coder-inputs)."""
    out = set()
    for f in sorted(glob.glob(os.path.join(S, '*', 'scope.tsv'))):
        for r in csv.DictReader(open(f, newline=''), delimiter='\t'):
            if (r.get('decision') or '').strip() in OUT_OF_SCOPE and (r.get('politician_id') or '').strip(): out.add(r['politician_id'].strip())
    return out


def sponsor_gated(findings, topic):
    """Bills whose every Yea or Nay finding on the topic is gated near-unanimous: a sponsorship of one is gated like the
    vote (stage5.sponsorship-near-unanimous). A bill with no vote finding is not (no floor vote on file)."""
    n = {}
    for _, fs in findings:
        for f in fs:
            if (f.get('act') or '').lower() not in ('yea', 'nay'): continue
            c = n.setdefault(f.get('instrument_id'), [0, 0]); c[0] += 1
            if (f.get('gate_by_topic') or {}).get(topic) == 'near-unanimous': c[1] += 1
    return {b for b, (votes, nu) in n.items() if votes and votes == nu}


def load_rows(S):
    rows = {}
    for f in sorted(glob.glob(os.path.join(S, 'bill-table-*.json'))):
        if os.path.basename(f).count('.') != 1: continue   # bill-table-xx.json only: never a .bak, .part or .agent copy
        t = json.load(open(f))
        for b, r in t['bills'].items(): rows[b] = (r, t.get('topic_key'))
    return rows


class NoVerdict(ValueError):
    """Bad input or a run that would read nothing: the CLI exits 2; the checker holds the bill."""


def load_findings(store, topic):
    """[(pid, findings on the topic)] for every findings file in the store, read once per run (decision checker: the
    replay calls impact() hundreds of times)."""
    files = sorted(glob.glob(os.path.join(store, 'findings', '*.json')))
    if not files: raise NoVerdict(f'no findings file in {os.path.join(store, "findings")}: wrong --store? (a run that reads nothing reports no sign)')
    out = [(os.path.basename(fp)[:-5], [f for f in json.load(open(fp)).get('findings', []) if topic in (f.get('topic_keys') or [])]) for fp in files]
    if not any(fs for _, fs in out): raise NoVerdict(f'no finding on topic {topic} in {len(files)} findings file(s) in {store}: wrong --store or --topic?')
    return out


def impact(rows, changes, sides, findings, S, topic, uncoded=frozenset()):
    """The check, without printing. rows: load_rows(S), with any override already in place; changes: {bill: rung|None};
    uncoded: bills whose backers count as having no code on file (live, a flagged bill's people are held and uncoded).
    Returns {"signs": [{"kind", "text", "pids", "who"}], "people", "control": [ok, scored], "by_hand", "list", "lines",
    "files", "on_topic"}."""
    rung = lambda b: changes[b] if b in changes else rows[b][0].get('rung')
    people, backers, gated = [], {b: [] for b in changes}, {b: [0, 0] for b in changes}
    on_topic, dropped, sg = 0, out_of_scope(S), sponsor_gated(findings, topic)
    left_out, closed, further = 0, [], further_act(S)
    for pid, fs in findings:
        shut = pid in dropped; on_topic += len(fs)
        if shut:
            left_out += 1
            if not isinstance(code_on_file(S, pid), int): continue   # nothing saved that shows
        counted, named = set(), []   # named: rungs of votes the row reads apart, which no change to the row moves
        for f in fs:
            b = f.get('instrument_id')
            a = act_for_bill({**f, 'act': (f.get('act') or '').lower()}) or ''
            if b not in rows or a not in YES: continue
            if b in changes and not shut: gated[b][1] += 1
            if bill_table.gated(f, topic) or (a in SPONSOR_ACTS and b in sg):
                if b in changes and not shut: gated[b][0] += 1
                continue
            v = named_vote(f, rows[b][0])
            if v: named.append(v.get('rung')); continue
            counted.add(b)
        hit = sorted(counted & set(changes))
        if not hit: continue
        before = plain_seat([rows[b][0].get('rung') for b in counted] + named, sides, further)
        after = plain_seat([rung(b) for b in counted] + named, sides, further)
        code = None if counted & set(uncoded) else code_on_file(S, pid)
        per_vote = any(rows[b][0].get('per_vote') for b in counted)
        p = {'pid': pid, 'changed': hit, 'acts': {b: rows[b][0].get('rung') for b in sorted(counted)}, 'code': code,
             'before': before, 'after': after, 'control_ok': agrees(before, code) and not per_vote, 'per_vote': per_vote,
             'by_hand': per_vote or code is None}
        if shut: closed.append(p); continue
        people.append(p)
        for b in hit: backers[b].append(p)

    def kind(p):
        if p['before'] == p['after']: return 'same'
        if p['after'] == 'two-sided': return 'two-sided'
        if p['before'] in ('blank', 'two-sided'): return 'new-seat' if p['after'] not in ('blank', 'two-sided') else 'same'
        return 'moves'
    for p in people + closed: p['kind'] = kind(p)

    side_of = lambda r: 0 if r in sides[0] else 1 if r in sides[1] else None
    signs, lines = [], []
    scored = [p for p in people if not p['by_hand']]; ok = sum(p['control_ok'] for p in scored)
    if scored and ok / len(scored) < CONTROL_MIN: signs.append(('control', f'{ok}/{len(scored)} below {CONTROL_MIN:.0%}', []))
    for b, new in changes.items():
        bs = backers[b]; seated = [p for p in bs if isinstance(p['code'], int)]
        codes = {}
        for p in bs: codes[str(p['code'])] = codes.get(str(p['code']), 0) + 1
        lines.append(f'{b}: {rows[b][0].get("rung")} -> {new}; {len(bs)} backer(s), codes on file {dict(sorted(codes.items()))}; '
                     f'{gated[b][0]} of {gated[b][1]} Yes act(s) gated')
        if gated[b][1] and gated[b][0] / gated[b][1] >= GATED_SHARE:
            signs.append(('gated', f'{b}: {gated[b][0]} of {gated[b][1]} Yes acts are near-unanimous', []))
        if new is not None and seated:
            other = [p for p in seated if side_of(p['code']) is not None and side_of(p['code']) != side_of(new)]
            if len(other) / len(seated) >= OTHER_SIDE_SHARE:
                signs.append(('other-side', f'{b}: {len(other)} of {len(seated)} seated backers sit on the other side of rung {new}', other))
        moved = [p for p in bs if p['kind'] == 'moves']
        if moved and (len(moved) >= MOVES_MAX or (seated and len(moved) / len(seated) >= MOVES_SHARE)):
            signs.append(('seats-move', f'{b}: {len(moved)} seat(s) change rung or are lost', moved))
    two = [p for p in people if p['kind'] == 'two-sided']
    if two: signs.append(('two-sided', f'{len(two)} record(s) turn two-sided', two))
    shut = [p for p in closed if p['kind'] != 'same']
    if shut: signs.append(('closed-seat', f'{len(shut)} closed or dropped people hold a saved placement this changes', shut))
    new_seats = [p for p in people if p['kind'] == 'new-seat']
    if len(new_seats) >= NEW_SEATS_MAX: signs.append(('new-seats', f'{len(new_seats)} blank(s) would seat', new_seats))
    return {'signs': [{'kind': n, 'text': w, 'pids': [p['pid'] for p in who], 'who': who} for n, w, who in signs],
            'people': len(people), 'control': [ok, len(scored)], 'by_hand': len(people) - len(scored), 'list': people,
            'lines': lines, 'files': len(findings), 'on_topic': on_topic, 'out_of_scope': left_out}


def check():
    S, CH = opt('--stage5', required=True, usage=USAGE), opt('--changes', required=True, usage=USAGE)
    sides = parse_sides(opt('--sides', required=True, usage=USAGE))
    store = opt('--store', bill_table.STORE)
    rows = load_rows(S)
    if not rows: die(f'no bill-table-xx.json in {S}')
    for spec in opts('--row'):   # decision checker spec 5.1: a bill's row from another file (the pre-stop-1 row)
        b, _, f = spec.partition('=')
        if b not in rows or not f: die(f'--row {spec!r}: write <bill>=<row json file>, for a bill in a table in {S}')
        rows[b] = (json.load(open(f)), rows[b][1])
    changes = {}
    for n, line in enumerate(open(CH), 1):
        if not line.strip() or line.startswith('#'): continue
        parts = line.rstrip('\n').split('\t')
        if len(parts) < 2: die(f'{CH}:{n}: write <bill><TAB><new rung|none>')
        b, new = parts[0].strip(), parts[1].strip().lower()
        if b not in rows: die(f'{CH}:{n}: {b} is in no bill table in {S}')
        if new != 'none' and not (new.isdigit() and int(new) in sides[0] | sides[1]): die(f'{CH}:{n}: {new!r} is not a rung or none')
        changes[b] = None if new == 'none' else int(new)
    if not changes: die(f'{CH}: no change')
    topic = opt('--topic') or rows[next(iter(changes))][1]
    if not topic: die('no topic: the bill table has no topic_key; pass --topic')
    try: r = impact(rows, changes, sides, load_findings(store, topic), S, topic, set(opts('--uncoded')))
    except NoVerdict as e: die(str(e))
    people, ok, scored_n, by_hand = r['list'], r['control'][0], r['control'][1], r['by_hand']
    kind = lambda p: p['kind']
    signs = [(x['kind'], x['text'], x['who']) for x in r['signs']]
    scored = [None] * scored_n
    print(f'read {r["files"]} findings file(s), {r["on_topic"]} finding(s) on {topic}')
    print(f'{len(changes)} change(s), topic {topic}: {len(people)} people hold a counted Yes act on a changed bill'
          + (f'; {r["out_of_scope"]} people left out (scope.tsv drop or close)' if r['out_of_scope'] else ''))
    print(f'control: the plain rule matches the code on file for {ok}/{scored_n}' + (f' ({ok / scored_n:.0%})' if scored_n else '')
          + (f'; {by_hand} read by hand (a per_vote bill, or no code on file), not counted' if by_hand else ''))
    for l in r['lines']: print('\n' + l)
    print('\nplain-rule outcome: ' + ', '.join(f'{k} {sum(kind(p) == k for p in people)}' for k in ('same', 'moves', 'two-sided', 'new-seat')))
    print(f'\nWARNING SIGNS: {len(signs)}' + ('' if signs else ' (none: no record turns two-sided, no large move)'))
    for name, what, who in signs:
        print(f'  [{name}] {what}')
        for p in who[:50]:
            print(f'      {p["pid"]} code {p["code"]} plain {p["before"]} -> {p["after"]} via {",".join(p["changed"])}'
                  + ('' if p['control_ok'] else '  (control mismatch: read by hand)'))
        if len(who) > 50: print(f'      ... and {len(who) - 50} more (in --out)')
    hand = [p for p in people if not p['control_ok'] and kind(p) != 'same']
    if hand: print(f'\nread by hand (the plain rule does not match their code, and the change touches them): {len(hand)}')
    for p in hand: print(f'  {p["pid"]} code {p["code"]} plain {p["before"]} -> {p["after"]}')

    run = {'date': datetime.date.today().isoformat(), 'topic': topic, 'stage5': os.path.abspath(S), 'sides': opt('--sides'),
           'changes': changes, 'people': people, 'signs': [{'sign': n, 'what': w, 'people': [p['pid'] for p in who]} for n, w, who in signs],
           'thresholds': {'MOVES_MAX': MOVES_MAX, 'MOVES_SHARE': MOVES_SHARE, 'OTHER_SIDE_SHARE': OTHER_SIDE_SHARE,
                          'NEW_SEATS_MAX': NEW_SEATS_MAX, 'GATED_SHARE': GATED_SHARE, 'CONTROL_MIN': CONTROL_MIN}}
    out = opt('--out')
    if out:
        if os.path.dirname(out): os.makedirs(os.path.dirname(out), exist_ok=True)
        json.dump(run, open(out, 'w'), indent=1)
    log = opt('--log')
    if log:
        new_file = not os.path.exists(log)
        with open(log, 'a', newline='') as fh:
            w = csv.writer(fh, delimiter='\t')
            if new_file: w.writerow(['date', 'topic', 'changes', 'people', 'control', 'signs', 'run'])
            w.writerow([run['date'], topic, len(changes), len(people), f'{ok}/{len(scored)}', ' '.join(n for n, _, _ in signs) or '-', os.path.abspath(out) if out else ''])
    sys.exit(1 if signs else 0)


def unsupported():
    S = opt('--stage5', required=True, usage=USAGE); sides = parse_sides(opt('--sides', required=True, usage=USAGE))
    rows = load_rows(S)
    if not rows: die(f'no bill-table-xx.json in {S}')
    topic = opt('--topic') or next((k for _, k in rows.values() if k), None)
    if not topic: die('no topic: the bill table has no topic_key; pass --topic')
    try: findings = load_findings(opt('--store', bill_table.STORE), topic)
    except NoVerdict as e: die(str(e))
    dropped, sg, read, bad = out_of_scope(S), sponsor_gated(findings, topic), 0, []
    unknown = 0
    for pid, fs in findings:
        code = code_on_file(S, pid)
        if not isinstance(code, int): continue
        if (json.load(open(os.path.join(S, 'codes', f'{pid}.json'))).get('evidence_basis') or 'record') != 'record': continue
        read += 1; side = sides[0] if code in sides[0] else sides[1]; ok = untabled = False
        for f in fs:
            b, a = f.get('instrument_id'), act_for_bill({**f, 'act': (f.get('act') or '').lower()}) or ''
            if a not in YES or bill_table.gated(f, topic) or (a in SPONSOR_ACTS and b in sg): continue
            if b not in rows: untabled = True; continue
            if rows[b][0].get('per_vote') or rows[b][0].get('rung') in side: ok = True; break
        if ok: continue
        if untabled: unknown += 1   # a counted act on a bill no table holds: this check cannot say
        else: bad.append((pid, code))
    if not read: die(f'no record placement read in {S}/codes: a run that read nothing is not a pass')
    print(f'{len(bad)} of {read} record placement(s) read have no counted act on their side'
          + (f'; CANNOT TELL for {unknown}: a counted act is on a bill in no table' if unknown else ''))
    for pid, code in bad: print(f'  {pid} code {code}' + ('  (closed)' if pid in dropped else ''))
    sys.exit(1 if bad else 0)


def verify():
    path = opt('--run', required=True, usage=USAGE); run = json.load(open(path)); since = os.path.getmtime(path)
    S = run['stage5']; checked, misses, rows = 0, [], load_rows(S)
    # A change held after the check is not in the table, and a code not written since the run was never re-coded: a
    # prediction about either is not tested, so it is named and not scored (lessons 2026-12-16 5-3, 2026-12-17 5-1).
    held = sorted(b for b, r in run['changes'].items() if b not in rows or rows[b][0].get('rung') != r)
    not_applied = not_recoded = 0
    for p in run['people']:
        if not p['control_ok']: continue          # the plain rule never predicted this person: read by hand, not scored
        if set(p['changed']) & set(held): not_applied += 1; continue
        f = os.path.join(S, 'codes', f'{p["pid"]}.json')
        if not os.path.exists(f) or os.path.getmtime(f) <= since: not_recoded += 1; continue
        now = code_on_file(S, p['pid']); checked += 1
        if not agrees(p['after'], now): misses.append((p, now))
    print(f'verify {run["date"]} ({run["topic"]}): {checked - len(misses)}/{checked} predictions hold')
    if not_applied: print(f'  not scored: {not_applied} on a change not applied now ({", ".join(held)})')
    if not_recoded: print(f'  not scored: {not_recoded} not re-coded since the check (code older than the run file)')
    for p, now in misses:
        print(f'  MISS {p["pid"]}: predicted {p["after"]}, code on file now {now} (via {",".join(p["changed"])})')
    if misses: print('Each miss is a step lesson for the check: npm run lessons -- add --stage 5 --what "<the miss>" --change "<what the check should do>"')
    sys.exit(1 if misses else 0)


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    try:
        if cmd == 'check': check()
        elif cmd == 'unsupported': unsupported()
        elif cmd == 'verify': verify()
        else: die(f'usage: {USAGE}')
    except Exception:   # a crash must not exit 1, which means "warning signs found"
        import traceback; traceback.print_exc(); sys.exit(2)
