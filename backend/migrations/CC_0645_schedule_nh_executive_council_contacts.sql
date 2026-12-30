-- CC_0645: office contact details for the 4 new New Hampshire Executive Councilors, added by pg_cron on 2027-01-07.
--
-- STATUS: APPLIED to prod 2026-12-30 as postgres (ev_api cannot schedule). The stored command matches this file by md5. Rehearsed and
--   rolled back: it refuses today, and as if due adds 4 contacts. ⛔ Do not add the contacts by hand while the job exists.
-- WHY SCHEDULED: these are the OFFICE's details. Until January 7 they still reach the outgoing councilors.
-- Job dated-act-cc-0645, first run 2027-01-07 20:30 UTC (3:30pm in Concord, after the 11:30am inauguration), then daily to
-- January 16. One transaction: a refusal writes nothing, keeps the job and tries again the next day. It refuses if anybody does
-- not hold the seat, or already has contact details. It removes itself when it succeeds. It cannot see who was sworn in.
-- SOURCE: https://www.council.nh.gov/ (page footer, on every district page), read 2026-12-30. The council prints one shared
-- phone, email and address for all five councilors. The city is held in address3, as existing rows do.
-- CHECK after the date: SELECT jobname FROM cron.job WHERE jobname = 'dated-act-cc-0645'; a finished act is gone.
-- ROLLBACK: SELECT cron.unschedule('dated-act-cc-0645'); once it has run, delete the contacts whose source ends '(CC_0645)'
--   and the addresses of the same people.
-- @profile-decision: no-newcomer — seats nobody
BEGIN;

DO $p$
BEGIN
  IF CURRENT_DATE >= DATE '2027-01-07' THEN RAISE EXCEPTION 'CC_0645 P1: today is %; do it by hand', CURRENT_DATE; END IF;
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'dated-act-cc-0645') THEN RAISE EXCEPTION 'CC_0645 P2: the job already exists'; END IF;
  IF current_setting('cron.use_background_workers') <> 'off' OR current_setting('cron.timezone') <> 'GMT' THEN
    RAISE EXCEPTION 'CC_0645 P3: pg_cron settings changed; re-check that a command is one transaction and times are UTC';
  END IF;
END $p$;

SELECT cron.schedule('dated-act-cc-0645', '30 20 7-16 1 *', $job$
DO $window$ BEGIN
  IF CURRENT_DATE < DATE '2027-01-07' OR CURRENT_DATE >= DATE '2027-02-01' THEN
    RAISE EXCEPTION 'CC_0645: today is %, outside its window from 2027-01-07 to 2027-01-31', CURRENT_DATE;
  END IF;
END $window$;
CREATE TEMP TABLE cc_0645_in (pid uuid, name text, district int) ON COMMIT DROP;
INSERT INTO cc_0645_in VALUES
  ('8c159f53-b37b-40a3-a465-235e04ee08bd', 'Luz Bay', 1),
  ('75f1c633-3fbd-40b6-92b7-f55db538a948', 'Lisa Kennedy Sheldon', 3),
  ('37e4d54a-19f8-4b87-a1d5-1969ef5fad75', 'Jim O''Connell', 4),
  ('bd94e86c-010f-4493-a519-72eeed4e8b04', 'Melanie Levesque', 5);
DO $$
DECLARE bad text;
BEGIN
  SELECT string_agg(t.name, ', ') INTO bad FROM cc_0645_in t
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_current_holder h
       JOIN essentials.offices o ON o.id = h.office_id AND o.title = 'Executive Councilor, District ' || t.district
       JOIN essentials.districts d ON d.id = o.district_id AND lower(d.state) = 'nh'
       JOIN essentials.politicians p ON p.id = h.politician_id AND p.full_name = t.name
      WHERE h.politician_id = t.pid);
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0645: not in office yet: %', bad; END IF;
  SELECT string_agg(t.name, ', ') INTO bad FROM cc_0645_in t
   WHERE EXISTS (SELECT 1 FROM essentials.politician_contacts c WHERE c.politician_id = t.pid)
      OR EXISTS (SELECT 1 FROM essentials.addresses a WHERE a.politician_id = t.pid);
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0645: already has contact details: %', bad; END IF;
END $$;
INSERT INTO essentials.politician_contacts (politician_id, source, email, phone, contact_type, website_url, contact_synced_at)
SELECT pid, 'https://www.council.nh.gov/district-' || district || ', read 2026-12-30 (CC_0645)', 'gcweb@nh.gov', '(603) 271-3632', 'office',
       'https://www.council.nh.gov/district-' || district, now() FROM cc_0645_in;
INSERT INTO essentials.addresses (politician_id, address1, address2, address3, state, postal_code, phone1, phone2)
SELECT pid, '107 North Main Street', 'State House, Room 207', 'Concord', 'NH', '03301', '(603) 271-3632', '' FROM cc_0645_in;
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM cc_0645_in t
    JOIN essentials.politician_contacts c ON c.politician_id = t.pid AND c.phone = '(603) 271-3632' AND c.contact_type = 'office'
    JOIN essentials.addresses a ON a.politician_id = t.pid AND a.postal_code = '03301';
  IF n <> 4 THEN RAISE EXCEPTION 'CC_0645: % of 4 contacts right', n; END IF;
END $$;
SELECT cron.unschedule('dated-act-cc-0645');
$job$);

COMMIT;
