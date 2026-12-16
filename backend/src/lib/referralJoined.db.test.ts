/**
 * The real proof of CC_0615: the migration's own text, applied to a real database, and the
 * claim path called for its behaviour.
 *
 * 🔴 WHY THIS EXISTS. referralJoined.test.ts reads characters. It cannot tell whether the
 * two notifications are actually written, whether the admin-code branch really suppresses
 * them, or whether a claimant with no connected_profiles row gets a row with a fallback name
 * instead of no row at all. Those need a connection.
 *
 * HOW IT IS SAFE TO POINT AT PROD. Same house pattern as inviteQuota.db.test.ts:
 *
 *   - Opt-in only, on INVITE_DB_TEST_URL. The documented invocation is literally
 *     INVITE_DB_TEST_URL="$DATABASE_URL". Set it per command, never in a shell profile.
 *   - ONE outer transaction that always ends in ROLLBACK, one savepoint per case.
 *   - It CREATES NO USER AND NO PROFILE. It reads existing members and writes only to
 *     connect.invite_codes, connect.invite_chains and public.notifications — and every one
 *     of those writes is rolled back.
 *
 * ⚠ THIS ONE IS QUIETER THAN toleranceScale.db.test.ts. CC_0615 is a single CREATE OR
 *    REPLACE FUNCTION: it takes no ACCESS EXCLUSIVE lock on any table, so it does not block
 *    readers the way the ADD CONSTRAINT in CC_0614 does.
 *
 * PROVING IT BITES. Case 1 is the positive control: it claims a code against the DEPLOYED
 * function and asserts ZERO notifications. If that case ever finds two, the database already
 * has CC_0615 and every case below is proving nothing.
 *
 *   INVITE_DB_TEST_URL="$DATABASE_URL" npx vitest run src/lib/referralJoined.db.test.ts
 *
 * Spec: docs/superpowers/specs/2026-12-14-invite-keys-design.md §15.4.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const DB_URL = process.env.INVITE_DB_TEST_URL;

const MIGRATION = readFileSync(
  new URL('../../migrations/CC_0615_connect_referral_joined_on_claim.sql', import.meta.url),
  'utf8',
);

interface NotificationRow {
  user_id: string;
  payload: { role?: string; counterparty_id?: string; counterparty_name?: string };
}

const maybe = DB_URL ? describe : describe.skip;

maybe('CC_0615 against a real database', () => {
  let db: pg.Client;
  let alreadyApplied = false;

  /** A member with a profile and a display name — the inviter side. */
  let inviter: string;
  /** A different member with a profile — the ordinary claimant. */
  let claimant: string;
  /** A real user with NO connect.connected_profiles row — Review Focus 5. */
  let profilelessClaimant: string;

  beforeAll(async () => {
    db = new pg.Client({ connectionString: DB_URL });
    await db.connect();
    await db.query('BEGIN');
    await db.query("SET LOCAL lock_timeout = '3s'");
    await db.query("SET LOCAL statement_timeout = '30s'");

    // 🔴 POST-APPLY MODE. The control below measures the behaviour CC_0615 replaces.
    // Once CC_0615 is applied to this database that behaviour no longer exists, and the
    // control cannot pass. Read the live body and say so, rather than relaxing the number —
    // relaxing it would delete the control while leaving it looking like one.
    alreadyApplied = (await db.query(`SELECT pg_get_functiondef('public.claim_invite_code(text,uuid)'::regprocedure) AS d`)).rows[0].d.includes('referral_joined');

    const withProfile = await db.query(
      `SELECT cp.user_id
         FROM connect.connected_profiles cp
        WHERE cp.deleted_at IS NULL AND cp.display_name IS NOT NULL
        ORDER BY cp.user_id
        LIMIT 2`,
    );
    if (withProfile.rows.length < 2) {
      throw new Error(
        `referralJoined.db.test: needs two members with a display name, found ${withProfile.rows.length}. ` +
          'Fix the fixture, do not delete the cases.',
      );
    }
    inviter = withProfile.rows[0].user_id as string;
    claimant = withProfile.rows[1].user_id as string;

    const noProfile = await db.query(
      `SELECT u.id
         FROM public.users u
        WHERE NOT EXISTS (SELECT 1 FROM connect.connected_profiles cp WHERE cp.user_id = u.id)
        ORDER BY u.id
        LIMIT 1`,
    );
    if (noProfile.rows.length === 0) {
      throw new Error(
        'referralJoined.db.test: no user without a connected_profiles row. Review Focus 5 ' +
          'needs one. Fix the fixture, do not delete the case.',
      );
    }
    profilelessClaimant = noProfile.rows[0].id as string;
  });

  afterAll(async () => {
    await db.query('ROLLBACK');
    await db.end();
  });

  async function inSavepoint(name: string, body: () => Promise<void>): Promise<void> {
    await db.query(`SAVEPOINT ${name}`);
    try {
      await body();
    } finally {
      await db.query(`ROLLBACK TO SAVEPOINT ${name}`);
    }
  }

  /**
   * Mint a code and claim it. `createdBy` of null is an admin code.
   * The claimant's chain row is cleared first: invite_chains.invitee_id is UNIQUE, and 13 of
   * the 14 live members already have one. Clearing it inside the savepoint keeps the case
   * independent of which members happen to be chained today.
   */
  async function claimFreshCode(
    createdBy: string | null,
    claimantId: string,
  ): Promise<Record<string, unknown>> {
    await db.query('DELETE FROM connect.invite_chains WHERE invitee_id = $1', [claimantId]);
    const minted = await db.query(
      `INSERT INTO connect.invite_codes (code, created_by)
       VALUES ('DBTEST-' || substr(md5(random()::text), 1, 10), $1)
       RETURNING code`,
      [createdBy],
    );
    const { rows } = await db.query('SELECT public.claim_invite_code($1, $2) AS result', [
      minted.rows[0].code,
      claimantId,
    ]);
    return rows[0].result as Record<string, unknown>;
  }

  async function referralNotifications(...userIds: string[]): Promise<NotificationRow[]> {
    const { rows } = await db.query(
      `SELECT user_id, payload
         FROM public.notifications
        WHERE type = 'referral_joined' AND user_id = ANY($1::uuid[])
        ORDER BY payload->>'role'`,
      [userIds],
    );
    return rows as unknown as NotificationRow[];
  }

  it('CONTROL: before the migration, claiming a user-created code writes no notification', async () => {
    if (alreadyApplied) {
      console.warn(
        '🔴 CONTROL SKIPPED: CC_0615 is already applied to this database, so a claim writing no notification at all ' +
          'is no longer the behaviour to measure. Run this file against a database without ' +
          'CC_0615 to exercise it. Do NOT relax the assertion to make it green.',
      );
      return;
    }
    await inSavepoint('control_no_emit', async () => {
      const before = await referralNotifications(inviter, claimant);
      const result = await claimFreshCode(inviter, claimant);
      expect(result.success).toBe(true);
      const after = await referralNotifications(inviter, claimant);
      // 🔴 If this finds two new rows, CC_0615 is already applied to the database under test
      // and every case below proves nothing.
      expect(after.length).toBe(before.length);
    });
  });

  it('after the migration, claiming a user-created code writes exactly two', async () => {
    await inSavepoint('two_rows', async () => {
      await db.query(MIGRATION);
      const before = await referralNotifications(inviter, claimant);
      await claimFreshCode(inviter, claimant);
      const after = await referralNotifications(inviter, claimant);

      expect(after.length - before.length).toBe(2);
      const recipients = after.map((r) => r.user_id);
      expect(recipients).toContain(inviter);
      expect(recipients).toContain(claimant);
    });
  });

  it('each row names the other party, not itself', async () => {
    await inSavepoint('counterparties', async () => {
      await db.query(MIGRATION);
      await db.query(
        "DELETE FROM public.notifications WHERE type = 'referral_joined' AND user_id = ANY($1::uuid[])",
        [[inviter, claimant]],
      );
      await claimFreshCode(inviter, claimant);
      const rows = await referralNotifications(inviter, claimant);

      const toInviter = rows.find((r) => r.user_id === inviter)!;
      const toClaimant = rows.find((r) => r.user_id === claimant)!;
      expect(toInviter.payload.role).toBe('inviter');
      expect(toInviter.payload.counterparty_id).toBe(claimant);
      expect(toClaimant.payload.role).toBe('invitee');
      expect(toClaimant.payload.counterparty_id).toBe(inviter);
      // Neither names itself.
      expect(toInviter.payload.counterparty_id).not.toBe(inviter);
      expect(toClaimant.payload.counterparty_id).not.toBe(claimant);
    });
  });

  it('an admin code (created_by IS NULL) writes none', async () => {
    // Review Focus 4. There is no inviter to address, and notifications.user_id is NOT NULL,
    // so an emit outside the branch would raise 23502 and take the whole claim down.
    await inSavepoint('admin_code', async () => {
      await db.query(MIGRATION);
      const before = await referralNotifications(claimant);
      const result = await claimFreshCode(null, claimant);
      const after = await referralNotifications(claimant);

      expect(result.success).toBe(true);
      expect(after.length).toBe(before.length);
    });
  });

  it('a claimant with no connected_profiles row still gets a notification', async () => {
    // Review Focus 5. A missing display name must not cost someone their notification.
    await inSavepoint('no_profile', async () => {
      await db.query(MIGRATION);
      await db.query(
        "DELETE FROM public.notifications WHERE type = 'referral_joined' AND user_id = ANY($1::uuid[])",
        [[inviter, profilelessClaimant]],
      );
      await claimFreshCode(inviter, profilelessClaimant);
      const rows = await referralNotifications(inviter, profilelessClaimant);

      expect(rows.length).toBe(2);
      const toInviter = rows.find((r) => r.user_id === inviter)!;
      // The inviter is told who joined; that person has no profile row, so the name falls back.
      // 🔴 SUPERSEDED BY CC_0616 for the INVITER side. This case applies CC_0615 inside its
      // own savepoint, so it still describes that migration truly. But in production the
      // inviter is no longer told from here at all: CC_0616 moved that row to
      // complete_connect_flow, where the joiner has a name. Do not read this as the
      // behaviour a real inviter gets.
      expect(toInviter.payload.counterparty_name).toBe('A member');
      const toClaimant = rows.find((r) => r.user_id === profilelessClaimant)!;
      expect(toClaimant.payload.counterparty_name).toBeTruthy();
      expect(toClaimant.payload.counterparty_name).not.toBeNull();
    });
  });

  it('the claim still returns success, inviter_id and code_id', async () => {
    await inSavepoint('return_shape', async () => {
      await db.query(MIGRATION);
      const result = await claimFreshCode(inviter, claimant);
      expect(result.success).toBe(true);
      expect(result.inviter_id).toBe(inviter);
      expect(typeof result.code_id).toBe('string');

      // And the refusal shape is untouched.
      const { rows } = await db.query('SELECT public.claim_invite_code($1, $2) AS result', [
        'NO-SUCH-CODE-EVER',
        claimant,
      ]);
      expect(rows[0].result).toEqual({ success: false, error: 'INVALID_CODE' });
    });
  });
});
