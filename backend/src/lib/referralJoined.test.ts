/**
 * Text guard over CC_0615 — referral_joined on claim.
 *
 * 🔴 WHY A TEXT GUARD. Everything CC_0615 adds lives inside a plpgsql function body, and
 * every TypeScript test of the claim path is mocked. A mock resolves a stub, so it cannot
 * tell whether the function writes two notifications, one, or none. The real proof is
 * referralJoined.db.test.ts, which is opt-in and does not run in CI. This file is what runs
 * on every push.
 *
 * ⚠ It proves the text says the right thing. Only the db test proves the function behaves.
 *
 * Spec: docs/superpowers/specs/2026-12-14-invite-keys-design.md §15.4; the request is
 * Civic Spaces note 12 §6.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const sql = readFileSync(
  new URL('../../migrations/CC_0615_connect_referral_joined_on_claim.sql', import.meta.url),
  'utf8',
);

/**
 * The file with its `--` comment lines removed: the statements Postgres will actually run.
 * The header quotes the deployed body it replaces, so a guard that read the whole file could
 * be satisfied by documentation instead of by code.
 */
const code = sql
  .split('\n')
  .filter((line) => !/^\s*--/.test(line))
  .join('\n');

describe('CC_0615 — referral_joined on claim', () => {
  it('emits the type the other team asked for', () => {
    expect(code).toContain("'referral_joined'");
  });

  it('emits to both parties', () => {
    // One row addressed to the inviter, one to the claimant.
    expect(code).toMatch(/\(\s*v_row\.created_by,\s*'referral_joined'/);
    expect(code).toMatch(/\(\s*p_claimant_user_id,\s*'referral_joined'/);
  });

  it('emits only for user-created codes', () => {
    // Review Focus 4. An admin code has created_by IS NULL; a notification addressed to it
    // would violate notifications.user_id NOT NULL, and there is no inviter to tell anyway.
    const branch = code.indexOf('IF v_row.created_by IS NOT NULL THEN');
    const emit = code.indexOf('referral_joined');
    const endIf = code.indexOf('END IF;', branch);
    expect(branch, 'the created_by branch is gone').toBeGreaterThan(-1);
    expect(endIf, 'the branch has no END IF').toBeGreaterThan(-1);
    expect(emit).toBeGreaterThan(branch);
    expect(emit).toBeLessThan(endIf);
  });

  it('tolerates a missing or NULL display name', () => {
    // Review Focus 5. A party with no connected_profiles row, or a NULL display_name, must
    // still produce a notification rather than a NULL-propagated payload or no row at all.
    expect(code).toMatch(/COALESCE\([^)]*display_name/);
  });

  it('does not change the function signature or return shape', () => {
    expect(code).toContain('claim_invite_code(p_code text, p_claimant_user_id uuid)');
    expect(code).toContain('RETURNS jsonb');
    expect(code).toContain("'success', true");
    expect(code).toContain("'inviter_id', v_row.created_by");
    expect(code).toContain("'code_id', v_row.id");
    // The four refusal paths the callers already branch on.
    for (const err of ['INVALID_CODE', 'CODE_ALREADY_CLAIMED', 'CODE_EXPIRED', 'SELF_INVITE_BLOCKED']) {
      expect(code, `${err} refusal lost`).toContain(err);
    }
  });

  it('stays in public and creates nothing there', () => {
    // Repo rule: never create a table or view in public. Replacing a function that already
    // lives there is allowed; adding anything else is not.
    expect(code).toContain('CREATE OR REPLACE FUNCTION public.claim_invite_code');
    expect(code).not.toMatch(/CREATE (TABLE|VIEW|MATERIALIZED VIEW)/i);
  });

  it('has no CRLF line endings', () => {
    // The deployed body is stored with CRLF. Copying it verbatim would carry those into the
    // repo, where every later diff of this file reads as a whole-file rewrite.
    expect(sql).not.toContain('\r');
  });
});
