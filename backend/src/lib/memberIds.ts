/**
 * memberIds — a legislator's own member ids, from essentials.legislative_politician_id_map.
 *
 * The map (CA_0401) holds one row per (politician, id_type, id_value); one id names one person
 * (UNIQUE (id_type, id_value)). `match_method` says how the row was made:
 *   seat          the issuer's current-member list, matched on chamber + district (never on name)
 *   id_crosswalk  another id we already trust (an Open States record that links the LRL id)
 *   name          a name match (the LegiScan state importer). Not proof of identity.
 *   manual        set by hand
 *
 * Research tools that must not trust a name read only the id types they need, and only rows made by
 * something other than a name match (TRUSTED_MATCH_METHODS).
 */

type Query = (sql: string, params: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;

/** Minnesota Legislative Reference Library legislator id (lrl.mn.gov/legdb/fulldetail?ID=<id>). The same
 * number space for both chambers; it is what house.mn.gov/members/profile/<id> and the Senate's
 * member_bio.html?leg_id=<id> carry, and what Revisor author links point to. */
export const MN_LRL = 'mn-lrl';
/** The Minnesota Senate's own member number (senate.mn/api/members `mem_id`). NOT the LRL id. */
export const MN_SENATE_MEM = 'mn-senate-mem';

export const TRUSTED_MATCH_METHODS = ['seat', 'id_crosswalk', 'manual'] as const;

/** Congress's bioguide id (bioguide.congress.gov). ADR 0009 § 1: the map, not politicians.bioguide_id, is the
 * record; the column is a copy being retired (Task ID-2b). */
export const BIOGUIDE = 'bioguide';

const TRUSTED_SQL_LIST = TRUSTED_MATCH_METHODS.map((m) => `'${m}'`).join(', ');

/**
 * SQL rows `(politician_id uuid, bioguide text)`, one per trusted bioguide row in the map. Use it as a
 * subquery or CTE body. A `name` row is a lead, never a link (ADR 0009 § 4), so it is left out.
 */
export const TRUSTED_BIOGUIDE_ROWS_SQL =
  `SELECT politician_id, id_value AS bioguide FROM essentials.legislative_politician_id_map
    WHERE id_type = '${BIOGUIDE}' AND match_method IN (${TRUSTED_SQL_LIST})`;

/**
 * SQL scalar: the trusted bioguide id of the politician whose uuid is `pidExpr` (for example `p.id`), or
 * NULL. Drop-in for a read of `p.bioguide_id`. One person holds at most one bioguide id; the weekly id
 * health check counts anyone holding two of one type, and `min()` keeps a query from failing if one appears.
 */
export function trustedBioguideSql(pidExpr: string): string {
  return `(SELECT min(bm.id_value) FROM essentials.legislative_politician_id_map bm
            WHERE bm.politician_id = ${pidExpr} AND bm.id_type = '${BIOGUIDE}' AND bm.match_method IN (${TRUSTED_SQL_LIST}))`;
}

/** politician_id → id_type → id values (trusted rows only). */
export type MemberIdsByPolitician = Map<string, Record<string, string[]>>;

export async function loadMemberIds(
  query: Query, politicianIds: string[], idTypes: string[],
): Promise<MemberIdsByPolitician> {
  const out: MemberIdsByPolitician = new Map();
  if (!politicianIds.length || !idTypes.length) return out;
  let rows: Record<string, unknown>[];
  try {
    ({ rows } = await query(
      `SELECT politician_id::text AS pid, id_type, id_value
         FROM essentials.legislative_politician_id_map
        WHERE politician_id::text = ANY($1::text[]) AND id_type = ANY($2::text[])
          AND match_method = ANY($3::text[])`,
      [politicianIds, idTypes, [...TRUSTED_MATCH_METHODS]],
    ));
  } catch (err) {
    // 42703: match_method does not exist yet (CA_0401 not applied). No trusted ids — callers keep their
    // name rules, exactly as before the column existed.
    if ((err as { code?: string }).code === '42703') return out;
    throw err;
  }
  for (const r of rows) {
    const pid = String(r.pid);
    const rec = out.get(pid) ?? {};
    const t = String(r.id_type);
    rec[t] = [...(rec[t] ?? []), String(r.id_value)];
    out.set(pid, rec);
  }
  return out;
}

/** How one outside id resolves to our politicians. */
export interface MemberIdResolution {
  /** Politicians this id names through a trusted row (seat / id_crosswalk / manual). */
  trusted: string[];
  /** Politicians this id names only through an untrusted row (name). Never used to attach a record. */
  untrusted: string[];
}

/**
 * The reverse of loadMemberIds: for outside ids (an Open States person id, say), which politician each
 * names. Every row is returned with its trust split out, so a caller can count WHY an id did not attach
 * (no row at all, a name row only, or one id on two people) — ADR 0010 § 5. The map's unique key is
 * (politician_id, id_type, id_value), so one id CAN sit on two people; a caller attaches only when
 * `trusted` has exactly one politician.
 */
export async function resolveMemberIds(
  query: Query, idType: string, idValues: string[],
): Promise<Map<string, MemberIdResolution>> {
  const out = new Map<string, MemberIdResolution>();
  if (!idValues.length) return out;
  const trustedMethods = new Set<string>(TRUSTED_MATCH_METHODS);
  const { rows } = await query(
    `SELECT id_value, politician_id::text AS pid, match_method
       FROM essentials.legislative_politician_id_map
      WHERE id_type = $1 AND id_value = ANY($2::text[])`,
    [idType, idValues],
  );
  for (const r of rows) {
    const v = String(r.id_value);
    const rec = out.get(v) ?? { trusted: [], untrusted: [] };
    const list = trustedMethods.has(String(r.match_method)) ? rec.trusted : rec.untrusted;
    if (!list.includes(String(r.pid))) list.push(String(r.pid));
    out.set(v, rec);
  }
  return out;
}
