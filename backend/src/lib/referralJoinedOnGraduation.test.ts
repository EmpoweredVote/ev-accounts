/**
 * Text guards for CC_0616 — the inviter learns the joiner's NAME.
 *
 * CC_0615 emitted both referral_joined rows from claim_invite_code. That was wrong on one
 * side and could never have been right: a claim happens BEFORE the claimant has a
 * connect.connected_profiles row, by construction —
 *   - routes/connect.ts returns 409 ALREADY_CONNECTED if a profile exists, THEN claims
 *   - routes/invites.ts calls claiming "the first step toward BECOMING Connected"
 *   - public.complete_connect_flow is what creates the profile, afterwards
 * so `SELECT display_name INTO v_claimant_name` always missed and the inviter's row always
 * read 'A member'. Not an edge case: the only case. Spec 15.4 asks for the name.
 *
 * CC_0616 moves the INVITER-side emit to complete_connect_flow, where the name is
 * v_session.display_name_draft — a value the function has already refused to run without
 * (MISSING_REQUIRED_FIELDS). The INVITEE-side emit stays in claim_invite_code: the inviter
 * always has a profile, so that name was always available, and telling the newcomer who
 * vouched for them at claim time is the point of 15.4.
 *
 * These guards run in CI with no database. The behaviour is proved in
 * referralJoinedOnGraduation.db.test.ts, which is opt-in on INVITE_DB_TEST_URL.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const sql = readFileSync(
  new URL('../../migrations/CC_0616_connect_referral_joined_on_graduation.sql', import.meta.url),
  'utf8',
);

/**
 * The header quotes the body it overwrites, verbatim, because the repo requires it. A guard
 * that reads the whole file therefore passes on the header's copy of the very string it is
 * meant to forbid. Strip comment lines and assert against the executable SQL.
 */
const code = sql
  .split('\n')
  .filter((line) => !/^\s*--/.test(line))
  .join('\n');

/** The two function bodies this migration replaces, as separate regions. */
function region(name: string): string {
  const start = code.indexOf(`CREATE OR REPLACE FUNCTION ${name}`);
  if (start < 0) throw new Error(`CC_0616: no CREATE OR REPLACE for ${name}`);
  const end = code.indexOf('$function$;', start);
  if (end < 0) throw new Error(`CC_0616: unterminated body for ${name}`);
  return code.slice(start, end);
}

const graduation = region('public.complete_connect_flow');
const claim = region('public.claim_invite_code');

describe('CC_0616 replaces both functions in one file', () => {
  it('rewrites complete_connect_flow and claim_invite_code', () => {
    expect(graduation.length).toBeGreaterThan(0);
    expect(claim.length).toBeGreaterThan(0);
  });

  it('says why one file carries both, rather than splitting them', () => {
    // Split across two migrations, there is a window where the inviter row is emitted twice
    // or not at all, depending on the order. The header has to justify the pairing.
    expect(sql).toMatch(/one file|same file|atomic|single transaction/i);
  });
});

describe('the inviter is told the joiner by name', () => {
  it('emits referral_joined from complete_connect_flow', () => {
    expect(graduation).toContain('referral_joined');
  });

  it("uses the session's display_name_draft as the counterparty name", () => {
    expect(graduation).toContain('display_name_draft');
    expect(graduation).toMatch(/'counterparty_name'\s*,\s*v_session\.display_name_draft/);
  });

  it("does NOT fall back to 'A member' on the inviter's row", () => {
    // complete_connect_flow raises MISSING_REQUIRED_FIELDS when display_name_draft is NULL,
    // so by the time the emit runs the name is guaranteed. A fallback here would be dead
    // code that hides a real failure.
    expect(graduation).not.toContain('A member');
  });

  it('marks the row as the inviter side', () => {
    expect(graduation).toMatch(/'role'\s*,\s*'inviter'/);
  });

  it('names the joiner as the counterparty id', () => {
    expect(graduation).toMatch(/'counterparty_id'\s*,\s*p_user_id/);
  });

  it('carries the invite_code_id the session recorded', () => {
    expect(graduation).toContain('invite_code_id');
  });
});

describe('the emit is guarded, so an admin code writes nothing', () => {
  it('looks the inviter up from invite_chains', () => {
    // Exact: a substring match still passes against connect.invite_chains_nope.
    expect(graduation).toContain('FROM connect.invite_chains ic');
    expect(graduation).toMatch(/WHERE ic\.invitee_id = p_user_id/);
  });

  it('writes only when an inviter exists', () => {
    // A code with created_by IS NULL never produced an invite_chains row, so there is no
    // inviter. notifications.user_id is NOT NULL: an unguarded insert is a 23502 that would
    // take down the last step of signup.
    const guard = graduation.indexOf('IF v_inviter_id IS NOT NULL THEN');
    expect(guard).toBeGreaterThan(-1);
    const endIf = graduation.indexOf('END IF;', guard);
    expect(endIf).toBeGreaterThan(guard);

    let i = graduation.indexOf('referral_joined');
    expect(i).toBeGreaterThan(-1);
    while (i !== -1) {
      expect(i).toBeGreaterThan(guard);
      expect(i).toBeLessThan(endIf);
      i = graduation.indexOf('referral_joined', i + 1);
    }
  });
});

describe('claim_invite_code keeps the invitee side and loses the inviter side', () => {
  it('still tells the claimant who invited them', () => {
    expect(claim).toMatch(/'role'\s*,\s*'invitee'/);
    expect(claim).toContain('v_inviter_name');
  });

  it('no longer emits the inviter-side row', () => {
    expect(claim).not.toMatch(/'role'\s*,\s*'inviter'/);
  });

  it('drops the claimant-name lookup that could never find a row', () => {
    expect(claim).not.toContain('v_claimant_name');
  });

  it('still falls back for the inviter name, which can legitimately be absent', () => {
    // An inviter always has a profile, but display_name is nullable and a deleted profile
    // is possible. SELECT ... INTO leaves the variable NULL on no rows, which an in-query
    // COALESCE cannot catch, so the assignment fallback stays.
    expect(claim).toMatch(/v_inviter_name\s*:=\s*COALESCE\(v_inviter_name,\s*'A member'\)/);
  });
});

describe('the statements both rewrites carry over unchanged', () => {
  it('keeps complete_connect_flow refusing an incomplete session', () => {
    expect(graduation).toContain("RAISE EXCEPTION 'NO_SESSION'");
    expect(graduation).toContain("RAISE EXCEPTION 'INCOMPLETE_SESSION'");
    expect(graduation).toContain("RAISE EXCEPTION 'MISSING_REQUIRED_FIELDS'");
    expect(graduation).toContain("RAISE EXCEPTION 'ALREADY_CONNECTED'");
  });

  it('keeps the profile insert, the draft purge and the users sync', () => {
    expect(graduation).toContain('INSERT INTO connect.connected_profiles');
    expect(graduation).toMatch(/legal_name_draft\s*=\s*NULL/);
    expect(graduation).toMatch(/UPDATE public\.users/);
    expect(graduation).toContain("'connected', true");
  });

  it('keeps claim_invite_code locking the code row and writing the chain', () => {
    expect(claim).toContain('FOR UPDATE');
    expect(claim).toContain('INSERT INTO connect.invite_chains');
  });

  it('keeps both functions SECURITY DEFINER with a pinned search_path', () => {
    expect(graduation).toContain('SECURITY DEFINER');
    expect(graduation).toMatch(/SET search_path TO ''/);
    expect(claim).toContain('SECURITY DEFINER');
    expect(claim).toMatch(/SET search_path TO '(public)?'/);
  });

  it('schema-qualifies every table it touches, because search_path is empty', () => {
    // With search_path '' an unqualified name does not resolve at all.
    expect(graduation).toContain('public.notifications');
    expect(graduation).toContain('connect.invite_chains');
  });
});

describe('the migration is safe to run twice and checks itself', () => {
  it('is written with LF line endings', () => {
    // .gitattributes normalises on commit, but the file is APPLIED from disk by
    // apply-migration-file.mjs, so a CRLF working copy is what production would receive.
    expect(sql).not.toContain('\r');
  });

  it('replaces rather than alters', () => {
    expect(code).not.toMatch(/^ALTER TABLE/m);
  });

  it('bounds the time it will wait for a lock', () => {
    expect(code).toContain('SET LOCAL lock_timeout');
  });

  it('ends in a post-verify gate that raises', () => {
    expect(code).toMatch(/DO \$gate\$/);
    // Per letter, not a total: gate A has exactly one raise, so a count threshold
    // stays green while A is defanged. Every gate must be able to stop the apply.
    for (const letter of ['A', 'B', 'C', 'D', 'E']) {
      expect(code).toContain(`RAISE EXCEPTION 'CC_0616 gate ${letter}`);
    }
  });

  it('pins the overload count of both functions, not just their text', () => {
    // A SELECT INTO over several overloads takes an arbitrary row without raising.
    expect(code).toMatch(/complete_connect_flow[\s\S]*?count\(\*\)/);
    expect(code).toMatch(/claim_invite_code[\s\S]*?count\(\*\)/);
  });

  it('proves the guard bites, rather than only reading the body back', () => {
    // A gate that only greps pg_get_functiondef tests that CREATE ran, not that the
    // function behaves. The control must exercise the admin-code path and write nothing.
    expect(code).toMatch(/control/i);
  });

  it('records the value it overwrites', () => {
    // The repo rule: a migration that overwrites a value records the old one in its header.
    expect(sql).toContain('A member');
    expect(sql).toMatch(/CC_0615/);
  });
});
