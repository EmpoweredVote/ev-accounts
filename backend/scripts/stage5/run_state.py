"""Run one state's Stage 5 record pass, search, second pass and early check in order, and stop only where a person is
needed (three-state review 2026-11-13, change 4). It does for session B's steps B1 to B8 what run_recipe.py does for
the write: in three states these were about 60 single commands, each one a full-price step of the main session.

usage: python3 -I scripts/stage5/run_state.py --profile <topic-profile.json> --state xx [--from N] [--to N | --until <step>] [--print]
                                              [--worktree <dir>] [--tools <dir>]
       python3 -I scripts/stage5/run_state.py --profile <topic-profile.json> --state xx --status
       python3 -I scripts/stage5/run_state.py --profile <topic-profile.json> --state xx --person <id or name> | --wave <dir> | --line
       python3 -I scripts/stage5/run_state.py --profile <topic-profile.json> --state xx --round <name> [--ids <file>] [--why <file>]
       (--unit federal in place of --state xx, everywhere: Congress, folder name `us`, set up by run_setup.py --unit federal)

Run it in the background from a worktree's `backend/` whose `.env` is linked. It wakes the session once per stop.
Everything about the topic comes from the profile: the topic key, the ladder's sides, whether the record pass by script
is approved, and the skip rule's control groups. With control groups it runs the record-first flow below. With none,
no skip rule is approved, and it runs "search everyone, then code once" (STAGE5.md sections 3 and 4):

  1 search   searched.py drops anyone the store already logs a search for (this topic, this season) →
             search briefs for the rest (<stage5>/<xx>/search-ids.txt) → Sonnet wave → import from <stage5>/<xx>/find
  2 code     coder-inputs on everyone (with the bill table when one is on disk) → Opus wave → split-codes into codes/
  3 check    as step 7 below
A round (--round) in that flow codes from all findings into codes/. Until 2026-12-02 such a topic was refused
here, at every level, and the federal unit too: the first full federal finish ran each step by hand.

The record-first flow:

  1 record   [script: record-script plan] → coder-inputs --record-only → Opus wave → split-codes → [record-script adopt]
  2 plan     search_list.py plan with the profile's control groups
  3 search   search briefs → Sonnet wave → import from <stage5>/<xx>/find only
  4 recode   search_list.py recode --apply; people to search again get ONE second search (own folder), import, recode
  5 code     coder-inputs on recode-ids.txt → Opus wave → split-codes into codes/
  6 adopt    search_list.py adopt, then search_effect.py over the state's id list
  7 check    early check report → theme prompt → Opus theme pass → report with themes

It stops with the file to read and the `--from` to resume with:
  exit 2   a command failed.
  exit 4   a check a person must rule on: the record script's standing check (step 1), a control that changed
           (step 6: the group is re-opened, see reopened.tsv), or the early check's bar (step 7: runner stop 2).
  exit 10  work for the session: codes sent back by split-codes, or search files the import refused.
Each step's full output is in <stage5>/<xx>/run/step-<n>.log; <stage5>/<xx>/run/log.json records when each step ended.
A step is never skipped because its files exist: `--from` is the only way to resume. Waves skip agents already done.
The state's own search note, if any, is <stage5>/<xx>/search-note.md (added to every search brief).

`--until <step>` is `--to` by name (record, plan, search, recode, code, adopt, check) or number. Every stop, and every
finished run, prints a SHORT report (people, codes, search plan, open flags, early check, what the session decides next);
`--status` prints it without running anything. Three more reads, each at most 40 lines, for what desk and main
sessions did by hand with inline Python (token-cost spec 2026-12-03, 6.3: 21% of their calls): `--person <id or
name>` (roster row, record and second-pass codes, search file, and each written batch's rows, held/moved lists and
verifier verdict), `--wave <dir>` (one line per agent: ok or failed, turns, last line; failures first) and `--line`
(the state's row of <stage5>/PROGRESS.md, the tracker table `progress.ts` writes, with the scope counts). Step 1 also writes the bill brief (`bill_table.py brief`, one line per
bill) to <stage5>/<xx>/bill-brief.md: read that, never the bill texts, to see which bills matter.
Run card: .claude/skills/season-topic-prep/STAGE5-RUN-CARD.md.

`--round <name>` codes some people AGAIN, as one command (2026-11-14): a send-back round (no --ids: everyone named in
an unanswered `<batch>.sendback.md` of this state, each with the code check's reasons) or a re-code after a ruling
(--ids <file>, with --why <file> for one or two sentences the coders should know). It builds a brief that holds ONLY
those people (coder-inputs.ts), runs the Opus wave, and splits with --replace. A person with a second-pass code
(search-plan-<xx>/recode-ids.txt) is coded from all their findings into codes/; anyone else from their record into
record-codes/, and into codes/ too when their record code was already adopted there. Each code replaced is kept in
<stage5>/<xx>/codes-before-<name>/. The round's files are in <stage5>/<xx>/rounds/<name>/, away from the steps' own
batches. Why: in Tennessee a send-back coder was pointed at the whole batch's brief and findings to code one person
(three such coders cost 0.89M units), and each round was about six hand-built commands in the main session.
Exit 10 when the round itself sends a code back: run another round, under a new name. A used name is refused; when
that round stopped part way (a failed wave, a usage limit), the refusal writes <round>/owed-ids.txt, the people in its
lists with no code written since it started, for the next round's --ids (2026-12-21).
"""
import collections as C, csv, datetime, glob, json, os, re, shutil, subprocess, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from _args import opt
from session_card import control_args, load_profile, skip_rungs
from blocked import blocked_reason

USAGE = ('run_state.py --profile <topic-profile.json> --state xx | --unit federal [--from N] [--to N | --until <step>] [--status] [--print] [--worktree <dir>] [--tools <dir>]\n'
         '       run_state.py --profile <topic-profile.json> --state xx --round <name> [--ids <file>] [--why <file>] [--print]\n'
         '       run_state.py --profile <topic-profile.json> --state xx --person <id or name> | --wave <dir> | --line')
PID = r'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'


def sent_back(path):
    """{politician id: [the code check's reasons]} from one <batch>.sendback.md (split-codes.ts)."""
    out, head = {}, None
    for line in open(path).read().splitlines():
        if line.startswith('### '): head = line[4:].strip(); continue
        if not line.startswith('- ') or head is None: continue
        if re.fullmatch(PID, head): out.setdefault(head, []).append(line[2:].strip())
        elif head == 'missing from the file':
            m = re.match(PID, line[2:])
            if m: out.setdefault(m.group(0), []).append('no code was given for this person')
    return out
HERE = os.path.dirname(os.path.abspath(__file__))
NAMES = {1: 'record', 2: 'plan', 3: 'search', 4: 'recode', 5: 'code', 6: 'adopt', 7: 'check'}
SEARCH_ALL = {1: 'search', 2: 'code', 3: 'check'}
# A topic that waits on a ladder question (spec 2026-12-12 §8) does not code; these steps code or write, so they stop.
# `record` is one of them: it runs an Opus coding wave and adopts the record codes, which a rung change can make wrong
# (Chris 2026-12-15, after the final review). Plan and search still run on record codes that already exist.
CODING = ('record', 'recode', 'code', 'adopt', 'check')


class Stop(Exception):
    def __init__(self, code, msg): self.code, self.msg = code, msg


class Run:
    def __init__(self):
        self.path = os.path.abspath(opt('--profile', required=True, usage=USAGE))
        self.prof = load_profile(self.path)
        unit = opt('--unit')
        if unit not in (None, 'federal'): raise SystemExit(f'--unit is "federal" (a state is --state xx), not {unit!r}')
        if unit and opt('--state'): raise SystemExit('give --unit federal or --state xx, not both')
        self.xx = 'us' if unit else opt('--state', required=True, usage=USAGE).lower()
        self.unit = 'federal' if unit else f'state:{self.xx}'
        # no control groups: no skip rule is approved, so search everyone, then code once
        self.search_all = not self.prof['control_groups']
        self.names, self.f = (SEARCH_ALL, 'a') if self.search_all else (NAMES, 's')
        self.S = self.prof['stage5'].rstrip('/'); self.topic = self.prof['topic_key']
        self.wt = os.path.abspath(opt('--worktree') or os.path.join(HERE, '..', '..', '..'))
        self.backend = os.path.join(self.wt, 'backend'); self.tools = os.path.abspath(opt('--tools') or HERE)
        self.dry = '--print' in sys.argv; self.step = 0
        self.dir = f'{self.S}/{self.xx}/run'
        self.py = f'python3 -I {self.tools}'
        self.common = (f'--config {self.S}/coder-config.json --rulings {self.S}/coder-rulings.md --roster {self.S}/roster.tsv '
                       f'--unit {self.unit}')
        tb = f'{self.S}/bill-table-{self.xx}.json'
        self.table = f'--bill-table {tb}' if not self.search_all or os.path.exists(tb) else ''
        self.add = f'--add-dir {os.path.dirname(self.prof["research"].rstrip("/"))} --add-dir {self.wt}'

    def blocked(self):
        """The id of the item or open ladder proposal this topic waits on, or None (blocked.py)."""
        return blocked_reason(self.topic, self.prof['research'].rstrip('/'))

    def guard(self, name):
        """Stop with exit 4 at a coding step while the topic waits on a question only the runner can answer."""
        if name in CODING:
            b, text = self.blocked()
            if b: raise Stop(4, f'topic waits on {b}: searching only' + ('' if text == f'waits on {b}' else f'\n{text}'))

    def sh(self, cmd, ok=(0,)):
        """Run one command from backend/, add its output to the step's log, and return (exit code, output)."""
        if self.dry: print(cmd); return 0, ''
        p = subprocess.run(cmd, shell=True, cwd=self.backend, capture_output=True, text=True)
        out = p.stdout + p.stderr
        os.makedirs(self.dir, exist_ok=True)
        with open(f'{self.dir}/step-{self.step}.log', 'a') as fh: fh.write(f'$ {cmd}\n{out}\n[exit {p.returncode}]\n\n')
        if p.returncode not in ok:
            raise Stop(2, f'command failed (exit {p.returncode}): {cmd}\n' + '\n'.join(out.strip().splitlines()[-8:]))
        return p.returncode, out

    def wave(self, name, jobs=None):
        w = f'{self.S}/waves/{self.xx}-{name}'
        self.sh(f'{self.py}/wave.py {jobs or w + "/jobs.tsv"} --out {w}/out {self.add}')
        return w

    def split(self, coded, briefs, name, codes, then=''):
        """split-codes.ts for every coded batch file; a sent-back code stops the run for the session."""
        files = sorted(glob.glob(f'{briefs}/{name}-*.ids.txt')) if not self.dry else [f'{briefs}/{name}-NN.ids.txt']
        if not files: raise Stop(2, f'no {name}-NN.ids.txt in {briefs}: coder-inputs.ts wrote no batch')
        back = []
        for ids in files:
            b = os.path.basename(ids)[:-len('.ids.txt')]
            rc, out = self.sh(f'npx tsx scripts/stage5/split-codes.ts {coded}/{b}.json --config {self.S}/coder-config.json --codes {codes} --ids {ids}', ok=(0, 1, 3))
            if rc: back.append(b)
        if back:
            raise Stop(10, f'split-codes sent codes back in {", ".join(back)}: read {self.dir}/step-{self.step}.log, then code those people again with '
                           f'`run_state.py --profile {self.path} --state {self.xx} --round sb1` (a coder, never by hand; a new name for each round)'
                           + then + f', then resume with --from {self.step + 1}')

    def ids(self, path): return open(path).read().split() if os.path.exists(path) else []

    def rows(self, path):
        try: return max(0, sum(1 for _ in open(path)) - 1)
        except OSError: return None

    def report(self, code=None, at=None):
        """The short report: counts read from the files, then what the session decides next. Reads only."""
        S, xx = self.S, self.xx; P = f'{S}/search-plan-{xx}'; who = self.ids(f'{S}/batches/{xx}-ids.txt')
        have = lambda d: sum(1 for p in who if os.path.exists(f'{S}/{d}/{p}.json'))
        flags = None
        try: flags = sum(1 for r in json.load(open(f'{S}/bill-table-{xx}.json'))['bills'].values() if (r.get('flag') or '').strip())
        except (OSError, ValueError, KeyError): pass
        n = lambda v: '-' if v is None else str(v)
        early = f'{S}/early-check-{xx}1.md'
        L = [f'REPORT {xx} ({self.topic}): {len(who)} people in scope; record codes {have("record-codes")}, second-pass codes {have("codes")}',
             f'  search plan: search {n(self.rows(P + "/search.tsv"))}, keep {n(self.rows(P + "/keep.tsv"))}, skipped {n(self.rows(P + "/skipped.tsv"))}, '
             f'second pass {len(self.ids(P + "/recode-ids.txt"))}, searched again {len(self.ids(P + "/research-again-ids.txt"))}',
             f'  bill table: {n(flags)} open flag(s); brief {S}/{xx}/bill-brief.md' + ('' if os.path.exists(f'{S}/{xx}/bill-brief.md') else ' (not written yet)'),
             f'  early check: {early if os.path.exists(early) else "not run"}; logs {self.dir}/step-<n>.log']
        need = {4: 'JUDGMENT: the runner rules (standing check, changed control, or the early check bar); show both codes or the split, ask one question.',
                10: 'JUDGMENT: work for the session (codes sent back, or search files refused): run the named round or fix the files, then resume.',
                2: 'MECHANICAL FAILURE: a command failed; read the step log, fix the cause, resume with --from.', 0: None}.get(code)
        if need: L.append('  next: ' + need + (f' (stopped at step {at})' if at else ''))
        elif code == 0: L.append('  next: nothing here is waiting on judgment. Bills the searchers named with no stored bill (card B7), then run_recipe.py.')
        return '\n'.join(L)

    # --- reads (no step, no model, at most 40 lines each) --------------------------------------------------------------
    def person(self, who):
        S, xx = self.S, self.xx
        roster = f'{S}/batches/{xx}-roster.tsv' if os.path.exists(f'{S}/batches/{xx}-roster.tsv') else f'{S}/roster.tsv'
        rows = list(csv.DictReader(open(roster), delimiter='\t')) if os.path.exists(roster) else []
        hit = [r for r in rows if r.get('politician_id') == who] or [r for r in rows if who.casefold() in (r.get('full_name') or '').casefold()]
        if not hit: return f'PERSON {who}: no one on {roster}'
        if len(hit) > 1: return '\n'.join([f'PERSON {who}: {len(hit)} people match; give the id'] + [f"  {r['politician_id']}  {r.get('full_name')}  {r.get('office', '')}" for r in hit[:10]])
        r = hit[0]; pid, name = r['politician_id'], r.get('full_name', '')
        L = [f"PERSON {name} ({pid}): {r.get('office', '')}, scope {r.get('scope', '?')}, leaving {r.get('leaving', '?')}"]
        for label, d in (('record code', 'record-codes'), ('second-pass code', 'codes')):
            f = f'{S}/{d}/{pid}.json'
            if not os.path.exists(f): L.append(f'  {label}: none'); continue
            c = json.load(open(f)); ids = c.get('finding_ids') or []
            L.append(f"  {label}: {c.get('outcome')}{' ' + str(c['value']) if c.get('value') not in (None, '') else ''}, by {c.get('coded_by', '?')} {c.get('coded_at', '')}, "
                     f"{len(ids) if isinstance(ids, list) else ids} finding(s): {(c.get('reasoning') or '')[:160]}")
        f = f'{S}/{xx}/find/{pid}.json'
        if os.path.exists(f):
            d = json.load(open(f)); fs = d.get('findings') or []; kinds = C.Counter(x.get('kind', '?') for x in fs)
            L.append(f"  search file: {len(fs)} finding(s) ({', '.join(f'{k} {n}' for k, n in kinds.most_common()) or 'none'})")
            L += [f"    {x.get('kind', '?')} {x.get('date', '')} {x.get('url', '')[:110]}" for x in fs[:5]]
        else: L.append(f'  search file: none ({f})')
        for B in sorted(glob.glob(f'{S}/write/{xx}-*')):
            if not os.path.isdir(B): continue
            lists = [n for n in ('held', 'moved') if pid in self.ids(f'{B}/{n}.txt')]
            res = [x for x in self.csv_rows(f'{B}/research.csv') if x.get('full_name') == name]
            ev = sum(1 for x in self.csv_rows(f'{B}/evidence.csv') if x.get('full_name') == name)
            pub = [x for x in (json.load(open(f'{B}/publish-report.json')) if os.path.exists(f'{B}/publish-report.json') else []) if x.get('full_name') == name]
            if not (lists or res or pub): continue
            line = f'  batch {os.path.basename(B)}:' + (f" {' and '.join(lists)}" if lists else '')
            for x in res[:1]: line += f" research value {x.get('value') or '-'}{' (' + x['blank_reason'] + ')' if x.get('blank_reason') else ''}, {sum(1 for k, v in x.items() if k.startswith('source_url_') and v)} source(s), {ev} evidence row(s)"
            for x in pub[:1]: line += f"; verifier {x.get('action')} value {x.get('value')}, {len(x.get('verified_sources') or [])} verified, {len(x.get('failed_urls') or [])} failed URL(s)"
            L.append(line)
        return '\n'.join(L[:40])

    def csv_rows(self, path):
        return list(csv.DictReader(open(path))) if os.path.exists(path) else []

    def wave_report(self, d):
        if not os.path.isdir(d): return f'WAVE {d}: no such folder'
        rows = []
        for f in sorted(glob.glob(f'{d}/*.result.json')):
            name = os.path.basename(f)[:-len('.result.json')]; err = f'{d}/{name}.err'
            try: r = json.load(open(f)); ok = r.get('is_error') is False; last = ((r.get('result') or '').strip().splitlines() or [''])[-1][:110]; turns = r.get('num_turns', '?')
            except (OSError, ValueError): ok, last, turns = False, 'no JSON result', '?'
            e = (open(err).read().strip().splitlines() or [''])[0][:110] if os.path.exists(err) else ''
            rows.append((ok, f"  {'ok  ' if ok else 'FAIL'} {name}: turns {turns}: {last}" + (f' | stderr: {e}' if e and not ok else '')))
        bad = [l for ok, l in rows if not ok]; good = [l for ok, l in rows if ok]
        head = f'WAVE {d}: {len(rows)} agent(s), {len(good)} ok, {len(bad)} failed'
        shown = (bad + good)[:39]
        return '\n'.join([head] + shown + ([f'  … {len(rows) - len(shown)} more ok'] if len(rows) > len(shown) else []))

    def line(self):
        f = f'{self.S}/PROGRESS.md'; text = open(f).read() if os.path.exists(f) else ''
        row = next((l for l in text.splitlines() if l.startswith(f'| {self.xx.upper()} |')), None)
        when = next((l for l in text.splitlines() if l.startswith('Read ')), '').split(' from ')[0]
        top = self.report().splitlines()[0]
        return f"{top}\n  tracker ({f}{', ' + when if when else ''}): " + (' '.join(row.split()) if row else f'no row for {self.xx.upper()} (run progress.ts, or desk.py start, to refresh it)')

    # --- the steps -----------------------------------------------------------------------------------------------
    def s1(self):
        S, xx, B = self.S, self.xx, f'{self.S}/record-briefs-{self.xx}'; name = f'{xx}-rec'; who = f'{S}/batches/{xx}-ids.txt'
        # the record script, the coder inputs, the import and the write read the SHARED roster; the set-up leg settled
        # the state's own. Utah 2026-11-15: a stale shared file stopped this step twice and left one person unwritten.
        self.sh(f'{self.py}/roster_sync.py --shared {S}/roster.tsv --batch {S}/batches/{xx}-roster.tsv --ids {who} --write')
        # Ohio 2026-11-16: one row still quoted a text the store no longer held, and 80 people went to Opus for it.
        # the one-line-per-bill view (title, text length, amendment headers, roll-call roster): read this, not the bill texts
        if not self.dry: os.makedirs(f'{S}/{xx}', exist_ok=True)
        self.sh(f'{self.py}/bill_table.py brief {S}/bill-table-{xx}.json --out {S}/{xx}/bill-brief.md', ok=(0, 2))
        if self.prof['record_script']:
            rc, out = self.sh(f'{self.py}/bill_table.py check {S}/bill-table-{xx}.json', ok=(0, 2))
            if rc: raise Stop(2, 'the bill table does not pass its check, so the record script would refuse its own text for everyone on those '
                                 f'bills. Fix each row (a row whose words are not in the stored text is read again by Opus), then --from 1.\n' + '\n'.join(out.strip().splitlines()[-6:]))
        if self.prof['record_script']:
            self.sh(f'npx tsx scripts/stage5/record-script.ts plan {self.common} --ids {who} {self.table} --sides {self.prof["sides"]} '
                    f'--skip-rungs {",".join(skip_rungs(self.prof["control_groups"]))} --name {name} --out {B}')
            who = f'{B}/{name}-coder-ids.txt'
        self.sh(f'npx tsx scripts/stage5/coder-inputs.ts {self.common} --ids {who} --name {name} --out {B} --coded-dir {S}/record-coded --record-only {self.table}')
        self.sh(f'{self.py}/stage5_prompts.py coder-jobs --briefs {B} --name {name} --wave {S}/waves/{xx}-rec')
        adopt = f'npx tsx scripts/stage5/record-script.ts adopt --out {B} --name {name} --codes {S}/record-codes'
        # a send-back stops the step before the standing check: the resume must not skip it (found in Tennessee, 2026-11-14)
        self.wave('rec'); self.split(f'{S}/record-coded', B, name, f'{S}/record-codes',
                                     then=f'; then run the standing check yourself, from backend/ (`{adopt}`; exit 4 = it failed, a runner stop). The resume below starts AFTER it: never skip it' if self.prof['record_script'] else '')
        if self.prof['record_script']:
            rc, out = self.sh(adopt, ok=(0, 4))
            if rc == 4:
                raise Stop(4, 'the standing check failed: a blind Opus code differs from the script\'s, and no script code was released. Show the '
                              f'runner both codes ({self.dir}/step-1.log). Until the runner rules, code every script person with Opus.')
        return 'record codes in ' + f'{S}/record-codes'

    def s2(self):
        groups = control_args(self.prof)
        _, out = self.sh(f'{self.py}/search_list.py plan --record-codes {self.S}/record-codes --roster {self.S}/batches/{self.xx}-roster.tsv {groups} --out {self.S}/search-plan-{self.xx}')
        return (out.strip().splitlines() or ['planned'])[-1]

    def search(self, ids, rnd):
        S, xx = self.S, self.xx; note = f'{S}/{xx}/search-note.md'; tail = '' if rnd == 1 else f'-{rnd}'
        self.sh(f'{self.py}/stage5_prompts.py search-briefs --profile {self.path} --state {xx} --roster {S}/batches/{xx}-roster.tsv --ids {ids}'
                + (f' --round {rnd}' if rnd > 1 else '') + (f' --note-file {note}' if os.path.exists(note) else '') + f' --worktree {self.wt}')
        self.wave(f'search{tail}')
        _, out = self.sh(f'npm run topic:stage5-find --prefix {self.backend} -- import --topic {self.topic} --season draft --dir {S}/{xx}/find{tail} --roster {S}/roster.tsv')
        refused = re.findall(r'(?im)^.*\brefused\b.*[0-9a-f]{8}-[0-9a-f]{4}-.*$', out)
        if refused:
            raise Stop(10, f'the import refused {len(refused)} search file(s): fix each file or brief the person again, import {S}/{xx}/find{tail} again, '
                           f'then resume with --from {self.step + 1}. First: {refused[0].strip()[:160]}')

    def s3(self): self.search(f'{self.S}/search-plan-{self.xx}/search.tsv', 1); return 'searched and imported'

    def recode(self, wave):
        P = f'{self.S}/search-plan-{self.xx}'
        self.sh(f'{self.py}/search_list.py recode --record-codes {self.S}/record-codes --record-briefs {self.S}/record-briefs-{self.xx} '
                f'--out {P} --wave-dir {self.S}/waves/{self.xx}-{wave}/out --codes {self.S}/codes --apply')
        return P

    def s4(self):
        P = self.recode('search'); again = self.ids(f'{P}/research-again-ids.txt')
        # A resume after a half-done second search (one agent stopped by a usage limit, South Dakota 2026-11-17) must
        # finish it: search-briefs skips anyone already searched, and the import and recode run again either way.
        if again:
            self.search(f'{P}/research-again-ids.txt', 2); P = self.recode('search-2')
        return f'second pass {len(self.ids(P + "/recode-ids.txt"))}, searched again {len(again)}'

    def s5(self):
        S, xx = self.S, self.xx; who = f'{S}/search-plan-{xx}/recode-ids.txt'
        if not self.dry and not self.ids(who): return 'nobody has a new finding: no second pass'
        self.sh(f'npx tsx scripts/stage5/coder-inputs.ts {self.common} --ids {who} --name {xx} --out {S}/code-briefs --coded-dir {S}/coded {self.table}')
        self.sh(f'{self.py}/stage5_prompts.py coder-jobs --briefs {S}/code-briefs --name {xx} --wave {S}/waves/{xx}-code')
        self.wave('code'); self.split(f'{S}/coded', f'{S}/code-briefs', xx, f'{S}/codes')
        return 'second-pass codes in ' + f'{S}/codes'

    def s6(self):
        S, xx = self.S, self.xx; P = f'{S}/search-plan-{xx}'
        rc, out = self.sh(f'{self.py}/search_list.py adopt --record-codes {S}/record-codes --codes {S}/codes --out {P}', ok=(0, 4))
        self.sh(f'{self.py}/search_effect.py --roster {S}/roster.tsv --unit {self.unit} --ids {S}/batches/{xx}-ids.txt --record-codes {S}/record-codes '
                f'--codes {S}/codes --plan {P} --json {S}/search-effect-{xx}.json')
        if rc == 4:
            raise Stop(4, f'a control person changed: {P}/reopened.tsv lists the skipped people of the group that failed. Search and code them '
                          f'(put their ids in a file and run steps 3 to 5 for them), run `search_list.py adopt` again, and report it. Then --from 7.')
        return (out.strip().splitlines() or ['adopted'])[-1]

    def s7(self):
        S, xx = self.S, self.xx; notes = f'{S}/{xx}/notes-{xx}.jsonl'; themes = f'{S}/{xx}/themes-{xx}.json'; W = f'{S}/waves/{xx}-theme'
        report = (f'npm run topic:stage5-report --prefix {self.backend} -- --topic {self.topic} --research {self.prof["research"].rstrip("/")} '
                  f'--units {self.unit} --notes-out {notes} --out {S}/early-check-{xx}1.md --early')
        rc, _ = self.sh(report, ok=(0, 3, 4))
        if rc == 3: raise Stop(10, f'some codes failed their check: read {self.dir}/step-{self.step}.log, send them back to a coder, then --from {self.step}')
        self.sh(f'npm run topic:stage5-theme-prompt --prefix {self.backend} -- --topic {self.topic} --season draft --notes {notes} --out {W}/theme-prompt.md')
        if not self.dry:
            with open(f'{W}/theme-prompt.md', 'a') as fh: fh.write(f'\n\nThe notes are in `{notes}`. Write the result to `{themes}`.\n')
            open(f'{W}/jobs.tsv', 'w').write(f'name\tprompt_file\tmodel\ttools\ntheme-{xx}\t{W}/theme-prompt.md\topus\tRead,Write\n')
        self.wave('theme', f'{W}/jobs.tsv')
        rc, out = self.sh(report + f' --themes {themes}', ok=(0, 4))
        if rc == 4:
            raise Stop(4, f'🛑 runner stop 2: the early check is over its bar. Show the runner the split and the themes ({S}/early-check-{xx}1.md), '
                          'ask one question (fix the rungs first, or carry on), and recommend one answer.')
        return 'early check passed: ' + f'{S}/early-check-{xx}1.md'


    # --- search everyone, then code once (a topic with no control groups) ------------------------------------------
    def season(self):
        """The draft season's number, from coder-config.json (a placeholder under --print when it is not written yet)."""
        cfg = f'{self.S}/coder-config.json'
        if os.path.exists(cfg) and json.load(open(cfg)).get('season'): return json.load(open(cfg))['season']
        if self.dry: return '<season from coder-config.json>'
        raise Stop(2, f'{cfg} is missing or has no "season": the season number comes from it')

    def a1(self):
        S, xx = self.S, self.xx; left = f'{S}/{xx}/search-ids.txt'
        # everyone is coded at step 2, but a person already searched for this topic this season is not searched again
        _, out = self.sh(f'{self.py}/searched.py --ids {S}/batches/{xx}-ids.txt --topic {self.topic} --season {self.season()} '
                         f'--store {self.backend}/data/source-store --out {left}')
        if not self.dry and not self.ids(left): return 'everyone was already searched: ' + out.strip()
        self.search(left, 1); return 'searched and imported; ' + (out.strip().split(' (')[0] if out else '')

    def a2(self):
        S, xx = self.S, self.xx; who = f'{S}/batches/{xx}-ids.txt'
        self.sh(f'npx tsx scripts/stage5/coder-inputs.ts {self.common} --ids {who} --name {xx} --out {S}/code-briefs --coded-dir {S}/coded {self.table}'.rstrip())
        self.sh(f'{self.py}/stage5_prompts.py coder-jobs --briefs {S}/code-briefs --name {xx} --wave {S}/waves/{xx}-code')
        self.wave('code'); self.split(f'{S}/coded', f'{S}/code-briefs', xx, f'{S}/codes')
        return 'codes in ' + f'{S}/codes'

    def a3(self): return self.s7()

    # --- a round: some people coded again ----------------------------------------------------------------------
    def owed(self, name, R):
        """Why a used round name is refused, with the people that round still owes: each in its id lists with no code
        written since the list was (lesson 2026-12-20: W4 hit the usage limit twice, each resume needed a new name, and a
        re-run with the full list would have re-coded 68 people already done). Writes them to <round>/owed-ids.txt."""
        S, owed, total = self.S, [], 0
        for kind, codes in (('rec', f'{S}/record-codes'), ('code', f'{S}/codes')):
            f = f'{R}/{kind}-ids.txt'
            if not os.path.exists(f): continue
            since = os.path.getmtime(f); who = self.ids(f); total += len(who)
            owed += [p for p in who if not (os.path.exists(f'{codes}/{p}.json') and os.path.getmtime(f'{codes}/{p}.json') >= since)]
        said = f'round "{name}" was already run for {self.xx} ({R})'
        if not owed: return f'{said}: give the next round a new name'
        open(f'{R}/owed-ids.txt', 'w').write('\n'.join(owed) + '\n')
        return (f'{said}, and {len(owed)} of its {total} people have no code written since it started: their ids are in {R}/owed-ids.txt. '
                f'Run the next round under a new name with --ids {R}/owed-ids.txt (only those people)')

    def round(self, name, ids_file, why_file):
        S, xx = self.S, self.xx; self.step = f'round-{name}'; R = f'{S}/{xx}/rounds/{name}'; keep = f'{S}/{xx}/codes-before-{name}'
        if not re.fullmatch(r'[a-z0-9]+', name): raise Stop(2, '--round is a short name of letters and digits, e.g. sb1 or r2')
        if os.path.isdir(R) and not self.dry: raise Stop(2, self.owed(name, R))
        second = set(self.ids(f'{S}/search-plan-{xx}/recode-ids.txt')); why = {}; files = []; groups = {True: [], False: []}  # True = record-only
        if ids_file:
            for p in dict.fromkeys(self.ids(ids_file)): groups[p not in second and not self.search_all].append(p)
        else:
            for rec, pat in ((True, f'{S}/record-coded/{xx}-rec-*.sendback.md'), (False, f'{S}/coded/{xx}-*.sendback.md'),
                             (True, f'{S}/{xx}/rounds/*/coded-rec/*.sendback.md'), (False, f'{S}/{xx}/rounds/*/coded/*.sendback.md')):
                for f in sorted(glob.glob(pat)):
                    files.append(f)
                    for p, reasons in sent_back(f).items():
                        if p not in groups[rec]: groups[rec].append(p)
                        why.setdefault(p, []).extend(reasons)
        if not groups[True] and not groups[False]:
            raise Stop(2, f'nobody to code again: {ids_file} is empty' if ids_file else f'nobody to code again: no unanswered .sendback.md for {xx} (pass --ids for a re-code after a ruling)')
        if groups[True]:   # coder-inputs refuses a record-only person with no office title; ask before anything is made
            ros = {r['politician_id']: r for r in csv.DictReader(open(f'{S}/roster.tsv'), delimiter='\t')} if os.path.exists(f'{S}/roster.tsv') else {}
            blank = [ros[p] for p in groups[True] if p in ros and not (ros[p].get('office') or '').strip()]
            if blank:
                raise Stop(2, f'{len(blank)} of {len(groups[True])} record-only people have no office title on the roster, e.g. {blank[0].get("full_name")}; '
                              f'the record-only pass needs it. Fill the blanks from the offices table (nothing else changes): '
                              f'npm run topic:stage5-roster --prefix backend -- --fill-office {S}/roster.tsv. Nothing was made; the round name is still free.')
        note = open(why_file).read().strip() if why_file else ''
        if not self.dry:   # both lists first: a round stopped part way names who it still owes (owed)
            os.makedirs(R, exist_ok=True)
            for rec, kind in ((True, 'rec'), (False, 'code')):
                if groups[rec]: open(f'{R}/{kind}-ids.txt', 'w').write('\n'.join(groups[rec]) + '\n')
        t0, back, done = time.time(), [], []
        for rec in (True, False):
            who = groups[rec]
            if not who: continue
            kind = 'rec' if rec else 'code'; n = f'{xx}-{kind}-{name}'; briefs = f'{R}/briefs-{kind}'; coded = f'{R}/coded' + ('-rec' if rec else '')
            codes = f'{S}/record-codes' if rec else f'{S}/codes'; ids = f'{R}/{kind}-ids.txt'
            if not self.dry:
                os.makedirs(briefs, exist_ok=True); open(ids, 'w').write('\n'.join(who) + '\n')
                for d in {codes, f'{S}/codes'}:   # every code this round may replace is kept first
                    for p in who:
                        if os.path.exists(f'{d}/{p}.json'):
                            os.makedirs(f'{keep}/{os.path.basename(d)}', exist_ok=True); shutil.copyfile(f'{d}/{p}.json', f'{keep}/{os.path.basename(d)}/{p}.json')
            self.sh(f'npx tsx scripts/stage5/coder-inputs.ts {self.common} --ids {ids} --name {n} --out {briefs} --coded-dir {coded}'
                    + (' --record-only' if rec else '') + (f' {self.table}' if self.table else ''))
            for b in sorted(glob.glob(f'{briefs}/{n}-*.ids.txt')):
                mine = self.ids(b); lines = [f'- `{p}`: ' + '; '.join(dict.fromkeys(why[p])) for p in mine if why.get(p)]
                with open(b[:-len('.ids.txt')] + '.md', 'a') as fh:
                    fh.write(f'\n\n## This is a second coding round ({name})\n\nCode these people afresh from their findings, by every rule above. '
                             'Do not open any earlier code for them.\n' + (f'\n{note}\n' if note else '')
                             + ('\nThe code check refused an earlier code for these people. Make sure yours does not do the same:\n\n' + '\n'.join(lines) + '\n' if lines else ''))
            self.sh(f'{self.py}/stage5_prompts.py coder-jobs --briefs {briefs} --name {n} --wave {S}/waves/{xx}-{kind}-{name}')
            self.wave(f'{kind}-{name}')
            for b in sorted(glob.glob(f'{briefs}/{n}-*.ids.txt')) if not self.dry else [f'{briefs}/{n}-NN.ids.txt']:
                base = os.path.basename(b)[:-len('.ids.txt')]
                rc, _ = self.sh(f'npx tsx scripts/stage5/split-codes.ts {coded}/{base}.json --config {S}/coder-config.json --codes {codes} --ids {b} --replace', ok=(0, 1, 3))
                if rc: back.append(f'{coded}/{base}.sendback.md')
            for p in who if not self.dry else []:
                new = os.path.exists(f'{codes}/{p}.json') and os.path.getmtime(f'{codes}/{p}.json') >= t0 - 1
                if new: done.append(p)
                if new and rec and os.path.exists(f'{S}/codes/{p}.json'): shutil.copyfile(f'{codes}/{p}.json', f'{S}/codes/{p}.json')   # an adopted record code follows its source
        for f in files if not self.dry else []: os.replace(f, f[:-len('.md')] + '.answered.md')
        said = f'round {name}: {len(groups[True])} record-only, {len(groups[False])} second-pass; {len(done)} coded again'
        if back: raise Stop(10, f'{said}; the round sent codes back ({", ".join(back)}): run another round under a new name')
        return f'{said}, 0 sent back. Codes replaced are kept in {keep}'


def main():
    r = Run(); first = int(opt('--from', '1')); NAMES = r.names; top = max(NAMES)
    until = opt('--until') or opt('--to', str(top)); names = {v: k for k, v in NAMES.items()}
    if until in names: until = names[until]
    if not str(until).isdigit(): raise SystemExit(f'--until is a step number 1-{top} or one of: {", ".join(NAMES.values())}')
    last = int(until)
    if '--status' in sys.argv: print(r.report()); return 0
    if opt('--person'): print(r.person(opt('--person'))); return 0
    if opt('--wave'): print(r.wave_report(os.path.abspath(opt('--wave')))); return 0
    if '--line' in sys.argv: print(r.line()); return 0
    if opt('--round'):
        b, text = r.blocked()
        if b: print(f'STOP in round {opt("--round")}, exit 4:\ntopic waits on {b}: searching only' + ('' if text == f'waits on {b}' else f'\n{text}')); return 4
        if not r.dry: os.makedirs(r.dir, exist_ok=True)
        try: print(r.round(opt('--round'), opt('--ids'), opt('--why'))); return 0
        except Stop as e: print(f'STOP in round {opt("--round")}, exit {e.code}:\n{e.msg}'); return e.code
    if not (1 <= first <= last <= top): raise SystemExit(USAGE)
    if not r.dry: os.makedirs(r.dir, exist_ok=True); os.makedirs(f'{r.S}/waves/{r.xx}-theme', exist_ok=True)
    log_path = f'{r.dir}/log.json'; log = json.load(open(log_path)) if os.path.exists(log_path) else {}
    for n in range(first, last + 1):
        r.step = n
        if r.dry: print(f'# step {n}: {NAMES[n]}')
        elif os.path.exists(f'{r.dir}/step-{n}.log'): os.replace(f'{r.dir}/step-{n}.log', f'{r.dir}/step-{n}.log.prev')
        try: r.guard(r.names[n]); summary = getattr(r, f'{r.f}{n}')()
        except Stop as e:
            print(f'STOP at step {n} ({NAMES[n]}), exit {e.code}:\n{e.msg}'); print(r.report(e.code, n)); return e.code
        if not r.dry:
            log[str(n)] = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'); json.dump(log, open(log_path, 'w'), indent=1)
            print(f'step {n} {NAMES[n]}: {summary}')
    if not r.dry: print(r.report(0 if last == top else None))
    return 0


if __name__ == '__main__':
    sys.exit(main())
