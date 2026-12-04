-- ═══════════════════════════════════════════════════════════════════════════════════════════════
-- CC_0589 — Marion Superior Court: 28 retention BALLOT QUESTIONS become 36 SEATS
-- ═══════════════════════════════════════════════════════════════════════════════════════════════
--
-- Plan: backend/data/in-municipal-deep-dive/MARION-SUPERIOR-RESEED.md (merged in #1763).
-- Finding behind it: backend/data/in-municipal-deep-dive/INDIANAPOLIS-STANCES.md § "The 28 …
-- offices are RETENTION BALLOT QUESTIONS" (#1762).
--
-- WHAT IS WRONG TODAY. We hold 28 Marion Superior Court "offices". Each one has a chamber of its
-- own, a district of its own, and the district is labelled with a question a voter is asked —
-- `Marion County Superior Court Judge (Retain Osborn?)`. The retention question was modelled as the
-- DISTRICT. A district is a geography; the question is not. The 28 chambers and the 28 districts
-- are byte-identical to one another except for that label, measured 2026-12-03.
--
-- WHAT THIS DOES. One chamber, one shared county-wide JUDICIAL district, 36 offices — the shape
-- Marion's Circuit Court judge and its row officers already have. The retention FLAGS stay: Marion
-- Superior judges really are appointed and really do stand for retention (HEA 1033 /
-- IC 33-33-49-13.1 to -13.7). What changes is that the seat is now the office and the court is now
-- the district.
--
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 🔴 THE PLAN SAID 35 SEATS. IT IS 36, AND THE PLAN'S ROSTER WAS WRONG IN THREE PLACES.
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- The plan was written from the Indiana court directory alone and left one decision open (Robert
-- Freese, "Judge, Pro Tem"). Reading the Indiana Supreme Court's own orders settled that decision
-- and moved three other rows with it. Every correction below is sourced to a primary document.
--
--  1. ROBERT FREESE HOLDS NO SEAT — he is a SENIOR JUDGE sitting as JUDGE PRO TEMPORE under Trial
--     Rule 63, covering a seat whose judge has gone. Order 26S-MS-343 (filed 2026-09-30):
--     "Senior Judge Freese is appointed Judge Pro Tempore in Marion Superior Court 21/20, effective
--     October 5, and shall remain as Judge Pro Tempore until further order of this Court."
--     ▶ Indiana does this every time a Marion seat empties: order 24S-MS-110 put Senior Judge
--       David A. Shaheed into Marion Superior Court 4 the same way when Ayers retired, and
--       24S-MS-110b ended his appointment the day before her SUCCESSOR took office. A pro tem is
--       the cover for a vacancy, never the holder of one. So Freese is NOT seated and NOT created.
--     ⚠ This is why the directory prints 35 names for a 36-seat court: 34 judges + 1 pro tem.
--
--  2. THE COURT HAS 36 SEATS, NOT 35. Counting the SEATS, each exactly once:
--         34  judges in the court's own directory of 2026-11-30 — 35 `Hon. …, Judge` lines across
--             Civil (10), Criminal (19) and Family Law (6), minus Freese, who is the pro tem.
--             Gary L Miller is NOT among these 34; the directory omits him.
--       +  1  Gary L Miller's seat, which he still holds, to 2026-12-31.
--       +  1  Osborn's seat (Court 21), empty since 2026-10-02.
--       = 36
--     ⚠ EARLIER DRAFTS OF THIS BLOCK SAID "34 sitting judges + 2 published vacancies = 36". The
--       arithmetic lands, but the words do not: one of the two vacancies the state publishes is
--       Miller's, and Miller is sitting in it today. Counted as written it reads as though he were
--       both on the bench and off it. The lines above count seats, which is what 36 is a number of.
--     ▶ Corroboration, from the retention press release of 2026-03-13: the committee reviewed
--       "sixteen incumbent Superior Court judges" — one of the court's two retention classes.
--       A 36-seat court split into classes of 20 and 16 is the shape that produces that 16.
--     ▶ IC 33-33-49-6 is reported to set the court at 36 judges from 2009-01-01, and
--       IC 33-33-49-13.2 to divide "the thirty-six judges" into those two retention classes.
--       ⚠ NOT READ FIRST-HAND: iga.in.gov serves its code through a client-side app and every
--       mirror tried returned a WAF challenge, so this line rests on secondary reading. The seat
--       count this file acts on is the count above, which is built only from documents read whole.
--     ⚠ The court numbers (20 and 21) ARE published — the vacancy notice names "Judge James Osborn
--       (Court 21, Criminal Division)" and "Judge Gary Miller's term (Court 20, Criminal
--       Division)". They are descriptive only: nothing in our model carries a court number, and a
--       Marion judge is appointed to the court rather than to a particular room.
--
--  3. GARY L MILLER IS STILL A JUDGE TODAY. The plan listed him as "NOT on the bench" because the
--     directory omits him. The court's own press release of 2026-03-13 says otherwise:
--     "The committee voted that Judge Gary Miller is not suitable to serve another term. By
--     statute, he may complete his current term, which ends on December 31, 2026, but he is
--     ineligible to be retained and will not be on the November ballot."
--     ▶ So his office is NOT reused. His term is CLOSED ON ITS PUBLISHED END DATE, 2026-12-31, and
--       the seat falls vacant by date containment on 2027-01-01. Nothing is invented.
--     ⚠ A roster that omits a name is not a date. The directory is authoritative for WHO SITS and
--       is six days older than the appointment of his successor, which it also does not show.
--
--  4. CYNTHIA J AYERS LEFT IN 2024 AND HER SUCCESSOR IS KNOWN, WITH DATES. Order 24S-MS-110b:
--     "The Honorable Cynthia J. Ayers, retired on March 15, 2024. … The Governor has appointed
--     Magistrate Patricia McMath as Judge in the Marion Superior Courts. Judge McMath is prepared
--     to assume the duties of her office beginning on July 13, 2024." Order 24S-MS-62 certifies
--     Ayers as a SENIOR judge "effective March 16, 2024", which pins 2024-03-15 as her last day.
--     ▶ So her office is reused by McMath, Ayers' term closes 2024-03-15, McMath's opens
--       2024-07-13, and the gap between them is a real vacancy that a pro tem covered.
--
--  5. JAMES B OSBORN RETIRED, AND HIS SEAT IS OPEN. Order 26S-MS-343: "he will be retiring from the
--     bench October 1, 2026." Read against the Ayers precedent (retired ON a day, senior status the
--     NEXT day), 2026-10-01 is his last day and 2026-10-02 is the first empty day.
--     ▶ His office is NOT reused. It is vacated and flagged, dated 2026-10-02.
--
--  6. THE TWO OPEN SEATS HAVE APPOINTEES WHO HAVE NOT TAKEN THE BENCH. Governor Braun appointed
--     Katie Melnick and Michelle Waymire on 2026-11-24. The directory of 2026-11-30 still lists
--     both as MAGISTRATES, so neither is a judge yet. ▶ Neither is seated here. A later migration
--     seats them when a Supreme Court order gives the day they assume their duties, exactly as
--     24S-MS-110b did for McMath.
--
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- THE ARITHMETIC THIS FILE LANDS
-- ───────────────────────────────────────────────────────────────────────────────────────────────
--   offices           28 kept and repointed  +  8 created                        = 36
--   seated today      25 untouched  +  McMath  +  Gary L Miller  +  8 arrivals   = 35
--   vacant today      Osborn's seat (Court 21)                                   =  1
--   from 2027-01-01   Gary L Miller's term ends; 34 seated, 2 vacant             = 36
--
-- The 8 arrivals created here: Richard Blaiklock · Marshelle Dawkins Broadwell · Geoffrey A Gaither
-- · Ryan K Gardner · Melanie Kendrick · Tara Melton · Phillip Sheward · James Snyder.
-- Seven of the nine arrivals (all but Melton and Snyder) are named a SECOND time, as sitting
-- judges, in the retention press release of 2026-03-13. Melton and Snyder rest on the directory,
-- which is the court's own roster.
--
-- 🔴 NO TERM_START FOR THE EIGHT. Nothing publishes when they took the bench, so every one is
-- written `term_start = NULL, start_precision = 'unknown'` — the shape all 28 existing terms
-- already carry. `essentials.seat_officeholder` REFUSES a NULL term_start, so these eight are
-- plain INSERTs; they open brand-new offices, so there is no predecessor for the helper to close.
-- Do not copy a date from an aggregator: that is what made CC_0588's dates its weak half.
--
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- SOURCES (every one read 2026-12-03; all are the state's own)
-- ───────────────────────────────────────────────────────────────────────────────────────────────
--   Roster      Directory of Courts & Clerks in Indiana, PDF created 2026-11-30,
--               https://www.in.gov/dA/73fb234765/court-directory.pdf, Marion County pages 28-30.
--   Freese      Order 26S-MS-343, https://www.in.gov/courts/files/order-judge-2026-26S-MS-343.pdf
--   Ayers       Orders 24S-MS-110, 24S-MS-110b, 24S-MS-62,
--               https://www.in.gov/courts/files/order-judges-2024-24S-MS-110.pdf (and -110b, -62)
--   Vacancies   https://www.in.gov/courts/selection/marion/2602/index  and the committee's letter
--               to the Governor of 2026-09-30,
--               https://www.in.gov/courts/files/selection-marion-gov-letter-2602.pdf
--   G Miller    Press release 2026-03-13, https://www.in.gov/courts/news/2026/0313/
--   Appointees  https://events.in.gov/event/release-gov-braun-appoints-new-judges-to-marion-superior-court
--
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 🔴 PRIOR VALUES — this migration OVERWRITES every one of these. Recorded so the claim behind the
-- overwrite stays checkable (CLAUDE.md; CA_0335 cost a production clone for want of this block).
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- The 28 offices, each with the chamber and district it pointed at, and that district's label:
--
--   Alicia A Gooden      office e8530166-1f3c-4334-bb81-fdd82273fff3  chamber c50b5a04-1b3a-402e-8377-479582e63050  district 79a4e6b2-f383-495a-ac20-30d56589589b  "Marion County Superior Court Judge (Retain Gooden?)"
--   Amy M Jones          office cd6d7dea-abe6-4db9-8351-a389e31bcfdc  chamber 8b6309b4-443f-4014-9432-88b7fd992f28  district f3ddeee5-d8a0-4905-a5ca-104806865dff  "Marion County Superior Court Judge (Retain Jones?)"
--   Angela Davis         office 992275fd-a0ef-443c-8650-04b939f4140c  chamber b9dd58b9-db62-4110-b2db-f2df9f0eaf9a  district 0089b7bc-f9ce-404f-afa9-90a24d3c05dd  "Marion County Superior Court Judge (Retain Davis?)"
--   Charles F Miller     office 8a116c08-559f-4007-89ff-52099db31a65  chamber 6308131d-c9ed-44bf-b443-0e81847f7aee  district b0e9338d-c2de-47bd-a6f0-acd3eb3e5d8b  "Marion County Superior Court Judge (Retain Charles Miller?)"
--   Charnette D Garner   office 4c830762-4b06-4152-8d6b-97ffdf3b6293  chamber 385ac3ef-1212-4dfa-bdb3-771f23798f21  district 77cfb032-85a0-4e52-8a67-4cdcb20bd3ec  "Marion County Superior Court Judge (Retain Garner?)"
--   Christina R Klineman office 1d062bde-c507-46e1-9a85-86e8e8dbe41e  chamber 020ff579-344c-4a8c-a9a3-3321d47ab60f  district 5ebab72e-dbef-4c76-b9cf-003d90be977d  "Marion County Superior Court Judge (Retain Klineman?)"
--   Clark Rogers         office f7bd21c0-1648-4a24-95b8-e02a2faaff34  chamber ef6b2727-beba-4ebe-be85-b260957bb75a  district a8396685-cac1-4487-acd9-3ced6822b771  "Marion County Superior Court Judge (Retain Rogers?)"
--   Clayton Graham       office 0565a992-0782-4de4-8b4d-a8fbd5537107  chamber ead42b09-0e24-4c64-a7d0-6e65525769da  district cc4de992-1eee-4822-bcf0-9fb06ed4838e  "Marion County Superior Court Judge (Retain Graham?)"
--   Cynthia J Ayers      office 99e50710-11ff-47f8-977d-b024906f0729  chamber b23071c1-cca5-46df-ad01-b1f8c74551b9  district e3fce3e3-a4ae-4844-bd4e-a36e1ff1b0cb  "Marion County Superior Court Judge (Retain Ayers?)"
--   Cynthia L Oetjen     office 20d0f4e9-47ba-4d95-9510-c94c5d30d9f5  chamber e0ab14b4-ed24-48d4-9c2b-e48192b8b4b4  district 1536bd5d-26e0-421b-bd56-92a88493fcea  "Marion County Superior Court Judge (Retain Oetjen?)"
--   Danielle P Gaughan   office 03f3b176-4d41-4a2a-9626-995f7eb9013a  chamber 23ea144e-c107-456c-83b3-f7ac0db13f67  district 73a8aa18-9ae2-43e8-83bc-862e70eef942  "Marion County Superior Court Judge (Retain Gaughan?)"
--   David J Certo        office 0b04d470-896a-4a21-9296-4581f0680e9b  chamber 1f90f105-12f6-4db8-85f6-2fcea7330377  district 7cee5375-9cf2-40c5-8b14-e7f4b71f4079  "Marion County Superior Court Judge (Retain Certo?)"
--   Gary L Miller        office f9fbb544-2a46-46b3-b4e4-219b936a1ef3  chamber 237af8ef-570d-4ddf-ad57-7addeab8b495  district 50efa4de-ee0c-492d-853a-1bc5daf11fa5  "Marion County Superior Court Judge (Retain Gary Miller?)"
--   Helen W Marchal      office 5cda045f-f789-4f21-ba23-f511ba20be0a  chamber f5c2556e-519d-46ee-bf67-b6923f2a41c3  district c33e9741-1ffa-46d0-bd75-2598849edf48  "Marion County Superior Court Judge (Retain Helen W. Marchal?)"
--   James A Joven        office 523d1cc2-a6ac-47b5-9f68-4be42792e426  chamber 6f87e603-9151-4d37-ab98-6364894b4a61  district aad2c86a-d085-4a1f-aa5d-9b4b3c2d2cf5  "Marion County Superior Court Judge (Retain Joven?)"
--   James B Osborn       office f6df44b5-28f9-4e54-b770-cea68ffb2813  chamber a72d75dc-a117-4b66-b332-673ea76cbf04  district 0bd4a4ef-b9d7-4dd9-957a-131ef66905cf  "Marion County Superior Court Judge (Retain Osborn?)"
--   Jeffrey L Marchal    office 406f3d15-b2c1-4d46-abd7-80ded45f3096  chamber dda7bac8-533f-42b8-9655-7bfb2927efa9  district 68634b78-926a-4a28-bcf9-c6f4161f9673  "Marion County Superior Court Judge (Retain Marchal?)"
--   Jennifer Harrison    office 68768d84-0a7a-45bf-8852-4a8b050e88d6  chamber 569d03e7-371a-4a36-afe6-27b1828dfeca  district 3961fe18-4e88-413e-840b-12551b93d1ad  "Marion County Superior Court Judge (Retain Harrison?)"
--   John Chavis          office df772176-1183-4293-8ba0-689bb576c1d3  chamber 71d1f4c7-fe6f-4b53-a219-3575a3908257  district 6ddbd2ab-7b1a-441f-b778-7d603253cf2a  "Marion County Superior Court Judge (Retain Chavis?)"
--   Jose Salinas         office 5e66bfba-87ca-47c2-9450-0a8e245a5aaf  chamber 91881299-b70c-4119-98de-d69dc7730570  district b80ff06e-5a5b-494f-a1e7-fc970a67fbe5  "Marion County Superior Court Judge (Retain Salinas?)"
--   Kurt M Eisgruber     office 657a3d7e-1719-4d53-8f96-1f9a05af522c  chamber 3395ec02-10c8-4653-8fb1-1cc1142b5240  district 6c0f0fb1-2cd3-4ef8-9cd9-9789b60c8f95  "Marion County Superior Court Judge (Retain Eisgruber?)"
--   Linda E Brown        office 640562d0-b357-4bb4-9b89-d108af9ca8f4  chamber a937d510-9dc0-4121-bb79-652bfbc3155b  district 4247a214-471f-4d16-a00b-1ad95b6b662f  "Marion County Superior Court Judge (Retain Brown?)"
--   Marc Rothenberg      office 5bed57c4-b360-4525-99e9-0a4ce1a0fc82  chamber 3dd6165c-694f-4d33-9fb0-dfd750c2770f  district 8b9c2483-d018-4d02-bc1e-a8d6a9f0577d  "Marion County Superior Court Judge (Retain Rothenberg?)"
--   Marie L Kern         office 0eeb5db1-641c-49e7-a027-cfe596eeaa20  chamber ba809f56-7f4f-451d-8a15-0e383229d9ad  district 631e5c98-252f-4809-a76b-eb6b74b623f5  "Marion County Superior Court Judge (Retain Kern?)"
--   Patrick J Dietrick   office 43dc0375-b5cf-4176-9003-e7fbb93c5792  chamber 7dea0f12-d53b-4a55-97d2-fc1e69128ab0  district 12122b09-be59-4aaf-b425-691cd42742e9  "Marion County Superior Court Judge (Retain Dietrick?)"
--   Stephen R Creason    office 68b46ec8-bff2-4db1-8c2e-1282ad1c8750  chamber 63929e0b-65dd-45cf-bd79-a88991855aee  district 54718529-1de7-4104-8b4c-6e2efbf9477c  "Marion County Superior Court Judge (Retain Creason?)"
--   Timothy Oakes        office a8328324-a7b9-4275-a5fc-6f40ad9dbf1b  chamber 71a17c1d-2ca2-4923-b203-596daf0f8a25  district bc4cda58-b214-453a-b0b2-bf7af8a69489  "Marion County Superior Court Judge (Retain Oakes?)"
--   William Nelson       office 39a9523b-97a5-41f7-b37c-225b7586ed6a  chamber 929afcb5-f38c-48b7-93c4-8740fa598e87  district ca2a05d3-c78b-4975-815a-3d7548ff04f5  "Marion County Superior Court Judge (Retain Nelson?)"
--
-- Other prior values overwritten:
--   essentials.chambers.official_count          0    on c50b5a04-… (the survivor)  ->  36
--   essentials.districts.label                  as printed above, on 79a4e6b2-…    ->  'Marion County Superior Court'
--   essentials.districts.subtype                ''   on 79a4e6b2-…                 ->  'Superior'
--   essentials.offices.description  (all 28, identical) was:
--     'This District or Circuit Court Judge is responsible for adjudicating cases at the trial-level.
--      Judges in this position are seeking to retain their current seat.'
--   essentials.office_terms for Cynthia J Ayers  term f1 below: term_end NULL, how_ended NULL
--   essentials.office_terms for Gary L Miller                 : term_end NULL, how_ended NULL
--   essentials.office_terms for James B Osborn                : term_end NULL, how_ended NULL
--   essentials.offices.is_vacant / vacant_since : false / NULL on all 28  ->  true / 2026-10-02 on
--     Osborn's office only; the other 27 keep false.
--
-- 🔴 NOT TOUCHED, ON PURPOSE. `essentials.politicians.office_id` is a deprecated snapshot with no
-- foreign key (ADR 0002). It already points Ayers at the office she left in 2024 and Osborn at the
-- one he left in October; this migration neither worsens nor repairs that, and repairing it is a
-- separate decision about 28 rows. `politicians.is_active` is likewise left alone: Ayers and Osborn
-- are both senior judges, which is a live role, and archiving a person is a person-level ruling.
--
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- WHAT THIS DOES NOT CHANGE, AND WHY
-- ───────────────────────────────────────────────────────────────────────────────────────────────
--   districts.geo_id '18097' / mtfcc 'G4020'  — correct already, and identical to the Circuit
--     Court's district. `geofence_boundaries` holds a non-G4000 row for 18097, so
--     `buildStatewideQuery` routes these seats through the SPATIAL join against Marion County's
--     own polygon rather than the statewide branch. That is right: these judges are chosen by the
--     whole county and nobody outside it.
--   districts.retention = true — left as it is. Nothing in backend/src reads the column, and the
--     reading that makes it true ("the seats in this district face retention") is still true. The
--     per-judge QUESTION was never in this flag; it was in the label, which this file rewrites.
--   offices.faces_retention_vote = true, is_appointed_position = true, partisan_type 'nonpartisan',
--     normalized_position_name 'State Trial Court Judge - Retention' — all already correct.
--
-- Author: Chris Cantrell (CC_).  Slot CC_0589 reserved via `steward slot CC`.
-- Lease:  county:18097, taken 2026-12-03.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════

BEGIN;

-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 0. REFUSE TO RUN AGAINST A SHAPE THIS FILE WAS NOT WRITTEN FOR
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- Everything below is keyed on ids measured on 2026-12-03. If another session has already moved
-- this court, these assertions stop the file before it writes a single row.
DO $$
DECLARE
  v_offices   int;
  v_chambers  int;
  v_districts int;
  v_seated    int;
BEGIN
  SELECT count(*), count(DISTINCT o.chamber_id), count(DISTINCT o.district_id)
    INTO v_offices, v_chambers, v_districts
    FROM essentials.offices o
    JOIN essentials.chambers c   ON c.id = o.chamber_id
    JOIN essentials.governments g ON g.id = c.government_id
   WHERE g.geo_id = '18097' AND c.name = 'Superior Court Judge';

  IF v_offices <> 28 OR v_chambers <> 28 OR v_districts <> 28 THEN
    RAISE EXCEPTION 'CC_0589 precondition: expected 28 offices on 28 chambers and 28 districts, '
                    'found % / % / %. The court has been reshaped since 2026-12-03; re-measure '
                    'before running this.', v_offices, v_chambers, v_districts;
  END IF;

  -- The four offices this file treats individually must still be the ones it names.
  IF NOT EXISTS (SELECT 1 FROM essentials.office_terms t
                  WHERE t.office_id = '99e50710-11ff-47f8-977d-b024906f0729'
                    AND t.politician_id = '7099bd15-6cff-4ba6-bbd2-103b0de9999b'
                    AND t.term_end IS NULL) THEN
    RAISE EXCEPTION 'CC_0589 precondition: Cynthia J Ayers no longer holds an open term on office '
                    '99e50710-11ff-47f8-977d-b024906f0729.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM essentials.office_terms t
                  WHERE t.office_id = 'f6df44b5-28f9-4e54-b770-cea68ffb2813'
                    AND t.politician_id = '97dcefd9-51be-4864-9000-8a7876628f72'
                    AND t.term_end IS NULL) THEN
    RAISE EXCEPTION 'CC_0589 precondition: James B Osborn no longer holds an open term on office '
                    'f6df44b5-28f9-4e54-b770-cea68ffb2813.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM essentials.office_terms t
                  WHERE t.office_id = 'f9fbb544-2a46-46b3-b4e4-219b936a1ef3'
                    AND t.politician_id = '155997ba-ae40-496c-9edc-b784ccf8c5d4'
                    AND t.term_end IS NULL) THEN
    RAISE EXCEPTION 'CC_0589 precondition: Gary L Miller no longer holds an open term on office '
                    'f9fbb544-2a46-46b3-b4e4-219b936a1ef3.';
  END IF;

  SELECT count(t.politician_id) INTO v_seated
    FROM essentials.offices o
    JOIN essentials.chambers c    ON c.id = o.chamber_id
    JOIN essentials.governments g ON g.id = c.government_id
    JOIN essentials.office_terms t ON t.office_id = o.id AND t.term_end IS NULL
   WHERE g.geo_id = '18097' AND c.name = 'Superior Court Judge';
  IF v_seated <> 28 THEN
    RAISE EXCEPTION 'CC_0589 precondition: expected 28 seated judges, found %.', v_seated;
  END IF;

  RAISE NOTICE 'CC_0589 precondition OK: 28 offices, 28 chambers, 28 districts, 28 seated.';
END $$;

-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 1. THE NINE ARRIVALS AS PEOPLE
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 🔴 The duplicate-person guard keys on (first_name, last_name) and therefore cannot see an
-- identical full_name split differently, nor an archived row. Swept 2026-12-03 on BOTH shapes —
-- surname alone, and the full name — including `is_active = false` rows. No collision: the only
-- hits were unrelated people (Dawn/Delys/Nikki/Will/Marc/Steve/Matthew/Rodney/David/Pat/John
-- Snyder, Gerald/Eddie/Lynn Melton, Johnny/Mark/Kyle/Rick/Kevin/Fred/Debra/Lisa Gardner,
-- Dar'shun Kendrick, two CAL-ACCESS committee rows named GAITHER). None is a Marion judge.
--
-- NAMES. House style is `First M Last` with no period after the initial, matching the 28 rows
-- already here (`Charles F Miller`, `Alicia A Gooden`). The directory misprints two of these —
-- `Patiricia McMath` and `Hon. Marc T. Rothenberg. Judge` — so names are taken from whichever
-- state document spells them consistently; McMath's comes from Supreme Court order 24S-MS-110b
-- and the retention press release, which agree on `Patricia McMath`.
INSERT INTO essentials.politicians (id, full_name, first_name, middle_initial, last_name, is_active, source)
VALUES
  ('b1a1c0de-0589-4000-9000-000000000001', 'Patricia McMath',            'Patricia',         NULL, 'McMath',    true,
   'Indiana Supreme Court order 24S-MS-110b, https://www.in.gov/courts/files/order-judges-2024-24S-MS-110b.pdf ("The Governor has appointed Magistrate Patricia McMath as Judge in the Marion Superior Courts. Judge McMath is prepared to assume the duties of her office beginning on July 13, 2024."), corroborated by the Marion County Judicial Selection Committee press release of 2026-03-13, https://www.in.gov/courts/news/2026/0313/ ("Judge Patricia McMath"); read 2026-12-03 (CC_0589)'),
  ('b1a1c0de-0589-4000-9000-000000000002', 'Richard Blaiklock',          'Richard',          NULL, 'Blaiklock', true,
   'Directory of Courts & Clerks in Indiana, PDF created 2026-11-30, https://www.in.gov/dA/73fb234765/court-directory.pdf, Marion County, Superior Court - Civil Division: "Hon. Richard Blaiklock, Judge"; corroborated by the retention press release of 2026-03-13 ("Judge A. Richard Blaiklock") and by Justice Molter''s letter of 2026-11-25 naming him Chief Judge, https://www.in.gov/courts/files/2026-1125-marion-chief-judge-selection.pdf; read 2026-12-03 (CC_0589)'),
  ('b1a1c0de-0589-4000-9000-000000000003', 'Marshelle Dawkins Broadwell','Marshelle Dawkins',NULL, 'Broadwell', true,
   'Directory of Courts & Clerks in Indiana, PDF created 2026-11-30, https://www.in.gov/dA/73fb234765/court-directory.pdf, Marion County, Superior Court - Criminal Division: "Hon. Marshelle Dawkins Broadwell, Judge"; corroborated by the retention press release of 2026-03-13 ("Judge Marshelle Broadwell"); read 2026-12-03 (CC_0589)'),
  ('b1a1c0de-0589-4000-9000-000000000004', 'Geoffrey A Gaither',         'Geoffrey',         'A',  'Gaither',   true,
   'Directory of Courts & Clerks in Indiana, PDF created 2026-11-30, https://www.in.gov/dA/73fb234765/court-directory.pdf, Marion County, Superior Court - Criminal Division: "Hon. Geoffrey A. Gaither, Judge"; corroborated by the retention press release of 2026-03-13 ("Judge Geoffrey Gaither"); read 2026-12-03 (CC_0589)'),
  ('b1a1c0de-0589-4000-9000-000000000005', 'Ryan K Gardner',             'Ryan',             'K',  'Gardner',   true,
   'Directory of Courts & Clerks in Indiana, PDF created 2026-11-30, https://www.in.gov/dA/73fb234765/court-directory.pdf, Marion County, Family Law Division: "Hon. Ryan K. Gardner, Judge"; corroborated by the retention press release of 2026-03-13 ("Judge Ryan Gardner"); read 2026-12-03 (CC_0589)'),
  ('b1a1c0de-0589-4000-9000-000000000006', 'Melanie Kendrick',           'Melanie',          NULL, 'Kendrick',  true,
   'Directory of Courts & Clerks in Indiana, PDF created 2026-11-30, https://www.in.gov/dA/73fb234765/court-directory.pdf, Marion County, Family Law Division: "Hon. Melanie Kendrick, Judge"; corroborated by the retention press release of 2026-03-13 ("Judge Melanie Kendrick"); read 2026-12-03 (CC_0589)'),
  ('b1a1c0de-0589-4000-9000-000000000007', 'Tara Melton',                'Tara',             NULL, 'Melton',    true,
   'Directory of Courts & Clerks in Indiana, PDF created 2026-11-30, https://www.in.gov/dA/73fb234765/court-directory.pdf, Marion County, Family Law Division: "Hon. Tara Melton, Judge". ⚠ Single source: she is not in the 2026 retention class, so the 2026-03-13 press release does not name her; read 2026-12-03 (CC_0589)'),
  ('b1a1c0de-0589-4000-9000-000000000008', 'Phillip Sheward',            'Phillip',          NULL, 'Sheward',   true,
   'Directory of Courts & Clerks in Indiana, PDF created 2026-11-30, https://www.in.gov/dA/73fb234765/court-directory.pdf, Marion County, Family Law Division: "Hon. Phillip Sheward, Judge"; corroborated by the retention press release of 2026-03-13 ("Judge Phillip Sheward"); read 2026-12-03 (CC_0589)'),
  ('b1a1c0de-0589-4000-9000-000000000009', 'James Snyder',               'James',            NULL, 'Snyder',    true,
   'Directory of Courts & Clerks in Indiana, PDF created 2026-11-30, https://www.in.gov/dA/73fb234765/court-directory.pdf, Marion County, Superior Court - Criminal Division: "Hon. James Snyder, Judge". ⚠ Single source: he is not in the 2026 retention class, so the 2026-03-13 press release does not name him; read 2026-12-03 (CC_0589)')
ON CONFLICT (id) DO NOTHING;

-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 2. THE PLAN TABLE — both sides of every seating
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 🔴 Scoped to EVERY politician whose office_terms rows this migration writes: the nine arriving
-- AND the three whose terms this file closes or dates. A plan that named only the newcomers would
-- switch the incumbency guard off for the predecessors and look identical.
CREATE TEMP TABLE marion_superior_plan ON COMMIT DROP AS
SELECT * FROM (VALUES
  ('b1a1c0de-0589-4000-9000-000000000001'::uuid, 'Patricia McMath'),
  ('b1a1c0de-0589-4000-9000-000000000002'::uuid, 'Richard Blaiklock'),
  ('b1a1c0de-0589-4000-9000-000000000003'::uuid, 'Marshelle Dawkins Broadwell'),
  ('b1a1c0de-0589-4000-9000-000000000004'::uuid, 'Geoffrey A Gaither'),
  ('b1a1c0de-0589-4000-9000-000000000005'::uuid, 'Ryan K Gardner'),
  ('b1a1c0de-0589-4000-9000-000000000006'::uuid, 'Melanie Kendrick'),
  ('b1a1c0de-0589-4000-9000-000000000007'::uuid, 'Tara Melton'),
  ('b1a1c0de-0589-4000-9000-000000000008'::uuid, 'Phillip Sheward'),
  ('b1a1c0de-0589-4000-9000-000000000009'::uuid, 'James Snyder'),
  ('7099bd15-6cff-4ba6-bbd2-103b0de9999b'::uuid, 'Cynthia J Ayers (term closed)'),
  ('97dcefd9-51be-4864-9000-8a7876628f72'::uuid, 'James B Osborn (seat vacated)'),
  ('155997ba-ae40-496c-9edc-b784ccf8c5d4'::uuid, 'Gary L Miller (term dated)')
) AS t(politician_id, who);

-- ▼▼ BLOCK A — incumbency guard, before the first write to essentials.office_terms ▼▼

-- @incumbency-decision: gated — this file closes three terms (Ayers 2024-03-15, Osborn 2026-10-01,
-- Gary L Miller 2026-12-31) and opens nine, so it restates who held a Marion Superior seat on every
-- election day those spans now fail to cover.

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
   AND rc.politician_id IN (SELECT politician_id FROM marion_superior_plan);

-- ▲▲ END OF BLOCK A ▲▲

-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 3. ONE DISTRICT — the court's county-wide geography, no longer a ballot question
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 79a4e6b2-… survives because it belongs to a judge who is still seated and is not touched again
-- by this file; a survivor taken from a departing judge's row would have been a needless trap.
UPDATE essentials.districts
   SET label   = 'Marion County Superior Court',
       subtype = 'Superior'
 WHERE id = '79a4e6b2-f383-495a-ac20-30d56589589b';

-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 4. ONE CHAMBER — and it states its own size
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- `official_count = 0` means "nobody set this", not "this body has no members"
-- (backend/scripts/check-body-completeness.mjs). 36 is statutory (IC 33-33-49-6) and is what this
-- file lands, so CHAMBER_SIZE_MISMATCH can see the court from here on.
UPDATE essentials.chambers
   SET official_count = 36
 WHERE id = 'c50b5a04-1b3a-402e-8377-479582e63050';

-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 5. REPOINT ALL 28 OFFICES, AND SAY WHAT THE SEAT ACTUALLY IS
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 🔴 Repoint BEFORE deleting: `districts` and `chambers.government_id` are two of the three places
-- with no inbound foreign key, so nothing would have stopped the delete.
-- The old description described the BALLOT QUESTION ("seeking to retain their current seat"). The
-- new one describes the seat's real powers and how it is filled.
UPDATE essentials.offices o
   SET chamber_id  = 'c50b5a04-1b3a-402e-8377-479582e63050',
       district_id = '79a4e6b2-f383-495a-ac20-30d56589589b',
       description = 'A judge of the Marion County Superior Court hears civil, criminal, family-law '
                     'and probate cases at the trial level for the whole of Marion County. The court '
                     'has 36 judges, who divide into Civil, Criminal and Family Law divisions. A judge '
                     'is appointed by the Governor from nominees put forward by the Marion County '
                     'Judicial Selection Committee, and then stands before county voters at a '
                     'retention election, where the only question is whether the judge stays in office.'
  FROM essentials.chambers c
  JOIN essentials.governments g ON g.id = c.government_id
 WHERE c.id = o.chamber_id
   AND g.geo_id = '18097'
   AND c.name = 'Superior Court Judge';

-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 6. EIGHT NEW SEATS
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- Same shape as the 28, which is already the shape the plan asks for.
INSERT INTO essentials.offices
  (id, chamber_id, district_id, title, representing_state, description, seats,
   normalized_position_name, partisan_type, is_appointed_position, is_vacant, faces_retention_vote)
SELECT v.id,
       'c50b5a04-1b3a-402e-8377-479582e63050',
       '79a4e6b2-f383-495a-ac20-30d56589589b',
       'Superior Court Judge',
       'IN',
       (SELECT description FROM essentials.offices
         WHERE id = 'e8530166-1f3c-4334-bb81-fdd82273fff3'),
       1,
       'State Trial Court Judge - Retention',
       'nonpartisan',
       true,
       false,
       true
  FROM (VALUES
    ('0ff1ce00-0589-4000-9000-000000000002'::uuid),
    ('0ff1ce00-0589-4000-9000-000000000003'::uuid),
    ('0ff1ce00-0589-4000-9000-000000000004'::uuid),
    ('0ff1ce00-0589-4000-9000-000000000005'::uuid),
    ('0ff1ce00-0589-4000-9000-000000000006'::uuid),
    ('0ff1ce00-0589-4000-9000-000000000007'::uuid),
    ('0ff1ce00-0589-4000-9000-000000000008'::uuid),
    ('0ff1ce00-0589-4000-9000-000000000009'::uuid)
  ) AS v(id)
ON CONFLICT (id) DO NOTHING;

-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 7. THE THREE DATED MOVES
-- ───────────────────────────────────────────────────────────────────────────────────────────────

-- 7a. Cynthia J Ayers -> Patricia McMath, on the office Ayers held (Marion Superior Court 4).
--     Her term is closed EXPLICITLY at her last day, not at McMath's start minus one: the four
--     months between them were a real vacancy, covered by Senior Judge Shaheed as Judge Pro
--     Tempore (orders 24S-MS-110 and 24S-MS-110b). Letting seat_officeholder close it would have
--     asserted Ayers sat until 2024-07-12, which is false.
UPDATE essentials.office_terms
   SET term_end  = DATE '2024-03-15',
       how_ended = 'retired',
       source    = source || ' | closed by CC_0589: Indiana Supreme Court order 24S-MS-110b, '
                   'https://www.in.gov/courts/files/order-judges-2024-24S-MS-110b.pdf — "The '
                   'Honorable Cynthia J. Ayers, retired on March 15, 2024."; order 24S-MS-62 '
                   'certifies her as a Senior Judge "effective March 16, 2024", which pins '
                   '2024-03-15 as her last day on the bench'
 WHERE office_id     = '99e50710-11ff-47f8-977d-b024906f0729'
   AND politician_id = '7099bd15-6cff-4ba6-bbd2-103b0de9999b'
   AND term_end IS NULL;

SELECT essentials.seat_officeholder(
  '99e50710-11ff-47f8-977d-b024906f0729'::uuid,
  'b1a1c0de-0589-4000-9000-000000000001'::uuid,
  DATE '2024-07-13',
  'Indiana Supreme Court order 24S-MS-110b, https://www.in.gov/courts/files/order-judges-2024-24S-MS-110b.pdf: "Judge McMath is prepared to assume the duties of her office beginning on July 13, 2024" and "Senior Judge Shaheed''s appointment as Judge Pro Tempore in Marion Superior Court 4 will end at the end of the day on July 12, 2024, and Judge McMath will assume the duties of her office"; read 2026-12-03 (CC_0589)',
  'appointed',
  'day'
);

-- 7b. James B Osborn retired; the seat is open and a pro tem covers it.
--     🔴 The date is the FIRST EMPTY DAY. Order 26S-MS-343 says "he will be retiring from the bench
--     October 1, 2026". The Ayers precedent fixes how to read that phrasing: she "retired on March
--     15, 2024" and was a senior judge from March 16, so the named day is the LAST DAY SERVED.
--     Osborn's last day is therefore 2026-10-01 and the seat is empty from 2026-10-02.
--     vacate_office sets is_vacant and vacant_since itself and closes the term at as_of - 1.
SELECT essentials.vacate_office(
  'f6df44b5-28f9-4e54-b770-cea68ffb2813'::uuid,
  DATE '2026-10-02',
  'Indiana Supreme Court order 26S-MS-343, https://www.in.gov/courts/files/order-judge-2026-26S-MS-343.pdf: "The Honorable James B. Osborn, Judge of the Marion Superior Court, has notified this Court that he will be retiring from the bench October 1, 2026." The successor, Katie Melnick or Michelle Waymire, was appointed 2026-11-24 but is still listed as a Magistrate in the court directory of 2026-11-30, so nobody is seated here yet; read 2026-12-03 (CC_0589)',
  'retired'
);

-- 7c. Gary L Miller sits until his term expires. He is NOT replaced here.
--     🔴 The plan had him off the bench because the 2026-11-30 directory omits him. The court's own
--     press release of 2026-03-13 is explicit that he stays: "By statute, he may complete his
--     current term, which ends on December 31, 2026, but he is ineligible to be retained and will
--     not be on the November ballot." A roster that omits a name is not a date; this is one.
--     The seat falls vacant by date containment on 2027-01-01. `is_vacant` is deliberately NOT set:
--     he holds the seat today, and a flag set early would publish a sitting judge's seat as empty.
UPDATE essentials.office_terms
   SET term_end  = DATE '2026-12-31',
       how_ended = 'term_expired',
       source    = source || ' | dated by CC_0589: Marion County Judicial Selection Committee press '
                   'release of 2026-03-13, https://www.in.gov/courts/news/2026/0313/ — "The '
                   'committee voted that Judge Gary Miller is not suitable to serve another term. '
                   'By statute, he may complete his current term, which ends on December 31, 2026, '
                   'but he is ineligible to be retained and will not be on the November ballot."'
 WHERE office_id     = 'f9fbb544-2a46-46b3-b4e4-219b936a1ef3'
   AND politician_id = '155997ba-ae40-496c-9edc-b784ccf8c5d4'
   AND term_end IS NULL;

-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 8. SEAT THE EIGHT ARRIVALS
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 🔴 Plain INSERTs, not seat_officeholder: the helper REFUSES a NULL term_start, and nothing
-- publishes when these eight took the bench. Each office was created empty three steps ago, so
-- there is no predecessor term for the helper to close. `start_precision = 'unknown'` is the shape
-- all 28 existing Marion Superior terms already carry.
INSERT INTO essentials.office_terms
  (office_id, politician_id, term_start, start_precision, how_started, source)
VALUES
  ('0ff1ce00-0589-4000-9000-000000000002', 'b1a1c0de-0589-4000-9000-000000000002', NULL, 'unknown', 'appointed',
   'Directory of Courts & Clerks in Indiana, PDF created 2026-11-30, https://www.in.gov/dA/73fb234765/court-directory.pdf, Marion County, Superior Court - Civil Division: "Hon. Richard Blaiklock, Judge". No source publishes the day he took the bench; read 2026-12-03 (CC_0589)'),
  ('0ff1ce00-0589-4000-9000-000000000003', 'b1a1c0de-0589-4000-9000-000000000003', NULL, 'unknown', 'appointed',
   'Directory of Courts & Clerks in Indiana, PDF created 2026-11-30, https://www.in.gov/dA/73fb234765/court-directory.pdf, Marion County, Superior Court - Criminal Division: "Hon. Marshelle Dawkins Broadwell, Judge". No source publishes the day she took the bench; read 2026-12-03 (CC_0589)'),
  ('0ff1ce00-0589-4000-9000-000000000004', 'b1a1c0de-0589-4000-9000-000000000004', NULL, 'unknown', 'appointed',
   'Directory of Courts & Clerks in Indiana, PDF created 2026-11-30, https://www.in.gov/dA/73fb234765/court-directory.pdf, Marion County, Superior Court - Criminal Division: "Hon. Geoffrey A. Gaither, Judge". No source publishes the day he took the bench; read 2026-12-03 (CC_0589)'),
  ('0ff1ce00-0589-4000-9000-000000000005', 'b1a1c0de-0589-4000-9000-000000000005', NULL, 'unknown', 'appointed',
   'Directory of Courts & Clerks in Indiana, PDF created 2026-11-30, https://www.in.gov/dA/73fb234765/court-directory.pdf, Marion County, Family Law Division: "Hon. Ryan K. Gardner, Judge". No source publishes the day he took the bench; read 2026-12-03 (CC_0589)'),
  ('0ff1ce00-0589-4000-9000-000000000006', 'b1a1c0de-0589-4000-9000-000000000006', NULL, 'unknown', 'appointed',
   'Directory of Courts & Clerks in Indiana, PDF created 2026-11-30, https://www.in.gov/dA/73fb234765/court-directory.pdf, Marion County, Family Law Division: "Hon. Melanie Kendrick, Judge". No source publishes the day she took the bench; read 2026-12-03 (CC_0589)'),
  ('0ff1ce00-0589-4000-9000-000000000007', 'b1a1c0de-0589-4000-9000-000000000007', NULL, 'unknown', 'appointed',
   'Directory of Courts & Clerks in Indiana, PDF created 2026-11-30, https://www.in.gov/dA/73fb234765/court-directory.pdf, Marion County, Family Law Division: "Hon. Tara Melton, Judge". No source publishes the day she took the bench; read 2026-12-03 (CC_0589)'),
  ('0ff1ce00-0589-4000-9000-000000000008', 'b1a1c0de-0589-4000-9000-000000000008', NULL, 'unknown', 'appointed',
   'Directory of Courts & Clerks in Indiana, PDF created 2026-11-30, https://www.in.gov/dA/73fb234765/court-directory.pdf, Marion County, Family Law Division: "Hon. Phillip Sheward, Judge". No source publishes the day he took the bench; read 2026-12-03 (CC_0589)'),
  ('0ff1ce00-0589-4000-9000-000000000009', 'b1a1c0de-0589-4000-9000-000000000009', NULL, 'unknown', 'appointed',
   'Directory of Courts & Clerks in Indiana, PDF created 2026-11-30, https://www.in.gov/dA/73fb234765/court-directory.pdf, Marion County, Superior Court - Criminal Division: "Hon. James Snyder, Judge". No source publishes the day he took the bench; read 2026-12-03 (CC_0589)');

-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 9. DELETE THE 27 ORPHANED CHAMBERS AND THE 27 ORPHANED DISTRICTS
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 🔴 Only rows nothing points at. The WHERE clause is the gate: a district or chamber still carrying
-- an office survives, so a repoint that silently failed in step 5 leaves the delete a no-op instead
-- of destroying a live row.
DELETE FROM essentials.districts d
 WHERE d.ocd_id = 'ocd-division/country:us/state:in/county:marion'
   AND d.label LIKE 'Marion County Superior Court Judge (Retain%'
   AND NOT EXISTS (SELECT 1 FROM essentials.offices o WHERE o.district_id = d.id);

DELETE FROM essentials.chambers c
 USING essentials.governments g
 WHERE g.id = c.government_id
   AND g.geo_id = '18097'
   AND c.name = 'Superior Court Judge'
   AND c.id <> 'c50b5a04-1b3a-402e-8377-479582e63050'
   AND NOT EXISTS (SELECT 1 FROM essentials.offices o WHERE o.chamber_id = c.id);

-- ▼▼ BLOCK B — incumbency guard, after the last write to essentials.office_terms ▼▼

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM marion_superior_plan;
  SELECT count(DISTINCT politician_id), count(*) INTO v_people, v_scoped FROM incumbency_before;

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

-- ▲▲ END OF BLOCK B ▲▲

-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 10. POST-VERIFY — gate on the END STATE, and on the DELTA this file creates
-- ───────────────────────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  v_offices    int;
  v_chambers   int;
  v_districts  int;
  v_seated     int;
  v_flagged    text;
  v_retain     int;
  v_orphan_ch  int;
  v_orphan_di  int;
  v_label      text;
  v_count      bigint;
  v_drift      int;
BEGIN
  -- 🔴 count(DISTINCT o.id), NOT count(*). This LEFT JOIN can emit more than one row per office —
  -- two overlapping current terms would do it — and under count(*) that fans out into a court which
  -- reports 36 offices while holding 35. A control caught exactly that while this gate was being
  -- written, which is the whole reason the controls exist.
  -- 🔴 And count the OFFICE THAT HAS A HOLDER, not the row: a vacancy is a row with a NULL
  -- politician_id, so a count of rows passes vacuously on an entirely empty court.
  SELECT count(DISTINCT o.id),
         count(DISTINCT o.chamber_id),
         count(DISTINCT o.district_id),
         count(DISTINCT o.id) FILTER (WHERE t.politician_id IS NOT NULL)
    INTO v_offices, v_chambers, v_districts, v_seated
    FROM essentials.offices o
    JOIN essentials.chambers c    ON c.id = o.chamber_id
    JOIN essentials.governments g ON g.id = c.government_id
    LEFT JOIN essentials.office_terms t
           ON t.office_id = o.id
          AND (t.term_start IS NULL OR t.term_start <= CURRENT_DATE)
          AND (t.term_end   IS NULL OR t.term_end   >= CURRENT_DATE)
   WHERE g.geo_id = '18097' AND c.name = 'Superior Court Judge';

  IF v_offices <> 36 THEN
    RAISE EXCEPTION 'post-verify: expected 36 Marion Superior offices, found %.', v_offices;
  END IF;
  IF v_chambers <> 1 OR v_districts <> 1 THEN
    RAISE EXCEPTION 'post-verify: expected 1 chamber and 1 district, found % and %.', v_chambers, v_districts;
  END IF;
  IF v_seated <> 35 THEN
    RAISE EXCEPTION 'post-verify: expected 35 judges seated today (34 in the 2026-11-30 directory, '
                    'plus Gary L Miller who serves to 2026-12-31), found %.', v_seated;
  END IF;

  -- ⚠ The DISTINCT counts above are blind to one seat held by two people at once, and there is
  -- deliberately no gate for it here: `essentials.office_terms` carries an exclusion constraint,
  -- `office_terms_no_overlap EXCLUDE USING gist (office_id WITH =, daterange(term_start, term_end,
  -- '[]') WITH &&)`, so the database refuses the second term before any assertion runs. A control
  -- that tried to create the case was rejected at INSERT, which is how this was established — and a
  -- gate no control can reach is untested code pretending to be a safety net.
  -- ▶ It also means the fan-out this block guards against cannot actually occur today; the DISTINCT
  --   stays because it costs nothing and does not depend on a constraint remaining in place.

  -- 🔴 A COUNT OF FLAGGED OFFICES IS NOT A CLAIM ABOUT WHICH OFFICE. "Exactly one is vacant" is
  -- satisfied just as well by flagging a sitting judge's seat and clearing Osborn's, which would
  -- publish a working judge as gone. Assert the SET.
  SELECT string_agg(o.id::text, ', ' ORDER BY o.id::text) INTO v_flagged
    FROM essentials.offices o
    JOIN essentials.chambers c    ON c.id = o.chamber_id
    JOIN essentials.governments g ON g.id = c.government_id
   WHERE g.geo_id = '18097' AND c.name = 'Superior Court Judge' AND o.is_vacant;
  IF v_flagged IS DISTINCT FROM 'f6df44b5-28f9-4e54-b770-cea68ffb2813' THEN
    RAISE EXCEPTION 'post-verify: the offices flagged vacant are [%], but the only empty seat is '
                    'Osborn''s, f6df44b5-28f9-4e54-b770-cea68ffb2813.', coalesce(v_flagged, 'none');
  END IF;

  -- No office may still be reachable through a retention-question district.
  SELECT count(*) INTO v_retain
    FROM essentials.offices o
    JOIN essentials.districts d ON d.id = o.district_id
   WHERE d.label LIKE 'Marion County Superior Court Judge (Retain%';
  IF v_retain <> 0 THEN
    RAISE EXCEPTION 'post-verify: % office(s) still point at a "(Retain …?)" district.', v_retain;
  END IF;

  -- And the pseudo-rows themselves are gone.
  SELECT count(*) INTO v_orphan_di
    FROM essentials.districts d
   WHERE d.label LIKE 'Marion County Superior Court Judge (Retain%';
  IF v_orphan_di <> 0 THEN
    RAISE EXCEPTION 'post-verify: % retention-question district(s) survive.', v_orphan_di;
  END IF;

  SELECT count(*) INTO v_orphan_ch
    FROM essentials.chambers c
    JOIN essentials.governments g ON g.id = c.government_id
   WHERE g.geo_id = '18097' AND c.name = 'Superior Court Judge';
  IF v_orphan_ch <> 1 THEN
    RAISE EXCEPTION 'post-verify: expected 1 Marion Superior chamber to survive, found %.', v_orphan_ch;
  END IF;

  SELECT d.label INTO v_label FROM essentials.districts d
   WHERE d.id = '79a4e6b2-f383-495a-ac20-30d56589589b';
  IF v_label IS DISTINCT FROM 'Marion County Superior Court' THEN
    RAISE EXCEPTION 'post-verify: the surviving district is labelled %, not "Marion County Superior Court".', v_label;
  END IF;

  SELECT c.official_count INTO v_count FROM essentials.chambers c
   WHERE c.id = 'c50b5a04-1b3a-402e-8377-479582e63050';
  IF v_count IS DISTINCT FROM 36 THEN
    RAISE EXCEPTION 'post-verify: chambers.official_count is %, not 36.', v_count;
  END IF;

  -- 🔴 The three dated moves, asserted on the DISCRIMINATING FIELD. A count of matching rows is not
  -- a claim about WHICH row, so each of these names the person and the date together.
  IF NOT EXISTS (SELECT 1 FROM essentials.office_terms t
                  WHERE t.office_id = '99e50710-11ff-47f8-977d-b024906f0729'
                    AND t.politician_id = '7099bd15-6cff-4ba6-bbd2-103b0de9999b'
                    AND t.term_end = DATE '2024-03-15' AND t.how_ended = 'retired') THEN
    RAISE EXCEPTION 'post-verify: Ayers'' term did not close at 2024-03-15 as retired.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM essentials.office_terms t
                  WHERE t.office_id = '99e50710-11ff-47f8-977d-b024906f0729'
                    AND t.politician_id = 'b1a1c0de-0589-4000-9000-000000000001'
                    AND t.term_start = DATE '2024-07-13' AND t.term_end IS NULL) THEN
    RAISE EXCEPTION 'post-verify: McMath is not seated from 2024-07-13 on Ayers'' office.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM essentials.office_terms t
                  WHERE t.office_id = 'f6df44b5-28f9-4e54-b770-cea68ffb2813'
                    AND t.politician_id = '97dcefd9-51be-4864-9000-8a7876628f72'
                    AND t.term_end = DATE '2026-10-01' AND t.how_ended = 'retired') THEN
    RAISE EXCEPTION 'post-verify: Osborn''s term did not close at 2026-10-01 as retired.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM essentials.offices o
                  WHERE o.id = 'f6df44b5-28f9-4e54-b770-cea68ffb2813'
                    AND o.is_vacant AND o.vacant_since::date = DATE '2026-10-02') THEN
    RAISE EXCEPTION 'post-verify: Osborn''s office is not flagged vacant from 2026-10-02.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM essentials.office_terms t
                  WHERE t.office_id = 'f9fbb544-2a46-46b3-b4e4-219b936a1ef3'
                    AND t.politician_id = '155997ba-ae40-496c-9edc-b784ccf8c5d4'
                    AND t.term_end = DATE '2026-12-31' AND t.how_ended = 'term_expired') THEN
    RAISE EXCEPTION 'post-verify: Gary L Miller''s term does not end 2026-12-31 as term_expired.';
  END IF;
  IF EXISTS (SELECT 1 FROM essentials.offices o
              WHERE o.id = 'f9fbb544-2a46-46b3-b4e4-219b936a1ef3' AND o.is_vacant) THEN
    RAISE EXCEPTION 'post-verify: Gary L Miller''s office is flagged vacant, but he holds it until 2026-12-31.';
  END IF;

  -- ⚠ `seat_officeholder` does NOT clear is_vacant, so a seat that is both held and flagged is the
  -- classic outcome here. There is deliberately no separate gate for it: the flagged SET is pinned
  -- to Osborn's office alone and `v_seated` is pinned to 35, so an office that was both would have
  -- to be Osborn's, and then v_seated would read 36. A third gate over the same fault would only
  -- hide which one of them is doing the work.

  -- 🔴 Drift is a DELTA, and only the UNFLAGGED bucket is the 238 baseline. Eight offices were
  -- created here and eight terms written, so this file must add nothing to it. Gating on the whole
  -- number would make this migration unmergeable for other people's drift; gating on OUR rows is
  -- the claim this file can actually make.
  SELECT count(*) INTO v_drift
    FROM essentials.offices_missing_terms m
    JOIN essentials.chambers c    ON c.id = m.chamber_id
    JOIN essentials.governments g ON g.id = c.government_id
   WHERE g.geo_id = '18097' AND c.name = 'Superior Court Judge';
  IF v_drift <> 0 THEN
    RAISE EXCEPTION 'post-verify: % Marion Superior office(s) carry no office_terms row at all, so '
                    'they are invisible and nothing would have errored.', v_drift;
  END IF;

  RAISE NOTICE 'CC_0589 OK — 36 offices on 1 chamber and 1 district; % seated today; vacant: %; '
               '0 retention-question districts left; 0 offices without a term.', v_seated, v_flagged;
END $$;

COMMIT;
