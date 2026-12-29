-- CC_0630 — run the six January 2027 dated vacancy acts on their dates, through pg_cron.
--
-- NOT YET APPLIED. ▶ APPLY BEFORE 2027-01-01 UTC (4pm Pacific on 2026-12-31). P1 refuses it after that.
--
-- WHY: essentials.offices.is_vacant has no date, so each of these six merged files refuses to run before its day, and nothing
-- ran them on the day. Who holds each seat already changes by date (office_terms); these keep the flag in step.
--
--   job                 first run (UTC)       act
--   dated-act-cc-0590  2027-01-01 00:05   Marion Superior (Gary L Miller) flagged vacant
--   dated-act-cc-0626  2027-01-02 00:05   DC Ward 4: end Lewis George, flag vacant
--   dated-act-cc-0621  2027-01-03 00:05   CA-34 flag cleared; must precede CC_0455
--   dated-act-cc-0455  2027-01-03 00:15   TX-23 and FL-20 flags cleared
--   dated-act-cc-0486  2027-01-06 00:05   MA 1st Franklin and 17th Middlesex flags cleared
--   dated-act-cc-0622  2027-01-06 00:15   MA 16th Middlesex flag cleared
--
-- EACH COMMAND is the merged file's own text between BEGIN and COMMIT, copied without a change, so every gate and post-verify
-- still runs. Around it: a guard that refuses outside January 2027, and a last statement that removes the job. pg_cron
-- sends a command as one query (cron.use_background_workers = off), so it is one transaction: a refusal writes nothing and
-- keeps the job, which tries again daily to 9 January.
--
-- A FAILED RUN is reported by job health (jobHealth.ts rule (a)). ⚠ Rule (b) does not see a job that never started, so
-- ▶ CHECK EACH DAY: SELECT jobname FROM cron.job WHERE jobname LIKE 'dated-act-%'; a finished act is gone from the list.
-- ⚠ Do not also apply the six files by hand. If you must, unschedule that job first, or it fails daily on "already applied".
-- ⚠ NO GATE SEES WHO WAS SWORN IN. Read each body's member list after the date and correct the seat if it differs.
--
-- ROLLBACK: SELECT cron.unschedule(jobname) FROM cron.job WHERE jobname LIKE 'dated-act-%'; an act that has run is undone
-- by its own file's header.
--
-- @incumbency-decision: no-effect — the only term written is CC_0626's (Lewis George, DC Ward 4), decided in that file

BEGIN;

DO $p$
DECLARE n int;
BEGIN
  IF CURRENT_DATE >= DATE '2027-01-01' THEN
    RAISE EXCEPTION 'CC_0630 P1: today is %. The first act was due 2027-01-01; apply what is due by hand.', CURRENT_DATE;
  END IF;
  SELECT count(*) INTO n FROM cron.job WHERE jobname LIKE 'dated-act-%';
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0630 P2: % dated-act job(s) already exist', n; END IF;
  IF current_setting('cron.use_background_workers') <> 'off' OR current_setting('cron.timezone') <> 'GMT' THEN
    RAISE EXCEPTION 'CC_0630 P3: pg_cron settings changed; re-check that a command is one transaction and times are UTC';
  END IF;
END $p$;

SELECT cron.schedule('dated-act-cc-0590', '5 0 1-9 1 *', $job_cc_0590$
DO $window$ BEGIN
  IF CURRENT_DATE < DATE '2027-01-01' OR CURRENT_DATE >= DATE '2027-02-01' THEN
    RAISE EXCEPTION 'dated-act-cc-0590: today is %, outside its window from 2027-01-01 to 2027-01-31', CURRENT_DATE;
  END IF;
END $window$;
-- ▼ CC_0590_marion_superior_gary_miller_seat_vacant_2027_01_01.sql
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 0. REFUSE TO RUN EARLY, AND REFUSE TO RUN AGAINST A SEAT THAT HAS MOVED ON
-- ───────────────────────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  v_term_end date;
  v_holder   uuid;
BEGIN
  IF CURRENT_DATE < DATE '2027-01-01' THEN
    RAISE EXCEPTION 'CC_0590 refuses to run before 2027-01-01. Gary L Miller holds Marion Superior '
                    'seat f9fbb544-2a46-46b3-b4e4-219b936a1ef3 until 2026-12-31 (committee press '
                    'release of 2026-03-13), and flagging it vacant today would publish a sitting '
                    'judge''s seat as empty. Today is %.', CURRENT_DATE;
  END IF;

  SELECT t.term_end, t.politician_id INTO v_term_end, v_holder
    FROM essentials.office_terms t
   WHERE t.office_id = 'f9fbb544-2a46-46b3-b4e4-219b936a1ef3'
   ORDER BY t.term_start DESC NULLS LAST, t.term_end DESC NULLS LAST
   LIMIT 1;

  -- 🔴 A successor seated in the meantime is the one case where this file must NOT write. Read the
  -- discriminating field — who holds it — not merely whether some term exists.
  IF v_holder IS DISTINCT FROM '155997ba-ae40-496c-9edc-b784ccf8c5d4' THEN
    RAISE EXCEPTION 'CC_0590: the newest term on this office belongs to %, not Gary L Miller. A '
                    'successor has been seated since 2026-12-03 — this file is obsolete, and '
                    'flagging the seat vacant would hide a sitting judge. Delete it.', v_holder;
  END IF;

  IF v_term_end IS DISTINCT FROM DATE '2026-12-31' THEN
    RAISE EXCEPTION 'CC_0590: expected his term to end 2026-12-31, found %. Re-read the source '
                    'before writing a vacancy date.', v_term_end;
  END IF;
END $$;

-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 1. FLAG IT
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- Not `vacate_office`: that helper closes an OPEN term, and this term is already closed on its
-- published date. It would find nothing to close and return false, having set the flag — the same
-- outcome by a longer road, and with a misleading ' | vacated: …' suffix appended to nothing.
-- COALESCE keeps an existing vacant_since, so a re-run cannot move a date somebody else set.
UPDATE essentials.offices
   SET is_vacant    = true,
       vacant_since = COALESCE(vacant_since, DATE '2027-01-01')
 WHERE id = 'f9fbb544-2a46-46b3-b4e4-219b936a1ef3';

-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 2. POST-VERIFY
-- ───────────────────────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  v_reachable int;
  v_flagged   text;
BEGIN
  -- The point of the whole file: the office must come back through the read path's own predicate.
  SELECT count(*) INTO v_reachable
    FROM essentials.offices o
    LEFT JOIN essentials.office_current_holder och ON och.office_id = o.id
    LEFT JOIN essentials.politicians p ON p.id = och.politician_id
   WHERE o.id = 'f9fbb544-2a46-46b3-b4e4-219b936a1ef3'
     AND (p.is_active = true OR o.is_vacant = true);
  IF v_reachable <> 1 THEN
    RAISE EXCEPTION 'post-verify: the seat is still invisible to address search (% row(s)). That is '
                    'the defect this file exists to fix.', v_reachable;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM essentials.offices o
                  WHERE o.id = 'f9fbb544-2a46-46b3-b4e4-219b936a1ef3'
                    AND o.is_vacant AND o.vacant_since::date = DATE '2027-01-01') THEN
    RAISE EXCEPTION 'post-verify: the seat is not flagged vacant from 2027-01-01.';
  END IF;

  -- 🔴 And the court as a whole: two empty seats, named, not counted.
  SELECT string_agg(o.id::text, ', ' ORDER BY o.id::text) INTO v_flagged
    FROM essentials.offices o
    JOIN essentials.chambers c    ON c.id = o.chamber_id
    JOIN essentials.governments g ON g.id = c.government_id
   WHERE g.geo_id = '18097' AND c.name = 'Superior Court Judge' AND o.is_vacant;
  IF v_flagged IS DISTINCT FROM
     'f6df44b5-28f9-4e54-b770-cea68ffb2813, f9fbb544-2a46-46b3-b4e4-219b936a1ef3' THEN
    RAISE EXCEPTION 'post-verify: the offices flagged vacant are [%]. Expected exactly Osborn''s '
                    'and Gary L Miller''s.', coalesce(v_flagged, 'none');
  END IF;

  RAISE NOTICE 'CC_0590 OK — Marion Superior seat f9fbb544 is vacant from 2027-01-01 and reachable '
               'by address again; the court shows 36 seats, 34 held, 2 empty.';
END $$;
-- ▲ CC_0590
SELECT cron.unschedule('dated-act-cc-0590');
$job_cc_0590$);

SELECT cron.schedule('dated-act-cc-0626', '5 0 2-9 1 *', $job_cc_0626$
DO $window$ BEGIN
  IF CURRENT_DATE < DATE '2027-01-02' OR CURRENT_DATE >= DATE '2027-02-01' THEN
    RAISE EXCEPTION 'dated-act-cc-0626: today is %, outside its window from 2027-01-02 to 2027-01-31', CURRENT_DATE;
  END IF;
END $window$;
-- ▼ CC_0626_dc_ward4_vacant_2027_01_02.sql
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
-- ▲ CC_0626
SELECT cron.unschedule('dated-act-cc-0626');
$job_cc_0626$);

SELECT cron.schedule('dated-act-cc-0621', '5 0 3-9 1 *', $job_cc_0621$
DO $window$ BEGIN
  IF CURRENT_DATE < DATE '2027-01-03' OR CURRENT_DATE >= DATE '2027-02-01' THEN
    RAISE EXCEPTION 'dated-act-cc-0621: today is %, outside its window from 2027-01-03 to 2027-01-31', CURRENT_DATE;
  END IF;
END $window$;
-- ▼ CC_0621_ca34_clear_is_vacant_2027_01_03.sql
CREATE TEMP TABLE cc0621_seat ON COMMIT DROP AS
SELECT '4e1ab309-a5d2-4c98-9a0d-11034f4896b2'::uuid AS office_id,
       'ac16d0ca-9149-42b9-8561-67165a199cc3'::uuid AS term_id,
       '7b99c301-222a-4ebf-8427-c7290685e245'::uuid AS politician_id,
       'Angela Gonzales-Torres'::text               AS holder,
       DATE '2026-12-03'                            AS was_vacant_since;

CREATE TEMP TABLE cc0621_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.offices WHERE is_vacant) AS flagged,
       (SELECT count(*) FROM essentials.offices)                 AS offices,
       (SELECT count(*) FROM essentials.office_terms)            AS terms;

DO $cc0621p$
DECLARE n bigint;
BEGIN
  -- P1 — the date.
  IF CURRENT_DATE < DATE '2027-01-03' THEN
    RAISE EXCEPTION 'CC_0621 P1: today is %. CA-34 is empty until 2027-01-03; clearing the flag now makes its '
                    'district DEAD_GEOGRAPHY. Wait for the date; do not relax this gate.', CURRENT_DATE;
  END IF;

  -- P2 — the pinned id still names CA-34's House seat, and it is the district's only office.
  SELECT count(*) INTO n
    FROM cc0621_seat s
    JOIN essentials.offices o   ON o.id = s.office_id
    JOIN essentials.districts d ON d.id = o.district_id
   WHERE lower(d.state) = 'ca' AND d.district_type = 'NATIONAL_LOWER' AND d.geo_id = '0634'
     AND (SELECT count(*) FROM essentials.offices o2 WHERE o2.district_id = d.id) = 1;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0621 P2: the pinned office is not the single NATIONAL_LOWER office of CA geo_id 0634';
  END IF;

  -- P3 — the values about to be overwritten are the ones the header records.
  SELECT count(*) INTO n
    FROM cc0621_seat s JOIN essentials.offices o ON o.id = s.office_id
   WHERE o.is_vacant AND (o.vacant_since AT TIME ZONE 'UTC')::date = s.was_vacant_since;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0621 P3: the office is not flagged vacant since 2026-12-03. Already applied, or changed by '
                    'somebody else: read the row before writing over it.';
  END IF;

  -- P4 — 🔴 the safety property: the pinned term, held by the pinned person, covers TODAY, and is the only one.
  SELECT count(*) INTO n
    FROM cc0621_seat s
    JOIN essentials.office_terms t ON t.id = s.term_id AND t.office_id = s.office_id
    JOIN essentials.politicians p  ON p.id = t.politician_id AND p.id = s.politician_id AND p.full_name = s.holder
   WHERE t.term_start IS NOT NULL AND t.term_start <= CURRENT_DATE
     AND (t.term_end IS NULL OR t.term_end >= CURRENT_DATE);
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0621 P4: Angela Gonzales-Torres does not hold CA-34 today under the term CC_0453 wrote. Do '
                    'NOT clear the flag on an empty seat; read the office''s terms.';
  END IF;
END
$cc0621p$;

UPDATE essentials.offices o
   SET is_vacant = false, vacant_since = NULL
  FROM cc0621_seat s
 WHERE o.id = s.office_id;

DO $cc0621v$
DECLARE n bigint; b record;
BEGIN
  SELECT * INTO b FROM cc0621_before;

  -- V1 — the end state.
  SELECT count(*) INTO n FROM cc0621_seat s JOIN essentials.offices o ON o.id = s.office_id
   WHERE NOT o.is_vacant AND o.vacant_since IS NULL;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0621 V1: the office is still flagged, or still carries vacant_since';
  END IF;

  -- V2 — exactly one flag fell repo-wide; no office or term row came or went. Deltas, never totals.
  SELECT count(*) INTO n FROM essentials.offices WHERE is_vacant;
  IF n <> b.flagged - 1 THEN
    RAISE EXCEPTION 'CC_0621 V2: flagged offices went % -> %, expected a fall of exactly 1', b.flagged, n;
  END IF;
  SELECT count(*) INTO n FROM essentials.offices;
  IF n <> b.offices THEN
    RAISE EXCEPTION 'CC_0621 V2: offices went % -> %', b.offices, n;
  END IF;
  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> b.terms THEN
    RAISE EXCEPTION 'CC_0621 V2: office_terms went % -> %; this file seats nobody', b.terms, n;
  END IF;

  -- V3 — the read path answers with the winner, so the district has an active holder and cannot read
  -- DEAD_GEOGRAPHY. Asked of the view the API reads, not of office_terms.
  SELECT count(*) INTO n
    FROM cc0621_seat s
    JOIN essentials.office_current_holder och ON och.office_id = s.office_id AND och.politician_id = s.politician_id
    JOIN essentials.politicians p ON p.id = och.politician_id AND p.is_active;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0621 V3: office_current_holder does not answer CA-34 with an active Angela Gonzales-Torres; '
                    'the district would read DEAD_GEOGRAPHY';
  END IF;

  RAISE NOTICE 'CC_0621 OK: CA-34 unflagged, held by Angela Gonzales-Torres; flagged offices % -> %. CC_0455 may run now.',
    b.flagged, b.flagged - 1;
END
$cc0621v$;
-- ▲ CC_0621
SELECT cron.unschedule('dated-act-cc-0621');
$job_cc_0621$);

SELECT cron.schedule('dated-act-cc-0455', '15 0 3-9 1 *', $job_cc_0455$
DO $window$ BEGIN
  IF CURRENT_DATE < DATE '2027-01-03' OR CURRENT_DATE >= DATE '2027-02-01' THEN
    RAISE EXCEPTION 'dated-act-cc-0455: today is %, outside its window from 2027-01-03 to 2027-01-31', CURRENT_DATE;
  END IF;
END $window$;
-- ▼ CC_0455_clear_is_vacant_tx23_fl20_2027_01_03.sql
CREATE TEMP TABLE cc0455_seats (
  office_id          uuid PRIMARY KEY,
  seat               text NOT NULL,
  expect_state       text NOT NULL,
  expect_position    text NOT NULL,
  expect_incoming    text NOT NULL,
  was_vacant_since   date NOT NULL      -- the value being destroyed; P6 asserts it still matches
) ON COMMIT DROP;

INSERT INTO cc0455_seats (office_id, seat, expect_state, expect_position, expect_incoming, was_vacant_since)
VALUES
  ('b746cfac-5e06-413e-abde-898c4e4b8a2d'::uuid, 'TX-23', 'TX',
   'U.S. Representative District 23', 'Katy Padilla Stout',       DATE '2026-04-14'),
  ('5dd1387d-f8c9-4583-aaa3-09ab2ed538ba'::uuid, 'FL-20', 'FL',
   'U.S. Representative District 20', 'Debbie Wasserman Schultz', DATE '2026-04-21');

-- ─── Pre-flight ───────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  n bigint;
  bad text;
BEGIN
  -- P1 🔴🔴 THE DATE GATE. The seats are empty until the 20th Amendment seats their winners.
  -- Clearing the flag before then asserts to a voter that a seat is filled when it is not, AND
  -- creates the DEAD_GEOGRAPHY buckets described in the header.
  IF CURRENT_DATE < DATE '2027-01-03' THEN
    RAISE EXCEPTION
      'P1: today is %, and these seats are not filled until 2027-01-03. Clearing is_vacant now '
      'would leave each district with 1 office, 0 active holders and 0 vacant offices — the '
      'DEAD_GEOGRAPHY condition — and would tell voters in TX-23 and FL-20 that their seat is '
      'held while it is empty. Wait for the date; do not relax this gate.', CURRENT_DATE;
  END IF;

  -- P2 the two pinned offices exist, exactly two of them
  SELECT count(*) INTO n
    FROM cc0455_seats c JOIN essentials.offices o ON o.id = c.office_id;
  IF n <> 2 THEN
    RAISE EXCEPTION 'P2: expected both pinned offices to exist, found %', n;
  END IF;

  -- P3 each pin still NAMES the seat it is supposed to be. A uuid is not an identity; a pin that
  -- has drifted onto another office would clear a flag on a seat nobody looked at.
  SELECT string_agg(format('%s: state=%s position=%s', c.seat, d.state,
                           coalesce(r.position_name, '(no 2026-11-03 race)')), ' | ')
    INTO bad
    FROM cc0455_seats c
    JOIN essentials.offices o   ON o.id = c.office_id
    JOIN essentials.districts d ON d.id = o.district_id
    LEFT JOIN essentials.races r ON r.office_id = o.id
         AND r.election_id IN (SELECT id FROM essentials.elections WHERE election_date = DATE '2026-11-03')
   WHERE d.state <> c.expect_state
      OR d.district_type <> 'NATIONAL_LOWER'
      OR coalesce(r.position_name, '') <> c.expect_position;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'P3: a pinned office no longer names its expected seat — %', bad;
  END IF;

  -- P4 🔴 THE SAFETY GATE: SOMEBODY MUST ACTUALLY HOLD THE SEAT TODAY. This is the check that
  -- makes clearing the flag honest, and it is deliberately NOT "a term row exists" — it is date
  -- containment, which is what `office_current_holder` asks. An open-ended term is not "current".
  SELECT string_agg(c.seat || ' (' || c.expect_incoming || ')', ', ') INTO bad
    FROM cc0455_seats c
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_terms t
      WHERE t.office_id = c.office_id
        AND t.politician_id IS NOT NULL
        AND t.term_start <= CURRENT_DATE
        AND (t.term_end IS NULL OR t.term_end >= CURRENT_DATE));
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION
      'P4: no current officeholder resolves for %. Do NOT clear is_vacant on an unseated office — '
      'unseated and unflagged is invisible to address search and is the DEAD_GEOGRAPHY bucket. '
      'Fix the seating first.', bad;
  END IF;

  -- P5 the incoming holder is the person CC_0453 seated, by name. Guards against this file being
  -- run after somebody else has moved the seat under it.
  SELECT string_agg(format('%s: expected %s, holds %s', c.seat, c.expect_incoming, p.full_name), ' | ')
    INTO bad
    FROM cc0455_seats c
    JOIN essentials.office_terms t ON t.office_id = c.office_id
         AND t.term_start <= CURRENT_DATE
         AND (t.term_end IS NULL OR t.term_end >= CURRENT_DATE)
    JOIN essentials.politicians p ON p.id = t.politician_id
   WHERE p.full_name <> c.expect_incoming;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'P5: the seat is held by somebody other than the recorded winner — %', bad;
  END IF;

  -- P6 🔴 THE VALUE THIS FILE DESTROYS IS STILL THE VALUE THE HEADER RECORDS. If somebody has
  -- re-dated these vacancies since 2026-11-18, the header's undo instructions are wrong and this
  -- file must not silently overwrite a value nobody wrote down.
  SELECT string_agg(format('%s: header says %s, row says %s', c.seat, c.was_vacant_since,
                           coalesce(o.vacant_since::date::text, 'NULL')), ' | ')
    INTO bad
    FROM cc0455_seats c
    JOIN essentials.offices o ON o.id = c.office_id
   WHERE o.is_vacant = true
     AND coalesce(o.vacant_since::date, DATE '0001-01-01') <> c.was_vacant_since;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION
      'P6: vacant_since has changed since this file was written — %. Re-read it and update the '
      'header''s undo note before applying.', bad;
  END IF;

  RAISE NOTICE 'CC_0455 pre-flight OK: 2 offices, both held today, both still flagged as written.';
END $$;

-- ─── Capture the baseline this migration is gated on ──────────────────────────────────────────
CREATE TEMP TABLE cc0455_before AS
SELECT (SELECT count(*) FROM essentials.offices WHERE is_vacant)             AS vacant_offices_repo_wide,
       (SELECT count(*) FROM essentials.office_terms)                        AS office_terms_rows;

-- ─── The write ────────────────────────────────────────────────────────────────────────────────
UPDATE essentials.offices o
   SET is_vacant = false,
       vacant_since = NULL
  FROM cc0455_seats c
 WHERE o.id = c.office_id
   AND o.is_vacant = true;

-- ─── Post-verify ──────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  n bigint;
  bad text;
  b   record;
BEGIN
  SELECT * INTO b FROM cc0455_before;

  -- V1 the end state, asserted directly rather than from the UPDATE's row count (idempotency)
  SELECT count(*) INTO n
    FROM cc0455_seats c JOIN essentials.offices o ON o.id = c.office_id
   WHERE o.is_vacant = false AND o.vacant_since IS NULL;
  IF n <> 2 THEN
    RAISE EXCEPTION 'V1: expected 2 offices unflagged with a NULL vacant_since, got %', n;
  END IF;

  -- V2 🔴 NOTHING OUTSIDE THE TWO PINS MOVED. The repo-wide vacant count must fall by EXACTLY 2.
  -- Gated on the DELTA captured in this transaction, never on a total somebody else can move
  -- while this file sits unapplied for six weeks.
  SELECT count(*) INTO n FROM essentials.offices WHERE is_vacant;
  IF n <> b.vacant_offices_repo_wide - 2 THEN
    RAISE EXCEPTION 'V2: repo-wide vacant offices went % -> %, expected a fall of exactly 2',
      b.vacant_offices_repo_wide, n;
  END IF;

  -- V3 🔴🔴 THE REACHABILITY CHECK, CARRIED INTO THIS FILE AS A DELTA. This is the master-only
  -- DEAD_GEOGRAPHY classifier applied to exactly the two districts this file touches:
  --   offices > 0 AND active_holders = 0 AND vacant_offices = 0
  -- If this file ever runs early, V3 is what catches it after P1.
  SELECT string_agg(c.seat || ' (district ' || d.id::text || ')', ', ') INTO bad
    FROM cc0455_seats c
    JOIN essentials.offices o   ON o.id = c.office_id
    JOIN essentials.districts d ON d.id = o.district_id
   WHERE (SELECT count(*) FROM essentials.offices o2
            JOIN essentials.office_current_holder och ON och.office_id = o2.id
           WHERE o2.district_id = d.id AND och.politician_id IS NOT NULL) = 0
     AND (SELECT count(*) FROM essentials.offices o2
           WHERE o2.district_id = d.id AND o2.is_vacant) = 0;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION
      'V3: % now has offices, no active holder and no vacant flag — that is DEAD_GEOGRAPHY, and '
      'check-address-reachability.mjs would fail the NEXT person''s PR with it.', bad;
  END IF;

  -- V4 this file seats nobody and unseats nobody
  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> b.office_terms_rows THEN
    RAISE EXCEPTION 'V4: office_terms went % -> %; this file must not touch a single term row',
      b.office_terms_rows, n;
  END IF;

  -- V5 🔴 HELD AND VACANT IS ZERO REPO-WIDE, which is the condition the read path relies on
  -- (`seat_status` is derived from whether a holder resolved, never from `is_vacant`, precisely
  -- so that the two can be compared). This file should shrink that set, never grow it.
  SELECT count(*) INTO n
    FROM essentials.offices o
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE o.is_vacant = true AND och.politician_id IS NOT NULL;
  IF n <> 0 THEN
    RAISE EXCEPTION 'V5: % office(s) repo-wide now read HELD AND VACANT', n;
  END IF;

  RAISE NOTICE 'CC_0455 OK: TX-23 and FL-20 unflagged; vacant offices % -> %; 0 held-and-vacant; '
               '0 office_terms rows touched.', b.vacant_offices_repo_wide, b.vacant_offices_repo_wide - 2;
END $$;
-- ▲ CC_0455
SELECT cron.unschedule('dated-act-cc-0455');
$job_cc_0455$);

SELECT cron.schedule('dated-act-cc-0486', '5 0 6-9 1 *', $job_cc_0486$
DO $window$ BEGIN
  IF CURRENT_DATE < DATE '2027-01-06' OR CURRENT_DATE >= DATE '2027-02-01' THEN
    RAISE EXCEPTION 'dated-act-cc-0486: today is %, outside its window from 2027-01-06 to 2027-01-31', CURRENT_DATE;
  END IF;
END $window$;
-- ▼ CC_0486_ma_2026_clear_vacancy_flags_franklin1_middlesex17.sql
CREATE TEMP TABLE cc0486_sel ON COMMIT DROP AS
SELECT o.id AS office_id, d.label AS seat, o.is_vacant, o.vacant_since,
       d.id AS district_id_self
  FROM essentials.offices o
  JOIN essentials.districts d ON d.id = o.district_id
 WHERE lower(d.state) = 'ma'
   AND d.district_type = 'STATE_LOWER'
   AND d.label IN ('1st Franklin District', '17th Middlesex District');

CREATE TEMP TABLE cc0486_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.offices WHERE is_vacant)                   AS vacant_all,
       (SELECT count(*) FROM essentials.offices)                                   AS offices,
       (SELECT count(*) FROM essentials.office_terms)                              AS terms_all,
       (SELECT count(*) FROM essentials.offices_missing_terms m
          JOIN essentials.offices o2 ON o2.id = m.office_id
         WHERE NOT o2.is_vacant)                                                   AS missing_unflagged;

DO $$
DECLARE n bigint; v_seat record;
BEGIN
  -- P1 — exactly the two offices this file names, one per district.
  SELECT count(*) INTO n FROM cc0486_sel;
  IF n <> 2 THEN
    RAISE EXCEPTION 'P1: % Massachusetts office(s) match 1st Franklin District / 17th Middlesex '
                    'District, expected exactly 2 (one office per district — that is why '
                    'clearing the flag early reads as a dead district).', n;
  END IF;

  -- P2 — this file has not already been applied, and both flags are still set. 🔴 ASKED ABOVE
  -- P3: on a second run the flags are false and P3's holder check would PASS, so the operator
  -- would be shown a green file that changed nothing.
  SELECT count(*) INTO n FROM cc0486_sel WHERE NOT is_vacant;
  IF n <> 0 THEN
    RAISE EXCEPTION 'P2: % of the 2 seats is already unflagged. Applied before, or somebody else '
                    'cleared it — read the row before writing over it.', n;
  END IF;

  -- P3 — 🔴🔴 THE INTERLOCK. Each seat must ALREADY be held today. Before 2027-01-06 it is not,
  -- and this file must refuse: clearing the flag while the seat is empty is the DEAD_GEOGRAPHY
  -- shape, and that gate fails on master, on somebody else's pull request.
  FOR v_seat IN SELECT * FROM cc0486_sel LOOP
    SELECT count(*) INTO n
      FROM essentials.office_terms t
     WHERE t.office_id = v_seat.office_id
       AND t.term_start IS NOT NULL AND t.term_start <= CURRENT_DATE
       AND (t.term_end IS NULL OR t.term_end >= CURRENT_DATE);
    IF n <> 1 THEN
      RAISE EXCEPTION 'P3: % has % term(s) covering today (%), expected exactly 1. 🔴 DO NOT '
                      'APPLY THIS FILE BEFORE 2027-01-06 — that is the day CC_0483''s terms '
                      'begin under Mass. Const. Amend. Art. LXIV § 1, as appearing in Amend. '
                      'Art. LXXXII. Clearing is_vacant while the seat is empty makes the '
                      'district read offices > 0, active_holders = 0, vacant_offices = 0, which '
                      'is DEAD_GEOGRAPHY in a master-only gate.',
        v_seat.seat, n, CURRENT_DATE;
    END IF;
  END LOOP;

  -- P4 — the term covering today is the one CC_0483 wrote, and it is the office's FIRST. A seat
  -- filled by a special election in the meantime is a different fact and this file is not the
  -- place to absorb it.
  SELECT count(*) INTO n
    FROM essentials.office_terms t JOIN cc0486_sel s ON s.office_id = t.office_id
   WHERE t.term_start = DATE '2027-01-06' AND t.source LIKE '%CC_0483%';
  IF n <> 2 THEN
    RAISE EXCEPTION 'P4: % of the 2 seats is held under a term CC_0483 wrote for 2027-01-06. '
                    'Something else filled this seat — read it.', n;
  END IF;

  SELECT count(*) INTO n
    FROM cc0486_sel s
   WHERE (SELECT count(*) FROM essentials.office_terms t WHERE t.office_id = s.office_id) <> 1;
  IF n <> 0 THEN
    RAISE EXCEPTION 'P4: % of the 2 seats carries more than one office_terms row. Both were '
                    'empty with NO term at all until CC_0483 wrote their first, so a second row '
                    'means a special election was recorded and this file''s account is stale.', n;
  END IF;
END $$;

UPDATE essentials.offices o
   SET is_vacant = false
  FROM cc0486_sel s
 WHERE o.id = s.office_id;

DO $$
DECLARE n bigint; b record; v_seat record;
BEGIN
  SELECT * INTO b FROM cc0486_before;

  -- 1. Both flags are down.
  SELECT count(*) INTO n
    FROM essentials.offices o JOIN cc0486_sel s ON s.office_id = o.id
   WHERE o.is_vacant;
  IF n <> 0 THEN
    RAISE EXCEPTION '1: % of the 2 seats is still flagged is_vacant.', n;
  END IF;

  -- 2. Repo-wide, exactly two flags moved, and nothing else changed count.
  SELECT count(*) INTO n FROM essentials.offices WHERE is_vacant;
  IF n <> b.vacant_all - 2 THEN
    RAISE EXCEPTION '2: flagged-vacant offices went % -> %, a delta of %, expected -2.',
      b.vacant_all, n, n - b.vacant_all;
  END IF;

  SELECT count(*) INTO n FROM essentials.offices;
  IF n <> b.offices THEN
    RAISE EXCEPTION '2: offices moved from % to %. This file changes one column on two rows.',
      b.offices, n;
  END IF;

  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> b.terms_all THEN
    RAISE EXCEPTION '2: office_terms moved from % to %. This file seats nobody — CC_0483 did.',
      b.terms_all, n;
  END IF;

  -- 3. ⚠ `vacant_since` was NOT blanked. 2026-01-20 and 2026-03-19 stay true about the past.
  SELECT count(*) INTO n
    FROM essentials.offices o JOIN cc0486_sel s ON s.office_id = o.id
   WHERE o.vacant_since IS DISTINCT FROM s.vacant_since;
  IF n <> 0 THEN
    RAISE EXCEPTION '3: % of the 2 rows had vacant_since changed. This file clears one column.',
      n;
  END IF;

  -- 4. 🔴🔴 THE GATE'S OWN PREDICATE, RECOMPUTED FOR BOTH DISTRICTS. "offices > 0 AND
  --    active_holders = 0 AND vacant_offices = 0" is DEAD_GEOGRAPHY; after this file each
  --    district must have an active holder, so the shape cannot arise.
  FOR v_seat IN SELECT * FROM cc0486_sel LOOP
    SELECT count(*) INTO n
      FROM essentials.offices o
      JOIN essentials.office_terms t ON t.office_id = o.id
     WHERE o.district_id = v_seat.district_id_self
       AND t.term_start IS NOT NULL AND t.term_start <= CURRENT_DATE
       AND (t.term_end IS NULL OR t.term_end >= CURRENT_DATE);
    IF n < 1 THEN
      RAISE EXCEPTION '4: % has no active holder after this file, so its district now reads '
                      'DEAD_GEOGRAPHY — offices > 0, active_holders = 0, vacant_offices = 0. '
                      'That gate runs on master and fails on the next pull request.', v_seat.seat;
    END IF;
  END LOOP;

  -- 5. The 238 unflagged drift baseline did not move, and neither seat is in the view.
  --    CC_0483 gave both their first ever term, so they left offices_missing_terms then.
  --    🔴 NEVER RAISE IT.
  SELECT count(*) INTO n FROM essentials.offices_missing_terms m
    JOIN essentials.offices o2 ON o2.id = m.office_id WHERE NOT o2.is_vacant;
  IF n <> b.missing_unflagged THEN
    RAISE EXCEPTION '5: the unflagged offices_missing_terms count moved % -> %.',
      b.missing_unflagged, n;
  END IF;

  SELECT count(*) INTO n FROM essentials.offices_missing_terms m
    JOIN cc0486_sel s ON s.office_id = m.office_id;
  IF n <> 0 THEN
    RAISE EXCEPTION '5: % of the 2 seats is in offices_missing_terms. CC_0483 gave each its '
                    'first term, so neither should be — and unflagging an office that IS in the '
                    'view would raise the baseline.', n;
  END IF;

  -- 6. Both seats now read as held, by the people CC_0483 seated.
  SELECT count(*) INTO n
    FROM essentials.office_current_holder och JOIN cc0486_sel s ON s.office_id = och.office_id
   WHERE och.politician_id IS NOT NULL;
  IF n <> 2 THEN
    RAISE EXCEPTION '6: % of the 2 seats answers office_current_holder with a person.', n;
  END IF;

  RAISE NOTICE 'CC_0486 OK: is_vacant cleared on the 1st Franklin District and the 17th '
               'Middlesex District (true -> false on both; vacant_since left at 2026-01-20 and '
               '2026-03-19), on a day when both are held under CC_0483''s terms, so neither '
               'district can read DEAD_GEOGRAPHY; drift baseline % held.', b.missing_unflagged;
END $$;
-- ▲ CC_0486
SELECT cron.unschedule('dated-act-cc-0486');
$job_cc_0486$);

SELECT cron.schedule('dated-act-cc-0622', '15 0 6-9 1 *', $job_cc_0622$
DO $window$ BEGIN
  IF CURRENT_DATE < DATE '2027-01-06' OR CURRENT_DATE >= DATE '2027-02-01' THEN
    RAISE EXCEPTION 'dated-act-cc-0622: today is %, outside its window from 2027-01-06 to 2027-01-31', CURRENT_DATE;
  END IF;
END $window$;
-- ▼ CC_0622_ma_16th_middlesex_clear_is_vacant_2027_01_06.sql
CREATE TEMP TABLE cc0622_seat ON COMMIT DROP AS
SELECT 'd58c7412-efc9-45f1-bc9f-ffb2b1f463e4'::uuid AS office_id,
       'a33998d3-b981-428a-a206-83617ffb7d98'::uuid AS term_id,
       '550b73be-a04f-436e-8822-d4e37cd16dda'::uuid AS politician_id,
       'Lorena G. Betts'::text                      AS holder,
       DATE '2026-08-02'                            AS was_vacant_since;

CREATE TEMP TABLE cc0622_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.offices WHERE is_vacant) AS flagged,
       (SELECT count(*) FROM essentials.offices)                 AS offices,
       (SELECT count(*) FROM essentials.office_terms)            AS terms;

DO $cc0622p$
DECLARE n bigint;
BEGIN
  -- P1 — the date.
  IF CURRENT_DATE < DATE '2027-01-06' THEN
    RAISE EXCEPTION 'CC_0622 P1: today is %. The 16th Middlesex is empty until 2027-01-06; clearing the flag now '
                    'makes its district DEAD_GEOGRAPHY. Wait for the date; do not relax this gate.', CURRENT_DATE;
  END IF;

  -- P2 — the pinned id still names the 16th Middlesex House seat, and it is the district's only office.
  SELECT count(*) INTO n
    FROM cc0622_seat s
    JOIN essentials.offices o   ON o.id = s.office_id
    JOIN essentials.districts d ON d.id = o.district_id
   WHERE lower(d.state) = 'ma' AND d.district_type = 'STATE_LOWER' AND d.geo_id = '25074'
     AND d.label = '16th Middlesex District'
     AND (SELECT count(*) FROM essentials.offices o2 WHERE o2.district_id = d.id) = 1;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0622 P2: the pinned office is not the single STATE_LOWER office of the 16th Middlesex '
                    'District (MA geo_id 25074)';
  END IF;

  -- P3 — the values about to be overwritten are the ones the header records.
  SELECT count(*) INTO n
    FROM cc0622_seat s JOIN essentials.offices o ON o.id = s.office_id
   WHERE o.is_vacant AND (o.vacant_since AT TIME ZONE 'UTC')::date = s.was_vacant_since;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0622 P3: the office is not flagged vacant since 2026-08-02. Already applied, or changed by '
                    'somebody else: read the row before writing over it.';
  END IF;

  -- P4 — 🔴 the safety property: the pinned term, held by the pinned person, covers TODAY, and is the only one.
  SELECT count(*) INTO n
    FROM cc0622_seat s
    JOIN essentials.office_terms t ON t.id = s.term_id AND t.office_id = s.office_id
    JOIN essentials.politicians p  ON p.id = t.politician_id AND p.id = s.politician_id AND p.full_name = s.holder
   WHERE t.term_start IS NOT NULL AND t.term_start <= CURRENT_DATE
     AND (t.term_end IS NULL OR t.term_end >= CURRENT_DATE);
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0622 P4: Lorena G. Betts does not hold the 16th Middlesex today under the term CC_0483 '
                    'wrote. Do NOT clear the flag on an empty seat; read the office''s terms.';
  END IF;
END
$cc0622p$;

UPDATE essentials.offices o
   SET is_vacant = false, vacant_since = NULL
  FROM cc0622_seat s
 WHERE o.id = s.office_id;

DO $cc0622v$
DECLARE n bigint; b record;
BEGIN
  SELECT * INTO b FROM cc0622_before;

  -- V1 — the end state.
  SELECT count(*) INTO n FROM cc0622_seat s JOIN essentials.offices o ON o.id = s.office_id
   WHERE NOT o.is_vacant AND o.vacant_since IS NULL;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0622 V1: the office is still flagged, or still carries vacant_since';
  END IF;

  -- V2 — exactly one flag fell repo-wide; no office or term row came or went. Deltas, never totals.
  SELECT count(*) INTO n FROM essentials.offices WHERE is_vacant;
  IF n <> b.flagged - 1 THEN
    RAISE EXCEPTION 'CC_0622 V2: flagged offices went % -> %, expected a fall of exactly 1', b.flagged, n;
  END IF;
  SELECT count(*) INTO n FROM essentials.offices;
  IF n <> b.offices THEN
    RAISE EXCEPTION 'CC_0622 V2: offices went % -> %', b.offices, n;
  END IF;
  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> b.terms THEN
    RAISE EXCEPTION 'CC_0622 V2: office_terms went % -> %; this file seats nobody', b.terms, n;
  END IF;

  -- V3 — the read path answers with the winner, so the district has an active holder and cannot read
  -- DEAD_GEOGRAPHY. Asked of the view the API reads, not of office_terms.
  SELECT count(*) INTO n
    FROM cc0622_seat s
    JOIN essentials.office_current_holder och ON och.office_id = s.office_id AND och.politician_id = s.politician_id
    JOIN essentials.politicians p ON p.id = och.politician_id AND p.is_active;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0622 V3: office_current_holder does not answer the 16th Middlesex with an active Lorena G. '
                    'Betts; the district would read DEAD_GEOGRAPHY';
  END IF;

  RAISE NOTICE 'CC_0622 OK: MA 16th Middlesex unflagged, held by Lorena G. Betts; flagged offices % -> %.',
    b.flagged, b.flagged - 1;
END
$cc0622v$;
-- ▲ CC_0622
SELECT cron.unschedule('dated-act-cc-0622');
$job_cc_0622$);

DO $v$
DECLARE n int;
BEGIN
  -- V1 — six active jobs, on their schedules, run by postgres, each carrying its own act and its own removal.
  SELECT count(*) INTO n FROM cron.job j
    JOIN (VALUES
      ('dated-act-cc-0590', '5 0 1-9 1 *', 'CC_0590'),
      ('dated-act-cc-0626', '5 0 2-9 1 *', 'CC_0626'),
      ('dated-act-cc-0621', '5 0 3-9 1 *', 'CC_0621'),
      ('dated-act-cc-0455', '15 0 3-9 1 *', 'CC_0455'),
      ('dated-act-cc-0486', '5 0 6-9 1 *', 'CC_0486'),
      ('dated-act-cc-0622', '15 0 6-9 1 *', 'CC_0622')
    ) AS w(jobname, schedule, act) ON w.jobname = j.jobname AND w.schedule = j.schedule
   WHERE j.active AND j.username = 'postgres' AND j.database = current_database()
     AND position('▲ ' || w.act IN j.command) > 0
     AND position('cron.unschedule(''' || w.jobname || ''')' IN j.command) > 0;
  IF n <> 6 THEN RAISE EXCEPTION 'CC_0630 V1: % of 6 dated acts are scheduled as written', n; END IF;
  RAISE NOTICE 'CC_0630 OK: six dated acts scheduled, first run 2027-01-01 00:05 UTC. Nothing changed today.';
END $v$;

COMMIT;
