"""Run write-recipe steps 0-12 for one batch, in order, and stop at the first step that needs a person or fails a check.

usage: python3 -I scripts/stage5/run_recipe.py <batch dir> [--from N] [--to 12] [--print] [--check-only N] [--evidence-from pre|research]
       python3 -I scripts/stage5/run_recipe.py <batch dir> --replay [--to 9] [--no-reapply] [--print]

Run from a worktree's `backend/` whose `.env` is linked to ev-accounts/backend/.env (STAGE5.md "Running them").
The batch folder holds `recipe.json`, written once by hand:

  {"stage5": "<abs>/stage5", "topic": "gun-policy", "unit": "state:mo", "level": "state", "state": "MO",
   "roster": "<abs>/stage5/roster.tsv", "codes": "<abs>/stage5/codes", "saved_root": "<abs>/.planning/research",
   "votes": "legiscan" | "legiscan-plan" | "iga" | "ma" | "federal" | "none", "official_host": "house.mo.gov",
   "max_urls": 20, "legiscan_args": "--session-start odd"}     (legiscan_args optional: extra state_legiscan.py flags;
   "no_page_requests": true for a batch whose pages were opened by hand and stay closed;
   "vote_states": [{"state", "official_host", "legiscan_args"}, ...] with votes "legiscan-plan", for a batch whose people
   sit in several states: step 7 reads each state's votes with its own host and flags, state_votes_multi.py)

LegiScan is read from the datasets on disk (`<stage5>/legiscan/ds/<ST>-*`) whenever they exist for the state: the run
sets LEGISCAN_DATASETS itself and spends no API call. The live API is used only when there are none, or when the
runner said yes and recipe.json holds `"legiscan_live": true`. Step 7 prints which was read and the newest roll call
on disk; a vote after that date is not in the datasets. A cited LegiScan page the datasets do not hold (a session older
than the oldest on disk) stops step 7's check and the start of steps 5 and 12, which run the verifier: with the datasets
set, the verifier fails such a line without saying why (federal-07-held, 2026-12-02: a 2013 Senate roll call).

Each step's commands are the ones STAGE5.md names. After each step a check reads what it left; the run stops on:
- a command that fails, or a check that fails (exit 2), with the file to read;
- an AGENT step (1 quote check, 5 reading the old sources) or a HAND step (2 hand rows, 6 party cuts, 9 trims),
  which print what to do and the `--from` to resume with (exit 10).
`--print` shows the commands without running them. `--check-only N` runs step N's check on the files already there.

Order rule (review 2026-11-12, change 7): a LegiScan merge after the bill-text step drops the bill-text pages. So a
run of step 7 marks step 8 stale in `recipe-log.json`, and step 9 refuses to start while step 8 is stale.
Before each step that rewrites research.csv/evidence.csv, both are copied to `research-pre-<step>.csv` /
`evidence-pre-<step>.csv` (STAGE5.md "Save a copy").

--replay (round three, 2026-11-13): after a tool fix, redo steps 7 to 9 from clean files with one command. It
1. refuses unless `research-pre-step7.csv` and `evidence-pre-step7.csv` exist and no earlier step has run since they
   were saved (then they are out of date: use `--from 7`);
2. keeps the current files once as `research-before-replay-<k>.csv` / `evidence-before-replay-<k>.csv`;
3. puts the pre-step-7 copies back, and runs step 7, `drop_held.py` (when held.txt or moved.txt names anyone), step 8,
   the saved trims (`uncite.py` when uncite.json exists, `apply_overrides.py --skip-changed` when overrides.json
   exists; `--no-reapply` leaves both out), then step 9, and on to `--to` when given.
The saved trims are research-text edits already decided for this batch, never a stance; a trim whose words are gone is
skipped and listed in overrides-applied.json. Read that list. Tools that edit evidence.csv from a gate output
(cite_named.py, quote_snippets.py) are not re-run: step 9 stops for them as usual if the gate still shows a high.
A step-7 run never overwrites the pre-step-7 copies while they are current, so the clean files survive any number of
re-runs. California (ca-01) needed this three times, each by hand.
At the end it prints the PREVIEW numbers (step 13 is still written by hand, and the write needs the runner's yes).
"""
import csv, glob, json, os, re, shutil, subprocess, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from _args import opt, positional
from _onfile import dataset_gaps, ds_state, newest_roll_call, onfile_env, sessions_on_disk

BACKEND = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
FINDINGS = os.path.join(BACKEND, 'data', 'source-store', 'findings')
TSX = 'ADMIN_INGEST_TOKEN=placeholder npx tsx --env-file=.env'
PY = 'python3 -I'
AGENT, HAND = 10, 10


class Stop(Exception):
    def __init__(self, code, msg): super().__init__(msg); self.code = code


# ---- reading what a step left ----------------------------------------------------------------------------------

def read(b, f): return open(os.path.join(b, f)).read() if os.path.exists(os.path.join(b, f)) else ''


def section_count(text, head):
    """'refused (9):' -> 9; 0 when the section is absent."""
    m = re.search(rf'^{re.escape(head)} \((\d+)\)', text, re.M)
    return int(m.group(1)) if m else 0


def gate_high(text):
    m = re.search(r'high=(\d+)', text)
    if not m: raise Stop(2, 'no "high=" line in the gate output: the gate did not finish')
    return int(m.group(1))


def json_len(b, f):
    p = os.path.join(b, f)
    if not os.path.exists(p): return 0
    x = json.load(open(p))
    return len(x) if isinstance(x, (list, dict)) else 0


def disagree(b, f):
    """Count the disagreements in a cross-check file. LegiScan's is a list of rows with `agree`; the federal one
    (federal-votes.ts) is {"table": {"agree": n, "disagree": [...]}, "house_xml": {...}}, a dict the list reading
    crashed on (federal-04-rr6, 2026-11-22)."""
    p = os.path.join(b, f)
    if not os.path.exists(p): return 0
    d = json.load(open(p))
    if isinstance(d, dict): return sum(len(v.get('disagree') or []) for v in d.values() if isinstance(v, dict))
    return sum(1 for r in d if r.get('agree') is False)


def lines(b, f): return [l for l in read(b, f).splitlines() if l.strip()]


# ---- steps -------------------------------------------------------------------------------------------------------

def steps(c, b):
    st, key, unit, lvl, state = c['stage5'], c['topic'], c['unit'], c['level'], c.get('state', '')
    scope = f"--level {lvl}" + (f" --state {state}" if lvl == 'state' and state else '')   # no state = a batch with people of several states
    host = c.get('official_host', '')
    # optional extra state_legiscan.py flags, e.g. "--session-start odd" (CA, OH: sponsor pages use the session's start year)
    la = (' ' + c['legiscan_args']) if c.get('legiscan_args') else ''
    write = f"zsh scripts/stage5/write-batch.sh {st} {b} {key} {unit}"
    gate = f"npx tsx scripts/stance-gate.ts --dir {b}"
    verify = f"{TSX} scripts/verify-stance-research.ts --dir {b} --season draft --threshold 1 --batch-id {os.path.basename(b)}"
    # Pages a person opened by hand and that stay closed: neither rehearsal, nor step 4, asks a site for anything (in-02).
    closed = bool(c.get('no_page_requests')); verify += ' --no-page-requests' if closed else ''
    votes = {
        'legiscan': [f"{TSX} scripts/stage5/legiscan-rollcalls.ts {state} {b}/legiscan/vote-pages.json {b}/legiscan/rollcall-map.json",
                     f"{PY} scripts/stage5/legiscan_pairs.py {b} {FINDINGS} --topic {key} --state {state} --host {host} --rollcalls {b}/legiscan/rollcall-map.json"],
        'legiscan-plan': [f"{PY} scripts/stage5/state_legiscan.py plan {b} {FINDINGS} --state {state} --host {host}{la}",
                          f"{TSX} scripts/stage5/legiscan-rollcalls.ts {state} {b}/legiscan/vote-pages.json {b}/legiscan/rollcall-hits.json",
                          f"{PY} scripts/stage5/state_legiscan.py pairs {b} {FINDINGS} --state {state} --host {host} --topic {key}{la}"],
        'iga': [f"{TSX} scripts/stage5/iga-votes.ts {b} {FINDINGS} --topic {key}"],
        'ma': [f"{TSX} scripts/stage5/ma-rollcall-votes.ts {b} {FINDINGS} --topic {key}"],
        'federal': [f"{TSX} scripts/stage5/federal-votes.ts {b} {FINDINGS} --topic {key}"],
        'none': [],
    }[c.get('votes', 'legiscan-plan')]
    if c.get('vote_states'):
        if c.get('votes', 'legiscan-plan') != 'legiscan-plan': raise SystemExit('"vote_states" goes with "votes": "legiscan-plan" only')
        votes = [f"{PY} scripts/stage5/state_votes_multi.py {b} {FINDINGS} --topic {key}"]
        host = ','.join(v['official_host'] for v in c['vote_states'])
    if c.get('votes') in ('legiscan', 'legiscan-plan', 'federal'):
        votes += [f"{TSX} scripts/legiscan-evidence-lines.ts --in {b}/legiscan/pairs.csv --out {b}/legiscan/legiscan-evidence.csv"]
        # Votes whose roll-call page is closed to crawlers, read from saved official pages such as a journal (Utah ut-01).
        if os.path.exists(f"{b}/official-records.json"): votes += [f"{TSX} scripts/stage5/official-lines.ts {b}"]
        votes += [f"{PY} scripts/stage5/legiscan_merge.py {b} --host {host}"]
    mx = f" --max-urls {c['max_urls']}" if c.get('max_urls') else ''
    # --evidence-from pre|research reaches step 4's build_evidence.py as --from-pre / --from-research (Utah ut-01,
    # 2026-11-15: without it a changed research.csv stopped `--from 4` and step 4 had to be run by hand).
    ev = opt('--evidence-from')
    if ev not in (None, 'pre', 'research'): raise SystemExit('--evidence-from is pre or research')
    mx += f' --from-{ev}' if ev else ''
    return {
        0: ('dry run 0', [f"{write} 0"], None),
        1: ('quote check', [], 'agent'),
        2: ('dry run again; hand rows', [f"{write} 1"], None),
        3: ('bundle', ['PIDS'], None),
        4: ('evidence', [f"{PY} scripts/stage5/build_evidence.py {b} {c['roster']} {FINDINGS}{'' if closed else ' --fetch'} {scope}{mx}",
                         f"{PY} scripts/stage5/pdf_pages.py {b}"], 'save'),
        5: ('old Season 1 sources', [f"{gate} > {b}/gate-output-0.txt || true", f"{verify} > {b}/verify-dry-run-0.txt",
                                     f"{TSX} scripts/stage5/s1-sources.ts --topic {key} {b}", 'FALLBACK'], None),
        6: ('party sweep', [f"npx tsx scripts/stage5/party-sweep.ts {b}/evidence.csv > {b}/party-sweep.jsonl"], None),
        7: ('roll calls', votes, 'save'),
        8: ('bill text', [f"{gate} > {b}/gate-output.txt || true",
                          f"{PY} scripts/stage5/bill_text_auto.py {b} {FINDINGS} --topic {key} --saved-root {c['saved_root']} --gate {b}/gate-output.txt"], 'save'),
        9: ('gate to 0 high', [f"{gate} > {b}/gate-output-final.txt || true"], None),
        10: ('party check on the research text', [f"npx tsx scripts/stage5/party-sweep.ts --research {b}/research.csv > {b}/party-sweep-research.jsonl"], None),
        11: ('audit', [f"node scripts/audit-chair-evidence.mjs --csv {b}/research.csv > {b}/audit-output.txt || true"], None),
        12: ('verifier dry run', [f"{verify} > {b}/verify-dry-run.txt"], None),
    }


def write_pids(c, b):
    """pids.txt: roster ids at this level (and state) with a code file (STAGE5.md step 3), less held.txt, moved.txt and
    every person a one-person seat case holds."""
    have = {f[:-5] for f in os.listdir(c['codes']) if f.endswith('.json')}
    held = set(lines(b, 'held.txt')) | set(lines(b, 'moved.txt'))
    # One-person seat cases (spec 6.4): a held person is never written, even with a code file on disk (one_person.py held).
    import one_person
    held |= set(one_person.held(c['stage5']))
    # A local unit names its states (local:wa, or local:ca,local:or); one that names none keeps the whole level.
    # So does a state unit (state:ca,state:or); one that names none keeps the recipe's own state.
    states = {u.split(':')[1].strip().upper() for u in (c.get('unit') or '').split(',') if u.strip().startswith(c['level'] + ':')}
    if c['level'] == 'state' and not states: states = {c['state'].upper()}
    rows = [r for r in csv.DictReader(open(c['roster']), delimiter='\t')
            if r['level'] == c['level'] and (not states or r['state'].upper() in states)]
    ids = [r['politician_id'] for r in rows if r['politician_id'] in have and r['politician_id'] not in held]
    open(os.path.join(b, 'pids.txt'), 'w').write('\n'.join(ids) + '\n')
    return ids


def set_aside(b, m):
    """The writer refuses to overwrite research-stage5-<m>.csv, so a second pass of step 0 or 2 (codes changed in a
    round after the recipe had started) stopped until a session renamed files by hand (Colorado co-01, 2026-11-19).
    Keep the earlier pass under a numbered name instead: nothing is deleted."""
    cur = os.path.join(b, f'research-stage5-{m}.csv')
    if not os.path.exists(cur): return
    k = 1
    while os.path.exists(os.path.join(b, f'research-stage5-{m}.before-run-{k}.csv')): k += 1
    for f, ext in ((f'research-stage5-{m}', 'csv'), (f'dry-run-{m}', 'txt')):
        src = os.path.join(b, f'{f}.{ext}')
        if os.path.exists(src): os.rename(src, os.path.join(b, f'{f}.before-run-{k}.{ext}'))
    print(f'  (an earlier pass of this step is kept as research-stage5-{m}.before-run-{k}.csv)')
    if m == 0:
        # A pass from step 0 builds research.csv afresh, so the pre-step-7 copies are the earlier pass's: left in place,
        # step 4 refuses to rebuild from the new research.csv (North Dakota nd-01, 2026-11-19: renamed by hand).
        moved = [p for p in pre7(b) if os.path.exists(p)]
        for p in moved: os.rename(p, p[:-len('.csv')] + f'.before-run-{k}.csv')
        if moved:
            log = load_log(b); log.pop('pre7_stale', None); log.pop('7', None); save_log(b, log)
            print(f'  (the earlier pass\'s pre-step-7 copies are kept as *-pre-step7.before-run-{k}.csv)')


def fallback_cmd(b, dry):
    """Step 5's fetch. No blank over a shown answer: an empty urls.txt, so the fetch has a list to read (it crashed on
    a missing one, mo-01). Blanks but no urls.txt yet: no fetch; the step 5 stop says to write it."""
    f = os.path.join(b, 'fallback')
    urls = os.path.join(f, 'urls.txt')
    if not dry and not os.path.exists(urls):
        if json_len(f, 'fallback-required.json'):
            print('  (no fallback/urls.txt yet: write it from fallback-required.json, then run fallback-fetch.ts; see the stop below)')
            return None
        os.makedirs(f, exist_ok=True); open(urls, 'w').close()
        print('  (no blank over a shown answer: wrote an empty fallback/urls.txt)')
    return f"{TSX} scripts/stage5/fallback-fetch.ts {b}/fallback"


def bundle_cmd(c, b, ids):
    args = ' '.join(f'--politician "{p}:{c["level"]}"' for p in ids)
    return f"{TSX} scripts/build-stance-topic-bundle.ts --dir {b} --season draft {args} > {b}/bundle-output.txt"


def hand_rows_lost(b, c):
    """Names in hand-rows.json with no row in research.csv, held and moved people left out."""
    if not os.path.exists(os.path.join(b, 'hand-rows.json')): return []
    want = set(json.load(open(os.path.join(b, 'hand-rows.json')))) - set(read(b, 'held.txt').split()) - set(read(b, 'moved.txt').split())
    names = {r['politician_id']: r['full_name'] for r in csv.DictReader(open(c['roster']), delimiter='\t')}
    have = {r['full_name'] for r in csv.DictReader(open(os.path.join(b, 'research.csv')))}
    return sorted(names.get(p, p) for p in want if names.get(p, p) not in have)


def check(n, c, b):
    """Raise Stop when step n left something a person must handle. Return a one-line summary."""
    if n == 0:
        t = read(b, 'dry-run-0.txt'); r = section_count(t, 'refused')
        codes = len(re.findall(r'^\s+\S+\s+CODE: ', t, re.M))
        if codes: raise Stop(2, f'{codes} refused code(s) in dry-run-0.txt: fix those codes before going on')
        return f"{re.search(r'outcomes:.*', t).group(0) if 'outcomes:' in t else 'no outcomes line'}; refused passages {r}"
    if n == 1:
        raise Stop(AGENT, 'AGENT: quote check. `stage5_prompts.py quote-check --profile <json> --batch <batch> --dry-run <batch>/dry-run-0.txt`, '
                          'run <batch>/qc/jobs.tsv with wave.py, then `quote-check-validate.ts <batch> <stage5>`. That is '
                          'templates/stage5-quote-check-prompt.md (a separate agent, about 20 findings each) on every '
                          'finding a doesnt-fit code cites that is own words or a local record; validate with readQuoteChecks and '
                          'append to stage5/quote-checks.jsonl. Then resume with --from 2.')
    if n == 2:
        t = read(b, 'dry-run-1.txt'); missing = section_count(t, 'not in research.csv')
        if missing and not os.path.exists(os.path.join(b, 'hand-rows.json')):
            raise Stop(HAND, f'HAND: {missing} blank(s) "not in research.csv": decide each by RULINGS.md "Mapping a blank to a V6 '
                             f'reason", write hand-rows.md and hand-rows.json, run add_hand_rows.py, then resume with --from 3.')
        return f'not in research.csv {missing}; refused {section_count(t, "refused")}'
    if n == 3: return f"pids {len(lines(b, 'pids.txt'))}"
    if n == 4:
        miss = json_len(b, 'evidence-missing.json')
        return f'evidence-missing {miss} (read it by host: a JavaScript or bot-check host needs steps 7 and 8)'
    if n == 5:
        need = json_len(os.path.join(b, 'fallback'), 'fallback-required.json')
        if need: raise Stop(AGENT, f'AGENT: {need} blank(s) over a shown answer. Write fallback/urls.txt from fallback-required.json '
                                   f'without OnTheIssues and Wikipedia, run fallback-fetch.ts on it; one agent reads '
                                   f'the fallback/ pages for the question (fallback-read.json/.md); check its "nothing" answers; hold a person '
                                   f'with a new item; then add_fallback.py. Resume with --from 6.')
        return 'no blank over a shown answer'
    if n == 6:
        k = len(lines(b, 'party-sweep.jsonl'))
        if k: raise Stop(HAND, f'HAND: party sweep lists {k} snippet(s): cut or drop (party-cuts.json, party_fix.py), then resume with --from 6.')
        return 'party sweep 0'
    if n == 7:
        vd = {'iga': 'iga', 'ma': 'ma-rollcall', 'federal': 'federal'}.get(c.get('votes'), 'legiscan')
        d = disagree(b, f'{vd}/crosscheck.json') + (disagree(b, 'legiscan/crosscheck.json') if vd == 'federal' else 0)
        if d: raise Stop(2, f'{d} DISAGREE line(s) in the roll-call cross-check: hold those people; it must be 0')
        un = json_len(b, f'{vd}/unmapped.json') + (json_len(b, 'legiscan/unmapped.json') if vd == 'federal' else 0)
        if un: raise Stop(HAND, f'HAND: {un} unmapped vote(s) ({vd}/unmapped.json): hold those people (held.txt, drop_held.py); do not guess. Then --from 8.')
        nl = json_len(b, 'legiscan/no-line.json') if vd == 'legiscan' else 0
        if nl: raise Stop(HAND, f'HAND: {nl} vote(s) or sponsorship(s) got NO LegiScan line (legiscan/no-line.json): each keeps a page the verifier cannot read. '
                                f'Find the cause first (a bill page named wrong, a name LegiScan prints differently, a bill the datasets on disk do not hold); '
                                f'hold a person only when there is none. Then --from 8.')
        gap_stop(c, b, 8)
        return f'cross-check 0 disagree, 0 unmapped' + source_note()
    if n == 8:
        p = os.path.join(b, 'bill-text.json')
        x = json.load(open(p)) if os.path.exists(p) else {}
        placed = sum(len(v.get('placed', [])) for v in x.values()); missed = sum(len(v.get('not_placed', [])) for v in x.values())
        return f'bill text: placed {placed}, not placed {missed} (a quote not placed is trimmed or its bill added, step 9)'
    if n == 9:
        h = gate_high(read(b, 'gate-output-final.txt'))
        if h: raise Stop(HAND, f'HAND: gate high={h} (gate-output-final.txt). Trim (overrides.json + apply_overrides.py, the tools in step 9) '
                               f'or hold; then resume with --from 9.')
        lost = hand_rows_lost(b, c)
        if lost: raise Stop(HAND, f'HAND: {len(lost)} hand row(s) are no longer in research.csv ({"; ".join(lost[:4])}): a step rebuilt it from a copy '
                                  'saved before add_hand_rows.py ran. Move research-pre-federal.csv aside, add the rows, then --from 7.')
        return 'gate high=0'
    if n == 10:
        k = len(lines(b, 'party-sweep-research.jsonl'))
        words = sum(1 for r in csv.DictReader(open(os.path.join(b, 'research.csv')))
                    for w in re.findall(r'\b(?:non-?|anti-?)?(?:republican|democrat)|\bGOP\b', r.get('reasoning', ''), re.I))
        if k or words: raise Stop(HAND, f'HAND: party words in the research text (sweep {k}, grep {words}): reword, then --from 10.')
        return 'research party check 0'
    if n == 11:
        return f"audit flags {len(re.findall(r'^  ·', read(b, 'audit-output.txt'), re.M))} (seated rows on a record must not fail; read it)"
    if n == 12:
        m = re.search(r'AUTO-PUSH.*', read(b, 'verify-dry-run.txt'))
        if not m: raise Stop(2, 'no counts line in verify-dry-run.txt')
        return m.group(0)
    return ''


# ---- running -----------------------------------------------------------------------------------------------------

def log_path(b): return os.path.join(b, 'recipe-log.json')
def load_log(b): return json.load(open(log_path(b))) if os.path.exists(log_path(b)) else {}


def save_log(b, log): json.dump(log, open(log_path(b), 'w'), indent=1)
def pre7(b): return [os.path.join(b, f'{f}-pre-step7.csv') for f in ('research', 'evidence')]


def save_copies(b, n):
    log = load_log(b)
    if n == 7 and all(os.path.exists(p) for p in pre7(b)) and '7' in log and not log.get('pre7_stale'):
        # research.csv now holds what steps 7-9 did to it: saving it again would lose the clean copies --replay needs
        print('  (kept the first pre-step-7 copies: step 7 ran on these files before; --replay puts them back first)')
        return
    for f in ('research', 'evidence'):
        src = os.path.join(b, f'{f}.csv')
        if os.path.exists(src): shutil.copyfile(src, os.path.join(b, f'{f}-pre-step{n}.csv'))
    if n == 7:
        log['pre7_stale'] = False; save_log(b, log)


def replay_restore(b, dry=False):
    """Put research.csv and evidence.csv back to what they were before step 7 first ran; the current ones are kept
    as *-before-replay-<k>.csv. Returns k (0 when dry)."""
    missing = [os.path.basename(p) for p in pre7(b) if not os.path.exists(p)]
    if missing: raise Stop(2, f'--replay needs {" and ".join(missing)} in the batch folder: run the recipe to step 7 first')
    log = load_log(b)
    if log.get('pre7_stale'):
        raise Stop(2, 'a step before 7 ran after the pre-step-7 copies were saved, so they are out of date: run --from 7 instead')
    if dry: return 0
    k = 1 + max([int(m.group(1)) for f in os.listdir(b) for m in [re.match(r'research-before-replay-(\d+)\.csv$', f)] if m] or [0])
    for f, pre in zip(('research', 'evidence'), pre7(b)):
        cur = os.path.join(b, f'{f}.csv')
        if os.path.exists(cur): shutil.copyfile(cur, os.path.join(b, f'{f}-before-replay-{k}.csv'))
        shutil.copyfile(pre, cur)
    log['8_stale'] = True; log['replays'] = k; save_log(b, log)
    return k


def run_tool(cmd, dry):
    print('  $', cmd)
    if dry: return
    p = subprocess.run(cmd, shell=True, cwd=BACKEND, text=True)
    if p.returncode: raise Stop(2, f'replay command failed (exit {p.returncode}): {cmd[:200]}')


def replay(c, b, dry, to, reapply):
    k = replay_restore(b, dry)
    print(f'== replay: pre-step-7 files put back' + (f' (current files kept as *-before-replay-{k}.csv)' if k else ' (print only: nothing changed)'))
    run_step(7, c, b, dry)
    if lines(b, 'held.txt') or lines(b, 'moved.txt'): run_tool(f'{PY} scripts/stage5/drop_held.py {b}', dry)
    run_step(8, c, b, dry)
    if reapply:
        if os.path.exists(os.path.join(b, 'uncite.json')): run_tool(f'{PY} scripts/stage5/uncite.py {b}', dry)
        if os.path.exists(os.path.join(b, 'overrides.json')):
            run_tool(f'{PY} scripts/stage5/apply_overrides.py {b} --skip-changed', dry)
            if not dry:
                x = json.load(open(os.path.join(b, 'overrides-applied.json'))) if os.path.exists(os.path.join(b, 'overrides-applied.json')) else {}
                sk = x.get('skipped', []) if isinstance(x, dict) else []
                print(f'  saved trims: {len(sk)} skipped (their words are no longer there; read overrides-applied.json)')
    for n in range(9, to + 1): run_step(n, c, b, dry)


def quote_repair(c, b):
    """Step 9, before a person is asked: the two mechanical repairs for a quote the gate cannot place. First cut a
    snippet from a page already fetched (quote_snippets.py). Then, for a RECORD row whose quote no cited page prints,
    take the quote marks off and keep the words (unquote.py + apply_overrides.py); own words are never touched, and are
    left for the stop. Ohio 2026-11-16: 29 such highs had one cause, were cleared by these two tools by hand, and
    were cleared by hand again after a rebuild. Each tool logs what it did; nothing here changes a stance."""
    out = os.path.join(b, 'gate-output-final.txt'); gate = f"npx tsx scripts/stance-gate.ts --dir {b}"
    def highs(): return len(re.findall(r'^\s*high\s+quote-not-in-snippet', read(b, 'gate-output-final.txt'), re.M))
    def sh(cmd):
        print('  $', cmd); p = subprocess.run(cmd, shell=True, cwd=BACKEND, text=True)
        if p.returncode: raise Stop(2, f'step 9 repair failed (exit {p.returncode}): {cmd[:200]}')
    before = highs()
    if not before: return ''
    for f in ('research', 'evidence'): shutil.copyfile(os.path.join(b, f'{f}.csv'), os.path.join(b, f'{f}-pre-step9-repair.csv'))
    shutil.copyfile(out, os.path.join(b, 'gate-output-before-repair.txt'))
    sh(f"{PY} scripts/stage5/quote_snippets.py {b} {out} --topic {c['topic']}")
    subprocess.run(f"{gate} > {out} || true", shell=True, cwd=BACKEND); mid = highs()
    if mid:
        sh(f"{PY} scripts/stage5/unquote.py {b} {out}")
        sh(f"{PY} scripts/stage5/apply_overrides.py {b} --skip-changed")
        subprocess.run(f"{gate} > {out} || true", shell=True, cwd=BACKEND)
    after = highs()
    json.dump({'unplaced_quotes': {'before': before, 'after_snippets': mid, 'after_unquote': after}}, open(os.path.join(b, 'step9-repair.json'), 'w'), indent=1)
    return f'; quote repair: {before} unplaced -> {mid} after snippets -> {after} after quote marks came off (step9-repair.json, overrides.json)'


def run_step(n, c, b, dry):
    name, cmds, kind = steps(c, b)[n]
    log = load_log(b)
    if n == 9 and log.get('8_stale') and not dry:
        raise Stop(2, 'step 8 (bill text) is stale: step 7 ran after it, and a LegiScan merge drops bill-text pages. Run --from 8.')
    print(f'== step {n}: {name}')
    if n in (5, 12) and not dry: gap_stop(c, b, n)   # both run the verifier: never let it fail a line quietly
    if kind == 'save' and not dry: save_copies(b, n)
    if n == 3:
        ids = write_pids(c, b) if not dry else []
        cmds = [bundle_cmd(c, b, ids or ['<pids.txt>'])]
    for cmd in cmds:
        if cmd == 'FALLBACK':
            cmd = fallback_cmd(b, dry)
            if not cmd: continue
        print('  $', cmd if len(cmd) < 400 else cmd[:400] + ' …')
        if dry: continue
        if n in (0, 2): set_aside(b, 0 if n == 0 else 1)
        p = subprocess.run(cmd, shell=True, cwd=BACKEND, text=True)
        if n == 2 and os.path.exists(os.path.join(b, 'research-stage5-1.csv')):
            shutil.copyfile(os.path.join(b, 'research-stage5-1.csv'), os.path.join(b, 'research.csv'))
        if p.returncode not in (0,) and not (n in (0, 2) and p.returncode == 3):
            raise Stop(2, f'step {n} command failed (exit {p.returncode}): {cmd[:200]}')
    if dry: return
    log = load_log(b)
    log[str(n)] = time.strftime('%Y-%m-%dT%H:%M:%S')
    if n == 7: log['8_stale'] = True
    if n == 8: log['8_stale'] = False
    # steps 2-6 rewrite the files step 7 starts from: the saved pre-step-7 copies no longer match them
    if 2 <= n <= 6 and any(os.path.exists(p) for p in pre7(b)): log['pre7_stale'] = True
    save_log(b, log)
    extra = quote_repair(c, b) if n == 9 and '--no-repair' not in sys.argv else ''
    if extra: print('  repair' + extra[1:])  # said before the check, which may stop on what is left
    print('  ok:', check(n, c, b))


def gap_stop(c, b, resume):
    """Stop when the batch cites a LegiScan roll call or bill page the datasets on disk do not hold. With
    LEGISCAN_DATASETS set the verifier fails such a line and says nothing, so the row rests on its other pages
    (federal-07-held, 2026-12-02: a 2013 Senate roll call, datasets from 2017). Nothing to check on the live API."""
    root = os.environ.get('LEGISCAN_DATASETS')
    for st in os.environ.get('LEGISCAN_DATASET_STATES', '').split(','):   # a batch of several states: each one's own sessions
        if root and st.strip(): state_gap_stop(b, resume, root, st.strip())


def state_gap_stop(b, resume, root, st):
    gaps = dataset_gaps(root, st, os.path.join(b, 'evidence.csv'))
    if not gaps: return
    held = ', '.join(f'{a}-{z}' if a != z else str(a) for a, z, _ in sessions_on_disk(root, st)) or 'none'
    by = {}
    for u, sess, day in gaps: by.setdefault(sess or 'session not named in the line', []).append(f'{u}' + (f' ({day})' if day else ''))
    said = '; '.join(f'{k}: {len(v)} page(s), e.g. {v[0]}' for k, v in by.items())
    raise Stop(HAND, f'HAND: {len(gaps)} cited LegiScan page(s) the datasets on disk do not hold ({said}). The {st} datasets on disk '
                     f'cover {held}, and the verifier fails each such line without saying why. Download that session\'s dataset into '
                     f'{root} (the runner\'s yes: it spends API calls), or, with the runner\'s yes, set "legiscan_live": true in '
                     f'recipe.json. Then --from {resume}.')


def source_note():
    """Where step 7 read LegiScan from, and how old the datasets are."""
    root, st = os.environ.get('LEGISCAN_DATASETS'), os.environ.get('LEGISCAN_DATASET_STATES', '')
    if not root: return '; LegiScan read from the LIVE API (every call counts against the monthly cap)'
    got = [newest_roll_call(root, s.strip()) for s in st.split(',') if s.strip()]
    day, n = max((d for d, _ in got if d), default=None), sum(k for _, k in got)
    return f'; LegiScan read from the datasets on disk, 0 API calls ({st}: {n} session(s), newest roll call {day or "none"}: a later vote is not in them)'


def desk_commands(c, b):
    """The exact commands for the write, the verifier, the read-back and the approval: copy them into PREVIEW.md.
    Kentucky and South Carolina (2026-11-14): hand-written lines lacked --env-file, --editor-id and the dataset variables."""
    env = ''.join(f'{k}={os.environ[k]} ' for k in ('LEGISCAN_DATASETS', 'LEGISCAN_DATASET_STATES') if os.environ.get(k))
    batch = os.path.basename(b)
    return [f"{env}zsh scripts/stage5/write-batch.sh {c['stage5']} {b} {c['topic']} {c['unit']} apply",
            f"{env}{TSX} scripts/verify-stance-research.ts --dir {b} --season draft --threshold 1 --apply --editor-id <editor id> --yes \"<the runner's words>\"",
            f"{TSX} scripts/stage5/readback.ts --topic {c['topic']} {b}/pids-write.txt --batch-id {batch}",
            f"{TSX} scripts/stage5/approve-batch.ts <editor id> {batch}   # only after the runner's SECOND yes; then the read-back again"]


def preview(b, c=None):
    t2, g, v = read(b, 'dry-run-1.txt'), read(b, 'gate-output-final.txt'), read(b, 'verify-dry-run.txt')
    pick = lambda pat, t: (re.search(pat, t).group(0) if re.search(pat, t) else '—')
    print('\n== PREVIEW numbers')
    print('  ', pick(r'outcomes:.*', t2)); print('  ', pick(r'passages:.*', t2))
    print('  ', pick(r'stance-gate:.*', g)); print('  ', pick(r'AUTO-PUSH.*', v))
    print(f"   held {len(lines(b, 'held.txt'))}, moved {len(lines(b, 'moved.txt'))}, pids {len(lines(b, 'pids.txt'))}")
    print('   Write PREVIEW.md (step 13). Nothing is written to the database until the runner says yes for this batch.')
    if c:
        print('\n== On yes, the desk runs (from backend/; copy these lines into PREVIEW.md as they are)')
        for l in desk_commands(c, b): print('  ', l)


def main():
    b = os.path.abspath(positional(1, 'run_recipe.py <batch dir> [--from N] [--to 12] [--print] [--check-only N] | <batch dir> --replay [--to 9] [--no-reapply] [--print]')[0])
    c = json.load(open(os.path.join(b, 'recipe.json')))
    for k in ('stage5', 'topic', 'unit', 'level', 'roster', 'codes', 'saved_root'):
        if k not in c: raise SystemExit(f'recipe.json needs "{k}"')
    on = onfile_env(c['stage5'], ds_state(c)) if not c.get('legiscan_live') else {}
    os.environ.update(on)
    if on: print(f"LegiScan: reading the datasets on disk ({on['LEGISCAN_DATASETS']}, {on['LEGISCAN_DATASET_STATES']}); no API call. The live API needs the runner's yes: \"legiscan_live\": true in recipe.json.")
    try:
        if opt('--check-only') is not None:
            print(check(int(opt('--check-only')), c, b)); return 0
        dry = '--print' in sys.argv
        if '--replay' in sys.argv:
            if opt('--from') is not None: raise SystemExit('--replay always starts at step 7: leave --from out')
            to = int(opt('--to', '9'))
            if to < 9: raise SystemExit('--replay runs steps 7 to 9 at least: --to must be 9 or more')
            replay(c, b, dry, to, '--no-reapply' not in sys.argv)
            if not dry and to >= 12: preview(b, c)
            return 0
        for n in range(int(opt('--from', '0')), int(opt('--to', '12')) + 1):
            run_step(n, c, b, dry)
        if not dry: preview(b, c)
        return 0
    except Stop as s:
        print(('STOP: ' if s.code == AGENT else 'FAILED: ') + str(s))
        return s.code


if __name__ == '__main__':
    sys.exit(main())
