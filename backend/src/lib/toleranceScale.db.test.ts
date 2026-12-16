/**
 * The real proof of CC_0614: the migration's own text, applied to a real database, and the
 * function called for its behaviour.
 *
 * 🔴 WHY THIS EXISTS. toleranceScale.test.ts reads the migration's characters. Characters are
 * not behaviour. Nothing in the text guard would notice if `LEAST(10.00, GREATEST(0.00, …))`
 * were written in a way Postgres rejects, if the CHECK failed to validate against the rows
 * already in the table, or if the replaced function still resolved to the old body. Those are
 * the failures that only a connection can see.
 *
 * HOW IT IS SAFE TO POINT AT PROD. Same house pattern as inviteQuota.db.test.ts and
 * compassRecalibration.db.test.ts:
 *
 *   - Opt-in only. It runs when INVITE_DB_TEST_URL is set, and nothing else sets it.
 *     ⚠ The guard means "a variable someone set on purpose", NOT "a different database". The
 *     documented invocation is literally INVITE_DB_TEST_URL="$DATABASE_URL". Set it per
 *     command, never in a shell profile.
 *   - Everything happens inside ONE outer transaction that always ends in ROLLBACK, and each
 *     case runs inside its own savepoint on top of that.
 *   - It CREATES NO USER AND NO PROFILE. connect.connected_profiles.user_id is a foreign key
 *     to public.users(id), which is a foreign key to auth.users(id), so a self-contained
 *     fixture would mean INSERTing into an auth table on production. It reads existing
 *     members instead and writes only columns the feature owns.
 *
 * 🔴🔴 THIS ONE IS NOISIER THAN ITS SIBLINGS, AND THE DIFFERENCE MATTERS. The migration
 *    contains two ALTER TABLE … ADD CONSTRAINT statements, and ADD CONSTRAINT takes an ACCESS
 *    EXCLUSIVE lock on connect.connected_profiles — which blocks readers, not just writers.
 *    Rolling back to a savepoint does NOT release a lock: once the first case applies the
 *    file, that lock is held until the outer ROLLBACK at the end of the run. For the few
 *    seconds this file takes, every query against connect.connected_profiles anywhere in
 *    production waits. The table holds 14 rows, so validation itself is instant, and
 *    lock_timeout below makes the test fail rather than queue behind someone else's lock.
 *    ▶ Run this deliberately, once, and never during a release.
 *
 * PROVING IT BITES. Case 1 is the positive control: it calls the DEPLOYED function before any
 * apply and asserts the OLD arithmetic (10.00 - 0.25 = 9.75). If that case ever passes with
 * 9.00, the database already has CC_0614 and every later case is proving nothing. Case 2
 * asserts the applied function definition BEFORE asserting its behaviour, so "the file did not
 * apply" cannot read as "the new scale is wrong".
 *
 *   INVITE_DB_TEST_URL="$DATABASE_URL" npx vitest run src/lib/toleranceScale.db.test.ts
 *
 * Spec: docs/superpowers/specs/2026-12-14-invite-keys-design.md §15.3.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const DB_URL = process.env.INVITE_DB_TEST_URL;

const MIGRATION = readFileSync(
  new URL('../../migrations/CC_0614_connect_tolerance_rating_scale.sql', import.meta.url),
  'utf8',
);

const maybe = DB_URL ? describe : describe.skip;

maybe('CC_0614 against a real database', () => {
  let db: pg.Client;
  let alreadyApplied = false;

  /** An invitee that has a chain row, and the inviter that row names. */
  let invitee: string;
  let inviter: string;

  beforeAll(async () => {
    db = new pg.Client({ connectionString: DB_URL });
    await db.connect();
    await db.query('BEGIN');
    // Fail fast rather than queue behind another session's lock on connected_profiles.
    await db.query("SET LOCAL lock_timeout = '3s'");
    await db.query("SET LOCAL statement_timeout = '30s'");

    // 🔴 POST-APPLY MODE. The control below measures the behaviour CC_0614 replaces.
    // Once CC_0614 is applied to this database that behaviour no longer exists, and the
    // control cannot pass. Read the live body and say so, rather than relaxing the number —
    // relaxing it would delete the control while leaving it looking like one.
    alreadyApplied = (await db.query(`SELECT pg_get_functiondef('connect.sanction_invitee(uuid,numeric)'::regprocedure) AS d`)).rows[0].d.includes('COALESCE(p_tr_delta, -1.00)');

    const { rows } = await db.query(
      `SELECT ic.invitee_id, ic.inviter_id
         FROM connect.invite_chains ic
         JOIN connect.connected_profiles cp ON cp.user_id = ic.inviter_id
        WHERE cp.deleted_at IS NULL
        ORDER BY ic.invitee_id
        LIMIT 1`,
    );
    if (rows.length === 0) {
      throw new Error(
        'toleranceScale.db.test: no invite_chains row whose inviter still has a live profile. ' +
          'This control needs one. Fix the fixture, do not delete the cases.',
      );
    }
    invitee = rows[0].invitee_id as string;
    inviter = rows[0].inviter_id as string;
  });

  afterAll(async () => {
    // Unconditional: nothing this file did may survive, including the two constraints.
    await db.query('ROLLBACK');
    await db.end();
  });

  /** Run one case inside a savepoint that is always rolled back. */
  async function inSavepoint(name: string, body: () => Promise<void>): Promise<void> {
    await db.query(`SAVEPOINT ${name}`);
    try {
      await body();
    } finally {
      await db.query(`ROLLBACK TO SAVEPOINT ${name}`);
    }
  }

  /** Put the inviter on a known rating, so a case asserts arithmetic and not history. */
  async function setInviterTolerance(value: string): Promise<void> {
    await db.query('UPDATE connect.connected_profiles SET tolerance_rating = $1 WHERE user_id = $2', [
      value,
      inviter,
    ]);
  }

  async function toleranceOfInviter(): Promise<string | null> {
    const { rows } = await db.query(
      'SELECT tolerance_rating FROM connect.connected_profiles WHERE user_id = $1',
      [inviter],
    );
    return rows[0].tolerance_rating as string | null;
  }

  it('CONTROL: before the migration, a sanction from 10.00 lands at 9.75', async () => {
    if (alreadyApplied) {
      console.warn(
        '🔴 CONTROL SKIPPED: CC_0614 is already applied to this database, so a sanction from 10.00 landing at 9.75 ' +
          'is no longer the behaviour to measure. Run this file against a database without ' +
          'CC_0614 to exercise it. Do NOT relax the assertion to make it green.',
      );
      return;
    }
    await inSavepoint('control_old_scale', async () => {
      await setInviterTolerance('10.00');
      await db.query('SELECT connect.sanction_invitee($1)', [invitee]);
      // 🔴 If this reads 9.00, CC_0614 is already applied to the database under test and
      // every case below proves nothing. Fix the database, do not relax this number.
      expect(await toleranceOfInviter()).toBe('9.75');
    });
  });

  it('after the migration, the same sanction lands at 9.00', async () => {
    await inSavepoint('new_scale', async () => {
      await db.query(MIGRATION);

      // Assert the apply took, BEFORE asserting behaviour: a file that silently did not
      // apply would otherwise read as "the new scale is wrong".
      const { rows } = await db.query(
        `SELECT pg_get_functiondef(p.oid) AS def
           FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
          WHERE n.nspname = 'connect' AND p.proname = 'sanction_invitee'`,
      );
      expect(rows).toHaveLength(1);
      expect(rows[0].def).toContain("DEFAULT '-1.00'::numeric");
      expect(rows[0].def).toContain('LEAST(10.00, GREATEST(0.00, COALESCE(tolerance_rating, 10.00)');

      await setInviterTolerance('10.00');
      await db.query('SELECT connect.sanction_invitee($1)', [invitee]);
      expect(await toleranceOfInviter()).toBe('9.00');
    });
  });

  it('a positive delta cannot push tolerance above 10.00 and does not raise', async () => {
    // Review Focus 1. Before the top clamp this wrote 15.00; with the CHECK and no clamp it
    // would raise 23514 inside a SECURITY DEFINER function, and the suspend route swallows
    // that exception.
    await inSavepoint('top_clamp', async () => {
      await db.query(MIGRATION);
      await setInviterTolerance('10.00');
      await db.query('SELECT connect.sanction_invitee($1, $2)', [invitee, '5']);
      expect(await toleranceOfInviter()).toBe('10.00');
    });
  });

  it('a NULL delta does not zero the rating and suspend the inviter', async () => {
    // 🔴 GREATEST AND LEAST IGNORE NULL ARGUMENTS. Without COALESCE(p_tr_delta, -1.00),
    // GREATEST(0.00, 10.00 + NULL) is 0.00, LEAST(10.00, 0.00) is 0.00, and the suspend arm
    // fires — a NULL argument would suspend the inviter outright. Found by code review.
    await inSavepoint('null_delta', async () => {
      await db.query(MIGRATION);
      await setInviterTolerance('10.00');
      await db.query('UPDATE connect.connected_profiles SET account_standing = $1 WHERE user_id = $2', [
        'active',
        inviter,
      ]);
      await db.query('SELECT connect.sanction_invitee($1, $2)', [invitee, null]);

      expect(await toleranceOfInviter()).toBe('9.00');
      const { rows } = await db.query(
        'SELECT account_standing FROM connect.connected_profiles WHERE user_id = $1',
        [inviter],
      );
      expect(rows[0].account_standing).toBe('active');
    });
  });

  it('an invitee with no chain row is a no-op', async () => {
    // Review Focus 3. The chain row is deleted inside the savepoint rather than hunting for a
    // member who happens to lack one, so the case does not depend on the shape of production.
    await inSavepoint('no_chain_row', async () => {
      await db.query(MIGRATION);
      await setInviterTolerance('10.00');
      await db.query('DELETE FROM connect.invite_chains WHERE invitee_id = $1', [invitee]);

      const before = await db.query(
        "SELECT count(*)::int AS n FROM public.notifications WHERE user_id = $1 AND type = 'invitee_sanctioned'",
        [inviter],
      );
      await db.query('SELECT connect.sanction_invitee($1)', [invitee]);
      const after = await db.query(
        "SELECT count(*)::int AS n FROM public.notifications WHERE user_id = $1 AND type = 'invitee_sanctioned'",
        [inviter],
      );

      expect(await toleranceOfInviter()).toBe('10.00');
      expect(after.rows[0].n).toBe(before.rows[0].n);
    });
  });

  it('both CHECK constraints reject an out-of-range write', async () => {
    await inSavepoint('check_constraints', async () => {
      await db.query(MIGRATION);

      for (const column of ['tolerance_rating', 'veracity_rating']) {
        await db.query('SAVEPOINT one_column');
        let code: string | undefined;
        try {
          await db.query(
            `UPDATE connect.connected_profiles SET ${column} = 11 WHERE user_id = $1`,
            [inviter],
          );
        } catch (error) {
          code = (error as { code?: string }).code;
        }
        await db.query('ROLLBACK TO SAVEPOINT one_column');
        expect(code, `${column} accepted 11`).toBe('23514');
      }
    });
  });
});
