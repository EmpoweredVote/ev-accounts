/**
 * Member data: the schemas and tables that hold people's accounts, answers and lenses, and that nothing run from
 * this PUBLIC repo's GitHub Actions may print.
 *
 * One list, read by three things:
 *   - scripts/check-ci-login-readonly.mjs asserts CI's login (`ev_ci_read`) cannot SELECT any of it;
 *   - scripts/run-lookup.mjs (db-lookup.yml) refuses a lookup that names any of it, before connecting, so the
 *     refusal says why instead of failing later on a bare 42501;
 *   - the db-migration workflow (R4 in docs/superpowers/specs/2026-12-10-db-approval-workflow-design.md) posts only
 *     counts and pass/fail lines for a migration that names any of it.
 *
 * 🔴 A NEW TABLE THAT HOLDS MEMBER DATA GOES HERE. The read-only check fails if a listed table does not exist, so a
 * rename cannot leave it blind; a table that is never listed is guarded only by ev_ci_read's grants (an allowlist,
 * so it is still unreadable until someone grants it).
 */

/**
 * Whole schemas. `app_auth` is this repo's (empty on 2026-12-11, kept in case it fills). `auth` is Supabase's
 * (auth.users holds every login's email) and `vault` holds secrets; neither is in the read-only check's scope
 * because both are platform schemas, but no lookup has a reason to name them.
 */
export const MEMBER_DATA_SCHEMAS = Object.freeze(['app_auth', 'auth', 'vault']);

/** Member data outside those schemas. 🔴 Member accounts live in `public.users`, not in app_auth. */
export const MEMBER_DATA_TABLES = Object.freeze([
  'public.users',
  'inform.compass_responses',
  'inform.compass_user_lenses',
  'inform.compass_user_lens_history',
  'inform.compass_lens_alert_acks',
]);

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Every mention of member data in a SQL text, as [{ name, index }].
 *
 * It reads the RAW text, comments and string literals included. That over-refuses on purpose: a table named
 * inside a string can still be read through dynamic SQL (EXECUTE format(...)), and a false refusal costs a
 * rename, while a false pass costs a public log.
 *
 * Matched:
 *   - `<schema>.` for each MEMBER_DATA_SCHEMAS entry, quoted or not, in any case;
 *   - `<schema>.<table>` for each MEMBER_DATA_TABLES entry, quoted or not;
 *   - the bare table name where a relation can stand (after FROM, JOIN, INTO, UPDATE, TABLE, ONLY, USING, or a
 *     comma), because `public` is on the search path and `FROM users` reads public.users.
 */
export function memberDataReferences(sql) {
  const text = String(sql);
  const hits = [];
  const add = (name, index) => hits.push({ name, index });
  for (const schema of MEMBER_DATA_SCHEMAS) {
    const re = new RegExp(`(^|[^A-Za-z0-9_$."])"?${esc(schema)}"?\\s*\\.`, 'gi');
    for (const m of text.matchAll(re)) add(`${schema}.*`, m.index + m[1].length);
  }
  for (const qualified of MEMBER_DATA_TABLES) {
    const [schema, table] = qualified.split('.');
    const q = new RegExp(`(^|[^A-Za-z0-9_$."])"?${esc(schema)}"?\\s*\\.\\s*"?${esc(table)}(?![A-Za-z0-9_$])`, 'gi');
    for (const m of text.matchAll(q)) add(qualified, m.index + m[1].length);
    const bare = new RegExp(`(\\b(?:from|join|into|update|table|only|using)\\s+|,\\s*)"?${esc(table)}"?(?![A-Za-z0-9_$.])`, 'gi');
    for (const m of text.matchAll(bare)) {
      const before = text.slice(0, m.index + m[1].length);
      // `inform.compass_responses` is already counted by the qualified pattern; skip the bare match inside it.
      if (/\.\s*"?$/.test(before)) continue;
      add(qualified, m.index + m[1].length);
    }
  }
  return hits.sort((a, b) => a.index - b.index);
}

/** The distinct names memberDataReferences found, for a message. */
export function memberDataNames(sql) {
  return [...new Set(memberDataReferences(sql).map((h) => h.name))];
}
