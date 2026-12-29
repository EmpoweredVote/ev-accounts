-- CC_0632_schedule_four_in_county_vacancy_flags.sql
-- CC_0632: schedule, through pg_cron, the vacancy flag for four Indiana county seats on 2027-01-01 (00:10 UTC, which is
-- 4:10pm Pacific on 2026-12-31). Same pattern as CC_0630: a refusal writes nothing and retries daily to 9 January;
-- the job removes itself when it succeeds.
--
-- WHY. CC_0550 closed these terms on 2026-12-31 because each holder won another county office. No flag could be set then,
-- because the seats are still held. Without the flag each seat drops out of address search on 2027-01-01.
--   Gibson auditor (Watkins -> treasurer) · Madison commissioner D2 (Gardner -> treasurer)
--   Miami council at-large (Sailors -> District 3) · Tipton council at-large (Retherford -> commissioner D1)
-- 🔴 NO SUCCESSOR FOUND, WHICH IS NOT "NO SUCCESSOR". Searches on 2026-12-29 found no caucus result for any of the four. A
-- party may have chosen one already, so check each county's page in January and seat whoever it names.
-- A seat that gets a new term before the job runs is left alone.
-- @profile-decision: no-newcomer — seats nobody
BEGIN;

DO $p$
DECLARE n int;
BEGIN
  IF CURRENT_DATE >= DATE '2027-01-01' THEN RAISE EXCEPTION 'CC_0632 P1: today is %; flag the seats by hand', CURRENT_DATE; END IF;
  SELECT count(*) INTO n FROM cron.job WHERE jobname = 'dated-act-cc-0632';
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0632 P2: the job already exists'; END IF;
  IF current_setting('cron.use_background_workers') <> 'off' OR current_setting('cron.timezone') <> 'GMT' THEN
    RAISE EXCEPTION 'CC_0632 P3: pg_cron settings changed; re-check that a command is one transaction and times are UTC';
  END IF;
  SELECT count(*) INTO n FROM (VALUES
    ('1580e2f3-558f-5650-a771-40b7fc6b273b'::uuid, 'd401fa15-bb26-518c-a319-183098dba658'::uuid, 'Gibson auditor'),
    ('ba0aaafb-7c2c-5d0d-87f2-1d66c0c4e072'::uuid, '7314ce68-788c-5a36-8086-e88a14d68143'::uuid, 'Madison commissioner District 2'),
    ('505c2822-4e90-5c5b-959d-2266e39e4304'::uuid, '3c5b1d69-d59d-5b7f-b7d7-5d6a951f5527'::uuid, 'Miami council at-large'),
    ('d4ecd6ce-9fbc-57bb-a364-ecc041c22743'::uuid, '79c89add-1480-5f1e-8dd5-f14d66be9e29'::uuid, 'Tipton council at-large')) AS v(id, prior, label)
    JOIN essentials.offices o ON o.id = v.id AND NOT o.is_vacant
    JOIN essentials.office_terms t ON t.office_id = v.id AND t.politician_id = v.prior AND t.term_end = DATE '2026-12-31'
   WHERE (SELECT count(*) FROM essentials.office_terms x WHERE x.office_id = v.id) = 1;
  IF n <> 4 THEN RAISE EXCEPTION 'CC_0632 P4: % of 4 seats have the single outgoing term measured', n; END IF;
END $p$;

SELECT cron.schedule('dated-act-cc-0632', '10 0 1-9 1 *', $job$
DO $body$
DECLARE bad text;
BEGIN
  IF CURRENT_DATE < DATE '2027-01-01' OR CURRENT_DATE >= DATE '2027-02-01' THEN
    RAISE EXCEPTION 'dated-act-cc-0632: today is %, outside its window from 2027-01-01 to 2027-01-31', CURRENT_DATE;
  END IF;
  UPDATE essentials.offices o SET is_vacant = true, vacant_since = DATE '2027-01-01'
   WHERE o.id IN ('1580e2f3-558f-5650-a771-40b7fc6b273b', 'ba0aaafb-7c2c-5d0d-87f2-1d66c0c4e072', '505c2822-4e90-5c5b-959d-2266e39e4304', 'd4ecd6ce-9fbc-57bb-a364-ecc041c22743') AND NOT o.is_vacant
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms t WHERE t.office_id = o.id AND (t.term_end IS NULL OR t.term_end >= DATE '2027-01-01'));
  SELECT string_agg(v.label, ', ') INTO bad FROM (VALUES
    ('1580e2f3-558f-5650-a771-40b7fc6b273b'::uuid, 'd401fa15-bb26-518c-a319-183098dba658'::uuid, 'Gibson auditor'),
    ('ba0aaafb-7c2c-5d0d-87f2-1d66c0c4e072'::uuid, '7314ce68-788c-5a36-8086-e88a14d68143'::uuid, 'Madison commissioner District 2'),
    ('505c2822-4e90-5c5b-959d-2266e39e4304'::uuid, '3c5b1d69-d59d-5b7f-b7d7-5d6a951f5527'::uuid, 'Miami council at-large'),
    ('d4ecd6ce-9fbc-57bb-a364-ecc041c22743'::uuid, '79c89add-1480-5f1e-8dd5-f14d66be9e29'::uuid, 'Tipton council at-large')) AS v(id, prior, label)
    JOIN essentials.offices o ON o.id = v.id
    LEFT JOIN essentials.office_current_holder h ON h.office_id = v.id
   WHERE o.is_vacant = (h.politician_id IS NOT NULL) OR h.politician_id = v.prior;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'dated-act-cc-0632: flag and holder disagree for: %', bad; END IF;
END $body$;
SELECT cron.unschedule('dated-act-cc-0632');
$job$);

DO $v$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM cron.job WHERE jobname = 'dated-act-cc-0632' AND active AND schedule = '10 0 1-9 1 *' AND database = current_database();
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0632 V1: the job is not scheduled as written'; END IF;
  RAISE NOTICE 'CC_0632 OK: job scheduled, first run 2027-01-01 00:10 UTC. Nothing changed today.';
END $v$;

COMMIT;
