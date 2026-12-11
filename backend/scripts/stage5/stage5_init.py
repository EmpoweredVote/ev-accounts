"""Stage 5 set-up for a topic that has none yet: writes the five files the Stage 5 tools need, each only if missing.

  python3 -I scripts/stage5/stage5_init.py --topic <key> [--print]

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
Then prints the stop sheet. 🛑 It never writes "set_up_ok": that is the runner's yes, recorded in their words.
Nothing is copied from another topic: no settled line, skip rule, side or coder ruling carries over.
It writes nothing to the database. --print shows what it would write and writes nothing.
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from _args import opt
import csv, json, re, shutil, subprocess
from collections import Counter
from next_step import BACKEND, RESEARCH, S3, SKILL, db_json, sh

ROOT = os.path.dirname(BACKEND)
USAGE = 'stage5_init.py --topic <key> [--print]'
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


def main():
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

    prof = json.loads(open(os.path.join(S, 'topic-profile.json')).read()) if have('topic-profile.json') else {}
    drafts = [k for k in ('search', 'triage') if 'DRAFT' in json.dumps(prof.get(k, ''))]
    print('\n'.join(did or ['every set-up file already exists; nothing written']))
    print('\n'.join([
        '', f'STOP SHEET for {key} (STAGE5-NEW-TOPIC.md step 3). Ask the runner, one question each, with a recommendation:',
        f'  1. search subjects and words{" (still DRAFT: rewrite them from the ladder first)" if "search" in drafts else ""}: {S}/topic-profile.json "search"',
        f'  2. triage sentences{" (still DRAFT)" if "triage" in drafts else ""}: "rung_acts" and "no_rung_kinds"',
        '  3. sides: null (recommended while there is no record script; a record script needs sides and its own measurement)',
        '  4. coder-written summaries: on (recommended; both earlier topics ruled on)',
        f'  5. the state order: {S}/STATE-QUEUE.md',
        'On the runner\'s yes, add "set_up_ok": "<who>, <date>: <their words>" to the profile. Never add it without that yes.']))


if __name__ == '__main__':
    main()
