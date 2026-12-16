/**
 * Behavioural proof for CC_0616, against a real database. Opt-in.
 *
 *   INVITE_DB_TEST_URL=<connection string> npx vitest run src/lib/referralJoinedOnGraduation.db.test.ts
 *
 * Everything happens inside ONE transaction that is ALWAYS rolled back, with a SAVEPOINT per
 * case. Nothing here is committed, ever.
 *
 * 🔴 POST-APPLY MODE. Case 1 is a pre-migration control: it measures the behaviour this
 * migration replaces. Once CC_0616 is applied to the database this file points at, that
 * control CANNOT pass, because the old behaviour no longer exists. Rather than assert a
 * number that has become false — or relax it, which would quietly delete the control — the
 * case reads pg_get_functiondef first and SKIPS LOUDLY when the new body is already live,
 * naming why. The remaining cases apply the migration themselves and are unaffected.
 */
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const URL_ = process.env.INVITE_DB_TEST_URL;
const d = URL_ ? describe : describe.skip;

const MIGRATION = readFileSync(
  new URL('../../migrations/CC_0616_connect_referral_joined_on_graduation.sql', import.meta.url),
  'utf8',
);

d('CC_0616 against a real database', () => {
  let c: pg.Client;
  let inviterId: string;
  let joinerId: string;
  let soloId: string;
  let alreadyApplied = false;

  beforeAll(async () => {
    c = new pg.Client({ connectionString: URL_ });
    await c.connect();
    await c.query('BEGIN');
    await c.query("SET LOCAL lock_timeout = '3s'");
    await c.query("SET LOCAL statement_timeout = '30s'");

    const live = await c.query(
      `SELECT pg_get_functiondef('public.complete_connect_flow(uuid,boolean)'::regprocedure) AS d`,
    );
    alreadyApplied = live.rows[0].d.includes('referral_joined');

    // A real inviter who holds a profile.
    const inv = await c.query(
      `SELECT user_id FROM connect.connected_profiles WHERE display_name IS NOT NULL LIMIT 1`,
    );
    inviterId = inv.rows[0].user_id;

    // Two users who have no profile yet — the only state a real claimant is ever in.
    const free = await c.query(
      `SELECT u.id FROM public.users u
         LEFT JOIN connect.connected_profiles cp ON cp.user_id = u.id
         LEFT JOIN connect.verification_sessions vs ON vs.user_id = u.id
        WHERE cp.user_id IS NULL AND vs.user_id IS NULL AND u.id <> $1
        LIMIT 2`,
      [inviterId],
    );
    expect(free.rows.length).toBe(2);
    joinerId = free.rows[0].id;
    soloId = free.rows[1].id;
  });

  afterAll(async () => {
    if (c) {
      await c.query('ROLLBACK');
      await c.end();
    }
  });

  /** Put `userId` one step away from completing, with a session the flow will accept. */
  async function seatSession(userId: string, name: string, codeId: string | null) {
    await c.query(
      `INSERT INTO connect.verification_sessions
         (user_id, step_reached, display_name_draft, legal_name_draft, region_draft, home_address_draft, invite_code_id)
       VALUES ($1, 'review', $2, 'Legal Name', 'IN', '1 Test St', $3)`,
      [userId, name, codeId],
    );
  }

  async function mintAndClaim(createdBy: string | null, claimantId: string) {
    const code = 'DBT616-' + Math.random().toString(36).slice(2, 10).toUpperCase();
    const ins = await c.query(
      `INSERT INTO connect.invite_codes (code, created_by, is_claimed, expires_at)
       VALUES ($1, $2, false, now() + interval '1 day') RETURNING id`,
      [code, createdBy],
    );
    const res = await c.query('SELECT public.claim_invite_code($1, $2) AS r', [code, claimantId]);
    return { codeId: ins.rows[0].id as string, result: res.rows[0].r };
  }

  const notifs = async (userId: string) =>
    (
      await c.query(
        `SELECT payload->>'role' AS role, payload->>'counterparty_name' AS name,
                payload->>'counterparty_id' AS counterparty_id, payload->>'invite_code_id' AS invite_code_id
           FROM public.notifications WHERE user_id = $1 AND type = 'referral_joined'`,
        [userId],
      )
    ).rows;

  /**
   * A failing assertion must not poison the cases after it. Without the finally, the first
   * failure leaves the transaction aborted and every later case reports the same misleading
   * 'current transaction is aborted' instead of its own result. Measured on the RED run.
   */
  async function withSavepoint(name: string, body: () => Promise<void>) {
    await c.query(`SAVEPOINT ${name}`);
    try {
      await body();
    } finally {
      await c.query(`ROLLBACK TO SAVEPOINT ${name}`);
    }
  }

  it('CONTROL: before the migration, finishing onboarding notifies nobody', async () => {
    if (alreadyApplied) {
      // Not a pass. The control cannot run, and saying so is the honest outcome.
      console.warn(
        '🔴 CONTROL SKIPPED: CC_0616 is already applied to this database, so the pre-migration ' +
          'behaviour it measures no longer exists. Re-run against a database without CC_0616 to ' +
          'exercise it. Do NOT relax this case to make it green.',
      );
      return;
    }
    await withSavepoint('s0', async () => {
      await mintAndClaim(inviterId, joinerId);
      await seatSession(joinerId, 'Control Name', null);
      await c.query('SELECT public.complete_connect_flow($1, false)', [joinerId]);
      // The old body emits nothing here; the inviter's only row came from the claim, nameless.
      const rows = await notifs(inviterId);
      expect(rows.length).toBe(1);
      expect(rows[0].name).toBe('A member');
    });
  });

  it('names the joiner on the inviter notification', async () => {
    await withSavepoint('s1', async () => {
      await c.query(MIGRATION);
      const { codeId } = await mintAndClaim(inviterId, joinerId);
      await seatSession(joinerId, 'Ada Lovelace', codeId);

      await c.query('SELECT public.complete_connect_flow($1, false)', [joinerId]);

      const rows = await notifs(inviterId);
      expect(rows.length).toBe(1);
      expect(rows[0].name).toBe('Ada Lovelace');
      expect(rows[0].name).not.toBe('A member');
      expect(rows[0].role).toBe('inviter');
      expect(rows[0].counterparty_id).toBe(joinerId);
      expect(rows[0].invite_code_id).toBe(codeId);
    });
  });

  it('the claim itself now writes exactly one notification, to the claimant', async () => {
    await withSavepoint('s2', async () => {
      await c.query(MIGRATION);
      const before = await c.query('SELECT count(*)::int AS n FROM public.notifications');
      const { result } = await mintAndClaim(inviterId, joinerId);
      const after = await c.query('SELECT count(*)::int AS n FROM public.notifications');

      expect(result.success).toBe(true);
      expect(after.rows[0].n - before.rows[0].n).toBe(1);
      const toInviter = await notifs(inviterId);
      expect(toInviter.length).toBe(0);
      const toJoiner = await notifs(joinerId);
      expect(toJoiner.length).toBe(1);
      expect(toJoiner[0].role).toBe('invitee');
    });
  });

  it('an admin code notifies nobody, and onboarding still completes', async () => {
    await withSavepoint('s3', async () => {
      await c.query(MIGRATION);
      const before = await c.query('SELECT count(*)::int AS n FROM public.notifications');
      await mintAndClaim(null, soloId); // created_by IS NULL — no invite_chains row
      await seatSession(soloId, 'Solo Joiner', null);

      const res = await c.query('SELECT public.complete_connect_flow($1, false) AS r', [soloId]);
      const after = await c.query('SELECT count(*)::int AS n FROM public.notifications');

      expect(res.rows[0].r.connected).toBe(true);
      expect(after.rows[0].n).toBe(before.rows[0].n);
    });
  });

  it('carries over the rest of the flow unchanged', async () => {
    await withSavepoint('s4', async () => {
      await c.query(MIGRATION);
      const { codeId } = await mintAndClaim(inviterId, joinerId);
      await seatSession(joinerId, 'Grace Hopper', codeId);

      const res = await c.query('SELECT public.complete_connect_flow($1, false) AS r', [joinerId]);
      expect(res.rows[0].r).toEqual({ connected: true, verification_status: 'verified', tier: 'connected' });

      const prof = await c.query(
        `SELECT display_name, account_standing, verification_status, tolerance_rating::text AS tr
           FROM connect.connected_profiles WHERE user_id = $1`,
        [joinerId],
      );
      expect(prof.rows[0]).toEqual({
        display_name: 'Grace Hopper',
        account_standing: 'active',
        verification_status: 'verified',
        tr: '10.00',
      });

      const sess = await c.query(
        `SELECT step_reached, legal_name_draft, home_address_draft FROM connect.verification_sessions WHERE user_id = $1`,
        [joinerId],
      );
      expect(sess.rows[0]).toEqual({ step_reached: 'complete', legal_name_draft: null, home_address_draft: null });

      const u = await c.query('SELECT display_name FROM public.users WHERE id = $1', [joinerId]);
      expect(u.rows[0].display_name).toBe('Grace Hopper');
    });
  });

  it('still refuses a second completion', async () => {
    await withSavepoint('s5', async () => {
      await c.query(MIGRATION);
      await seatSession(joinerId, 'Twice Over', null);
      await c.query('SELECT public.complete_connect_flow($1, false)', [joinerId]);

      // The flow advances the session to 'complete' and purges the drafts, so a bare second
      // call stops at INCOMPLETE_SESSION. Put the session back the way it was to reach the
      // arm this case is about: the profile already exists.
      await c.query(
        `UPDATE connect.verification_sessions
            SET step_reached = 'review', legal_name_draft = 'Legal Name', home_address_draft = '1 Test St'
          WHERE user_id = $1`,
        [joinerId],
      );
      await expect(c.query('SELECT public.complete_connect_flow($1, false)', [joinerId])).rejects.toThrow(
        /ALREADY_CONNECTED/,
      );
    });
  });
});
