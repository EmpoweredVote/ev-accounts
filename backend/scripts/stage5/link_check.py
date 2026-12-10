"""Build `idmap.tsv` from the member-id map, and check that every sitting legislator on the roster is linked.

  python3 -I scripts/stage5/link_check.py --state XX --roster <scoped roster.tsv> --ds <ds root> --idmap <idmap.tsv>
      (--from-db | --member-ids <tsv>) [--write] [--leads <tsv>] [--no-record <tsv>] [--offices <regex>]

Why: a vote reaches a person only through `idmap.tsv`. A legislator with no line there has NO votes on file, and nothing
errors: the person is coded from a thin record or as "no record". Kentucky, 2026-11-14: six sitting members had no
line (a former surname, "Casey" for "Cassie", middle names). Two were written as blanks when a vote and a sponsorship
on file would have seated them, and one was held.

The file is a generated copy of the map (ADR 0009, task ID-5). Every line comes from a TRUSTED row of
essentials.legislative_politician_id_map (match_method seat, id_crosswalk or manual):
  - a dataset person converted from Open States is linked by its Open States id (`_openstates.person_id`);
  - a real LegiScan person (people_id below 9000001) is linked by its LegiScan id.
No name is read to make a line. A line written by hand, a name-matched map row, or a converter-made id is not a link.
  `--from-db` exports the map rows of the roster's people (scripts/member-ids/export-member-ids.ts) to member-ids.tsv
  beside idmap.tsv; `--member-ids <tsv>` reads a saved export instead. One of the two is required.
  `--write` rewrites this state's lines of idmap.tsv from the map, under a header naming the state, the source, the
  date and the line count. A topic's file holds several states: lines whose record is in another state's datasets
  are kept as they are. Without `--write` this state's lines are checked against the map: a missing header, a line
  the map does not trust (named, with its line number), and a trusted link the file lacks each fail.

Leads. The old name rules still run, but they only FIND people; they write to `idmap-leads-<xx>.tsv` (beside idmap.tsv, or
`--leads`), never to idmap.tsv. Each lead says what would make it a real link:
  - a record with an Open States id (or a real LegiScan id) the map lacks: check the person against the legislature's
    own member list, then add a map row `manual` for it in a migration (backend/migrations/CLAUDE.md);
  - a record the converter made for a voter Open States could not name (`name_only`; Oregon "Emerson Levy" for the
    dump's "Em Levy", Maine "Bridgeo, W.R."): check the name against the legislature's own roll call, then add the
    lead's key to openstates/name_overrides.json with the member's Open States id and re-run convert.py. The votes
    then come back under the member's own Open States person, which the map already links by seat.
  The lead finders: a unique name match (first three letters of the first name or nickname + the whole last name), a
  whole name equal to one member's, a name-only record of a linked member, a "Family, I." record label (Maine), and
  another record of a linked member (Nevada 2026-11-21: 18 members' 2019 sponsorships sat on a second record), a
  name-only label that fits one member of its chamber by family name and the start of the given name ("Jensen (Kevin)",
  "Michael Weissman" for Mike; a bare "Otten" on the family name alone), and a line the old idmap.tsv held that the map
  does not take over (South Dakota 2026-12-06: 24 such lines, 4,169 votes, had fallen out of the file and every lead).
  A lead leaves the file only when its record is linked: one no rule finds on a later run keeps its row.
  The leads file keeps a `decision` column across runs (keyed by people_id). Write what you did or why not
  ("map row CA_0490", "override added", "refused: a namesake in the other chamber", "dropped: 2 votes").
  A lead about a linked member's record with no decision fails the check: its votes are not on file until it is
  fixed, and that must be someone's call.
  - A member who truly has no record (seated after the newest dataset) goes in --no-record:
    `<politician_id>\t<reason>` per line. The reason is required.

Exit 0: the file is the map's, every legislator is linked or excused, and every lead about a linked member is decided.
Exit 1: not so, or a CONFLICT (two trusted rows name two people for one record). Exit 2: usage, or the check was
blind (no legislators matched --offices, no dataset people were read, no member ids): it gives no verdict then.
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from _args import opt
from _legiscan_people import Matcher, norm, read_roster, SUFFIX
import csv, datetime, glob, json, re, subprocess

USAGE = ('link_check.py --state XX --roster <tsv> --ds <ds root> --idmap <idmap.tsv> (--from-db | --member-ids <tsv>) '
         '[--write] [--leads <tsv>] [--no-record <tsv>] [--offices <regex>]')
ST = opt('--state', required=True, usage=USAGE).upper()
IDMAP = opt('--idmap', required=True, usage=USAGE)
ROSTER = opt('--roster', required=True, usage=USAGE)
LEADS = opt('--leads') or os.path.join(os.path.dirname(os.path.abspath(IDMAP)), f'idmap-leads-{ST.lower()}.tsv')
OFFICES = re.compile(opt('--offices', r'senat|represent|assembl|delegate|legislat'), re.I)
WRITE = '--write' in sys.argv
FROM_DB = '--from-db' in sys.argv
TRUSTED = ('seat', 'id_crosswalk', 'manual')
MADE_UP = 9000001          # convert.py's people ids start here; CA_0480 keeps them out of the map
HEADER = '# generated by link_check.py'


def blind(msg):
    print(f'link check: NO VERDICT. {msg}'); sys.exit(2)


if '--add' in sys.argv:
    blind('--add is gone (task ID-5): idmap.tsv is written from the map only. Run with --write; name matches go to '
          f'{LEADS} for review.')
if not FROM_DB and not opt('--member-ids'):
    blind('idmap.tsv is built from the member-id map: pass --from-db (or --member-ids <saved export>).')

roster = read_roster([ROSTER])
legs = {pid: r for pid, r in roster.items() if OFFICES.search(r.get('office') or '') and (r.get('scope') or 'sitting') != 'candidate'}
if not legs: blind(f'no roster row has an office matching /{OFFICES.pattern}/ (is the office column filled? pass --offices)')

# Dataset people, and the newest session each was seen in (a dataset folder holds one session).
people, seen, newest = {}, {}, 0
for d in glob.glob(os.path.join(opt('--ds', required=True, usage=USAGE), f'{ST}-*')):
    bills = glob.glob(os.path.join(d, '*', '*', 'bill', '*.json'))
    year = json.load(open(bills[0]))['bill']['session'].get('year_end', 0) if bills else 0
    newest = max(newest, year)
    for f in glob.glob(os.path.join(d, '*', '*', 'people', '*.json')):
        p = json.load(open(f))['person']
        people[p['people_id']] = p; seen[p['people_id']] = max(seen.get(p['people_id'], 0), year)
if not people: blind(f'no dataset people found for {ST} under --ds')
osid = lambda ls: (people.get(ls, {}).get('_openstates') or {}).get('person_id')
name_only = lambda ls: bool((people.get(ls, {}).get('_openstates') or {}).get('name_only'))

# ---- the map's trusted rows -> the lines idmap.tsv must hold ----
MEMBER_IDS = opt('--member-ids')
if FROM_DB:
    MEMBER_IDS = MEMBER_IDS or os.path.join(os.path.dirname(os.path.abspath(IDMAP)), 'member-ids.tsv')
    backend = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    run = subprocess.run(['npx', 'tsx', 'scripts/member-ids/export-member-ids.ts', '--roster', os.path.abspath(ROSTER),
                          '--out', os.path.abspath(MEMBER_IDS)], cwd=backend, capture_output=True, text=True)
    if run.returncode: blind(f'--from-db: export-member-ids failed: {(run.stderr or run.stdout).strip()[-300:]}')
    print(run.stdout.strip())
rows = list(csv.DictReader(open(MEMBER_IDS), delimiter='\t'))
if not rows: blind(f'{MEMBER_IDS} holds no member ids for this roster: the export read nothing')
by_os, by_ls, os_of = {}, {}, {}
for r in rows:
    if r['match_method'] not in TRUSTED or r['politician_id'] not in roster: continue
    if r['id_type'] == 'openstates':
        by_os[r['id_value']] = r; os_of.setdefault(r['politician_id'], []).append(r['id_value'])
    elif r['id_type'] == 'legiscan' and r['id_value'].isdigit() and int(r['id_value']) < MADE_UP:
        by_ls[int(r['id_value'])] = r
want, conflicts = {}, []
for ls in sorted(people):
    hits = []
    if osid(ls) in by_os: hits.append(('openstates', osid(ls), by_os[osid(ls)]))
    if ls < MADE_UP and ls in by_ls: hits.append(('legiscan', str(ls), by_ls[ls]))
    if not hits: continue
    if len({h[2]['politician_id'] for h in hits}) > 1: conflicts.append((ls, hits)); continue
    t, v, r = hits[0]
    want[ls] = (r['politician_id'], f"{people[ls].get('name')} ({t} {v}, {r['match_method']})")

# ---- write, or check, idmap.tsv ----
# One file may hold several states (a topic's legiscan/idmap.tsv): this run owns the lines whose record is in this
# state's datasets, and its own header; every other line is left as it is, for that state's run to check.
SECTION = f'{HEADER} --write for {ST} '
mine = lambda line: line.split('\t')[0].strip().isdigit() and int(line.split('\t')[0]) in people
text = open(IDMAP).read().splitlines() if os.path.exists(IDMAP) else []
# The lines the file held before this run (a hand line, or a name match from before task ID-5). One the map does not
# take over becomes a lead below: South Dakota 2026-12-06, 24 such lines ("Jensen (Kevin)", "Otten", "Tad Perry") fell
# out of the file and out of every lead, with 4,169 votes on them, because no name rule finds those labels.
held = {}
for line in text:
    f = line.split('\t')
    if mine(line) and len(f) > 1 and f[1].strip() not in ('', '-'):
        held[int(f[0])] = (f[1].strip(), (f[2].strip().lstrip('# ') if len(f) > 2 else ''))
bad = []
if WRITE:
    keep = [l for l in text if not l.startswith(SECTION) and not mine(l)]
    with open(IDMAP, 'w') as fh:
        for l in keep: fh.write(l + '\n')
        fh.write(f"{SECTION}from essentials.legislative_politician_id_map "
                 f"(match_method {', '.join(TRUSTED)}; export {os.path.basename(MEMBER_IDS)}) on "
                 f"{datetime.datetime.now(datetime.timezone.utc):%Y-%m-%d}: {len(want)} line(s). "
                 f"Do not edit: add the id to the map, or a name override for convert.py, and re-run.\n")
        for ls, (pid, why) in want.items(): fh.write(f'{ls}\t{pid}\t# {why}\n')
    print(f'wrote {IDMAP}: {len(want)} {ST} line(s) from the map' + (f' ({len(keep)} other line(s) kept)' if keep else ''))
else:
    if not any(l.startswith(SECTION) for l in text):
        bad.append(f'{IDMAP} holds no {ST} section written from the map (no "{SECTION.strip()}" header): run with --write')
    have = {}
    for n, line in enumerate(text, start=1):
        if not mine(line): continue
        f = line.split('\t'); ls = int(f[0]); pid = f[1].strip() if len(f) > 1 else ''
        if ls not in want or want[ls][0] != pid:
            why = f'the map links it to {want[ls][0]}' if ls in want else 'the map holds no trusted id for that record'
            bad.append(f'line {n} is not a trusted map link ({why}): {line[:120]}')
        else: have[ls] = pid
    gone = [ls for ls in want if ls not in have]
    if gone: bad.append(f'{len(gone)} trusted map link(s) are missing from the file (first: {gone[0]} -> {want[gone[0]][0]}): run with --write')
for b in bad: print(f'NOT FROM THE MAP: {b}')
for ls, hits in conflicts:
    print(f"CONFLICT: record {ls} ({people[ls].get('name')}) is linked by two trusted map rows to two people: "
          + '; '.join(f"{t} {v} -> {r['politician_id']}" for t, v, r in hits) + '. Fix the wrong map row.')
idmap = {ls: pid for ls, (pid, _) in want.items()}
linked = set(idmap.values())

excused = {}
if opt('--no-record'):
    for line in open(opt('--no-record')):
        parts = line.rstrip('\n').split('\t')
        if not parts[0].strip() or parts[0].startswith('#'): continue
        if len(parts) < 2 or not parts[1].strip(): blind(f'--no-record line for {parts[0]} gives no reason')
        excused[parts[0].strip()] = parts[1].strip()

# ---- leads: the name rules find people; they never make a line ----
leads = {}    # people_id -> (politician_id, kind)
def lead(ls, pid, kind):
    if ls not in idmap and ls not in leads: leads[ls] = (pid, kind)

m = Matcher(legs, idmap, people)
# The shared rule keys on LegiScan's last_name field, which holds "Mays Bledsoe" for Amanda Mays Bledsoe: a whole
# name that is letter-for-letter the roster's, and the only one, is a name match too.
whole = {}
for pid, r in legs.items(): whole.setdefault(norm(r['full_name']), []).append(pid)
whole = {k: v[0] for k, v in whole.items() if len(v) == 1}
by_name = {}
for ls in sorted(people):
    if ls in idmap: continue
    pid = m.match(ls) or whole.get(norm(people[ls].get('name')))
    if pid and pid not in linked: by_name.setdefault(pid, []).append(ls)
for pid, lss in by_name.items():
    for ls in lss: lead(ls, pid, 'name match for an unlinked member' + (f' (one of {len(lss)})' if len(lss) > 1 else ''))

# Oregon 2026-11-20: a record the converter made for a voter it could not tie to a dump person (the record prints
# "Emerson Levy", the dump "Em Levy") holds that member's votes under a new id each session. California 2026-11-20:
# "Alexandra Macedo" for the roster's "Alexandra M. Macedo": initials and quoted nicknames left out still name one member.
bare = lambda n: norm(' '.join(w for w in re.sub(r'["“][^"”]*["”]', ' ', n or '').split() if not re.fullmatch(r'[A-Za-z]\.?', w)))
plain = {}
for pid, r in legs.items(): plain.setdefault(bare(r['full_name']), []).append(pid)
plain = {k: v[0] for k, v in plain.items() if len(v) == 1}
member_of = lambda ls: whole.get(norm(people[ls].get('name'))) or plain.get(bare(people[ls].get('name')))
for ls in sorted(people):
    if ls not in idmap and name_only(ls) and member_of(ls) in linked: lead(ls, member_of(ls), 'name-only record of a linked member')

# Maine 2026-11-20: the House record prints a member as "Bridgeo, W.R." (family name, then initials). A name-only label
# of that shape points at the one roster member of that chamber whose family name is the label's and whose first given
# name starts with the label's first initial; one that fits two members, or none, is not a lead.
LABEL = re.compile(r"^([^,]+), ((?:[A-Za-z]\. ?)*[A-Za-z]\.?)$")
def label_fits(lab, full):
    mm = LABEL.match(lab or '')
    if not mm: return False
    w = [x for x in re.sub(r'[",]', ' ', full).split() if norm(x) not in SUFFIX]; fam = norm(mm.group(1)); first = norm(mm.group(2))[:1]
    for k in range(1, len(w)):
        if norm(''.join(w[k:])) == fam: return bool(first) and norm(w[0])[:1] == first
    return False
# The record's chamber, for the two name-only finders below (task ID-8 step 3, 2026-12-06). A roster office is read
# as the Senate or not: Maryland's "Delegate" and Nevada's "Assemblymember" never held the word "representative" the
# finders asked for, so no House record of those states found its member (Maryland: 40 records, ~24,000 votes). A
# roll call the converter could not place ("L", its override_key's chamber) is in no chamber, and a member found only
# in the OTHER chamber is still a lead, marked so: one who moved (South Dakota's Ernie Otten and Sue Peterson, Utah's
# Scott Sandall, now senators), and a sponsor row, which carries the bill's chamber. Before this, such records were in
# no lead and their votes left Stage 5 unseen (South Dakota 21 records, 2,519 votes).
senate_office = lambda text: bool(re.search(r'senat', text or '', re.I))
def record_chamber(ls):
    """'S', 'H', or None for a roll call the converter could not place in a chamber ('L')."""
    k = ((people[ls].get('_openstates') or {}).get('override_key') or '').split(':')
    if len(k) > 3 and k[2] not in ('H', 'A', 'S'): return None
    return 'S' if people[ls].get('role') == 'Sen' else 'H'
def fits_by_chamber(ls, test):
    """(roster members `test` accepts in the record's chamber, or, when there are none, in either chamber; '' for the
    record's own chamber, else the words that name where the member was found, for the lead's kind)."""
    ch = record_chamber(ls)
    fits = [pid for pid, r in legs.items() if (ch is None or (ch == 'S') == senate_office(r.get('office'))) and test(r)]
    if fits or ch is None: return fits, ('' if ch else 'either chamber (a roll call with no chamber placed)')
    return [pid for pid, r in legs.items() if test(r)], 'the other chamber (a member who moved, or a namesake?)'
for ls in sorted(people):
    pr = people[ls]
    if ls in idmap or not name_only(ls) or not LABEL.match(pr.get('name') or ''): continue
    fits, where = fits_by_chamber(ls, lambda r: label_fits(pr.get('name'), r['full_name']))
    if len(fits) == 1: lead(ls, fits[0], 'record label "Family, I." of one member' + (f' of {where}' if where else ''))

# Nevada 2026-11-21: a member with a second record (the dump gave 18 members a new id for their 2019 sponsorships)
# passed with that record unlinked. A record made from a sponsor list has no given name, no district and a title in its
# name ("Assemblywoman Dina Neal"), so it is matched on the name with titles, initials and suffixes left out.
TITLE = {'assemblyman', 'assemblywoman', 'assemblymember', 'senator', 'representative', 'delegate', 'rep', 'sen', 'del', 'speaker', 'president'}
loose = lambda n: ''.join(norm(w) for w in re.sub(r'["“][^"”]*["”]', ' ', n or '').replace(',', ' ').split()
                          if not re.fullmatch(r'[A-Za-z]\.?', w) and norm(w) not in TITLE and norm(w) not in SUFFIX)
by_loose = {}
for pid, r in legs.items(): by_loose.setdefault(loose(r['full_name']), []).append(pid)
by_loose = {k: v[0] for k, v in by_loose.items() if k and len(v) == 1}
made_from_a_list = lambda ls: not people[ls].get('first_name') and not people[ls].get('district')
upper = lambda text: bool(re.search(r'senat', text or '', re.I))
own_chamber = lambda ls, pid: made_from_a_list(ls) or (people[ls].get('role') == 'Sen') == upper(legs[pid].get('office'))
for ls in sorted(people):
    if ls in idmap: continue
    pid = m.match(ls) or member_of(ls) or (by_loose.get(loose(people[ls].get('name'))) if made_from_a_list(ls) else None)
    if pid in linked:
        lead(ls, pid, 'other record of a linked member' + ('' if own_chamber(ls, pid) else ' (another chamber: the same person, or a namesake?)'))

# South Dakota, Colorado, Minnesota, Ohio 2026-12-06: a name-only voter printed as "Jensen (Kevin)", a bare "Otten", or
# a formal given name the roster shortens ("Michael Weissman" for Mike, "Patricia Anderson" for Patti, "Robert McColley"
# for Rob, "A. Hartsook"). Such a label points at the one roster member of its chamber whose family name is the label's
# and whose first given name starts like the label's: the same first letter for an initial ("A."), the same first two
# letters for a whole given name (Mike/Michael, Patti/Patricia; Mississippi's former senator "Robert L. Jackson" is not
# Reginald Jackson, nor "Barbara Blackmon" Bradford). A label with no given name ("Otten", Hawaii's "NAKAMURA") fits on
# the family name alone. A label of more than three words is a misread line ("Absent or those Cockerham"), not a name.
# Two members, or none: no lead. Every such lead names its rule, for the person who checks it.
PAREN = re.compile(r'^\s*([^()]+?)\s*\(([^()]+)\)\s*$')
def family_given(label):
    """(family name, start of the given name or '') of a name-only label, or None if it is not a name."""
    label = (label or '').strip()
    pm = PAREN.match(label)
    if pm:
        g = norm(pm.group(2)); return norm(pm.group(1)), g[:1] if len(g) == 1 else g[:2]
    if LABEL.match(label): return None                    # "Family, I." has its own rule above
    w = [x for x in re.sub(r'["“][^"”]*["”]', ' ', label).replace(',', ' ').split() if norm(x) not in SUFFIX and norm(x) not in TITLE]
    if not w or len(w) > 3: return None
    if len(w) == 1: return norm(w[0]), ''
    g = norm(w[0]); return norm(w[-1]), g[:1] if len(g) == 1 else g[:2]
def member_family(full):
    w = [x for x in re.sub(r'["“][^"”]*["”]', ' ', full or '').replace(',', ' ').split() if norm(x) not in SUFFIX and not re.fullmatch(r'[A-Za-z]\.?', x)]
    return (norm(w[-1]), norm(w[0])) if w else ('', '')
for ls in sorted(people):
    pr = people[ls]
    if ls in idmap or not name_only(ls): continue
    fg = family_given(pr.get('name'))
    if not fg or not fg[0]: continue
    fits, where = fits_by_chamber(ls, lambda r: member_family(r['full_name'])[0] == fg[0] and member_family(r['full_name'])[1].startswith(fg[1]))
    if len(fits) == 1 and fits[0] in linked:
        rule = {0: 'family name only', 1: 'family name and first initial', 2: 'family name and first two letters'}[len(fg[1])]
        lead(ls, fits[0], f'name-only record: {rule} of one member of {where or "its chamber"} (check the roll call: a former namesake?)')

# A line the old file held, for a record the map does not link and no rule above found (see `held`).
for ls, (pid, note) in sorted(held.items()):
    if ls in people and pid in legs:
        lead(ls, pid, f'a line the old idmap.tsv held, not from the map ({note[:80]})' if note else 'a line the old idmap.tsv held, not from the map')


def fix_for(ls, pid):
    if osid(ls):
        return f"map row: {pid} openstates {osid(ls)} manual (after checking the legislature's member list)"
    if ls < MADE_UP:
        return f"map row: {pid} legiscan {ls} manual (after checking the legislature's member list)"
    if name_only(ls):
        key = (people[ls].get('_openstates') or {}).get('override_key') or f'{ST}:<session>:<chamber>:{people[ls].get("name")} (re-run convert.py to print the key)'
        target = os_of.get(pid) or ["<the member's Open States id: the map holds none>"]
        return f'name override: "{key}": "{target[0]}" in openstates/name_overrides.json, then re-run convert.py (after checking the roll call)'
    return 'none: a converter-made id with no Open States person (re-run convert.py)'


def who(ls):
    p = people[ls]
    return f"{ls}\t{p.get('name')}\t{p.get('role') or '?'} {p.get('district') or '?'}\tlast seen {seen.get(ls) or '?'}"


# The leads file: rewritten each run, keeping each people_id's decision.
COLS = ['people_id', 'record_name', 'record_seat', 'politician_id', 'member', 'kind', 'fix', 'decision']
# A lead leaves the file only when its record is linked: one no rule finds this run (a line of the old idmap.tsv, found
# once, before --write replaced it) is kept with the kind it had, so its votes cannot drop out of sight on a re-run.
decided = {}
if os.path.exists(LEADS):
    for r in csv.DictReader(open(LEADS), delimiter='\t'):
        if (r.get('decision') or '').strip(): decided[r['people_id']] = r['decision'].strip()
        ls = int(r['people_id']) if (r.get('people_id') or '').strip().isdigit() else None
        if ls in people and r.get('politician_id') in legs: lead(ls, r['politician_id'], r.get('kind') or 'a lead of an earlier run')
with open(LEADS, 'w', newline='') as fh:
    w = csv.writer(fh, delimiter='\t', lineterminator='\n'); w.writerow(COLS)
    for ls, (pid, kind) in sorted(leads.items()):
        p = people[ls]
        w.writerow([ls, p.get('name'), f"{p.get('role') or '?'} {p.get('district') or '?'}", pid, (roster.get(pid) or {}).get('full_name', ''),
                    kind, fix_for(ls, pid), decided.get(str(ls), '')])
open_leads = [(ls, pid, kind) for ls, (pid, kind) in sorted(leads.items()) if pid in linked and str(ls) not in decided]
if leads:
    print(f'{len(leads)} lead(s) written to {LEADS}. A lead is never a link: fix it in the map or the converter, then re-run with --write.')
if open_leads:
    print(f'{len(open_leads)} record(s) of a linked member have no line and no decision: the votes and sponsorships on them are NOT on file.')
    for ls, pid, kind in open_leads:
        print(f"  {legs[pid]['full_name']} ({legs[pid].get('office')})  <-  {who(ls)}   [{kind}]")
        print(f'      fix: {fix_for(ls, pid)}')
    print(f'  Fix each, or write why not in the decision column of {LEADS}.')

missing = [pid for pid in legs if pid not in linked and pid not in excused]
print(f'link check {ST}: {len(legs)} legislator(s) on the roster, {len([p for p in legs if p in linked])} linked, '
      f'{len([p for p in excused if p in legs and p not in linked])} excused, {len(missing)} NOT linked; {len(people)} dataset people read, '
      f'{len(want)} trusted map link(s)')
for pid, why in excused.items():
    if pid in legs and pid not in linked: print(f"  excused: {legs[pid]['full_name']}: {why}")
if not missing: sys.exit(1 if bad or conflicts or open_leads else 0)

free = [ls for ls in people if ls not in idmap]
print('NOT linked: these people have no votes or sponsorships on file until the map links one of their records.')
for pid in sorted(missing, key=lambda p: legs[p]['full_name']):
    r = legs[pid]; print(f"- {r['full_name']} ({r.get('office')})  {pid}")
    mine = [ls for ls, (lp, _) in leads.items() if lp == pid]
    for ls in mine: print(f'    lead: {who(ls)}\n      fix: {fix_for(ls, pid)}')
    if mine: continue
    words = {norm(w) for w in re.sub(r'[",.]', ' ', r['full_name']).split() if len(norm(w)) >= 3 and norm(w) not in SUFFIX}
    near = [ls for ls in free if words & {norm(w) for w in (people[ls].get('name') or '').split()}]
    for ls in sorted(near, key=lambda x: -seen.get(x, 0))[:6]: print(f'    shares a name word: {who(ls)}')
    for ls in sorted(ls for ls in people if ls in idmap and idmap[ls] != pid and words >= {norm(w) for w in (people[ls].get('name') or '').split() if len(norm(w)) >= 3}):
        print(f'    already linked to ANOTHER id {idmap[ls]} (a duplicate person row, or a wrong map row?): {who(ls)}')
    if not near: print('    no unlinked dataset person shares a name word (a changed surname? see the list below)')
left = sorted((ls for ls in free if seen.get(ls) == newest), key=lambda x: people[x].get('name') or '')
print(f'Unlinked dataset people of the newest session ({newest}), {len(left)}: one of them may be a person above under another name.')
for ls in left[:60]: print(f'    {who(ls)}')
print("Fix: check the person against the legislature's own member list, add their id to the map as `manual` in a migration "
      '(or a name override for convert.py), then re-run with --from-db --write. Or list a member with no record in --no-record with a reason.')
sys.exit(1)
