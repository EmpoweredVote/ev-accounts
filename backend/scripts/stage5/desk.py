"""The desk's start-up and close-out, each as ONE command. Read-only apart from what the desk already did by hand.

  python3 -I scripts/stage5/desk.py start --profile <topic-profile.json> [--queue <STATE-QUEUE-<topic>.md>] [--state xx]
  python3 -I scripts/stage5/desk.py write --profile <topic-profile.json> --state xx [--batch xx-01] (--yes "<runner's words>" | --auto)
                                          [--approve-yes "<runner's words>"] [--editor-id <uuid>] [--print]
  python3 -I scripts/stage5/desk.py close --profile <topic-profile.json> --state xx [--batch xx-01] [--session <desk .jsonl>] [--release]
  python3 -I scripts/stage5/desk.py slim  --profile <topic-profile.json> --queue <STATE-QUEUE-<topic>.md> --next <NEXT.md> [--name <worktree name>]

Why (2026-11-19): the desk is the one session left in the desktop app. It starts at about 135,000 tokens before it
reads a word and re-reads all of that on every step: Kansas's desk took 63 steps and cost 0.97M units, of which
about 0.85M was that re-reading (Maryland 1.13M, Colorado 0.98M: 8 to 13% of a state). About ten of those steps
were the start-up and ten the close-out, each a small command the hand-off lists. One command each is one step each.

start   does, in order, and prints one short report:
  1. fetches, and fast-forwards this worktree to origin/master when it is behind and clean (never a merge);
  2. links backend/.env to the main checkout's when it is missing (never reads it) and runs `npm ci` when
     backend/node_modules is missing;
  3. runs the tracker (progress.ts) and picks the state: --state, or the first row of --queue not marked 🛑 that the
     tracker shows as `not started` or `part`. A state shown `to approve` comes first (below);
  4. decides the step from what is on disk and on origin/master: a lease someone holds (stop), no reader yet
     (reader session), or the desk;
  5. for the desk only: checks that the topic's own lists are on origin/master (LISTS below; voting-rights Minnesota,
     2026-12-03: the bill-scan list sat on an unmerged branch and leg A stopped to patch scan_bills.py), then takes the
     steward lease (`--if-held fail`, never a takeover) and makes the desk card.
  A state with an open batch-held item, or a fault that blocks a batch, is skipped (`skip <xx>: waits on <id>`); a
  state written and not approved with no such item comes first (no lease, no card).
  Exit 0: desk, card made, the last line names it. Exit 3: this is a reader session, the last line says so.
  Exit 7: approve only; the last line is the `desk.py write --auto` command that approves the written batch (7, not
  5: 5 is the write tools' STAGE5_NO_DB_WRITE refusal, 6 write-batch.sh's unreadable hold file).
  Exit 2: stop and tell the runner what the report says. It never asks which state, and never takes a held lease.

write   the write stop, as one command (2026-11-21: 18 to 24 desk steps and 0.37M to 0.52M units in four states, most of
  them the desk finding the commands, the editor id and the file names again). 🔴 It writes the database, so it acts
  on one of two things, and says which:
    --yes "<words>"   the runner's own answer to this batch's preview, word for word; or
    --auto            no person's yes: a DRAFT-season batch, on auto_yes.py's check sets (stance-skills project 2,
                      replacing the retired per-state flag; it and --approve are refused, exit 2).
  It runs write-batch.sh apply, the verifier with --apply (and --yes "<words>", or under --auto the batch-write log
  as --auto <log>: the verifier refuses a draft-season --apply without one), and the read-back, and then checks the read-back against
  what the write wrote (auto_yes.approve_ok). It adds the WRITTEN lines to PREVIEW.md. With --approve-yes "<words>"
  (the runner's separate yes to approve), or under --auto, it goes on only when that check holds: approve-batch.ts,
  the read-back again, and the APPROVED line. Passed alone on a written batch, --approve-yes or --auto approves only.
  Under --auto the order is: `auto_yes.py check batch-write`, then verify_log on its log immediately before the
  write (a file changed since the check, or the switch process.draft-writes-free turned off, refuses), the write
  steps, `auto_yes.py check batch-approve`, verify_log again immediately before approve-batch.ts, which gets
  `--auto <its log>` (it verifies the log again, and the editor id against EV_AUTO_EDITOR_ID) and
  `--skip "<name>"` for each name in <batch>/approve-skip.txt (the own-words seats that check found listed), then the
  read-back. PREVIEW.md says `- WRITTEN (auto: batch-write <sha256 of the log>)` and `- APPROVED (auto: batch-approve
  <sha256>)`. When a check fails (its exit 1) or gives no verdict (2), verify_log refuses, or the read-back does not
  match, it writes nothing further, prints a `batch-held:` line with the failed conditions, files a `batch-held`
  item on the topic's list (waiting.py, `blocks: batch`, id batch-held.<topic>.<xx>.<batch>), and exits 4; a later
  --auto run that approves the batch closes that item and the batch's open fault items. A write, verify, read-back or approve COMMAND that fails under
  --auto files a `fault` item (`blocks: batch`, id fault.<topic>.<xx>.<batch>-<step>) saying the batch may be written
  but not verified or approved, then exits 2 as before. After the approval and its read-back, each review row the
  automatic approval left pending becomes a `row-held` item (`blocks: none`, the person's id, the reason; spec §5.2):
  an own-words seat it skipped (approve.txt SKIP), a row the verifier sent back for more research
  (publish-report.json), a row approve-batch.ts refused (approve.txt FAIL: Chris answers with --hand-checked or
  --unverifiable-blank), or a queued row neither file explains; pending rows the read-back counts beyond those are
  one item with no person. People are listed by politician id, never by name. A batch-held item carries only the
  failed conditions' names and the local file with the detail; a fault item the step, its exit and its output file.
  Every name of the batch's politicians.json and politicians-before-held.json in an item's text becomes the id and
  joins `people`; a text that still holds a batch name (those two, research.csv) or a "Surname, I." form is not
  filed (`NOT filed: text may name a person`).
  Filing or closing an item never changes the exit: a failure there prints `NOT filed` / `NOT closed`.
  The editor id is --editor-id, else the profile's "editor_id" for a person's yes and its "auto_editor_id" (the
  automatic writer's own editor row) under --auto; under --auto a missing one is exit 2 before anything runs, and
  "editor_id" is never used. --print shows the commands and runs nothing.
  Exit 0: done as far as asked. Exit 4: a condition does not hold; each is printed; ask the runner (under --auto: the
  batch is held). Exit 2: a command failed, or no yes was given. It refuses in a slim session (STAGE5_NO_DB_WRITE),
  as every write tool does.

slim    prints the two commands that start the desk in a TERMINAL instead of the desktop app: a fresh worktree, then a
  slim interactive session (no connectors, no skills, the five tools the desk uses). A desktop session starts at about
  135,000 tokens and the desk re-reads them on each of its 60 to 79 steps (about 1.5M units a state, eight states); a
  slim one starts at about 9,000 (measured 2026-12-03). It starts nothing itself: the runner runs the commands, and
  answers in that terminal. Ruling 2026-12-03: the desk runs only this way, with the size guard
  (research-cost/context_cap_hook.py: warn at 150,000, end the turn at 200,000) wired by --settings on this command
  line alone. --safe-mode would switch that hook off, so the line uses --setting-sources "" instead: no user or project
  settings or hooks, CLAUDE.md kept (2,500 tokens more).

close   after leg B ended `DONE B`: runs close_state.py with every leg's transcripts and this desk's own, then
  gathers what the final report needs into `<stage5>/<xx>/desk/DESK-REPORT.md` and prints it: the written counts,
  every question and the runner's answer, each line a leg logged as off its card, the record script's line, the
  step 9 repair, the desk check, the measures, anything still marked `__`, the commits not on origin/master, and the
  tracker's first lines. --release gives the lease back as the last act. It opens no pull request and writes
  nothing to the database: those stay the desk's own acts, on the runner's word.
  Exit 0: report written. Exit 2: leg B has not ended, or close_state.py failed (its output is shown).
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from _args import opt
import _door
import auto_yes, stale_text, waiting
import glob, json, re, shlex, subprocess

USAGE = ('desk.py start --profile <json> [--queue <md>] [--state xx] | write --profile <json> --state xx (--yes "<words>" [--approve-yes "<words>"] | --approve-yes "<words>" | --auto) '
         '| close --profile <json> --state xx [--batch xx-01] [--session <jsonl>] [--release] | slim --profile <json> --queue <md> --next <NEXT.md>')
HERE = os.path.dirname(os.path.abspath(__file__))
BACKEND = os.path.dirname(os.path.dirname(HERE))
ROOT = os.path.dirname(BACKEND)
OPEN = ('not started', 'part')


def sh(cmd, cwd=BACKEND, env=None):
    p = subprocess.run(cmd, shell=True, cwd=cwd, capture_output=True, text=True, env={**os.environ, **(env or {})})
    return p.returncode, (p.stdout + p.stderr).strip()


def read(path): return open(path).read() if os.path.exists(path) else ''


def tracker_status(text):
    """{'KS': 'done', ...} from progress.ts's table. Empty when the tracker gave no table (no verdict)."""
    out = {}
    for line in text.splitlines():
        c = [x.strip() for x in line.split('|')]
        if len(c) > 3 and re.fullmatch(r'[A-Z]{2}', c[1]) and c[2] in ('done', 'to approve', 'part', 'not started', 'no roster'): out[c[1]] = c[2]
    return out


def queue_rows(text):
    """[(order, State, xx, stopped)] from the queue's table, in its order. A row whose first cell is 🛑 is stopped."""
    rows = []
    for line in text.splitlines():
        c = [x.strip() for x in line.split('|')]
        if len(c) > 4 and re.fullmatch(r'[a-z]{2}', c[3]) and (c[1].isdigit() or '🛑' in c[1]): rows.append((c[1], c[2], c[3], '🛑' in c[1]))
    return rows


def held_units(research):
    """{xx: item id} of the topic's OPEN list items that hold a batch: kind batch-held, or a fault that blocks a batch
    (spec 2026-12-12 §5.1). No list is no holds; a list that does not read raises waiting.BadList."""
    out = {}
    for i in waiting.open_items(research):
        if i.get('unit') and (i.get('kind') == 'batch-held' or (i.get('kind') == 'fault' and i.get('blocks') == 'batch')):
            out.setdefault(str(i['unit']).lower(), i['id'])
    return out


def pick_state(rows, status, held=None):
    """(state row or None, why). The runner orders the queue; a session never does. A state with an open item that holds
    its batch (held_units) is skipped, `skip <xx>: waits on <id>`, and the next one taken (spec 2026-12-12 §5.1). A
    written state with no such item comes first: it is offered for `desk.py write --auto`, which approves only."""
    held, skips = held or {}, []
    skip = lambda xx: skips.append(f'skip {xx}: waits on {held[xx]}')
    said = lambda why: '; '.join(skips + [why])
    for XX in sorted(x for x, s in status.items() if s == 'to approve'):
        xx = XX.lower()
        if xx in held: skip(xx); continue
        row = next((r for r in rows if r[2] == xx), ('', '', xx, False))
        return row, said(f'tracker: {XX} to approve, no open item holds it: approve only (desk.py write --state {xx} --auto)')
    for r in rows:
        if not r[3] and status.get(r[2].upper()) in OPEN:
            if r[2] in held: skip(r[2]); continue
            return r, said(f'tracker: {r[2].upper()} {status[r[2].upper()]}; first open row of the queue')
    left = [f'{r[1]} ({r[0]})' for r in rows if r[3] and status.get(r[2].upper()) in OPEN]
    return None, said('no open state in the queue is free to start' + (f": {', '.join(left)} each wait on the runner (see the queue file)" if left else ''))


def reader_proof(S, xx):
    """The state's READER-PROVED.md: this topic's own first, else one under any other topic's stage5 folder beside it.
    A reader is per state, not per topic (voting-rights Maine, 2026-12-03: proved under gun-policy). '' when none."""
    own = os.path.join(S, xx, 'READER-PROVED.md')
    if os.path.exists(own): return own
    return next(iter(sorted(glob.glob(os.path.join(os.path.dirname(os.path.dirname(S)), '*', 'stage5', xx, 'READER-PROVED.md')))), '')


def decide_step(f):
    """'desk' | 'reader' | 'stop', and why. f: lease (the holder's line or ''), legiscan (LegiScan folders on disk),
    openstates (Open States folders on disk), profile, proved, reader (the three marks of a merged, proved reader)."""
    if f['lease']: return 'stop', f"someone holds the lease: {f['lease']}. Tell the runner; do not take the next state instead"
    if f['legiscan'] and not f['openstates']: return 'desk', 'LegiScan data on disk'
    missing = [n for n, ok in (('legislature profile on origin/master', f['profile']), ('READER-PROVED.md', f['proved']), ('its reader in stateRollCallEvidence.ts', f['reader'])) if not ok]
    if missing: return 'reader', 'no reader yet: missing ' + ', '.join(missing)
    return 'desk', 'reader merged and proved' + ('' if f['openstates'] else '; no data folders linked yet (leg A converts)')


# Each list a Stage 5 run needs per topic: (file on origin/master, the text that holds this topic's entry, what it is).
LISTS = [('backend/scripts/stage5/scan_bills.py', 'TOPICS["{topic}"]', 'the bill scan keyword list (scan_bills.py TOPICS)')]


def missing_lists(topic, show):
    """The topic's lists that origin/master lacks. `show(path)` returns (rc, text) of a file at origin/master."""
    out = []
    for path, key, what in LISTS:
        rc, text = show(path)
        if rc or key.format(topic=topic) not in text: out.append(f'{what}: no {key.format(topic=topic)} in origin/master:{path}')
    return out


def start():
    prof = json.load(open(opt('--profile', required=True, usage=USAGE))); S, topic = prof['stage5'], prof['topic_key']
    L, stop = [], lambda why: (print('\n'.join(L + [f'STOP: {why}'])), sys.exit(2))
    if os.environ.get('CLAUDE_CODE_ENTRYPOINT') == 'claude-desktop':   # ruling 2026-12-03: the desk runs in a terminal
        stop(f"this is a desktop-app session; the desk runs in a terminal. Print its two start lines with:\n"
             f"  python3 -I scripts/stage5/desk.py slim --profile {opt('--profile')} --queue <STATE-QUEUE-{topic}.md> --next <NEXT.md>")
    rc, _ = sh('git fetch -q origin', ROOT)
    if rc: stop('git fetch failed')
    behind, dirty = int(sh('git rev-list --count HEAD..origin/master', ROOT)[1] or 0), bool(sh('git status --porcelain', ROOT)[1])
    if behind and not dirty:
        rc, out = sh('git merge --ff-only -q origin/master', ROOT)
        L.append(f'git: was {behind} behind origin/master; ' + ('fast-forwarded' if not rc else f'NOT fast-forwarded ({out[-120:]})'))
    else: L.append(f"git: {behind} behind origin/master{', uncommitted changes here (a desk starts in a fresh worktree)' if dirty else ''}")
    env = os.path.join(BACKEND, '.env')
    if not os.path.lexists(env):
        main = sh('git worktree list --porcelain', ROOT)[1].split('\n')[0].replace('worktree ', '')
        src = os.path.join(main, 'backend', '.env')
        if not os.path.exists(src): stop(f'no backend/.env here and none in the main checkout ({main})')
        os.symlink(src, env); L.append('.env: linked to the main checkout (not read)')
    if not os.path.isdir(os.path.join(BACKEND, 'node_modules')):
        rc, out = sh('npm ci --silent')
        if rc: stop(f'npm ci failed: {out[-300:]}')
        L.append('node_modules: installed (npm ci)')
    need = [f for f in ('scripts/stage5/auto_yes.py', 'scripts/stage5/progress.ts', 'scripts/stage5/leg.py') if not os.path.exists(os.path.join(BACKEND, f))]
    if need: stop(f"this checkout lacks {', '.join(need)}")
    rc, out = sh(f'npx tsx --env-file=.env scripts/stage5/progress.ts --topic {topic} --roster {S}/roster.tsv --batches {S}/batches --ds {S}/legiscan/ds --out {S}/PROGRESS.md', env={'ADMIN_INGEST_TOKEN': 'placeholder'})
    status = tracker_status(out)
    if rc or not status: stop(f'the tracker gave no table (exit {rc}): {out[-300:]}')
    L.append(next((l for l in out.splitlines() if l.startswith('**')), 'tracker: no summary line'))
    xx, qfile = (opt('--state') or '').lower(), opt('--queue')
    rows = queue_rows(read(qfile)) if qfile else []
    if xx: row, why = next((r for r in rows if r[2] == xx), ('', '', xx, False)), f'named by --state; tracker: {status.get(xx.upper(), "not on the roster")}'
    else:
        if not rows: stop(f'no queue to read ({qfile or "--queue not given"}): the topic is not set up for this flow, or name the state with --state')
        try: held = held_units(research_of(prof, S))
        except waiting.BadList as e: stop(f"the topic's list does not read: {e}")
        row, why = pick_state(rows, status, held)
        if not row: stop(why)
    xx = row[2]; XX = xx.upper()
    if status.get(XX) == 'to approve':
        print('\n'.join(L + [f'Next for {topic}: {XX}. Step: approve only. Because: {why}.',
                              f'APPROVE ONLY: python3 -I scripts/stage5/desk.py write --profile {opt("--profile")} --state {xx} --auto']))
        sys.exit(7)
    pf = os.path.join(BACKEND, 'data', 'legislatures', f'{xx}.json')
    name = row[1] or (json.load(open(pf)).get('name') if os.path.exists(pf) else '') or XX
    ds = [r['name'] for r in _door.held(XX, f'{S}/legiscan/ds', or_none=True)] if os.path.lexists(f'{S}/legiscan/ds') else []   # by the list: nothing is brought back here
    conv = [int(n.split('-')[1]) >= _door.MADE_UP for n in ds]
    who = sh('npm run steward --silent -- who')[1]
    proof = reader_proof(S, xx)
    f = {'lease': next((' '.join(l.split()) for l in who.splitlines() if re.search(rf'\bstate:{xx}\b', l)), ''),
         'openstates': any(conv), 'legiscan': not all(conv),
         'profile': not sh(f'git cat-file -e origin/master:backend/data/legislatures/{xx}.json', ROOT)[0], 'proved': bool(proof),
         'reader': name in read(os.path.join(BACKEND, 'src', 'lib', 'stateRollCallEvidence.ts'))}
    step, because = decide_step(f)
    L.append(f'data on disk: {len(ds)} folder(s) for {XX}' + (' (Open States)' if f['openstates'] else ' (LegiScan)' if f['legiscan'] else ''))
    line = f'Next for {topic}: {name}. Step: {step}. Because: {why}; {because}.'
    if step == 'stop': print('\n'.join(L + [line])); sys.exit(2)
    if step == 'reader': print('\n'.join(L + [line, f'READER SESSION for {name} ({xx}): follow the reader hand-off. No lease taken, no card made.'])); sys.exit(3)
    gaps = missing_lists(topic, lambda path: sh(f'git show origin/master:{path}', ROOT))
    if gaps: stop('the topic\'s lists are not on origin/master, so leg A would stop to add them: ' + '; '.join(gaps) +
                  '. Merge the branch that adds them (or add them in a pull request) first. No lease taken.')
    rc, out = sh(f'npm run steward --silent -- claim state:{xx} --label "{prof["label"]} {name} desk" --if-held fail')
    if rc: stop(f'the lease on state:{xx} was not taken: {out[-300:]}')
    L.append(f'lease: state:{xx} taken')
    rc, out = sh(f'python3 -I scripts/stage5/session_card.py desk --profile {opt("--profile")} --state {xx} --state-name "{name}"')
    if rc: stop(f'session_card.py failed: {out[-300:]}')
    if f['proved']: L.append(f'reader proof: {proof} (read it: it is what the reader session proved)')
    print('\n'.join(L + [line, f'DESK for {name} ({xx}): read {S}/{xx}/CARD-DESK.md and follow it. It is all you read.']))


def own_transcript():
    """This desk session's transcript: the newest .jsonl of the project folder Claude Code keeps for this worktree."""
    slug = re.sub(r'[^A-Za-z0-9]', '-', ROOT)
    files = sorted((f for root in ('~/.claude/projects', '~/.claude-ev/projects')
                    for f in glob.glob(os.path.expanduser(f'{root}/{slug}/*.jsonl'))), key=os.path.getmtime)
    return files[-1] if files else ''


def digest(S, xx, batch):
    """The facts the desk's final report needs, as markdown lines. Every part says so when its file is absent."""
    D, B = f'{S}/{xx}/desk', f'{S}/write/{batch}'
    part = lambda title, lines: [f'\n## {title}\n'] + (lines or ['- nothing on file'])
    pv = read(f'{B}/PREVIEW.md'); L = [f'# {xx} · desk report facts ({batch})']
    L += part('Written and approved (the preview, from "WRITTEN" on)', pv[pv.index('WRITTEN'):].splitlines()[:14] if 'WRITTEN' in pv else ['- 🔴 PREVIEW.md has no "WRITTEN" part: was the batch written?'])
    stops = []
    for q in sorted(glob.glob(f'{D}/QUESTION-*.md')):
        a = q.replace('QUESTION-', 'ANSWER-'); first = next((l.strip() for l in read(q).splitlines() if l.strip()), '')
        stops.append(f"- `{os.path.basename(q)}`: {first[:200]} → answer: {(read(a).strip() or 'NO ANSWER FILE')[:200]!r}")
    L += part('Questions and the runner\'s answers', stops)
    off = [f'- {leg}: {l[2:300] if l.startswith("- ") else l[:300]}' for leg in ('A', 'B') for l in read(f'{D}/LOG-{leg}.md').splitlines()
           if re.search(r'NOT ON CARD|unlisted|REFUSED|FAILED|\bSTOP\b', l)]
    L += part('Lines a leg logged as off its card, refused or failed', off)
    rec = [f'- {l.strip()[:300]}' for l in read(f'{S}/{xx}/run/step-1.log').splitlines() if not l.lstrip().startswith('$') and re.search(r'standing check|script code|one reason|bill table|refused', l, re.I)][-6:]
    L += part('Record script (run/step-1.log)', rec)
    late = [f'- {l[2:300]}' for l in read(f'{D}/LOG-B.md').splitlines() if 'affected' in l]
    L += part('Late bills (`affected`)', late)
    for title, f in (('Step 9 repair', f'{B}/step9-repair.json'), ('Desk check', f'{B}/desk-check.json')):
        L += part(title, [f'- `{read(f).strip()[:600]}`'] if os.path.exists(f) else [])
    votes = [f'- {l[2:300]}' for l in read(f'{D}/LOG-B.md').splitlines() if re.search(r'unmapped|no.line|cross-check|\b403\b|\b429\b', l)][-5:]
    L += part('Votes: cross-check, unmapped, no line, blocked pages', votes)
    ms = read(f'{S}/{xx}/MEASURES.md')
    keep = [l for l in ms.splitlines() if re.match(r'\| (People|Weighted|Main-session share|Codings|People searched|Searched people|Control|Script-coded|Standing check|People sent|Gate runs|Runner stops|Elapsed|People held) ', l)]
    L += part('Measures', keep) + part('Measures rows still to fill (`__`)', [l for l in ms.splitlines() if '__' in l and l.startswith('|')] or ['- none'])
    return L


def readback_problems(B):
    """What is wrong with the read-back against what the write wrote (auto_yes.approve_ok, the old standing check's
    second half); a missing verdict is a problem too. [] = it matches."""
    try: return auto_yes.approve_ok(B)
    except auto_yes.NoVerdict as e: return [f'no verdict: {e}']


OUTFILE = {'write': 'stage5-write-apply.txt', 'verify': 'verify-apply.txt', 'read-back': 'readback-1.txt', 'approve': 'approve.txt', 'read-back-2': 'readback-2.txt'}


def research_of(prof, S):
    """The topic's research folder (s3-prep-<topic>), which holds its waiting.jsonl."""
    return prof.get('research') or os.path.dirname(S)


def name_ids(B):
    """{full name: politician id} from the batch's politicians.json and politicians-before-held.json (the held people
    are only in the second); a file that is missing or does not read adds nothing."""
    out = {}
    for f in ('politicians-before-held.json', 'politicians.json'):
        try: out.update({p['full_name']: p['politician_id'] for p in json.loads(read(f'{B}/{f}') or '[]') if p.get('full_name') and p.get('politician_id')})
        except (ValueError, KeyError, TypeError, AttributeError): pass
    return out


SURNAME_INITIAL = re.compile(r"\b[A-Z][A-Za-z'\-]+, [A-Z]\.")   # "Doe, J.": the form unmapped.json and no-line.json use


def names_in(text, B):
    """The names of the batch (politicians.json, politicians-before-held.json, research.csv full_name) and the
    "Surname, I." forms still in `text`, any case. The backstop behind scrub(): a hit means the item is not filed."""
    import csv, io
    known = set(name_ids(B))
    try: known |= {r.get('full_name', '').strip() for r in csv.DictReader(io.StringIO(read(f'{B}/research.csv')))}
    except csv.Error: pass
    hits = [n for n in known if n and re.search(rf'(?<!\w){re.escape(n)}(?!\w)', text, re.I)]
    return hits + SURNAME_INITIAL.findall(text)


def scrub(text, ids):
    """(text with every known full name replaced by its politician id, the ids found). Longest name first, whole words."""
    found = []
    for n in sorted(ids, key=len, reverse=True):
        pat = re.compile(rf'(?<!\w){re.escape(n)}(?!\w)')
        if pat.search(text): text = pat.sub(ids[n], text); found.append(ids[n])
    return text, found


def file_item(research, B=None, **kw):
    """Add one item to the topic's list and say so; a refusal is printed, never raised (the desk's own exit stands).
    With B, every name of the batch's politicians.json in `what` and `answer_with` becomes the person's id, and those
    ids join `people`: the list names people by id only (spec §6)."""
    try:
        if B:
            ids = name_ids(B); kw['what'], a = scrub(kw['what'], ids); kw['answer_with'], b = scrub(kw['answer_with'], ids)
            kw['people'] = list(dict.fromkeys(list(kw.get('people') or []) + a + b))
            if names_in(kw['what'] + '\n' + kw['answer_with'], B):
                print(f"waiting item: NOT filed: text may name a person ({kw['kind']} {kw.get('short') or ''}; the desk's own output above has it)"); return None
        iid, new = waiting.add(research, **kw)
        print(f'waiting item: filed {iid}' if new else f'waiting item: {iid} is already open')
        return iid
    except Exception as e:
        print(f'waiting item: NOT filed ({type(e).__name__}: {e})')


def pending_rows(B, batch):
    """[(politician id or None, why, what, answer)] for each review row of the batch the automatic approval left pending,
    from approve.txt (SKIP / DONE / FAIL lines), publish-report.json (re-research and review rows), politicians.json
    (name -> id: no name leaves this function) and readback-2.txt (how many rows are pending)."""
    ids = name_ids(B)
    names = sorted(ids, key=len, reverse=True)
    a = read(f'{B}/approve.txt').splitlines()
    def who(line, lead):   # the known name that follows `lead` on the line, and the rest of the line
        for n in names:
            if line.startswith(lead + n + ' ') or line == lead + n: return n, line[len(lead) + len(n):].strip()
        return None, ''
    skipped = {who(l, 'SKIP ')[0] for l in a if l.startswith('SKIP ')} - {None}
    done = {n for l in a if l.startswith('DONE') for n in names if l.endswith(f' {batch} {n}')}
    failed = {}
    for l in a:
        if l.startswith('FAIL '):
            n, rest = who(l, f'FAIL {batch} ')
            if n: failed[n] = rest
    try: report = json.loads(read(f'{B}/publish-report.json') or '[]')
    except ValueError: report = []
    rr = {r.get('full_name') for r in report if isinstance(r, dict) and r.get('action') == 're-research'}
    queued = {r.get('full_name') for r in report if isinstance(r, dict) and r.get('action') in ('review', 're-research')}
    m = re.search(r'^review (\[.*\])\s*$', read(f'{B}/readback-2.txt'), re.M)
    try: pending = sum(int(r.get('count', 0)) for r in json.loads(m.group(1)) if r.get('status') == 'pending') if m else 0
    except (ValueError, AttributeError): pending = 0
    if not pending: return []
    tsx = 'npx tsx --env-file=.env scripts/stage5/approve-batch.ts <editor uuid>'
    out = []
    for n in sorted((skipped | failed.keys() | queued) - done - {None}):
        pid = ids.get(n)
        if not pid: continue
        if n in skipped:
            out.append((pid, 'own-words', f'{batch}: own-words seat left pending: the topic\'s own-words blind check has not passed',
                        f'when the topic\'s own-words blind check passes (stage5.own-words-hold retired for it): {tsx} {batch}'))
        elif n in rr:
            out.append((pid, 're-research', f'{batch}: the verifier sent the row back for more research; the next round clears it',
                        f'the next research round for {pid} (verify-apply.txt lists the pages that failed)'))
        elif n in failed:
            msg = scrub(failed[n], ids)[0]
            out.append((pid, 'refused', f'{batch}: approve-batch.ts refused the row (resolveResearchReview): {msg[:300]}',
                        f'{tsx} {batch} --hand-checked "<full name of {pid} in {B}/politicians.json>" (Chris opened the page) '
                        f'or --unverifiable-blank "<same>" (Chris says no source can be verified), with Chris\'s words'))
        else:
            out.append((pid, 'unexplained', f'{batch}: left pending after the automatic approval; no reason in approve.txt or publish-report.json',
                        f'look at {B}/approve.txt and the admin review queue for batch {batch}'))
    if pending > len(out):
        out.append((None, 'pending', f'{batch}: the read-back counts {pending - len(out)} more pending review row(s) than approve.txt and publish-report.json explain (no reason on file)',
                    f'look at {B}/readback-2.txt and the admin review queue for batch {batch}'))
    return out


def failed_conditions(out, rc):
    """The failed conditions an `auto_yes.py check` printed: its `- <name>: <detail>` lines, or its NO VERDICT line."""
    lines = out.splitlines()
    return [l[2:].strip() for l in lines if l.startswith('- ')] or [next((l.strip() for l in lines if 'NO VERDICT' in l), f'auto_yes.py exit {rc}: {out[-300:]}')]


def write():
    """The write stop in one step. See the header: it never writes without a person's yes or, under --auto, the checks."""
    pfile = opt('--profile', required=True, usage=USAGE); prof = json.load(open(pfile)); S = prof['stage5'].rstrip('/')
    xx = opt('--state', required=True, usage=USAGE).lower(); batch = opt('--batch', f'{xx}-01'); B = f'{S}/write/{batch}'
    yes, auto, dry = opt('--yes'), '--auto' in sys.argv, '--print' in sys.argv
    ayes, approve = opt('--approve-yes'), auto or opt('--approve-yes') is not None
    stop = lambda code, why: (print(f'STOP: {why}'), sys.exit(code))
    if os.environ.get('STAGE5_NO_DB_WRITE') == '1': stop(5, 'REFUSED: desk.py write. STAGE5_NO_DB_WRITE=1: this is a slim leg, which never writes the database.')
    if '--standing' in sys.argv or '--approve' in sys.argv:
        stop(2, f'{"--standing" if "--standing" in sys.argv else "--approve"} is retired (stance-skills project 2). A write on a person\'s yes is --yes "<their words>" '
                '(and --approve-yes "<their words>" to approve); without one it is --auto, on auto_yes.py\'s checks.')
    if auto and (yes is not None or ayes is not None): stop(2, '--auto acts on auto_yes.py\'s checks, not on a person\'s words: pass --auto alone, or --yes / --approve-yes alone.')
    done = read(f'{B}/PREVIEW.md').split('## On yes')[-1]
    written = '## WRITTEN' in done; later = written and not yes and (ayes is not None or auto)   # the approval alone, after an earlier write
    if written and 'APPROVED' in done: stop(2, f'{B}/PREVIEW.md says this batch is written and approved. Nothing run.')
    if not later and not auto and not (yes and yes.strip()): stop(2, 'the write needs the runner\'s yes for this batch: --yes "<their words>", or --auto for a draft-season batch on auto_yes.py\'s checks.')
    if ayes is not None and not ayes.strip(): stop(2, '--approve-yes is empty: pass the runner\'s words')
    if not os.path.exists(f'{B}/PREVIEW.md') or not os.path.exists(f'{B}/recipe.json'): stop(2, f'{B} has no PREVIEW.md or recipe.json: leg B has not reached the write stop.')
    if written and not later and not dry: stop(2, f'{B}/PREVIEW.md already has a WRITTEN part: this batch was written. To approve it, pass only --approve-yes "<the runner\'s words>", or --auto.')
    old, _ = ([], 0) if later or dry else stale_text.of_batch(B)   # the batch copies the codes: a code corrected since would be written with its old text
    if old: stop(2, f'{len(old)} row(s) of {batch} hold a text or rung from before the code file was corrected: {", ".join(old)}. Nothing was written. '
                    'Build the batch again from its first step (run_recipe.py --from 0), then write.')
    editor = opt('--editor-id') or (prof.get('auto_editor_id') if auto else prof.get('editor_id'))
    if not editor or not re.fullmatch(r'[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}', editor):
        stop(2, 'no editor id for --auto: set "auto_editor_id" in the topic profile (the automatic writer\'s own editor row), or pass --editor-id <uuid>. '
                'A person\'s "editor_id" is never used under --auto.' if auto else 'no editor id: pass --editor-id <uuid>, or set "editor_id" in the topic profile.')
    c = json.load(open(f'{B}/recipe.json'))
    from _onfile import ds_state, onfile_env
    env = {'ADMIN_INGEST_TOKEN': 'placeholder', **(onfile_env(c['stage5'], ds_state(c)) if not c.get('legiscan_live') else {})}
    tsx = 'npx tsx --env-file=.env'
    back = lambda n: f"{tsx} scripts/stage5/readback.ts --topic {c['topic']} {B}/pids-write.txt --batch-id {batch} > {B}/readback-{n}.txt 2>&1"
    # the verifier's --apply on the draft season names what allows it: the runner's words, or the batch-write log
    allow = f'--auto {shlex.quote(B + "/auto-yes-batch-write.json")}' if auto else f'--yes {shlex.quote((yes or "").strip())}'
    closed = ' --no-page-requests' if c.get('no_page_requests') else ''   # pages a person opened and that stay closed: ask none of them here either
    steps = [('write', f"zsh scripts/stage5/write-batch.sh {c['stage5']} {B} {c['topic']} {c['unit']} apply"),
             ('verify', f"{tsx} scripts/verify-stance-research.ts --dir {B} --season draft --threshold 1 --batch-id {batch} --apply --editor-id {editor} {allow}{closed} > {B}/verify-apply.txt 2>&1"),
             ('read-back', back(1))]
    # under --auto the own-words seats auto_yes.py's batch-approve check found listed in approve-skip.txt stay pending
    # for a person: read the list after that check's log is verified, so the list passed is the list checked
    skips = lambda: ''.join(f' --skip {shlex.quote(n.strip())}' for n in read(f'{B}/approve-skip.txt').splitlines() if n.strip()) if auto else ''
    more = lambda: [('approve', f"{tsx} scripts/stage5/approve-batch.ts {editor} {batch}{' --auto ' + shlex.quote(B + '/auto-yes-batch-approve.json') if auto else ''}{skips()} > {B}/approve.txt 2>&1"), ('read-back again', back(2))]
    check = lambda which: f'python3 -I scripts/stage5/auto_yes.py check {which} {B}'
    if later: steps = []
    if dry:
        print('\n'.join([f'on: {"the automatic checks (auto_yes.py), editor " + editor if auto else "the runner said " + repr((yes or ayes).strip())}']
                        + ([check('batch-write')] if auto and not later else []) + [cmd for _, cmd in steps] + ['read-back against the write (auto_yes.approve_ok)']
                        + ([check('batch-approve')] if auto else []) + ([cmd for _, cmd in more()] if approve else []))); return

    topic, research = c.get('topic') or prof.get('topic_key', ''), research_of(prof, S)
    rerun = f'python3 -I scripts/stage5/desk.py write --profile {pfile} --state {xx} --batch {batch} --auto'
    if auto:
        # spec §8: an open ladder question (or a list item that blocks the topic) blocks the topic's writes as well as
        # its coding. The item is already on the list, so nothing is filed: the batch waits for it (final review 2026-12-15)
        from blocked import blocked_reason
        bid, why = blocked_reason(topic, research)
        if bid: stop(4, f'topic {why}: no automatic write or approval while it waits. {"The batch is WRITTEN, not approved." if written else "Nothing was written."} Re-run when it is answered: {rerun}')

    def hold(why, names, see):
        """--auto cannot go on: say so on a batch-held line, file a batch-held item (blocks the batch), exit 4. The item
        carries only the failed conditions' NAMES and a pointer to the local file with the detail: a check's detail
        can name a person in any form (unmapped.json's "Surname, I."), and the list names people by id only."""
        print(f"batch-held: {topic} {xx} {batch}: {'; '.join(why)[:900]}")
        names = [n if re.fullmatch(r'[a-z0-9][a-z0-9 ()_-]*', n) else 'a condition' for n in names]
        file_item(research, B, kind='batch-held', topic=topic, unit=xx, short=batch, blocks='batch',
                  what=f"{batch}: held on {len(names)} condition(s): {', '.join(names)}; the detail is in {see}", answer_with=rerun)
        stop(4, f'the automatic checks do not cover this step. {"The batch is WRITTEN, not approved; nothing more was written" if written else "Nothing more was written" if not steps else "Nothing was written"}. Re-run when fixed: {rerun}')

    def gate(which):
        """auto_yes.py check <which>; a failed check or no verdict holds the batch."""
        rc, out = sh(check(which), env=env); print(out)   # the steps' env: gap_stop reads the datasets-on-disk settings
        if rc:
            why = failed_conditions(out, rc)
            names = ['no verdict'] if 'NO VERDICT' in out else [w.split(':', 1)[0].strip() for w in why]
            hold(why, [f'{which} {n}' for n in names], f'{B}/auto-yes-{which}.json (and the check\'s output above)')

    def fault(step, rc, state, cmd):
        """--auto: a command failed (not a check). File a fault item that blocks the batch; the caller exits 2. After
        the write, re-running desk.py would write again before the WRITTEN part exists: the answer is the step alone."""
        if not auto: return
        again = rerun if step in ('write', 'approve', 'read-back-2') else f'do NOT re-run desk.py write (the batch is in the database); re-run this step alone: {cmd}'
        file_item(research, B, kind='fault', topic=topic, unit=xx, short=f'{batch}-{step}', blocks='batch',
                  what=f'{batch}: {step} failed (exit {rc}) under desk.py write --auto. {state} The output is in {B}/{OUTFILE.get(step, "")}',
                  answer_with=f'read {B}/{OUTFILE.get(step, "")} (the step\'s output) and fix the cause; then {again}')

    def verified(which):
        """verify_log on the check's log, run immediately before the step it allows. Returns the log's sha256."""
        L = f'{B}/auto-yes-{which}.json'
        bad = auto_yes.verify_log(L, which)
        if bad: hold(bad, [f'{which} log refused by verify_log ({len(bad)} problem(s))'], L)
        return auto_yes.sha256(L)

    if auto and steps: gate('batch-write')
    pick = lambda pat, text: (re.search(pat, text, re.M).group(0).strip() if re.search(pat, text, re.M) else '?')
    wsha = verified('batch-write') if auto and steps else None   # immediately before the write: a file changed since the check, or the switch off, refuses
    for name, cmd in steps:
        rc, out = sh(cmd, env=env)
        # the writer exits 3 when it lists refused passages or held people beside what it wrote: that is a finished write
        if rc and not (name == 'write' and rc == 3 and 'WROTE' in read(f'{B}/stage5-write-apply.txt')):
            fault(name.replace(' ', '-'), rc, 'Nothing is written.' if name == 'write' else
                  'The batch is written but may not be verified; it is not approved. Do not run the write again.', cmd)
            stop(2, f'{name} failed (exit {rc}). {"Nothing" if name == "write" else "The write is"} in the database{"" if name == "write" else ": do not run it again"}. Tail:\n'
                    + (out or read(f"{B}/{'stage5-write-apply.txt' if name == 'write' else 'verify-apply.txt' if name == 'verify' else 'readback-1.txt'}"))[-900:])
    written = written or bool(steps)
    w, v, r1 = read(f'{B}/stage5-write-apply.txt'), read(f'{B}/verify-apply.txt'), read(f'{B}/readback-1.txt')
    cond = readback_problems(B)
    on = 'the automatic checks (auto_yes.py batch-write)' if auto else f'the runner\'s answer at the write stop: "{(yes or "").strip()}"'
    lines = [f'\n## WRITTEN (desk.py write, {sh("date -u +%Y-%m-%d")[1]}, on {on})'] + ([f'- WRITTEN (auto: batch-write {wsha})'] if wsha else []) + [
             f"- write-batch.sh apply: {pick(r'^outcomes:.*', w)}; {pick(r'^passages:.*', w)}",
             f"- verify-stance-research --apply: {pick(r'^SUMMARY:.*', v)}",
             '- read-back: ' + ' '.join(l.strip() for l in r1.splitlines() if re.match(r'(outcomes|passages|review) ', l)),
             f"- read-back against the write: {'matches' if not cond else 'DOES NOT MATCH, see below'}"]
    if not later: open(f'{B}/PREVIEW.md', 'a').write('\n'.join(lines) + '\n'); print('\n'.join(lines))
    if cond:
        print('\n'.join(f'- {x}' for x in cond))
        if auto: hold(['the read-back does not match the write'] + cond, [f'read-back does not match the write ({len(cond)} difference(s))'], f'{B}/readback-1.txt')
        stop(4, 'the batch is WRITTEN, and the read-back does not match what the write wrote. Not approved. Show the runner the lines above.')
    if not approve:
        print('WRITTEN, not approved. Ask the runner for the separate yes to approve; then run this command again with only --approve-yes "<their words>".'); return
    if auto: gate('batch-approve')
    asha = verified('batch-approve') if auto else None   # immediately before the approval
    for name, cmd in more():
        rc, out = sh(cmd, env=env)
        if rc:
            fault('approve' if name == 'approve' else 'read-back-2', rc, 'The batch is written and verified; the approval may be part done or not checked.', cmd)
            stop(2, f'{name} failed (exit {rc}). The batch is written; the approval may be part done. Tail:\n' + (out or read(f'{B}/approve.txt'))[-900:])
    a, r2 = read(f'{B}/approve.txt'), read(f'{B}/readback-2.txt')
    m = re.search(r'approved (\d+), failed (\d+)', a); failed = int(m.group(2)) if m else 0
    db = re.findall(r'^FAIL .* ([0-9][0-9A-Z]{4}) ', a, re.M)   # an SQLSTATE; a rule's own refusal is P0001
    if auto and db:   # healthcare us-01, 2026-12-28: 18 approvals failed on 42P10 and the batch was called APPROVED
        fault('approve', 0, f'The batch is written; {len(db)} approval(s) failed on a database error ({", ".join(sorted(set(db)))}). Fix the cause (is the branch behind master?), then run --auto again: it approves only.', next(c for n, c in more() if n == 'approve'))
        stop(2, f'the batch is WRITTEN; {len(db)} approval(s) failed on a database error ({", ".join(sorted(set(db)))}), see {B}/approve.txt. Not approved. Is the branch behind master?')
    if failed and not auto:   # lesson 2026-12-16 gun-policy 5-5: "approved 0, failed 7" was printed as APPROVED
        line = f"- APPROVAL LEFT {failed} PENDING (on the runner: {ayes.strip()!r}): {pick(r'.*approved \d+.*', a)}"
        open(f'{B}/PREVIEW.md', 'a').write(line + '\n'); print(line)
        stop(2, f'the batch is WRITTEN; approve-batch left {failed} row(s) still pending ({B}/approve.txt says why). A blank that replaces '
                'a published seat needs approve-batch --unverifiable-blank on the owner\'s yes. Then run --approve-yes again.')
    lines = [f"- APPROVED ({f'auto: batch-approve {asha}' if auto else 'on the runner: ' + repr(ayes.strip())}): {pick(r'.*approved \d+.*', a)}",
             '- read-back again: ' + ' '.join(l.strip() for l in r2.splitlines() if re.match(r'(outcomes|passages|review) ', l))]
    open(f'{B}/PREVIEW.md', 'a').write('\n'.join(lines) + '\n'); print('\n'.join(lines))
    if auto:
        # the batch is written and approved: nothing on the list may turn that into a traceback or another exit code
        try:
            held = waiting.item_id('batch-held', topic, xx, batch); faults = waiting.item_id('fault', topic, xx, batch) + '-'
            for i in waiting.open_items(research):
                if i['id'] == held or i['id'].startswith(faults):
                    waiting.close(research, i['id'], 'desk.py write --auto', 'a re-run held every check, succeeded and approved the batch')
                    print(f'waiting item: closed {i["id"]}')
        except Exception as e: print(f'waiting items of {batch}: NOT closed ({type(e).__name__}: {e})')
        try:
            rows = pending_rows(B, batch)
            for pid, why, what, answer in rows:
                file_item(research, B, kind='row-held', topic=topic, unit=xx, short=f'{batch}-{pid or "pending"}', blocks='none', what=what,
                          answer_with=answer, people=[pid] if pid else [])
            if rows: print(f'row-held: {len(rows)} item(s) for rows the automatic approval left pending (they block nothing; they wait on Chris)')
        except Exception as e: print(f'row-held items: NOT filed ({type(e).__name__}: {e})')
    print(f'WRITTEN and APPROVED{" on the automatic checks" if auto else ""}. Resume leg B: leg.py B … --say "written and approved"')


def slim():
    """Print the commands for a desk in a terminal. Starts nothing."""
    pfile = os.path.abspath(opt('--profile', required=True, usage=USAGE)); prof = json.load(open(pfile))
    queue, nxt = (os.path.abspath(opt(k, required=True, usage=USAGE)) for k in ('--queue', '--next'))
    for f in (queue, nxt):
        if not os.path.exists(f): raise SystemExit(f'{f} does not exist')
    rc, main = sh('git rev-parse --path-format=absolute --git-common-dir', ROOT)
    if rc: raise SystemExit('not inside a git checkout')
    repo = os.path.dirname(main.strip()); name = opt('--name') or f"desk-{prof['topic_key']}-{sh('date +%m%d-%H%M')[1]}"
    wt = os.path.join(os.path.dirname(repo), '_worktrees', os.path.basename(repo), name)
    tools = 'Bash,Read,Write,Edit,AskUserQuestion'   # with the flags below it starts at about 9,000 tokens (measured 2026-12-03)
    guard = json.dumps({'hooks': {'PostToolUse': [{'matcher': '*', 'hooks': [{'type': 'command',
             'command': f'python3 -I {wt}/backend/scripts/research-cost/context_cap_hook.py'}]}]}}, separators=(',', ':'))
    first = (f"You are the desk for Stage 5 of the topic {prof['topic_key']}. Read {nxt} and do what it says. The topic profile is {pfile} "
             f"and the queue is {queue}. This is a terminal session with no pull-request tools: use `gh` when the runner says to open one.")
    print('\n'.join([
        '# The desk, from a terminal (run both lines yourself; answer the desk\'s questions in that terminal):',
        f'git -C {repo} fetch -q origin && git -C {repo} worktree add -b {name} {wt} origin/master',
        f"cd {wt} && claude --model opus --tools {tools} --allowedTools {tools} --permission-mode acceptEdits --strict-mcp-config "
        f"--setting-sources '' --settings {shlex.quote(guard)} --disable-slash-commands --add-dir {os.path.dirname(prof['research'].rstrip('/'))} {json.dumps(first)}",
        f'# Draft writes need no yes from you: the desk runs desk.py write --auto. Add leave to open a pull request to that first message, in your own words, if you mean to give it.',
        f'# When the pull request has merged: git -C {repo} worktree remove {wt}']))


def close():
    pfile = opt('--profile', required=True, usage=USAGE); prof = json.load(open(pfile)); S, topic = prof['stage5'], prof['topic_key']
    xx = opt('--state', required=True, usage=USAGE).lower(); batch = opt('--batch', f'{xx}-01'); D = f'{S}/{xx}/desk'
    state = json.load(open(f'{D}/leg-B.json')) if os.path.exists(f'{D}/leg-B.json') else {}
    if 'DONE B' not in read(f'{D}/leg-B.out.txt') and 'DONE B' not in json.dumps(state):
        print(f'STOP: leg B has not ended with "DONE B" ({D}/leg-B.out.txt). Close out after the run, not before.'); sys.exit(2)
    mine = opt('--session') or own_transcript()
    if not mine or not os.path.exists(mine): print('STOP: this desk session\'s transcript was not found; pass --session <.jsonl>'); sys.exit(2)
    rc, legs = sh(f'python3 -I scripts/stage5/leg.py sessions --profile {pfile} --state {xx}')
    if rc: print(f'STOP: leg.py sessions failed: {legs[-300:]}'); sys.exit(2)
    rc, out = sh(f'python3 -I scripts/stage5/close_state.py --profile {pfile} --state {xx} --batch {batch} {legs} --session {mine}')
    if rc: print(f'STOP: close_state.py exit {rc}:\n{out[-1500:]}'); sys.exit(2)
    L = digest(S, xx, batch)
    L += ['\n## This checkout\n', f'- desk transcript counted: `{mine}`',
          '- commits not on origin/master: ' + (sh('git log --oneline origin/master..HEAD', ROOT)[1].replace('\n', '; ') or 'none'),
          '- uncommitted: ' + (sh('git status --porcelain', ROOT)[1].replace('\n', '; ')[:600] or 'none')]
    rc, out = sh(f'npx tsx --env-file=.env scripts/stage5/progress.ts --topic {topic} --roster {S}/roster.tsv --batches {S}/batches --ds {S}/legiscan/ds --out {S}/PROGRESS.md', env={'ADMIN_INGEST_TOKEN': 'placeholder'})
    L += ['\n## Tracker\n'] + ([l for l in out.splitlines() if l.startswith('**') or re.match(rf'\| ({xx.upper()}) \|', l) or re.search(r'\| (to approve|part|not started) \|', l)] or [f'- 🔴 the tracker gave nothing (exit {rc})'])
    if '--release' in sys.argv:
        rc, out = sh(f'npm run steward --silent -- release state:{xx}'); L += ['\n## Lease\n', f"- state:{xx} {'released' if not rc else 'NOT released: ' + out[-200:]}"]
    text = '\n'.join(L) + '\n'
    open(f'{D}/DESK-REPORT.md', 'w').write(text); print(text + f'written to {D}/DESK-REPORT.md')


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'start': start()
    elif cmd == 'write': write()
    elif cmd == 'slim': slim()
    elif cmd == 'close': close()
    else: raise SystemExit('usage: ' + USAGE)
