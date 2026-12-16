/**
 * Text guard over CC_0614 — the tolerance-rating scale.
 *
 * 🔴 WHY A TEXT GUARD AND NOT A MOCKED TEST. Everything CC_0614 changes lives inside a
 * plpgsql function body. A mocked test cannot see SQL: it resolves a stub, so a migration
 * could say anything at all and every mocked test in inviteQuotaService.test.ts would stay
 * green. The real proof is toleranceScale.db.test.ts, which applies this file against a
 * real database — but that test is opt-in and does not run in CI. This file is what runs on
 * every push, so it guards the four values the design pins, in the only way CI can reach
 * them: by reading the characters.
 *
 * ⚠ WHAT THIS FILE CANNOT DO. It proves the text says the right thing. It does NOT prove
 * the function behaves. Only the db test does that. Neither replaces the other.
 *
 * Spec: docs/superpowers/specs/2026-12-14-invite-keys-design.md §15.3.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const sql = readFileSync(
  new URL('../../migrations/CC_0614_connect_tolerance_rating_scale.sql', import.meta.url),
  'utf8',
);

/**
 * The file with its `--` comment lines removed: the statements Postgres will actually run.
 *
 * 🔴 EVERY ASSERTION BELOW READS THIS, NOT `sql`. The repo requires a migration that
 * overwrites a value to quote the OLD value verbatim in its own header, so this file's
 * header contains `COALESCE(tolerance_rating, 1.00)` and `DEFAULT '-0.25'` on purpose. A
 * guard that searched the whole file would fail on its own required documentation — and,
 * worse, a guard looking for the NEW values would pass on a file that only mentioned them
 * in a comment. Stripping the header is what makes both directions mean something.
 */
const code = sql
  .split('\n')
  .filter((line) => !/^\s*--/.test(line))
  .join('\n');

/**
 * Just the replaced function, from its CREATE down to the end of its body.
 *
 * 🔴 WHY THIS IS SEPARATE FROM `code`. The post-verify gate at the end of the file legitimately
 * contains the OLD strings — it raises if the live body still carries the 0-1 scale, so it has
 * to name it. An assertion like "the file does not contain COALESCE(tolerance_rating, 1.00)"
 * would therefore fail on a gate that is doing its job. Body assertions read this region;
 * file-level assertions (the constraints, the lock_timeout, the gate itself) read `code`.
 */
const fnBody = (() => {
  const start = code.indexOf('CREATE OR REPLACE FUNCTION connect.sanction_invitee');
  const end = code.indexOf('$function$;', start);
  if (start < 0 || end < 0) throw new Error('CC_0614: could not find the function definition');
  return code.slice(start, end);
})();

const service = readFileSync(new URL('./inviteQuotaService.ts', import.meta.url), 'utf8');

/**
 * enrollService with its comments removed, for the same reason `code` strips the migration's
 * header: the file's header deliberately records WHAT CC_0614 removed and why, so a guard
 * that searched the whole file would fail on its own documentation. A comment is not a call.
 */
const enrollCode = readFileSync(new URL('./enrollService.ts', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .split('\n')
  .filter((line) => !/^\s*\/\//.test(line))
  .join('\n');

describe('CC_0614 — the tolerance scale migration', () => {
  it('coalesces a NULL tolerance to 10.00 and never to 1.00', () => {
    expect(fnBody).toContain('COALESCE(tolerance_rating, 10.00)');
    expect(fnBody).not.toContain('COALESCE(tolerance_rating, 1.00)');
  });

  it('clamps the top of the range as well as the bottom', () => {
    // Review Focus 1. The deployed body floors with GREATEST but never caps, so a positive
    // delta could push tolerance past 10 — silent today, an exception once the CHECK lands,
    // and the suspend route's try/catch would swallow it.
    expect(fnBody).toMatch(/LEAST\(\s*10\.00/);
    expect(fnBody).toMatch(/GREATEST\(\s*0\.00/);
  });

  it("sets the function's default penalty to -1.00", () => {
    expect(fnBody).toMatch(/p_tr_delta numeric DEFAULT '-1\.00'/);
    expect(fnBody).not.toMatch(/p_tr_delta numeric DEFAULT '-0\.25'::numeric\)\s*\n\s*RETURNS/);
  });

  it('keeps the early return for an invitee with no chain row', () => {
    // Review Focus 3 — existing behaviour a rewrite can silently drop.
    expect(fnBody).toContain('IF NOT FOUND OR v_inviter_id IS NULL THEN');
  });

  it('constrains both unconstrained rating columns to 0-10', () => {
    expect(code).toMatch(
      /CHECK \(tolerance_rating >= 0 AND tolerance_rating <= 10\)/,
    );
    expect(code).toMatch(/CHECK \(veracity_rating >= 0 AND veracity_rating <= 10\)/);
  });

  it('drops the dead adjust_inviter_tolerance_rating', () => {
    expect(code).toMatch(/DROP FUNCTION IF EXISTS connect\.adjust_inviter_tolerance_rating/);
  });

  it('the wrapper default and the SQL default are the same number', () => {
    // 🔴 THIS IS THE TEST THAT WOULD HAVE CAUGHT AN INERT MIGRATION. sanctionInvitee always
    // passes both arguments, so the SQL DEFAULT never reaches the live path: changing the
    // migration without changing the wrapper would have shipped a no-op that reviewed well.
    // Compared as numbers, because TypeScript writes -1.0 and SQL writes '-1.00'.
    const fromSql = code.match(/p_tr_delta numeric DEFAULT '(-?\d+(?:\.\d+)?)'/);
    const fromWrapper = service.match(/trDelta: number = (-?\d+(?:\.\d+)?)/);
    expect(fromSql, 'no p_tr_delta default found in CC_0614').not.toBeNull();
    expect(fromWrapper, 'no trDelta default found in inviteQuotaService.ts').not.toBeNull();
    expect(Number(fromWrapper![1])).toBe(Number(fromSql![1]));
    expect(Number(fromSql![1])).toBe(-1);
  });

  it('no source file still calls the dropped function', () => {
    // 🔴 The migration DROPs connect.adjust_inviter_tolerance_rating. Deployed TypeScript that
    // still names it would be code pointed at a function that no longer exists — survivable
    // today only because the wrapper had no caller, which is exactly the kind of harmless
    // that stops being harmless when someone wires it up.
    expect(enrollCode).not.toContain('adjust_inviter_tolerance_rating');
    expect(enrollCode).not.toContain('adjustInviterToleranceRating');
  });

  // -------------------------------------------------------------------------------------
  // The statements this migration promises it did NOT change.
  //
  // 🔴 WHY THESE EXIST. A code review of this branch measured the hole: the migration's
  // header says the 60-day slot lock, the suspend-at-zero arm and the notification INSERT are
  // "carried over unchanged", and every test above stayed green when each of them was deleted
  // from the file. A rewrite of a SECURITY DEFINER body is exactly where a silently dropped
  // statement hides, and the guard for it was the header's own prose. These assertions are
  // the guard. Each was watched failing with its statement removed.
  // -------------------------------------------------------------------------------------
  describe('the statements the rewrite carries over unchanged', () => {
    it('still locks the inviter slot for 60 days', () => {
      expect(fnBody).toContain("v_lock_until    TIMESTAMPTZ := now() + interval '60 days'");
      expect(fnBody).toMatch(/UPDATE connect\.invite_chains\s*\n\s*SET\s+slot_locked_until = v_lock_until/);
    });

    it('still captures the new rating, which the suspend arm depends on', () => {
      // Without RETURNING … INTO, v_new_tr stays NULL, `IF v_new_tr <= 0.00` is never true,
      // and the auto-suspend silently stops working. Nothing else would show it.
      expect(fnBody).toContain('RETURNING tolerance_rating INTO v_new_tr');
    });

    it('still suspends the inviter at zero', () => {
      expect(fnBody).toMatch(/IF v_new_tr <= 0\.00 THEN/);
      expect(fnBody).toMatch(/SET\s+account_standing = 'suspended'/);
    });

    it('still stamps updated_at', () => {
      expect(fnBody).toMatch(/updated_at\s+= now\(\)/);
    });

    it('still notifies the inviter, with all three payload keys', () => {
      expect(fnBody).toContain("'invitee_sanctioned'");
      expect(fnBody).toContain('INSERT INTO public.notifications (user_id, type, payload)');
      for (const key of ['invitee_id', 'slot_locked_until', 'tr_impact']) {
        expect(fnBody, `payload key ${key} lost`).toContain(`'${key}'`);
      }
    });

    it('is still SECURITY DEFINER with an empty search_path', () => {
      // Dropping either is a privilege change that no behavioural test would notice.
      expect(fnBody).toContain('SECURITY DEFINER');
      expect(fnBody).toMatch(/SET search_path TO ''/);
      expect(fnBody).not.toMatch(/SET search_path TO 'public'/);
    });
  });

  it('defends against a NULL delta, which would zero the rating and suspend the inviter', () => {
    // 🔴 GREATEST and LEAST IGNORE NULL ARGUMENTS. GREATEST(0.00, 10.00 + NULL) is 0.00, so
    // LEAST(10.00, 0.00) is 0.00, so `IF v_new_tr <= 0.00` fires and the inviter is suspended
    // outright. The old body did the same, so this is not a regression — but this is the file
    // that added a clamp to stop a bad delta becoming a catastrophe the suspend route
    // swallows, and the NULL case is worse than the exception the clamp prevents.
    expect(fnBody).toMatch(/COALESCE\(p_tr_delta, -1\.00\)/);
  });

  it('bounds how long it can block readers of connected_profiles', () => {
    // ADD CONSTRAINT takes ACCESS EXCLUSIVE, which blocks readers, not just writers. The
    // apply runner sets statement_timeout but no lock_timeout, so without this the ALTER
    // queues behind any conflicting lock and every reader queues behind the ALTER.
    expect(code).toMatch(/SET LOCAL lock_timeout/);
  });

  it('can be applied twice without raising', () => {
    // Repo rule (backend/migrations/CLAUDE.md): there is no runner and no schema_migrations
    // table, so a migration must be idempotent. Bare ADD CONSTRAINT raises 42710 on a second
    // apply, which reads as a failure rather than a no-op.
    expect(code).not.toMatch(/^ALTER TABLE/m);
    expect(code).toMatch(/pg_constraint/);
  });

  it('ends with a post-verify gate that can fail the apply', () => {
    // Repo rule: end with a DO $$ … $$ post-verify gate. Without one, an apply that did only
    // part of the work exits clean.
    expect(code).toMatch(/DO \$[a-z_]*\$/);
    expect(code).toMatch(/RAISE EXCEPTION 'CC_0614/);
  });

  it('records both overwritten values verbatim in its own header', () => {
    // Repo rule: a migration that overwrites a value records the old value in its header.
    // Stripping comments for every other assertion above means this is the ONLY thing left
    // holding the header to that rule, so it is asserted directly.
    const header = sql
      .split('\n')
      .filter((line) => /^\s*--/.test(line))
      .join('\n');
    expect(header).toContain("DEFAULT '-0.25'::numeric");
    expect(header).toContain('COALESCE(tolerance_rating, 1.00)');
  });
});
