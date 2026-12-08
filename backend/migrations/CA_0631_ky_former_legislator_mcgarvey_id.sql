-- CA_0631_ky_former_legislator_mcgarvey_id.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4.x KY, p4 run W6).
--
-- =============================================================================
-- CA_0631: manual Open States person id for Morgan McGarvey, former Kentucky senator, now U.S. Representative (KY-3)
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5, amendment 2026-12-05). The KY backfill (Open States 2017RS-2024RS and
-- specials, bill-history 4.x KY) skips former members we do not hold. McGarvey holds an office we track, and his office's own
-- page states his legislative service. Never by name alone: the row names the page read.
--
--   Morgan McGarvey (9c8e165b-9079-4ed2-ad0a-0a9d98fd9931, U.S. Representative KY-3; bioguide M001220)
--     Open States ocd-person/9983a801-0a07-4d17-bca0-afb9576ebe69 "Morgan McGarvey" (Kentucky Senate; photo senate119.jpg).
--     https://mcgarvey.house.gov/about (read 2026-12-08, sha256 in .planning/research/bill-history/4-ky/pages/sha256.txt):
--     "before being elected to Congress, served for a decade in the Kentucky State Senate, including four years as the
--     Minority Leader of the Senate Democratic Caucus." The Senate roll calls of 2020RS-2022SS list one McGarvey
--     (21RS SB 131 vote_history.pdf). 1,144 votes, 174 sponsorships in 2020RS-2022SS (dry run). He holds no Open States id
--     today, and the id is held by no one.
--
-- WHAT THIS DOES: inserts 1 row (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — the politician exists with the expected name; the id is held by no one (or by this file on a re-run).
--   POST — the row present, 'manual', tagged; exactly 1 map row carries the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0631_ky_former_legislator_mcgarvey_id.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_name text; v_bad text;
BEGIN
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '9c8e165b-9079-4ed2-ad0a-0a9d98fd9931';
  IF v_name IS NULL OR v_name NOT LIKE '%McGarvey%' THEN RAISE EXCEPTION 'CA_0631 PRE: politician 9c8e165b is %, expected McGarvey', coalesce(v_name, 'missing'); END IF;
  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'openstates' AND m.id_value = 'ocd-person/9983a801-0a07-4d17-bca0-afb9576ebe69'
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0631)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0631 PRE: id already held: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
VALUES
  ('9c8e165b-9079-4ed2-ad0a-0a9d98fd9931', 'openstates', 'ocd-person/9983a801-0a07-4d17-bca0-afb9576ebe69', 'manual',
   'manual: KY Open States record "Morgan McGarvey" (Kentucky Senate) checked 2026-12-08 against https://mcgarvey.house.gov/about ("served for a decade in the Kentucky State Senate, including four years as the Minority Leader"); bill-history 4.x KY (CA_0631)',
   now())
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'openstates' AND match_method = 'manual' AND source LIKE '%(CA_0631)'
     AND politician_id = '9c8e165b-9079-4ed2-ad0a-0a9d98fd9931' AND id_value = 'ocd-person/9983a801-0a07-4d17-bca0-afb9576ebe69';
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0631 POST: % of 1 row present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0631)';
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0631 POST: % map rows carry the CA_0631 tag, expected 1', v_n; END IF;
  RAISE NOTICE 'CA_0631 OK: McGarvey holds his Open States id (manual)';
END $$;

COMMIT;
