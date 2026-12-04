"""Write one state's essentials.legislative_service migration from a reviewed proposal and its legislature check.

  python3 scripts/legislative-service-migration.py --state TN --slot CA_0458 \
    --proposal data/legislative-service/2026-12-03-TN-proposal.json \
    --check data/legislative-service/2026-12-03-TN-check.json --out migrations/CA_0458_....sql

The proposal comes from scripts/legislative-service-openstates.ts; the check from a per-state script that compares
each span with the legislature's own member pages (TN: scripts/legislative-service-check-tn.py). Rules (fail closed):
  * a person whose seat the legislature now gives to someone else (OFF-ROSTER) gets no rows: an open span would say
    they still serve;
  * a span the check accepts (OK) or cannot date (UNKNOWN start) is loaded as the source gives it;
  * a CLOSED span the check rejects (OUTSIDE, WRONG-CHAMBER) or cannot check (UNCHECKED) is left out;
  * an OPEN span the check rejects or cannot check is loaded with its start UNKNOWN: our seat and the legislature's
    roster both show the person serving, but the start date is not confirmed. The source note says so;
  * a name-only match must be listed in VERIFIED with the source that confirmed it, or the script stops.
"""
import argparse, json
ap = argparse.ArgumentParser()
for a in ('--state', '--slot', '--proposal', '--check', '--out'): ap.add_argument(a, required=True)
args = ap.parse_args()
VERIFIED: dict[str, str] = {}
q = lambda s: 'NULL' if s is None else "'" + str(s).replace("'", "''") + "'"
prop, chk = json.load(open(args.proposal)), json.load(open(args.check))
assert prop['state'] == args.state, prop['state']
slot, st = args.slot, args.state
rows, off, blanked, dropped, kept_people, starts = [], [], [], [], set(), []
for p in prop['proposals']:
    if not p['openstates_id'] or not p['kinds'] == ['seated']: continue
    c = chk['people'][p['politician_id']]
    if c['person'] != 'ON-ROSTER': off.append(f"{p['full_name']} ({c['seat']}; the legislature lists {c['page_name']})"); continue
    if 'unique' in (p['match'] or ''): assert p['full_name'] in VERIFIED, f"name-only match not verified: {p['full_name']}"
    base = f"{p['source']} | proposal backend/{args.proposal} | checked against {c['page']} | {slot}"
    for s in c['spans']:
        assert s['start_precision'] != 'bad' and s['end_precision'] != 'bad'
        v, start, prec, note = s['verdict'], s['service_start'], s['start_precision'], ''
        if v not in ('OK', 'UNKNOWN'):
            if s['service_end']: dropped.append(f"{p['full_name']} {s['chamber']} {s['district']} {start or '?'}..{s['service_end']} ({v})"); continue
            blanked.append(f"{p['full_name']} {s['chamber']} {s['district']} start {start} ({v})")
            note = f" | Open States start {start} {'is outside' if v == 'OUTSIDE' else 'not confirmed by'} the member page's General Assemblies: start left unknown"
            start, prec = None, 'unknown'
        rows.append(f"  ({q(p['politician_id'])}::uuid, {q(st)}, {q(s['chamber'])}, {q(s['district'])}, {q(start)}::date, "
                    f"{q(prec)}, {q(s['service_end'])}::date, {q(s['end_precision'])}, {q(base + note)})")
        kept_people.add(p['politician_id'])
        if start: starts.append((start, p['full_name']))
total = len(rows)
earliest = ' '.join(min(starts)) if starts else 'none'
ga = sorted((min(a for rr in c['page_ranges'].values() for a, _ in rr), c['full_name']) for c in chk['people'].values() if c['person'] == 'ON-ROSTER' and c['page_ranges'])
ga_first = f"{ga[0][0]}th General Assembly ({', '.join(n for g, n in ga if g == ga[0][0])})" if ga else 'none'
MATCH = """ SELECT 1 FROM essentials.legislative_service s
                    WHERE s.politician_id = r.politician_id AND s.state_usps = r.state_usps AND s.chamber = r.chamber
                      AND coalesce(s.district_label, '') = coalesce(r.district_label, '')
                      AND s.service_start IS NOT DISTINCT FROM r.service_start AND s.service_end IS NOT DISTINCT FROM r.service_end"""
lines = lambda xs: '\n'.join(f'--   {x}' for x in xs) or '--   (none)'
tmp = f'{slot.lower()}_rows'
sql = f"""BEGIN;

-- =============================================================================
-- {slot}: essentials.legislative_service rows for {st} (bill-history task 2.1, the tenure pilot)
-- =============================================================================
-- Created 2026-12-03 with Chris Andrews. Steward slot {slot}. Adds rows only; overwrites no stored value.
-- Why: later bill-history tasks need to know how far back each sitting legislator served, to size how many
-- years of a state's bills to hold. Table: CA_0296 (service, not seat occupancy).
-- Source: Open States `people` @ {prop['openstates_commit']} (github.com/openstates/people, commit of 2026-11-26),
--   via backend/scripts/legislative-service-openstates.ts -> backend/{args.proposal};
--   checked span by span against the legislature's member pages (wapp.capitol.tn.gov, read 2026-12-03) by
--   backend/scripts/legislative-service-check-tn.py -> backend/{args.check};
--   this file by backend/scripts/legislative-service-migration.py.
-- Matching: all {sum(1 for p in prop['proposals'] if p['kinds'] == ['seated'])} seated members by the Open States person id in
--   essentials.legislative_politician_id_map (match_method seat), each with an agreeing surname. 0 by name.
-- Left out, OFF-ROSTER ({len(off)}): the legislature's page for our seat names someone else. Tennessee members take
--   office on election day, and our seating predates the 2026-11-03 election. These need re-seating (not here):
{lines(off)}
-- Closed spans left out, rejected or unchecked by the member page ({len(dropped)}):
{lines(dropped)}
-- Open spans loaded with start UNKNOWN, as the page does not confirm the Open States start ({len(blanked)}):
{lines(blanked)}
-- Also left out by the proposal tool itself: closed spans that overlap another span of the same person (one of
--   them is wrong): Gloria Johnson, Dawn White, London Lamar (2 each). Their earlier service is missing, not wrong.
-- Rows: {total} for {len(kept_people)} people. Earliest known start among them: {earliest}. The member pages reach
--   further back: earliest service among them is the {ga_first}, whose Open States starts are missing or later.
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
