"""Write one state's essentials.legislative_service migration from a reviewed proposal and its legislature check.

  python3 scripts/legislative-service-migration.py --state TN --slot CA_0458 \
    --proposal data/legislative-service/2026-12-03-TN-proposal.json \
    --check data/legislative-service/2026-12-03-TN-check.json --out migrations/CA_0458_....sql \
    [--task 2.1] [--offroster-note "why the legislature names someone else"] [--checked-on 2026-12-03]

The proposal comes from scripts/legislative-service-openstates.ts; the check from a per-state script that compares
each span with the legislature's own member pages (TN: scripts/legislative-service-check-tn.py). Rules (fail closed):
  * a person whose seat the legislature now gives to someone else (OFF-ROSTER) gets no rows: an open span would say
    they still serve;
  * a span the check accepts (OK, the WA check's OK-MOVE / OK-EARLY, the UT check's OK-EXACT) or cannot date (UNKNOWN start) is loaded
    as the source gives it;
  * a CLOSED span the check rejects (OUTSIDE, WRONG-CHAMBER) or cannot check (UNCHECKED) is left out;
  * an OPEN span the check rejects or cannot check is loaded with its start UNKNOWN: our seat and the legislature's
    roster both show the person serving, but the start date is not confirmed. The source note says so;
  * a name-only match must be listed in VERIFIED with the source that confirmed it, or the script stops.
"""
import argparse, json
ap = argparse.ArgumentParser()
for a in ('--state', '--slot', '--proposal', '--check', '--out'): ap.add_argument(a, required=True)
ap.add_argument('--task', default='2.1, the tenure pilot')
ap.add_argument('--offroster-note', default='Tennessee members take\n--   office on election day, and our seating predates the 2026-11-03 election.')
ap.add_argument('--checked-on', default='2026-12-03')
ap.add_argument('--verified', action='append', default=[], metavar='NAME=SOURCE',
                help='a name-only match confirmed by hand: our full name, then the page that names this person in our seat')
args = ap.parse_args()
VERIFIED: dict[str, str] = dict(v.split('=', 1) for v in args.verified)
ACCEPT = ('OK', 'OK-MOVE', 'OK-EARLY', 'OK-EXACT', 'UNKNOWN')
REJECT = ('OUTSIDE', 'WRONG-CHAMBER', 'UNCHECKED')
q = lambda s: 'NULL' if s is None else "'" + str(s).replace("'", "''") + "'"
prop, chk = json.load(open(args.proposal)), json.load(open(args.check))
assert prop['state'] == args.state, prop['state']
slot, st = args.slot, args.state
rows, off, blanked, dropped, kept_people, starts = [], [], [], [], set(), []
for p in prop['proposals']:
    if not p['openstates_id'] or 'seated' not in p['kinds']: continue
    c = chk['people'][p['politician_id']]
    if c['person'] != 'ON-ROSTER':
        if c['seat']: off.append(f"{p['full_name']} ({c['seat']}; the legislature lists {c['page_name'] or 'no one'})")
        else: off.append(f"{p['full_name']} (Open States ends every span, last on {max(x['service_end'] for x in p['spans'])}; {p['match']})")
        continue
    if 'unique' in (p['match'] or ''): assert p['full_name'] in VERIFIED, f"name-only match not verified: {p['full_name']}"
    base = f"{p['source']} | proposal backend/{args.proposal} | checked against {c['page']}"
    if p['full_name'] in VERIFIED: base += f" | name match confirmed by hand: {VERIFIED[p['full_name']]}"
    base += f" | {slot}"
    for s in c['spans']:
        assert s['start_precision'] != 'bad' and s['end_precision'] != 'bad'
        v, start, prec, note = s['verdict'], s['service_start'], s['start_precision'], ''
        assert v in ACCEPT + REJECT, f'unknown verdict {v!r}: add it to ACCEPT or REJECT'
        if v not in ACCEPT:
            if s['service_end']: dropped.append(f"{p['full_name']} {s['chamber']} {s['district']} {start or '?'}..{s['service_end']} ({v})"); continue
            blanked.append(f"{p['full_name']} {s['chamber']} {s['district']} start {start} ({v})")
            note = f" | Open States start {start} {'is outside' if v == 'OUTSIDE' else 'not confirmed by'} the legislature's record of service: start left unknown"
            start, prec = None, 'unknown'
        rows.append(f"  ({q(p['politician_id'])}::uuid, {q(st)}, {q(s['chamber'])}, {q(s['district'])}, {q(start)}::date, "
                    f"{q(prec)}, {q(s['service_end'])}::date, {q(s['end_precision'])}, {q(base + note)})")
        kept_people.add(p['politician_id'])
        if start: starts.append((start, p['full_name']))
total = len(rows)
earliest = ' '.join(min(starts)) if starts else 'none'
if any('earliest_service' in c for c in chk['people'].values()):
    es = sorted((c['earliest_service'], c['full_name']) for c in chk['people'].values() if c['person'] == 'ON-ROSTER' and c.get('earliest_service'))
    ga_first = f"{es[0][0]} ({', '.join(n for y, n in es if y == es[0][0])})" if es else 'none'
else:  # the TN check: General Assembly numbers
    ga = sorted((min(a for rr in c['page_ranges'].values() for a, _ in rr), c['full_name']) for c in chk['people'].values() if c['person'] == 'ON-ROSTER' and c['page_ranges'])
    ga_first = f"the {ga[0][0]}th General Assembly ({', '.join(n for g, n in ga if g == ga[0][0])})" if ga else 'none'
seated = [p for p in prop['proposals'] if 'seated' in p['kinds']]
how = {'id': 0, 'seat': 0, 'name': 0, 'none': 0}
for p in seated: how['none' if not p['match'] else 'id' if p['match'].startswith('openstates id') else 'seat' if p['match'].startswith('seat') else 'name'] += 1
overlap = sorted(f"{p['full_name']} ({f.rsplit('-', 1)[1]})" for p in seated if p['politician_id'] in kept_people for f in p['flags'] if f.startswith('source-spans-overlap'))
source_line = chk.get('source', 'the legislature\'s member pages (wapp.capitol.tn.gov)')
check_script = {'TN': 'legislative-service-check-tn.py', 'WA': 'legislative-service-check-wa.py'}.get(st, 'legislative-service-check-years.py')
MATCH = """ SELECT 1 FROM essentials.legislative_service s
                    WHERE s.politician_id = r.politician_id AND s.state_usps = r.state_usps AND s.chamber = r.chamber
                      AND coalesce(s.district_label, '') = coalesce(r.district_label, '')
                      AND s.service_start IS NOT DISTINCT FROM r.service_start AND s.service_end IS NOT DISTINCT FROM r.service_end"""
lines = lambda xs: '\n'.join(f'--   {x}' for x in xs) or '--   (none)'
tmp = f'{slot.lower()}_rows'
sql = f"""BEGIN;

-- =============================================================================
-- {slot}: essentials.legislative_service rows for {st} (bill-history task {args.task})
-- =============================================================================
-- Created {args.checked_on} with Chris Andrews. Steward slot {slot}. Adds rows only; overwrites no stored value.
-- Why: later bill-history tasks need to know how far back each sitting legislator served, to size how many
-- years of a state's bills to hold. Table: CA_0296 (service, not seat occupancy).
-- Source: Open States `people` @ {prop['openstates_commit']} (github.com/openstates/people),
--   via backend/scripts/legislative-service-openstates.ts -> backend/{args.proposal};
--   checked span by span against {source_line}, read {args.checked_on}, by
--   backend/scripts/{check_script} -> backend/{args.check};
--   this file by backend/scripts/legislative-service-migration.py.
-- Matching ({len(seated)} seated): {how['id']} by the Open States person id in essentials.legislative_politician_id_map
--   (match_method seat; surname must agree), {how['seat']} by seat, {how['name']} by name, {how['none']} unmatched.
-- Left out, OFF-ROSTER ({len(off)}): the legislature's record for our seat names someone else or no one. {args.offroster_note}
--   These need re-seating or vacating (not here):
{lines(off)}
-- Closed spans left out, rejected or unchecked by the legislature's record ({len(dropped)}):
{lines(dropped)}
-- Open spans loaded with start UNKNOWN, as the legislature's record does not confirm the Open States start ({len(blanked)}):
{lines(blanked)}
-- Also left out by the proposal tool itself: closed spans that overlap another span of the same person (one of
--   them is wrong; their earlier service is missing, not wrong): {', '.join(overlap) or 'none'}.
-- Rows: {total} for {len(kept_people)} people. Earliest known start among them: {earliest}. The legislature's record reaches
--   further back: earliest service among them is {ga_first}.
-- Runs once: it refuses if {st} already has rows.
--
-- ROLLBACK: delete from essentials.legislative_service where source like '%| {slot}%';
-- STATUS: not applied.
-- =============================================================================

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM essentials.legislative_service WHERE state_usps = '{st}') THEN
    RAISE EXCEPTION '{slot}: {st} already has legislative_service rows; this file expects none';
  END IF;
END $$;

CREATE TEMP TABLE {tmp} (politician_id uuid, state_usps text, chamber text, district_label text, service_start date,
  start_precision text, service_end date, end_precision text, source text) ON COMMIT DROP;
INSERT INTO {tmp} VALUES
""" + ",\n".join(rows) + f""";

-- Every person must still be seated in {st} today (a seat change since the proposal would make an open span wrong).
DO $$
DECLARE n int;
BEGIN
  SELECT count(DISTINCT r.politician_id) INTO n FROM {tmp} r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och
                       JOIN essentials.offices o ON o.id = och.office_id JOIN essentials.districts d ON d.id = o.district_id
                      WHERE och.politician_id = r.politician_id AND upper(d.state) = '{st}'
                        AND d.district_type IN ('STATE_UPPER', 'STATE_LOWER'));
  IF n <> 0 THEN RAISE EXCEPTION '{slot}: % person(s) in this file are no longer seated in {st}', n; END IF;
END $$;

INSERT INTO essentials.legislative_service (politician_id, state_usps, chamber, district_label, service_start, start_precision, service_end, end_precision, source)
SELECT r.politician_id, r.state_usps, r.chamber, r.district_label, r.service_start, r.start_precision, r.service_end, r.end_precision, r.source
  FROM {tmp} r
 WHERE NOT EXISTS ({MATCH});

DO $$
DECLARE v int; missing int;
BEGIN
  SELECT count(*) INTO missing FROM {tmp} r WHERE NOT EXISTS ({MATCH});
  IF missing <> 0 THEN RAISE EXCEPTION '{slot}: % proposed span(s) are not on file after the insert', missing; END IF;
  SELECT count(*) INTO v FROM essentials.legislative_service WHERE source LIKE '%| {slot}%';
  IF v <> {total} THEN RAISE EXCEPTION '{slot}: expected {total} rows from this migration, found %', v; END IF;
  SELECT count(*) INTO v FROM essentials.legislative_service WHERE state_usps = '{st}' AND service_end IS NULL;
  IF v <> {len(kept_people)} THEN RAISE EXCEPTION '{slot}: expected one open span per person ({len(kept_people)}), found %', v; END IF;
END $$;

COMMIT;
"""
open(args.out, 'w').write(sql)
print(f'{total} rows, {len(kept_people)} people; off-roster {len(off)}; closed spans dropped {len(dropped)}; open starts blanked {len(blanked)}; earliest {earliest}')
