"""May a skill write, or approve, DRAFT-season rows without a per-batch yes? Only when the matching check set holds.

  python3 -I scripts/stage5/auto_yes.py check <set> <batch dir> [--stage5 <dir>] [--research <dir>] [--no-log]

  <set>  batch-write    a Stage 5 coding batch, before `desk.py write`        (<stage5>/write/<unit>-NN/)
         batch-approve  the same batch, before approve-batch.ts
         summary-write  a position-summary batch, before summary-write.ts --apply (<stage5>/summaries/<name>/)
         source-batch   a Source-path / research-stances `--season draft` batch, before verify-stance-research --apply

Spec: docs/superpowers/specs/2026-12-12-stance-skills-running-without-chris-design.md §5. The write is allowed by the
ruling `process.draft-writes-free` (the switch, _switch.py) AND a log from this tool whose conditions all held and
whose files have not changed since (verify_log). This tool is a pure check: the only file it writes is the log.

Exit 0: every condition held. Exit 1: at least one did not; each is printed. Exit 2: no verdict (usage, a file the
check needs is missing or unreadable, or a condition that would hold examined nothing). Exits 0 and 1 write
`<batch>/auto-yes-<set>.json` unless --no-log; exit 2 writes none and removes an older log of that set:
  {"set", "version": 1, "ruling": "process.draft-writes-free", "at", "conditions": [{"name", "held", "examined",
   "detail"}], "files": {"<path relative to the batch dir>": "<sha256>" | "absent"}, "ok"}
`files` holds every file a condition opened, plus the files whose mtime or ABSENCE a condition relied on; "absent"
means the check relied on the file not existing (a held.txt, a waiting.jsonl or a one-person case file written later
must make the log stale). `files` also holds the inputs the write itself reads that no condition opens (write_inputs).
`globs` maps every pattern a condition searched (early-check reports, check-db-*, readback-*, claude-checks/*.json) to
the files it matched: a file matching it later, or one gone, makes the log stale. `examined` is the count of rows or
files the condition read. `rulings` records the ruling files read: {"switch": path, "own_words": path or null}.
STAGE5_SWITCH_FILE and STAGE5_OWN_WORDS_FILE are honoured ONLY in test mode (STAGE5_TEST=1, set by check_tools.py);
outside it a set override is ignored and the condition's detail says so, and verify_log refuses a log whose ruling
files are not the repo's own.

Every set has `switch` (process.draft-writes-free is active). The rest:

batch-write
  recipe-checks       today's standing_yes.py write conditions, unchanged, less the desk check: recipe steps 0-12
                      logged, bill text not stale, no step up to 8 after step 9, recipe checks 6, 7, 9, 10, 12 pass on
                      the files as they are, PREVIEW.md newer than gate-output-final.txt. A held person's unreadable
                      vote does not fail it (Mississippi 2026-11-18).
  desk-check          desk-check.json: >= 2 roll calls and > 0 member votes compared by eye, differences 0, odd [].
                      Only the two minimums are lifted, and only for a batch that the active ruling
                      process.library-books-uncompared-votes lists by name, whose desk-check.json names that ruling in
                      `uncompared_ruling`, says in `not_compared` what was not compared, and gives the true counts.
                      process.healthcare-signatures-only does the same for the healthcare batches it lists, and asks
                      more: the batch rests on signatures alone, and each one was found on the official bill
                      (signatures_problem). process.school-vouchers-signatures-only asks the same of every batch of that
                      topic; no batch is listed. process.same-sex-marriage-sponsor-lists does it for the same-sex-marriage
                      batches it lists; those may cite votes too, and each cited vote must have been compared. There a
                      sponsorship missing from the printed list passes only when `found_in_both_collections` gives it as
                      LegiScan and Open States both list it, with the reason it is not printed.
                      process.same-sex-marriage-own-words lifts the minimums for every batch of that topic that rests only on
                      own words or signed papers (kinds read from the source store); everybody placed must be named in
                      approve-skip.txt, here and at the approval (own_words_problem).
                      process.campaign-finance-own-words does the same for campaign finance, where approve-skip.txt is
                      needed only while the topic's own-words hold stands (it is retired).
                      process.campaign-finance-committee-motion lifts the minimums for a campaign-finance batch in which
                      nobody has a position and everybody rests on a motion they made, as official minutes on a government
                      site name them (motion_problem).
                      process.school-vouchers-own-words does the same for school vouchers, and also covers a council
                      resolution the person sponsored, when the source store holds its words (local.lr5).
                      process.same-sex-marriage-one-roll-call lifts the second roll call for every batch of that topic
                      that rests on votes alone, each compared (one_call_problem).
                      process.campaign-finance-signatures-only does for that topic what the school-vouchers ruling does for
                      its own. process.campaign-finance-one-roll-call lifts the second roll call for a batch of that topic
                      that cites one: each cited vote compared, each cited signature found (signatures_problem).
  draft-season        <batch>/season.json says "status": "draft" (build-stance-topic-bundle.ts writes it only for a
                      non-open season; no file = an open-season bundle = fails).
  early-check-passed  <stage5>/topic-profile.json `early_check_passed` is true; else the early-check reports
                      (run_state.py step 7 writes <stage5>/early-check-<xx>N.md, topic-stage5-report.ts --early): the
                      newest report of the batch's own unit (xx = the state, `us` for federal) says **Continue.**;
                      when the unit has none, some report says **Continue.** and the newest says no STOP.
  no-held-person      no id in <batch>/pids-write.txt is held: one_person.held(<stage5>) (the `one_person.py held`
                      rule), an id in <batch>/held.txt or moved.txt, or a person of an OPEN `bill-split` item in
                      <research>/waiting.jsonl (last line per id wins; open = closed is null; no file = no items).
                      <research> is --research, else the parent of <stage5>.
  plain-words         no placed person's reasoning in research.csv holds one of our working words ("rung", "ladder",
                      "counted act") outside a quotation. Voters read that text. Blanks are not judged: their explanation
                      (section 7b) replaces it.
  texts-are-the-codes every placed person's reasoning in research.csv is the reasoning of their code file, or the change
                      is recorded in overrides.json / overrides-applied.json. A rebuild that failed half way left four old
                      texts in research.csv while every other check passed (school-vouchers os-03, 2026-12-30). A row with
                      no code file (hand-rows.json) is counted, not judged; blanks are not judged.
batch-approve
  write-and-readback  today's standing_yes.py approve conditions, unchanged. examined = rows of the newest read-back.
  draft-season        as above.
  own-words-skipped-unless-blind-check-passed
                      an own-words seat (research.csv evidence_type `statement` with a value other than 0) may be
                      approved only when the topic's own-words hold is retired: a line "**Retired for `<topic>`**" in
                      the active ruling .claude/skills/season-topic-prep/rulings/stage5.own-words-hold.md
                      (STAGE5_OWN_WORDS_FILE overrides the path, only with STAGE5_TEST=1). Otherwise every such person must be named
                      in <batch>/approve-skip.txt (one full name per line), which the desk passes as `--skip "<name>"`.
                      Where the topic is no lever for a level, every seat at that level is an own-words seat, also one
                      the write labels `record` because it cites a sponsored bill: topic-profile.json "own_words_levels"
                      lists those levels (roster.tsv `level` values), and the level is read from roster.tsv by name.
summary-write  (<stage5> is --stage5, else two folders up from the batch: <stage5>/summaries/<name>)
  check-db-after-assemble   the newest `check-db-<N>.txt` (summary-write.ts --check-db's printed output, saved by the
                      desk; the convention in s3-prep-gun-policy/stage5/summaries/*) ends with its rolled-back line and
                      is newer than summaries.jsonl and every claude-checks/*.json.
  check-db-counts-match-preview  its `passed P, held H, failed F, withheld W` line agrees with PREVIEW.md's "P of T
                      passed every check" (P equal, T = P+H+F+W), and would-update + would-create + REFUSED = P.
  two-claude-checks   every summary the check-db would write has two passing claude-checks/*.json on its text
                      (text_sha256 = the summary's sha256) with different checker names (a missing checker is named
                      after its file, as summary-write.ts does).
  code-unchanged-since-check  no "code changed since check" in held.md or the check-db output, and each summary to
                      write still carries the sha256 of <stage5>/codes/<id>.json as it is now.
source-batch
  verifier-dry-run    verify-dry-run.txt (verify-stance-research.ts without --apply): a dry run, review-all mode, its
                      counts line present with RE-RESEARCH: 0.
  stance-gate         gate-output-final.txt (stance-gate.ts): high=0.
  audit-chair-evidence  audit-output.txt (audit-chair-evidence.mjs, stdout AND stderr: `2>&1`): an "OK: all N"
                      line with N > 0 and no FAIL line. `--check` reads stored rows, so before the push this is the
                      `--csv` run; after it, a `--check` run's output in the same file passes the same way.
  draft-season        as above.

verify_log(path, want_set) -> list of problems (empty = usable): used by the write tools' --auto.
standing_main() keeps the old standing_yes.py CLI (recipe-checks + desk-check; write-and-readback), its messages and
exit codes; standing_yes.py is an alias for it.
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
import builtins, datetime, glob, hashlib, json, re

import _switch

VERSION = 1
RULING = 'process.draft-writes-free'
SETS = ('batch-write', 'batch-approve', 'summary-write', 'source-batch')
# What every real log of a set rests on, relative to the batch (the log's folder): verify_log refuses a log that does
# not hash each `files` entry (a file that must exist, so a sha256, not "absent"), does not list each `maybe` entry
# (a sha256 or "absent"), or has no `globs` entry for each pattern. Without this a hand-written log that hashed one
# unrelated file passed (final review 2026-12-15). scripts/lib/autoYes.ts holds the same lists.
REQUIRED = {
    'batch-write': {'files': ('recipe-log.json', 'recipe.json', 'desk-check.json', 'season.json', 'pids-write.txt',
                              'gate-output-final.txt', 'research.csv', 'PREVIEW.md'), 'maybe': ('held.txt', 'moved.txt'), 'globs': ()},
    'batch-approve': {'files': ('season.json', 'research.csv', 'verify-apply.txt', 'stage5-write-apply.txt', 'pids-write.txt'),
                      'maybe': ('approve-skip.txt',), 'globs': ('readback-*.txt',)},
    'summary-write': {'files': ('PREVIEW.md', 'summaries.jsonl'), 'maybe': ('held.md',), 'globs': ('check-db-*.txt', 'claude-checks/*.json')},
    'source-batch': {'files': ('season.json', 'stances.csv', 'gate-output-final.txt', 'verify-dry-run.txt', 'audit-output.txt'), 'maybe': (), 'globs': ()},
}
USAGE = 'auto_yes.py check batch-write|batch-approve|summary-write|source-batch <batch dir> [--stage5 <dir>] [--research <dir>] [--no-log]'
HERE = os.path.dirname(os.path.abspath(__file__))
OWN_WORDS_RULING = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(HERE))),
                                '.claude', 'skills', 'season-topic-prep', 'rulings', 'stage5.own-words-hold.md')
UNCOMPARED = 'process.library-books-uncompared-votes'
UNCOMPARED_RULING = os.path.join(os.path.dirname(OWN_WORDS_RULING), f'{UNCOMPARED}.md')
SIGNATURES = 'process.healthcare-signatures-only'
SIGNATURES_RULING = os.path.join(os.path.dirname(OWN_WORDS_RULING), f'{SIGNATURES}.md')
SIGNATURES_SV = 'process.school-vouchers-signatures-only'
SIGNATURES_SV_RULING = os.path.join(os.path.dirname(OWN_WORDS_RULING), f'{SIGNATURES_SV}.md')
SIGNATURES_CF = 'process.campaign-finance-signatures-only'
SIGNATURES_CF_RULING = os.path.join(os.path.dirname(OWN_WORDS_RULING), f'{SIGNATURES_CF}.md')
ONE_CALL_CF = 'process.campaign-finance-one-roll-call'
ONE_CALL_CF_RULING = os.path.join(os.path.dirname(OWN_WORDS_RULING), f'{ONE_CALL_CF}.md')
SPONSOR_LISTS = 'process.same-sex-marriage-sponsor-lists'
SPONSOR_LISTS_RULING = os.path.join(os.path.dirname(OWN_WORDS_RULING), f'{SPONSOR_LISTS}.md')
OWN_WORDS_SSM = 'process.same-sex-marriage-own-words'
OWN_WORDS_SSM_RULING = os.path.join(os.path.dirname(OWN_WORDS_RULING), f'{OWN_WORDS_SSM}.md')
OWN_WORDS_CF = 'process.campaign-finance-own-words'
OWN_WORDS_CF_RULING = os.path.join(os.path.dirname(OWN_WORDS_RULING), f'{OWN_WORDS_CF}.md')
MOTION_CF = 'process.campaign-finance-committee-motion'
MOTION_CF_RULING = os.path.join(os.path.dirname(OWN_WORDS_RULING), f'{MOTION_CF}.md')
OWN_WORDS_SV = 'process.school-vouchers-own-words'
OWN_WORDS_SV_RULING = os.path.join(os.path.dirname(OWN_WORDS_RULING), f'{OWN_WORDS_SV}.md')
ONE_CALL = 'process.same-sex-marriage-one-roll-call'
ONE_CALL_RULING = os.path.join(os.path.dirname(OWN_WORDS_RULING), f'{ONE_CALL}.md')
SWITCH_RULING = os.path.join(_switch._REPO, _switch.RULING)


class NoVerdict(Exception):
    pass


def blind(msg): raise NoVerdict(msg)


# ---- what a condition read -----------------------------------------------------------------------------------------

class Track:
    """Records every file opened for reading while active, and the files a condition names with watch()."""
    def __init__(self): self.paths = set()

    def watch(self, p): self.paths.add(os.path.abspath(p)); return p

    def __enter__(self):
        self._open = builtins.open
        def op(file, mode='r', *a, **k):
            if isinstance(file, (str, bytes, os.PathLike)) and not any(c in mode for c in 'wax+'):
                self.paths.add(os.path.abspath(os.fsdecode(file)))
            return self._open(file, mode, *a, **k)
        builtins.open = op; return self

    def __exit__(self, *e): builtins.open = self._open


TRACK = None   # the active Track, so the legacy conditions can watch() a file they only stat


def watch(p):
    if TRACK is not None: TRACK.watch(p)
    return p


def sha256(p): return hashlib.sha256(open(p, 'rb').read()).hexdigest()


GLOBS = None   # pattern -> the files it matched, while a set runs: a file matching it later makes the log stale


def gglob(pattern):
    fs = sorted(glob.glob(pattern))
    if GLOBS is not None: GLOBS[pattern] = fs
    return fs


# ---- today's standing_yes.py conditions, unchanged -------------------------------------------------------------------

def read(b, f):
    p = os.path.join(b, f)
    if not os.path.exists(p): blind(f'{f} is missing.')
    return open(p).read()


def dry_counts(b):
    t = read(b, 'dry-run-1.txt')
    m = re.search(r'^outcomes:\s+\d+ \(seated (\d+), doesnt-fit (\d+), no-stance (\d+)\)', t, re.M)
    p = re.search(r'^passages:\s+(\d+)', t, re.M)
    if not m or not p: blind('dry-run-1.txt has no outcomes or passages line.')
    return {'seated': int(m.group(1)), 'doesnt-fit': int(m.group(2)), 'no-stance': int(m.group(3))}, int(p.group(1))


def vote_dir(c): return {'iga': 'iga', 'ma': 'ma-rollcall', 'federal': 'federal'}.get(c.get('votes'), 'legiscan')


def held_names(b):
    ids = set()
    for f in ('held.txt', 'moved.txt'):
        p = watch(os.path.join(b, f))
        if os.path.exists(p): ids |= {l.strip() for l in open(p) if l.strip()}
    people = json.loads(read(b, 'politicians.json')) if os.path.exists(watch(os.path.join(b, 'politicians.json'))) else []
    names = {p['full_name'] for p in people if p.get('politician_id') in ids}
    # drop_held.py takes held people out of politicians.json, so their names are read from the roster too
    for f in ('politicians-before-held.json',):
        p = watch(os.path.join(b, f))
        if os.path.exists(p): names |= {x['full_name'] for x in json.load(open(p)) if x.get('politician_id') in ids}
    return ids, names


def votes_left(b, c):
    """Entries of unmapped.json and no-line.json that are NOT a held person's, as (file, person, bill or reason). None when an entry names no one."""
    ids, names = held_names(b); left = []
    # the same lists run_recipe.check(7) counts: a federal batch also has LegiScan's unmapped list
    for f in (f'{vote_dir(c)}/unmapped.json', *(['legiscan/unmapped.json'] if vote_dir(c) == 'federal' else []), 'legiscan/no-line.json'):
        p = watch(os.path.join(b, f))
        if not os.path.exists(p): continue
        for e in json.load(open(p)):
            who = e[0] if isinstance(e, list) and e else (e.get('full_name') or e.get('name') or e.get('politician_id')) if isinstance(e, dict) else None
            if not who: return None
            if who not in names and who not in ids: left.append((f, who, e[-1] if isinstance(e, list) and len(e) > 3 else ''))
    return left


def recipe_ok(b):
    """standing_yes.py write, less the desk check (desk_check_ok): the recipe's own conditions."""
    import run_recipe as rr
    bad = []
    log = json.loads(read(b, 'recipe-log.json'))
    missing = [str(n) for n in range(13) if str(n) not in log]
    if missing: bad.append(f'recipe steps not run: {", ".join(missing)}')
    if log.get('8_stale'): bad.append('the bill-text step is stale (step 7 ran after it)')
    if not missing and any(log[str(n)] > log['9'] for n in range(9)): bad.append('a step before 9 ran after the final gate: the gate output is older than the files')
    c = json.loads(read(b, 'recipe.json'))
    for f in (f'{vote_dir(c)}/unmapped.json', 'legiscan/no-line.json', f'{vote_dir(c)}/crosscheck.json', 'legiscan/unmapped.json',
              'legiscan/crosscheck.json', 'evidence.csv', 'party-sweep.jsonl',
              'party-sweep-research.jsonl', 'gate-output-final.txt', 'verify-dry-run.txt', 'research.csv',
              'held.txt', 'moved.txt', 'politicians.json', 'politicians-before-held.json'):   # held_names, when step 7 stops
        watch(os.path.join(b, f))   # what checks 6, 7, 9, 10, 12 read, present or absent (run_recipe.read gives '' for absent)
    try: rr.check(7, c, b)
    except rr.Stop as s:
        # Step 7 stops while unmapped.json or no-line.json list anyone. A vote of a person already HELD out of the
        # write is not a reason to ask again: the runner settled it when they were held (Mississippi 2026-11-18: two
        # held people's unreadable votes failed this check, and the desk asked for both yeses). Anyone else still fails.
        left = votes_left(b, c)
        if left:
            # Say which list and which people. The recipe's own message names the first list it meets, which may hold
            # only held people (Maryland 2026-11-18: it named 20 held people's unmapped votes; the 2 that failed the
            # check were other people's, in no-line.json).
            bad.append(f'recipe step 7: {len(left)} vote(s) or sponsorship(s) of people who are NOT held have no readable line: '
                       + '; '.join(f'{who} ({what or "?"}, {f})' for f, who, what in left[:6]) + (' …' if len(left) > 6 else ''))
        else:
            # Only the unmapped and no-line lists are forgiven for held people. Every other reason step 7 stops still
            # fails: a cross-check disagreement (a federal batch counts LegiScan's too, as check(7) does) and the
            # datasets-on-disk gap (gap_stop: a cited page the datasets do not hold).
            vd = vote_dir(c)
            d = rr.disagree(b, f'{vd}/crosscheck.json') + (rr.disagree(b, 'legiscan/crosscheck.json') if vd == 'federal' else 0)
            if left is None or d: bad.append(f'recipe step 7: {str(s)[:200]}')
            else:
                try: rr.gap_stop(c, b, 8)
                except rr.Stop as g: bad.append(f'recipe step 7: {str(g.msg if hasattr(g, "msg") else g)[:200]}')
                else: print(f'  (step 7: every unmapped or no-line vote belongs to a held person; {len(held_names(b)[0])} held or moved)')
    for n in (6, 9, 10, 12):
        try: rr.check(n, c, b)
        except rr.Stop as s: bad.append(f'recipe step {n}: {str(s.msg if hasattr(s, "msg") else s)[:200]}')
        except SystemExit as s: bad.append(f'recipe step {n}: {str(s)[:200]}')
    prev, gate = watch(os.path.join(b, 'PREVIEW.md')), watch(os.path.join(b, 'gate-output-final.txt'))
    if not os.path.exists(prev): bad.append('PREVIEW.md is not written')
    elif os.path.exists(gate) and os.path.getmtime(prev) < os.path.getmtime(gate): bad.append('PREVIEW.md is older than the final gate output')
    return bad


def signatures_problem(b, d, rid):
    """'' when every signature the batch cites was found on the official bill and nothing else is uncompared; else what
    is wrong. Healthcare (2026-12-29), school vouchers (2026-12-30): signatures alone, one cited vote fails. Same-sex marriage (2026-12-30): cited
    votes may stand beside them when each was compared. Campaign finance (2026-12-30) has one ruling of each sort; with one
    roll call the batch may also rest on votes alone. One signature not found, or one cited statement, fails all of them."""
    c = json.loads(read(b, 'recipe.json')); topic = {SIGNATURES: 'healthcare', SIGNATURES_SV: 'school-vouchers', SPONSOR_LISTS: 'same-sex-marriage',
                                                               SIGNATURES_CF: 'campaign-finance', ONE_CALL_CF: 'campaign-finance'}[rid]
    if c.get('topic') != topic: return f'{rid} covers {topic} only, not {c.get("topic")}'
    votes = d['member_votes_compared']
    alone = rid in (SIGNATURES, SIGNATURES_SV, SIGNATURES_CF)
    if rid == ONE_CALL_CF and (d.get('roll_calls_compared') != 1 or votes < 1): return f'{rid} covers a batch whose one roll call was compared'
    if alone and (d.get('roll_calls_compared') != 0 or votes != 0): return f'{rid} covers a batch without votes only: this one has votes, so compare two roll calls'
    miss = d.get('cosponsor_names_not_found')
    if not isinstance(miss, list): return 'desk-check.json: `cosponsor_names_not_found` must be a list (empty when every signature was found)'
    both = d.get('found_in_both_collections', [])
    if both:
        if rid != SPONSOR_LISTS: return f'found_in_both_collections is for {SPONSOR_LISTS} only'
        if not isinstance(both, list) or not all(isinstance(e, dict) and all(isinstance(e.get(k), str) and e[k].strip() for k in ('name', 'instrument', 'legiscan', 'openstates', 'why_not_printed')) for e in both):
            return 'desk-check.json: found_in_both_collections must give name, instrument, legiscan, openstates (the sponsor as each one lists it) and why_not_printed for each'
        named = [f'{e["name"]} {e["instrument"]}' for e in both]
        extra = [x for x in named if x not in miss]
        if extra: return f'found_in_both_collections names a sponsorship that is not in cosponsor_names_not_found: {extra[0][:80]}'
        miss = [x for x in miss if x not in named]
    if miss: return f'{len(miss)} signature(s) not found on the official bill, hold those people: ' + '; '.join(str(x)[:80] for x in miss[:3])
    n = d.get('cosponsorships_compared')
    least = 0 if rid == ONE_CALL_CF else 1
    if type(n) is not int or n < least: return 'desk-check.json: cosponsorships_compared must be the true count, ' + f'{least} or more'
    # Every act the written people's results cite must be one of the signatures compared: a vote, a statement or a
    # person the comparison left out makes the counts differ.
    cited = 0
    for pid in read(b, 'pids-write.txt').split():
        k = json.loads(read(c['codes'], f'{pid}.json')); ids = k.get('finding_ids') or []
        if k.get('outcome') == 'seated' and not ids: return f'{pid} has a position that cites no act'
        cited += len(ids)
    if alone and cited != n: return f'the results cite {cited} act(s), but {n} signature(s) were compared: the batch must rest on compared signatures alone'
    if cited != n + votes: return f'the results cite {cited} act(s), but {n} signature(s) and {votes} vote(s) were compared: every cited act must be compared'
    return ''


def findings_dir():
    """The source store's findings folder. STAGE5_FINDINGS_DIR is honoured only in test mode, like STAGE5_SWITCH_FILE."""
    import run_recipe as rr
    o = os.environ.get('STAGE5_FINDINGS_DIR')
    return o if o and _switch.test_mode() else rr.FINDINGS


def own_words_problem(b, d, rid):
    """'' when the batch rests only on people's own words or on a paper they signed, and everybody in it is named in
    approve-skip.txt; else what is wrong. What each cited act is comes from the source store, not from the batch.
    Campaign finance and school vouchers (2026-12-31): approve-skip.txt is asked for only while the topic's own-words hold
    stands. School vouchers also takes a council resolution the person sponsored: no bill named, and its words on file."""
    c = json.loads(read(b, 'recipe.json'))
    topic = {OWN_WORDS_SSM: 'same-sex-marriage', OWN_WORDS_CF: 'campaign-finance', OWN_WORDS_SV: 'school-vouchers'}[rid]
    if c.get('topic') != topic: return f'{rid} covers {topic} only, not {c.get("topic")}'
    if d['roll_calls_compared'] or d['member_votes_compared']: return f'{rid} covers a batch without votes only: this one has votes'
    for pid in read(b, 'pids-write.txt').split():
        k = json.loads(read(c['codes'], f'{pid}.json')); ids = k.get('finding_ids') or []
        if k.get('outcome') != 'seated': continue
        if not ids: return f'{pid} has a position that cites no act'
        p = watch(os.path.join(findings_dir(), f'{pid}.json'))
        have = {f['id']: f for f in json.load(open(p, encoding='utf-8'))['findings']} if os.path.exists(p) else {}
        for i in ids:
            f = have.get(i)
            if f is None: return f'{pid}: cited act {i[:12]} is not in the source store'
            if rid == OWN_WORDS_SV and f.get('act') == 'sponsor' and not f.get('instrument_id') and (f.get('passage') or '').strip(): continue
            if f.get('kind') != 'own-words' and f.get('act') != 'signed': return f'{pid} cites {f.get("act") or f.get("kind")!r}: this ruling covers own words and signed papers only'
    if rid in (OWN_WORDS_CF, OWN_WORDS_SV) and own_words_retired(topic)[0]: return ''
    left = unskipped(b, [r['full_name'] for r in placed_rows(b)])
    if left: return f'{len(left)} placed person(s) are not in approve-skip.txt: ' + '; '.join(left[:6])
    return ''


def one_call_problem(b, d):
    """'' when the batch rests on votes alone, one roll call was compared, and every cited act is one of its votes. A person
    without a position may also cite their own words, as the source store types them: those words place nobody."""
    c = json.loads(read(b, 'recipe.json')); votes = d['member_votes_compared']; cited = 0
    if c.get('topic') != 'same-sex-marriage': return f'{ONE_CALL} covers same-sex-marriage only, not {c.get("topic")}'
    if d['roll_calls_compared'] != 1 or votes < 1: return f'{ONE_CALL} covers a batch whose one roll call was compared'
    if d.get('cosponsorships_compared') or d.get('cosponsor_names_not_found'): return f'{ONE_CALL} covers a batch that rests on votes alone'
    for pid in read(b, 'pids-write.txt').split():
        k = json.loads(read(c['codes'], f'{pid}.json')); ids = k.get('finding_ids') or []
        if k.get('outcome') == 'seated' and not ids: return f'{pid} has a position that cites no act'
        if k.get('outcome') != 'seated' and ids:
            p = watch(os.path.join(findings_dir(), f'{pid}.json'))
            have = {f['id']: f for f in json.load(open(p, encoding='utf-8'))['findings']} if os.path.exists(p) else {}
            gone = [i for i in ids if i not in have]
            if gone: return f'{pid}: cited act {gone[0][:12]} is not in the source store'
            ids = [i for i in ids if have[i].get('kind') != 'own-words']
        cited += len(ids)
    return '' if cited == votes else f'the results cite {cited} act(s), but {votes} vote(s) were compared: every cited act must be compared'


def motion_problem(b, d):
    """'' when nobody in the batch has a position, and every act their results cite is a motion the person made, taken from
    official minutes on a government site and compared; else what is wrong. Campaign finance (2027-01-01): a motion explains
    a record and never places anybody. What each cited act is comes from the source store, not from the batch."""
    c = json.loads(read(b, 'recipe.json'))
    if c.get('topic') != 'campaign-finance': return f'{MOTION_CF} covers campaign-finance only, not {c.get("topic")}'
    if d['roll_calls_compared'] or d['member_votes_compared']: return f'{MOTION_CF} covers a batch without votes only: this one has votes'
    if d.get('cosponsorships_compared') or d.get('cosponsor_names_not_found'): return f'{MOTION_CF} covers a batch that rests on motions alone'
    miss, n, cited = d.get('motion_names_not_found'), d.get('motions_compared'), 0
    if not isinstance(miss, list): return 'desk-check.json: `motion_names_not_found` must be a list (empty when the minutes name every mover)'
    if miss: return f'{len(miss)} motion(s) not found under the person\'s name in the minutes, hold those people: ' + '; '.join(str(x)[:80] for x in miss[:3])
    if type(n) is not int or n < 1: return 'desk-check.json: motions_compared must be the true count, 1 or more'
    placed = [r['full_name'] for r in placed_rows(b)]
    if placed: return f'{MOTION_CF} never places anybody, but research.csv places ' + '; '.join(placed[:6])
    for pid in read(b, 'pids-write.txt').split():
        k = json.loads(read(c['codes'], f'{pid}.json')); ids = k.get('finding_ids') or []
        if k.get('outcome') != 'doesnt-fit': return f'{pid} has the outcome {k.get("outcome")!r}: {MOTION_CF} covers doesnt-fit only'
        if not ids: return f'{pid} cites no act'
        p = watch(os.path.join(findings_dir(), f'{pid}.json'))
        have = {f['id']: f for f in json.load(open(p, encoding='utf-8'))['findings']} if os.path.exists(p) else {}
        for i in ids:
            f = have.get(i)
            if f is None: return f'{pid}: cited act {i[:12]} is not in the source store'
            if f.get('kind') != 'record' or f.get('act') != 'other' or not re.search(r'\bmotion\b', f.get('motion') or '', re.I) or not re.search(r'\b(motion|moved)\b', f.get('passage') or '', re.I):
                return f'{pid} cites {f.get("act") or f.get("kind")!r} that is not a motion: this ruling covers motions only'
            if not re.match(r'https?://([\w-]+\.)+gov/', f.get('url') or ''): return f'{pid}: the motion is not from a government site (.gov): {(f.get("url") or "")[:80]}'
        cited += len(ids)
    return '' if cited == n else f'the results cite {cited} act(s), but {n} motion(s) were compared: every cited act must be compared'


def placed_rows(b):
    import csv, io
    return [r for r in csv.DictReader(io.StringIO(read(b, 'research.csv'))) if (r.get('value') or '').strip() not in ('', '0')]


def unskipped(b, names):
    sk = watch(os.path.join(b, 'approve-skip.txt'))
    skip = {l.strip() for l in open(sk)} if os.path.exists(sk) else set()
    return sorted(n for n in names if n not in skip)


def uncompared_allowed(b, d):
    """(True, why) when a ruling lets this one batch be written with fewer than two roll calls compared. The ruling file
    lists the batches as `<topic>/<batch folder>`, or covers its whole topic; no other batch passes, whatever its
    desk-check.json says."""
    rid = d.get('uncompared_ruling')
    path = {UNCOMPARED: UNCOMPARED_RULING, SIGNATURES: SIGNATURES_RULING, SIGNATURES_SV: SIGNATURES_SV_RULING, SPONSOR_LISTS: SPONSOR_LISTS_RULING,
            OWN_WORDS_SSM: OWN_WORDS_SSM_RULING, OWN_WORDS_CF: OWN_WORDS_CF_RULING, MOTION_CF: MOTION_CF_RULING, OWN_WORDS_SV: OWN_WORDS_SV_RULING, ONE_CALL: ONE_CALL_RULING, SIGNATURES_CF: SIGNATURES_CF_RULING, ONE_CALL_CF: ONE_CALL_CF_RULING}.get(rid) if isinstance(rid, str) else None
    if path is None: return False, f'desk-check.json: uncompared_ruling is {rid!r}, not {UNCOMPARED!r}, {SIGNATURES!r}, {SIGNATURES_SV!r}, {SPONSOR_LISTS!r}, {OWN_WORDS_SSM!r}, {OWN_WORDS_CF!r}, {MOTION_CF!r}, {OWN_WORDS_SV!r}, {ONE_CALL!r}, {SIGNATURES_CF!r} or {ONE_CALL_CF!r}'
    p = watch(path)
    if not os.path.exists(p): return False, f'{rid} is missing'
    t = open(p, encoding='utf-8').read()
    fm = re.match(r'---\n(.*?)\n---\n', t, re.S)
    if not fm or not re.search(r'^status:\s*active\s*$', fm.group(1), re.M): return False, f'{rid} is not active'
    name = f'{json.loads(read(b, "recipe.json")).get("topic")}/{os.path.basename(os.path.abspath(b))}'
    # these eight cover every batch of their topic that meets own_words_problem, motion_problem, signatures_problem or one_call_problem; the others name each batch
    if rid not in (OWN_WORDS_SSM, OWN_WORDS_CF, MOTION_CF, OWN_WORDS_SV, SIGNATURES_SV, ONE_CALL, SIGNATURES_CF, ONE_CALL_CF) and f'`{name}`' not in re.findall(r'`[^`]*`', t[fm.end():]): return False, f'{rid} does not list the batch {name}'
    if not (isinstance(d.get('not_compared'), str) and d['not_compared'].strip()): return False, 'desk-check.json: `not_compared` must say which votes were not compared'
    for k in ('roll_calls_compared', 'member_votes_compared'):
        if type(d.get(k)) is not int or d[k] < 0: return False, f'desk-check.json: {k} must be the true count, 0 or more'
    if rid in (SIGNATURES, SIGNATURES_SV, SPONSOR_LISTS, SIGNATURES_CF, ONE_CALL_CF):
        bad = signatures_problem(b, d, rid)
        if bad: return False, bad
    if rid in (OWN_WORDS_SSM, OWN_WORDS_CF, OWN_WORDS_SV):
        bad = own_words_problem(b, d, rid)
        if bad: return False, bad
    if rid == MOTION_CF:
        bad = motion_problem(b, d)
        if bad: return False, bad
    if rid == ONE_CALL:
        bad = one_call_problem(b, d)
        if bad: return False, bad
    return True, f'{rid} covers {name}'


def desk_check_ok(b):
    bad = []
    dc = watch(os.path.join(b, 'desk-check.json'))
    if not os.path.exists(dc): bad.append('desk-check.json is missing: compare the roll calls that carry the most seats with the legislature\'s own record by eye first')
    else:
        d = json.load(open(dc))
        lifted, why = uncompared_allowed(b, d) if 'uncompared_ruling' in d else (False, '')
        if why and not lifted: bad.append(why)
        if not lifted:
            if not (isinstance(d.get('roll_calls_compared'), int) and d['roll_calls_compared'] >= 2): bad.append('desk-check.json: fewer than 2 roll calls compared')
            if not (isinstance(d.get('member_votes_compared'), int) and d['member_votes_compared'] > 0): bad.append('desk-check.json: no member vote compared')
        if d.get('differences') != 0: bad.append(f'desk-check.json: differences is {d.get("differences")!r}, not 0')
        if not isinstance(d.get('odd'), list): bad.append('desk-check.json: `odd` must be a list (empty when nothing is odd)')
        elif d['odd']: bad.append(f'the desk found {len(d["odd"])} thing(s) to raise: ' + '; '.join(str(x)[:120] for x in d['odd'][:3]))
    return bad


def write_ok(b): return recipe_ok(b) + desk_check_ok(b)


def _approve(b):
    """(problems, rows read in the newest read-back): standing_yes.py approve, unchanged."""
    bad = []
    v = read(b, 'verify-apply.txt')
    m = re.search(r'^SUMMARY:.*\berrors=(\d+)', v, re.M)
    if not m: blind('verify-apply.txt has no SUMMARY line: the verifier did not finish.')
    if int(m.group(1)): bad.append(f'the verifier ended with errors={m.group(1)}')
    sent = re.search(r'\bREVIEW: (\d+)', v)
    backs = sorted(gglob(os.path.join(b, 'readback-*.txt')), key=lambda p: int(re.search(r'readback-(\d+)', p).group(1)))
    if not backs: blind('no readback-N.txt: run the read-back after the write.')
    if os.path.getmtime(backs[-1]) < os.path.getmtime(os.path.join(b, 'verify-apply.txt')): bad.append('the newest read-back is older than the verifier\'s apply run')
    t = open(backs[-1]).read(); got = {}
    try:
        for name in ('outcomes', 'passages', 'review'):
            got[name] = json.loads(re.search(rf'^{name} (\[.*\])\s*$', t, re.M).group(1))
    except (AttributeError, ValueError): blind(f'{os.path.basename(backs[-1])} does not read as a read-back.')
    dry, passages = dry_counts(b)
    # The dry run counts everyone coded; the write leaves out the held and the moved. The read-back must equal what the
    # WRITE printed, and the write must equal the dry run less exactly the people left out (Mississippi: 177 and 175).
    w = re.search(r'^outcomes:\s+(\d+) \(seated (\d+), doesnt-fit (\d+), no-stance (\d+)\)', read(b, 'stage5-write-apply.txt'), re.M)
    if not w: blind('stage5-write-apply.txt has no outcomes line: the write did not finish.')
    want = {'seated': int(w.group(2)), 'doesnt-fit': int(w.group(3)), 'no-stance': int(w.group(4))}
    out_n = len(held_names(b)[0])
    # (a person held before the dry run is already out of it, so the gap is at most the number left out)
    if not 0 <= sum(dry.values()) - sum(want.values()) <= out_n:
        bad.append(f'the write wrote {sum(want.values())} outcomes, the dry run had {sum(dry.values())}, and {out_n} are held or moved: the gap is more than the people left out')
    if any(want[k] > dry[k] for k in want): bad.append(f'the write\'s outcomes {want} exceed the dry run\'s {dry}')
    have = {k: 0 for k in want}; have.update({r['outcome']: int(r['count']) for r in got['outcomes']})
    if have != want: bad.append(f'read-back outcomes {have} are not what the write wrote, {want}')
    n = sum(int(r['count']) for r in got['passages'])
    if n != passages: bad.append(f'read-back passages {n}, preview {passages}')
    states = {r['status']: int(r['count']) for r in got['review']}
    if set(states) - {'pending'}: bad.append(f'review rows are not all pending: {states}')
    # a row sent back for more research also sits at pending; approve-batch.ts leaves it there
    more = re.search(r'\bRE-RESEARCH: (\d+)', v); more = int(more.group(1)) if more else 0
    # The verifier queues a below-threshold row only: one held for its rung page or a high gate finding gets no review row
    # (fossil-fuels r47l, 2026-12-27: 3 to review, 2 back, 4 pending).
    unqueued = [m.group(1).strip() for m in re.finditer(r'^  RE-RESEARCH ([^\t\n]+)\t[^\n]*?\[([^\]\n]*)\]', v, re.M) if 'below-threshold' not in m.group(2)]
    more -= len(unqueued)
    if unqueued: bad.append(f'written, but not sent to review: {"; ".join(unqueued)}. Read the page the rung rests on, run the verifier\'s --apply again with --rung-page-checked "<name>" (a gate finding goes back to the coder), then the read-back')
    if sent and states.get('pending', 0) != int(sent.group(1)) + more:
        bad.append(f'{states.get("pending", 0)} review row(s) pending, but the verifier sent {sent.group(1)} to review and {more} back for more research')
    if more: print(f'  ({more} row(s) need more research: they stay pending after the approval. Tell the runner who.)')
    return bad, sum(len(got[k]) for k in got)


def approve_ok(b): return _approve(b)[0]


# ---- the new conditions ------------------------------------------------------------------------------------------

def c_switch(x):
    ok, why = _switch.draft_writes_free()
    return ok, 1, why


def c_recipe(x):
    bad = recipe_ok(x.b)
    return not bad, None, '; '.join(bad) or 'recipe steps 0-12 logged; checks 6, 7, 9, 10, 12 pass; PREVIEW.md newer than the gate'


def c_desk(x):
    bad = desk_check_ok(x.b)
    if bad: return False, None, '; '.join(bad)
    d = json.load(open(os.path.join(x.b, 'desk-check.json')))
    if 'uncompared_ruling' in d:
        return True, None, (f'{d["roll_calls_compared"]} roll call(s) and {d["member_votes_compared"]} member vote(s) compared, 0 differences, nothing odd; '
                            f'the two-roll-call minimum is lifted for this batch by {d["uncompared_ruling"]}. Not compared: {d["not_compared"].strip()}'
                            + (f'. {len(d["found_in_both_collections"])} sponsorship(s) not on the printed list, each in LegiScan and Open States: '
                               + '; '.join(f'{e["name"]} {e["instrument"]}' for e in d['found_in_both_collections']) if d.get('found_in_both_collections') else ''))
    return True, None, 'desk-check.json: roll calls compared by eye, 0 differences, nothing odd'


def c_draft(x):
    p = watch(os.path.join(x.b, 'season.json'))
    if not os.path.exists(p): return False, 0, 'season.json is missing: an open-season bundle (build-stance-topic-bundle.ts writes it only for a non-open season)'
    s = json.load(open(p))
    st = s.get('status') if isinstance(s, dict) else None
    return st == 'draft', 1, f'season.json: season {s.get("number") if isinstance(s, dict) else "?"} is {st!r}' + ('' if st == 'draft' else ', not draft')


def unit_code(unit):
    u = (unit or '').lower()
    return 'us' if u == 'federal' else u.split(':', 1)[-1]


def report_verdict(p):
    t = open(p, encoding='utf-8').read()
    return 'stop' if '**STOP' in t else 'pass' if '**Continue.**' in t else 'none'   # STOP first: a report holding both fails


def c_early(x):
    prof = watch(os.path.join(x.stage5, 'topic-profile.json'))
    if os.path.exists(prof):
        pr = json.load(open(prof))
        if isinstance(pr, dict) and pr.get('early_check_passed') is True: return True, 1, 'topic-profile.json: early_check_passed is true'
    reps = sorted(gglob(os.path.join(x.stage5, 'early-check*.md')), key=lambda p: (os.path.getmtime(p), p))
    if not reps: return False, 0, f'no early-check*.md in {x.stage5} and no early_check_passed in the profile: no draft write before the early check passes'
    xx = unit_code(x.recipe.get('unit'))
    own = [p for p in reps if re.match(rf'^early-check-{re.escape(xx)}(\d+|-.+)?\.md$', os.path.basename(p))]
    verdicts = {p: report_verdict(p) for p in reps}
    if own:
        v = verdicts[own[-1]]
        return v == 'pass', len(reps), f'{os.path.basename(own[-1])} (the unit\'s newest early check) ' + ('says Continue' if v == 'pass' else 'says STOP' if v == 'stop' else 'gives no verdict')
    passed = [p for p in reps if verdicts[p] == 'pass']
    ok = bool(passed) and verdicts[reps[-1]] != 'stop'
    return ok, len(reps), (f'no early check of {xx}; {os.path.basename(passed[-1])} says Continue and the newest report is no STOP' if ok
                           else f'no early check of {xx}, and ' + ('the newest report says STOP' if passed else 'no report says Continue'))


def open_bill_splits(research):
    """{person id: [item id]} for every open bill-split item in <research>/waiting.jsonl (waiting.open_items: last line
    per id wins; open = closed is null; no file = no items). A line that does not read gives no verdict."""
    import waiting
    watch(waiting.path_of(research))
    try: items = waiting.open_items(research)
    except waiting.BadList as e: blind(str(e))
    out = {}
    for it in items:
        if it.get('kind') == 'bill-split':
            for pid in it.get('people') or []: out.setdefault(pid, []).append(it['id'])
    return out


def c_held(x):
    import one_person
    p = os.path.join(x.b, 'pids-write.txt')
    if not os.path.exists(p): blind('pids-write.txt is missing: run the dry run (write-batch.sh writes it) first.')
    ids = [l.strip() for l in open(p) if l.strip()]
    for f in ('one-person-cases.tsv', 'one-person-released.tsv'): watch(os.path.join(x.stage5, f))
    cases = one_person.held(x.stage5)
    splits = open_bill_splits(x.research)
    out = set()
    for f in ('held.txt', 'moved.txt'):
        q = watch(os.path.join(x.b, f))
        if os.path.exists(q): out |= {l.strip() for l in open(q) if l.strip()}
    bad = []
    for pid in ids:
        if pid in cases: bad.append(f'{pid} (one-person case: {",".join(cases[pid])})')
        if pid in splits: bad.append(f'{pid} (open bill-split: {",".join(splits[pid])})')
        if pid in out: bad.append(f'{pid} (in held.txt or moved.txt)')
    q = watch(os.path.join(x.b, 'pids.txt'))
    if os.path.exists(q):   # the write makes pids-write.txt afresh, so a list older than the batch hides people from this check
        gone = [l.strip() for l in open(q) if l.strip() and l.strip() not in {*ids, *out, *cases}]
        if gone: return False, len(ids), f'pids-write.txt is older than the batch: {len(gone)} person(s) of pids.txt are neither in it nor held. Run the dry run again (write-batch.sh … 2), then this check.'
        want = [l.strip() for l in open(q) if l.strip() and l.strip() not in {*out, *cases}]
        if not bad and want != ids:   # the write replaces the list after this check hashed it, and the approval then refuses a batch already in the database
            return False, len(ids), 'pids-write.txt is not the list the write will make from pids.txt (other people, or another order). Run the dry run again (write-batch.sh … 2), then this check.'
    return not bad, len(ids), (f'{len(bad)} held person(s) in pids-write.txt: ' + '; '.join(bad[:6]) + (' …' if len(bad) > 6 else '')) if bad \
        else f'none of {len(ids)} id(s) in pids-write.txt is held'


def c_approve(x):
    bad, n = _approve(x.b)
    return not bad, n, '; '.join(bad) or 'the write ran clean and the read-back equals it; every review row pending'


def own_words_path():
    """(the own-words ruling to read, a note when an override was set and ignored). STAGE5_OWN_WORDS_FILE is honoured
    only in test mode (STAGE5_TEST=1), like STAGE5_SWITCH_FILE: outside it, one environment variable must not be able
    to retire the own-words hold."""
    o = os.environ.get('STAGE5_OWN_WORDS_FILE')
    if o and _switch.test_mode(): return os.path.abspath(o), f' (ruling file {o}: STAGE5_OWN_WORDS_FILE, test mode)'
    return OWN_WORDS_RULING, (' (STAGE5_OWN_WORDS_FILE is set but ignored outside test mode)' if o else '')


def own_words_retired(topic):
    p = watch(own_words_path()[0])
    if not os.path.exists(p): return False, f'{p} is missing'
    t = open(p, encoding='utf-8').read()
    fm = re.match(r'---\n(.*?)\n---\n', t, re.S)
    if not fm or not re.search(r'^status:\s*active\s*$', fm.group(1), re.M): return False, 'stage5.own-words-hold is not active'
    ok = re.search(rf'\*\*Retired for `{re.escape(topic)}`\*\*', t) is not None
    return ok, f'the own-words hold is {"retired" if ok else "not retired"} for {topic}'


def own_words_levels(x):
    """topic-profile.json "own_words_levels": the roster levels whose every seat on this topic is an own-words seat."""
    p = watch(os.path.join(x.stage5, 'topic-profile.json')) if x.stage5 else None
    if not p or not os.path.exists(p): return []
    try: v = json.load(open(p, encoding='utf-8')).get('own_words_levels')
    except (ValueError, AttributeError): blind('topic-profile.json does not read as a JSON object.')
    if v is None: return []
    if not isinstance(v, list) or not all(isinstance(l, str) and l for l in v): blind('topic-profile.json own_words_levels is not a list of level names.')
    return v


def roster_name(raw):
    """A roster name as the other tools read it. The roster is read raw (a lone quote mark must not swallow lines), so a
    name written the CSV way, "Henry C. ""Hank"" Johnson, Jr.", is unwrapped here."""
    n = raw.strip()
    return n[1:-1].replace('""', '"').strip() if len(n) > 1 and n[0] == n[-1] == '"' else n


def names_at_levels(x, levels, names):
    """The names among `names` that the roster has at one of `levels`. A name the roster lacks, or a level no roster row
    has (a typo would hold nobody), gives no verdict. Two people can share a name, so when the batch's pids.txt lists one
    of them, only that person's level counts (Senators Padilla and Young were read as local namesakes, 2026-12-24)."""
    import csv
    p = watch(os.path.join(x.stage5, 'roster.tsv'))
    if not os.path.exists(p): blind('roster.tsv is missing, and topic-profile.json names own_words_levels.')
    ids = watch(os.path.join(x.b, 'pids.txt'))
    ids = {l.strip() for l in open(ids)} - {''} if os.path.exists(ids) else set()
    at, mine, known = {}, {}, set()
    for r in csv.DictReader(open(p, newline='', encoding='utf-8'), delimiter='\t', quoting=csv.QUOTE_NONE):
        name, level = roster_name(r.get('full_name') or ''), (r.get('level') or '').strip()
        at.setdefault(name, set()).add(level); known.add(level)
        if (r.get('politician_id') or '').strip() in ids: mine.setdefault(name, set()).add(level)
    if set(levels) - known: blind(f'own_words_levels names {sorted(set(levels) - known)}, which no roster.tsv row has (levels there: {sorted(known)}).')
    lost = sorted(n for n in names if n.strip() not in at)
    if lost: blind(f'{len(lost)} seated name(s) in research.csv are not in roster.tsv, so their level is unknown.')
    return {n for n in names if mine.get(n.strip(), at[n.strip()]) & set(levels)}


OFFICE_WORDS = re.compile(r'\brungs?\b|\bladder\b|\bbill table\b|\bcounted (?:yes |no )?(?:acts?|votes?|record)\b|\bnear-unanimous\b|\bmulti-subject\b', re.I)
def c_plain(x):
    """OFFICE_WORDS is the list of officeWords() in scripts/lib/stage5RecordRule.ts; check_tools.py compares the two."""
    import csv
    p = os.path.join(x.b, 'research.csv')
    if not os.path.exists(p): blind('research.csv is missing.')
    rows = list(csv.DictReader(open(p, newline='')))
    seated = [r for r in rows if (r.get('value') or '').strip() not in ('', '0')]
    bad = []
    for r in seated:
        m = OFFICE_WORDS.search(re.sub(r'"[^"]*"|\u201c[^\u201d]*\u201d', '""', r.get('reasoning') or ''))
        if m: bad.append(f'{r.get("full_name", "")} ("{m.group(0)}")')
    return not bad, len(rows), (f'{len(bad)} placed text(s) use our working words, which voters would read; reword them in research.csv and run the recipe again: '
                                + '; '.join(bad[:6])) if bad else f'none of {len(seated)} placed text(s) uses our working words'


def c_same_text(x):
    import csv
    p, q = os.path.join(x.b, 'research.csv'), os.path.join(x.b, 'politicians.json')
    for f in (p, q):
        if not os.path.exists(f): blind(f'{os.path.basename(f)} is missing.')
    ids = {}
    for r in json.load(open(q)): ids.setdefault(r['full_name'], set()).add(r['politician_id'])
    changed = set()
    for f in ('overrides.json', 'overrides-applied.json'):
        g = os.path.join(x.b, f)
        if not os.path.exists(g): continue
        o = json.load(open(g))
        rows = o.get('trims', []) + o.get('applied', []) if isinstance(o, dict) else o
        changed |= {(t.get('name') if isinstance(t, dict) else t[1]) for t in rows}
    rows = list(csv.DictReader(open(p, newline='')))
    seated = [r for r in rows if (r.get('value') or '').strip() not in ('', '0', '0.0')]
    bad, none = [], 0
    for r in seated:
        n = r.get('full_name', '')
        codes = [c for c in (os.path.join(x.stage5, 'codes', f'{i}.json') for i in ids.get(n, ())) if os.path.exists(c)]
        if not codes: none += 1; continue
        if n in changed: continue
        if not any((json.load(open(c)).get('reasoning') or '').strip() == (r.get('reasoning') or '').strip() for c in codes): bad.append(n)
    return not bad, len(rows), (f'{len(bad)} placed text(s) in research.csv are not the text of the code file, and no override says why '
                                '(did a rebuild stop half way? read recipe-*.log for FAILED): ' + '; '.join(bad[:6])) if bad else (
        f'{len(seated)} placed text(s): each is its code file\'s text or a recorded override' + (f'; {none} without a code file' if none else ''))


def c_own_words(x):
    import csv
    p = os.path.join(x.b, 'research.csv')
    if not os.path.exists(p): blind('research.csv is missing.')
    rows = list(csv.DictReader(open(p, newline='')))
    seated = [r for r in rows if (r.get('value') or '').strip() not in ('', '0')]
    seats = {r.get('full_name', '') for r in seated if (r.get('evidence_type') or '').strip() == 'statement'}
    levels = own_words_levels(x)
    if levels: seats |= names_at_levels(x, levels, {r.get('full_name', '') for r in seated})
    # A signed paper is typed `record`, but a batch written under the own-words ruling stays in review whole.
    dc = watch(os.path.join(x.b, 'desk-check.json'))
    if os.path.exists(dc) and json.load(open(dc)).get('uncompared_ruling') == OWN_WORDS_SSM: seats |= {r.get('full_name', '') for r in seated}
    seats = sorted(seats)
    topic = x.recipe.get('topic') or ''
    retired, why = own_words_retired(topic)
    why += own_words_path()[1]
    watch(os.path.join(x.b, 'approve-skip.txt'))
    if not seats: return True, len(rows), f'no own-words seat in {len(rows)} row(s)'
    if retired: return True, len(rows), f'{len(seats)} own-words seat(s); {why}'
    sk = watch(os.path.join(x.b, 'approve-skip.txt'))
    skip = {l.strip() for l in open(sk)} if os.path.exists(sk) else set()
    left = [s for s in seats if s not in skip]
    return not left, len(rows), (f'{why}, and {len(left)} own-words seat(s) are not in approve-skip.txt: ' + '; '.join(left[:6])) if left \
        else f'{why}; all {len(seats)} own-words seat(s) are in approve-skip.txt'


# summary-write

def newest_check_db(b):
    fs = gglob(os.path.join(b, 'check-db-*.txt'))
    num = lambda p: int(m.group(1)) if (m := re.search(r'check-db-(\d+)\.txt$', p)) else -1
    fs = [p for p in fs if num(p) >= 0]
    if not fs: blind('no check-db-<N>.txt: run summary-write.ts --check-db and save what it prints.')
    return max(fs, key=lambda p: (num(p), os.path.getmtime(p)))


def summaries(b):
    p = os.path.join(b, 'summaries.jsonl')
    if not os.path.exists(p): blind('summaries.jsonl is missing.')
    try: return [json.loads(l) for l in open(p, encoding='utf-8').read().splitlines() if l.strip()]
    except ValueError: blind('summaries.jsonl is not JSON lines.')


def check_db(b):
    t = open(newest_check_db(b), encoding='utf-8').read()
    m = re.search(r'^passed (\d+), held (\d+), failed (\d+), (?:withheld|for the runner to rule on) (\d+)', t, re.M)
    if not m: blind(f'{os.path.basename(newest_check_db(b))} has no "passed P, held H, failed F" line.')
    ids = lambda label: [s.strip() for s in (re.search(rf'^would {label} \d+:(.*)$', t, re.M) or [None, ''])[1].split(',') if s.strip()]
    return t, [int(g) for g in m.groups()], ids('update'), ids('create blank rows for'), re.findall(r'^REFUSED (\S+):', t, re.M)


def c_check_db_after(x):
    p = newest_check_db(x.b); t = open(p, encoding='utf-8').read()
    s = watch(os.path.join(x.b, 'summaries.jsonl'))
    if not os.path.exists(s): blind('summaries.jsonl is missing.')
    later = [q for q in [s, *gglob(os.path.join(x.b, 'claude-checks', '*.json'))] if os.path.getmtime(q) > os.path.getmtime(p)]
    bad = []
    if 'check-db: rolled back' not in t: bad.append(f'{os.path.basename(p)} has no "check-db: rolled back" line: the check did not finish')
    if later: bad.append(f'{os.path.basename(p)} is older than {", ".join(os.path.relpath(q, x.b) for q in later[:3])}: run --check-db again')
    return not bad, len(t.splitlines()), '; '.join(bad) or f'{os.path.basename(p)} ran after the newest assemble and check'


def c_counts(x):
    _, (p, h, f, w), upd, new, refused = check_db(x.b)
    pv = open(os.path.join(x.b, 'PREVIEW.md'), encoding='utf-8').read() if os.path.exists(os.path.join(x.b, 'PREVIEW.md')) else blind('PREVIEW.md is missing.')
    m = re.search(r'^(\d+) of (\d+) passed every check', pv, re.M)
    if not m: blind('PREVIEW.md has no "P of T passed every check" line.')
    pp, tt = int(m.group(1)), int(m.group(2))
    bad = []
    if pp != p or tt != p + h + f + w: bad.append(f'check-db says passed {p} of {p + h + f + w}, PREVIEW.md says {pp} of {tt}')
    if len(upd) + len(new) + len(refused) != p: bad.append(f'check-db would update {len(upd)}, create {len(new)} and refuse {len(refused)}, but passed {p}')
    return not bad, p + h + f + w, '; '.join(bad) or f'check-db and PREVIEW.md agree: {p} of {tt} passed'


def to_write(x):
    _, _, upd, new, _ = check_db(x.b)
    rows = {r.get('politician_id'): r for r in summaries(x.b)}
    missing = [i for i in upd + new if i not in rows]
    if missing: blind(f'the check-db names {len(missing)} id(s) that are not in summaries.jsonl: {", ".join(missing[:3])}')
    return [rows[i] for i in upd + new]


def c_two_checks(x):
    rows = to_write(x)
    by = {}
    for f in gglob(os.path.join(x.b, 'claude-checks', '*.json')):
        try: v = json.load(open(f, encoding='utf-8'))
        except ValueError: continue
        items = v if isinstance(v, list) else [v]
        for i, c in enumerate(items):
            if not isinstance(c, dict) or c.get('family') != 'claude': continue
            name = c.get('checker') or f'claude-subagent:{os.path.basename(f)[:-5]}' + (f'#{i + 1}' if len(items) > 1 else '')
            by.setdefault((c.get('politician_id'), c.get('text_sha256')), {})[name] = c.get('verdict') == 'pass' and all(
                s.get('verdict') != 'fail' for s in c.get('sentences') or [])
    bad = []
    for r in rows:
        got = by.get((r.get('politician_id'), r.get('sha256')), {})
        passing = [k for k, ok in got.items() if ok]
        if len(passing) < 2: bad.append(f'{r.get("politician_id")}: {len(passing)} passing claude check(s) on its text, not 2')
    return not bad, len(rows), (f'{len(bad)} summary(ies) to write lack two Claude checks: ' + '; '.join(bad[:4])) if bad \
        else f'each of {len(rows)} summary(ies) to write has two passing Claude checks'


def c_code_unchanged(x):
    rows = to_write(x)
    bad = []
    t = check_db(x.b)[0]
    hm = watch(os.path.join(x.b, 'held.md'))
    if 'code changed since check' in t or (os.path.exists(hm) and 'code changed since check' in open(hm, encoding='utf-8').read()):
        bad.append('a "code changed since check" line in the check-db output or held.md')
    for r in rows:
        cp = os.path.join(x.stage5, 'codes', f'{r.get("politician_id")}.json')
        if not os.path.exists(watch(cp)): bad.append(f'{r.get("politician_id")}: code file missing')
        elif sha256(cp) != r.get('code_sha256'): bad.append(f'{r.get("politician_id")}: code file changed since summary-assemble')
    return not bad, len(rows), '; '.join(bad[:5]) or f'the code of each of {len(rows)} summary(ies) to write is as it was checked'


# source-batch

def c_verifier(x):
    t = read(x.b, 'verify-dry-run.txt')
    m = re.search(r'AUTO-PUSH: (\d+)\s+UNCHANGED: (\d+)\s+REVIEW: (\d+)\s+RE-RESEARCH: (\d+)', t)
    if not m: blind('verify-dry-run.txt has no counts line: the verifier did not finish.')
    n = sum(int(g) for g in m.groups())
    bad = []
    if int(m.group(4)): bad.append(f'the verifier sent {m.group(4)} row(s) back for more research')
    if '(dry-run' not in t: bad.append('verify-dry-run.txt is not a dry run')
    if 'mode: --auto-push' in t: bad.append('the dry run used --auto-push: a draft batch is review-all')
    return not bad, n, '; '.join(bad) or m.group(0)


def c_gate(x):
    t = read(x.b, 'gate-output-final.txt')
    m = re.search(r'stance-gate: (\d+) rows · high=(\d+)', t)
    if not m: blind('gate-output-final.txt has no stance-gate line.')
    return int(m.group(2)) == 0, int(m.group(1)), m.group(0)


def c_audit(x):
    t = read(x.b, 'audit-output.txt')
    ok = re.search(r'^OK: all (\d+) (?:valued )?row\(s\) name an instrument', t, re.M)
    fail = re.search(r'^FAIL: .*', t, re.M)
    n = int(ok.group(1)) if ok else 0
    if fail: return False, max(n, 1), fail.group(0)[:200]
    if not ok: return False, 0, 'audit-output.txt has no "OK: all N" line (save stdout and stderr: 2>&1)'
    return True, n, ok.group(0)


CONDITIONS = {
    'batch-write': [('switch', c_switch), ('recipe-checks', c_recipe), ('desk-check', c_desk), ('draft-season', c_draft),
                    ('early-check-passed', c_early), ('no-held-person', c_held),
                    ('plain-words', c_plain), ('texts-are-the-codes', c_same_text)],
    'batch-approve': [('switch', c_switch), ('write-and-readback', c_approve), ('draft-season', c_draft),
                      ('own-words-skipped-unless-blind-check-passed', c_own_words)],
    'summary-write': [('switch', c_switch), ('check-db-after-assemble', c_check_db_after), ('check-db-counts-match-preview', c_counts),
                      ('two-claude-checks', c_two_checks), ('code-unchanged-since-check', c_code_unchanged)],
    'source-batch': [('switch', c_switch), ('verifier-dry-run', c_verifier), ('stance-gate', c_gate),
                     ('audit-chair-evidence', c_audit), ('draft-season', c_draft)],
}


class Ctx:
    def __init__(self, b, stage5=None, research=None, need_recipe=True, summary=False):
        self.b = b
        self.recipe = {}
        if need_recipe:
            self.recipe = json.loads(read(b, 'recipe.json'))
        s = stage5 or self.recipe.get('stage5') or (os.path.dirname(os.path.dirname(b)) if summary else None)
        self.stage5 = os.path.abspath(s) if s else None
        self.research = os.path.abspath(research) if research else (os.path.dirname(self.stage5) if self.stage5 else None)


def write_inputs(which, x):
    """Files the write itself reads that no condition opens, so an edit after the check makes the log stale.
    batch-write / batch-approve: topic-stage5-write.ts (via write-batch.sh) reads <stage5>/roster.tsv, the code file of
    each person written (<stage5>/codes/<id>.json for the ids in pids-write.txt), <stage5>/quote-checks.jsonl and the
    batch's skip-ids.txt / pids.txt; verify-stance-research.ts --dir <batch> reads stances.csv, evidence.csv,
    research.csv, gate-findings.json, topics.json and sources.json. (Each person's findings file in the shared source
    store is read too; it lives outside the research folder and is not hashed.)
    summary-write: summary-write.ts reads summaries.jsonl, people.json, checks.jsonl, claude-checks/*.json and
    rulings.jsonl, and the code file of each summary's person.
    source-batch: verify-stance-research.ts --dir <batch> as above."""
    b, S = x.b, x.stage5
    verify = ['stances.csv', 'evidence.csv', 'research.csv', 'gate-findings.json', 'topics.json', 'sources.json']
    if which in ('batch-write', 'batch-approve'):
        out = [os.path.join(b, f) for f in verify + ['skip-ids.txt', 'pids.txt', 'pids-write.txt']]
        if S:
            # topic-stage5-write.ts reads and parses EVERY <research>/stage5/codes/*.json, then keeps the topic's codes of
            # roster people: all are hashed, and the folder's listing is a glob, so a new code file stales the log too
            out += [os.path.join(S, 'roster.tsv'), os.path.join(S, 'quote-checks.jsonl')] + gglob(os.path.join(S, 'codes', '*.json'))
        return out
    if which == 'summary-write':
        out = [os.path.join(b, f) for f in ('summaries.jsonl', 'people.json', 'checks.jsonl', 'rulings.jsonl')]
        out += gglob(os.path.join(b, 'claude-checks', '*.json'))
        if S and os.path.exists(os.path.join(b, 'summaries.jsonl')):
            try: out += [os.path.join(S, 'codes', f'{r.get("politician_id")}.json') for r in summaries(b)]
            except NoVerdict: pass
        return out
    return [os.path.join(b, f) for f in verify]


def run_set(which, b, stage5=None, research=None):
    """[(name, held, examined, detail)], {abs path: sha256 | 'absent'}, {abs pattern: [abs paths]}. Raises NoVerdict."""
    global TRACK, GLOBS
    GLOBS = {}
    if not os.path.isdir(b): blind(f'{b} is not a folder.')
    if not [f for f in os.listdir(b) if not f.startswith('auto-yes-')]: blind(f'{b} is empty.')
    x = Ctx(b, stage5, research, need_recipe=which in ('batch-write', 'batch-approve'), summary=which == 'summary-write')
    if which in ('batch-write', 'summary-write') and not x.stage5: blind('no stage5 folder: give --stage5.')
    out, paths = [], set()
    for name, f in CONDITIONS[which]:
        with Track() as tr:
            TRACK = tr
            try: held, n, detail = f(x)
            except NoVerdict as e: raise NoVerdict(f'{name}: {e}')
            except SystemExit as e: raise NoVerdict(f'{name}: a reader stopped (exit {e.code}).')
            except Exception as e: raise NoVerdict(f'{name}: {type(e).__name__}: {e}')
            finally: TRACK = None
        # the switch is read again by every --auto write (verify_log), so its file is not hashed here
        own = set() if name == 'switch' else {p for p in tr.paths if not os.path.basename(p).startswith('auto-yes-') and not p.endswith('.py')}
        if n is None: n = sum(1 for p in own if os.path.isfile(p))
        if held and n == 0: raise NoVerdict(f'{name}: it would hold, but it examined nothing.')
        out.append((name, bool(held), int(n), detail)); paths |= own
    paths |= {os.path.abspath(p) for p in write_inputs(which, x)}
    files = {p: (sha256(p) if os.path.isfile(p) else 'absent') for p in sorted(paths) if not os.path.isdir(p)}
    globs, GLOBS = GLOBS, None
    return out, files, globs


def log_path(b, which): return os.path.join(b, f'auto-yes-{which}.json')


def main(argv=None):
    a = list(sys.argv[1:] if argv is None else argv)
    opt = lambda k: (a[a.index(k) + 1] if k in a and a.index(k) + 1 < len(a) else None)
    no_log = '--no-log' in a
    stage5, research = opt('--stage5'), opt('--research')
    pos = [v for i, v in enumerate(a) if not v.startswith('--') and (i == 0 or a[i - 1] not in ('--stage5', '--research'))]
    if len(pos) != 3 or pos[0] != 'check' or pos[1] not in SETS: print(USAGE); sys.exit(2)
    which, b = pos[1], os.path.abspath(pos[2])
    try: conds, files, globs = run_set(which, b, stage5, research)
    except NoVerdict as e:
        if os.path.isdir(b) and os.path.exists(log_path(b, which)) and not no_log: os.remove(log_path(b, which))
        print(f'auto yes ({which}): NO VERDICT. {e} Nothing may be written under this check set.'); sys.exit(2)
    ok = all(h for _, h, _, _ in conds)
    log = {'set': which, 'version': VERSION, 'ruling': RULING, 'at': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'),
           'conditions': [{'name': n, 'held': h, 'examined': k, 'detail': d} for n, h, k, d in conds],
           'files': {os.path.relpath(p, b): s for p, s in files.items()},
           'globs': {os.path.relpath(g, b): [os.path.relpath(p, b) for p in fs] for g, fs in globs.items()},
           'rulings': {'switch': os.path.abspath(_switch.ruling_path()[0]),
                       'own_words': own_words_path()[0] if which == 'batch-approve' else None}, 'ok': ok}
    if not no_log:
        with open(log_path(b, which), 'w') as fh: json.dump(log, fh, indent=1); fh.write('\n')
    bad = [c for c in conds if not c[1]]
    for n, h, k, d in conds: print(f'  {"held" if h else "FAIL"}  {n} (examined {k}): {d}')
    if bad:
        print(f'auto yes ({which}): {len(bad)} condition(s) do NOT hold. Nothing may be written under this check set.')
        for n, _, _, d in bad: print(f'- {n}: {d}')
        sys.exit(1)
    print(f'auto yes ({which}): every condition holds; {len(files)} file(s) hashed' + ('' if no_log else f' in {log_path(b, which)}') + '.')
    sys.exit(0)


def verify_log(path, want_set):
    """Problems with using the log at `path` for a `want_set` write; [] = usable."""
    try: log = json.load(open(path, encoding='utf-8'))
    except (OSError, ValueError) as e: return [f'the log {path} cannot be read: {e}']
    if not isinstance(log, dict): return [f'the log {path} is not an object']
    bad = []
    if log.get('set') != want_set: bad.append(f'the log is for {log.get("set")!r}, not {want_set!r}')
    if log.get('version') != VERSION: bad.append(f'the log is version {log.get("version")!r}, not {VERSION}')
    if log.get('ruling') != RULING: bad.append(f'the log names ruling {log.get("ruling")!r}, not {RULING}')
    conds = log.get('conditions')
    if not isinstance(conds, list) or not conds: bad.append('the log has no conditions')
    else:
        want_names = [n for n, _ in CONDITIONS.get(want_set, [])]
        got_names = [c.get('name') if isinstance(c, dict) else None for c in conds]
        if got_names != want_names:
            bad.append(f'the log lists conditions {got_names}, not every condition of {want_set}: {want_names}')
        for c in conds:
            if not isinstance(c, dict):
                bad.append(f'a condition entry is not an object: {str(c)[:60]}'); continue
            if c.get('held') is not True: bad.append(f'condition {c.get("name")} did not hold')
            if not (isinstance(c.get('examined'), int) and c['examined'] > 0): bad.append(f'condition {c.get("name")} examined nothing')
    if log.get('ok') is not True: bad.append('the log is not ok')
    files = log.get('files')
    if not isinstance(files, dict) or not files: bad.append('the log hashed no file')
    else:
        base = os.path.dirname(os.path.abspath(path))
        for rel, want in files.items():
            p = os.path.normpath(os.path.join(base, rel))
            if want == 'absent':
                if os.path.exists(p): bad.append(f'{rel} appeared since the check')
            elif not os.path.isfile(p): bad.append(f'{rel} is gone since the check')
            elif sha256(p) != want: bad.append(f'{rel} changed since the check')
    req = REQUIRED.get(want_set, {})
    if isinstance(files, dict):
        for rel in req.get('files', ()):
            if not re.fullmatch(r'[0-9a-f]{64}', str(files.get(rel, ''))): bad.append(f'the log does not hash {rel}, which every {want_set} check reads')
        for rel in req.get('maybe', ()):
            if rel not in files: bad.append(f'the log does not record {rel} (present or absent), which every {want_set} check reads')
    for pat in req.get('globs', ()):
        if not isinstance(log.get('globs'), dict) or pat not in log['globs']: bad.append(f'the log does not list the files matching {pat}')
    rul = log.get('rulings')
    if not isinstance(rul, dict) or not rul.get('switch'): bad.append('the log does not record its ruling files')
    elif not _switch.test_mode():
        if os.path.abspath(rul['switch']) != os.path.abspath(SWITCH_RULING): bad.append(f'the log read the switch from {rul["switch"]}, not the repo\'s ruling')
        if rul.get('own_words') and os.path.abspath(rul['own_words']) != os.path.abspath(OWN_WORDS_RULING):
            bad.append(f'the log read the own-words hold from {rul["own_words"]}, not the repo\'s ruling')
    if want_set == 'batch-approve' and isinstance(rul, dict) and not rul.get('own_words'): bad.append('the log does not record the own-words ruling it read')
    globs = log.get('globs')
    if not isinstance(globs, dict): bad.append('the log has no globs map')
    else:
        base = os.path.dirname(os.path.abspath(path))
        for pat, want in globs.items():
            now = sorted(os.path.relpath(p, base) for p in glob.glob(os.path.join(base, pat)))
            new, gone = sorted(set(now) - set(want or [])), sorted(set(want or []) - set(now))
            if new or gone:
                bad.append(f'the files matching {pat} changed since the check' + (f'; new: {", ".join(new[:3])}' if new else '') + (f'; gone: {", ".join(gone[:3])}' if gone else ''))
    ok, why = _switch.draft_writes_free()
    if not ok: bad.append(f'the switch is off: {why}')
    return bad


# ---- the old standing_yes.py CLI ---------------------------------------------------------------------------------

STANDING_USAGE = 'standing_yes.py write|approve <batch dir>'


def standing_main(argv=None):
    a = [x for x in (sys.argv[1:] if argv is None else argv) if not x.startswith('--')]
    if len(a) != 2 or a[0] not in ('write', 'approve'): print(STANDING_USAGE); sys.exit(2)
    b = os.path.abspath(a[1])
    try:
        if not os.path.isdir(b): blind(f'{b} is not a folder.')
        bad = write_ok(b) if a[0] == 'write' else approve_ok(b)
    except NoVerdict as e:
        print(f'standing yes: NO VERDICT. {e} Ask the runner.'); sys.exit(2)
    if bad:
        print(f'standing yes ({a[0]}): {len(bad)} condition(s) do NOT hold. Ask the runner; do not {a[0]}.')
        for x in bad: print(f'- {x}')
        sys.exit(1)
    print(f'standing yes ({a[0]}): every condition holds. If, and only if, the runner\'s own message gave a standing yes for this state, {a[0]} now and tell them after.')
    sys.exit(0)


if __name__ == '__main__': main()
