/**
 * Task 1 of docs/superpowers/plans/2026-12-14-invite-keys-phase-0.md.
 *
 * 🔴 WHY THESE TESTS EXIST AT ALL. `connect.generate_invite_code_if_allowed` has raised
 * 42883 on EVERY call since it shipped — it is declared `SET search_path TO ''` and calls
 * `gen_random_bytes(8)`, which lives only in the `extensions` schema. Nothing caught it,
 * because not one test in this repo touched the function, the route, or the button.
 *
 * ⚠ These tests are MOCKED, so they could not have caught that defect either, and they
 * cannot catch its successor. That is what `inviteQuota.db.test.ts` (Task 4) is for.
 * What these pin is the QUOTA ARITHMETIC and the ORDER of the statements — the parts a
 * real database would happily let us get wrong.
 */
import { vi, describe, it, expect, beforeEach } from 'vitest';

// accountEmail loads env.js; this module imports it for getInviteOverrides.
vi.mock('./accountEmail.js', () => ({ withShownEmails: async (r: unknown[]) => r }));

const h = vi.hoisted(() => ({
  connect: vi.fn(),
  query: vi.fn(),
  mintedCodes: [] as string[],
  mintIndex: { i: 0 },
}));

vi.mock('./db.js', () => ({ pool: { connect: h.connect, query: h.query } }));
vi.mock('./inviteService.js', () => ({
  generateInviteCode: () => h.mintedCodes[h.mintIndex.i++] ?? 'ZZZZ-ZZZZ',
}));

import { generateInviteCodeIfAllowed, inviteCapForLevel, UNLIMITED_CAP } from './inviteQuotaService.js';

type Row = Record<string, unknown>;

interface ClientStub {
  query: ReturnType<typeof vi.fn>;
  release: ReturnType<typeof vi.fn>;
  sqls: string[];
}

/**
 * A client whose answers are chosen by matching the SQL text, so the tests do not
 * depend on the order the implementation happens to issue its reads in — except where
 * order is the thing under test, which `sqls` records.
 */
function makeClient(opts: {
  profile?: Row | null;
  activeCount?: number;
  insert?: () => void;
}): ClientStub {
  const sqls: string[] = [];
  const query = vi.fn(async (sql: string, _params?: unknown[]) => {
    sqls.push(sql);
    if (/INSERT INTO connect\.invite_codes/i.test(sql)) {
      opts.insert?.();
      return { rows: [], rowCount: 1 };
    }
    if (/connected_profiles/i.test(sql) && /FOR UPDATE/i.test(sql)) {
      return { rows: opts.profile === null ? [] : [opts.profile ?? { current_level: 6, invite_cap_override: null }] };
    }
    if (/invite_chains/i.test(sql)) {
      return { rows: [{ active_count: opts.activeCount ?? 0 }] };
    }
    return { rows: [{}] };
  });
  return { query, release: vi.fn(), sqls };
}

function use(client: ClientStub): void {
  h.connect.mockResolvedValue(client);
}

beforeEach(() => {
  vi.clearAllMocks();
  h.mintedCodes = ['ABCD-2345'];
  h.mintIndex.i = 0;
});

describe('inviteCapForLevel', () => {
  // The ladder in connect.get_invite_cap_for_level, which Phase 0 does not change.
  it.each([
    [0, 0], [1, 0], [2, 3], [5, 3], [6, 5], [10, 5], [11, 10], [20, 10], [21, 15], [99, 15],
  ])('level %i → cap %i', (level, cap) => {
    expect(inviteCapForLevel(level)).toBe(cap);
  });
});

describe('generateInviteCodeIfAllowed', () => {
  it('returns NOT_CONNECTED with cap 0 when the member has no connected profile', async () => {
    const client = makeClient({ profile: null });
    use(client);

    const result = await generateInviteCodeIfAllowed('user-1', 'Abe');

    expect(result).toEqual({ ok: false, code: null, error: 'NOT_CONNECTED', active_count: 0, cap: 0 });
    expect(client.sqls.some((s) => /INSERT INTO connect\.invite_codes/i.test(s))).toBe(false);
  });

  it('returns CAP_REACHED with the real active_count and cap when at the cap', async () => {
    // Level 6 → cap 5, and five active invitees.
    use(makeClient({ profile: { current_level: 6, invite_cap_override: null }, activeCount: 5 }));

    const result = await generateInviteCodeIfAllowed('user-1', null);

    expect(result).toEqual({ ok: false, code: null, error: 'CAP_REACHED', active_count: 5, cap: 5 });
  });

  it('mints a code, inserts it with the label, and returns ok when under the cap', async () => {
    const client = makeClient({ profile: { current_level: 6, invite_cap_override: null }, activeCount: 2 });
    use(client);

    const result = await generateInviteCodeIfAllowed('user-1', 'Abe');

    expect(result).toEqual({ ok: true, code: 'ABCD-2345', error: null, active_count: 2, cap: 5 });
    const insert = client.query.mock.calls.find((c) => /INSERT INTO connect\.invite_codes/i.test(c[0] as string));
    expect(insert?.[1]).toEqual(['ABCD-2345', 'user-1', 'Abe']);
  });

  // Review Focus 4 — this is the operator's own account, so reading -1 as a numeric cap
  // would look exactly like the bug being fixed.
  it('treats invite_cap_override = -1 as unlimited and mints even at 99 active invitees', async () => {
    use(makeClient({ profile: { current_level: 1, invite_cap_override: -1 }, activeCount: 99 }));

    const result = await generateInviteCodeIfAllowed('user-1', null);

    expect(result.ok).toBe(true);
    expect(result.cap).toBe(UNLIMITED_CAP);
  });

  it('passes the override through GREATEST: level cap 3, override 7 → cap 7', async () => {
    use(makeClient({ profile: { current_level: 2, invite_cap_override: 7 }, activeCount: 4 }));

    const result = await generateInviteCodeIfAllowed('user-1', null);

    expect(result.ok).toBe(true);
    expect(result.cap).toBe(7);
  });

  // Review Focus 2 — without the lock, two tabs both read the same active_count and both
  // pass a cap check that only one of them should.
  it('takes pg_advisory_xact_lock after BEGIN and before it counts invitees', async () => {
    const client = makeClient({ profile: { current_level: 6, invite_cap_override: null }, activeCount: 0 });
    use(client);

    await generateInviteCodeIfAllowed('user-1', null);

    const begin = client.sqls.findIndex((s) => /^\s*BEGIN/i.test(s));
    const lock = client.sqls.findIndex((s) => /pg_advisory_xact_lock/i.test(s));
    const count = client.sqls.findIndex((s) => /invite_chains/i.test(s));
    expect(begin).toBeGreaterThanOrEqual(0);
    expect(lock).toBeGreaterThan(begin);
    expect(count).toBeGreaterThan(lock);
  });

  // Review Focus 3
  it('retries on a 23505 unique violation and returns the second code', async () => {
    h.mintedCodes = ['AAAA-2222', 'BBBB-3333'];
    let attempts = 0;
    const client = makeClient({
      profile: { current_level: 6, invite_cap_override: null },
      activeCount: 0,
      insert: () => {
        attempts += 1;
        if (attempts === 1) throw Object.assign(new Error('duplicate key'), { code: '23505' });
      },
    });
    use(client);

    const result = await generateInviteCodeIfAllowed('user-1', null);

    expect(result.code).toBe('BBBB-3333');
    expect(attempts).toBe(2);

    // 🔴 THE ASSERTIONS ABOVE PASSED AGAINST A RETRY THAT COULD NOT RUN. A stub has no
    // transaction state, so it answers the second INSERT happily; a real Postgres puts the
    // transaction into the aborted state on the first 23505 and raises 25P02 for everything
    // after it. The savepoint is what makes the retry real, so the stub has to check that
    // the savepoint is there — the outcome alone cannot tell the two implementations apart.
    // The live proof is inviteQuota.db.test.ts, 'retries past a code collision'.
    expect(client.sqls.filter((s) => /^\s*SAVEPOINT mint_attempt/i.test(s))).toHaveLength(2);
    expect(client.sqls.some((s) => /ROLLBACK TO SAVEPOINT mint_attempt/i.test(s))).toBe(true);
    expect(client.sqls.some((s) => /RELEASE SAVEPOINT mint_attempt/i.test(s))).toBe(true);
  });

  it('throws after 3 collisions rather than returning ok with no code', async () => {
    h.mintedCodes = ['A-1', 'B-2', 'C-3', 'D-4'];
    use(makeClient({
      profile: { current_level: 6, invite_cap_override: null },
      activeCount: 0,
      insert: () => { throw Object.assign(new Error('duplicate key'), { code: '23505' }); },
    }));

    // ⚠ A bare `.rejects.toThrow()` here PASSED before the implementation existed, because
    // the old RPC path threw a destructuring TypeError. Assert the message, or this test
    // is green for any failure at all.
    await expect(generateInviteCodeIfAllowed('user-1', null))
      .rejects.toThrow(/unique invite code after 3 attempts/);
  });

  it('ROLLBACKs and releases the client when the insert throws', async () => {
    const client = makeClient({
      profile: { current_level: 6, invite_cap_override: null },
      activeCount: 0,
      insert: () => { throw new Error('connection lost'); },
    });
    use(client);

    await expect(generateInviteCodeIfAllowed('user-1', null)).rejects.toThrow('connection lost');
    expect(client.sqls.some((s) => /ROLLBACK/i.test(s))).toBe(true);
    expect(client.release).toHaveBeenCalled();
  });

  it('releases the client on the happy path too', async () => {
    const client = makeClient({ profile: { current_level: 6, invite_cap_override: null }, activeCount: 0 });
    use(client);

    await generateInviteCodeIfAllowed('user-1', null);

    expect(client.sqls.some((s) => /COMMIT/i.test(s))).toBe(true);
    expect(client.release).toHaveBeenCalled();
  });

  it.each([['', null], ['   ', null], ['  Abe  ', 'Abe']])(
    'normalises the label %j to %j',
    async (given, stored) => {
      const client = makeClient({ profile: { current_level: 6, invite_cap_override: null }, activeCount: 0 });
      use(client);

      await generateInviteCodeIfAllowed('user-1', given);

      const insert = client.query.mock.calls.find((c) => /INSERT INTO connect\.invite_codes/i.test(c[0] as string));
      expect(insert?.[1]?.[2]).toBe(stored);
    },
  );

  it('never calls the broken connect.generate_invite_code_if_allowed RPC', async () => {
    const client = makeClient({ profile: { current_level: 6, invite_cap_override: null }, activeCount: 0 });
    use(client);

    await generateInviteCodeIfAllowed('user-1', null);

    expect(client.sqls.some((s) => /generate_invite_code_if_allowed/i.test(s))).toBe(false);
    expect(h.query).not.toHaveBeenCalled();
  });
});
