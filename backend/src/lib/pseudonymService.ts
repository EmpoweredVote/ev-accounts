/**
 * Database-backed parts of public-name handling (sign-up redesign D12, D13, D26):
 * availability (taken or held, never saying which), official-name blocking, and suggestions.
 * The pure rules are in pseudonymRules.ts. The GUARANTEE of uniqueness is the unique index inside
 * behavior.create_pseudonym; everything here is convenience (D26).
 */
import { pool } from './db.js';
import { checkNameShape, isBlockedName, generateName } from './pseudonymRules.js';

export interface Queryable {
  query<T = unknown>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

export type NameStatus = 'available' | 'taken' | 'blocked' | 'bad_shape';

/**
 * Spaced, lower-case forms of a typed name to compare with official full names: "Joe_Biden2" -> "joe biden".
 * Also catches a name typed WITHOUT a separator (Phase 6 finding: "JoeBiden" passed): CamelCase boundaries become
 * spaces, and a run of letters is tried split in two at every point. At most ~25 forms, all answered by the
 * trigram index in one query (EXPLAIN checked), so no table scan is added.
 */
export function officialNameVariants(name: string): string[] {
  const spaced = name.toLowerCase().replace(/[-_]+/g, ' ').trim();
  const noTrailingDigits = spaced.replace(/[0-9]+$/, '').trim();
  const out = new Set([spaced, noTrailingDigits]);

  const camel = name.replace(/[-_]+/g, ' ').replace(/[0-9]+$/, '').replace(/([a-z])([A-Z])/g, '$1 $2').trim().toLowerCase();
  out.add(camel);

  const letters = noTrailingDigits.replace(/ /g, '');
  if (/^[a-z]{5,24}$/.test(letters)) {
    for (let i = 2; i <= letters.length - 2; i++) out.add(`${letters.slice(0, i)} ${letters.slice(i)}`);
  }
  return Array.from(out).filter((v) => v.includes(' '));
}

/** D13: names of elected officials in our database are blocked. Uses the trigram index on full_name. */
export async function isOfficialName(name: string, db: Queryable = pool): Promise<boolean> {
  const variants = officialNameVariants(name);
  if (variants.length === 0) return false;
  const { rows } = await db.query<{ one: number }>(
    // One index lookup per form (nested loop). The plain `= ANY($1)` shape flipped to a full table scan once the
    // list reached ~23 forms (EXPLAIN, 2026-12-02, 91k rows); this shape stays on idx_politicians_full_name_trgm.
    `SELECT 1 AS one FROM unnest($1::text[]) AS v(k)
      WHERE EXISTS (SELECT 1 FROM essentials.politicians p WHERE public.f_unaccent(lower(p.full_name)) = v.k) LIMIT 1`,
    [variants],
  );
  return rows.length > 0;
}

/** Order matters: shape, then blocked (rules, then official names), then taken. Held names answer 'taken' (D25). */
export async function checkName(name: string, db: Queryable = pool): Promise<NameStatus> {
  if (checkNameShape(name) !== 'ok') return 'bad_shape';
  if (isBlockedName(name) || (await isOfficialName(name, db))) return 'blocked';
  const { rows } = await db.query<{ ok: boolean }>(`SELECT behavior.name_is_available($1) AS ok`, [name]);
  return rows[0]?.ok ? 'available' : 'taken';
}

/** D26 layer 1: generate, check, retry quietly on a clash. Not reserved. */
export async function suggestName(db: Queryable = pool, gen: () => string = generateName): Promise<string> {
  for (let i = 0; i < 10; i++) {
    const candidate = gen();
    if ((await checkName(candidate, db)) === 'available') return candidate;
  }
  throw new Error('suggestName: no free name in 10 tries');
}
