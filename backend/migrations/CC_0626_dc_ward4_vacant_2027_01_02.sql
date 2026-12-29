-- CC_0626 — DC Council Ward 4: end Janeese Lewis George's term and flag the seat vacant, on the day they become Mayor.
--
-- 🔴🔴 DATED ACT. DO NOT APPLY BEFORE 2027-01-02 UTC (4pm Pacific on 2027-01-01). P1 refuses. Needs CC_0625 first (P3).
--
-- WHY A FILE OF ITS OWN. A closed term with no is_vacant flag makes a seat DISAPPEAR from address search instead of
--   showing it empty (measured in CC_0590), and a flag set early marks a held seat empty. The two must land together, on
--   the date. Until this runs, Lewis George shows as both Mayor and Ward 4 member.
--
-- ▶ BEFORE APPLYING, read https://dccouncil.gov/councilmembers/ and the news of the day. Confirm that Lewis George was
--   sworn in as Mayor and left Ward 4, and on which day. If they resigned Ward 4 on another day, change first_empty below.
--   If somebody already fills the seat, do not run this: seat that person. No gate can see either fact.
--
-- SOURCE: elected Mayor 2026-11-03 (DC Board of Elections certified results); the term begins at noon on 2027-01-02
--   (D.C. Code § 1-204.21(b)). A Ward vacancy is filled by special election (§ 1-204.01).
--
-- OLD VALUES (read 2026-12-28): office f7d2c875-5abd-4d9d-82ed-ee73c8083567 is_vacant false, vacant_since NULL; term
--   ef2b0234-ed6a-402a-9885-ab955f45f782 term_start NULL, term_end NULL, how_ended NULL, source 'backfill from
--   essentials.offices.politician_id (ADR 0002 phase 2, migration 1459)'.
-- ROLLBACK: put those back; vacate_office appended ' | vacated: …CC_0626' to the source.
--
-- @incumbency-decision: no-effect — we hold no DC races, and Lewis George has no race_candidates row (CC_0625 P5)
-- @profile-decision: no-newcomer — seats nobody

BEGIN;

CREATE TEMP TABLE cc0626_seat ON COMMIT DROP AS
SELECT 'f7d2c875-5abd-4d9d-82ed-ee73c8083567'::uuid AS office_id,
       'ef2b0234-ed6a-402a-9885-ab955f45f782'::uuid AS term_id,
       '5744694e-1e6b-4aee-a029-6fb0f01b4aac'::uuid AS holder_id,
       '57545b33-b060-4aa3-ae02-86ce61282eee'::uuid AS mayor_office_id,
       DATE '2027-01-02'                            AS first_empty;

CREATE TEMP TABLE cc0626_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.offices WHERE is_vacant) AS flagged,
       (SELECT count(*) FROM essentials.office_terms)            AS terms;

CREATE TEMP TABLE cc0626_holders ON COMMIT DROP AS
SELECT office_id, politician_id FROM essentials.office_current_holder WHERE politician_id IS NOT NULL;

DO $cc0626p$
DECLARE n bigint;
BEGIN
  -- P1 — the date.
  IF CURRENT_DATE < (SELECT first_empty FROM cc0626_seat) THEN
    RAISE EXCEPTION 'CC_0626 P1: today is %. Lewis George holds Ward 4 until 2027-01-02. Wait for the date.', CURRENT_DATE;
  END IF;

  -- P2 — the seat has one term, the pinned open one, and is unflagged. A second run stops here.
  SELECT count(*) INTO n FROM cc0626_seat s
    JOIN essentials.offices o ON o.id = s.office_id AND o.title = 'Council Member (Ward 4)' AND NOT o.is_vacant AND o.vacant_since IS NULL
    JOIN essentials.office_terms t ON t.id = s.term_id AND t.office_id = o.id AND t.politician_id = s.holder_id AND t.term_end IS NULL
   WHERE (SELECT count(*) FROM essentials.office_terms t2 WHERE t2.office_id = o.id) = 1;
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0626 P2: Ward 4 is not Lewis George''s single open term on an unflagged seat'; END IF;

  -- P3 — the reason for the vacancy is true in our own data: Lewis George is Mayor today.
  SELECT count(*) INTO n FROM cc0626_seat s
    JOIN essentials.office_current_holder h ON h.office_id = s.mayor_office_id AND h.politician_id = s.holder_id;
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0626 P3: Lewis George does not hold the Mayor''s office today. Apply CC_0625 first.'; END IF;
END
$cc0626p$;

SELECT essentials.vacate_office(s.office_id, s.first_empty,
         'became Mayor 2027-01-02 (DC Board of Elections certified results; D.C. Code § 1-204.21(b)). CC_0626', 'resigned')
  FROM cc0626_seat s;

DO $cc0626v$
DECLARE n bigint; m text; b record;
BEGIN
  SELECT * INTO b FROM cc0626_before;

  -- V1 — the term ends the day before, and the seat is flagged from the first empty day.
  SELECT count(*) INTO n FROM cc0626_seat s
    JOIN essentials.office_terms t ON t.id = s.term_id AND t.term_end = s.first_empty - 1 AND t.how_ended = 'resigned'
    JOIN essentials.offices o ON o.id = s.office_id AND o.is_vacant AND (o.vacant_since AT TIME ZONE 'UTC')::date = s.first_empty;
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0626 V1: the term or the flag is not what this file writes'; END IF;

  -- V2 — exactly one office lost its holder, and it is Ward 4; one flag rose; no term row came or went.
  SELECT string_agg(x.office_id::text, ',') INTO m
    FROM (SELECT office_id, politician_id FROM cc0626_holders
          EXCEPT SELECT office_id, politician_id FROM essentials.office_current_holder) x;
  IF m IS DISTINCT FROM (SELECT office_id::text FROM cc0626_seat) THEN
    RAISE EXCEPTION 'CC_0626 V2: offices that lost their holder: [%], expected Ward 4 alone', m;
  END IF;
  SELECT count(*) INTO n FROM essentials.offices WHERE is_vacant;
  IF n <> b.flagged + 1 THEN RAISE EXCEPTION 'CC_0626 V2: flagged offices went % -> %', b.flagged, n; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> b.terms THEN RAISE EXCEPTION 'CC_0626 V2: office_terms went % -> %', b.terms, n; END IF;

  RAISE NOTICE 'CC_0626 OK: DC Ward 4 vacant from 2027-01-02; Lewis George holds the Mayor''s office only';
END
$cc0626v$;

COMMIT;
