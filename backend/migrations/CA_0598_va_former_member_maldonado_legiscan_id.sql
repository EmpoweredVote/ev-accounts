-- CA_0598_va_former_member_maldonado_legiscan_id.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (night-53-55-58).
-- APPLIED to prod 2026-12-08 under Chris's blanket overnight permission (apply-migration-file.mjs; read back: 1 manual row).
-- Then filled from disk (legiscan-member-fill.ts --from-disk, no LegiScan query): Maldonado votes 2149 0 -> 2,336,
-- 2237 0 -> 2,840 (cosponsor rows offered 142 / 160, sponsors filled 29 / 42); read back by session_id + politician_id
-- = the vote-file count.
-- Inserts only; overwrites nothing, so there are no old values to record. Rollback:
--   DELETE FROM essentials.legislative_politician_id_map WHERE id_type = 'legiscan' AND source LIKE '%(CA_0598)';
--   then delete the filled rows of these people by politician_id in the sessions named below.
--
-- =============================================================================
-- CA_0598: LegiScan id for former Virginia Delegate Michelle Lopes Maldonado (manual)
-- =============================================================================
-- WHY: bill-history task 53 (.planning/todos/2026-12-08-bill-history-53-va-former-members-maldonado-ebbin.md). Michelle
-- Lopes Maldonado (HD-20, 2024-01-10 to 2026-05-31, resigned) served in the held VA 2025 and 2026 sessions (2149, 2237),
-- but holds no LegiScan row, so none of her votes there were stored. The seat rule cannot pair her: it requires a trusted
-- Open States id, and she holds none (she left before the 2026-11-19 member-id sync, which reads only sitting members).
-- So the row is 'manual': its source names the official page that states her service (ADR 0009; ADR 0010 § 5).
-- NOT HERE: Adam Ebbin (LegiScan 683, SD-39). No politician row of that name exists in essentials.politicians (any
-- office), so he is not held and is skipped (ADR 0010 § 5); no politician is created.
--
-- HELD: each person below has a politician row with a dated term in the seat LegiScan gives (ADR 0010 § 5: a person we
-- hold gets their votes through a trusted id; a person with no politician row is skipped).
--
-- EVIDENCE (no LegiScan query; people files from local copies under .planning/research/legiscan-cache/datasets, hashes
-- for 2149 / 2237 = essentials.legiscan_dataset_state):
--   1. history.house.virginia.gov/members/10005 (the House Clerk's history database, curl 2026-12-08; saved in
--      .planning/research/bill-history/58-former/web/va-hist-10005.html): "Michelle Lopes Maldonado ... Sessions Served:
--      2022 - May 31, 2026"; service by session: District 50 in 2022 and 2023, District 20 in 2024, 2025 and 2026.
--   2. LegiScan people record 23031: "Michelle Maldonado" (first Michelle, last Lopes-Maldonado), Rep, HD-020 in 2237
--      (2149 still prints her old HD-050). Her LegiScan votes run 2024-01-23 to 2026-04-22, inside our dated HD-20 term.
--   3. One Maldonado in every VA file and in our VA legislators; the only other Maldonado legislator we hold is a Puerto
--      Rico legislator (Carmen Irene Maldonado Gonzalez). 23031 is on no politician; she holds no other LegiScan id.
-- Map rows are 'manual' (ADR 0009).
--
-- GATES: PRE — 1 row(s) staged; each person held the LegiScan seat under that family name on the first and the last
-- date LegiScan records a vote by them; the id is on no other person; the person holds no other LegiScan id.
-- POST — exactly one 'manual' row per id, on the right person.
--
-- After apply: legiscan-member-fill.ts --from-disk for sessions 2149 and 2237 (LegiScan-only sessions).

BEGIN;

CREATE TEMP TABLE ca_0598_rows (politician_id uuid, legiscan_id text, district_type text, district_label text,
                               last_name text, legiscan_name text, files text, first_vote date, last_vote date,
                               src text) ON COMMIT DROP;
INSERT INTO ca_0598_rows VALUES
  ('2d985f2a-5823-443b-a8a9-b3dc3a0cd9fd', '23031', 'STATE_LOWER', 'State House District 20', 'Maldonado', 'Michelle Maldonado', '2149 2237', DATE '2024-01-23', DATE '2026-04-22', 'https://history.house.virginia.gov/members/10005 (House Clerk history database, read 2026-12-08): Michelle Lopes Maldonado, District 20 in the 2024, 2025 and 2026 sessions, "Sessions Served: 2022 - May 31, 2026"; LegiScan VA 2149/2237 people file: Michelle Maldonado (Lopes-Maldonado) Rep, HD-020 in 2237 (CA_0598)');

DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca_0598_rows;
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0598 PRE: % rows staged, expected 1', v_n; END IF;

  -- The person held the LegiScan seat, under that family name, on the first and the last date LegiScan has a vote by
  -- them (a dated term, current or closed: these are former members).
  SELECT string_agg(r.legiscan_id || ' ' || r.legiscan_name, ', ') INTO v_bad
    FROM ca_0598_rows r
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_terms ot
       JOIN essentials.offices o ON o.id = ot.office_id JOIN essentials.districts d ON d.id = o.district_id
       JOIN essentials.politicians p ON p.id = ot.politician_id
      WHERE ot.politician_id = r.politician_id AND d.district_type = r.district_type
        AND upper(d.state) IN ('VA', '51') AND d.label = r.district_label AND lower(p.last_name) = lower(r.last_name)
        AND (ot.term_start IS NULL OR ot.term_start::date <= r.first_vote)
        AND (ot.term_end IS NULL OR ot.term_end::date >= r.last_vote));
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0598 PRE: did not hold the LegiScan seat under that name across the vote dates: %', v_bad; END IF;

  -- The id is on no other person.
  SELECT string_agg(m.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca_0598_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id <> r.politician_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0598 PRE: LegiScan id already linked to someone else: %', v_bad; END IF;

  -- The person has no other LegiScan id.
  SELECT string_agg(r.politician_id || ' holds ' || m.id_value, ', ') INTO v_bad
    FROM ca_0598_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.politician_id = r.politician_id AND m.id_value <> r.legiscan_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0598 PRE: politician already holds another LegiScan id: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.politician_id, 'legiscan', r.legiscan_id, now(),
       r.src,
       'manual'
  FROM ca_0598_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                    WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id);

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca_0598_rows r
   WHERE (SELECT count(*) FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id) <> 1
      OR NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id = r.politician_id
             AND m.match_method = 'manual' AND m.source LIKE '%(CA_0598)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0598 POST: not exactly one manual row on the right person for: %', v_bad; END IF;
  RAISE NOTICE 'CA_0598 OK: 1 former VA legislator(s) hold their LegiScan id (manual)';
END $$;

COMMIT;
