/**
 * Opt-in statement timeout for the shared pool (src/lib/db.ts).
 *
 * Big-table read guard 2 (2026-12-10, after CA_0704 full-scanned essentials.legislative_votes four times): the
 * migration runners set a 30 s statement_timeout on their own connection (scripts/lib/big-table-plan-guard.mjs). This
 * pool also serves the API and every Render job, some of which read for minutes on purpose (the contribution totals
 * refresh), so it gets NO default. A script run by hand opts in:
 *   DB_STATEMENT_TIMEOUT=30s npx tsx scripts/bill-history/<tool>.ts
 * Session-level SET on each new connection; never ALTER ROLE (Supabase internals run as postgres).
 */
export function sessionStatementTimeoutSql(value: string | undefined = process.env.DB_STATEMENT_TIMEOUT): string | null {
  if (value === undefined || value === '') return null;
  if (!/^\d+(ms|s|min|h)?$/.test(value)) {
    throw new Error(`DB_STATEMENT_TIMEOUT must look like 30s, 10min, 45000 (ms) or 0, got "${value}"`);
  }
  return `SET statement_timeout = '${value}'`;
}
