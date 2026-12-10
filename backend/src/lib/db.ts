import { type ClientBase } from 'pg';
import { env } from './env.js';
import { SessionPoolerPool } from './sessionPoolerPool.js';
import { sessionStatementTimeoutSql } from './dbSessionTimeout.js';

// Opt-in only (unset on Render): DB_STATEMENT_TIMEOUT=30s for a script run by hand. See dbSessionTimeout.ts.
const STATEMENT_TIMEOUT_SQL = sessionStatementTimeoutSql();

// Session Pooler (pooler.supabase.com:5432) — sticky sessions, compatible with
// pg.Pool BEGIN/COMMIT and SET search_path. Routes over IPv6 (no Render IPv4 add-on needed).
// Transaction Pooler (port 6543) is NOT safe here — PgBouncer resets sessions between transactions.
// ssl: rejectUnauthorized false required for Supabase's self-signed cert chain.
// SessionPoolerPool: waits out the pooler's 15-session cap during a deploy instead of 500ing.
export const pool = new SessionPoolerPool({
  connectionString: env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10_000,
  ssl: { rejectUnauthorized: false },
  onConnect: setSearchPath,
});

// On every new connection, resolve unqualified spatial functions and operators via
// the search_path so PostGIS can move out of `public` (ev-cto decision 0006, Option B)
// without changing any query text. `public` MUST stay in the list during the
// transition: PostGIS lives there today, so ST_ / && resolve via `public` now and via
// `extensions` once support relocates the extension. `"$user"` keeps the role's own
// schema first, matching the postgres role default. Mirrors the trivia pool's connect
// hook (src/trivia/config/database.ts); SET is more reliable than the `options`
// connection parameter, which Supavisor may not forward on new connections.
// Run as the pool's `onConnect` hook, which pg-pool awaits before handing the client to
// its first caller. A fire-and-forget query in a `connect` listener raced that caller's
// own query onto the same client — pg queued it, but warns that this is deprecated and
// will be removed in pg@9. A failure is logged and the client is still used, as before.
async function setSearchPath(client: ClientBase): Promise<void> {
  try {
    await client.query('SET search_path TO "$user", public, extensions');
  } catch (err) {
    console.error('[pool] failed to set search_path:', (err as Error).message);
  }
  if (STATEMENT_TIMEOUT_SQL) {
    try {
      await client.query(STATEMENT_TIMEOUT_SQL);
    } catch (err) {
      console.error('[pool] failed to set DB_STATEMENT_TIMEOUT:', (err as Error).message);
    }
  }
}

pool.on('error', (err) => {
  console.error('[pool] idle client error:', err.message);
});
