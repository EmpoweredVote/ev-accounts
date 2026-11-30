/**
 * leadershipDrift/execute — the database half: read our rows, resolve people (rule 5), and write a plan's changes
 * inside the caller's transaction with a post-check. Never deletes. Touches only federal rows (chamber house/senate).
 *
 * The caller owns BEGIN/COMMIT/ROLLBACK, so the same code runs for real (index.ts), as a dry run (rolled back), and
 * as a rehearsal on production data (scripts/leadership-drift-rehearse.ts, always rolled back).
 */
import type { PoolClient } from 'pg';
import type { OurFullRow, PersonRecord, ResolvedInsert, RoleChange } from './plan.js';

type Q = Pick<PoolClient, 'query'>;

export const OUR_FULL_ROWS_SQL = `
  SELECT l.id, l.politician_id, l.chamber, l.title, l.role_kind, l.public_title, l.source, l.start_date,
         p.bioguide_id AS bioguide, coalesce(p.full_name, '(no politician row)') AS full_name
    FROM essentials.legislative_leadership_roles l
    LEFT JOIN essentials.politicians p ON p.id = l.politician_id
   WHERE l.is_current = true AND l.chamber IN ('house', 'senate')
   ORDER BY l.chamber, l.title, p.full_name`;

export async function readOurFullRows(client: Q): Promise<OurFullRow[]> {
  const { rows } = await client.query(OUR_FULL_ROWS_SQL);
  return rows.map((r) => ({
    id: r.id,
    politicianId: r.politician_id,
    chamber: r.chamber,
    title: r.title,
    roleKind: r.role_kind,
    publicTitle: r.public_title,
    source: r.source,
    startDate: r.start_date,
    bioguide: r.bioguide,
    fullName: r.full_name,
  }));
}

/** Rule 5's facts: every politician carrying each bioguide id, and whether they hold a current House / Senate seat. */
export async function resolvePeople(client: Q, bioguides: string[]): Promise<Map<string, PersonRecord>> {
  const out = new Map<string, PersonRecord>(bioguides.map((b) => [b, { bioguide: b, matches: [] }]));
  if (!bioguides.length) return out;
  const { rows } = await client.query(
    `SELECT p.bioguide_id, p.id, p.full_name,
            EXISTS (SELECT 1 FROM essentials.office_current_holder och
                      JOIN essentials.offices o ON o.id = och.office_id
                      JOIN essentials.chambers c ON c.id = o.chamber_id
                     WHERE och.politician_id = p.id AND c.name = 'U.S. House of Representatives') AS seated_house,
            EXISTS (SELECT 1 FROM essentials.office_current_holder och
                      JOIN essentials.offices o ON o.id = och.office_id
                      JOIN essentials.chambers c ON c.id = o.chamber_id
                     WHERE och.politician_id = p.id AND c.name = 'U.S. Senate') AS seated_senate
       FROM essentials.politicians p
      WHERE p.bioguide_id = ANY($1::text[])`,
    [bioguides],
  );
  for (const r of rows) {
    out.get(r.bioguide_id)?.matches.push({ id: r.id, fullName: r.full_name, seatedHouse: r.seated_house, seatedSenate: r.seated_senate });
  }
  return out;
}

export type ExecChange = Omit<RoleChange, 'inserts'> & { inserts: ResolvedInsert[] };

/**
 * Write the changes, then check the result in the same transaction. Throws on any failed check; the caller rolls back.
 * Returns one line per row written.
 */
export async function executeChanges(client: Q, changes: ExecChange[]): Promise<string[]> {
  const before = await readOurFullRows(client);
  const localBefore = Number(
    (await client.query(`SELECT count(*)::int AS n FROM essentials.legislative_leadership_roles WHERE is_current AND chamber IS NULL`)).rows[0].n,
  );
  const done: string[] = [];

  for (const c of changes) {
    for (const e of c.ends) {
      // Guarded: still current, still federal, still the same person. Never a DELETE.
      const r = await client.query(
        `UPDATE essentials.legislative_leadership_roles
            SET is_current = false, end_date = $2::date::timestamp AT TIME ZONE 'UTC'
          WHERE id = $1 AND is_current = true AND chamber IN ('house', 'senate')
            AND politician_id IS NOT DISTINCT FROM $3::uuid AND title = $4
          RETURNING id`,
        [e.row.id, e.endDate, e.row.politicianId, c.title],
      );
      if (r.rowCount !== 1) throw new Error(`end of ${c.title} (${e.row.fullName}, row ${e.row.id}) matched ${r.rowCount} rows, not 1`);
      done.push(`ENDED  ${c.chamber} ${c.title}: ${e.row.fullName}${e.row.bioguide ? ` (${e.row.bioguide})` : ''}, end_date ${e.endDate}`);
    }
    for (const i of c.inserts) {
      await client.query(
        `INSERT INTO essentials.legislative_leadership_roles
           (politician_id, chamber, title, role_kind, public_title, start_date, end_date, is_current, source)
         VALUES ($1, $2, $3, $4, $5, $6::date::timestamp AT TIME ZONE 'UTC', NULL, true, $7)`,
        [i.politicianId, i.chamber, i.title, i.roleKind, i.publicTitle, i.startDate, i.source],
      );
      done.push(
        `ADDED  ${i.chamber} ${i.title}: ${i.dbName} (${i.holder.bioguide}), start_date ${i.startDate}` +
          (i.publicTitle ? `, shown as "${i.publicTitle}"` : ''),
      );
    }
  }

  // Post-check, in the same transaction.
  const after = await readOurFullRows(client);
  const problems: string[] = [];
  for (const ch of ['house', 'senate'] as const) {
    const want =
      before.filter((r) => r.chamber === ch).length -
      changes.filter((c) => c.chamber === ch).reduce((n, c) => n + c.ends.length, 0) +
      changes.filter((c) => c.chamber === ch).reduce((n, c) => n + c.inserts.length, 0);
    const got = after.filter((r) => r.chamber === ch).length;
    if (got !== want) problems.push(`${ch}: ${got} current rows, expected ${want}`);
  }
  const officeCounts = new Map<string, number>();
  for (const r of after.filter((x) => x.roleKind === 'chamber_office')) {
    const k = `${r.chamber} ${r.title}`;
    officeCounts.set(k, (officeCounts.get(k) ?? 0) + 1);
  }
  for (const [k, n] of officeCounts) if (n > 1) problems.push(`${k} has ${n} current holders`);
  for (const c of changes) {
    const now = after.filter((r) => r.chamber === c.chamber && r.title === c.title);
    for (const e of c.ends) if (now.some((r) => r.id === e.row.id)) problems.push(`${c.title}: ended row ${e.row.id} is still current`);
    for (const i of c.inserts) {
      if (!now.some((r) => r.politicianId === i.politicianId)) problems.push(`${c.title}: ${i.dbName} is not current after the insert`);
    }
  }
  const localAfter = Number(
    (await client.query(`SELECT count(*)::int AS n FROM essentials.legislative_leadership_roles WHERE is_current AND chamber IS NULL`)).rows[0].n,
  );
  if (localAfter !== localBefore) problems.push(`local (non-federal) current rows moved: ${localBefore} → ${localAfter}`);
  if (problems.length) throw new Error(`post-check failed: ${problems.join('; ')}`);
  return done;
}
