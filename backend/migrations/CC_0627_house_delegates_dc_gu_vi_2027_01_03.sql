-- CC_0627 — U.S. House delegates: seat Robert White (DC), Alicia Limtiaco (Guam) and Janelle Sarauw (Virgin Islands) from
-- 2027-01-03, and end the terms of Norton, Moylan and Plaskett the day before.
--
-- NOT YET APPLIED. ▶ APPLY CC_0625 FIRST (P4), THEN THIS, BEFORE 2027-01-03 UTC (4pm Pacific on 2027-01-02). It moves
-- nobody today; P1 refuses it once the date has come.
--
-- ─── RESULTS OF 2026-11-03, READ 2026-12-28 ─────────────────────────────────────────────────────────────────────
--   DC  Robert White elected (DC Board of Elections, "Certified Results", electionresults.dcboe.org; AP race
--       20261103DC9208 isCertified: White 201,900, Denise Rosado 14,680, Kymone Freeman 13,608).
--   GU  Alicia Anne Garrido Limtiaco 15,792 (51.02%), James Craig Moylan 15,110 (Guam Election Commission "OFFICIAL
--       RESULTS" report, republished by postguam.com 2026-11-19, which reports the certification on 2026-11-18). The
--       Commission's own site could not be read: its TLS certificate does not verify.
--   VI  Janelle K. Sarauw 13,613, Shelley A. H. Moorehead 3,738 (Elections System of the Virgin Islands, "General
--       Election Certification", vivote.gov). Plaskett did not run again; they were elected Governor.
--   No AP race exists for GU or VI, so each rests on one official document.
-- START DATE: a delegate's term follows the House's, noon on January 3rd (20th Amendment § 1; 2 U.S.C. § 25a; 48 U.S.C. § 1712).
--
-- ⚠ WHITE'S ELIGIBILITY WAS CHALLENGED. Rosado v. District of Columbia Board of Elections (D.C. Court of Appeals,
--   26-AA-1059, decided 2026-12-24). Search excerpts say the court refused Rosado's reading of 2 U.S.C. § 25a(b)(3); the
--   opinion itself could not be opened. ▶ READ IT, OR THE HOUSE CLERK'S LIST, BEFORE APPLYING.
--
-- CHECKED, NOT CHANGED: AS Radewagen (4,215, 60.7%, aselectionoffice.gov) and MP King-Hinds (press, unofficial count) were
--   re-elected. PR Hernández serves four years from 2025-01-03 (48 U.S.C. § 891), so to 2029-01-02.
--
-- OLD VALUES: the three terms pinned in cc0627_seat had term_end NULL and how_ended NULL. Norton's start is NULL and stays so.
-- ROLLBACK: delete the three office_terms rows whose source ends 'CC_0627'; NULL term_end and how_ended on the three pinned
--   terms; delete the two politicians rows whose source ends 'CC_0627'.
--
-- @incumbency-decision: no-effect — we hold no race for these seats, and none of the six people has a race_candidates row (P5)
-- @profile-decision: follow-up — Limtiaco and Sarauw have a name and a source only; add photos and House contacts from
-- house.gov once it lists them, on or after 2027-01-03

BEGIN;

CREATE TEMP TABLE cc0627_person (id uuid PRIMARY KEY, external_id bigint, full_name text, first_name text, last_name text, src text) ON COMMIT DROP;
INSERT INTO cc0627_person VALUES
  ('71fe8013-85a8-402b-ad64-de991bc269dd', -9000166, 'Alicia Limtiaco', 'Alicia',  'Limtiaco', 'Guam Election Commission official results, 2026-11-03, read 2026-12-28. CC_0627'),
  ('8b90eadc-8262-4b90-8d0a-c1079b5cb4bc', -9000178, 'Janelle Sarauw',  'Janelle', 'Sarauw',   'Elections System of the Virgin Islands certification, 2026-11-03, read 2026-12-28. CC_0627');

CREATE TEMP TABLE cc0627_seat (
  geo_id text PRIMARY KEY, office_id uuid, holder_term_id uuid, holder_id uuid, holder text, how_ended text,
  new_id uuid, new_name text, src text
) ON COMMIT DROP;
INSERT INTO cc0627_seat VALUES
  ('1198', '961cdb6e-1034-44d7-bbea-b5e82d61126a', '97504a6c-9802-4fa9-8d43-dcbeb996dea4',
   '4dbc8de1-9984-42a5-b2aa-5445bf0619b9', 'Eleanor Holmes Norton', 'term_expired',
   '934c4013-9631-475d-8749-67dc942a3111', 'Robert C. White, Jr.', 'DC Board of Elections certified results'),
  ('6698', 'f5620807-4b09-467e-a8b0-759570bd0fc7', '46e14d42-6e42-42b8-bdab-c6e06786609b',
   '2871900f-ebd6-4171-8800-a0f2acb9cde0', 'James C. Moylan', 'defeated',
   '71fe8013-85a8-402b-ad64-de991bc269dd', 'Alicia Limtiaco', 'Guam Election Commission official results'),
  ('7898', '44f88725-de8e-4016-b0f8-dd278bfc7f6e', '2cb35593-ffae-426a-945f-5c5a49a2e0b6',
   '2804ab49-5972-4c25-8e60-8331adbfa3c2', 'Stacey E. Plaskett', 'term_expired',
   '8b90eadc-8262-4b90-8d0a-c1079b5cb4bc', 'Janelle Sarauw', 'Elections System of the Virgin Islands certification');

CREATE TEMP TABLE cc0627_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.office_terms) AS terms,
       (SELECT count(*) FROM essentials.politicians)  AS people,
       (SELECT md5(string_agg(office_id::text || ':' || COALESCE(politician_id::text, '-'), '|' ORDER BY office_id::text))
          FROM essentials.office_current_holder) AS holders_md5,
       (SELECT md5(string_agg(t.id::text || ':' || COALESCE(t.politician_id::text, '-') || ':' || COALESCE(t.term_start::text, '-')
                              || ':' || COALESCE(t.term_end::text, '-'), '|' ORDER BY t.id::text))
          FROM essentials.office_terms t WHERE t.id NOT IN (SELECT holder_term_id FROM cc0627_seat)) AS other_terms_md5;

DO $cc0627p$
DECLARE n bigint; bad text;
BEGIN
  -- P1 — early enough that the seats change on the calendar.
  IF CURRENT_DATE >= DATE '2027-01-03' THEN
    RAISE EXCEPTION 'CC_0627 P1: today is %. This file had to run before 2027-01-03; read the seats again first.', CURRENT_DATE;
  END IF;

  -- P2 — each seat is the named delegate district, unflagged, with one open term held today by the pinned person.
  -- Earlier, closed terms are allowed (CA_0828 added one each for Moylan and Plaskett). A second running or scheduled term
  -- cannot exist beside the open one: the exclusion constraint office_terms_no_overlap refuses it.
  SELECT string_agg(s.geo_id || ' / ' || s.holder, '; ') INTO bad
    FROM cc0627_seat s
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.offices o
       JOIN essentials.districts d ON d.id = o.district_id AND d.district_type = 'NATIONAL_LOWER' AND d.geo_id = s.geo_id
       JOIN essentials.office_terms t ON t.id = s.holder_term_id AND t.office_id = o.id AND t.politician_id = s.holder_id AND t.term_end IS NULL
       JOIN essentials.politicians p ON p.id = t.politician_id AND p.full_name = s.holder
       JOIN essentials.office_current_holder h ON h.office_id = o.id AND h.politician_id = s.holder_id
      WHERE o.id = s.office_id AND NOT o.is_vacant);
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0627 P2: not in the state the header records: %', bad; END IF;

  -- P3 — the two new people are new: no id, external_id or same name, active or archived.
  SELECT string_agg(p.id || ' ' || p.full_name, '; ') INTO bad
    FROM essentials.politicians p JOIN cc0627_person n2
      ON p.id = n2.id OR p.external_id = n2.external_id
      OR (lower(btrim(p.first_name)) = lower(n2.first_name) AND lower(btrim(p.last_name)) = lower(n2.last_name))
      OR lower(btrim(p.full_name)) = lower(n2.full_name);
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0627 P3: somebody already carries a new id or name: %', bad; END IF;

  -- P4 — White is the active former at-large councilmember, whose Council term CC_0625 has ended.
  SELECT count(*) INTO n FROM essentials.politicians p
    JOIN essentials.office_terms t ON t.politician_id = p.id AND t.office_id = '8f6caeee-9517-406c-8a03-5a677c6d6d2c'
                                  AND t.term_end = DATE '2026-11-02'
   WHERE p.id = '934c4013-9631-475d-8749-67dc942a3111' AND p.full_name = 'Robert C. White, Jr.' AND p.is_active
     AND (SELECT count(*) FROM essentials.office_terms t2 WHERE t2.politician_id = p.id) = 1;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0627 P4: Robert White''s Council term is not ended at 2026-11-02. Apply CC_0625 first, or White shows in two seats.';
  END IF;

  -- P5 — the incumbency decision's premise.
  SELECT count(*) INTO n FROM essentials.race_candidates rc
   WHERE rc.politician_id IN (SELECT holder_id FROM cc0627_seat UNION SELECT new_id FROM cc0627_seat);
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0627 P5: % race row(s) now exist for these people; re-read the incumbency decision', n; END IF;
END
$cc0627p$;

INSERT INTO essentials.politicians (id, external_id, full_name, first_name, last_name, is_active, source)
SELECT id, external_id, full_name, first_name, last_name, true, src FROM cc0627_person;

SELECT s.geo_id, essentials.seat_officeholder(
         p_office_id => s.office_id, p_politician_id => s.new_id, p_term_start => DATE '2027-01-03',
         p_source => 'Elected 2026-11-03, ' || s.src || ', read 2026-12-28; term begins 2027-01-03 with the 120th Congress (20th Amendment § 1). CC_0627',
         p_how_started => 'elected', p_how_ended_prev => s.how_ended)
  FROM cc0627_seat s;

DO $cc0627v$
DECLARE n bigint; m text; b record;
BEGIN
  SELECT * INTO b FROM cc0627_before;

  -- V1 — read through the view a voter's page uses: each winner is next, from 2027-01-03, under the planned name.
  SELECT count(*) INTO n FROM cc0627_seat s
    JOIN essentials.office_next_term nx ON nx.office_id = s.office_id AND nx.politician_id = s.new_id AND nx.term_start = DATE '2027-01-03'
    JOIN essentials.politicians p ON p.id = s.new_id AND p.full_name = s.new_name AND p.is_active;
  IF n <> 3 THEN RAISE EXCEPTION 'CC_0627 V1: office_next_term shows % of 3 winners', n; END IF;

  -- V2 — the three predecessors end the day before, for the planned reason.
  SELECT count(*) INTO n FROM cc0627_seat s JOIN essentials.office_terms t ON t.id = s.holder_term_id
   WHERE t.term_end = DATE '2027-01-02' AND t.how_ended = s.how_ended;
  IF n <> 3 THEN RAISE EXCEPTION 'CC_0627 V2: % of 3 predecessors close at 2027-01-02', n; END IF;

  -- V3 — nobody moved today, nationwide.
  SELECT md5(string_agg(office_id::text || ':' || COALESCE(politician_id::text, '-'), '|' ORDER BY office_id::text)) INTO m
    FROM essentials.office_current_holder;
  IF m IS DISTINCT FROM b.holders_md5 THEN RAISE EXCEPTION 'CC_0627 V3: the current-holder map changed; this file must move nobody today'; END IF;

  -- V4 — +3 terms, +2 people, every other term identical.
  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> b.terms + 3 THEN RAISE EXCEPTION 'CC_0627 V4: office_terms went % -> %', b.terms, n; END IF;
  SELECT count(*) INTO n FROM essentials.politicians;
  IF n <> b.people + 2 THEN RAISE EXCEPTION 'CC_0627 V4: politicians went % -> %', b.people, n; END IF;
  SELECT md5(string_agg(t.id::text || ':' || COALESCE(t.politician_id::text, '-') || ':' || COALESCE(t.term_start::text, '-')
                        || ':' || COALESCE(t.term_end::text, '-'), '|' ORDER BY t.id::text)) INTO m
    FROM essentials.office_terms t
   WHERE t.id NOT IN (SELECT holder_term_id FROM cc0627_seat)
     AND NOT EXISTS (SELECT 1 FROM cc0627_seat s WHERE s.office_id = t.office_id AND s.new_id = t.politician_id);
  IF m IS DISTINCT FROM b.other_terms_md5 THEN RAISE EXCEPTION 'CC_0627 V4: a term outside these three seats changed'; END IF;

  RAISE NOTICE 'CC_0627 OK: White, Limtiaco and Sarauw scheduled from 2027-01-03; nobody moved today';
END
$cc0627v$;

COMMIT;
