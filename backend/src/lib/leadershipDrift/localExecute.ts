/**
 * leadershipDrift/localExecute — the database half for the local bodies: read our rows, the bodies' seated members
 * and last week's Bloomington reading, and write a plan's changes inside the caller's transaction with a post-check.
 * Never deletes. Touches only local rows (chamber IS NULL) of the titles in localBodies.ts, and the officer roles on
 * the two full-body committees.
 *
 * Membership roles (legislative_committee_memberships on the full-body committee, e.g. 'chair'): kept in step with
 * the leadership rows, in the same transaction, whenever one of the body's titles changes. CA_0442 copied the
 * leadership rows FROM those roles, so a stale 'chair' left there is a second, contradicting record that any future
 * re-derivation would copy back. Only roles this file knows ('member' and the body's officer codes) are changed, and
 * a new officer with no membership row is reported, not given one.
 */
import type { PoolClient } from 'pg';
import { LOCAL_BODIES, type BodyKey, type LocalBody } from './localBodies.js';
import type { BodyHolder, LocalRow, PriorReading, ResolvedLocalChange } from './localPlan.js';

type Q = Pick<PoolClient, 'query'>;

const ALL_TITLES = LOCAL_BODIES.flatMap((b) => b.roles.map((r) => r.title));

export async function readLocalRows(client: Q): Promise<LocalRow[]> {
  const { rows } = await client.query(
    `SELECT l.id, l.politician_id, l.title, l.source, coalesce(p.full_name, '(no politician row)') AS full_name
       FROM essentials.legislative_leadership_roles l
       LEFT JOIN essentials.politicians p ON p.id = l.politician_id
      WHERE l.is_current AND l.chamber IS NULL AND l.title = ANY($1::text[])
      ORDER BY l.title, p.full_name`,
    [ALL_TITLES],
  );
  return rows.map((r) => ({ id: r.id, politicianId: r.politician_id, title: r.title, source: r.source, fullName: r.full_name }));
}

/** Rule L4: each body's current seat holders. A politician-rooted read would fan out per seat, so DISTINCT ON. */
export async function readBodyHolders(client: Q, bodies: LocalBody[] = LOCAL_BODIES): Promise<Map<BodyKey, BodyHolder[]>> {
  const out = new Map<BodyKey, BodyHolder[]>();
  for (const b of bodies) {
    const { rows } = await client.query(
      `SELECT DISTINCT ON (p.id) p.id, p.full_name
         FROM essentials.office_current_holder och
         JOIN essentials.offices o ON o.id = och.office_id
         JOIN essentials.chambers c ON c.id = o.chamber_id
         JOIN essentials.politicians p ON p.id = och.politician_id
        WHERE c.government_id = $1 AND c.name LIKE $2`,
      [b.governmentId, b.chamberLike],
    );
    out.set(b.key, rows.map((r) => ({ politicianId: r.id, fullName: r.full_name })));
  }
  return out;
}

/**
 * For two-weekly-runs: the officers the newest run finished at least six days before `now` read for `body`
 * (ops.job_run_log metrics.local.<body>), or null. Reads through the (job, finished_at) index.
 */
export async function readPriorReading(client: Q, body: BodyKey, now: Date): Promise<PriorReading | null> {
  const { rows } = await client.query(
    `SELECT finished_at, metrics->'local'->$2 AS officers
       FROM ops.job_run_log
      WHERE job = 'leadership-drift' AND finished_at <= $1::timestamptz - interval '6 days'
        AND jsonb_typeof(metrics->'local'->$2) = 'object'
      ORDER BY finished_at DESC LIMIT 1`,
    [now.toISOString(), body],
  );
  if (!rows.length) return null;
  return { finishedAt: new Date(rows[0].finished_at).toISOString(), officers: rows[0].officers };
}

const countFederal = async (client: Q) =>
  Number((await client.query(`SELECT count(*)::int AS n FROM essentials.legislative_leadership_roles WHERE is_current AND chamber IN ('house', 'senate')`)).rows[0].n);

/**
 * Write the changes, sync membership roles, then check the result in the same transaction. Throws on any failed
 * check; the caller rolls back. Returns one line per row written.
 */
export async function executeLocalChanges(client: Q, changes: ResolvedLocalChange[], bodies: LocalBody[] = LOCAL_BODIES): Promise<string[]> {
  const federalBefore = await countFederal(client);
  const done: string[] = [];
  for (const c of changes) {
    for (const e of c.ends) {
      const r = await client.query(
        `UPDATE essentials.legislative_leadership_roles
            SET is_current = false, end_date = $2::date::timestamp AT TIME ZONE 'UTC'
          WHERE id = $1 AND is_current = true AND chamber IS NULL
            AND politician_id IS NOT DISTINCT FROM $3::uuid AND title = $4
          RETURNING id`,
        [e.row.id, e.endDate, e.row.politicianId, c.title],
      );
      if (r.rowCount !== 1) throw new Error(`end of ${c.title} (${e.row.fullName}, row ${e.row.id}) matched ${r.rowCount} rows, not 1`);
      done.push(`ENDED  ${c.title}: ${e.row.fullName}, end_date ${e.endDate}`);
    }
  }
  for (const c of changes) {
    await client.query(
      `INSERT INTO essentials.legislative_leadership_roles
         (politician_id, chamber, title, role_kind, public_title, start_date, end_date, is_current, source)
       VALUES ($1, NULL, $2, 'chamber_office', NULL, $3::date::timestamp AT TIME ZONE 'UTC', NULL, true, $4)`,
      [c.politicianId, c.title, c.insert.startDate, c.insert.source],
    );
    done.push(`ADDED  ${c.title}: ${c.dbName}, start_date ${c.insert.startDate}`);
  }

  // Membership roles on the full-body committee, for each body with a change: officers get their code, everyone
  // else holding one of this body's officer codes goes back to 'member'.
  for (const body of bodies) {
    const mine = changes.filter((c) => c.body === body.key);
    if (!mine.length) continue;
    const codes = body.roles.map((r) => r.membershipRole);
    const after = await readLocalRows(client);
    const want = new Map<string, string>(); // politician id → officer code
    for (const role of body.roles) {
      const row = after.find((r) => r.title === role.title);
      if (row?.politicianId) want.set(row.politicianId, role.membershipRole);
    }
    const { rows: members } = await client.query(
      `SELECT id, politician_id, role FROM essentials.legislative_committee_memberships WHERE committee_id = $1 AND is_current`,
      [body.committeeId],
    );
    for (const m of members) {
      const desired = want.get(m.politician_id) ?? 'member';
      if (m.role === desired || !(m.role === 'member' || codes.includes(m.role))) continue;
      await client.query(`UPDATE essentials.legislative_committee_memberships SET role = $2 WHERE id = $1 AND role = $3`, [m.id, desired, m.role]);
      done.push(`ROLE   ${body.label} membership ${m.politician_id}: ${m.role} → ${desired}`);
    }
    for (const [pid, code] of want) {
      if (!members.some((m) => m.politician_id === pid)) done.push(`NOTE   ${body.label}: the new ${code} (${pid}) has no membership row on the body; none added`);
    }
  }

  // Post-check, in the same transaction.
  const problems: string[] = [];
  const after = await readLocalRows(client);
  for (const c of changes) {
    const now = after.filter((r) => r.title === c.title);
    if (now.length !== 1) problems.push(`${c.title} has ${now.length} current holders`);
    if (!now.some((r) => r.politicianId === c.politicianId)) problems.push(`${c.title}: ${c.dbName} is not current after the insert`);
    for (const e of c.ends) if (now.some((r) => r.id === e.row.id)) problems.push(`${c.title}: ended row ${e.row.id} is still current`);
  }
  for (const body of bodies.filter((b) => changes.some((c) => c.body === b.key))) {
    const { rows } = await client.query(
      `SELECT role, count(*)::int AS n FROM essentials.legislative_committee_memberships
        WHERE committee_id = $1 AND is_current AND role = ANY($2::text[]) GROUP BY role HAVING count(*) > 1`,
      [body.committeeId, body.roles.map((r) => r.membershipRole)],
    );
    for (const r of rows) problems.push(`${body.label}: ${r.n} current memberships hold '${r.role}'`);
  }
  const federalAfter = await countFederal(client);
  if (federalAfter !== federalBefore) problems.push(`federal current rows moved: ${federalBefore} → ${federalAfter}`);
  if (problems.length) throw new Error(`local post-check failed: ${problems.join('; ')}`);
  return done;
}
