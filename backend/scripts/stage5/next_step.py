"""Which ONE step a Season 3 compass topic needs next, from Stage 0a to the last Stage 5 state. Read-only, no model.

  python3 -I scripts/stage5/next_step.py --topic <key> [--json]
  python3 -I scripts/stage5/next_step.py --all --json          (every Season 3 topic; the tracker runs this)
  python3 -I scripts/stage5/next_step.py --self-test           (its positive control; no database)

Why (2026-12-03): Chris wants every Season 3 topic moved by the same short prompt, with the topic as the only blank.
Until now a person read hand-offs to find a topic's step, and each session wrote the next session's prompt. This
reads what is on disk and in the draft season instead, and prints the step, where it runs, the command or card,
and where it will stop for the runner. Stage 5 states are picked by desk.py's own picker (imported, not copied).

What it reads, in this order; the first gap is the step:
  0. holds: the topic is not in Season 3; the tracker's notes.json lists it parked, cut or waiting, or holds an open
     decision for it; an old pilot or census trail with no `s3-prep-<key>/TRAIL.md` (which trail to continue is the
     runner's ruling, SKILL.md "Settings and commands");
  1. Stage 0a: `stage0a/diagnosis.md` and its `Path:` line (wording, source or census-first);
  2. wording path: stage0/census.md, stage1/FROZEN.md, stage2/drafts.md, stage3/results.md, stage4/README.md,
     stage4/apply-output.txt, and a draft-season pin made by Season 3 prep (newer than Season 2's, from 2026-10-01);
     source path: straight to the Stage 5 set-up with the current pin;
  3. Stage 5 set-up (STAGE5-NEW-TOPIC.md): roster.tsv, topic-profile.json with "set_up_ok", coder-config.json,
     coder-rulings.md, a state queue (`<stage5>/STATE-QUEUE.md`, or the older STATE-QUEUE-<key>.md), and the topic's
     lists on origin/master (desk.py LISTS: today scan_bills.py TOPICS["<key>"]);
  4. Stage 5 (desk.py's pick_state): a state written and not approved that no open list item holds (approve only,
     desk.py write --auto); federal first while no state is written; then the queue's first open state, skipping a
     state whose batch an open batch-held or fault item holds; then federal; then local, on its own pipeline.
It writes nothing. The tracker in progress.ts output goes to a temporary file, not to PROGRESS.md.

Exit 0: a step was printed (a hold is a step: the runner's ruling). Exit 2: it could not read what it needs.
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from _args import opt
from blocked import blocked_reason
import csv, glob, json, re, shutil, subprocess, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
BACKEND = os.path.dirname(os.path.dirname(HERE))
HOME_GH = os.path.expanduser('~/Documents/GitHub')
RESEARCH = os.environ.get('EV_RESEARCH_ROOT') or os.path.join(HOME_GH, '.planning', 'research')
NOTES = os.path.join(HOME_GH, '.planning', 's3-tracker', 'notes.json')
DESK_DIR = 'process-efficiency-2026-11'            # NEXT.md, the generic hand-offs, the older queue files
S3, S2 = '7b3a066c-815d-43b2-a6a0-6a3029778075', '86d893a1-c1a2-4bbf-b4e5-69ec43221194'
PREP_START = '2026-10-01'                          # a draft-season pin made on or after this is Season 3 prep's
SKILL = '.claude/skills/season-topic-prep'
USAGE = 'next_step.py --topic <key> [--json] | --all --json | --self-test'

# (step, file it writes, card to read, the stops SKILL.md lists for it)
WORDING = [
    ('Stage 0 census', 'stage0/census.md', f'{SKILL}/reference/stage0-census.md', 'each ruling the census raises'),
    ('Stage 1 frozen test set', 'stage1/FROZEN.md', f'{SKILL}/reference/stage1-2-test-set-and-drafts.md', 'judgment calls'),
    ('Stage 2 blind drafts', 'stage2/drafts.md', f'{SKILL}/reference/stage1-2-test-set-and-drafts.md', 'each open question in drafts.md'),
    ('Stage 3 seatability test', 'stage3/results.md', f'{SKILL}/reference/stage3-seatability.md', 'each ruling and dispute'),
    ('Stage 4 revision package', 'stage4/README.md', f'{SKILL}/STAGE4-RECIPE.md', 'yes #1 on the package'),
    ('Stage 4 apply', 'stage4/apply-output.txt', f'{SKILL}/STAGE4-RECIPE.md', 'the apply on production; the merge'),
]
SETUP = [('roster', 'roster.tsv'), ('profile', 'topic-profile.json'), ('coder config', 'coder-config.json'),
         ('coder rulings', 'coder-rulings.md')]
DESKTOP = 'desktop app (Monday connector, rulings asked in conversation, blind helper agents)'
TERMINAL = 'terminal, slim (Stage 5 rule 2026-12-03: never the desktop app)'


def sh(cmd, cwd=BACKEND, env=None):
    p = subprocess.run(cmd, shell=True, cwd=cwd, capture_output=True, text=True, env={**os.environ, **(env or {})})
    return p.returncode, (p.stdout + p.stderr).strip()


def db_json(sql):
    d = tempfile.mkdtemp(prefix='next-step-'); f = os.path.join(d, 'q.sql'); open(f, 'w').write(sql)
    try:
        rc, out = sh(f'npm run -s db:ro -- --file {f} --json')
        if rc: raise SystemExit(f'db:ro failed: {out[-300:]}')
        return json.loads(out[out.index('['):])
    finally: shutil.rmtree(d, ignore_errors=True)


def pins():
    """{topic_key: {rev3, id3, status3, date3, rev2, id2}} for every topic Season 2 or 3 asks."""
    rows = db_json(f"""
      select t.topic_key, s3r.revision as rev3, s3r.id::text as id3, s3r.status::text as status3,
             to_char(coalesce(s3r.approved_at, s3r.published_at, s3r.proposed_at), 'YYYY-MM-DD') as date3,
             s2r.revision as rev2, s2r.id::text as id2
        from inform.compass_topics t
        left join inform.season_questions q3 on q3.topic_id = t.id and q3.season_id = '{S3}'
        left join inform.compass_topic_revisions s3r on s3r.id = q3.topic_revision_id
        left join inform.season_questions q2 on q2.topic_id = t.id and q2.season_id = '{S2}'
        left join inform.compass_topic_revisions s2r on s2r.id = q2.topic_revision_id
       where q3.topic_id is not null or q2.topic_id is not null order by 1""")
    return {r['topic_key']: r for r in rows}


def outcome_ids(key):
    """Politician ids with a Season 3 outcome on the topic (a small table; filtered by topic)."""
    k = key.replace("'", "''")
    rows = db_json(f"""select tro.politician_id::text as id from inform.topic_research_outcomes tro
                         join inform.compass_topics t on t.id = tro.topic_id
                        where t.topic_key = '{k}' and tro.season_id = '{S3}'""")
    return {r['id'] for r in rows}


def read(p): return open(p).read() if os.path.exists(p) else ''


def old_trails(key, root):
    """Old pilot/census folders for this topic (SKILL.md: never a second trail). A folder matches on the whole key;
    an education topic also on its short name (`library` for education-library-books), as the pilots named them."""
    short = key.removeprefix('education-'); first = short.split('-')[0]
    names = {key} | ({short} | ({first} if first != 'school' else set()) if key.startswith('education-') else set())
    out = []
    for d in sorted(glob.glob(os.path.join(root, 's3-pilot-*')) + glob.glob(os.path.join(root, 's3-census-*'))):
        b = os.path.basename(d).removeprefix('s3-pilot-').removeprefix('s3-census-')
        bs = b.removeprefix('education-') if key.startswith('education-') else b
        if any(x == n or x.startswith(n + '-') for n in names for x in {b, bs}): out.append(os.path.basename(d))
    return out


def path_of(diagnosis):
    """'wording' | 'source' | 'census-first' | '' from diagnosis.md's `Path:` line (or a ruled `Path: … path` line)."""
    m = re.search(r'^\W*(?:P\d+\s*\W+\s*)?Path:\W*(wording|source|census-first)\b', diagnosis, re.I | re.M)
    return m.group(1).lower() if m else ''


def queue_file(key, stage5, root):
    for q in (os.path.join(stage5, 'STATE-QUEUE.md'), os.path.join(root, DESK_DIR, f'STATE-QUEUE-{key}.md')):
        if os.path.exists(q): return q
    return ''


def notes_holds(key, notes):
    """Lines that hold the topic: parked, cut or waiting in notes.json, or an open decision naming the topic."""
    out = []
    for o in notes.get('otherTopics', []):
        if key in [k.strip() for k in o.get('key', '').split(',')] and o.get('state') in ('parked', 'cut', 'waiting'):
            out.append(f"{o['state']}: {o.get('text', '')}")
    for d in notes.get('decisions', []):
        if d.get('topic') == key: out.append(f"decision for {d.get('who', 'the runner')}: {d.get('text', '')}")
    hold = notes.get('topicWork', {}).get(key, {}).get('nextHold')
    if hold: out.append(hold)
    return out


def progress(key, stage5):
    """{'MN': 'done', ...} from progress.ts, written to a temp file (read-only)."""
    from desk import tracker_status
    d = tempfile.mkdtemp(prefix='next-step-')
    try:
        rc, out = sh(f'npx tsx --env-file=.env scripts/stage5/progress.ts --topic {key} --roster {stage5}/roster.tsv '
                     f'--batches {stage5}/batches --ds {stage5}/legiscan/ds --out {d}/PROGRESS.md', env={'ADMIN_INGEST_TOKEN': 'placeholder'})
        st = tracker_status(out)
        if rc or not st: raise SystemExit(f'progress.ts gave no table for {key} (exit {rc}): {out[-300:]}')
        return st
    finally: shutil.rmtree(d, ignore_errors=True)


def federal_open(stage5, have):
    """Sitting federal people on the roster (sitting or both, not leaving) with no Season 3 outcome."""
    rows = csv.DictReader(open(os.path.join(stage5, 'roster.tsv')), delimiter='\t')
    return sum(1 for r in rows if r.get('level') == 'federal' and r.get('scope') in ('sitting', 'both')
               and r.get('leaving') != 'yes' and r['politician_id'] not in have)


def gather(key, pin, notes, root=RESEARCH, live=True):
    """Every fact decide() needs, from disk (and, with live=True, the database and progress.ts)."""
    R = os.path.join(root, f's3-prep-{key}'); S = os.path.join(R, 'stage5')
    f = {'key': key, 'pin': pin, 'holds': notes_holds(key, notes), 'blocked': blocked_reason(key, R), 'research': R, 'stage5': S,
         'exists': os.path.isdir(R), 'trails': old_trails(key, root), 'trail_ruled': os.path.exists(os.path.join(R, 'TRAIL.md')),
         'files': {rel for _, rel, _, _ in WORDING if os.path.exists(os.path.join(R, rel))},
         'diagnosis': os.path.exists(os.path.join(R, 'stage0a', 'diagnosis.md')),
         'rows': os.path.exists(os.path.join(R, 'stage0a', 'rows.tsv')),
         'path': path_of(read(os.path.join(R, 'stage0a', 'diagnosis.md'))),
         'setup': {name: os.path.exists(os.path.join(S, rel)) for name, rel in SETUP}, 'queue': queue_file(key, S, root)}
    prof = json.loads(read(os.path.join(S, 'topic-profile.json')) or '{}')
    f['setup']['set-up lint passed (profile "set_up_ok": stage5_init.py lint)'] = bool(prof.get('set_up_ok'))
    f['setup']['state queue'] = bool(f['queue'])
    from desk import held_units
    import waiting
    try: f['held'] = held_units(R)   # a list that does not read already blocks the topic (blocked_reason)
    except waiting.BadList: f['held'] = {}
    if live:   # desk.py start refuses a topic whose lists are not on origin/master (PR #1749); report it here first
        from desk import missing_lists
        for gap in missing_lists(key, lambda path: sh(f'git show origin/master:{path}', os.path.dirname(BACKEND))):
            f['setup'][gap] = False
    f['status'], f['federal_open'], f['rows_q'] = {}, None, []
    if live and all(f['setup'].values()):
        from desk import queue_rows
        f['status'] = progress(key, S)
        f['federal_open'] = federal_open(S, outcome_ids(key))
        f['rows_q'] = queue_rows(read(f['queue']))
    return f


def step(f, name, where, command, stops, why):
    return {'topic': f['key'], 'step': name, 'where': where, 'command': command, 'stops': stops, 'why': why}


def prep_pin(pin):
    """The draft season pins a revision Season 3 prep made (not Season 2's, not a pre-season clarifying fix)."""
    return bool(pin and pin.get('id3') and pin.get('id3') != pin.get('id2') and (pin.get('date3') or '') >= PREP_START)


def decide(f):
    k, R, S, pin = f['key'], f['research'], f['stage5'], f['pin']
    card = lambda c: f'/season-topic-prep {k}, then read {c} (the skill card names it for this stage)'
    if not pin or not pin.get('id3'):
        return step(f, 'HOLD', 'nothing runs', '', 'none', 'not in Season 3 (no draft-season pin)')
    if f.get('blocked') and f['blocked'][0]:   # a question only the runner can answer waits on the list (spec 2026-12-12 §8): searching goes on in session B
        return step(f, 'SKIP', 'nothing runs', '', 'your answer', f['blocked'][1])
    if f['holds']:
        return step(f, 'HOLD', 'nothing runs', '', 'your ruling', '; '.join(f['holds']))
    if f['trails'] and not f['trail_ruled']:
        return step(f, 'HOLD', 'nothing runs', '', 'your ruling',
                    f"old trail(s) {', '.join(f['trails'])}: rule which to continue, then write {R}/TRAIL.md "
                    f"(draft pin {'IS' if prep_pin(pin) else 'is not'} a Season 3 prep revision)")
    if not f['trails'] or f['diagnosis']:   # the s3-prep trail (or a ruled trail that continues in it): read its stage files
        if not f['diagnosis']:
            return step(f, 'Stage 0a audit', DESKTOP, card(f'{SKILL}/reference/stage0a-audit.md'),
                        'the path ruling when the table does not decide; a split or merge',
                        'no stage0a/diagnosis.md' + (' (rows.tsv exists: resume)' if f['rows'] else ''))
        if not f['path']:
            return step(f, 'Stage 0a path', DESKTOP, card(f'{SKILL}/reference/stage0a-audit.md'), 'the path ruling',
                        'diagnosis.md has no `Path: wording | source | census-first` line')
        if f['path'] == 'census-first':
            if 'stage0/census.md' not in f['files']:
                w = WORDING[0]; return step(f, w[0], DESKTOP, card(w[2]), w[3], 'path census-first; no stage0/census.md')
            return step(f, 'Stage 0a re-measure', DESKTOP, card(f'{SKILL}/reference/stage0a-audit.md'), 'the path ruling',
                        'census done: re-measure, then set the Path line to wording or source')
        if f['path'] == 'wording':
            for name, rel, c, stops in WORDING:
                if rel not in f['files']: return step(f, name, DESKTOP, card(c), stops, f'path wording; no {rel}')
            if not prep_pin(pin):
                return step(f, 'Stage 4 apply', DESKTOP, card(f'{SKILL}/STAGE4-RECIPE.md'), 'the apply; the merge',
                            'apply-output.txt exists but the draft season does not pin a Season 3 prep revision')
    elif not prep_pin(pin):
        return step(f, 'continue the old trail', DESKTOP, f'read {R}/TRAIL.md, then /season-topic-prep {k}', 'as the trail says',
                    'trail ruled; its revision is not pinned yet')
    missing = [n for n, ok in f['setup'].items() if not ok]
    if missing:
        return step(f, 'Stage 5 set-up', DESKTOP,
                    f'python3 -I scripts/stage5/stage5_init.py --topic {k}, then {SKILL}/STAGE5-NEW-TOPIC.md',
                    'none: stage5_init.py lint writes set_up_ok', 'missing: ' + ', '.join(missing))
    from desk import pick_state
    st, P = f['status'], f'{S}/topic-profile.json'
    row, why = pick_state(f['rows_q'], st, f.get('held') or {})
    if row and st.get(row[2].upper()) == 'to approve':   # written, no open item holds it (spec 2026-12-12 §5.1)
        return step(f, f'Stage 5 approve {row[1] or row[2].upper()} ({row[2]})', TERMINAL,
                    f'python3 -I scripts/stage5/desk.py write --profile {P} --state {row[2]} --auto',
                    'none: it approves only; a held batch goes on the list', why)
    fed = f['federal_open'] or 0
    federal = step(f, 'Stage 5 federal', TERMINAL,
                   f'python3 -I scripts/stage5/run_setup.py --profile {P} --unit federal; then run_state.py --unit federal (STAGE5-RUN-CARD.md)',
                   'executive officials and "Candidate for U.S. Senate" seats; the early check; the write',
                   f'{fed} sitting federal people have no Season 3 outcome')
    if fed and not any(s in ('done', 'part') for s in st.values()):
        return federal   # a new topic's early check needs federal first
    if row:
        nxt = os.path.join(RESEARCH, DESK_DIR, 'NEXT.md')
        cmd = f'python3 -I scripts/stage5/desk.py slim --profile {P} --queue {f["queue"]} --next {nxt}'
        s = step(f, f'Stage 5 {row[1]} ({row[2]})', TERMINAL, cmd + '   (prints the two terminal lines; run them)',
                 'none: the desk writes and approves with desk.py write --auto; what waits on you goes on the list (npm run waiting)', why)
        if fed: s['also'] = f'federal: {fed} sitting people owed'
        return s
    if fed: federal['also'] = why; return federal
    left = [r for r in f['rows_q'] if r[3] and st.get(r[2].upper()) in ('not started', 'part')]
    if left:
        return step(f, 'HOLD', 'nothing runs', '', 'your ruling', why + '; state level otherwise done, local owed (local pipeline)')
    return step(f, 'local', 'local pipeline (tracker "local" section)', '', 'as that pipeline says',
                'federal and every queued state done; local research runs city by city, not by this prompt')


def show(s):
    if s['step'] == 'SKIP': return f"skip {s['topic']}: {s['why']}"
    L = [f"Next for {s['topic']}: {s['step']}.", f"Because: {s['why']}.", f"Runs in: {s['where']}."]
    if s['command']: L.append(f"Command or card: {s['command']}")
    L.append(f"Stops for you: {s['stops']}.")
    if s.get('also'): L.append(f"Also owed: {s['also']}.")
    return '\n'.join(L)


def self_test():
    """Positive control: a fake topic folder walks every stage; removing any one file must report that file's stage."""
    root = tempfile.mkdtemp(prefix='next-step-test-'); fails = []
    key = 'zz-test-topic'; R = os.path.join(root, f's3-prep-{key}'); S = os.path.join(R, 'stage5')
    pin = {'id3': 'b', 'id2': 'a', 'date3': '2026-11-01'}
    def touch(rel, text=''):
        p = os.path.join(R, rel); os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'w').write(text)
    def expect(want, **over):
        f = gather(key, over.get('pin', pin), over.get('notes', {}), root=root, live=False)
        f.update({'status': {'AA': 'not started'}, 'federal_open': over.get('fed', 0), 'rows_q': [('1', 'Alpha', 'aa', False)]})
        got = decide(f)['step']
        if not got.startswith(want): fails.append(f'{over.get("label", want)}: wanted {want!r}, got {got!r}')
    for k, d, want in (('ai-regulation', 's3-census-education-ai', False), ('education-ai', 's3-census-education-ai', True),
                       ('homelessness-response', 's3-pilot-homelessness-stage1', False), ('homelessness', 's3-pilot-homelessness-stage1', True),
                       ('education-library-books', 's3-pilot-library-stage2', True), ('education-school-police', 's3-census-education-school-budget', False)):
        os.makedirs(os.path.join(root, d), exist_ok=True)
        if (d in old_trails(k, root)) != want: fails.append(f'trail match {k} ~ {d}: wanted {want}')
        os.rmdir(os.path.join(root, d))
    try:
        expect('Stage 0a audit', label='empty folder')
        touch('stage0a/diagnosis.md', '# x\n'); expect('Stage 0a path', label='no Path line')
        touch('stage0a/diagnosis.md', 'Path: wording\n')
        for name, rel, _, _ in WORDING:
            expect(name, label=f'before {rel}'); touch(rel)
        expect('Stage 4 apply', pin={'id3': 'a', 'id2': 'a', 'date3': '2026-08-01'}, label='files done, no prep pin')
        expect('Stage 4 apply', pin={'id3': 'b', 'id2': 'a', 'date3': '2026-08-29'}, label='a pre-season fix is not a prep pin')
        expect('Stage 5 set-up', label='no stage5')
        for _, rel in SETUP: touch(f'stage5/{rel}', '{"set_up_ok": "test"}' if rel.endswith('profile.json') else 'politician_id\n')
        expect('Stage 5 set-up', label='no queue')
        touch('stage5/STATE-QUEUE.md', '| 1 | Alpha | aa | x | y |\n')
        expect('Stage 5 Alpha', label='set up, a state open')
        expect('Stage 5 federal', fed=5, label='federal first')
        expect('HOLD', notes={'decisions': [{'topic': key, 'text': 'q'}]}, label='open decision')
        expect('HOLD', pin={}, label='not in Season 3')
        for _, rel, _, _ in WORDING:   # each wording file removed alone must be reported
            p = os.path.join(R, rel); keep = read(p); os.remove(p)
            expect(next(n for n, r, _, _ in WORDING if r == rel), label=f'{rel} removed'); touch(rel, keep)
        touch('stage0a/diagnosis.md', 'Path: source\n'); os.remove(os.path.join(R, 'stage1/FROZEN.md'))
        expect('Stage 5 Alpha', label='source path skips 1-4')
        os.makedirs(os.path.join(root, f's3-pilot-{key}-stage2')); expect('HOLD', label='old trail, no TRAIL.md')
    finally: shutil.rmtree(root, ignore_errors=True)
    print('\n'.join(fails) if fails else 'self-test: all checks pass')
    sys.exit(1 if fails else 0)


def main():
    if '--self-test' in sys.argv: self_test()
    notes = json.loads(read(NOTES) or '{}'); P = pins()
    if '--all' in sys.argv:
        keys = [k for k, p in P.items() if p.get('id3')]
    else:
        keys = [opt('--topic', required=True, usage=USAGE)]
        if keys[0] not in P: raise SystemExit(f'unknown topic {keys[0]!r}')
    out = [decide(gather(k, P.get(k), notes)) for k in keys]
    print(json.dumps(out if '--all' in sys.argv else out[0], indent=1) if '--json' in sys.argv else '\n\n'.join(show(s) for s in out))


if __name__ == '__main__':
    main()
