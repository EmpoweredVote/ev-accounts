-- CA_0620 — Bryan Avila (Florida Senate District 39, 2022-11-09 .. 2026-08-25): his Open States id,
-- ocd-person/a4a5f92e-62cf-401b-9fc6-9d9a63498d5c, paired by seat (ADR 0009).
--
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (night-fl-last).
-- STATUS: APPLIED to prod 2026-12-08 under Chris's blanket overnight permission (scripts/apply-migration-file.mjs, after
--   CI on PR #2004 was green). Read back: Avila holds two id rows, legiscan 17173 and this openstates id, both 'seat'.
-- Task: follow-up of bill-history task 74 (done/2026-12-08-bill-history-74-fl-specials-openstates-merge.md, "Left for
-- later": the 2026-11 Open States dump ties 5,864 votes to "Bryan Ávila", and our id map has no openstates row for him,
-- so the Open States plan skips him as "not held"). Avila's politician row and term were written by CA_0605 (task 73),
-- with his LegiScan id 17173 (seat); task 73 decision 3 left the Open States id out because no FL extract was on disk.
--
-- THE EVIDENCE (read 2026-12-08)
--   * Open States people @ dc7154ac (2026-12-04), data/fl/retired/Bryan-Avila-a4a5f92e-62cf-401b-9fc6-9d9a63498d5c.yml:
--     id ocd-person/a4a5f92e-62cf-401b-9fc6-9d9a63498d5c, name "Bryan Ávila", given Bryan, family "Ávila"; roles
--     upper district '39' 2022-11-08 .. 2026-08-25, and lower district '111' to 2022-11-08; links
--     flsenate.gov/Senators/2022-2024/S39 and myfloridahouse.gov MemberId=4615. It is the only FL person file naming
--     Avila, and the only upper-39 file with a role in 2022-2026.
--   * Our term (CA_0605): office 8716c4f7-9da4-44d2-af89-c79bbf1be35a, FL STATE_UPPER, geo_id 12039 (State Senate
--     District 39), 2022-11-09 .. 2026-08-25, resigned — from flsenate.gov /Senators/2022-2024/S39 and /2024-2026/S39
--     ("Resigned 8/25/2026").
--   * The match: same chamber (upper = STATE_UPPER), same district (39 = 12039), the terms overlap for the whole span and
--     end on the same day. The one-day start difference is Open States dating a Florida term from election day
--     (2022-11-08); CA_0605 dates it from the day after (Fla. Const. art. III sec. 15(d), House rosters). So match_method
--     = 'seat', as CA_0617 did for a one-day start difference.
--   * The id is on no politician, and Avila has no openstates row (P3). The id map's unique (id_type, id_value) index
--     would also refuse a second row.
--
-- WHAT THIS FILE OVERWRITES: nothing. Added: 1 id-map row.
--
-- ROLLBACK: DELETE FROM essentials.legislative_politician_id_map WHERE id_type = 'openstates'
--             AND id_value = 'ocd-person/a4a5f92e-62cf-401b-9fc6-9d9a63498d5c' AND source LIKE '%(CA_0620)';
--
-- CONTROLS: each a rolled-back dry run with one tamper, watched failing on its own gate's message; list in the task file.

BEGIN;

CREATE TEMP TABLE _ca_0620 (
  pid uuid NOT NULL, office_id uuid NOT NULL, openstates_id text NOT NULL,
  os_chamber text NOT NULL, os_district text NOT NULL, os_start date NOT NULL, os_end date NOT NULL
) ON COMMIT DROP;
-- The Open States role, copied from the person file named in the header.
INSERT INTO _ca_0620 VALUES
  ('78701f3f-cfac-4508-8db7-53ee8f54b8d7'::uuid, '8716c4f7-9da4-44d2-af89-c79bbf1be35a'::uuid,
   'ocd-person/a4a5f92e-62cf-401b-9fc6-9d9a63498d5c', 'upper', '39', DATE '2022-11-08', DATE '2026-08-25');

-- P1-P3: the world is what the header says, before anything is written.
DO $$
DECLARE n int;
BEGIN
  -- P1: the pinned person is Bryan Avila, and his only term is FL Senate District 39, 2022-11-09 .. 2026-08-25.
  SELECT count(*) INTO n FROM _ca_0620 a JOIN essentials.politicians p ON p.id = a.pid
   WHERE p.first_name = 'Bryan' AND p.last_name = 'Avila' AND p.full_name = 'Bryan Avila';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0620 P1: the pinned politician is not Bryan Avila'; END IF;
  SELECT count(*) INTO n FROM _ca_0620 a JOIN essentials.office_terms ot ON ot.politician_id = a.pid
    JOIN essentials.offices o ON o.id = ot.office_id JOIN essentials.districts d ON d.id = o.district_id
   WHERE ot.office_id = a.office_id AND upper(o.representing_state) = 'FL' AND d.district_type = 'STATE_UPPER'
     AND d.geo_id = '12039' AND ot.term_start = DATE '2022-11-09' AND ot.term_end = DATE '2026-08-25';
  IF n <> 1 OR (SELECT count(*) FROM essentials.office_terms ot JOIN _ca_0620 a ON ot.politician_id = a.pid) <> 1 THEN
    RAISE EXCEPTION 'CA_0620 P1: Bryan Avila does not hold exactly one term, FL Senate District 39 2022-11-09..2026-08-25';
  END IF;

  -- P2: the seat rule — the Open States role is on the same chamber and district as our term, overlaps it, and ends the
  -- same day (start within one day: election day vs the day after).
  SELECT count(*) INTO n FROM _ca_0620 a JOIN essentials.office_terms ot ON ot.politician_id = a.pid AND ot.office_id = a.office_id
    JOIN essentials.offices o ON o.id = ot.office_id JOIN essentials.districts d ON d.id = o.district_id
   WHERE a.os_chamber = 'upper' AND d.district_type = 'STATE_UPPER'
     AND d.geo_id = '12' || lpad(a.os_district, 3, '0')
     AND a.os_end = ot.term_end AND abs(a.os_start - ot.term_start) <= 1
     AND daterange(a.os_start, a.os_end, '[]') && daterange(ot.term_start, ot.term_end, '[]');
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0620 P2: the Open States role (% %, % .. %) does not match Avila''s term by seat',
    (SELECT os_chamber FROM _ca_0620), (SELECT os_district FROM _ca_0620), (SELECT os_start FROM _ca_0620), (SELECT os_end FROM _ca_0620);
  END IF;

  -- P3: the Open States id is on no politician, and Avila has no openstates row.
  SELECT count(*) INTO n FROM _ca_0620 a JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'openstates' AND (m.id_value = a.openstates_id OR m.politician_id = a.pid);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0620 P3: % openstates row(s) already carry this id or sit on Avila', n; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), a.pid, 'openstates', a.openstates_id, now(),
       'seat: Open States people @dc7154ac data/fl/retired/Bryan-Avila-a4a5f92e…yml: Bryan Ávila, upper 39 2022-11-08..2026-08-25; our term FL Senate District 39 2022-11-09..2026-08-25 (CA_0605; flsenate.gov/Senators/2022-2024/S39 and 2024-2026/S39 "Resigned 8/25/2026", read 2026-12-08) (CA_0620)',
       'seat'
  FROM _ca_0620 a
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                    WHERE m.id_type = 'openstates' AND m.id_value = a.openstates_id);

-- V1: exactly one openstates row carries the id or sits on Avila, and it is the seat row on Avila; his LegiScan row is
-- untouched.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM _ca_0620 a JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'openstates' AND (m.id_value = a.openstates_id OR m.politician_id = a.pid);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0620 V1: % openstates rows carry the id or sit on Avila, expected exactly 1', n; END IF;
  SELECT count(*) INTO n FROM _ca_0620 a JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'openstates' AND m.id_value = a.openstates_id AND m.politician_id = a.pid
     AND m.match_method = 'seat' AND m.source LIKE '%(CA_0620)';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0620 V1: the Open States id is not one seat row on Avila'; END IF;
  SELECT count(*) INTO n FROM _ca_0620 a JOIN essentials.legislative_politician_id_map m
      ON m.politician_id = a.pid AND m.id_type = 'legiscan' AND m.id_value = '17173' AND m.match_method = 'seat';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0620 V1: Avila''s LegiScan id 17173 (seat) is not as CA_0605 left it'; END IF;
  RAISE NOTICE 'CA_0620: Bryan Avila + Open States ocd-person/a4a5f92e-62cf-401b-9fc6-9d9a63498d5c (seat)';
END $$;

COMMIT;
