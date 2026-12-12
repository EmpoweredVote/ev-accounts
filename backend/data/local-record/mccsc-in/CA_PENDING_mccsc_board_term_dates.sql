-- CA_PENDING — MCCSC Board of School Trustees (Monroe County Community School Corporation, IN): a sourced start date
-- for each of the seven current terms, Brandon Shurr's own politician row and his District 7 term, and the position
-- name on the three seats that lack it.
--
-- Author: Chris Andrews (CA_ namespace). 🔴 NO SLOT YET. Written 2026-12-12 in a cloud session where the steward
--   allocator was unreachable ("steward slot: DATABASE_URL is not set"), so this file is NOT in backend/migrations/ and
--   carries no number: counting one by hand is the bug the allocator exists to stop. Before the dry run:
--     npm run steward --prefix backend -- slot CA --purpose "MCCSC board: sourced term dates, Shurr's District 7 term"
--   then `git mv` this file to backend/migrations/CA_NNNN_mccsc_board_term_dates.sql and replace every `CA_PENDING`
--   below with the slot (the source strings carry it, so a later reader can find this file from a row).
-- STATUS: NOT APPLIED. Dry-run order: this file first, then the reader's dry run (county-dry-run.ts, PR #2220), which
--   reads office_terms and refuses while any member has no dated term. The reader dry run therefore needs this file
--   APPLIED, not only dry-run.
-- Task: PR #2220 (MCCSC local voting record). The job's term loader (refresh.ts loadCouncilTerms) reads seats by
--   chamber slug + normalized_position_name and skips a NULL term_start; every MCCSC term had a NULL start, and three
--   seats had no position name, so the job could seat no one.
--
-- WHAT PRODUCTION HOLDS (Chris's read-only lookup on the Mac, 2026-12-12, PR #2220):
--   * CA_0286 WAS applied, despite its "DRAFT, NOT APPLIED" header. All seven seats are offices on district
--     9bdc2b0f-6e27-4480-854b-be820d99013a (geo_id 1800630, ocd_id
--     ocd-division/country:us/state:in/school_district:monroe_county_community_school_corporation) in ONE chamber,
--     slug monroe-county-community-school-corporation. The per-seat districts hold no office.
--   * One term per seat, every one term_start NULL, start_precision 'unknown', term_end NULL:
--       D1 8a8393ca-57af-46ce-b13e-d3e936640b85  Erin Wyatt             760e1b7d-022c-4c70-b605-07b6fea2384b
--       D2 c64405e2-814c-4ec0-8fc2-2285c5974b54  April Hennessey        2bf43cdc-5580-4288-ad1e-2c2bd1d40511
--       D3 a8fb059c-7060-47f2-9268-1e9071e437f6  Ashley Pirani          556a7d23-3acb-4068-a7bc-cecf5194296c
--       D4 ad1ec584-a73c-4b02-bebc-eef60448d86a  Tiana Williams Iruoje  a167974b-4419-4346-acfb-606842ed963d
--       D5 677b48eb-5b51-4d00-b2c2-6dbf94cf34b3  Erin Cooperman         e0714c0f-5691-4f55-99b0-8ca5f72777ab
--       D6 0e6e40f2-0aab-457f-b5b7-723fa24ad3ce  Ross Grimes            c062b964-c7bb-4258-8b3f-462f4d5527ae
--       D7 d3e11729-0df8-424a-a777-d4bf655a0e84  Aja Jester             b3799cb0-d361-4405-b82e-59031c5ffe73
--   * normalized_position_name 'Local School Board' on D2, D4, D5, D6; empty on D1, D3, D7.
--   * No politician row named Shurr. Jester's row b3799cb0 was Shurr's: migration 264 renamed 'Brandon Shurr' to
--     'Aja Jester' and kept external_id 437675, so that external id may still describe Shurr. Not changed here.
--
-- SOURCES: the board's own minutes on BoardDocs (https://go.boarddocs.com/in/mccsc/Board.nsf/Public, committee
--   AAL89X1D4770 "Main Governing Board"), downloaded 2026-12-12 with
--   .claude/skills/scout-jurisdiction/scripts/fetch-boarddocs.sh and read as text. Meeting ids in brackets.
--   [BVAHC647C6F6] 2021-01-05 Annual Organizational Meeting: "Attorney Jim Whitlatch, Bunger & Robertson administered
--     the oath to Cathy Fuentes-Rohwer, Jacinda Townsend Gides, April Hennessey and Keith Klein."
--   [BXTG4341EC3B] 2021-02-23: "the District 5 Board vacancy" (Klein's seat), referred to the Monroe County Circuit Court
--     judge under IC 20-23-4-30.
--   [the 2021-04-27 regular meeting] "Oath of Office – Mr. Tom Bunger administered the oath of office to Ms. Erin
--     Cooperman from District 5." (On 2021-04-07 she is listed among "Others present", not as a member.)
--   [CAJGM5446C21] 2022-01-20 special meeting: "Cathy Fuentes-Rohwer recommended Mr. Ross Grimes be appointed by the
--     Board of School Trustees to fill the vacancy in District 6."
--   [the 2022-01-25 regular meeting] "Mr. Ross Grimes was administered the oath of office by Attorney Jim Whitlatch.
--     Member Grimes was approved unanimously by the Board of School Trustees at the Special Meeting on January 20, 2022
--     to fill the vacancy left by the resignation of Ms. Jacinda Townsend Gides."
--   [CLENJA602172] 2023-01-03 Annual Board of Finance and Organizational Meeting: "Attorney Jim Whitlatch administered
--     the Oath of Office to Brandon Shurr. New elected members Ashley Pirani and Erin Wyatt were sworn-in on January 1,
--     2023."
--   [DB9J8Q4BFA64] 2025-01-07: "Attorney Kate DeWeese presented the oath of office to elected board members April
--     Hennessey, Erin Cooperman, Ross Grimes, and Tiana Iruoje." (Iruoje is in no member list before this; the
--     2024-12-17 list has Cathy Fuentes-Rohwer and no Iruoje.)
--   [DE9TFG76ED90] 2025-03-12 work session: Shurr among "Board Members present" (the last meeting that lists him).
--   [DE9TD576D036] 2025-03-25: "Mr. Shurr served on the Board of School Trustees for 6½ years … His resignation created
--     a vacancy in District 7."
--   [DFDKAT50F9D6] 2025-04-10 special meeting: "Ms. Aja Jester was recommended to fill the vacancy in District 7";
--     motion carried; "The oath of office will take place at the April 22, 2025 meeting of the Board."
--   [DF5N7S5E6E48] 2025-04-22: agenda item 1.01 "Meeting Information and Oath of Office"; Jester among "Members present"
--     for the first time.
--
-- THE DATES. Each term_start is the day the member took the oath of office, as the board's minutes state it: the first
--   day the member could act. Each is the start of the member's CONTINUOUS TENURE on that seat, not of the current
--   four-year term, because office_terms is one row per tenure and a re-elected member's latest term start would
--   restate who held the seat on earlier election days (the incumbency guard below):
--     D1 Wyatt      2023-01-01  'day' elected    (minutes 2023-01-03: sworn in January 1, 2023; new member)
--     D2 Hennessey  2021-01-05  'day' elected    (oath 2021-01-05; re-elected, oath again 2025-01-07: one tenure)
--     D3 Pirani     2023-01-01  'day' elected    (as Wyatt)
--     D4 Iruoje     2025-01-07  'day' elected    (oath 2025-01-07; new member)
--     D5 Cooperman  2021-04-27  'day' appointed  (court appointment to Klein's vacancy; oath 2021-04-27; re-elected 2024)
--     D6 Grimes     2022-01-25  'day' appointed  (board appointment 2022-01-20, oath 2022-01-25; re-elected 2024)
--     D7 Jester     2025-04-22  'day' appointed  (board appointment 2025-04-10, oath 2025-04-22)
--   WHICH SEAT: the minutes name the district only for appointments (Cooperman D5, Grimes D6, Jester D7, Shurr's
--   vacancy D7). Wyatt D1, Pirani D3, Hennessey D2 and Iruoje D4 are from our offices (CA_0286), which this file keeps.
--   They agree with the election cycles in the minutes: the 2020 class sworn 2021-01-05 (Fuentes-Rohwer, Gides D6,
--   Hennessey, Klein D5) and the 2024 class sworn 2025-01-07 (Hennessey, Cooperman D5, Grimes D6, Iruoje) are the
--   D2/D4/D5/D6 seats; the 2022 class sworn 2023 (Wyatt, Pirani, Shurr) is D1/D3/D7, the seats on the 2026-11-03 ballot.
--
--   SHURR, District 7: 2023-01-03 'day' elected .. 2025-03-18, how_ended 'resigned'.
--   * START. 2023-01-03 is his oath for the term he resigned from (re-elected in 2022: the D1/D3/D7 class above). He
--     also sat 2019-2022 (oath 2019-01-08 [B6PN3T5A02F5] "newly elected member, Brandon Shurr for the 2019-2022
--     terms"), but no minutes read name his district before 2025, so that tenure is NOT written on District 7. Shurr
--     holds no race row, so the incumbency guard cannot fire on him either way; a later file can widen the start to
--     2019-01-08 if a source puts him on District 7 then.
--   * END 2025-03-18: the day before the vacancy date the board itself used. Sources, read 2026-12-12 (saved under
--     .scout-cache/mccsc-in/news/):
--     - Indiana Election Division, "2023 Vacancies Brochure" (secure.iot.in.gov/sos/elections/files/
--       2023-Vacancies-Brochure.FINAL-8-22.pdf): "The elected official must submit a resignation in writing and may
--       specify the date when the resignation takes effect. (IC 5-8-4-4) … All other local elected officials file
--       their resignation with the circuit court clerk. (IC 5-8-3.5-1(a)(4))". So the resignation took effect when
--       it was filed with the Monroe County clerk, unless it named a later date.
--     - The B Square Bulletin, 2025-03-26, "MCCSC board seat open after Shurr resigns, applications due March 27"
--       (bsquarebulletin.com): "In an email to the B Square, board president April Hennessey indicated that Shurr
--       wrote on [March] 13th to indicate his intent to resign … MCCSC received the official notice that was filed
--       with county clerk Nicole Browne on March 19, beginning the 30-day clock, which ends on April 18."
--     - WFIU/WTIU (ipm.org), 2025-03-26, "Monroe County school board seeking new member": "Board president April
--       Hennessey said the board received official notice from Clerk of Courts Nicole Browne on March 19."
--     - Indiana Daily Student, 2025-03 (idsnews.com), says "resigned … March 13, according to B Square Bulletin";
--       that is its reading of the B Square's "intent to resign", so it is not used as a separate source.
--     WHAT IS AND IS NOT KNOWN. March 13 is the date of his written INTENT, not of the filed resignation. The day the
--     resignation was filed with the clerk is not published; it is on or before 2025-03-19, when the board received
--     the clerk's notice. The board counted the vacancy from 2025-03-19 (its 30-day appointment clock under
--     IC 20-23-4-30 ends 2025-04-18 = 03-19 + 30), so this file takes 2025-03-19 as the first empty day, the
--     body's own date, and closes his term the day before (vacant_since is departure + 1; CLAUDE.md occupancy
--     rules). If the clerk's filing date is found and is earlier, correct term_end in a later file. No meeting
--     falls between 2025-03-12 and 2025-03-25, so no vote depends on the exact day.
--   * NO VACANCY ROW for 2025-03-19 .. 2025-04-21: its first day is the board's count, not a published filing date
--     (occupancy rules: never write a vacancy span with an unknown start). The gap simply holds no row.
--
-- PEOPLE: Brandon Shurr, new row e78cc39a-23ac-42c3-b10d-384289d690f4. Lookup 2026-12-12: no politician row with the
--   surname Shurr. Written is_active = true as CA_0605/CA_0616/CA_0617/CA_0619 write departed members; no party, no
--   external_id (437675 stays on Jester's row: see above). Name as the minutes print it: 'Brandon Shurr' (the
--   2025-03-25 minutes misprint "Branson").
--
-- WHAT THIS FILE OVERWRITES (old values; read by Chris's lookup 2026-12-12, and printed again by the dry run's
--   NOTICE "CA_PENDING old:" lines, which record what the lookup did not: the old source and how_started):
--   * office_terms, the one term on each of the seven offices above: term_start NULL -> the date above,
--     start_precision 'unknown' -> 'day', how_started (old value in the NOTICE) -> 'elected'/'appointed',
--     source S -> S || ' | ' || <new source>, so the old source survives as the prefix of the new one.
--   * offices D1, D3, D7: normalized_position_name empty (NULL or ''; the NOTICE prints which) -> 'Local School Board',
--     the value the other four seats carry, so the term loader's (chamber slug, position name) filter reads all seven.
--   Added: 1 politician (Shurr), 1 office_terms row (his District 7 term).
--
-- DRIFT (offices_missing_terms, total / flagged / unflagged): unchanged. Every MCCSC office already holds a term; this
--   file adds dates and one closed term. V6 compares with the values read inside this transaction before any write.
--
-- OTHER MIGRATIONS NAMING THESE OFFICES: CA_0127, CA_0136, CA_0286 (create and seat them), 264 (the rename).
--
-- ROLLBACK (in this order):
--   DELETE FROM essentials.office_terms WHERE politician_id = 'e78cc39a-23ac-42c3-b10d-384289d690f4';
--   DELETE FROM essentials.politicians WHERE id = 'e78cc39a-23ac-42c3-b10d-384289d690f4';
--   UPDATE essentials.office_terms SET term_start = NULL, start_precision = 'unknown', how_started = <old>,
--          source = split_part(source, ' | CA_PENDING', 1)  -- the prefix before this file's appended text
--    WHERE office_id IN (<the seven offices>);
--   UPDATE essentials.offices SET normalized_position_name = <old, NULL or ''> WHERE id IN (<D1, D3, D7>);
--
-- CONTROLS: P1-P6 refuse a world unlike the header; V1-V6 check the end state, V5 by running the job's own term-loader
--   query. Each gate was watched failing on a local scratch Postgres 16 holding a minimal copy of the tables this file
--   touches (backend/data/local-record/mccsc-in/migration-controls/, run.sh), one tamper per run. That copy is not the
--   production schema: the Mac dry run is the real test.

BEGIN;

CREATE TEMP TABLE _mccsc_plan (
  seat text NOT NULL, office_id uuid NOT NULL, pid uuid NOT NULL, full_name text NOT NULL, term_start date NOT NULL,
  how_started text NOT NULL, src text NOT NULL
) ON COMMIT DROP;
INSERT INTO _mccsc_plan VALUES
  ('D1', '8a8393ca-57af-46ce-b13e-d3e936640b85', '760e1b7d-022c-4c70-b605-07b6fea2384b', 'Erin Wyatt', DATE '2023-01-01', 'elected',
   'CA_PENDING: MCCSC board minutes 2023-01-03 (BoardDocs in/mccsc CLENJA602172, read 2026-12-12): "New elected members Ashley Pirani and Erin Wyatt were sworn-in on January 1, 2023."'),
  ('D2', 'c64405e2-814c-4ec0-8fc2-2285c5974b54', '2bf43cdc-5580-4288-ad1e-2c2bd1d40511', 'April Hennessey', DATE '2021-01-05', 'elected',
   'CA_PENDING: MCCSC board minutes 2021-01-05 (BoardDocs in/mccsc BVAHC647C6F6, read 2026-12-12): oath administered to "Cathy Fuentes-Rohwer, Jacinda Townsend Gides, April Hennessey and Keith Klein"; re-elected, oath 2025-01-07 (DB9J8Q4BFA64). Start of continuous tenure.'),
  ('D3', 'a8fb059c-7060-47f2-9268-1e9071e437f6', '556a7d23-3acb-4068-a7bc-cecf5194296c', 'Ashley Pirani', DATE '2023-01-01', 'elected',
   'CA_PENDING: MCCSC board minutes 2023-01-03 (BoardDocs in/mccsc CLENJA602172, read 2026-12-12): "New elected members Ashley Pirani and Erin Wyatt were sworn-in on January 1, 2023."'),
  ('D4', 'ad1ec584-a73c-4b02-bebc-eef60448d86a', 'a167974b-4419-4346-acfb-606842ed963d', 'Tiana Williams Iruoje', DATE '2025-01-07', 'elected',
   'CA_PENDING: MCCSC board minutes 2025-01-07 (BoardDocs in/mccsc DB9J8Q4BFA64, read 2026-12-12): "Attorney Kate DeWeese presented the oath of office to elected board members April Hennessey, Erin Cooperman, Ross Grimes, and Tiana Iruoje." New member.'),
  ('D5', '677b48eb-5b51-4d00-b2c2-6dbf94cf34b3', 'e0714c0f-5691-4f55-99b0-8ca5f72777ab', 'Erin Cooperman', DATE '2021-04-27', 'appointed',
   'CA_PENDING: MCCSC board minutes 2021-04-27 (BoardDocs in/mccsc, read 2026-12-12): "Mr. Tom Bunger administered the oath of office to Ms. Erin Cooperman from District 5" (court appointment to the District 5 vacancy, minutes 2021-02-23); re-elected, oath 2025-01-07. Start of continuous tenure.'),
  ('D6', '0e6e40f2-0aab-457f-b5b7-723fa24ad3ce', 'c062b964-c7bb-4258-8b3f-462f4d5527ae', 'Ross Grimes', DATE '2022-01-25', 'appointed',
   'CA_PENDING: MCCSC board minutes 2022-01-25 (BoardDocs in/mccsc, read 2026-12-12): "Mr. Ross Grimes was administered the oath of office … approved unanimously by the Board of School Trustees at the Special Meeting on January 20, 2022 to fill the vacancy left by the resignation of Ms. Jacinda Townsend Gides"; re-elected, oath 2025-01-07. Start of continuous tenure.'),
  ('D7', 'd3e11729-0df8-424a-a777-d4bf655a0e84', 'b3799cb0-d361-4405-b82e-59031c5ffe73', 'Aja Jester', DATE '2025-04-22', 'appointed',
   'CA_PENDING: MCCSC board minutes 2025-04-10 (BoardDocs in/mccsc DFDKAT50F9D6, read 2026-12-12): "Ms. Aja Jester was recommended to fill the vacancy in District 7", motion carried, "The oath of office will take place at the April 22, 2025 meeting"; minutes 2025-04-22 (DF5N7S5E6E48) list her present.');

CREATE TEMP TABLE _mccsc_k ON COMMIT DROP AS SELECT
  '9bdc2b0f-6e27-4480-854b-be820d99013a'::uuid AS district,
  'monroe-county-community-school-corporation'::text AS chamber_slug,
  'Local School Board'::text AS position,
  'd3e11729-0df8-424a-a777-d4bf655a0e84'::uuid AS d7,
  'e78cc39a-23ac-42c3-b10d-384289d690f4'::uuid AS shurr,
  DATE '2023-01-03' AS shurr_start,
  DATE '2025-03-18' AS shurr_end,
  'CA_PENDING: MCCSC board minutes (BoardDocs in/mccsc, read 2026-12-12). Start: 2023-01-03 (CLENJA602172) "Attorney Jim Whitlatch administered the Oath of Office to Brandon Shurr" (re-elected 2022; his 2019-2022 term is not written: no minutes read name its district). End: 2025-03-18, the day before 2025-03-19, the date the board counted the District 7 vacancy from (board president April Hennessey to The B Square Bulletin, 2025-03-26: Shurr wrote on March 13 of his intent to resign; "MCCSC received the official notice that was filed with county clerk Nicole Browne on March 19, beginning the 30-day clock"; WFIU/WTIU 2025-03-26 likewise). A resignation takes effect when filed with the circuit court clerk (IC 5-8-4-4, IC 5-8-3.5-1(a)(4); Indiana Election Division 2023 Vacancies Brochure); the filing day itself is not published. Minutes: present 2025-03-12 (DE9TFG76ED90), seat vacant 2025-03-25 (DE9TD576D036).'::text AS shurr_src;

CREATE TEMP TABLE _mccsc_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1-P6: the world is what the header says, before anything is written.
DO $$
DECLARE n int; k record; r record;
BEGIN
  SELECT * INTO k FROM _mccsc_k;

  -- P1: the seven pinned offices are the MCCSC district's offices, all in the one chamber, and the district has no other.
  SELECT count(*) INTO n FROM _mccsc_plan a
    JOIN essentials.offices o ON o.id = a.office_id
    JOIN essentials.chambers c ON c.id = o.chamber_id
   WHERE o.district_id = k.district AND c.slug = k.chamber_slug;
  IF n <> 7 OR (SELECT count(*) FROM essentials.offices WHERE district_id = k.district) <> 7 THEN
    RAISE EXCEPTION 'CA_PENDING P1: % of the 7 pinned offices are on district % in chamber %, or the district holds other offices',
      n, k.district, k.chamber_slug;
  END IF;

  -- P2: each office holds exactly one term: its planned holder, undated, open.
  SELECT count(*) INTO n FROM _mccsc_plan a
    JOIN essentials.office_terms t ON t.office_id = a.office_id
   WHERE t.politician_id = a.pid AND t.term_start IS NULL AND t.start_precision = 'unknown' AND t.term_end IS NULL;
  IF n <> 7 OR (SELECT count(*) FROM essentials.office_terms t JOIN _mccsc_plan a ON a.office_id = t.office_id) <> 7 THEN
    RAISE EXCEPTION 'CA_PENDING P2: the seven offices do not each hold exactly one undated open term for the planned holder (% match)', n;
  END IF;

  -- P3: the planned holders carry the names the header records (Jester's row was Shurr's: assert it says Jester now).
  SELECT count(*) INTO n FROM _mccsc_plan a JOIN essentials.politicians p ON p.id = a.pid WHERE p.full_name = a.full_name;
  IF n <> 7 THEN RAISE EXCEPTION 'CA_PENDING P3: % of 7 holders carry the expected full_name', n; END IF;

  -- P4: position names as the lookup read them: four 'Local School Board', three empty.
  SELECT count(*) INTO n FROM _mccsc_plan a JOIN essentials.offices o ON o.id = a.office_id
   WHERE (a.seat IN ('D2','D4','D5','D6') AND o.normalized_position_name = k.position)
      OR (a.seat IN ('D1','D3','D7') AND coalesce(o.normalized_position_name, '') = '');
  IF n <> 7 THEN RAISE EXCEPTION 'CA_PENDING P4: position names are not as the header records (% of 7 match)', n; END IF;

  -- P5: Shurr is new: uuid unused, no row with his surname.
  IF EXISTS (SELECT 1 FROM essentials.politicians WHERE id = k.shurr) THEN
    RAISE EXCEPTION 'CA_PENDING P5: uuid % is already used', k.shurr;
  END IF;
  SELECT count(*) INTO n FROM essentials.politicians p WHERE p.last_name ILIKE 'shurr' OR p.full_name ILIKE '%shurr%';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_PENDING P5: % politician row(s) already carry the name Shurr', n; END IF;

  -- P6: print the values this file overwrites that the lookup did not record.
  FOR r IN SELECT a.seat, t.id, t.how_started, t.source, o.normalized_position_name
             FROM _mccsc_plan a JOIN essentials.office_terms t ON t.office_id = a.office_id
             JOIN essentials.offices o ON o.id = a.office_id ORDER BY a.seat LOOP
    RAISE NOTICE 'CA_PENDING old: % term % how_started=% position=% source=%',
      r.seat, r.id, quote_nullable(r.how_started), quote_nullable(r.normalized_position_name), quote_nullable(r.source);
  END LOOP;
END $$;

-- Everyone whose office_terms this file writes: the seven holders and Shurr.
CREATE TEMP TABLE _mccsc_people ON COMMIT DROP AS
SELECT pid AS politician_id FROM _mccsc_plan UNION SELECT shurr FROM _mccsc_k;

-- @incumbency-decision: gated — dates the seven MCCSC tenures from the minutes' oath dates (start of continuous tenure, so re-elected members keep covering earlier election days) and writes Shurr's closed District 7 term; the guard checks the 2026-11-03 races for D1, D3, D7
CREATE TEMP TABLE incumbency_before ON COMMIT DROP AS
SELECT rc.id              AS race_candidate_id,
       rc.politician_id,
       rc.is_incumbent    AS stored,
       EXISTS (SELECT 1 FROM essentials.office_terms t
                 JOIN essentials.offices o2 ON o2.id = t.office_id
                WHERE t.politician_id = rc.politician_id
                  AND (t.office_id = r.office_id
                       OR (r.seats > 1 AND ro.chamber_id IS NOT NULL AND o2.chamber_id = ro.chamber_id))
                  AND (t.term_start IS NULL OR t.term_start <= e.election_date)
                  AND (t.term_end   IS NULL OR t.term_end   >= e.election_date)
              )            AS expected
  FROM essentials.race_candidates rc
  JOIN essentials.races     r  ON r.id  = rc.race_id
  JOIN essentials.offices   ro ON ro.id = r.office_id
  JOIN essentials.elections e  ON e.id  = r.election_id
 WHERE e.election_date >= CURRENT_DATE - INTERVAL '1 year'
   AND rc.politician_id IS NOT NULL
   AND rc.politician_id IN (SELECT politician_id FROM _mccsc_people);

-- The seven tenures: date them; keep the old source as the prefix.
UPDATE essentials.office_terms t
   SET term_start = a.term_start, start_precision = 'day', how_started = a.how_started,
       source = t.source || ' | ' || a.src
  FROM _mccsc_plan a
 WHERE t.office_id = a.office_id AND t.politician_id = a.pid AND t.term_start IS NULL;

-- Shurr: his row, then his closed District 7 term (before Jester's, which now starts 2025-04-22: no overlap).
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
SELECT k.shurr, 'Brandon Shurr', 'Brandon', 'Shurr', true, k.shurr_src, 'manual' FROM _mccsc_k k
ON CONFLICT (id) DO NOTHING;   -- P5 has already refused a used uuid; V4 checks the row

INSERT INTO essentials.office_terms (office_id, politician_id, term_start, term_end, start_precision, how_started, how_ended, source)
SELECT k.d7, k.shurr, k.shurr_start, k.shurr_end, 'day', 'elected', 'resigned', k.shurr_src FROM _mccsc_k k
 WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms t WHERE t.office_id = k.d7 AND t.politician_id = k.shurr);

-- The three seats with no position name get the one the other four carry.
UPDATE essentials.offices o SET normalized_position_name = k.position
  FROM _mccsc_k k, _mccsc_plan a
 WHERE o.id = a.office_id AND a.seat IN ('D1','D3','D7') AND coalesce(o.normalized_position_name, '') = '';

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _mccsc_people;
  SELECT count(DISTINCT politician_id), count(*) INTO v_people, v_scoped FROM incumbency_before;

  -- 🔴 AN EMPTY SCOPE PASSES EVERYTHING BELOW VACUOUSLY, AND IT HAS TWO OPPOSITE CAUSES. Either
  -- nobody you touched has run recently — the common, correct case — or your plan table is not the
  -- one the scope subquery reads, in which case this gate is switched off and looks identical.
  -- Counting the PLAN separately is what tells them apart: "4 planned, 0 with a race" is the first,
  -- "0 planned" is the second. Reading `incumbency_before` alone cannot distinguish them, which is
  -- how an earlier draft of this template reported a deliberately mis-pointed plan as fine.
  IF v_planned = 0 THEN
    RAISE EXCEPTION 'incumbency guard: the plan table is EMPTY, so this gate asserted nothing. '
      'Point it at the politicians whose office_terms rows this migration writes.';
  END IF;
  RAISE NOTICE 'incumbency guard: % person/people planned, % with a race row in the last year (% row(s))',
    v_planned, v_people, v_scoped;

  WITH after_state AS (
    SELECT rc.id              AS race_candidate_id,
           rc.is_incumbent    AS stored,
           EXISTS (SELECT 1 FROM essentials.office_terms t
                     JOIN essentials.offices o2 ON o2.id = t.office_id
                    WHERE t.politician_id = rc.politician_id
                      AND (t.office_id = r.office_id
                           OR (r.seats > 1 AND ro.chamber_id IS NOT NULL AND o2.chamber_id = ro.chamber_id))
                      AND (t.term_start IS NULL OR t.term_start <= e.election_date)
                      AND (t.term_end   IS NULL OR t.term_end   >= e.election_date)
                  )            AS expected
      FROM essentials.race_candidates rc
      JOIN essentials.races     r  ON r.id  = rc.race_id
      JOIN essentials.offices   ro ON ro.id = r.office_id
      JOIN essentials.elections e  ON e.id  = r.election_id
     WHERE rc.id IN (SELECT race_candidate_id FROM incumbency_before)
  ),
  cmp AS (
    SELECT b.race_candidate_id,
           b.politician_id,
           a.stored,
           a.expected,
           (b.stored IS DISTINCT FROM b.expected) AS drifted_before,
           (a.stored IS DISTINCT FROM a.expected) AS drifted_after
      FROM incumbency_before b
      JOIN after_state a USING (race_candidate_id)
  )
  SELECT count(*) FILTER (WHERE NOT c.drifted_before AND c.drifted_after),
         count(*) FILTER (WHERE c.drifted_before AND NOT c.drifted_after),
         string_agg(
           format('    %s — race_candidate %s says is_incumbent=%s, office_terms now say %s',
                  coalesce(p.full_name, '(unnamed)'), c.race_candidate_id, c.stored, c.expected),
           E'\n' ORDER BY coalesce(p.full_name, ''))
           FILTER (WHERE NOT c.drifted_before AND c.drifted_after)
    INTO v_created, v_repaired, v_detail
    FROM cmp c
    LEFT JOIN essentials.politicians p ON p.id = c.politician_id;

  IF v_repaired > 0 THEN
    RAISE NOTICE 'incumbency guard: % race row(s) that drifted BEFORE this migration now agree with office_terms', v_repaired;
  END IF;

  IF v_created > 0 THEN
    RAISE EXCEPTION E'incumbency guard: % race row(s) agreed with essentials.office_terms before this migration and contradict it now.\n%\n\nThis is what `check:incumbency` will say on the NEXT push to master, under somebody else''s name. Settle it here.\n  • Newcomer — the date is right and the race row is wrong. Set race_candidates.is_incumbent = false IN THIS MIGRATION.\n  • Re-elected — the race row is right and the DATE is wrong: you have written their latest term''s start as the start of their whole tenure. Leave term_start NULL, or write the real first term.\nThe two look identical from the predicate. Read the person. See CC_0396''s header for the worked split of seven such rows.',
      v_created, coalesce(v_detail, '    (no detail)');
  END IF;
END $$;

-- V1-V6: the end state.
DO $$
DECLARE n int; k record; d record; got text; want text;
BEGIN
  SELECT * INTO k FROM _mccsc_k;

  -- V1: each seat's own holder now has exactly the planned date, 'day', and the planned how_started.
  SELECT count(*) INTO n FROM _mccsc_plan a JOIN essentials.office_terms t ON t.office_id = a.office_id AND t.politician_id = a.pid
   WHERE t.term_start = a.term_start AND t.start_precision = 'day' AND t.how_started = a.how_started AND t.term_end IS NULL
     AND t.source LIKE '% | CA_PENDING: %';
  IF n <> 7 THEN RAISE EXCEPTION 'CA_PENDING V1: % of 7 tenures carry the planned date, precision, how_started and source', n; END IF;

  -- V2: Shurr's District 7 term is closed, dated, resigned; District 7 holds exactly his and Jester's.
  SELECT count(*) INTO n FROM essentials.office_terms t
   WHERE t.office_id = k.d7 AND t.politician_id = k.shurr AND t.term_start = k.shurr_start AND t.term_end = k.shurr_end
     AND t.start_precision = 'day' AND t.how_started = 'elected' AND t.how_ended = 'resigned';
  IF n <> 1 OR (SELECT count(*) FROM essentials.office_terms WHERE office_id = k.d7) <> 2 THEN
    RAISE EXCEPTION 'CA_PENDING V2: District 7 does not hold exactly Shurr''s closed term and Jester''s';
  END IF;

  -- V3: today the seven seats are held by the seven planned holders (count holders, never rows).
  SELECT count(och.politician_id) INTO n FROM _mccsc_plan a
    JOIN essentials.office_current_holder och ON och.office_id = a.office_id AND och.politician_id = a.pid;
  IF n <> 7 THEN RAISE EXCEPTION 'CA_PENDING V3: % of 7 seats resolve to their planned holder today', n; END IF;

  -- V4: Shurr's row exists, named as the minutes print him, and no second Shurr appeared.
  SELECT count(*) INTO n FROM essentials.politicians WHERE id = k.shurr AND full_name = 'Brandon Shurr';
  IF n <> 1 OR (SELECT count(*) FROM essentials.politicians WHERE full_name ILIKE '%shurr%') <> 1 THEN
    RAISE EXCEPTION 'CA_PENDING V4: Shurr''s row is missing, misnamed or duplicated';
  END IF;

  -- V5: the job's own term loader (refresh.ts loadCouncilTerms, character-identical WHERE) reads all eight terms with
  -- these dates. This is the check that the position-name fix and the dates reach the reader.
  SELECT string_agg(x, ',' ORDER BY x) INTO got FROM (
    SELECT ot.politician_id || '@' || to_char(ot.term_start, 'YYYY-MM-DD') || '..' || coalesce(to_char(ot.term_end, 'YYYY-MM-DD'), '') AS x
     FROM essentials.office_terms ot
     JOIN essentials.offices o ON o.id = ot.office_id
     JOIN essentials.chambers ch ON ch.id = o.chamber_id
     WHERE ch.slug = k.chamber_slug AND o.normalized_position_name = k.position
       AND ot.term_start IS NOT NULL AND ot.politician_id IS NOT NULL) s;
  SELECT string_agg(x, ',' ORDER BY x) INTO want FROM (
    SELECT pid || '@' || to_char(term_start, 'YYYY-MM-DD') || '..' AS x FROM _mccsc_plan
    UNION ALL SELECT k.shurr || '@' || to_char(k.shurr_start, 'YYYY-MM-DD') || '..' || to_char(k.shurr_end, 'YYYY-MM-DD')) s;
  IF got IS DISTINCT FROM want THEN
    RAISE EXCEPTION E'CA_PENDING V5: the term loader reads\n  %\nexpected\n  %', got, want;
  END IF;

  -- V6: drift unchanged.
  SELECT * INTO d FROM _mccsc_drift;
  SELECT count(*) INTO n FROM essentials.offices_missing_terms;
  IF n <> d.total
     OR (SELECT count(*) FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id WHERE NOT o.is_vacant) <> d.unflagged THEN
    RAISE EXCEPTION 'CA_PENDING V6: offices_missing_terms moved (before % / unflagged %)', d.total, d.unflagged;
  END IF;
  RAISE NOTICE 'CA_PENDING: 7 tenures dated, Shurr''s District 7 term written, 3 position names set; drift % / % / % unchanged',
    d.total, d.flagged, d.unflagged;
END $$;

COMMIT;
