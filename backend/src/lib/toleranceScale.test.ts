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
    expect(code).toContain('COALESCE(tolerance_rating, 10.00)');
    expect(code).not.toContain('COALESCE(tolerance_rating, 1.00)');
  });

  it('clamps the top of the range as well as the bottom', () => {
    // Review Focus 1. The deployed body floors with GREATEST but never caps, so a positive
    // delta could push tolerance past 10 — silent today, an exception once the CHECK lands,
    // and the suspend route's try/catch would swallow it.
    expect(code).toMatch(/LEAST\(\s*10\.00/);
    expect(code).toMatch(/GREATEST\(\s*0\.00/);
  });

  it("sets the function's default penalty to -1.00", () => {
    expect(code).toMatch(/p_tr_delta numeric DEFAULT '-1\.00'/);
    expect(code).not.toMatch(/p_tr_delta numeric DEFAULT '-0\.25'::numeric\)\s*\n\s*RETURNS/);
  });

  it('keeps the early return for an invitee with no chain row', () => {
    // Review Focus 3 — existing behaviour a rewrite can silently drop.
    expect(code).toContain('IF NOT FOUND OR v_inviter_id IS NULL THEN');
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
