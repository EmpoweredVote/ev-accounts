-- CA_0523_in_openstates_ids_movers_and_former.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-05.
-- APPLIED to prod 2026-12-05 on Chris's yes (gate passed: 5 rows). Load then applied: openstates-import.ts --apply IN 2024
-- (Davis +319 votes, 38 sponsorships; read-back equal to the plan). Controls watched failing first: an id held by
-- someone else, and a person with no current office, each stopped the PRE gate.
--
-- =============================================================================
-- CA_0523: trusted Open States ids for 5 Indiana people whose seat match cannot find them
-- =============================================================================
-- WHY: bill-history task 4.x (Indiana). The importer attaches votes only to trusted map rows ('seat', 'id_crosswalk',
-- 'manual'). The seat match (sync-member-ids) cannot link these five:
--   * two members elected 2026-11-03 who took office 2026-11-04 in the Senate after serving in the House; the
--     Open States 2026-11 dump still lists their House record (and their Senate predecessors);
--   * three former legislators who now hold an elected office we track (ruling 2026-12-05: a record follows the
--     official; ADR 0010 § 5 as amended by CA_0495's PR).
--
-- PROOF (fetched 2026-12-05 with curl; quotes cut by script from the saved pages, kept with the pages in
-- .planning/research/bill-history/4-in/former-proof/PROOF.md). A name match alone is never a link (ADR 0009): of the
-- Indiana name matches, Frank Mrvan was another person (Open States' senator is Frank Mrvan Sr.).
--   Davis      ballotpedia.org/Michelle_Davis_(Indiana): Senate 41 from 2026, "Prior offices Indiana House of
--              Representatives District 58"; our map already holds her LegiScan 21918 (id_crosswalk), which every IN
--              LegiScan dataset 2020-2026 lists as "Rep HD-058" = the Open States record's seat.
--   Ellington  ballotpedia.org/Jeff_Ellington: Senate 39 from 2026, "Prior offices Indiana House of Representatives
--              District 62 Years in office: 2016 - 2022" = the Open States record (House 62, to 2022-11-09).
--              WEAKER: no official page names the House seat.
--   Houchin    houchin.house.gov/about: "Previously, Erin represented the 47th District in the Indiana Senate".
--   Spartz     spartz.house.gov/about: "... and Indiana State Senator." WEAKER: no district; only IN legislator of
--              the name in Open States (Senate 20, to 2020-11-04).
--   Melton     gary.gov/office-of-the-mayor: "In 2016, he was elected to the Indiana State Senate, representing the
--              3rd District." = Open States Senate 3.
--
-- WHAT THIS DOES: inserts 5 'openstates' rows (match_method 'manual', source names the page). Overwrites nothing.
-- Idempotent: a re-run writes 0 rows and the gate passes.
--
-- GATE: before — no id is linked to someone else; each person holds a current office; none already holds another
-- trusted Open States id. After — all 5 rows trusted.

BEGIN;

CREATE TEMP TABLE ca0523_rows (pid uuid, id_value text, src text) ON COMMIT DROP;
INSERT INTO ca0523_rows VALUES
  ('2f768304-a6f6-4b5a-b41d-000727f225a1', 'ocd-person/7580d002-efd7-461a-80ee-06c82ab0db71', 'https://ballotpedia.org/Michelle_Davis_(Indiana) (read 2026-12-05): Senate 41 from 2026-11-04, prior office House 58; LegiScan 21918 (our id_crosswalk row) = Rep HD-058 2020-2026; Open States record House 58 (CA_0523)'),
  ('6a7a36f8-2fa5-4e1b-bdc6-6df3b63a4ac4', 'ocd-person/613fe860-b0c3-4d2e-8af8-47a76ed5ebe9', 'https://ballotpedia.org/Jeff_Ellington (read 2026-12-05): Senate 39 from 2026-11-04, prior office House 62 2016-2022; Open States record House 62 to 2022-11-09 (CA_0523)'),
  ('68568faf-1e0f-4ca2-89d9-bda625665712', 'ocd-person/05cfdc73-ff21-4d74-833e-e3da82ed7509', 'https://houchin.house.gov/about (read 2026-12-05): represented the 47th District in the Indiana Senate; Open States record Senate 47 (CA_0523)'),
  ('c8e48169-7259-43d8-a1e9-548f476398b5', 'ocd-person/b5faa5ff-e642-457b-a54d-4ba21daf626b', 'https://spartz.house.gov/about (read 2026-12-05): Indiana State Senator (no number); only IN legislator of the name in Open States, Senate 20 to 2020-11-04 (CA_0523)'),
  ('31546d5a-b051-4f90-a777-f6c15781532e', 'ocd-person/c0faf1f8-7c27-46cd-9ff4-e740f4e5b376', 'https://www.gary.gov/office-of-the-mayor (read 2026-12-05): elected 2016 to the Indiana State Senate, 3rd District; Open States record Senate 3 (CA_0523)');

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0523_rows r JOIN essentials.legislative_politician_id_map m ON m.id_type = 'openstates' AND m.id_value = r.id_value
   WHERE m.politician_id <> r.pid;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0523 PRE: id linked to someone else: %', v_bad; END IF;

  SELECT string_agg(DISTINCT r.pid::text, ', ') INTO v_bad FROM ca0523_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och WHERE och.politician_id = r.pid);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0523 PRE: no current office: %', v_bad; END IF;

  SELECT string_agg(m.politician_id || ' holds ' || m.id_value, ', ') INTO v_bad
    FROM ca0523_rows r JOIN essentials.legislative_politician_id_map m ON m.politician_id = r.pid AND m.id_type = 'openstates'
   WHERE m.id_value <> r.id_value;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0523 PRE: person already holds another Open States id: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.pid, 'openstates', r.id_value, now(), r.src, 'manual'
  FROM ca0523_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m WHERE m.id_type = 'openstates' AND m.id_value = r.id_value);

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0523_rows r
    JOIN essentials.legislative_politician_id_map m ON m.id_type = 'openstates' AND m.id_value = r.id_value AND m.politician_id = r.pid
   WHERE m.match_method = 'manual';
  IF v_n <> 5 THEN RAISE EXCEPTION 'CA_0523 POST: % of 5 rows trusted', v_n; END IF;
  RAISE NOTICE 'CA_0523 OK: 5 Open States ids trusted (IN: Davis, Ellington, Houchin, Spartz, Melton)';
END $$;

COMMIT;
