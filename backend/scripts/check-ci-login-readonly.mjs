#!/usr/bin/env node
/**
 * check-ci-login-readonly — CI's database login can read what the checks need and NOTHING else.
 *
 * WHY THIS EXISTS. This repo is public, and a repository secret is readable by any workflow run from any
 * branch, including a workflow file the branch itself changed. So the value behind
 * `secrets.DATABASE_URL_CI_READ` must be harmless in the wrong hands: a login that cannot write anywhere and
 * cannot read member data. Until 2026-12 that secret was `ev_api`, which can write eight schemas, read and
 * write `public.users` and read `inform.compass_responses` (measured 2026-12-11; design:
 * docs/superpowers/specs/2026-12-10-db-approval-workflow-design.md, phase 0).
 * This check is what notices if the secret is ever pointed back at a login like that.
 *
 * WHAT IT ASSERTS, in order. Each is read from the catalog, so nothing below can write:
 *   1. The session is `ev_ci_read`. Any other login fails at once.
 *   2. The role is not a superuser, cannot create roles or databases, cannot replicate, and is a member
 *      of no other role (membership would hand it that role's privileges).
 *   3. It holds no INSERT, UPDATE, DELETE or TRUNCATE on any table, view or sequence outside the system
 *      schemas, and no CREATE on any schema.
 *   3b. It can EXECUTE no SECURITY DEFINER function that is VOLATILE and not a trigger function, outside
 *      the system schemas. Table grants say nothing about these: they run with their OWNER's rights, and
 *      PUBLIC (so every login) holds EXECUTE on a new function unless it is revoked. Trigger functions are
 *      left out because a login cannot call one directly.
 *   4. It cannot SELECT anything in `app_auth` (empty on 2026-12-11, kept in case it fills), nor the
 *      member-data tables listed in MEMBER_DATA, and it
 *      can SELECT nothing at all outside READABLE_SCHEMAS. An allowlist, not a denylist: a new schema
 *      holding member data is out of reach until someone grants it on purpose.
 *   5. THE REFUSAL ITSELF, watched. Only once 3 and 4 have proved it cannot succeed, it tries one INSERT
 *      (in a READ WRITE transaction that is rolled back) and one read of `public.users`, and requires the
 *      database to answer 42501 (insufficient_privilege) to both. The login's default
 *      `default_transaction_read_only = on` would refuse the INSERT first with 25006 and prove nothing
 *      about privileges, so the transaction opts out of it explicitly.
 *
 * ⚠ KNOWN AND NOT FAILED: `net` (pg_net). PUBLIC holds USAGE on schema `net`, EXECUTE on its http_*
 * functions and INSERT on `net.http_request_queue`, so every login, this one included, can make the
 * database send an HTTP request. That predates this login and cannot be closed for one role (Postgres has
 * no per-role deny); it is printed as a warning on every run so it stays visible until it is decided.
 *
 * 🔴 NEVER PRINTS ROW DATA. Only role names, table names and error codes reach the log.
 *
 * WATCHED FAILING FIRST (2026-12-11): run against the old login, it failed on assertion 1 and listed the
 * write privileges in assertion 3. That run is the positive control; this file has no --selftest because
 * any login that is not `ev_ci_read` is one.
 *
 * Exit 0 = the login is read-only and member data is out of reach (or skipped: no DATABASE_URL, a fork).
 * Exit 1 = it is not. Exit 2 = error.
 */
import 'dotenv/config';
import pg from 'pg';

import { MEMBER_DATA_TABLES } from './lib/member-data.mjs';

const EXPECTED_ROLE = 'ev_ci_read';

/**
 * Member data. Every table here must be unreadable to the CI login. 🔴 Member accounts live in `public.users`:
 * `app_auth` held no tables on 2026-12-11, and a read of `app_auth.users` fails 42P01 (no such table), which
 * proves nothing about privileges. The first CI run of this check made exactly that mistake.
 * The list lives in lib/member-data.mjs so the lookup workflow refuses the same tables this asserts unreadable.
 */
const MEMBER_DATA = MEMBER_DATA_TABLES;

/**
 * The only schemas the CI login may read anything in. Grants live in the migration that created the role
 * (CA_0735_ev_ci_read_role.sql); a new CI check reading another schema adds it there and here, together.
 */
const READABLE_SCHEMAS = ['essentials', 'inform', 'connect', 'steward', 'transparent_motivations', 'public'];

/** Schemas the platform owns; privileges there are Supabase's, not ours, and PUBLIC holds some. */
const SYSTEM_SCHEMAS = [
  'pg_catalog', 'information_schema', 'pg_toast', 'extensions', 'graphql', 'graphql_public',
  'pgbouncer', 'realtime', 'storage', 'vault', 'supabase_functions', 'supabase_migrations',
  'net', 'cron', 'pgsodium', 'pgsodium_masks', 'auth',
];

if (!process.env.DATABASE_URL) {
  console.log('SKIP: DATABASE_URL not set — this check needs a live database.');
  process.exit(0);
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
const fail = [];

async function expectRefused(label, sql) {
  await client.query('BEGIN READ WRITE');
  try {
    await client.query(sql);
    fail.push(`${label}: the database ALLOWED it. This login can do what it must not.`);
  } catch (err) {
    if (err.code === '42501') console.log(`✅ ${label}: refused, 42501 insufficient_privilege`);
    else fail.push(`${label}: refused for the wrong reason (${err.code} ${err.message}); expected 42501.`);
  } finally {
    await client.query('ROLLBACK');
  }
}

try {
  await client.connect();

  // 1 — who are we.
  const me = (await client.query('SELECT current_user AS u')).rows[0].u;
  if (me !== EXPECTED_ROLE) {
    fail.push(`CI is connected as "${me}", not "${EXPECTED_ROLE}". Point the CI secret at the read-only login.`);
  }

  // 2 — role attributes and memberships.
  const role = (await client.query(
    `SELECT rolsuper, rolcreaterole, rolcreatedb, rolreplication,
            (SELECT count(*)::int FROM pg_auth_members m WHERE m.member = r.oid) AS member_of
       FROM pg_roles r WHERE rolname = current_user`,
  )).rows[0];
  for (const k of ['rolsuper', 'rolcreaterole', 'rolcreatedb', 'rolreplication']) {
    if (role[k]) fail.push(`${me} has ${k}.`);
  }
  if (role.member_of) fail.push(`${me} is a member of ${role.member_of} other role(s), and inherits what they hold.`);

  // 3 — no write privilege on any relation, no CREATE on any schema.
  const writable = (await client.query(
    `SELECT n.nspname || '.' || c.relname AS rel
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE c.relkind IN ('r','p','v','m','f','S')
        AND n.nspname <> ALL ($1::text[])
        AND (CASE WHEN c.relkind = 'S' THEN has_sequence_privilege(current_user, c.oid, 'UPDATE')
                  ELSE has_table_privilege(current_user, c.oid, 'INSERT, UPDATE, DELETE, TRUNCATE') END)
      ORDER BY 1`,
    [SYSTEM_SCHEMAS],
  )).rows.map((r) => r.rel);
  if (writable.length) {
    fail.push(`${me} can write ${writable.length} relation(s), e.g. ${writable.slice(0, 10).join(', ')}.`);
  }
  const creatable = (await client.query(
    `SELECT nspname FROM pg_namespace
      WHERE nspname <> ALL ($1::text[]) AND has_schema_privilege(current_user, oid, 'CREATE')
      ORDER BY 1`,
    [SYSTEM_SCHEMAS],
  )).rows.map((r) => r.nspname);
  if (creatable.length) fail.push(`${me} can CREATE in schema(s): ${creatable.join(', ')}.`);

  // 3b — no owner-rights function that can change data.
  const definers = (await client.query(
    `SELECT n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' AS fn
       FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE p.prosecdef AND p.provolatile = 'v' AND p.prorettype <> 'trigger'::regtype
        AND n.nspname <> ALL ($1::text[])
        AND has_schema_privilege(current_user, n.oid, 'USAGE')
        AND has_function_privilege(current_user, p.oid, 'EXECUTE')
      ORDER BY 1`,
    [SYSTEM_SCHEMAS],
  )).rows.map((r) => r.fn);
  if (definers.length) {
    fail.push(`${me} can run ${definers.length} owner-rights function(s) that may write: ${definers.slice(0, 10).join(', ')}.`);
  }

  // ⚠ net — warned, not failed (see the header).
  const net = (await client.query(
    `SELECT has_schema_privilege(current_user, 'net', 'USAGE') AS usage,
            has_table_privilege(current_user, 'net.http_request_queue', 'INSERT') AS queue`,
  ).catch(() => ({ rows: [{ usage: false, queue: false }] }))).rows[0];
  if (net.usage && net.queue) {
    console.log(`⚠ known, not failed: ${me} can queue HTTP requests through net.http_* (PUBLIC holds this for every login).`);
  }

  // 4 — member data out of reach.
  const readable = (await client.query(
    `SELECT n.nspname || '.' || c.relname AS rel
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE c.relkind IN ('r','p','v','m','f')
        AND (n.nspname = 'app_auth' OR (n.nspname || '.' || c.relname) = ANY ($1::text[]))
        AND has_table_privilege(current_user, c.oid, 'SELECT')
      ORDER BY 1`,
    [MEMBER_DATA],
  )).rows.map((r) => r.rel);
  if (readable.length) fail.push(`${me} can read member data: ${readable.join(', ')}.`);
  const outside = (await client.query(
    `SELECT n.nspname || '.' || c.relname AS rel
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE c.relkind IN ('r','p','v','m','f')
        AND n.nspname <> ALL ($1::text[]) AND n.nspname <> ALL ($2::text[])
        AND has_schema_privilege(current_user, n.oid, 'USAGE')
        AND has_table_privilege(current_user, c.oid, 'SELECT')
      ORDER BY 1`,
    [READABLE_SCHEMAS, SYSTEM_SCHEMAS],
  )).rows.map((r) => r.rel);
  if (outside.length) {
    fail.push(`${me} can read ${outside.length} relation(s) outside ${READABLE_SCHEMAS.join(', ')}, e.g. ${outside.slice(0, 10).join(', ')}.`);
  }
  const present = (await client.query(
    `SELECT count(*)::int AS n FROM unnest($1::text[]) t(rel) WHERE to_regclass(t.rel) IS NOT NULL`,
    [MEMBER_DATA],
  )).rows[0].n;
  if (present !== MEMBER_DATA.length) {
    fail.push(`only ${present} of the ${MEMBER_DATA.length} MEMBER_DATA tables exist; a renamed table would leave assertion 4 blind.`);
  }

  // 5 — watch the refusal, only once it is proved it cannot succeed.
  if (!writable.includes('essentials.offices') && me === EXPECTED_ROLE) {
    await expectRefused('INSERT into essentials.offices', 'INSERT INTO essentials.offices DEFAULT VALUES');
  } else {
    fail.push('the live INSERT attempt was NOT made: the catalog says it could succeed.');
  }
  if (!readable.includes('public.users') && present === MEMBER_DATA.length && me === EXPECTED_ROLE) {
    await expectRefused('SELECT from public.users', 'SELECT 1 FROM public.users LIMIT 1');
  } else {
    fail.push('the live member-data read was NOT made: the catalog says it could succeed.');
  }
} catch (err) {
  console.error('FAIL: check-ci-login-readonly errored:', err.message);
  try { await client.end(); } catch { /* already closed */ }
  process.exit(2);
}

await client.end();
if (fail.length) {
  console.error('🔴 FAIL: CI\'s database login is not the read-only login it must be:');
  for (const f of fail) console.error('  - ' + f);
  process.exit(1);
}
console.log(`CI login OK — ${EXPECTED_ROLE} cannot write anywhere and cannot read member data.`);
