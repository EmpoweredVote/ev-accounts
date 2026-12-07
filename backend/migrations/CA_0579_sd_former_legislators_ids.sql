-- CA_0579_sd_former_legislators_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-07.
-- APPLIED to prod 2026-12-07 (gate passed: 3 rows). Loads then applied: openstates-import.ts SD 2021, 2021i, 2021r, 2022,
-- 2023, 2024, 2025s (member votes 16,778 / 126 / 128 / 20,684 / 20,609 / 21,995 / 87; +1,425 for Venhuizen and
-- Greenfield; read-backs equal the plan); legislature-import.ts SD 2021-2024 fill (33 / 66 / 124 / 16 member votes).
--
-- =============================================================================
-- CA_0579: trusted Open States ids for three former SD legislators who now hold another office (a record follows the
-- official, ADR 0010 § 5 as amended by CA_0495)
-- =============================================================================
-- WHY: bill-history task 4.x SD (.planning/todos/2026-12-07-bill-history-39-p4-sd-backfill.md), ruling 2026-12-07:
-- map rows for the former SD legislators we track in another office, each after an official page confirms the person.
-- Without these rows the Open States importer skips their 2017-2024 votes as "not held".
--
-- PROOF (fetched 2026-12-07; pages saved in .planning/research/bill-history/4-sd/pages/). A name match alone is never
-- a link (ADR 0009); each page below names the legislative service, and the SD Legislature's member lists
-- (sdlegislature.gov/api/SessionMembers/Session/<id>, saved in 4-sd/sdapi/) give the same seat as Open States.
--   Rhoden      governor.sd.gov/governor/about.aspx: "Larry served as House Majority Leader and chaired both the Senate
--               and House State Affairs Committees." Legislature PersonId 232, House 29, 2017s-2018s; the only SD
--               legislator of the name in Open States. WEAKER (no district number on the page).
--   Venhuizen   governor.sd.gov/governor/lt-governor.aspx: "Venhuizen represented District 13 ... in the South Dakota
--               State Legislature from 2023-25." Legislature PersonId 21046, House 13, 2023-2024.
--   Greenfield  sdpubliclands.sd.gov/aboutcommissioner/default.aspx: "He first served in the South Dakota Senate from
--               2001 to 2009 ... served in the South Dakota House of Representatives from 2009 to 2015. In 2015, he
--               returned to the Senate from 2015-2023." Legislature PersonId 217, Senate 2.
-- NOT HERE: Drew Dennert (House 3, 2017s-2022). brown.sd.us lists a "Drew Dennert" as Brown County commissioner, but
-- no official page states both roles: a name plus a county is a name link, so he stays a gap (ruling 2026-12-07).
-- NOT HERE: Venhuizen's LegiScan row 23775 (match_method 'name', for his 2025 votes): its seat is not yet read from
-- LegiScan's people record; a later migration, with legiscan-member-fill.ts.
--
-- WHAT THIS DOES: inserts 3 'openstates' rows (match_method 'manual', source names the page). Overwrites nothing.
-- Idempotent: a re-run writes 0 rows and the gate passes.
--
-- GATE: before — no id is linked to someone else; each person holds a current office. After — all 3 rows trusted.

BEGIN;

CREATE TEMP TABLE ca0579_rows (pid uuid, id_type text, id_value text, src text) ON COMMIT DROP;
INSERT INTO ca0579_rows VALUES
  ('0a283b10-918c-4251-899b-5385c9174b6d', 'openstates', 'ocd-person/b41fff76-c4dd-4e5c-b7f5-c6480a6b1710', 'https://governor.sd.gov/governor/about.aspx (read 2026-12-07): House Majority Leader (no district); SD Legislature PersonId 232 House 29 = the Open States record; only SD legislator of the name (CA_0579)'),
  ('e9bdb9ac-9680-4a32-8da8-3a3f84f742c2', 'openstates', 'ocd-person/c8d6a31f-a4e9-454a-a75a-28b668c1b729', 'https://governor.sd.gov/governor/lt-governor.aspx (read 2026-12-07): represented District 13 2023-25; SD Legislature PersonId 21046 House 13 = the Open States record (CA_0579)'),
  ('4a858d43-9921-46ab-95e1-530cb70697d6', 'openstates', 'ocd-person/b17d5194-14c5-4441-a641-3d87dfd5de87', 'https://sdpubliclands.sd.gov/aboutcommissioner/default.aspx (read 2026-12-07): SD Senate 2001-2009 and 2015-2023, House 2009-2015; SD Legislature PersonId 217 Senate 2 = the Open States record (CA_0579)');

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.id_type || ' ' || r.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0579_rows r JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value
   WHERE m.politician_id <> r.pid;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0579 PRE: id linked to someone else: %', v_bad; END IF;

  SELECT string_agg(DISTINCT r.pid::text, ', ') INTO v_bad FROM ca0579_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och WHERE och.politician_id = r.pid);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0579 PRE: no current office: %', v_bad; END IF;

  SELECT string_agg(r.pid || ' ' || m.id_value, ', ') INTO v_bad
    FROM ca0579_rows r JOIN essentials.legislative_politician_id_map m ON m.politician_id = r.pid AND m.id_type = 'openstates'
   WHERE m.id_value <> r.id_value;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0579 PRE: person already holds another Open States id: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.pid, r.id_type, r.id_value, now(), r.src, 'manual'
  FROM ca0579_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m WHERE m.id_type = r.id_type AND m.id_value = r.id_value);

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0579_rows r
    JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value AND m.politician_id = r.pid
   WHERE m.match_method = 'manual';
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0579 POST: % of 3 rows trusted', v_n; END IF;
  RAISE NOTICE 'CA_0579 OK: 3 Open States ids trusted for 3 former SD legislators';
END $$;

COMMIT;
