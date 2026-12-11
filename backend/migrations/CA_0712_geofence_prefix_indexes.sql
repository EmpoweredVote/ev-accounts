-- Migration CA_0712: two small indexes so the council-boundary vintage check stops reading the whole
-- geofence_boundaries table on every call
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-10 (ops worker; Chris
-- approved fixing the boundary lookup, 2026-12-10).
--
-- WHY: job-health rule (l)'s first measurement (#2158, CA_0706; pg_stat_statements since 2026-12-08 02:38 UTC) put
--   this query at the top: 534 GB read from disk in 2,304 calls, ~234 MB a call.
--     SELECT (regexp_match(coalesce(ocd_id, geo_id, ''), '(\d+)$'))[1] AS district, ST_AsGeoJSON(geometry), source
--       FROM essentials.geofence_boundaries WHERE coalesce(ocd_id, geo_id, '') LIKE $1 || '%'
--   It is NOT address search. It is scripts/check-council-district-vintage.mjs (CI job "address-search
--   reachability", step "Check council district boundaries still match their authority"), once per REGISTRY entry
--   (12) on every master push and the nightly schedule. No index serves the expression, and the database collation
--   is en_US.UTF-8, so a plain btree could not serve a LIKE prefix anyway: EXPLAIN (no ANALYZE) on prod is a Seq Scan
--   of the whole 250 MB heap. The same script's ungated sweep (`mtfcc LIKE 'X%' OR mtfcc = 'G5200V26'`, 44.5 GB in
--   192 calls) is a Seq Scan for the same reason: no index leads with mtfcc.
--
-- WHAT: two btree indexes with pattern operator classes, so a LIKE 'prefix%' becomes an index range scan:
--   idx_geofence_boundaries_ocd_or_geo_id_pattern  (coalesce(ocd_id, geo_id, '') text_pattern_ops) — the per-layer
--       query. The expression is written exactly as the script writes it; the planner matches it only then.
--   idx_geofence_boundaries_mtfcc_pattern          (mtfcc varchar_pattern_ops) — the sweep; also serves mtfcc = ....
--   Index only: no row, column or query changes. The answer set is unchanged by construction, and was also compared
--   before and after (22 address points through buildDistrictQuery, the 12 vintage layers and the sweep): identical.
--
-- COST, written before applying:
--   IO: CREATE INDEX CONCURRENTLY scans the heap twice per index: about 4 x 250 MB = ~1 GB, once. Neither expression
--     reads geometry, so the 1.5 GB TOAST is not read. Each index is a few MB (geo_id btree is 4.4 MB today).
--   Locks: SHARE UPDATE EXCLUSIVE only: reads and writes go on. A build waits for open write transactions on the
--     table (boundary loaders); lock_timeout 10s below makes it give up rather than queue DDL behind it.
--   No geofence_version bump (CC_0511's trigger is on INSERT/UPDATE/DELETE/TRUNCATE), so no warm-up is owed.
--
-- UNDO:
--   DROP INDEX CONCURRENTLY IF EXISTS essentials.idx_geofence_boundaries_ocd_or_geo_id_pattern;
--   DROP INDEX CONCURRENTLY IF EXISTS essentials.idx_geofence_boundaries_mtfcc_pattern;
--
-- CRITICAL: CREATE INDEX CONCURRENTLY cannot run inside a transaction block, so this file has NO BEGIN/COMMIT and
--   the dry-run and apply tools (which wrap one transaction) cannot run it. Apply it outside a transaction, as
--   CA_0468 was:
--       psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f migrations/CA_0712_geofence_prefix_indexes.sql
--   Do NOT use psql -1 / --single-transaction.
--
-- STATUS: APPLIED 2026-12-10 23:46 UTC (psql, outside a transaction; 1.4 s; post-verify ok). Post-verify watched failing
--   first: before the build (index missing), with a wrong index name, and with a leading-% pattern (Seq Scan).
--   Measured from pg_stat_statements on the real script run right after (npm run check:district-vintage):
--     per-layer query: 234 MB read from disk a call before -> ~0.2 MB after (279 blocks over 12 calls);
--     ungated sweep:   232 MB read a call before -> ~5 MB after (1,278 blocks over 2 calls).
--
-- Idempotent: IF NOT EXISTS. An interrupted build leaves an INVALID index of the same name, which IF NOT EXISTS would
-- then skip: the post-verify refuses that case. Drop it and re-run.

SET lock_timeout = '10s';
SET statement_timeout = '10min';

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_geofence_boundaries_ocd_or_geo_id_pattern
  ON essentials.geofence_boundaries USING btree ((coalesce(ocd_id, geo_id, '')) text_pattern_ops);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_geofence_boundaries_mtfcc_pattern
  ON essentials.geofence_boundaries USING btree (mtfcc varchar_pattern_ops);

-- Post-verify: both indexes exist and are valid, and the two vintage-check queries now plan on them (EXPLAIN only).
DO $$
DECLARE
  v_name text;
  v_line text;
  v_plan text;
BEGIN
  FOREACH v_name IN ARRAY ARRAY['essentials.idx_geofence_boundaries_ocd_or_geo_id_pattern',
                                'essentials.idx_geofence_boundaries_mtfcc_pattern'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_index WHERE indexrelid = to_regclass(v_name) AND indisvalid AND indisready) THEN
      RAISE EXCEPTION 'CA_0712: % is missing or INVALID (an interrupted build?). Drop it and re-run.', v_name;
    END IF;
  END LOOP;

  v_plan := '';
  FOR v_line IN EXECUTE $q$EXPLAIN SELECT source FROM essentials.geofence_boundaries
                            WHERE coalesce(ocd_id, geo_id, '') LIKE 'sf-supervisor-district-' || '%'$q$ LOOP
    v_plan := v_plan || v_line || E'\n';
  END LOOP;
  IF v_plan NOT LIKE '%idx_geofence_boundaries_ocd_or_geo_id_pattern%' THEN
    RAISE EXCEPTION 'CA_0712: the per-layer vintage query does not use the new index:%', E'\n' || v_plan;
  END IF;

  v_plan := '';
  FOR v_line IN EXECUTE $q$EXPLAIN SELECT source, count(*) FROM essentials.geofence_boundaries
                            WHERE (mtfcc LIKE 'X%' OR mtfcc = 'G5200V26') GROUP BY source$q$ LOOP
    v_plan := v_plan || v_line || E'\n';
  END LOOP;
  IF v_plan NOT LIKE '%idx_geofence_boundaries_mtfcc_pattern%' THEN
    RAISE EXCEPTION 'CA_0712: the ungated sweep does not use the new index:%', E'\n' || v_plan;
  END IF;
  RAISE NOTICE 'CA_0712: both indexes valid; both vintage-check queries plan on them';
END $$;
