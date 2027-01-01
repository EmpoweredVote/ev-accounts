-- CC_0652 — schedule, through pg_cron, the end of three Oregon vacancy flags on 2027-01-04:
--   Deschutes County commissioner Positions 4 (Rick Russell) and 5 (Morgan Schmidt), Washington County commissioner District 4 (Kipperlyn Sinclair).
--
-- WHY. CA_0842 seated all three from 2027-01-04. Those terms start by themselves; is_vacant is a stored flag and does not change by itself.
--   Left alone, each seat reads held AND vacant. CA_0842's header asks for this by hand on the day; no job did it.
-- JOB dated-act-cc-0652, first run 2027-01-04 00:25 UTC (4:25pm Pacific on January 3, minutes after our data turns the page), then daily
--   to January 12. Same pattern as CC_0630. One transaction: a refusal writes nothing, keeps the job and tries again the next day.
--   It refuses if any of the three does not hold the seat, or if a flag is not the one read today. It removes itself when it succeeds.
--   It cannot see who took the oath.
--
-- SOURCES for January 4 (read 2027-01-01 UTC):
--   Deschutes: the county, "County officials-elect to be sworn in on Monday, Jan. 4", 8:30 a.m., names Russell and Schmidt
--     (deschutescounty.gov/m/newsflash/Home/Detail/374). ORS 204.020(1): a term "commences on the first Monday of January".
--   Washington: the county, "January 4, 2027 – the date that newly elected board members will take office"
--     (washingtoncountyor.gov/bcc/news/2026/12/09/jerry-willey-appointed-chair-washington-county-board-commissioners). The January 5 oath is ceremonial.
--
-- OLD VALUES the job overwrites (read 2027-01-01 05:51 UTC), is_vacant true on all three:
--   0d0747af-dc88-499b-9dbf-01cb9b4823ce  Position 4   vacant_since 2026-01-01  description as below
--   8d25de43-e5f9-44be-b0b3-b26a4f73acd6  Position 5   vacant_since 2026-01-01  description as below
--   4b861c9b-fe5a-43fb-8f18-b0b792fa0b49  District 4   vacant_since 2026-12-08  description NULL
--   Description of Positions 4 and 5, which explained the empty seat: 'Seat created by the 2024 voter-approved expansion of the Deschutes
--   County Board of Commissioners from three to five members; first filled January 2027.' The job sets it to NULL, as on Positions 1 to 3.
-- CHECK after the date: SELECT jobname FROM cron.job WHERE jobname = 'dated-act-cc-0652'; a finished act is gone.
-- ROLLBACK: SELECT cron.unschedule('dated-act-cc-0652'); once it has run, put the values above back.
--
-- NOT HERE: Washington County District 1. Nafisa Fai becomes County Chair on January 4, which empties that seat; its term has no end date yet.
--
-- @incumbency-decision: no-effect — writes no office_terms row
-- @profile-decision: no-newcomer — seats nobody; CA_0842 recorded the profile work owed for these three

BEGIN;

DO $p$
DECLARE n int;
BEGIN
  IF CURRENT_DATE >= DATE '2027-01-04' THEN RAISE EXCEPTION 'CC_0652 P1: today is %; clear the flags by hand', CURRENT_DATE; END IF;
  SELECT count(*) INTO n FROM cron.job WHERE jobname = 'dated-act-cc-0652';
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0652 P2: the job already exists'; END IF;
  IF current_setting('cron.use_background_workers') <> 'off' OR current_setting('cron.timezone') <> 'GMT' THEN
    RAISE EXCEPTION 'CC_0652 P3: pg_cron settings changed; re-check that a command is one transaction and times are UTC';
  END IF;
  SELECT count(*) INTO n FROM (VALUES
    ('0d0747af-dc88-499b-9dbf-01cb9b4823ce'::uuid, 'e59c583f-95e9-4c75-b2dd-3b193665e3b6'::uuid, 'Rick Russell'),
    ('8d25de43-e5f9-44be-b0b3-b26a4f73acd6'::uuid, 'dc4cc3a4-1dcc-4f00-9134-c428d2fc1bd5'::uuid, 'Morgan Schmidt'),
    ('4b861c9b-fe5a-43fb-8f18-b0b792fa0b49'::uuid, '7fc1d7b5-dbed-4c8f-b14f-a05ee8f3a4e4'::uuid, 'Kipperlyn Sinclair')) AS v(office_id, term_id, holder)
    JOIN essentials.offices o ON o.id = v.office_id AND o.is_vacant
    JOIN essentials.office_terms t ON t.id = v.term_id AND t.office_id = o.id AND t.term_start = DATE '2027-01-04' AND t.term_end IS NULL
    JOIN essentials.politicians p ON p.id = t.politician_id AND p.full_name = v.holder AND p.is_active;
  IF n <> 3 THEN RAISE EXCEPTION 'CC_0652 P4: % of 3 seats are flagged with the pinned January 4 term', n; END IF;
END $p$;

SELECT cron.schedule('dated-act-cc-0652', '25 0 4-12 1 *', $job$
DO $body$
DECLARE
  n int;
  flagged_before int;
  flagged_after int;
BEGIN
  IF CURRENT_DATE < DATE '2027-01-04' OR CURRENT_DATE >= DATE '2027-02-01' THEN
    RAISE EXCEPTION 'dated-act-cc-0652: today is %, outside its window from 2027-01-04 to 2027-01-31', CURRENT_DATE;
  END IF;
  SELECT count(*) INTO flagged_before FROM essentials.offices WHERE is_vacant;

  UPDATE essentials.offices o SET is_vacant = false, vacant_since = NULL, description = NULL
    FROM (VALUES
      ('0d0747af-dc88-499b-9dbf-01cb9b4823ce'::uuid, 'e59c583f-95e9-4c75-b2dd-3b193665e3b6'::uuid, DATE '2026-01-01', 'Rick Russell'),
      ('8d25de43-e5f9-44be-b0b3-b26a4f73acd6'::uuid, 'dc4cc3a4-1dcc-4f00-9134-c428d2fc1bd5'::uuid, DATE '2026-01-01', 'Morgan Schmidt'),
      ('4b861c9b-fe5a-43fb-8f18-b0b792fa0b49'::uuid, '7fc1d7b5-dbed-4c8f-b14f-a05ee8f3a4e4'::uuid, DATE '2026-12-08', 'Kipperlyn Sinclair')
    ) AS v(office_id, term_id, was_since, holder)
    JOIN essentials.office_terms t ON t.id = v.term_id AND t.office_id = v.office_id
    JOIN essentials.politicians p ON p.id = t.politician_id AND p.full_name = v.holder AND p.is_active
    JOIN essentials.office_current_holder h ON h.office_id = v.office_id AND h.politician_id = t.politician_id
   WHERE o.id = v.office_id AND o.is_vacant AND (o.vacant_since AT TIME ZONE 'UTC')::date = v.was_since
     AND (o.description IS NULL OR o.description LIKE 'Seat created by the 2024 voter-approved expansion of the Deschutes County Board%');
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 3 THEN RAISE EXCEPTION 'dated-act-cc-0652: % of 3 seats are held by the expected person and flagged as read on 2027-01-01', n; END IF;

  SELECT count(*) INTO flagged_after FROM essentials.offices WHERE is_vacant;
  IF flagged_after <> flagged_before - 3 THEN
    RAISE EXCEPTION 'dated-act-cc-0652: flagged offices went % -> %, expected a fall of 3', flagged_before, flagged_after;
  END IF;
  RAISE NOTICE 'dated-act-cc-0652 OK: three Oregon seats held and no longer flagged vacant';
END $body$;
SELECT cron.unschedule('dated-act-cc-0652');
$job$);

DO $v$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM cron.job WHERE jobname = 'dated-act-cc-0652' AND active AND username = 'postgres'
     AND schedule = '25 0 4-12 1 *' AND database = current_database();
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0652 V1: the job is not scheduled as written'; END IF;
  RAISE NOTICE 'CC_0652 OK: job scheduled, first run 2027-01-04 00:25 UTC. Nothing changed today.';
END $v$;

COMMIT;
