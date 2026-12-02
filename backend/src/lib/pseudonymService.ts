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

/** Spaced, lower-case forms of a typed name to compare with official full names: "Joe_Biden2" -> "joe biden". */
export function officialNameVariants(name: string): string[] {
  const spaced = name.toLowerCase().replace(/[-_]+/g, ' ').trim();
  const noTrailingDigits = spaced.replace(/[0-9]+$/, '').trim();
  return Array.from(new Set([spaced, noTrailingDigits].filter((v) => v.includes(' '))));
}

/** D13: names of elected officials in our database are blocked. Uses the trigram index on full_name. */
export async function isOfficialName(name: string, db: Queryable = pool): Promise<boolean> {
  const variants = officialNameVariants(name);
  if (variants.length === 0) return false;
  const { rows } = await db.query<{ one: number }>(
    `SELECT 1 AS one FROM essentials.politicians WHERE public.f_unaccent(lower(full_name)) = ANY($1::text[]) LIMIT 1`,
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
