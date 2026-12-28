"""Stage 0 census, data first: take each final roll call and its voters' ids from the datasets on disk, then check
every id link against the official printed names (season-topic-prep, reference/stage0-census.md, steps 3-4).

The datasets are LegiScan bulk datasets and Open States data converted to the same layout (`9000xx` session ids),
unzipped as <ds root>/<ST>-<session id>/<ST>/<session name>/{bill,vote,people}/*.json. Nothing here calls an API.

  python3 -I scripts/census-votes.py sessions --ds <root> --state XX [--since 2017]
      Each session's bills and roll calls. A session with 50+ bills and fewer than one roll call per 10 bills, or
      roll calls that list no voter, is a GAP: its votes are not on disk, which is not "no vote" (Maryland 2023
      holds 17 roll calls for 2,284 bills). Exit 1 names each gap. A session still in progress shows as a gap too.
  python3 -I scripts/census-votes.py find --ds <root> --state XX --year YYYY --bill SB1 [--bill HJ1 ...]
      A bill's sessions and roll calls. The number form differs by state and source (SB1, SB0001, S0001; HJ1 is
      HJR1 in Virginia's data), so the bill is matched on its letters and its number, never as a string. Exit 1
      when nothing matches: try another form or the title before calling it absent. A bill can be on disk with no
      roll call while its session holds thousands (MS HB 1510 2018, HI SB 1 2023, OR HB 2002 2023, MN HF 1 2023):
      `find` prints a warning line for it.
  python3 -I scripts/census-votes.py link --ds <root> --picks <picks.tsv> --idmap <tsv> [--idmap <tsv> ...] --out <json>
      picks.tsv (tab-separated, this header): instrument_id, session, roll_call_id, note. `session` is the
      <ST>-<id>/<ST>/<session name> path `find` prints; `roll_call_id` is the chamber's final vote, picked by a
      person from `find` (RULINGS.md "Census - what one record is"). Writes every voter with its LegiScan
      people_id and the roster politician the ID maps give it (two maps that disagree on a person: exit 2).
  python3 -I scripts/census-votes.py xcheck --linked <json> --official <json> [--official <json> ...]
      --roster <tsv> --out <json> [--tamper]
      Every linked voter's roster surname must sit in the same column (Yea or Nay) of the official printed names.
      official JSON: {"rollcalls": [{"roll_call_id", "yeas", "nays", "yea_names": [..], "nay_names": [..], "url"}]}.
      roster TSV: a header with `id` or `politician_id`, and `last_name`. Prints each tally that differs from the
      dataset's (the official record wins; report both). A mismatch where the surname is in neither column is a
      name form: drop that link. A mismatch where it is in the OTHER column is a wrong vote: exit 1.
      --tamper flips one linked Yea to Nay: the positive control. Run it first and watch it exit 1.
      Exit 2 = no verdict (no linked vote reached an official name list).
"""
import argparse, glob, json, os, re, sys, unicodedata
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'legiscan'))
import sessions  # noqa: E402  the one door to the session folders

UUID = re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')


def bill_key(num):
    """('HJ', 1) for HJ 1, HJR1, H.J.R. 1, HJ0001. A trailing R (resolution) is dropped from the letters."""
    m = re.match(r'^\s*([A-Za-z.\s]*?)\s*0*(\d+)\s*$', num or '')
    if not m: return None
    letters = re.sub(r'[^A-Z]', '', m.group(1).upper())
    if len(letters) > 1 and letters.endswith('R') and letters not in ('HR', 'SR'): letters = letters[:-1]
    return letters, int(m.group(2))


def sessions_of(ds, st):
    return sorted(sessions.files(ds, st, st, '*'))


def first_bill(sess):
    for f in glob.glob(os.path.join(sess, 'bill', '*.json')):
        return json.load(open(f))['bill']['session']
    return None


def cmd_sessions(a):
    gaps, seen = [], 0
    for sess in sessions_of(a.ds, a.state):
        s = first_bill(sess)
        if not s or s['year_end'] < a.since: continue
        seen += 1
        bills = len(glob.glob(os.path.join(sess, 'bill', '*.json')))
        votes = sorted(glob.glob(os.path.join(sess, 'vote', '*.json')))
        sample = votes[:: max(1, len(votes) // 20)][:20]
        named = sum(1 for f in sample if json.load(open(f))['roll_call'].get('votes'))
        gap = bills >= 50 and (len(votes) * 10 < bills or (sample and named * 10 < len(sample)))
        rel = os.path.relpath(sess, a.ds)
        print(f"{rel:60} bills {bills:5}  roll calls {len(votes):6}  with voters {named}/{len(sample)}{'   <-- GAP' if gap else ''}")
        if gap: gaps.append(rel)
    if not seen: print(f'no {a.state} session from {a.since} on under {a.ds}: no verdict'); return 2
    for g in gaps: print(f'GAP {g}: its votes are not on disk; that is not "no vote"')
    return 1 if gaps else 0


def cmd_find(a):
    want = {bill_key(b) for b in a.bill}
    hits = 0
    for sess in sessions_of(a.ds, a.state):
        for f in sorted(glob.glob(os.path.join(sess, 'bill', '*.json'))):
            if bill_key(os.path.basename(f)[:-5]) not in want: continue
            b = json.load(open(f))['bill']; s = b['session']
            if not (s['year_start'] <= a.year <= s['year_end']): continue
            hits += 1
            print(f"## {os.path.relpath(sess, a.ds)} | {b['bill_number']} | {s['session_name']} | {b['title'][:80]}")
            print(f"   sponsors: {', '.join(x['name'] for x in b.get('sponsors', [])[:6])}{' …' if len(b.get('sponsors', [])) > 6 else ''}")
            for t in b.get('texts', []): print(f"   text {t.get('type')}: {t.get('state_link') or t.get('url')}")
            for x in b.get('amendments', []): print(f"   amendment {x.get('title')}: {x.get('state_link') or x.get('url')}")
            for v in b['votes']:
                print(f"   {v['roll_call_id']} {v['date']} {v['chamber']} {v['yea']}-{v['nay']} nv{v['nv']} ab{v['absent']} {v['desc'][:70]}")
            if not b['votes']:
                print('   ⚠ NO ROLL CALL ON DISK for this bill (its session may hold others): use the name route; not "no vote"')
    if not hits: print(f'NONE {a.state} {a.year} {a.bill}: try another number form or the title; absent here is not absent'); return 1
    return 0


def read_idmaps(paths):
    m, conflicts = {}, []
    for p in paths:
        for line in open(p):
            f = line.rstrip('\n').split('\t')
            if len(f) < 2 or not f[0].strip().isdigit() or not UUID.match(f[1].strip()): continue
            k, v = f[0].strip(), f[1].strip()
            if k in m and m[k] != v: conflicts.append((k, m[k], v))
            m[k] = v
    return m, conflicts


def cmd_link(a):
    idmap, conflicts = read_idmaps(a.idmap)
    if conflicts:
        for c in conflicts: print('CONFLICT people_id %s -> %s and %s' % c)
        return 2
    rows = [l.rstrip('\n').split('\t') for l in open(a.picks) if l.strip()]
    head, rows = rows[0], rows[1:]
    ix = {k: head.index(k) for k in ('instrument_id', 'session', 'roll_call_id')}
    out, bad = [], 0
    for r in rows:
        sess, rc = r[ix['session']], r[ix['roll_call_id']]
        sessions.session(sess.split('/')[0], a.ds)
        vf = os.path.join(a.ds, sess, 'vote', f'{rc}.json')
        if not os.path.exists(vf): print(f'MISSING {vf}'); bad += 1; continue
        v = json.load(open(vf))['roll_call']
        votes = [{'people_id': x['people_id'], 'vote': x['vote_text'],
                  'politician_id': idmap.get(str(x['people_id']))} for x in v['votes']]
        n = sum(1 for x in votes if x['politician_id'])
        out.append({'instrument_id': r[ix['instrument_id']], 'session': sess, 'roll_call_id': int(rc),
                    'chamber': v['chamber'], 'date': v['date'], 'desc': v['desc'], 'yeas': v['yea'], 'nays': v['nay'],
                    'state_link': v.get('state_link') or v.get('url'), 'votes': votes})
        print(f"{r[ix['instrument_id']]:24} {v['chamber']} {v['date']} {v['yea']}-{v['nay']} voters {len(votes)} linked {n}  {v.get('state_link') or ''}")
        if not votes: print(f'   ⚠ roll call {rc} lists no voter: use the name route'); bad += 1
    json.dump({'rollcalls': out}, open(a.out, 'w'), indent=1)
    print(f'{len(out)} roll calls -> {a.out}')
    return 1 if bad else 0


def norm(s):
    return re.sub(r'[^a-z ]', ' ', unicodedata.normalize('NFKD', s or '').encode('ascii', 'ignore').decode().lower())


def cmd_xcheck(a):
    lines = [l.rstrip('\n').split('\t') for l in open(a.roster)]
    head = lines[0]
    pid_col = head.index('politician_id') if 'politician_id' in head else head.index('id')
    sur = {r[pid_col]: r[head.index('last_name')] for r in lines[1:] if len(r) > pid_col}
    official = {}
    for p in a.official:
        for rc in json.load(open(p))['rollcalls']: official[int(rc['roll_call_id'])] = rc
    linked = json.load(open(a.linked))['rollcalls']
    checked, nonames, tallies, bad, tampered = 0, [], [], [], None
    for r in linked:
        o = official.get(r['roll_call_id'])
        if not o or not (o.get('yea_names') and o.get('nay_names')): nonames.append(r['roll_call_id']); continue
        if (o.get('yeas'), o.get('nays')) != (r['yeas'], r['nays']):
            tallies.append({'roll_call_id': r['roll_call_id'], 'instrument_id': r['instrument_id'],
                            'official': f"{o.get('yeas')}-{o.get('nays')}", 'dataset': f"{r['yeas']}-{r['nays']}"})
        cols = {'Yea': ' | '.join(norm(x) for x in o['yea_names']), 'Nay': ' | '.join(norm(x) for x in o['nay_names'])}
        for v in r['votes']:
            pid, vote = v['politician_id'], v['vote']
            if not pid or pid not in sur or vote not in cols: continue
            if a.tamper and tampered is None and vote == 'Yea': vote, tampered = 'Nay', (r['instrument_id'], r['roll_call_id'], pid)
            words = [w for w in norm(sur[pid]).split() if len(w) > 2]
            checked += 1
            if not words or not any(re.search(rf'\b{w}\b', cols[vote]) for w in words):
                other = 'Nay' if vote == 'Yea' else 'Yea'
                bad.append({'instrument_id': r['instrument_id'], 'roll_call_id': r['roll_call_id'], 'politician_id': pid,
                            'last_name': sur[pid], 'dataset_vote': vote,
                            'in_other_column': bool(words) and any(re.search(rf'\b{w}\b', cols[other]) for w in words)})
    wrong = [b for b in bad if b['in_other_column']]
    json.dump({'checked': checked, 'rollcalls_without_official_names': nonames, 'tally_differences': tallies,
               'tampered': tampered, 'mismatches': bad}, open(a.out, 'w'), indent=1)
    print(f'checked {checked} linked votes; {len(bad)} mismatches ({len(wrong)} in the other column); '
          f'{len(nonames)} roll calls had no official names; {len(tallies)} tallies differ; tampered={tampered}')
    for t in tallies: print(f"  tally {t['instrument_id']} rc {t['roll_call_id']}: official {t['official']}, dataset {t['dataset']}")
    for b in bad: print(f"  {'WRONG VOTE' if b['in_other_column'] else 'name form '} {b['instrument_id']} rc {b['roll_call_id']} {b['last_name']} {b['dataset_vote']}")
    if not checked: print('no linked vote reached an official name list: no verdict'); return 2
    return 1 if wrong else 0


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest='cmd', required=True)
    s = sub.add_parser('sessions'); s.add_argument('--ds', required=True); s.add_argument('--state', required=True)
    s.add_argument('--since', type=int, default=2017)
    f = sub.add_parser('find'); f.add_argument('--ds', required=True); f.add_argument('--state', required=True)
    f.add_argument('--year', type=int, required=True); f.add_argument('--bill', action='append', required=True)
    l = sub.add_parser('link'); l.add_argument('--ds', required=True); l.add_argument('--picks', required=True)
    l.add_argument('--idmap', action='append', required=True); l.add_argument('--out', required=True)
    x = sub.add_parser('xcheck'); x.add_argument('--linked', required=True); x.add_argument('--official', action='append', required=True)
    x.add_argument('--roster', required=True); x.add_argument('--out', required=True); x.add_argument('--tamper', action='store_true')
    a = p.parse_args()
    if getattr(a, 'state', None): a.state = a.state.upper()
    sys.exit({'sessions': cmd_sessions, 'find': cmd_find, 'link': cmd_link, 'xcheck': cmd_xcheck}[a.cmd](a))


if __name__ == '__main__':
    main()
