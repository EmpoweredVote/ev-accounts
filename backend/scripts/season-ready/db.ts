/**
 * season:ready's database reads (spec 2026-12-12 §9.2, §9.3). The snapshot (`readinessSnapshot`, its SQL and types)
 * moved to `src/lib/seasonReadiness.ts` in Task 10 so the open-season route can import it; it is re-exported here
 * unchanged. The route re-reads the same snapshot at the press and refuses on any difference from the stored record.
 */
import { READINESS_TABLE, type Client, type Snapshot } from '../../src/lib/seasonReadiness.js';

export {
  readinessSnapshot,
  READINESS_TABLE,
  SNAPSHOT_SQL,
  type Client,
  type Query,
  type Snapshot,
  type SnapshotTopic,
} from '../../src/lib/seasonReadiness.js';

/**
 * The readiness record (spec §9.3). The table is created by migration CA_0740 (RLS on; ev_api SELECT and INSERT
 * only, append-only). Never run against production before it is applied.
 */
export type ReadinessRecord = { season_id: string; created_by: string; season_md_sha256: string; snapshot: Snapshot; checks: unknown };

export async function writeReadinessRecord(client: Client, r: ReadinessRecord): Promise<void> {
  await client.query(
    `INSERT INTO ${READINESS_TABLE} (season_id, created_by, season_md_sha256, snapshot, checks) VALUES ($1, $2, $3, $4::jsonb, $5::jsonb)`,
    [r.season_id, r.created_by, r.season_md_sha256, JSON.stringify(r.snapshot), JSON.stringify(r.checks)],
  );
}
