-- CC_0636 — state offices won 2026-11-03: terms that begin 2027-01-04 to 2027-01-18 (NV, DE, NH, VT, MD).
--
-- NOT YET APPLIED. ▶ APPLY BEFORE 2027-01-04 UTC (4pm Pacific on January 3). P1 refuses it from that day on.
-- 8 seats: 7 re-elected, 1 changes hands (Delaware Treasurer: Colleen Davis to Ted Lauzen, 2027-01-05). Seats change by date;
-- nobody on screen moves when this runs.
--
-- WINNERS: the results recorded for the 2026-11-03 general election; "called", not certified. If a canvass reverses one, find
-- the term with source LIKE '%CC_0636'. DATES: each law or notice was opened and read on 2026-12-29; quoted in cc0636_rule.
--
-- THIS CORRECTS THREE REFUSALS in backend/data/state-seating-2026 (DATES.md, SOURCING.md):
--   NEVADA: refused because NRS 282.010(4) starts a term at qualification. NRS 223.030 fixes the Governor's oath day, and
--     Const. art. 5 § 19(1) gives the Secretary of State the Governor's term. CA_0565 already seats the Attorney General so.
--   MARYLAND COMPTROLLER: refused from art. VI § 1, which gives a length only. Art. VI § 5 names the third Monday of January.
--   DELAWARE: "no day found". Const. art. III § 24 names the first Tuesday in January.
-- LESS FIRM THAN A LAW: NH and VT rest on the legislature's own published calendar. Vermont marks its calendar "subject to
--   change". All three people there were re-elected, so a slip would make a date wrong and never a name. Check both on January 7.
-- NOT HERE, STILL WITHOUT AN OFFICIAL DAY: MD Attorney General (art. V § 1 starts at qualification); VT Lieutenant Governor,
--   Secretary of State and Treasurer; the five NH Executive Councilors (press says January 6, custom says January 7).
--
-- OLD VALUES: every closed term is pinned by id in cc0636_plan; each had term_end NULL (P2). how_ended is only filled where NULL.
-- ROLLBACK: delete the office_terms rows whose source ends 'CC_0636'; set term_end NULL on the pinned terms (and how_ended
--   NULL); delete the office_swearing_in rows whose notes = 'CC_0636'.
--
-- @profile-decision: follow-up — 1 newcomer, Ted Lauzen (Delaware Treasurer): no default photo, and office contact details are owed
-- @incumbency-decision: no-effect — the election day 2026-11-03 stays covered by the same term for every person: old terms close
-- on 2027-01-03 or later, and every new term starts after the election

BEGIN;

CREATE TEMP TABLE cc0636_rule (k text PRIMARY KEY, term_start date, isodow int, basis text, authority text, src text) ON COMMIT DROP;
INSERT INTO cc0636_rule VALUES
  ('nv', DATE '2027-01-04', 1, 'statute', 'NRS 223.030: the Governor takes the oath "on the 1st Monday of January next succeeding his or her election"; Nev. Const. art. 5 § 19(1): the Secretary of State''s term of office "shall be the same as is prescribed for the Governor"', 'https://www.leg.state.nv.us/NRS/NRS-223.html and https://www.leg.state.nv.us/Const/NvConst.html'),
  ('de', DATE '2027-01-05', 2, 'statute', 'Del. Const. art. III § 24: "The terms of office of all State and County officers made elective by this Constitution begin on the first Tuesday in January next after their election, unless otherwise provided in this Constitution"; § 21 makes these three offices elective', 'https://delcode.delaware.gov/constitution/constitution-04.html'),
  ('nh', DATE '2027-01-07', 4, 'published', 'N.H. House Calendar No. 4 (2027 session): "Inauguration Day for the Governor will be Thursday, January 7, 2027, at 11:30 a.m."; Senate Calendar No. 4 gives the same day', 'https://gc.nh.gov/house/calendars_journals/calendars/2027/HC%204.pdf'),
  ('vt', DATE '2027-01-07', 4, 'published', 'Vermont 2027 Legislative Calendar (subject to change): Joint Assembly for the Canvassing Committee Report and Joint Assembly to Receive Inaugural Message of Governor, both January 7, 2027. Vt. Const. § 49 starts the Governor''s term when "chosen and qualified"; 3 V.S.A. § 151 starts the Attorney General''s when the "election is declared by the committee"', 'https://legislature.vermont.gov/assets/All-SgtArms-Documents/Legislative-Calendar.pdf'),
  ('md', DATE '2027-01-18', 1, 'statute', 'Md. Const. art. VI § 5: "The Comptroller shall qualify, and enter on the duties of his office, on the third Monday of January next succeeding the time of his election, or as soon thereafter as practicable"', 'https://msa.maryland.gov/msa/mdmanual/43const/html/06art6.html');

CREATE TEMP TABLE cc0636_plan (k text, office_id uuid PRIMARY KEY, title text, old_term_id uuid, holder_id uuid, holder text,
  winner_id uuid UNIQUE, winner text, race_id uuid) ON COMMIT DROP;
INSERT INTO cc0636_plan VALUES
  ('nv', '3ff32b65-b1c3-45b0-8211-d3b72da1a4a7', 'Secretary of State', 'e98776a2-ead1-4554-b01b-1108bc27f80d',
   'dbf13dfe-703f-420a-8073-5ac2b564d80c', 'Cisco Aguilar', 'dbf13dfe-703f-420a-8073-5ac2b564d80c', 'Cisco Aguilar', '717fee53-f871-41fd-a350-233c8da669f5'),
  ('de', '58120cc2-36cb-4874-b61b-7736968cbda1', 'Attorney General', '3e056d47-7c55-4a39-9467-b6c72508975e',
   '811bd5cb-8c0f-41a5-b78b-18d76151b994', 'Kathy Jennings', '811bd5cb-8c0f-41a5-b78b-18d76151b994', 'Kathy Jennings', 'ac216315-2527-4caa-97f8-f37e1f38ce8a'),
  ('de', 'eabef839-7620-42cd-a1da-f1f47b943606', 'State Auditor', 'b85225b7-25a6-4ebe-bc9a-d586e420ba98',
   'ce322956-150d-41b6-92e5-e065117c1627', 'Lydia York', 'ce322956-150d-41b6-92e5-e065117c1627', 'Lydia York', '358d2dc5-d2ad-415d-8473-cdd58fc4433e'),
  ('de', '29461e2c-f020-4272-bf74-b8da68b51a95', 'Treasurer', 'af69db51-d214-405e-a225-707cba91bcc7',
   'bfbe44f7-8fd9-470d-8212-5d5443698be0', 'Colleen Davis', '38e17ff5-cea9-45c4-86a6-bdd8919413df', 'Ted Lauzen', '8c430efb-a922-4e34-96e0-921eaff6cff1'),
  ('nh', 'ae8e7bfa-651a-4b8a-9d14-235b51c13e3f', 'Governor', '37d1da3f-2fba-4810-bf92-606e2ea2a88f',
   '13d45047-8183-46bd-a04a-5f5420b710cc', 'Kelly Ayotte', '13d45047-8183-46bd-a04a-5f5420b710cc', 'Kelly Ayotte', '90a9db41-d5cb-4c53-b105-307e18173d3a'),
  ('vt', '087c3021-ff29-44bf-9f61-b505e2b78297', 'Attorney General', 'ee318d96-d73f-44b5-9b34-2ee7e61c79dc',
   '7b2dfaca-3f6e-4d71-893f-28a278049eda', 'Charity Clark', '7b2dfaca-3f6e-4d71-893f-28a278049eda', 'Charity Clark', '80ff2a3e-b4e9-4ad9-8eab-550aec91a093'),
  ('vt', '2abe04f0-ba94-42b9-aa71-1e2dcc4cfce8', 'Governor', '487dbcf9-f8e7-416f-b5fc-a62534033fe0',
   '963f2c91-9563-444e-9487-91822cd3e6cf', 'Phil Scott', '963f2c91-9563-444e-9487-91822cd3e6cf', 'Phil Scott', 'a331541f-c521-4d38-9f48-fbebc24e23a9'),
  ('md', '816a9ad0-f2ac-48b3-918a-aa75aa2f9efd', 'Comptroller', '0f30ece8-d106-4055-8006-38e5ad09fb9f',
   'b26fb5d2-90eb-4108-8ce5-838df719473d', 'Brooke Lierman', 'b26fb5d2-90eb-4108-8ce5-838df719473d', 'Brooke Lierman', '674bc8be-03b1-4f9a-b461-99a149761666');

CREATE TEMP TABLE cc0636_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.office_terms) AS terms,
       (SELECT count(*) FROM essentials.office_swearing_in) AS dates,
       (SELECT md5(string_agg(office_id::text || ':' || COALESCE(politician_id::text, '-'), '|' ORDER BY office_id::text))
          FROM essentials.office_current_holder) AS holders_md5,
       (SELECT md5(string_agg(t.id::text || ':' || COALESCE(t.politician_id::text, '-') || ':' || COALESCE(t.term_start::text, '-')
                              || ':' || COALESCE(t.term_end::text, '-'), '|' ORDER BY t.id::text))
          FROM essentials.office_terms t WHERE t.id NOT IN (SELECT old_term_id FROM cc0636_plan)) AS other_terms_md5;

DO $p$
DECLARE bad text;
BEGIN
  -- P1 — early enough that the seats change on the calendar.
  IF CURRENT_DATE >= DATE '2027-01-04' THEN
    RAISE EXCEPTION 'CC_0636 P1: today is %. This file had to run before 2027-01-04; read the seats again first.', CURRENT_DATE;
  END IF;

  -- P2 — each seat is unflagged, held today by the pinned person under the pinned open term, with no other term scheduled.
  SELECT string_agg(s.k || ' ' || s.title || ' / ' || s.holder, '; ') INTO bad FROM cc0636_plan s
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.offices o
       JOIN essentials.office_terms t ON t.id = s.old_term_id AND t.office_id = o.id AND t.politician_id = s.holder_id AND t.term_end IS NULL
       JOIN essentials.politicians p ON p.id = t.politician_id AND p.full_name = s.holder
       JOIN essentials.office_current_holder h ON h.office_id = o.id AND h.politician_id = s.holder_id
      WHERE o.id = s.office_id AND o.title = s.title AND NOT o.is_vacant)
      OR EXISTS (SELECT 1 FROM essentials.office_next_term nx WHERE nx.office_id = s.office_id);
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0636 P2: not in the state this file records: %', bad; END IF;

  -- P3 — the winner is still the recorded winner of the pinned race, under the pinned name.
  SELECT string_agg(s.k || ' ' || s.title || ' / ' || s.winner, '; ') INTO bad FROM cc0636_plan s
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.race_candidates rc
       JOIN essentials.races r ON r.id = rc.race_id
       JOIN essentials.elections e ON e.id = r.election_id AND e.election_date = DATE '2026-11-03'
       JOIN essentials.offices ro ON ro.id = r.office_id
       JOIN essentials.offices o ON o.id = s.office_id AND o.district_id = ro.district_id AND o.title = ro.title
       JOIN essentials.politicians p ON p.id = rc.politician_id AND p.full_name = s.winner
      WHERE rc.race_id = s.race_id AND rc.politician_id = s.winner_id AND rc.result = 'won'
        AND (o.id = ro.id OR (r.seats > 1 AND s.holder_id = s.winner_id)));
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0636 P3: not the recorded winner: %', bad; END IF;

  -- P4 — each date falls on the weekday its law names.
  SELECT string_agg(k || ' ' || term_start, '; ') INTO bad FROM cc0636_rule WHERE extract(isodow FROM term_start) <> isodow;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0636 P4: wrong weekday: %', bad; END IF;
END
$p$;

INSERT INTO essentials.office_swearing_in (office_id, election_date, swearing_in_date, basis, authority, source, notes)
SELECT s.office_id, DATE '2026-11-03', r.term_start, r.basis, r.authority, r.src || ' (read 2026-12-29)', 'CC_0636'
  FROM cc0636_plan s JOIN cc0636_rule r USING (k);

SELECT s.k, s.title, essentials.seat_officeholder(
         p_office_id => s.office_id, p_politician_id => s.winner_id, p_term_start => r.term_start,
         p_source => 'Elected 2026-11-03 (recorded as called). Term start: ' || r.authority || ' — ' || r.src || ', read 2026-12-29. CC_0636',
         p_how_started => 'elected', p_how_ended_prev => 'term_expired', p_allow_reelection => (s.holder_id = s.winner_id))
  FROM cc0636_plan s JOIN cc0636_rule r USING (k);

DO $v$
DECLARE n bigint; m text; b record; bad text;
BEGIN
  SELECT * INTO b FROM cc0636_before;

  -- V1 — through the views a voter's page uses: each winner is next from their date, or already current where the date has passed.
  SELECT string_agg(s.k || ' ' || s.title, '; ') INTO bad FROM cc0636_plan s JOIN cc0636_rule r USING (k)
   WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = s.winner_id AND p.is_active)
      OR CASE WHEN r.term_start > CURRENT_DATE
           THEN NOT EXISTS (SELECT 1 FROM essentials.office_next_term nx WHERE nx.office_id = s.office_id AND nx.politician_id = s.winner_id AND nx.term_start = r.term_start)
           ELSE NOT EXISTS (SELECT 1 FROM essentials.office_current_holder h JOIN essentials.office_terms t ON t.office_id = h.office_id AND t.politician_id = h.politician_id AND t.term_start = r.term_start
                             WHERE h.office_id = s.office_id AND h.politician_id = s.winner_id) END;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0636 V1: winner not shown or archived: %', bad; END IF;

  -- V2 — each old term ends the day before.
  SELECT count(*) INTO n FROM cc0636_plan s JOIN cc0636_rule r USING (k) JOIN essentials.office_terms t ON t.id = s.old_term_id AND t.term_end = r.term_start - 1;
  IF n <> 8 THEN RAISE EXCEPTION 'CC_0636 V2: % of 8 old terms close the day before', n; END IF;

  -- V3 — nobody moved today, nationwide.
  SELECT md5(string_agg(office_id::text || ':' || COALESCE(politician_id::text, '-'), '|' ORDER BY office_id::text)) INTO m FROM essentials.office_current_holder;
  IF m IS DISTINCT FROM b.holders_md5 THEN RAISE EXCEPTION 'CC_0636 V3: the current-holder map changed; this file must move nobody today'; END IF;

  -- V4 — +8 terms, +8 dates, every other term identical.
  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> b.terms + 8 THEN RAISE EXCEPTION 'CC_0636 V4: office_terms went % -> %', b.terms, n; END IF;
  SELECT count(*) INTO n FROM essentials.office_swearing_in;
  IF n <> b.dates + 8 THEN RAISE EXCEPTION 'CC_0636 V4: office_swearing_in went % -> %', b.dates, n; END IF;
  SELECT md5(string_agg(t.id::text || ':' || COALESCE(t.politician_id::text, '-') || ':' || COALESCE(t.term_start::text, '-')
                        || ':' || COALESCE(t.term_end::text, '-'), '|' ORDER BY t.id::text)) INTO m
    FROM essentials.office_terms t
   WHERE t.id NOT IN (SELECT old_term_id FROM cc0636_plan) AND t.source NOT LIKE '%. CC_0636' OR t.source IS NULL AND t.id NOT IN (SELECT old_term_id FROM cc0636_plan);
  IF m IS DISTINCT FROM b.other_terms_md5 THEN RAISE EXCEPTION 'CC_0636 V4: a term outside these 8 seats changed'; END IF;

  RAISE NOTICE 'CC_0636 OK: 8 terms written; nobody moved today';
END
$v$;

COMMIT;
