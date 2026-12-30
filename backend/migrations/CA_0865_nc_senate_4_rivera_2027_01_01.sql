-- CA_0865 — North Carolina Senate District 4: seat Jess Rivera from 2027-01-01, and schedule the clearing of the seat's vacancy flag that day.
--
-- APPLIED to production 2026-12-30, with CA_0864 (the other 37 seats, same sources and same term date).
--
-- WHY A JOB: CA_0861 flagged the seat vacant from 2026-12-17 (Buck Newton resigned). A term starts by itself; the flag does not clear by itself, and
--   CC_0455 (2027-01-03 00:15 UTC) refuses while any seat reads held and vacant. Job dated-act-nc-s4-clear runs 00:15 UTC on 2027-01-01, after
--   dated-act-cc-0590 (00:05) and dated-act-cc-0632 (00:10), and before CC_0455 has three tries (1, 2 and 3 January). A refusal writes nothing.
-- WHO: she beat Newton; ballot name "Jessica (Jess) Rivera". The Legislature's own unofficial Senate results list her as well.
-- OLD VALUES: office a7b52e62-d7ec-4abd-af72-b4a4451e2e0f is_vacant true, vacant_since 2026-12-17 (changed by the job, not today).
-- ROLLBACK: SELECT cron.unschedule('dated-act-nc-s4-clear'); delete the term and the politician whose source ends 'CA_0865'.
--
-- @incumbency-decision: no-effect — opens one term on 2027-01-01, after the 2026-11-03 election; we hold no race for this seat
-- @profile-decision: follow-up — Jess Rivera needs a photo and office contacts, once the Legislature publishes her member page

BEGIN;

DO $p$
DECLARE n int;
BEGIN
  IF CURRENT_DATE >= DATE '2027-01-01' THEN RAISE EXCEPTION 'CA_0865 P0: today is %; seat her and clear the flag by hand', CURRENT_DATE; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts d ON d.id = o.district_id AND d.district_type = 'STATE_UPPER' AND d.geo_id = '37004'
   WHERE o.id = 'a7b52e62-d7ec-4abd-af72-b4a4451e2e0f' AND o.is_vacant AND (o.vacant_since AT TIME ZONE 'UTC')::date = '2026-12-17'
     AND (SELECT array_agg(t.term_end) FROM essentials.office_terms t WHERE t.office_id = o.id) = ARRAY[DATE '2026-12-16'];
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0865 P1: Senate 4 is not the vacant seat CA_0861 left'; END IF;
  SELECT count(*) INTO n FROM essentials.politicians WHERE lower(last_name) = 'rivera' AND lower(first_name) LIKE 'jess%';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0865 P2: a Jess Rivera row already exists'; END IF;
END $p$;

INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
VALUES ('ff8c0785-30fa-584b-b218-3e12dd373bf9', 'Jess Rivera', 'Jess', 'Rivera', true, 'NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: Senate District 4, Jessica (Jess) Rivera, 37,821 votes (51.16%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9. CA_0865', 'manual');
SELECT essentials.seat_officeholder('a7b52e62-d7ec-4abd-af72-b4a4451e2e0f', 'ff8c0785-30fa-584b-b218-3e12dd373bf9', DATE '2027-01-01', 'NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: Senate District 4, Jessica (Jess) Rivera, 37,821 votes (51.16%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9. CA_0865', 'elected');

SELECT cron.schedule('dated-act-nc-s4-clear', '15 0 1-9 1 *', $job$
DO $act$
DECLARE n int;
BEGIN
  IF CURRENT_DATE < DATE '2027-01-01' OR CURRENT_DATE >= DATE '2027-02-01' THEN RAISE EXCEPTION 'dated-act-nc-s4-clear: today is %, outside January 2027', CURRENT_DATE; END IF;
  UPDATE essentials.offices o SET is_vacant = false, vacant_since = NULL
   WHERE o.id = 'a7b52e62-d7ec-4abd-af72-b4a4451e2e0f' AND o.is_vacant AND (o.vacant_since AT TIME ZONE 'UTC')::date = DATE '2026-12-17'
     AND EXISTS (SELECT 1 FROM essentials.office_current_holder h JOIN essentials.politicians p ON p.id = h.politician_id AND p.is_active
                  WHERE h.office_id = o.id AND h.politician_id = 'ff8c0785-30fa-584b-b218-3e12dd373bf9');
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'dated-act-nc-s4-clear: Rivera does not hold a flagged Senate 4 today; read the seat'; END IF;
END $act$;
SELECT cron.unschedule('dated-act-nc-s4-clear');
$job$);

DO $v$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2027-01-01') h WHERE h.office_id = 'a7b52e62-d7ec-4abd-af72-b4a4451e2e0f' AND h.politician_id = 'ff8c0785-30fa-584b-b218-3e12dd373bf9';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0865 V1: Senate 4 does not show Rivera on 2027-01-01'; END IF;
  SELECT count(politician_id) INTO n FROM essentials.office_current_holder WHERE office_id = 'a7b52e62-d7ec-4abd-af72-b4a4451e2e0f';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0865 V2: Senate 4 shows a holder today'; END IF;
  SELECT count(*) INTO n FROM cron.job WHERE jobname = 'dated-act-nc-s4-clear' AND active AND username = 'postgres' AND database = current_database() AND schedule = '15 0 1-9 1 *';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0865 V3: the clearing job is not scheduled as written'; END IF;
  RAISE NOTICE 'CA_0865 OK: Jess Rivera holds Senate 4 from 2027-01-01; the flag clears at 00:15 UTC that day';
END $v$;

COMMIT;
