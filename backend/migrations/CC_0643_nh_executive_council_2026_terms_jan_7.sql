-- CC_0643 — New Hampshire Executive Council, elected 2026-11-03: 5 terms that begin 2027-01-07.
--
-- APPLIED TO PRODUCTION BY HAND 2026-12-30 (5 terms, 5 dates; read back). ⛔ Do not apply again: P2 refuses it.
-- 4 seats change hands, by date: D1 Joseph D. Kenney to Luz Bay, D3 Janet Stevens to Lisa Kennedy Sheldon, D4 John Stephen to
-- Jim O'Connell, D5 David K. Wheeler to Melanie Levesque. D2 Karen Liot Hill is re-elected. Nobody on screen moves when this runs.
--
-- WINNERS: the Secretary of State's 2026 General Election return workbooks, read by CC_0376 on 2026-11-08.
--
-- WHY JANUARY 7 AND NOT JANUARY 6. The press says January 6 (Boston Globe, Dec 2; InDepthNH, Dec 8). The state's own papers,
-- all opened and read on 2026-12-30, say otherwise:
--   1. The Governor and Council agenda for January 7, 2027, 2:30 pm. Item 3 calls it "the January 7, 2027 organizational meeting".
--      Item 1, the State Treasurer's letter: "each new Governor and Executive Council has passed the above resolutions at their
--      first meeting of the biennium". Item 2 renews the revolving funds "for the ensuing two years". The agenda for
--      January 9, 2025, the day the last council took the oath, carries the same three items.
--   2. The council also meets on January 6 at 10 am. A first meeting on January 7 makes that one the OUTGOING council's, and
--      InDepthNH calls it "the last meeting for this lame duck council" in the same article that prints January 6 for the oath.
--   3. Senate Calendar No. 4: the Senate meets in Joint Convention with the House for Inauguration Day, Thursday, January 7. The
--      House and Senate messages of 2025 name three acts for that convention: the vote report, the Governor's inauguration and
--      "the taking of the oath by the Executive Council". House Journal No. 3 shows the same in 2023 and 2025.
-- LESS FIRM THAN A LAW: the constitution (pt. 2, arts. 60, 84, 85) fixes no first day, and no paper read says in one sentence "the
--   councilors take the oath on January 7". ▶ CHECK ON JANUARY 7: House Journal No. 3 of 2027, "OATHS OF OFFICE". If the oath was
--   on another day, correct five starts, five ends and five office_swearing_in rows; the names stand either way.
-- THIS ANSWERS THE REFUSAL in backend/data/state-seating-2026/DATES.md: the agenda was not published when that was written.
--
-- OLD VALUES: every closed term is pinned by id in cc0643_plan; each had term_start 2025-01-09, term_end NULL, how_ended NULL (P2).
-- ROLLBACK: delete the office_terms rows whose source ends 'CC_0643'; set term_end and how_ended NULL on the pinned terms;
--   delete the office_swearing_in rows whose notes = 'CC_0643'.
--
-- @profile-decision: follow-up — 4 newcomers (Luz Bay, Lisa Kennedy Sheldon, Jim O'Connell, Melanie Levesque): photo and office contact details are owed
-- @incumbency-decision: no-effect — the election day 2026-11-03 stays covered by the same term for every person: old terms close
-- on 2027-01-06, and every new term starts after the election

BEGIN;

CREATE TEMP TABLE cc0643_rule (term_start date, isodow int, basis text, authority text, src text) ON COMMIT DROP;
INSERT INTO cc0643_rule VALUES
  (DATE '2027-01-07', 4, 'published', 'N.H. Governor and Executive Council agenda, January 7, 2027, 2:30 pm: item 3 names "the January 7, 2027 organizational meeting", and item 1 says "each new Governor and Executive Council has passed the above resolutions at their first meeting of the biennium". It follows that day''s Joint Convention for the inauguration (Senate Calendar No. 4), where the councilors took the oath in 2023 and 2025',
   'https://www.sos.nh.gov/meeting/january-7-2027-gc-agenda and https://gc.nh.gov/senate/calendars_journals/calendars/2027/SC%204.pdf');

CREATE TEMP TABLE cc0643_plan (office_id uuid PRIMARY KEY, title text, old_term_id uuid UNIQUE, holder_id uuid, holder text,
  winner_id uuid UNIQUE, winner text, race_id uuid UNIQUE) ON COMMIT DROP;
INSERT INTO cc0643_plan VALUES
  ('f4073c61-0f8a-4a33-8a67-8fd45b445e81', 'Executive Councilor, District 1', 'a9c8c925-fd66-471d-82db-dcf323315263',
   '8f96e89b-7ce9-47ce-b6c0-9504cd9f9571', 'Joseph D. Kenney', '8c159f53-b37b-40a3-a465-235e04ee08bd', 'Luz Bay', 'd9997ea5-3fa6-4790-b752-6d6c02c38378'),
  ('13e4b6ce-0e2e-45d5-b071-ddce1fa74fb8', 'Executive Councilor, District 2', '1153aefd-66cf-48b6-ae5f-b71674e31c70',
   '72cae645-9acf-466c-87ce-f8fbae517c23', 'Karen Liot Hill', '72cae645-9acf-466c-87ce-f8fbae517c23', 'Karen Liot Hill', '6625a391-3c4f-4b29-b094-f77e46ba207b'),
  ('934905d7-132b-4f13-8e0b-bb8a61122cc1', 'Executive Councilor, District 3', '1f01ab95-b9a9-489c-8719-8d471af18779',
   '6893bbb8-9844-4d3f-8423-506f23d4c3c1', 'Janet Stevens', '75f1c633-3fbd-40b6-92b7-f55db538a948', 'Lisa Kennedy Sheldon', 'fc60b42c-82fc-44bf-aa3e-91ff2a50e449'),
  ('22d33939-21f8-4bf8-915b-e7e1366025ab', 'Executive Councilor, District 4', '375650d7-d922-4191-9ca6-1a48adcab62a',
   'd708a57c-12ff-4c62-9fcd-d883c8115329', 'John Stephen', '37e4d54a-19f8-4b87-a1d5-1969ef5fad75', 'Jim O''Connell', 'fe4a4da3-0f6c-40f4-ae03-f20b47fea66d'),
  ('8ac416ed-44e2-4371-8532-78bed2dcb8f7', 'Executive Councilor, District 5', '55b8693c-992a-4ced-b635-2c299fd04adb',
   '536a4a56-4a91-437b-bac8-362c13c3042d', 'David K. Wheeler', 'bd94e86c-010f-4493-a519-72eeed4e8b04', 'Melanie Levesque', '6d2c73b3-0190-4711-8833-019ab23a0f71');

CREATE TEMP TABLE cc0643_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.office_terms) AS terms,
       (SELECT count(*) FROM essentials.office_swearing_in) AS dates,
       (SELECT md5(string_agg(office_id::text || ':' || COALESCE(politician_id::text, '-'), '|' ORDER BY office_id::text))
          FROM essentials.office_current_holder) AS holders_md5,
       (SELECT md5(string_agg(t.id::text || ':' || COALESCE(t.politician_id::text, '-') || ':' || COALESCE(t.term_start::text, '-')
                              || ':' || COALESCE(t.term_end::text, '-'), '|' ORDER BY t.id::text))
          FROM essentials.office_terms t WHERE t.id NOT IN (SELECT old_term_id FROM cc0643_plan)) AS other_terms_md5;

DO $p$
DECLARE bad text;
BEGIN
  -- P1 — early enough that the seats change on the calendar.
  IF CURRENT_DATE >= DATE '2027-01-07' THEN
    RAISE EXCEPTION 'CC_0643 P1: today is %. This file had to run before 2027-01-07; read the seats again first.', CURRENT_DATE;
  END IF;

  -- P2 — each seat is unflagged, held today by the pinned person under the pinned open term, with no other term scheduled.
  SELECT string_agg(s.title || ' / ' || s.holder, '; ') INTO bad FROM cc0643_plan s
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.offices o
       JOIN essentials.districts d ON d.id = o.district_id AND lower(d.state) = 'nh' AND d.district_type = 'STATE_BOARD'
       JOIN essentials.office_terms t ON t.id = s.old_term_id AND t.office_id = o.id AND t.politician_id = s.holder_id
        AND t.term_start = DATE '2025-01-09' AND t.term_end IS NULL AND t.how_ended IS NULL
       JOIN essentials.politicians p ON p.id = t.politician_id AND p.full_name = s.holder
       JOIN essentials.office_current_holder h ON h.office_id = o.id AND h.politician_id = s.holder_id
      WHERE o.id = s.office_id AND o.title = s.title AND NOT o.is_vacant)
      OR EXISTS (SELECT 1 FROM essentials.office_next_term nx WHERE nx.office_id = s.office_id);
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0643 P2: not in the state this file records: %', bad; END IF;

  -- P3 — the winner is still the recorded winner of the pinned race for this same seat, under the pinned name.
  SELECT string_agg(s.title || ' / ' || s.winner, '; ') INTO bad FROM cc0643_plan s
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.race_candidates rc
       JOIN essentials.races r ON r.id = rc.race_id AND r.office_id = s.office_id
       JOIN essentials.elections e ON e.id = r.election_id AND e.election_date = DATE '2026-11-03'
       JOIN essentials.politicians p ON p.id = rc.politician_id AND p.full_name = s.winner
      WHERE rc.race_id = s.race_id AND rc.politician_id = s.winner_id AND rc.result = 'won');
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0643 P3: not the recorded winner: %', bad; END IF;

  -- P4 — the date falls on the weekday the notices name (Thursday).
  SELECT string_agg(term_start::text, '; ') INTO bad FROM cc0643_rule WHERE extract(isodow FROM term_start) <> isodow;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0643 P4: wrong weekday: %', bad; END IF;
END
$p$;

INSERT INTO essentials.office_swearing_in (office_id, election_date, swearing_in_date, basis, authority, source, notes)
SELECT s.office_id, DATE '2026-11-03', r.term_start, r.basis, r.authority, r.src || ' (read 2026-12-30)', 'CC_0643'
  FROM cc0643_plan s CROSS JOIN cc0643_rule r;

SELECT s.title, essentials.seat_officeholder(
         p_office_id => s.office_id, p_politician_id => s.winner_id, p_term_start => r.term_start,
         p_source => 'Elected 2026-11-03. Term start: ' || r.authority || ' — ' || r.src || ', read 2026-12-30. CC_0643',
         p_how_started => 'elected', p_how_ended_prev => 'term_expired', p_allow_reelection => (s.holder_id = s.winner_id))
  FROM cc0643_plan s CROSS JOIN cc0643_rule r;

DO $v$
DECLARE n bigint; m text; b record; bad text;
BEGIN
  SELECT * INTO b FROM cc0643_before;

  -- V1 — through the view a voter's page uses: each winner is active and is next from their date.
  SELECT string_agg(s.title, '; ') INTO bad FROM cc0643_plan s CROSS JOIN cc0643_rule r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = s.winner_id AND p.is_active)
      OR NOT EXISTS (SELECT 1 FROM essentials.office_next_term nx
                      WHERE nx.office_id = s.office_id AND nx.politician_id = s.winner_id AND nx.term_start = r.term_start);
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0643 V1: winner not shown as next, or archived: %', bad; END IF;

  -- V2 — each old term ends the day before.
  SELECT count(*) INTO n FROM cc0643_plan s CROSS JOIN cc0643_rule r
    JOIN essentials.office_terms t ON t.id = s.old_term_id AND t.term_end = r.term_start - 1 AND t.how_ended = 'term_expired';
  IF n <> 5 THEN RAISE EXCEPTION 'CC_0643 V2: % of 5 old terms close the day before', n; END IF;

  -- V3 — nobody moved today, nationwide.
  SELECT md5(string_agg(office_id::text || ':' || COALESCE(politician_id::text, '-'), '|' ORDER BY office_id::text)) INTO m FROM essentials.office_current_holder;
  IF m IS DISTINCT FROM b.holders_md5 THEN RAISE EXCEPTION 'CC_0643 V3: the current-holder map changed; this file must move nobody today'; END IF;

  -- V4 — +5 terms, +5 dates, every other term identical.
  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> b.terms + 5 THEN RAISE EXCEPTION 'CC_0643 V4: office_terms went % -> %', b.terms, n; END IF;
  SELECT count(*) INTO n FROM essentials.office_swearing_in;
  IF n <> b.dates + 5 THEN RAISE EXCEPTION 'CC_0643 V4: office_swearing_in went % -> %', b.dates, n; END IF;
  SELECT md5(string_agg(t.id::text || ':' || COALESCE(t.politician_id::text, '-') || ':' || COALESCE(t.term_start::text, '-')
                        || ':' || COALESCE(t.term_end::text, '-'), '|' ORDER BY t.id::text)) INTO m
    FROM essentials.office_terms t
   WHERE t.id NOT IN (SELECT old_term_id FROM cc0643_plan) AND COALESCE(t.source, '') NOT LIKE '%. CC_0643';
  IF m IS DISTINCT FROM b.other_terms_md5 THEN RAISE EXCEPTION 'CC_0643 V4: a term outside these 5 seats changed'; END IF;

  RAISE NOTICE 'CC_0643 OK: 5 terms written; nobody moved today';
END
$v$;

COMMIT;
