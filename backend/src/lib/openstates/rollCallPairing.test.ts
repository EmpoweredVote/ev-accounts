import { describe, expect, it } from 'vitest';
import { actionText, coreText, pairRollCalls, pairUnknownTotals, totalsUnknown, type RollCall } from './rollCallPairing.js';

// Side A: stored roll calls whose totals are 0-0 although members voted (KY 2020RS-2024RS: the Open States dump gives no
// counts). Side B: LegiScan's, with totals. Members are politician ids.
const rc = (id: string, votes: Record<string, string>, o: Partial<RollCall> = {}): RollCall => ({
  id, bill: 'HB1', date: '2022-03-01', chamber: 'lower', yea: 0, nay: 0, question: 'House: Passage', votes: new Map(Object.entries(votes)), ...o,
});
const m = (...rs: RollCall[]) => new Map(rs.map((r) => [r.id, r]));
const pairsOf = (p: ReturnType<typeof pairUnknownTotals>) => p.pairs.map((x) => `${x.a.id}=${x.b.id}`).sort();

describe('totalsUnknown', () => {
  it('is a 0-0 roll call on which a member voted yea or nay', () => {
    expect(totalsUnknown(rc('a', { P: 'yea' }))).toBe(true);
    expect(totalsUnknown(rc('a', { P: 'absent' }))).toBe(false);
    expect(totalsUnknown(rc('a', { P: 'yea' }, { yea: 1 }))).toBe(false);
  });
});

describe('pairUnknownTotals', () => {
  it('the exact pass cannot pair a 0-0 roll call; this pairs it on bill, date, chamber and agreeing members', () => {
    const a = rc('os1', { P: 'yea', Q: 'nay' });
    const b = rc('ls1', { P: 'yea', Q: 'nay', R: 'yea' }, { yea: 2, nay: 1 });
    expect(pairRollCalls(m(a), m(b)).pairs.filter((p) => p.pass === 'exact')).toHaveLength(0);
    const p = pairUnknownTotals(m(a), m(b));
    expect(pairsOf(p)).toEqual(['os1=ls1']);
    expect(p.pairs[0].pass).toBe('members');
  });

  it('refuses a pair with one member disagreement', () => {
    const p = pairUnknownTotals(m(rc('os1', { P: 'yea', Q: 'yea' })), m(rc('ls1', { P: 'yea', Q: 'nay', R: 'yea' }, { yea: 2, nay: 1 })));
    expect(p.pairs).toEqual([]);
    expect(p.refused.get('os1')).toBe('no_candidate');
  });

  it('refuses when fewer than half the stored voters are held by LegiScan', () => {
    const p = pairUnknownTotals(m(rc('os1', { P: 'yea', Q: 'yea', S: 'yea' })), m(rc('ls1', { P: 'yea', R: 'yea' }, { yea: 4, nay: 0 })), { listed: new Map([['ls1', 4]]) });
    expect(p.pairs).toEqual([]);
  });

  it('refuses when the stored yeas or nays exceed LegiScan\'s totals', () => {
    const a = rc('os1', { P: 'yea', Q: 'nay', S: 'nay' });
    const b = rc('ls1', { P: 'yea', Q: 'nay' }, { yea: 2, nay: 1 });
    expect(pairUnknownTotals(m(a), m(b), { listed: new Map([['ls1', 3]]) }).pairs).toEqual([]);
    expect(pairsOf(pairUnknownTotals(m(a), m({ ...b, nay: 2 }), { listed: new Map([['ls1', 3]]) }))).toEqual(['os1=ls1']);
  });

  it('a stored voter LegiScan does not hold must fit among the members LegiScan lists with no trusted id', () => {
    const a = rc('os1', { P: 'yea', Q: 'yea', S: 'yea' });
    const b = rc('ls1', { P: 'yea', Q: 'yea' }, { yea: 3, nay: 0 });
    expect(pairUnknownTotals(m(a), m(b)).pairs).toEqual([]); // listed unknown: LegiScan's trusted voters are all it lists
    expect(pairUnknownTotals(m(a), m(b), { listed: new Map([['ls1', 2]]) }).pairs).toEqual([]);
    expect(pairsOf(pairUnknownTotals(m(a), m(b), { listed: new Map([['ls1', 3]]) }))).toEqual(['os1=ls1']);
  });

  it('never pairs across bill, date or chamber', () => {
    const a = rc('os1', { P: 'yea' });
    for (const o of [{ bill: 'HB2' }, { date: '2022-03-02' }, { chamber: 'upper' as const }]) {
      expect(pairUnknownTotals(m(a), m(rc('ls1', { P: 'yea' }, { yea: 1, ...o }))).pairs).toEqual([]);
    }
  });

  it('pairs within a same-day group only where the match is unique both ways', () => {
    // Two House votes on HB 1 that day: an amendment (P yea, Q nay) and passage (P yea, Q yea).
    const a1 = rc('os1', { P: 'yea', Q: 'nay' }), a2 = rc('os2', { P: 'yea', Q: 'yea' });
    const b1 = rc('ls1', { P: 'yea', Q: 'nay', R: 'nay' }, { yea: 1, nay: 2 }), b2 = rc('ls2', { P: 'yea', Q: 'yea', R: 'yea' }, { yea: 3, nay: 0 });
    expect(pairsOf(pairUnknownTotals(m(a1, a2), m(b1, b2)))).toEqual(['os1=ls1', 'os2=ls2']);
  });

  it('TAMPER: two same-day roll calls whose stored members cannot tell them apart are refused, not guessed', () => {
    const a1 = rc('os1', { P: 'yea' }), a2 = rc('os2', { P: 'yea' });
    const b1 = rc('ls1', { P: 'yea', R: 'nay' }, { yea: 1, nay: 1 }), b2 = rc('ls2', { P: 'yea', R: 'yea' }, { yea: 2, nay: 0 });
    const p = pairUnknownTotals(m(a1, a2), m(b1, b2));
    expect(p.pairs).toEqual([]);
    expect(p.refused.get('os1')).toBe('ambiguous');
  });

  it('TAMPER: swapping two same-day roll calls\' stored members swaps the pairs (the members decide, never the order)', () => {
    const a1 = rc('os1', { P: 'yea', Q: 'yea' }), a2 = rc('os2', { P: 'yea', Q: 'nay' });
    const b1 = rc('ls1', { P: 'yea', Q: 'nay', R: 'nay' }, { yea: 1, nay: 2 }), b2 = rc('ls2', { P: 'yea', Q: 'yea', R: 'yea' }, { yea: 3, nay: 0 });
    expect(pairsOf(pairUnknownTotals(m(a1, a2), m(b1, b2)))).toEqual(['os1=ls2', 'os2=ls1']);
  });

  it('leaves a group alone when a stored roll call in it has known totals (the exact pass decides it)', () => {
    const a1 = rc('os1', { P: 'yea' }), a2 = rc('os2', { P: 'nay' }, { yea: 0, nay: 1 });
    const p = pairUnknownTotals(m(a1, a2), m(rc('ls1', { P: 'yea' }, { yea: 1 }), rc('ls2', { P: 'nay' }, { nay: 1 })));
    expect(p.pairs).toEqual([]);
    expect(p.refused.get('os1')).toBe('known_in_group');
  });

  describe('decided pairs (roll-call-pairs.tsv: read on the legislature\'s record)', () => {
    // KY 2021RS SR 101, 2021-03-30: RSN# 1854 and RSN# 1917, both 38-0 with the same members. The members cannot tell them
    // apart; the record's clock time (Open States' start_date) and LegiScan's RSN# can.
    const a1 = rc('os1', { P: 'yea' }), a2 = rc('os2', { P: 'yea' });
    const b1 = rc('ls1', { P: 'yea', R: 'yea' }, { yea: 2 }), b2 = rc('ls2', { P: 'yea', R: 'yea' }, { yea: 2 });

    it('pairs an indistinguishable same-day group as the file says, in either order', () => {
      expect(pairUnknownTotals(m(a1, a2), m(b1, b2)).pairs).toEqual([]);
      const p = pairUnknownTotals(m(a1, a2), m(b1, b2), { decided: new Map([['os1', 'ls2'], ['os2', 'ls1']]) });
      expect(pairsOf(p)).toEqual(['os1=ls2', 'os2=ls1']);
      expect(p.pairs.every((x) => x.pass === 'members')).toBe(true);
      expect(pairsOf(pairUnknownTotals(m(a1, a2), m(b1, b2), { decided: new Map([['os1', 'ls1'], ['os2', 'ls2']]) }))).toEqual(['os1=ls1', 'os2=ls2']);
    });

    it('still refuses a decided pair whose members disagree (the file never overrides the member check)', () => {
      const p = pairUnknownTotals(m(rc('os1', { P: 'nay' })), m(b1), { decided: new Map([['os1', 'ls1']]) });
      expect(p.pairs).toEqual([]);
      expect(p.refused.get('os1')).toBe('decided_misfit');
    });

    it('refuses a decided pair whose LegiScan roll call is not in the same bill, date and chamber group', () => {
      const p = pairUnknownTotals(m(a1), m(rc('ls9', { P: 'yea' }, { yea: 1, date: '2022-03-02' })), { decided: new Map([['os1', 'ls9']]) });
      expect(p.pairs).toEqual([]);
      expect(p.refused.get('os1')).toBe('decided_absent');
    });

    it('takes a decided LegiScan roll call out of the other stored roll calls\' candidates', () => {
      // os2 alone would be ambiguous between ls1 and ls2; ls2 is decided for os1, so os2 has one candidate left.
      const p = pairUnknownTotals(m(a1, a2), m(b1, b2), { decided: new Map([['os1', 'ls2']]) });
      expect(pairsOf(p)).toEqual(['os1=ls2', 'os2=ls1']);
    });
  });

  it('ignoreChamber pairs a roll call that names no chamber', () => {
    const p = pairUnknownTotals(m(rc('os1', { P: 'yea' }, { chamber: null })), m(rc('ls1', { P: 'yea' }, { yea: 1 })), { ignoreChamber: true });
    expect(pairsOf(p)).toEqual(['os1=ls1']);
  });
});

describe('pairRollCalls with the legislature\'s action text (VA)', () => {
  // VA 2022 HB 1060, 2022-02-03, House: LIS HV0406 "Block Vote Passage (99-Y 0-N)" (Hope not voting) and HV0441 "Passage #2
  // (100-Y 0-N)". Open States stores the Speaker-less totals (98-0 and 99-0), so on totals alone LegiScan's block vote (99-0)
  // paired Open States' Passage #2 (99-0): 20 false "disagreements" on Hope, and members added beside their own row.
  const os1 = rc('os-block', { H: 'not_voting', P: 'yea' }, { yea: 98, question: 'House: VOTE: Block Vote Passage (99-Y 0-N)' });
  const os2 = rc('os-pass2', { H: 'yea', P: 'yea' }, { yea: 99, question: 'House: VOTE: Passage #2 (100-Y 0-N)' });
  const ls1 = rc('ls-block', { H: 'absent', P: 'yea', R: 'yea' }, { yea: 99, question: 'House: VOTE: Block Vote Passage (99-Y 0-N)' });
  const ls2 = rc('ls-pass2', { H: 'yea', P: 'yea', R: 'yea' }, { yea: 100, question: 'House: VOTE: Passage #2 (100-Y 0-N)' });
  const pairs = (p: ReturnType<typeof pairRollCalls>) => p.pairs.map((x) => `${x.a.id}=${x.b.id}:${x.pass}`).sort();

  it('actionText: the question with its LIS tally, committee prefix and "RC #" aside; null without a tally', () => {
    expect(actionText('House Committee: Reported from Finance (21-Y 0-N)')).toBe('House: Reported from Finance (21-Y 0-N)');
    expect(actionText('House: VOTE: Agree To (52-Y 46-N 1-A) RC #12')).toBe('House: VOTE: Agree To (52-Y 46-N 1-A)');
    expect(actionText('House: Third Reading')).toBeNull();
  });

  it('without it the totals pass pairs the wrong roll call (the defect)', () => {
    expect(pairs(pairRollCalls(m(os1, os2), m(ls1, ls2)))).toEqual(['os-block=ls-pass2:totals_differ', 'os-pass2=ls-block:exact']);
  });

  it('with it the same text pairs first, whatever the stored totals; differing texts never pair', () => {
    expect(pairs(pairRollCalls(m(os1, os2), m(ls1, ls2), { text: (r) => actionText(r.question) }))).toEqual(['os-block=ls-block:text', 'os-pass2=ls-pass2:text']);
    // Only Passage #2 stored: the block vote has no partner (its text differs), though the totals agree.
    expect(pairs(pairRollCalls(m(os2), m(ls1), { text: (r) => actionText(r.question) }))).toEqual([]);
  });

  it('two roll calls with one text on a side are left to the totals pass (a repeat LIS lists twice)', () => {
    const a = rc('os-a', { P: 'yea' }, { yea: 1, question: 'House: Passed (1-Y 0-N)' }), b = rc('os-b', { P: 'yea' }, { yea: 1, question: 'House: Passed (1-Y 0-N)' });
    const p = pairRollCalls(m(a, b), m(rc('ls-a', { P: 'yea' }, { yea: 1, question: 'House: Passed (1-Y 0-N)' })), { text: (r) => actionText(r.question) });
    expect(pairs(p)).toEqual(['os-a=ls-a:exact']);
  });

  it('a side with no tally in its text pairs on totals as before', () => {
    const a = rc('os-a', { P: 'yea' }, { yea: 1, question: 'House: Passage' });
    expect(pairs(pairRollCalls(m(a), m(rc('ls-a', { P: 'yea' }, { yea: 1, question: 'House: Passed (1-Y 0-N)' })), { text: (r) => actionText(r.question) }))).toEqual(['os-a=ls-a:exact']);
  });
});

describe('pairRollCalls with core text where one side carries no tally (VA 2017-2019 Open States questions)', () => {
  // VA 2019 SJ 292, 2019-01-21, Senate: Open States' 2017-2019 questions carry no tally ("Senate: Engrossment reconsidered by
  // Senate"), so the text pass cannot run and the totals pass paired LegiScan's "Agreed to by Senate (38-Y 0-N)" (SV0112) with
  // Open States' "Engrossment reconsidered by Senate" (SV0109): same totals, same members, ties broken by id. The members
  // LegiScan held and Open States lacked were then written beside their own rows on the true twin (CA_0692 deleted 120).
  const osEng = rc('os-a', { P: 'yea', Q: 'yea' }, { chamber: 'upper', yea: 38, question: 'Senate: Engrossment reconsidered by Senate' });
  const osAgr = rc('os-b', { P: 'yea', Q: 'yea' }, { chamber: 'upper', yea: 38, question: 'Senate: Agreed to by Senate' });
  const lsAgr = rc('ls-a', { P: 'yea', Q: 'yea', R: 'yea' }, { chamber: 'upper', yea: 38, question: 'Senate: Agreed to by Senate (38-Y 0-N)' });
  const lsEng = rc('ls-b', { P: 'yea', Q: 'yea', R: 'yea' }, { chamber: 'upper', yea: 38, question: 'Senate: Engrossment reconsidered by Senate (38-Y 0-N)' });
  const opts = { text: (r: RollCall) => actionText(r.question), core: (r: RollCall) => coreText(r.question) };
  const pairs = (p: ReturnType<typeof pairRollCalls>) => p.pairs.map((x) => `${x.a.id}=${x.b.id}:${x.pass}`).sort();

  it('coreText: the action text with its tally, committee prefix and "RC #" aside; null when empty', () => {
    expect(coreText('House Committee: Reported from Finance (21-Y 0-N)')).toBe('House: Reported from Finance');
    expect(coreText('Senate: Engrossment reconsidered by Senate')).toBe('Senate: Engrossment reconsidered by Senate');
    expect(coreText('House: VOTE: Agree To (52-Y 46-N 1-A) RC #12')).toBe('House: VOTE: Agree To');
    expect(coreText('  ')).toBeNull();
  });

  it('without it the totals pass pairs across actions (the defect)', () => {
    expect(pairs(pairRollCalls(m(osEng, osAgr), m(lsAgr, lsEng), { text: opts.text }))).toEqual(['os-a=ls-a:exact', 'os-b=ls-b:exact']);
  });

  it('with it the same core text pairs first, before the totals', () => {
    expect(pairs(pairRollCalls(m(osEng, osAgr), m(lsAgr, lsEng), opts))).toEqual(['os-a=ls-b:core', 'os-b=ls-a:core']);
  });

  it('pairs on core text even when the totals differ (Open States leaves out the Speaker)', () => {
    expect(pairs(pairRollCalls(m({ ...osAgr, yea: 37 }), m(lsAgr), opts))).toEqual(['os-b=ls-a:core']);
  });

  it('two roll calls of one core text on a side (a vote and its reconsideration) are not paired by the core pass', () => {
    const osAgr2 = { ...osAgr, id: 'os-c', yea: 20, nay: 18 };
    const lsAgr2 = { ...lsAgr, id: 'ls-c', yea: 20, nay: 18, question: 'Senate: Agreed to by Senate (20-Y 18-N)' };
    expect(pairs(pairRollCalls(m(osAgr, osAgr2), m(lsAgr, lsAgr2), opts))).toEqual(['os-b=ls-a:exact', 'os-c=ls-c:exact']);
  });

  it('in a later pass a candidate with the same core text is preferred over a lower id', () => {
    // Core pass skips the group (two Open States roll calls of one core text); the exact pass then has three candidates.
    const osAgrDup = { ...osAgr, id: 'os-0' };
    const p = pairRollCalls(m(osEng, osAgr, osAgrDup), m(lsEng), opts);
    expect(pairs(p)).toEqual(['os-a=ls-b:core']);
    const p2 = pairRollCalls(m(osAgr, osAgrDup, osEng), m(lsAgr), opts);
    expect(pairs(p2)).toEqual(['os-0=ls-a:exact']);
  });

  it('a different core text still pairs on totals when nothing better exists (a wording variant is the same vote)', () => {
    const os = rc('os-a', { P: 'yea' }, { yea: 1, question: 'House: Passage' });
    expect(pairs(pairRollCalls(m(os), m(rc('ls-a', { P: 'yea' }, { yea: 1, question: 'House: Passed (1-Y 0-N)' })), opts))).toEqual(['os-a=ls-a:exact']);
  });
});
