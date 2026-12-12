"""One-person cases (spec 2026-12-11 section 6.4): a disagreement about where ONE person sits no longer stops a run to
ask Chris. The spoke stays blank, and the case is listed here; a group of three or more of one cause becomes a drafted
proposal (section 6.5) that the session completes and Chris answers.

usage: python3 -I scripts/stage5/one_person.py add --stage5 <dir> --person <politician_id> --unit xx --cause <key>
           --findings id,id --sides "<code a>|<reason a>" "<code b>|<reason b>" --from <tool>
       python3 -I scripts/stage5/one_person.py group --stage5 <dir> [--min 3] [--topic k] [--local-root <dir>] [--repo-root <dir>]
       python3 -I scripts/stage5/one_person.py held --stage5 <dir>
       python3 -I scripts/stage5/one_person.py recode --stage5 <dir> --cause <key> --out <ids file> [--topic k] [--local-root d] [--repo-root d]

add     appends one row to <stage5>/one-person-cases.tsv (header written once). Person ids only, never names: a person
        with a space is refused. The same case (every column but the date) added again is not a second row while it
        is still held, so a dry run re-run does not double a group: a repeat is dropped only among the rows after the
        latest release of that person and cause; once released, the same case found again is a new row and holds
        again. bill_table.py questions (keep_released) never re-adds a released yes-both-sides person for the same
        findings. Exit 2 on a bad argument, or a file whose header differs; nothing written.
group   writes <stage5>/one-person-cases.md, one section per cause, the cause with the most PEOPLE first; a group counts
        distinct people (one person's three rows are one), and shows each person's newest row. For each group of 3 or
        more people it looks for the group's proposal id, `one-person.<topic>.<cause>`, as <id>.md or proposals/<id>.md
        under the local and repo rulings roots. None: it prints the whole `npm run rulings -- propose` command, with the
        id, topic, cause, count and two example rows (two different people) filled in and `<SESSION WRITES ...>`
        placeholders for the readings, recommendation, cost, what was searched and the nearest ruling; `propose` refuses
        any value that still holds one. Found: `proposed` = open, waiting for Chris; `active` = ruled, run `recode`;
        `waiting` = accepted, waits for its revision, do not re-code yet; `refused`. It never runs `propose` and never
        answers anything. The topic is --topic, else <stage5>/topic-profile.json's topic_key.
recode  only when the group's ruling is `active` AND its id appears as `[one-person.<topic>.<cause>]` in
        <stage5>/coder-rulings.md (rebuild it with `npm run rulings -- build --coder-sheet`; else exit 2, nothing
        written, so a re-code never runs on a sheet without the ruling): writes the cause's person ids, once each, and
        appends the held ones to <stage5>/one-person-released.tsv with the number of case rows at that moment. That file is what releases the hold in
        record-script.ts and coder-inputs.ts (lib/stage5OnePerson.ts); then code them again as a round. The cases stay
        in one-person-cases.tsv; `recode` lists the whole group whether or not some were released before.
held    prints `<person id>\t<causes>` for every person the hold keeps out of coding and the write (run_recipe.py
        write_pids and write-batch.sh read it; record-script.ts and coder-inputs.ts read the same rule from
        lib/stage5OnePerson.ts). Only SEAT_CAUSES hold; summary-checkers-disagree never does (the summary is withheld
        instead); an unknown cause holds, with a warning on stderr. A release covers that person's cases of that cause
        in the first `rows` case rows (its row count at release, by position, not date); a row after that holds again.
        An old release file with 4 columns (date-based, before 2026-12-11's final review) is refused with a message:
        none was ever written outside tests.
--min   group: the smallest group that gets a propose command (default 3). `--min 1` drafts one for a group of one or
        two people when Chris asks; it is answered and released the same way.
A row with the wrong number of columns (cases or released file): exit 2, naming the line.

Causes in use: `summary-checkers-disagree` (summary-write.ts), `yes-both-sides-of-middle` (bill_table.py questions),
`fresh-vs-saved-code` (a re-test whose fresh code disagrees with the saved one), and the coders' own after the checks.
"""
import argparse, datetime, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
TSV = 'one-person-cases.tsv'
MD = 'one-person-cases.md'
RELEASED = 'one-person-released.tsv'   # lib/stage5OnePerson.ts RELEASED_FILE
RELEASED_HEADER = 'date\tperson\tcause\truling\trows'   # rows = case rows in one-person-cases.tsv at release
OLD_RELEASED_HEADER = 'date\tperson\tcause\truling'
COLS = ['date', 'person', 'unit', 'cause', 'findings', 'side_a', 'side_b', 'from']
HEADER = '\t'.join(COLS)
KEY = re.compile(r'^[a-z0-9][a-z0-9-]*$')
ID_PATTERN = re.compile(r'^[a-z0-9][a-z0-9.-]*$')   # rulings/store.ts ID_PATTERN
LOCAL_ROOT = '~/Documents/GitHub/.planning/research/rulings-local'
REPO_ROOT = os.path.normpath(os.path.join(HERE, '..', '..', '..', '.claude', 'skills', 'season-topic-prep', 'rulings'))
MIN_GROUP = 3
# The hold rule, kept identical to lib/stage5OnePerson.ts (fixtures/one-person-holds/ is checked against both).
SEAT_CAUSES = ('yes-both-sides-of-middle', 'fresh-vs-saved-code', 'coders-disagree')
NOT_SEAT_CAUSES = ('summary-checkers-disagree',)


def cell(v): return re.sub(r'[\t\r\n]+', ' ', str(v)).strip()


def refuse(msg):
    print(msg, file=sys.stderr); sys.exit(2)


def read(stage5):
    path = os.path.join(stage5, TSV)
    if not os.path.exists(path) or os.path.getsize(path) == 0: return []
    lines = open(path, encoding='utf-8').read().splitlines()
    if lines[0] != HEADER: refuse(f'{path}: header is not\n  {HEADER}\nnothing written')
    out = []
    for n, l in enumerate(lines[1:], start=2):
        if not l.strip(): continue
        v = l.split('\t')
        if len(v) != len(COLS): refuse(f'{path} line {n}: {len(v)} columns, not {len(COLS)}; nothing done')
        out.append(dict(zip(COLS, v)))
    return out


def add(stage5, person, unit, cause, findings, side_a, side_b, source, date=None, keep_released=False):
    """Append one case; False when the same case is already listed after the latest release of that person and cause.
    keep_released (bill_table.py): also False when a released row has the same person, cause and findings. Raises
    SystemExit(2) on a bad argument."""
    if not person or re.search(r'\s', person): refuse(f'--person {person!r}: give the politician id (no spaces), never a name')
    if not unit or re.search(r'\s', unit): refuse(f'--unit {unit!r}: give the unit, e.g. the state code')
    if not KEY.match(cause or ''): refuse(f'--cause {cause!r}: a short key of a-z, 0-9 and -')
    for s in (side_a, side_b):
        if '|' not in s or not s.split('|', 1)[0].strip(): refuse(f'--sides {s!r}: write "<code>|<reason>"')
    if not (source or '').strip(): refuse('--from: name the tool or step that found the case')
    row = {'date': date or datetime.date.today().isoformat(), 'person': person, 'unit': unit, 'cause': cause,
           'findings': ','.join(f.strip() for f in findings if f.strip()), 'side_a': side_a, 'side_b': side_b, 'from': source}
    row = {k: cell(v) for k, v in row.items()}
    have = read(stage5)
    upto = released_upto(stage5).get((person, cause), 0)
    if any(all(r.get(k) == row[k] for k in COLS if k != 'date') for r in have[upto:]): return False
    fset = lambda v: sorted(x for x in v.split(',') if x)
    if keep_released and any(r['person'] == person and r['cause'] == cause and fset(r['findings']) == fset(row['findings']) for r in have[:upto]):
        return False
    os.makedirs(stage5, exist_ok=True)
    path = os.path.join(stage5, TSV)
    new = not os.path.exists(path) or os.path.getsize(path) == 0
    with open(path, 'a', encoding='utf-8') as fh:
        if new: fh.write(HEADER + '\n')
        fh.write('\t'.join(row[k] for k in COLS) + '\n')
    return True


def read_released(stage5):
    """Rows of one-person-released.tsv; a header that differs or a row without 5 columns (or a rows cell that is not a
    whole number): exit 2, naming the line. An old 4-column file is refused with its own message."""
    path = os.path.join(stage5, RELEASED)
    if not os.path.exists(path) or os.path.getsize(path) == 0: return []
    lines = open(path, encoding='utf-8').read().splitlines()
    if lines[0] == OLD_RELEASED_HEADER:
        refuse(f'{path}: an old release file (4 columns, released by date). Releases now count case rows: add a `rows` '
               f'column (the number of rows in {TSV} when each was released) or delete it and run recode again; nothing done')
    if lines[0] != RELEASED_HEADER: refuse(f'{path}: header is not\n  {RELEASED_HEADER}\nnothing done')
    out = []
    for n, l in enumerate(lines[1:], start=2):
        if not l.strip(): continue
        v = l.split('\t')
        if len(v) != 5: refuse(f'{path} line {n}: {len(v)} columns, not 5; nothing done')
        if not v[4].isdigit(): refuse(f'{path} line {n}: rows {v[4]!r} is not a whole number; nothing done')
        out.append(v)
    return out


def released_upto(stage5):
    """(person, cause) -> the most case rows any release of it covered (rows 1..n, by position)."""
    out = {}
    for _, person, cause, _, n in read_released(stage5):
        out[(person, cause)] = max(out.get((person, cause), 0), int(n))
    return out


def held(stage5, warn=lambda m: print(m, file=sys.stderr)):
    """person -> seat causes still holding them; the rule of lib/stage5OnePerson.ts readHolds, line for line."""
    upto = released_upto(stage5)
    out, warned = {}, set()
    for pos, r in enumerate(read(stage5), start=1):
        person, cause = r['person'], r['cause']
        if cause in NOT_SEAT_CAUSES: continue
        if cause not in SEAT_CAUSES and cause not in warned:
            warned.add(cause); warn(f'warning: one-person cause "{cause}" is not a known seat cause; its people are held (fail closed)')
        if pos <= upto.get((person, cause), 0): continue   # released: this row was in the file when its release was written
        if cause not in out.setdefault(person, []): out[person].append(cause)
    return out


def groups(rows):
    """(cause, newest row per person) per cause, the cause with the most PEOPLE first. A group counts people, never rows:
    one person's three cases are one person. Newest = latest date, then the later line."""
    by = {}
    for r in rows: by.setdefault(r['cause'], {})[r['person']] = max(r, by.get(r['cause'], {}).get(r['person'], r), key=lambda x: x['date'])  # a tie keeps the later line
    return sorted(((c, list(ps.values())) for c, ps in by.items()), key=lambda kv: (-len(kv[1]), kv[0]))


def topic_of(stage5, given):
    if given: return given
    p = os.path.join(stage5, 'topic-profile.json')
    if os.path.exists(p): return json.load(open(p)).get('topic_key')
    return None


def proposal_state(pid, roots):
    """(path, status, takes_effect_with) of the first file for this id under either root, or (None, None)."""
    for root in roots:
        for p in (os.path.join(root, 'proposals', f'{pid}.md'), os.path.join(root, f'{pid}.md')):
            if os.path.isfile(p):
                fm = re.match(r'^---\r?\n([\s\S]*?)\r?\n---', open(p, encoding='utf-8').read())
                st = re.search(r'^status:\s*(\S+)', fm.group(1), re.M) if fm else None
                te = re.search(r'^takes_effect_with:\s*(\S+)', fm.group(1), re.M) if fm else None
                return p, (st.group(1).strip('\'"') if st else 'unknown'), (te.group(1).strip('\'"') if te else '')
    return None, None, ''


def example(r): return f"{r['person']} ({r['unit']}): {r['side_a']} / {r['side_b']}"


def propose_command(topic, cause, rs):
    import shlex
    pid = f'one-person.{topic}.{cause}'
    q = (f'{len(rs)} people have a one-person case with the cause {cause} (topic {topic}); for example ' +
         '; '.join(example(r) for r in rs[:2]) + '. Which rule settles the whole group?')
    args = ['npm', 'run', 'rulings', '--', 'propose', '--id', pid, '--question', q, '--kind', 'coding', '--topic', topic,
            '--reading', '<SESSION WRITES reading A>', '--reading', '<SESSION WRITES reading B>',
            '--recommend', '<SESSION WRITES the recommended reading>', '--cost', '<SESSION WRITES what it costs: people blank or moved>',
            '--searched', '<SESSION WRITES what was looked up before asking: rulings find, RULINGS.md, coder-rulings.md>',
            '--nearest', '<SESSION WRITES the nearest ruling as id:why, or none>', '--names-people', 'true', '--names-instruments', 'true']
    return pid, ' '.join(shlex.quote(a) for a in args)


def group(stage5, topic, roots, min_group=MIN_GROUP):
    rows = read(stage5)
    gs = groups(rows)
    L = [f'# One-person cases ({topic or "topic not named"})', '',
         f'{len(rows)} case row(s) in {len(gs)} group(s), largest first; each group counts people, and shows each person\'s '
         f'newest row. A seat case holds the person until a ruling settles its group; a group of {min_group} or more people is '
         f'drafted as a proposal. Source: {TSV}.', '']
    for cause, rs in gs:
        L += [f'## {cause} ({len(rs)} people)', '', '| Date | Person | Unit | Findings | Side A | Side B | From |', '| --- | --- | --- | --- | --- | --- | --- |']
        L += [f"| {r['date']} | {r['person']} | {r['unit']} | {r['findings']} | {r['side_a'].replace('|', '/')} | {r['side_b'].replace('|', '/')} | {r['from']} |" for r in rs]
        L.append('')
    open(os.path.join(stage5, MD), 'w', encoding='utf-8').write('\n'.join(L))
    print(f'{len(rows)} case row(s) in {len(gs)} group(s) -> {os.path.join(stage5, MD)}')
    big = [(c, rs) for c, rs in gs if len(rs) >= min_group]
    if big and not topic: refuse('group: no topic (pass --topic, or put topic_key in <stage5>/topic-profile.json); no command printed')
    for cause, rs in big:
        pid, cmd = propose_command(topic, cause, rs)
        if not ID_PATTERN.match(pid): refuse(f'group: id {pid!r} would not be a valid ruling id')
        path, status, takes = proposal_state(pid, roots)
        if path is None:
            print(f'\n{cause}: {len(rs)} people, no proposal yet. Complete every <SESSION WRITES ...> and run (from backend/):\n{cmd}')
        elif status == 'proposed':
            print(f'\n{cause}: {len(rs)} people; proposal {pid} is open (waiting for Chris): {path}')
        elif status == 'active':
            print(f'\n{cause}: {len(rs)} people; {pid} is active: release and list them with `one_person.py recode --stage5 {stage5} --cause {cause} --out <ids file>`')
        elif status == 'waiting':
            print(f'\n{cause}: {len(rs)} people; {pid} is accepted, waits for {takes or "its revision"}; do not re-code yet')
        elif status == 'refused':
            print(f'\n{cause}: {len(rs)} people; {pid} was refused ({path}); no command printed (a new proposal needs a new cause key)')
        else:
            print(f'\n{cause}: {len(rs)} people; {pid} is {status} ({path}); no command printed')


def recode(stage5, cause, out, topic, roots):
    """Only once the group's ruling is active: write the group's ids and release them (one-person-released.tsv), so
    record-script.ts and coder-inputs.ts code them again. The cases stay in the TSV."""
    if not KEY.match(cause or ''): refuse(f'--cause {cause!r}: a short key of a-z, 0-9 and -')
    if not topic: refuse('recode: no topic (pass --topic, or put topic_key in <stage5>/topic-profile.json); nothing released')
    rows = read(stage5)   # a malformed file is refused before anything else
    pid = f'one-person.{topic}.{cause}'
    path, status, takes = proposal_state(pid, roots)
    if status != 'active':
        why = 'no proposal or ruling file' if path is None else f'it is {status}' + (f', waiting for {takes}' if status == 'waiting' else '')
        refuse(f'recode: {pid} is not an active ruling ({why}); nothing released, no ids written')
    sheet = os.path.join(stage5, 'coder-rulings.md')
    if not os.path.exists(sheet) or f'[{pid}]' not in open(sheet, encoding='utf-8').read():
        refuse(f'recode: {sheet} does not carry [{pid}], so the re-code would run without the ruling. Rebuild it '
               f'(npm run rulings --prefix backend -- build --coder-sheet {stage5} --topic {topic}); nothing released, no ids written')
    ids = list(dict.fromkeys(r['person'] for r in rows if r['cause'] == cause))
    rel = os.path.join(stage5, RELEASED)
    read_released(stage5)   # checked before anything is appended
    now = held(stage5, warn=lambda m: None)
    new = [i for i in ids if cause in now.get(i, [])]   # released only while held: a case newer than a release is released again
    with open(rel, 'a', encoding='utf-8') as fh:
        if not os.path.exists(rel) or os.path.getsize(rel) == 0: fh.write(RELEASED_HEADER + '\n')
        for i in new: fh.write(f'{datetime.date.today().isoformat()}\t{i}\t{cause}\t{pid}\t{len(rows)}\n')
    open(out, 'w').write(''.join(i + '\n' for i in ids))
    print(f'{len(ids)} person id(s) for cause {cause} -> {out}; {len(new)} newly released in {rel} (ruling {pid} is active)')


def main():
    ap = argparse.ArgumentParser(prog='one_person.py', description=__doc__.split('\n\n')[0])
    sub = ap.add_subparsers(dest='cmd', required=True)
    a = sub.add_parser('add')
    a.add_argument('--stage5', required=True); a.add_argument('--person', required=True); a.add_argument('--unit', required=True)
    a.add_argument('--cause', required=True); a.add_argument('--findings', default='')
    a.add_argument('--sides', nargs=2, required=True, metavar=('"<code a>|<reason a>"', '"<code b>|<reason b>"'))
    a.add_argument('--from', dest='source', required=True)
    g = sub.add_parser('group')
    g.add_argument('--stage5', required=True); g.add_argument('--topic'); g.add_argument('--min', type=int, default=MIN_GROUP); g.add_argument('--local-root', default=LOCAL_ROOT); g.add_argument('--repo-root', default=REPO_ROOT)
    h = sub.add_parser('held')
    h.add_argument('--stage5', required=True)
    r = sub.add_parser('recode')
    r.add_argument('--stage5', required=True); r.add_argument('--cause', required=True); r.add_argument('--out', required=True)
    r.add_argument('--topic'); r.add_argument('--local-root', default=LOCAL_ROOT); r.add_argument('--repo-root', default=REPO_ROOT)
    o = ap.parse_args()
    if o.cmd == 'add':
        done = add(o.stage5, o.person, o.unit, o.cause, o.findings.split(','), o.sides[0], o.sides[1], o.source)
        print(('added' if done else 'already listed') + f': {o.person} {o.cause} -> {os.path.join(o.stage5, TSV)}')
    elif o.cmd == 'group':
        roots = [os.path.expanduser(o.local_root), os.path.expanduser(o.repo_root)]
        if o.min < 1: refuse('--min must be 1 or more')
        group(o.stage5, topic_of(o.stage5, o.topic), roots, o.min)
    elif o.cmd == 'held':
        for pid, causes in held(o.stage5).items(): print(f"{pid}\t{','.join(causes)}")
    else:
        recode(o.stage5, o.cause, o.out, topic_of(o.stage5, o.topic), [os.path.expanduser(o.local_root), os.path.expanduser(o.repo_root)])


if __name__ == '__main__':
    main()
