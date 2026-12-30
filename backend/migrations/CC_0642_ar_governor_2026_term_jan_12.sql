-- CC_0642 — Arkansas Governor, re-elected 2026-11-03: new term from 2027-01-12.
--
-- APPLIED TO PRODUCTION BY HAND 2026-12-30 (1 term, 1 date; read back). ⛔ Do not apply again: P2 refuses it.
-- One seat; the holder and the winner are the same person, so no name on screen changes, today or on the day.
--
-- WINNER: the result recorded for the 2026-11-03 general election; "called", not certified.
-- DATE: published by the Governor's inaugural committee (read 2026-12-30), not fixed by law. A.C.A. 7-5-705 says only that the
--   votes are published and the winners declared in the first week of the session, which convenes 2027-01-11.
--
-- NOT HERE: Lieutenant Governor, Attorney General, Auditor and Treasurer, also re-elected. No 2027 notice of their oath was
--   found. In 2023 HCR 1003, filed the week before the session, called the joint session "to administer the oath of office to
--   elected constitutional officers"; no 2027 resolution was filed on 2026-12-30. Look for it from about January 4:
--   https://www.arkleg.state.ar.us/Bills/ViewBills?type=HCR&ddBienniumSession=2027%2F2027R
--   CA_0858 seated the Secretary of State and the Commissioner of State Lands from 2027-01-12 on past practice, and its evidence
--   file says "confirm before relying". The same resolution settles those two.
--
-- OLD VALUES: term 98f32499-7bb6-47ed-b628-4d584e2388a8 had term_end NULL and how_ended NULL (P2).
-- ROLLBACK: delete the office_terms row whose source ends 'CC_0642'; set term_end and how_ended NULL on that term; delete the
--   office_swearing_in row whose notes = 'CC_0642'.
--
-- @profile-decision: no-newcomer — the winner is already the holder
-- @incumbency-decision: no-effect — the election day 2026-11-03 stays covered by the same term, which closes on 2027-01-11; the
-- new term starts after the election

BEGIN;

CREATE TEMP TABLE cc0642_rule (k text PRIMARY KEY, term_start date, isodow int, basis text, authority text, src text) ON COMMIT DROP;
INSERT INTO cc0642_rule VALUES
  ('ar', DATE '2027-01-12', 2, 'published', 'The Inauguration of Sarah Huckabee Sanders, events page: "Swearing-in & Inaugural Address", Tuesday, Jan. 12, East Steps of the Arkansas State Capitol, where the Governor "takes the oath of office"', 'https://www.shsinauguration.com/events/');

CREATE TEMP TABLE cc0642_plan (k text, office_id uuid PRIMARY KEY, title text, old_term_id uuid, old_start date,
  person_id uuid UNIQUE, person text, race_id uuid) ON COMMIT DROP;
INSERT INTO cc0642_plan VALUES
  ('ar', '38e72906-3f76-4071-9973-7b64558f7a6e', 'Governor', '98f32499-7bb6-47ed-b628-4d584e2388a8', '2023-01-10',
   'b4f849ef-ce62-45ad-b5af-be0a54e3fa95', 'Sarah Huckabee Sanders', 'fbaeab5c-13ab-409a-ab73-9bc7819a3d80');

CREATE TEMP TABLE cc0642_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.office_terms) AS terms,
       (SELECT count(*) FROM essentials.office_swearing_in) AS dates,
       (SELECT md5(string_agg(office_id::text || ':' || COALESCE(politician_id::text, '-'), '|' ORDER BY office_id::text))
          FROM essentials.office_current_holder) AS holders_md5,
       (SELECT md5(string_agg(t.id::text || ':' || COALESCE(t.politician_id::text, '-') || ':' || COALESCE(t.term_start::text, '-')
                              || ':' || COALESCE(t.term_end::text, '-'), '|' ORDER BY t.id::text))
          FROM essentials.office_terms t WHERE t.id NOT IN (SELECT old_term_id FROM cc0642_plan)) AS other_terms_md5;

DO $p$
DECLARE bad text;
BEGIN
  -- P1 — early enough that every term changes on the calendar.
  IF CURRENT_DATE >= DATE '2027-01-12' THEN
    RAISE EXCEPTION 'CC_0642 P1: today is %. This file had to run before 2027-01-12; read the seats again first.', CURRENT_DATE;
  END IF;

  -- P2 — each seat is unflagged, held today by the pinned person under the pinned open term, with no other term scheduled.
  SELECT string_agg(s.k || ' ' || s.title || ' / ' || s.person, '; ') INTO bad FROM cc0642_plan s
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.offices o
       JOIN essentials.office_terms t ON t.id = s.old_term_id AND t.office_id = o.id AND t.politician_id = s.person_id
        AND t.term_start = s.old_start AND t.term_end IS NULL AND t.how_ended IS NULL
       JOIN essentials.politicians p ON p.id = t.politician_id AND p.full_name = s.person
       JOIN essentials.office_current_holder h ON h.office_id = o.id AND h.politician_id = s.person_id
      WHERE o.id = s.office_id AND o.title = s.title AND NOT o.is_vacant)
      OR EXISTS (SELECT 1 FROM essentials.office_next_term nx WHERE nx.office_id = s.office_id);
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0642 P2: not in the state this file records: %', bad; END IF;

  -- P3 — the person is still the recorded winner of the pinned race for this same seat.
  SELECT string_agg(s.k || ' ' || s.title || ' / ' || s.person, '; ') INTO bad FROM cc0642_plan s
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.race_candidates rc
       JOIN essentials.races r ON r.id = rc.race_id AND r.office_id = s.office_id
       JOIN essentials.elections e ON e.id = r.election_id AND e.election_date = DATE '2026-11-03'
      WHERE rc.race_id = s.race_id AND rc.politician_id = s.person_id AND rc.result = 'won');
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0642 P3: not the recorded winner: %', bad; END IF;

  -- P4 — each date falls on the weekday its law or notice names.
  SELECT string_agg(k || ' ' || term_start, '; ') INTO bad FROM cc0642_rule WHERE extract(isodow FROM term_start) <> isodow;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0642 P4: wrong weekday: %', bad; END IF;
END
$p$;

INSERT INTO essentials.office_swearing_in (office_id, election_date, swearing_in_date, basis, authority, source, notes)
SELECT s.office_id, DATE '2026-11-03', r.term_start, r.basis, r.authority, r.src || ' (read 2026-12-30)', 'CC_0642'
  FROM cc0642_plan s JOIN cc0642_rule r USING (k);

SELECT s.k, s.title, essentials.seat_officeholder(
         p_office_id => s.office_id, p_politician_id => s.person_id, p_term_start => r.term_start,
         p_source => 'Elected 2026-11-03 (recorded as called). Term start: ' || r.authority || ' — ' || r.src || ', read 2026-12-30. CC_0642',
         p_how_started => 'elected', p_how_ended_prev => 'term_expired', p_allow_reelection => true)
  FROM cc0642_plan s JOIN cc0642_rule r USING (k);

DO $v$
DECLARE n bigint; m text; b record; bad text;
BEGIN
  SELECT * INTO b FROM cc0642_before;

  -- V1 — through the view a voter's page uses: each winner is active and is next from their date.
  SELECT string_agg(s.k || ' ' || s.title, '; ') INTO bad FROM cc0642_plan s JOIN cc0642_rule r USING (k)
   WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = s.person_id AND p.is_active)
      OR NOT EXISTS (SELECT 1 FROM essentials.office_next_term nx
                      WHERE nx.office_id = s.office_id AND nx.politician_id = s.person_id AND nx.term_start = r.term_start);
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0642 V1: winner not shown as next, or archived: %', bad; END IF;

  -- V2 — each old term ends the day before.
  SELECT count(*) INTO n FROM cc0642_plan s JOIN cc0642_rule r USING (k)
    JOIN essentials.office_terms t ON t.id = s.old_term_id AND t.term_end = r.term_start - 1 AND t.how_ended = 'term_expired';
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0642 V2: % of 1 old terms close the day before', n; END IF;

  -- V3 — nobody moved today, nationwide.
  SELECT md5(string_agg(office_id::text || ':' || COALESCE(politician_id::text, '-'), '|' ORDER BY office_id::text)) INTO m FROM essentials.office_current_holder;
  IF m IS DISTINCT FROM b.holders_md5 THEN RAISE EXCEPTION 'CC_0642 V3: the current-holder map changed; this file must move nobody today'; END IF;

  -- V4 — +1 term, +1 date, every other term identical.
  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> b.terms + 1 THEN RAISE EXCEPTION 'CC_0642 V4: office_terms went % -> %', b.terms, n; END IF;
  SELECT count(*) INTO n FROM essentials.office_swearing_in;
  IF n <> b.dates + 1 THEN RAISE EXCEPTION 'CC_0642 V4: office_swearing_in went % -> %', b.dates, n; END IF;
  SELECT md5(string_agg(t.id::text || ':' || COALESCE(t.politician_id::text, '-') || ':' || COALESCE(t.term_start::text, '-')
                        || ':' || COALESCE(t.term_end::text, '-'), '|' ORDER BY t.id::text)) INTO m
    FROM essentials.office_terms t
   WHERE t.id NOT IN (SELECT old_term_id FROM cc0642_plan) AND COALESCE(t.source, '') NOT LIKE '%. CC_0642';
  IF m IS DISTINCT FROM b.other_terms_md5 THEN RAISE EXCEPTION 'CC_0642 V4: a term outside this seat changed'; END IF;

  RAISE NOTICE 'CC_0642 OK: 1 term written; nobody moved today';
END
$v$;

COMMIT;
