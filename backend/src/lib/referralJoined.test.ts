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

/**
 * Just the replaced function, from its CREATE down to the end of its body. The post-verify
 * gate at the end of the file legitimately names the same strings the body does, so a
 * positional assertion over the whole file would measure the wrong region.
 */
const fn = (() => {
  const start = code.search(/^CREATE OR REPLACE FUNCTION/m);
  const end = code.indexOf('$function$;', start);
  if (start < 0 || end < 0) throw new Error('CC_0615: could not find the function definition');
  return code.slice(start, end);
})();

describe('CC_0615 — referral_joined on claim', () => {
  it('emits the type the other team asked for', () => {
    expect(code).toContain("'referral_joined'");
  });

  it('emits to both parties', () => {
    // One row addressed to the inviter, one to the claimant.
    expect(code).toMatch(/\(\s*v_row\.created_by,\s*'referral_joined'/);
    expect(code).toMatch(/\(\s*p_claimant_user_id,\s*'referral_joined'/);
  });

  it('emits only for user-created codes — EVERY emit, not just the first', () => {
    // Review Focus 4. An admin code has created_by IS NULL; a notification addressed to it
    // would violate notifications.user_id NOT NULL, raise 23502 inside a SECURITY DEFINER
    // function, and take the whole claim down.
    //
    // 🔴 CHECKING ONLY THE FIRST OCCURRENCE WOULD BE A HOLE. A later change that added a
    // SECOND emit outside the branch — the exact 23502 the header warns about — would leave
    // an indexOf-based guard green. Every occurrence is checked.
    const branch = fn.indexOf('IF v_row.created_by IS NOT NULL THEN');
    const endIf = fn.indexOf('END IF;', branch);
    expect(branch, 'the created_by branch is gone').toBeGreaterThan(-1);
    expect(endIf, 'the branch has no END IF').toBeGreaterThan(-1);

    const positions: number[] = [];
    for (let i = fn.indexOf('referral_joined'); i !== -1; i = fn.indexOf('referral_joined', i + 1)) {
      positions.push(i);
    }
    expect(positions.length, 'no referral_joined emit at all').toBeGreaterThan(0);
    for (const at of positions) {
      expect(at, `an emit at ${at} sits outside the created_by branch`).toBeGreaterThan(branch);
      expect(at, `an emit at ${at} sits outside the created_by branch`).toBeLessThan(endIf);
    }
  });

  it('tolerates a missing or NULL display name — BOTH ways it can be missing', () => {
    // Review Focus 5, and the hole a code review measured in the first version of this guard:
    // `COALESCE(cp.display_name, 'A member')` inside the query satisfies a loose regex on its
    // own, so deleting BOTH post-SELECT fallbacks left this test green. Those two lines are
    // the ones that handle "no connected_profiles row at all" — 22 of production's 36 users —
    // where SELECT INTO leaves the variable NULL and no in-query COALESCE can see it.
    expect(fn).toContain("COALESCE(cp.display_name, 'A member')");
    expect(fn).toContain("v_inviter_name := COALESCE(v_inviter_name, 'A member');");
    expect(fn).toContain("v_claimant_name := COALESCE(v_claimant_name, 'A member');");
  });

  describe('the statements the rewrite carries over unchanged', () => {
    it('still locks the code row before reading it', () => {
      // Without FOR UPDATE two simultaneous claims of one code can both pass the is_claimed
      // check. Nothing about the notification change should touch this, and nothing did.
      expect(fn).toMatch(/FROM connect\.invite_codes\s*\n\s*WHERE code = p_code\s*\n\s*FOR UPDATE;/);
    });

    it('still marks the code claimed', () => {
      expect(fn).toMatch(/UPDATE connect\.invite_codes\s*\n\s*SET is_claimed = true/);
      expect(fn).toContain('claimed_by = p_claimant_user_id');
    });

    it('still records the invite chain', () => {
      expect(fn).toContain(
        'INSERT INTO connect.invite_chains (inviter_id, invitee_id, invite_code_id)',
      );
    });

    it('is still SECURITY DEFINER', () => {
      expect(fn).toContain('SECURITY DEFINER');
    });
  });

  it('ends with a post-verify gate that can fail the apply', () => {
    // Repo rule (backend/migrations/CLAUDE.md): applied once, by hand, with no runner to
    // check afterwards. Without a gate, a partial apply exits clean.
    expect(code).toMatch(/DO \$[a-z_]*\$/);
    expect(code).toMatch(/RAISE EXCEPTION 'CC_0615/);
  });

  it("explains where the deployed SET search_path came from", () => {
    // 🔴 NO MIGRATION IN THIS REPO EVER SET IT. Migration 025 created this function with no
    // search_path at all, and the two hardening passes (1066, CA_0350) do not name it — so
    // production and the repo's SQL history already disagree about this function once. A
    // reader comparing this file to 025 must not conclude that this file added it.
    const header = sql
      .split('\n')
      .filter((line) => /^\s*--/.test(line))
      .join('\n');
    expect(header).toMatch(/search_path/);
    expect(header).toMatch(/025/);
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
