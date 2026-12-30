-- CC_0641 — state offices re-elected 2026-11-03: 8 terms that begin 2027-01-01 to 2027-01-09 (GA, UT, VT, SD).
--
-- APPLIED TO PRODUCTION BY HAND 2026-12-30 (8 terms, 8 dates; read back). ⛔ Do not apply again: P2 refuses it.
-- 8 seats, all re-elected: the holder and the winner are the same person, so no name on screen changes, today or on the day.
--
-- WHY 8 AND NOT 12: this was planned as 12. On 2026-12-30 CA_0857 and CA_0858 seated the four people who are new to their
--   office (GA PSC 5 Shelia Edwards, VT Lieutenant Governor Molly Gray, SD Attorney General Lance Russell, SD Treasurer Melissa
--   Hull) on the same days this file's sources give. Those rows are not touched here. "Since" on a profile does not move:
--   backend/src/lib/officeSince.ts walks back through a person's unbroken terms.
--
-- WINNERS: the results recorded for the 2026-11-03 general election; "called", not certified. If a canvass reverses one, find
-- the term with source LIKE '%CC_0641'. DATES: each law or notice was opened and read on 2026-12-30; quoted in cc0641_rule.
--
-- THIS CORRECTS TWO REFUSALS in backend/data/state-seating-2026 (DATES.md, SOURCING.md):
--   UTAH BOARD OF EDUCATION: refused because Utah Code 20A-14-103 names no first day. Utah Const. art. IV § 9(3) names it for
--     every elected officer except legislators. CA_0853 already seats five other members of this board from the same day.
--   GEORGIA PSC: OCGA 46-2-1.1 ends the District 3 term on 2026-12-31, and 46-2-1 starts the next one on January 1.
-- LESS FIRM THAN A LAW:
--   VERMONT rests on the legislature's calendar, "subject to change". The Secretary of State is the weakest: no clause was found
--     that starts that term; the day is the one all the state officers were sworn in on in 2023.
--   SOUTH DAKOTA rests on the inaugural committee's schedule. SDCL 3-1-2 allows that Saturday but does not require it.
--   All of these people were re-elected, so a slip would make a date wrong and never a name. Check VT on January 7, SD on January 9.
--
-- OLD VALUES: every closed term is pinned by id in cc0641_plan; each had term_end NULL and how_ended NULL (P2).
-- ROLLBACK: delete the office_terms rows whose source ends 'CC_0641'; set term_end and how_ended NULL on the pinned terms;
--   delete the office_swearing_in rows whose notes = 'CC_0641'.
--
-- @profile-decision: no-newcomer — nobody new takes office; all 8 are already the holder
-- @incumbency-decision: no-effect — the election day 2026-11-03 stays covered by the same term for every person: old terms close
-- on 2026-12-31 or later, and every new term starts after the election

BEGIN;

CREATE TEMP TABLE cc0641_rule (k text PRIMARY KEY, term_start date, isodow int, basis text, authority text, src text) ON COMMIT DROP;
INSERT INTO cc0641_rule VALUES
  ('ga', DATE '2027-01-01', 5, 'statute', 'OCGA 46-2-1.1(b)(3): the District 3 term won in 2025 is a one-year term "ending on December 31, 2026"; 46-2-1: commissioners "shall take office on the first day of January immediately following that election"', 'https://law.justia.com/codes/georgia/title-46/chapter-2/article-1/section-46-2-1-1/ and https://codes.findlaw.com/ga/title-46-public-utilities-and-public-transportation/ga-code-sect-46-2-1/'),
  ('ut', DATE '2027-01-04', 1, 'statute', 'Utah Const. art. IV § 9(3): "The term of each officer, except legislator, elected at a general election shall commence on the first Monday in January next following the date of the election"', 'https://le.utah.gov/xcode/ArticleIV/Article_IV,_Section_9.html'),
  ('vt', DATE '2027-01-07', 4, 'published', 'Vermont 2027 Legislative Calendar (subject to change): Joint Assembly for the Canvassing Committee Report, January 7, 2027. The state officers were sworn in on that same day of the session in 2023', 'https://legislature.vermont.gov/assets/All-SgtArms-Documents/Legislative-Calendar.pdf'),
  ('sd', DATE '2027-01-09', 6, 'published', 'South Dakota 2027 Inaugural schedule: "Executive Oaths of Office", Saturday, January 9, 2027, 12 pm, Capitol Rotunda. SDCL 3-1-2 lets a state officer qualify "on the Saturday immediately preceding the second Tuesday of January"', 'https://www.sdinaugural.com/schedule-of-events and https://sdlegislature.gov/api/Statutes/3-1-2.html');

CREATE TEMP TABLE cc0641_plan (k text, office_id uuid PRIMARY KEY, title text, old_term_id uuid, old_start date,
  person_id uuid UNIQUE, person text, race_id uuid) ON COMMIT DROP;
INSERT INTO cc0641_plan VALUES
  ('ga', '8d2b2e69-a614-4ad2-9eaf-ba2f3005f9e7', 'Public Service Commissioner, District 3', 'ceec9851-2433-4a8d-bf2c-7a9fab10aee7', '2026-01-01',
   'fe7d42bb-c7cc-4f2b-b4d7-12ec530d979c', 'Peter Hubbard', 'fd657f7b-d8b5-450d-88f5-3dae30dc18cd'),
  ('ut', '6ca19238-7db3-4e28-afba-02ab742b8068', 'State Board of Education District 1', '3d58363e-c1ad-45f3-b002-fb7a85b7d29b', '2019-01-07',
   '21931d93-28de-407f-adc9-ac3844a9e865', 'Jennie Earl', '916ea449-f67b-415f-ac38-4fc3c882cc62'),
  ('ut', '7b43ff9f-fd6b-4698-83b0-e6202e7571c1', 'State Board of Education District 4', 'fc44e5fe-02a1-47b2-8cc7-5a03ec6fc374', '2023-01-02',
   '7f68edeb-7087-4e14-a02f-7c5ebcb20f7f', 'LeAnn Wood', '8f083970-9a61-4496-a0ca-67be0f5bd5db'),
  ('ut', '44e14221-418e-4630-979b-4d594df96d86', 'State Board of Education District 5', '5f9543a0-8130-40e7-87b4-bd68e933778c', '2023-01-02',
   'e2c26f7a-e7ff-4e77-bc22-0e66cd1e71ce', 'Sarah Reale', 'ffe28647-1f5e-41fe-aaf1-ddbbd6533845'),
  ('vt', 'da8e0d09-2e16-4415-a362-76f22b72e3f1', 'Secretary of State', 'c11cdf50-17cf-4a4b-a2e7-01bc498b16c9', '2023-01-05',
   'fc2b0e86-3e94-4e0b-9812-a154065b5bad', 'Sarah Copeland-Hanzas', 'a80315b7-e39a-4fe0-9a65-1c368222d5bd'),
  ('vt', '0317b579-578e-4e5a-8ab0-010be70979f2', 'Treasurer', '7174e49b-571c-42e1-ad64-4c12e216d6cd', '2023-01-05',
   '20bcd3a8-ccef-4fe3-8897-9333d7e79eb8', 'Mike Pieciak', '10f0f6bd-7594-40c0-8cee-25407543955a'),
  ('sd', '28cf6e6b-2b8d-4678-8d9e-4cf4328dfe73', 'Commissioner of School and Public Lands', '56efa02a-2e1a-43da-9010-e274791c59bf', '2023-01-07',
   '4a858d43-9921-46ab-95e1-530cb70697d6', 'Brock Greenfield', '3401982a-d41a-402f-be18-86a9dac275d6'),
  ('sd', '519f011a-a114-4ee5-aac6-41a88a83c140', 'Governor', '6408681f-412b-44e1-8be7-0ae2b0ea95fc', '2025-01-25',
   '0a283b10-918c-4251-899b-5385c9174b6d', 'Larry Rhoden', '379d476e-c77a-4fb7-9e69-d375bdb294ce');

CREATE TEMP TABLE cc0641_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.office_terms) AS terms,
       (SELECT count(*) FROM essentials.office_swearing_in) AS dates,
       (SELECT md5(string_agg(office_id::text || ':' || COALESCE(politician_id::text, '-'), '|' ORDER BY office_id::text))
          FROM essentials.office_current_holder) AS holders_md5,
       (SELECT md5(string_agg(t.id::text || ':' || COALESCE(t.politician_id::text, '-') || ':' || COALESCE(t.term_start::text, '-')
                              || ':' || COALESCE(t.term_end::text, '-'), '|' ORDER BY t.id::text))
          FROM essentials.office_terms t WHERE t.id NOT IN (SELECT old_term_id FROM cc0641_plan)) AS other_terms_md5;

DO $p$
DECLARE bad text;
BEGIN
  -- P1 — early enough that every term changes on the calendar.
  IF CURRENT_DATE >= DATE '2027-01-01' THEN
    RAISE EXCEPTION 'CC_0641 P1: today is %. This file had to run before 2027-01-01; read the seats again first.', CURRENT_DATE;
  END IF;

  -- P2 — each seat is unflagged, held today by the pinned person under the pinned open term, with no other term scheduled.
  SELECT string_agg(s.k || ' ' || s.title || ' / ' || s.person, '; ') INTO bad FROM cc0641_plan s
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.offices o
       JOIN essentials.office_terms t ON t.id = s.old_term_id AND t.office_id = o.id AND t.politician_id = s.person_id
        AND t.term_start = s.old_start AND t.term_end IS NULL AND t.how_ended IS NULL
       JOIN essentials.politicians p ON p.id = t.politician_id AND p.full_name = s.person
       JOIN essentials.office_current_holder h ON h.office_id = o.id AND h.politician_id = s.person_id
      WHERE o.id = s.office_id AND o.title = s.title AND NOT o.is_vacant)
      OR EXISTS (SELECT 1 FROM essentials.office_next_term nx WHERE nx.office_id = s.office_id);
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0641 P2: not in the state this file records: %', bad; END IF;

  -- P3 — the person is still the recorded winner of the pinned race for this same seat.
  SELECT string_agg(s.k || ' ' || s.title || ' / ' || s.person, '; ') INTO bad FROM cc0641_plan s
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.race_candidates rc
       JOIN essentials.races r ON r.id = rc.race_id AND r.office_id = s.office_id
       JOIN essentials.elections e ON e.id = r.election_id AND e.election_date = DATE '2026-11-03'
      WHERE rc.race_id = s.race_id AND rc.politician_id = s.person_id AND rc.result = 'won');
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0641 P3: not the recorded winner: %', bad; END IF;

  -- P4 — each date falls on the weekday its law or notice names.
  SELECT string_agg(k || ' ' || term_start, '; ') INTO bad FROM cc0641_rule WHERE extract(isodow FROM term_start) <> isodow;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0641 P4: wrong weekday: %', bad; END IF;
END
$p$;

INSERT INTO essentials.office_swearing_in (office_id, election_date, swearing_in_date, basis, authority, source, notes)
SELECT s.office_id, DATE '2026-11-03', r.term_start, r.basis, r.authority, r.src || ' (read 2026-12-30)', 'CC_0641'
  FROM cc0641_plan s JOIN cc0641_rule r USING (k);

SELECT s.k, s.title, essentials.seat_officeholder(
         p_office_id => s.office_id, p_politician_id => s.person_id, p_term_start => r.term_start,
         p_source => 'Elected 2026-11-03 (recorded as called). Term start: ' || r.authority || ' — ' || r.src || ', read 2026-12-30. CC_0641',
         p_how_started => 'elected', p_how_ended_prev => 'term_expired', p_allow_reelection => true)
  FROM cc0641_plan s JOIN cc0641_rule r USING (k);

DO $v$
DECLARE n bigint; m text; b record; bad text;
BEGIN
  SELECT * INTO b FROM cc0641_before;

  -- V1 — through the view a voter's page uses: each winner is active and is next from their date.
  SELECT string_agg(s.k || ' ' || s.title, '; ') INTO bad FROM cc0641_plan s JOIN cc0641_rule r USING (k)
   WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = s.person_id AND p.is_active)
      OR NOT EXISTS (SELECT 1 FROM essentials.office_next_term nx
                      WHERE nx.office_id = s.office_id AND nx.politician_id = s.person_id AND nx.term_start = r.term_start);
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0641 V1: winner not shown as next, or archived: %', bad; END IF;

  -- V2 — each old term ends the day before.
  SELECT count(*) INTO n FROM cc0641_plan s JOIN cc0641_rule r USING (k)
    JOIN essentials.office_terms t ON t.id = s.old_term_id AND t.term_end = r.term_start - 1 AND t.how_ended = 'term_expired';
  IF n <> 8 THEN RAISE EXCEPTION 'CC_0641 V2: % of 8 old terms close the day before', n; END IF;

  -- V3 — nobody moved today, nationwide.
  SELECT md5(string_agg(office_id::text || ':' || COALESCE(politician_id::text, '-'), '|' ORDER BY office_id::text)) INTO m FROM essentials.office_current_holder;
  IF m IS DISTINCT FROM b.holders_md5 THEN RAISE EXCEPTION 'CC_0641 V3: the current-holder map changed; this file must move nobody today'; END IF;

  -- V4 — +8 terms, +8 dates, every other term identical.
  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> b.terms + 8 THEN RAISE EXCEPTION 'CC_0641 V4: office_terms went % -> %', b.terms, n; END IF;
  SELECT count(*) INTO n FROM essentials.office_swearing_in;
  IF n <> b.dates + 8 THEN RAISE EXCEPTION 'CC_0641 V4: office_swearing_in went % -> %', b.dates, n; END IF;
  SELECT md5(string_agg(t.id::text || ':' || COALESCE(t.politician_id::text, '-') || ':' || COALESCE(t.term_start::text, '-')
                        || ':' || COALESCE(t.term_end::text, '-'), '|' ORDER BY t.id::text)) INTO m
    FROM essentials.office_terms t
   WHERE t.id NOT IN (SELECT old_term_id FROM cc0641_plan) AND COALESCE(t.source, '') NOT LIKE '%. CC_0641';
  IF m IS DISTINCT FROM b.other_terms_md5 THEN RAISE EXCEPTION 'CC_0641 V4: a term outside these 8 seats changed'; END IF;

  RAISE NOTICE 'CC_0641 OK: 8 terms written; nobody moved today';
END
$v$;

COMMIT;
