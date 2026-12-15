/**
 * #1614: runConsensusPass asks the database for the quests a pass can change (one RPC) and does per-quest work
 * only for those. The SQL filter itself is tested against a real database in consensusCandidates.db.test.ts.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

type Call = { table?: string; rpc?: string; args?: unknown; ops: string[] };
const h = vi.hoisted(() => ({
  calls: [] as Call[],
  rpcResult: { data: [] as unknown[] | null, error: null as null | { message: string } },
}));

/** A chainable stand-in for the supabase query builder: records each call, resolves to an empty result. */
function builder(call: Call, result: { data: unknown; error: unknown }) {
  const b: Record<string, unknown> = {};
  for (const op of ['select', 'eq', 'in', 'update', 'insert', 'order', 'limit']) {
    b[op] = (...a: unknown[]) => {
      call.ops.push(`${op}(${JSON.stringify(a)})`);
      return b;
    };
  }
  b.maybeSingle = () => Promise.resolve({ data: null, error: null });
  b.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve(result).then(res, rej);
  return b;
}

vi.mock('../lib/supabase.js', () => ({
  supabaseService: {
    schema: () => ({
      rpc: (name: string, args: unknown) => {
        const call: Call = { rpc: name, args, ops: [] };
        h.calls.push(call);
        return builder(call, h.rpcResult);
      },
      from: (table: string) => {
        const call: Call = { table, ops: [] };
        h.calls.push(call);
        return builder(call, { data: [], error: null });
      },
    }),
  },
}));
// The finalization path's services read server settings at import; this test never reaches them.
vi.mock('../../lib/vqService.js', () => ({ confirmVqStance: vi.fn(), adjustVerificationRating: vi.fn() }));
vi.mock('../../lib/xpService.js', () => ({ awardXp: vi.fn() }));
vi.mock('../../lib/referralService.js', () => ({ unlockReferralCode: vi.fn(), maybeRefreshReferralForInvitee: vi.fn() }));
vi.mock('../services/essentialsPipeline.js', () => ({ writeToEssentials: vi.fn() }));
vi.mock('../services/veracityTracking.js', () => ({ processConsensusOutcome: vi.fn(), updateAccuracyMetrics: vi.fn() }));
vi.mock('../services/rewards.js', () => ({
  awardYellowGem: vi.fn(), awardRedGem: vi.fn(), awardEarlyBonus: vi.fn(), isEarlySubmission: vi.fn(),
}));
vi.mock('../services/notificationService.js', () => ({ writeNotification: vi.fn() }));
vi.mock('../lib/logger.js', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

import { runConsensusPass, _resetIsRunning } from './consensusBatchJob.js';
import { CONSENSUS_THRESHOLDS } from '../services/consensus.js';
import { logger } from '../lib/logger.js';

const quest = (id: string) => ({
  id, type: 'fact', bridging_waived: true, gem_quest_type: 'yellow',
  politician_id: null, topic_id: null, confirmed_value: null,
});

beforeEach(() => {
  h.calls.length = 0;
  h.rpcResult = { data: [], error: null };
  _resetIsRunning();
  vi.clearAllMocks();
});

describe('runConsensusPass (#1614)', () => {
  it('asks for candidates once, with the LOW threshold, and stops when there are none', async () => {
    await runConsensusPass();
    expect(h.calls).toHaveLength(1);
    expect(h.calls[0].rpc).toBe('consensus_candidate_quests');
    expect(h.calls[0].args).toEqual({ p_min_submissions: CONSENSUS_THRESHOLDS.LOW.min_submissions });
    expect(h.calls[0].args).toEqual({ p_min_submissions: 4 });
    expect(h.calls.some((c) => c.table === 'verification_quests')).toBe(false);
  });

  it('does per-quest work only for the quests the database returned', async () => {
    h.rpcResult = { data: [quest('q1'), quest('q2')], error: null };
    await runConsensusPass();
    const perQuest = h.calls.filter((c) => c.table === 'verification_submissions');
    expect(perQuest.map((c) => c.ops.find((o) => o.startsWith('eq('))))
      .toEqual(['eq(["quest_id","q1"])', 'eq(["quest_id","q2"])']);
    expect(logger.info).toHaveBeenCalledWith('Consensus batch complete', expect.objectContaining({ processedCount: 2 }));
  });

  it('logs and stops when the candidate query fails', async () => {
    h.rpcResult = { data: null, error: { message: 'function does not exist' } };
    await runConsensusPass();
    expect(h.calls).toHaveLength(1);
    expect(logger.error).toHaveBeenCalledWith(
      'Consensus batch: failed to fetch eligible quests',
      { error: 'function does not exist' }
    );
  });
});
