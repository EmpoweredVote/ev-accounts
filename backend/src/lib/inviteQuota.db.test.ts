/**
 * The positive control for invite minting: the real query text, against a real database.
 *
 * 🔴 WHY THIS EXISTS. The defect this branch fixes was invisible to every mocked test, and
 * every test in inviteQuotaService.test.ts is mocked, so none of them would have caught it
 * either. `connect.generate_invite_code_if_allowed` is declared `SET search_path TO ''` and
 * calls `gen_random_bytes(8)`, which lives only in the `extensions` schema: every call since
 * it shipped raised 42883, and the admin app's empty `catch` swallowed the 500. A mock cannot
 * see an unreachable function, because a mock never resolves one. Only a real connection can.
 *
 * HOW IT IS SAFE TO POINT AT PROD. This follows compassRecalibration.db.test.ts, the house
 * pattern for a test that must touch real SQL:
 *
 *   - Opt-in only. It runs when INVITE_DB_TEST_URL is set, and nothing else sets it.
 *     ⚠ BE PRECISE ABOUT THIS GUARD: it is "a variable someone set on purpose", NOT "a
 *     different database". The documented invocation is literally
 *     INVITE_DB_TEST_URL="$DATABASE_URL". Export that variable in a shell profile and every
 *     `npm test` from then on writes-and-rolls-back against whatever DATABASE_URL points to.
 *     Set it per command, never persistently.
 *   - Every case runs inside ONE outer transaction that always ends in ROLLBACK.
 *   - It CREATES NO USER AND NO PROFILE. It reads existing members as fixtures and writes
 *     only to connect.invite_codes, the table the feature owns.
 *   - ⚠ IT IS INVISIBLE, NOT UNNOTICEABLE. Nothing it writes is ever visible to another
 *     connection, which is not the same claim as "no other connection notices". While it
 *     runs (~2 s) it holds pg_advisory_xact_lock and a FOR UPDATE row lock on a LIVE
 *     member's profile — the one with the unlimited override. A real Generate from that
 *     member, or an XP write to that row, blocks until this finishes. Do not run it in a
 *     loop, and do not run it during a release.
 *
 * 🔴 WHY IT DOES NOT BUILD ITS OWN FIXTURE. connect.connected_profiles.user_id is a foreign
 * key to public.users(id), whose own id is a foreign key to auth.users(id) (measured on prod
 * 2026-12-14). A self-contained fixture would therefore have to INSERT INTO auth.users on
 * production. Rolled back or not, seeding an auth table to test an invite button is a trade
 * this control does not need to make: reading a member and minting a rolled-back code
 * exercises the same SQL — the advisory lock, the invitee count, the INSERT — without
 * writing outside the feature's own table.
 *
 * 🔴🔴 THE SAVEPOINT WRAPPER IS LOAD-BEARING, NOT TIDINESS. generateInviteCodeIfAllowed
 * issues its own BEGIN and COMMIT. Handed a client inside the outer transaction, its COMMIT
 * would commit THIS transaction and write a live invite code into production. `sandboxed()`
 * rewrites BEGIN/COMMIT/ROLLBACK into SAVEPOINT/RELEASE/ROLLBACK TO, so no COMMIT ever
 * reaches the real connection. The last case re-opens a SEPARATE connection after the
 * rollback and asserts every minted code is gone — that is the control on the control.
 *
 *   INVITE_DB_TEST_URL="$DATABASE_URL" npx vitest run src/lib/inviteQuota.db.test.ts
 *
 * PROVING IT BITES. Point the INSERT in inviteQuotaService.ts at a column that does not
 * exist and the minting cases must fail with an undefined-column error. A control nobody has
 * watched fail is not a control.
 */
import { vi, describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';

const DB_URL = process.env.INVITE_DB_TEST_URL;

interface SandboxClient {
  query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
  release: () => void;
  /** Open savepoint depth. 0 between cases; anything else means a BEGIN went unmatched. */
  depth: () => number;
}

/**
 * Transaction-control verbs the wrapper must intercept, matched with optional trailing
 * noise (`COMMIT;`, `COMMIT WORK`, `ROLLBACK ;`).
 *
 * 🔴 AN EXACT STRING MATCH WOULD BE A HOLE. Anything not recognised here goes straight to
 * the real connection, so a future `COMMIT;` — one character different — would commit the
 * OUTER transaction and write a live invite code into production. Matching the verb rather
 * than the exact string closes that, and afterAll asserts the depth returned to 0.
 */
const BEGIN_RE = /^BEGIN\b/;
const COMMIT_RE = /^COMMIT\b/;
// ROLLBACK TO [SAVEPOINT] x is a savepoint rewind, NOT a transaction end: it must pass through.
const ROLLBACK_RE = /^ROLLBACK\b(?!\s+TO\b)/;

const holder = vi.hoisted(() => ({ client: null as null | SandboxClient }));

// The service reads through lib/db.ts's pool, both as pool.query and pool.connect. Route
// BOTH onto the test's own sandboxed client, so the TypeScript path sees the uncommitted
// rows in this transaction and can never commit them.
vi.mock('./db.js', () => ({
  pool: {
    query: (sql: string, params?: unknown[]) => holder.client!.query(sql, params),
    connect: async () => holder.client!,
  },
}));

/**
 * A queue of codes the minter must hand out next, so a case can force a collision on
 * purpose. Empty queue = the real crypto minter, which is what every other case uses.
 */
const mintQueue = vi.hoisted(() => ({ codes: [] as string[] }));
vi.mock('./inviteService.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./inviteService.js')>();
  return {
    ...actual,
    generateInviteCode: () => mintQueue.codes.shift() ?? actual.generateInviteCode(),
  };
});

/**
 * 🔴 IMPORTED INSIDE beforeAll, NOT AT MODULE LEVEL. inviteQuotaService pulls in
 * accountEmail -> env.ts, which calls process.exit(1) when the environment is incomplete.
 * At module level that kills the file before describe.skip can spare it, so an opt-in test
 * would fail the default `npm run test:unit` on every machine without a full environment —
 * measured 2026-12-14, it did exactly that. A skipped describe never runs its hooks, so
 * loading the service here keeps the opt-in honest.
 */
let generateInviteCodeIfAllowed: (
  userId: string,
  label?: string | null,
) => Promise<{ ok: boolean; code: string | null; error: string | null; cap: number }>;

/** The minted-code shape: Crockford-style, no look-alike characters. */
const CODE_FORMAT = /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;

/**
 * Wrap a real client so the code under test cannot leave the outer transaction.
 * Depth is tracked so nested BEGINs (there are none today) stay correct if that changes.
 */
function sandboxed(real: pg.Client): SandboxClient {
  let depth = 0;
  return {
    query: (sql: string, params?: unknown[]) => {
      const verb = typeof sql === 'string' ? sql.trim().toUpperCase() : '';
      if (BEGIN_RE.test(verb)) {
        depth += 1;
        return real.query(`SAVEPOINT sandbox_${depth}`) as never;
      }
      if (COMMIT_RE.test(verb)) {
        const at = depth;
        depth -= 1;
        return real.query(`RELEASE SAVEPOINT sandbox_${at}`) as never;
      }
      if (ROLLBACK_RE.test(verb)) {
        const at = depth;
        depth -= 1;
        return real.query(`ROLLBACK TO SAVEPOINT sandbox_${at}`) as never;
      }
      return real.query(sql, params) as never;
    },
    // The service releases the client in its finally block. Releasing the real one would
    // end the outer transaction, so this is deliberately inert.
    release: () => {},
    depth: () => depth,
  };
}

/**
 * Find one member matching `where`, and say so loudly when there is none.
 *
 * 🔴 A fixture query that quietly returns nothing turns every case below into a test of
 * nothing. It reports how many rows it examined so a shrinking population is visible as a
 * number rather than as a green run.
 */
async function pickMember(real: pg.Client, where: string, description: string): Promise<string> {
  const { rows } = await real.query(
    `SELECT cp.user_id
       FROM connect.connected_profiles cp
      WHERE cp.deleted_at IS NULL AND ${where}
      ORDER BY cp.user_id
      LIMIT 1`,
  );
  if (rows.length === 0) {
    throw new Error(
      `inviteQuota.db.test: no member matches ${description}. This control needs one. ` +
        `Production's membership shape changed — fix the fixture, do not delete the case.`,
    );
  }
  return rows[0].user_id as string;
}

const maybe = DB_URL ? describe : describe.skip;

maybe('invite minting against a real database', () => {
  let real: pg.Client;
  const minted: string[] = [];

  beforeAll(async () => {
    ({ generateInviteCodeIfAllowed } = await import('./inviteQuotaService.js'));

    real = new pg.Client({ connectionString: DB_URL });
    await real.connect();
    await real.query('BEGIN');
    holder.client = sandboxed(real);
  });

  afterAll(async () => {
    // Unconditional: nothing this file wrote may survive.
    await real.query('ROLLBACK');
    await real.end();

    // A non-zero depth means a BEGIN the wrapper opened was never matched by a COMMIT or
    // ROLLBACK it recognised — the shape a leak would take if an unrecognised verb ever
    // reached the real connection. Asserted after the rollback so it cannot mask one.
    expect(holder.client!.depth()).toBe(0);
  });

  it('mints a real code against a real database', async () => {
    const userId = await pickMember(real, 'cp.invite_cap_override = -1', 'an unlimited override');

    const result = await generateInviteCodeIfAllowed(userId, null);

    expect(result.error).toBeNull();
    expect(result.ok).toBe(true);
    expect(result.code).toMatch(CODE_FORMAT);
    expect(result.cap).toBe(2147483647);
    minted.push(result.code!);
  });

  it('writes the label to connect.invite_codes', async () => {
    const userId = await pickMember(real, 'cp.invite_cap_override = -1', 'an unlimited override');

    const result = await generateInviteCodeIfAllowed(userId, '  Abe  ');
    expect(result.ok).toBe(true);
    minted.push(result.code!);

    // The label is the half of the bug report that the route never got far enough to store.
    const { rows } = await real.query(
      'SELECT label, created_by, is_claimed, expires_at FROM connect.invite_codes WHERE code = $1',
      [result.code],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].label).toBe('Abe');
    expect(rows[0].created_by).toBe(userId);
    expect(rows[0].is_claimed).toBe(false);
    expect(rows[0].expires_at).not.toBeNull();
  });

  it('refuses at the cap', async () => {
    const userId = await pickMember(
      real,
      'cp.current_level <= 1 AND cp.invite_cap_override IS NULL',
      'level 1 with no override (cap 0)',
    );

    const result = await generateInviteCodeIfAllowed(userId, null);

    expect(result.ok).toBe(false);
    expect(result.error).toBe('CAP_REACHED');
    expect(result.cap).toBe(0);
    expect(result.code).toBeNull();
  });

  it('retries past a code collision and still mints', async () => {
    // 🔴 THIS CASE EXISTS BECAUSE THE MOCKED TEST FOR IT WAS LYING. A unique violation
    // inside a transaction puts the whole transaction into the aborted state: every later
    // statement raises 25P02 until a ROLLBACK or ROLLBACK TO SAVEPOINT. A stubbed client
    // happily answers the second INSERT, so the mocked retry test passed against a retry
    // that cannot execute. Only a real connection has the aborted state to get stuck in.
    const userId = await pickMember(real, 'cp.invite_cap_override = -1', 'an unlimited override');

    // Park a code in the table, then force the minter to hand out exactly that code first.
    const taken = 'ZZZZ-9999';
    await real.query(
      `INSERT INTO connect.invite_codes (code, created_by, expires_at)
       VALUES ($1, $2, now() + interval '30 days')`,
      [taken, userId],
    );
    mintQueue.codes = [taken];

    const result = await generateInviteCodeIfAllowed(userId, null);

    expect(result.error).toBeNull();
    expect(result.ok).toBe(true);
    expect(result.code).toMatch(CODE_FORMAT);
    expect(result.code).not.toBe(taken);
    expect(mintQueue.codes).toHaveLength(0); // the forced collision really was consumed
    minted.push(result.code!);
  });

  it('refuses a user with no connected profile', async () => {
    const { rows } = await real.query('SELECT gen_random_uuid() AS id');

    const result = await generateInviteCodeIfAllowed(rows[0].id as string, null);

    expect(result.ok).toBe(false);
    expect(result.error).toBe('NOT_CONNECTED');
  });

  it('the SQL routine this replaced is still unreachable', async () => {
    // Phase 3 drops this function. Until then, this pins WHY it was replaced rather than
    // repaired: reaching its minting step raises 42883 (undefined_function), and always has.
    //
    // 🔴 THE PROBE MUST USE A MEMBER WHO GETS THAT FAR. The function checks the caller's
    // profile first and returns NOT_CONNECTED before minting, so a random uuid comes back
    // clean and the case passes while proving nothing. Measured 2026-12-14: that is exactly
    // what this assertion caught on its first run. Use a member with room under their cap,
    // which is the same fixture the minting cases use.
    const userId = await pickMember(real, 'cp.invite_cap_override = -1', 'an unlimited override');

    await real.query('SAVEPOINT probe_old_path');
    let raised: { code?: string; message?: string } | null = null;
    try {
      await real.query('SELECT * FROM connect.generate_invite_code_if_allowed($1, $2)', [
        userId,
        'probe',
      ]);
    } catch (err) {
      raised = err as { code?: string; message?: string };
    }
    await real.query('ROLLBACK TO SAVEPOINT probe_old_path');

    expect(raised).not.toBeNull();
    expect(raised!.code).toBe('42883');

    // 🔴 THE SQLSTATE ALONE IS NOT THE MECHANISM. 42883 is undefined_function, which a
    // routine that does not exist AT ALL raises just as readily as one whose body reaches
    // an unreachable gen_random_bytes. Pinning only the code would let "Phase 3 already
    // dropped it" and "the bug is still here" look identical. The message names the call.
    //
    // Measured on prod 2026-12-14 from the DEPLOYED definition, not inferred: the function
    // is connect.generate_invite_code_if_allowed(uuid, text), prosecdef = true,
    // proconfig = {search_path=""}, its body calls gen_random_bytes UNQUALIFIED, and
    // gen_random_bytes exists only in the `extensions` schema.
    expect(raised!.message).toMatch(/gen_random_bytes/);
  });

  it('left nothing behind in production', async () => {
    // The control on the control. Roll the outer transaction back, then ask a SEPARATE
    // connection whether any minted code exists. If the savepoint wrapper ever stopped
    // containing the service's COMMIT, this is the case that would notice.
    expect(minted.length).toBeGreaterThan(0);
    await real.query('ROLLBACK');

    const checker = new pg.Client({ connectionString: DB_URL });
    await checker.connect();
    try {
      const { rows } = await checker.query(
        'SELECT code FROM connect.invite_codes WHERE code = ANY($1::text[])',
        [minted],
      );
      expect(rows).toHaveLength(0);
    } finally {
      await checker.end();
    }

    // Re-open so afterAll's unconditional ROLLBACK still has a transaction to end.
    await real.query('BEGIN');
  });
});
