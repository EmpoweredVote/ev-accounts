"""Stage 5 set-up for a topic that has none yet: writes the five files the Stage 5 tools need, each only if missing.

  python3 -I scripts/stage5/stage5_init.py --topic <key> [--print]
  python3 -I scripts/stage5/stage5_init.py sessions --stage5 <stage5> [--print]     (only the links to the bill sessions)
  python3 -I scripts/stage5/stage5_init.py lint --profile <stage5>/topic-profile.json [--triage-ruling <id>] [--print]

Why (2026-12-03): voting-rights had to work out these files on its own, and gun-policy's were built by hand over weeks.
The checklist is `.claude/skills/season-topic-prep/STAGE5-NEW-TOPIC.md`; next_step.py reports the set-up as open
until every file exists and the profile carries the runner's "set_up_ok".

Writes into `<research root>/s3-prep-<key>/stage5/`, never over an existing file:
  roster.tsv          topic:stage5-roster (read-only against the database)
  coder-config.json   the draft season's pinned revision: question, rungs, codebook version
  coder-notes.md      the runner's own notes (written once, never generated)
  coder-rulings.md    generated from the rulings store: `npm run rulings -- build --coder-sheet <stage5> --topic <key>`,
                      then coder-notes.md verbatim. Edit coder-notes.md, never this file.
  topic-profile.json  from templates/stage5-topic-profile.example.json: no skip rule, no record script, no sides,
                      search lists marked DRAFT (one line per rung, to be rewritten by the session from the ladder)
  STATE-QUEUE.md      every state with 20 or more sitting state-level people on the roster: states with a
                      legislature profile first (their readers exist), then by roster size. The runner reorders it.
                      Linked from process-efficiency-2026-11/STATE-QUEUE-<key>.md, the path NEXT.md reads.
  legiscan/ds/        a link for each whole bill session we hold, one source a session (sessions.tsv), at the place the vote tools look. The
                      sessions are read packed, so most links point at nothing: that is normal. Again after new sessions came.
Then prints what the session must still fill. It never writes "set_up_ok": `lint` does, or the runner's own words.
Nothing is copied from another topic: no settled line, skip rule, side or coder ruling carries over.
It writes nothing to the database. --print shows what it would write and writes nothing.

lint (spec 2026-12-12 §4 row 13: the set-up stop became this check). Writes "set_up_ok": "auto: lint, triage approved
with Stage 4 yes #1 <date>" into the profile only when every condition holds; else prints each failed one as "- …",
writes nothing and exits 1:
  - summaries on: coder-config.json "coder_summaries" is true;
  - every rung number of coder-config.json's ladder is named in triage.rung_acts as "rung <n>";
  - nothing in "search" or "triage" says DRAFT, and both triage sentences are there;
  - search.words has 4 to 8 entries;
  - the state queue (<stage5>/STATE-QUEUE.md, or the older STATE-QUEUE-<key>.md) holds at least one state and no
    federal (`us`) row: federal runs first, from next_step.py, before any queued state;
  - <research>/stage4/README.md logs a dated yes #1 by Chris Andrews or Chris Cantrell, and both triage sentences
    appear in the Stage 4 package (README.md or revision.md, spaces folded): the yes covered them. <date> is the
    newest such yes. A Source-path topic has no Stage 4: --triage-ruling <id> names instead a ruling of the store
    (repo or local root, as blocked.py reads them) that is `active`, names the topic in scope.topics, and holds both
    triage sentences; "set_up_ok" then reads "auto: lint, triage approved by ruling <id>".
A "set_up_ok" already in the profile is never replaced (exit 0). Exit 2: the profile or coder-config.json does not read.
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from _args import opt
import csv, glob, json, re, shutil, subprocess
from collections import Counter
from next_step import BACKEND, RESEARCH, S3, SKILL, db_json, sh
import _door

ROOT = os.path.dirname(BACKEND)
USAGE = 'stage5_init.py --topic <key> [--print] | sessions --stage5 <stage5> [--print] | lint --profile <topic-profile.json> [--triage-ruling <id>] [--print]'
NAMES = dict(al='Alabama', ak='Alaska', az='Arizona', ar='Arkansas', ca='California', co='Colorado', ct='Connecticut',
             de='Delaware', fl='Florida', ga='Georgia', hi='Hawaii', id='Idaho', il='Illinois', in_='Indiana', ia='Iowa',
             ks='Kansas', ky='Kentucky', la='Louisiana', me='Maine', md='Maryland', ma='Massachusetts', mi='Michigan',
             mn='Minnesota', ms='Mississippi', mo='Missouri', mt='Montana', ne='Nebraska', nv='Nevada', nh='New Hampshire',
             nj='New Jersey', nm='New Mexico', ny='New York', nc='North Carolina', nd='North Dakota', oh='Ohio', ok='Oklahoma',
             or_='Oregon', pa='Pennsylvania', ri='Rhode Island', sc='South Carolina', sd='South Dakota', tn='Tennessee',
             tx='Texas', ut='Utah', vt='Vermont', va='Virginia', wa='Washington', wv='West Virginia', wi='Wisconsin',
             wy='Wyoming', dc='District of Columbia', pr='Puerto Rico')
NAMES = {k.rstrip('_'): v for k, v in NAMES.items()}
EVIDENCE = ('federal and state: `record` (a counted roll call or a sponsorship on a bill in the store), `own-words`, or '
            '`joint`; local: own words only (a local record may support them, never seat alone)')


def ladder(key):
    k = key.replace("'", "''")
    rows = db_json(f"""
      select tr.id::text as rev_id, coalesce(tr.question_text, t.question_text) as question, t.title, sr.value, sr.text
        from inform.compass_topics t
        join inform.season_questions sq on sq.topic_id = t.id and sq.season_id = '{S3}'
        join inform.compass_topic_revisions tr on tr.id = sq.topic_revision_id
        join inform.compass_stance_revisions sr on sr.topic_revision_id = tr.id
       where t.topic_key = '{k}' and sr.value > 0 order by sr.value""")
    if not rows: raise SystemExit(f'{key}: the draft season pins no rungs (not in Season 3, or not pinned)')
    return rows


def codebook_version():
    m = re.search(r'\*\*Version:\*\*\s*([\d.]+)', open(os.path.join(ROOT, 'docs/codebook/stance-and-quote-codebook.md')).read())
    return m.group(1) if m else ''


def queue_text(key, roster):
    n = Counter(r['state'].lower() for r in csv.DictReader(open(roster), delimiter='\t')
                if r.get('level') == 'state' and r.get('scope') in ('sitting', 'both') and r.get('state'))
    prof = lambda xx: os.path.exists(os.path.join(BACKEND, 'data', 'legislatures', f'{xx}.json'))
    states = sorted((xx for xx, c in n.items() if c >= 20), key=lambda xx: (not prof(xx), -n[xx], xx))
    rows = [f"| {i} | {NAMES.get(xx, xx.upper())} | {xx} | {'legislature profile on file' if prof(xx) else 'no legislature profile yet (a reader session first)'} | {n[xx]} sitting |"
            for i, xx in enumerate(states, 1)]
    return '\n'.join([
        f'# State queue: {key} Stage 5', '',
        'Local only. `desk.py start --queue` reads this. The tracker (progress.ts) says what is done; this file says the ORDER.',
        'Written by stage5_init.py: states with a legislature profile first, then by roster size. The runner may reorder it',
        'at any time; a session never does. Mark a row 🛑 in its first cell to hold it, with the reason in its last cell.', '',
        '| Order | State | xx | Reader | People |', '|---|---|---|---|---|', *rows, ''])


# Special sessions that share their years with a LegiScan session and are not in it (compared bill by bill, 2026-12-29). Of the 187
# Open States sessions with such years, all others are the same session as LegiScan's, California's special ones included.
OWN_BILLS = {'MN-900141', 'UT-900044', 'UT-900045'}


def link_sessions(S, dry):
    """Link every whole bill session of sessions.tsv into S/legiscan/ds. Never over what is there. A partial session (a few
    bills cut out for one topic) gets no link: its missing votes would read as "no vote". A session we hold from both sources gets
    one link, LegiScan's unless the folder has the other: with both, every bill counts twice. '' when nothing was missing."""
    ds = os.path.join(S, 'legiscan', 'ds'); L = {n: r for n, r in _door.listed().items() if r['kind'] != 'partial'}
    ours = lambda r: r['kind'] == 'openstates'
    same = lambda a, b: a['name'][:2] == b['name'][:2] and ours(a) != ours(b) and not {a['name'], b['name']} & OWN_BILLS and a['year_start'] <= b['year_end'] and b['year_start'] <= a['year_end']
    there = [r for n, r in L.items() if os.path.lexists(os.path.join(ds, n))]; taken = lambda r, by: any(same(r, x) for x in by)
    first = [r for n, r in sorted(L.items()) if not ours(r) and r not in there and not taken(r, there)]
    more = [r for n, r in sorted(L.items()) if ours(r) and r not in there and not taken(r, there + first)]
    new = {r['name']: str(_door.root() / r['home']) for r in first + more}
    if not new: return ''
    if dry: return f'would link {len(new)} bill sessions in {ds}'
    os.makedirs(ds, exist_ok=True)
    for n, home in new.items(): os.symlink(home, os.path.join(ds, n))
    return f'linked {len(new)} bill sessions in {ds} (read packed, in memory; a link that points at nothing is normal)'


def link_queue(S, key, H, dry):
    """Link H/STATE-QUEUE-<key>.md (where NEXT.md reads the queue) to S/STATE-QUEUE.md, so one queue answers at both
    paths. Never over a file or link already there. Returns what it did, or '' when there was nothing to do."""
    src, dst = os.path.join(S, 'STATE-QUEUE.md'), os.path.join(H, f'STATE-QUEUE-{key}.md')
    if os.path.lexists(dst): return ''
    if not os.path.exists(src): return f'no STATE-QUEUE.md yet, so no link at {dst}'
    if dry: return f'would link {dst} -> {src}'
    os.symlink(src, dst); return f'linked {dst} -> {src} (where NEXT.md reads the queue)'


def coder_rulings(S, key, dry):
    """coder-notes.md (the runner's own notes, never generated), then the generated coder-rulings.md built from the rulings store."""
    notes = os.path.join(S, 'coder-notes.md')
    if dry: return 'would write coder-notes.md and build coder-rulings.md from the rulings store'
    if not os.path.exists(notes):
        open(notes, 'w').write(
            f'<!-- {key}: notes and bill readings for this topic go below, one `## <title> {{all}}` or `{{xx}}` section each. '
            'Nothing here is copied from another topic. -->\n')
    # An argument list, not a shell string: a path with spaces stays one argument. shutil.which finds npm.cmd on
    # Windows, where a bare 'npm' in an argument list is not found (CreateProcess does not try .cmd).
    npm = shutil.which('npm')
    if not npm: raise SystemExit('npm not found on PATH; cannot build coder-rulings.md')
    p = subprocess.run([npm, 'run', '-s', '--prefix', BACKEND, 'rulings', '--', 'build', '--coder-sheet', S, '--topic', key],
                       capture_output=True, text=True, cwd=BACKEND)
    out = (p.stdout + p.stderr).strip()
    if p.returncode: raise SystemExit(f'building coder-rulings.md failed: {out[-400:]}')
    return 'wrote coder-notes.md; built coder-rulings.md from the rulings store: ' + ' '.join(out.splitlines()[-2:])[:300]


def fold(text): return ' '.join(str(text or '').split()).lower()


def triage_ruling(rid, key, acts, kinds):
    """Problems with --triage-ruling <rid>: it must be in the store, `active`, scoped to <key>, and hold both sentences."""
    import blocked
    for root in blocked.roots():
        for p in glob.glob(os.path.join(root, '*.md')) + glob.glob(os.path.join(root, 'proposals', '*.md')):
            try: fm = blocked.front(p)
            except blocked.Unreadable: continue
            if fm.get('id') != rid: continue
            out = []
            if fm.get('status') != 'active': out.append(f'ruling {rid} is {fm.get("status") or "without a status"}, not active')
            if not (isinstance(fm.get('topics'), list) and key in fm['topics']): out.append(f'ruling {rid} is not scoped to {key}')
            if acts.strip() and kinds.strip() and not (fold(acts) in fold(open(p).read()) and fold(kinds) in fold(open(p).read())):
                out.append(f'the triage sentences are not in ruling {rid}, so it did not approve them')
            return out
    return [f'no ruling {rid} in the rulings store']


def lint_problems(prof, ruling=None):
    """(problems, citation: "Stage 4 yes #1 <date>" or "ruling <id>", or None). Raises SystemExit(2) when
    coder-config.json does not read."""
    S, R, key = prof.get('stage5') or '', prof.get('research') or '', prof.get('topic_key') or ''
    try: cfg = json.load(open(os.path.join(S, 'coder-config.json')))
    except (OSError, ValueError) as e: print(f'NO VERDICT: {S}/coder-config.json does not read ({e})'); sys.exit(2)
    rungs = [int(m) for m in re.findall(r'^\s*(\d+)\.\s', cfg.get('ladder_text', ''), re.M)]
    if not rungs: print(f'NO VERDICT: {S}/coder-config.json holds no rungs'); sys.exit(2)
    out, search, triage = [], prof.get('search') or {}, prof.get('triage') or {}
    if cfg.get('coder_summaries') is not True: out.append('summaries are not on: coder-config.json "coder_summaries" is not true')
    if 'DRAFT' in json.dumps(search) + json.dumps(triage): out.append('a DRAFT line is still in "search" or "triage": rewrite it from the ladder')
    acts, kinds = triage.get('rung_acts') or '', triage.get('no_rung_kinds') or ''
    if not acts.strip() or not kinds.strip(): out.append('triage: "rung_acts" or "no_rung_kinds" is empty')
    gone = [n for n in rungs if not re.search(rf'\brung {n}\b', acts, re.I)]
    if gone: out.append('triage.rung_acts names no ' + ', '.join(f'rung {n}' for n in gone) + ' (each rung as "rung <n>")')
    words = search.get('words')
    if not isinstance(words, list) or not 4 <= len(words) <= 8 or not all(isinstance(w, str) and w.strip() for w in words):
        out.append(f'search.words must be 4 to 8 words to type into a site search (has {len(words) if isinstance(words, list) else "none"})')
    from next_step import queue_file
    from desk import queue_rows
    q = queue_file(key, S, RESEARCH); rows = queue_rows(open(q).read()) if q else []
    if not rows: out.append(f'no state queue with a state in it ({S}/STATE-QUEUE.md)')
    elif any(r[2] == 'us' for r in rows): out.append(f'federal is a row of the state queue {q}: federal runs first, before any state, so take the row out')
    if ruling:
        return out + triage_ruling(ruling, key, acts, kinds), f'ruling {ruling}'
    readme = os.path.join(R, 'stage4', 'README.md'); text = open(readme).read() if os.path.exists(readme) else ''
    dates = re.findall(r'^\s*-\s*(\d{4}-\d{2}-\d{2})\b.*\byes #1\b.*\(Chris (?:Andrews|Cantrell)\)', text, re.I | re.M)
    pkg = fold(text + (open(os.path.join(R, 'stage4', 'revision.md')).read() if os.path.exists(os.path.join(R, 'stage4', 'revision.md')) else ''))
    if not dates: out.append(f'no dated Stage 4 yes #1 by Chris Andrews or Chris Cantrell in {readme}: the triage sentences need the runner\'s yes')
    elif acts.strip() and kinds.strip() and not (fold(acts) in pkg and fold(kinds) in pkg):
        out.append('the triage sentences are not in the Stage 4 package (stage4/README.md or revision.md), so yes #1 did not cover them')
    return out, (f'Stage 4 yes #1 {max(dates)}' if dates else None)


def lint():
    pfile = opt('--profile', required=True, usage=USAGE); dry = '--print' in sys.argv
    try: prof = json.load(open(pfile))
    except (OSError, ValueError) as e: print(f'NO VERDICT: {pfile} does not read ({e})'); sys.exit(2)
    if prof.get('set_up_ok'):
        print(f'set_up_ok is already there, left as it is: {prof["set_up_ok"]}'); return
    probs, cite = lint_problems(prof, opt('--triage-ruling'))
    if probs:
        print(f'set-up lint: {len(probs)} condition(s) do not hold; nothing written:'); print('\n'.join(f'- {p}' for p in probs)); sys.exit(1)
    prof['set_up_ok'] = f'auto: lint, triage approved with {cite}' if cite.startswith('Stage') else f'auto: lint, triage approved by {cite}'
    if dry: print(f'would write "set_up_ok": "{prof["set_up_ok"]}"'); return
    open(pfile, 'w').write(json.dumps(prof, indent=1, ensure_ascii=False) + '\n')
    print(f'set-up lint: every condition holds; wrote "set_up_ok": "{prof["set_up_ok"]}"')


def main():
    if sys.argv[1:2] == ['lint']: return lint()
    if sys.argv[1:2] == ['sessions']:
        S = os.path.abspath(opt('--stage5', required=True, usage=USAGE))
        if not os.path.isdir(S): raise SystemExit(f'{S} is not a folder')
        return print(link_sessions(S, '--print' in sys.argv) or 'every bill session is linked already; nothing written')
    key = opt('--topic', required=True, usage=USAGE); dry = '--print' in sys.argv
    R = os.path.join(RESEARCH, f's3-prep-{key}'); S = os.path.join(R, 'stage5'); did = []
    if not os.path.isdir(R): raise SystemExit(f'{R} does not exist: run next_step.py first (an old trail may need a ruling)')
    lad = ladder(key)
    write = lambda name, text: (did.append(f'would write {name}') if dry else (open(os.path.join(S, name), 'w').write(text), did.append(f'wrote {name}')))
    if not dry: os.makedirs(S, exist_ok=True)
    have = lambda name: os.path.exists(os.path.join(S, name))

    if not have('roster.tsv'):
        if dry: did.append('would run topic:stage5-roster')
        else:
            rc, out = sh(f'npm run -s topic:stage5-roster -- --topic {key} --out {S}/roster.tsv')
            if rc: raise SystemExit(f'topic:stage5-roster failed: {out[-400:]}')
            did.append('wrote roster.tsv: ' + ' '.join(out.splitlines()[-3:])[:300])
    if not have('coder-config.json'):
        text = f'   Question: "{lad[0]["question"]}"\n' + '\n'.join(f'   {r["value"]}. {r["text"]}' for r in lad)
        write('coder-config.json', json.dumps({
            'topic_key': key, 'season': 3, 'season_id': S3, 'revision_id': lad[0]['rev_id'], 'codebook': codebook_version(),
            'date': sh('date +%Y-%m-%d')[1], 'ladder_text': text, 'evidence_basis_by_level': EVIDENCE,
            'coder_summaries': True}, indent=1) + '\n')
    if not have('coder-rulings.md'):
        did.append(coder_rulings(S, key, dry))
    if not have('topic-profile.json'):
        p = json.load(open(os.path.join(ROOT, SKILL, 'templates', 'stage5-topic-profile.example.json')))
        p.update({'topic_key': key, 'label': f'{key} S3 Stage 5', 'topic_name': lad[0]['title'].lower(), 'research': R, 'stage5': S,
                  'sides': None, 'record_script': False, 'control_groups': [], 'settled': [],
                  'search': {'subjects': [f'DRAFT (rewrite from the ladder; runner approves): rung {r["value"]}: {r["text"]}' for r in lad],
                             'words': ['DRAFT: words a searcher types into a site search'],
                             'subject_examples': ['DRAFT: a subject tag in plain words']},
                  'fill_flag': key.replace('-', '_'),
                  'triage': {'rung_acts': 'DRAFT: what a bill must do to carry a position on this topic (from the ladder and the rulings)',
                             'no_rung_kinds': 'DRAFT: the kinds of bill on the topic that carry none'},
                  'openstates_extracts': os.path.join(RESEARCH, 'legiscan-cache', 'openstates', 'extracts', '2026-11', '{xx}'),
                  '_set_up_ok': 'Added by the runner\'s yes only: "<who>, <date>: <their words>". next_step.py treats the set-up as open until it is here.'})
        write('topic-profile.json', json.dumps(p, indent=1, ensure_ascii=False) + '\n')
    if not have('STATE-QUEUE.md') and not os.path.exists(os.path.join(RESEARCH, 'process-efficiency-2026-11', f'STATE-QUEUE-{key}.md')):
        if have('roster.tsv'): write('STATE-QUEUE.md', queue_text(key, os.path.join(S, 'roster.tsv')))
        else: did.append('would write STATE-QUEUE.md from the roster')
    if dry and not have('STATE-QUEUE.md') and did and did[-1].startswith('would write STATE-QUEUE.md'):
        did.append(f'would link {os.path.join(RESEARCH, "process-efficiency-2026-11", f"STATE-QUEUE-{key}.md")} to it')
    elif (msg := link_queue(S, key, os.path.join(RESEARCH, 'process-efficiency-2026-11'), dry)): did.append(msg)

    if msg := link_sessions(S, dry): did.append(msg)

    prof = json.loads(open(os.path.join(S, 'topic-profile.json')).read()) if have('topic-profile.json') else {}
    drafts = [k for k in ('search', 'triage') if 'DRAFT' in json.dumps(prof.get(k, ''))]
    print('\n'.join(did or ['every set-up file already exists; nothing written']))
    print('\n'.join([
        '', f'NEXT for {key} (STAGE5-NEW-TOPIC.md steps 2 and 3):',
        f'  1. search subjects and words{" (still DRAFT: rewrite them from the ladder)" if "search" in drafts else ""}: {S}/topic-profile.json "search"',
        f'  2. triage sentences{" (still DRAFT: copy them from the Stage 4 package yes #1 approved)" if "triage" in drafts else ""}: "rung_acts" and "no_rung_kinds"',
        f'  3. then: python3 -I scripts/stage5/stage5_init.py lint --profile {S}/topic-profile.json (it writes "set_up_ok")']))


if __name__ == '__main__':
    main()
