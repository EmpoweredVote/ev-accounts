import { describe, expect, it } from 'vitest';
import {
  actForBill, barsCrossed, BARS, conflictOf, firstGapShare, HEALTH_COLUMNS, healthExit, innerRungs, judgePerson, parseSides,
  personActs, seatAgainstRecord, tableDrift, whyTheme, offQuestionFrom, type HealthFinding, type Measure, type YesAct,
} from './stage5LadderHealth.js';
import { APART_CLASSES, summarise } from './stage5Report.js';
import type { RuleBill, RuleBillRow } from './stage5RecordRule.js';
import type { Stage5Code } from './stage5Code.js';

const GUN = parseSides('1,2,3/4,5');
const VR = parseSides('1,2/3,4,5');
const act = (bill: string, rung: number): YesAct => ({ bill, rung, act: 'yea', finding: `f-${bill}`, date: '2024-01-01' });
const f = (id: string, over: Partial<HealthFinding> = {}): HealthFinding => ({
  id, kind: 'record', url: 'u', date: '2024-01-01', date_precision: 'day', instrument_id: id, act: 'yea', note: 'XX House, Final, 2024-01-01: yea (tally 60-40)', topic_keys: ['t'], ...over,
} as HealthFinding);
const plainBill: RuleBill = { inStore: true, multi: false, tallies: [{ yes: 60, no: 40 }] };
const code = (outcome: Stage5Code['outcome'], value?: number, over: Partial<Stage5Code> = {}): Stage5Code => ({
  politician_id: 'p', topic_key: 't', season: 3, season_id: 's', revision_id: 'r', outcome, ...(value !== undefined ? { value } : {}),
  reasoning: 'r', tags: [], finding_ids: ['x'], codebook: 'c', coded_by: 'c', coded_at: 'now', ...(outcome === 'doesnt-fit' ? { open_note: 'n' } : {}), ...over,
} as Stage5Code);

describe('sides come from the profile, never an assumed middle', () => {
  it('reads two lists and finds the inner rungs', () => {
    expect(innerRungs(GUN)).toEqual([3, 4]);
    expect(innerRungs(VR)).toEqual([2, 3]);
    expect(() => parseSides('1,2,3')).toThrow();
    expect(() => parseSides('1,2,3/3,4')).toThrow();
  });
  it('a 3 x 4 pair is a conflict on gun-policy (split 3|4) but not on voting-rights (3 and 4 on one side)', () => {
    expect(conflictOf([act('A', 3), act('B', 4)], GUN)?.kind).toBe('adjacent');
    expect(conflictOf([act('A', 3), act('B', 4)], VR)).toBeNull();
    expect(conflictOf([act('A', 2), act('B', 3)], VR)?.kind).toBe('adjacent');
  });
});

describe('conflictOf (planted conflicts)', () => {
  it('catches a planted hard pair and names the bills', () => {
    const c = conflictOf([act('BAN', 2), act('EASE', 4), act('LIMIT', 3)], GUN)!;
    expect(c.kind).toBe('hard');
    expect(c.pairs.map((p) => `${p.a.bill}|${p.b.bill}|${p.kind}`).sort()).toEqual(['BAN|EASE|hard', 'LIMIT|EASE|adjacent']);
  });
  it('two acts on one side are not a conflict (the outer rung seats)', () => {
    expect(conflictOf([act('A', 4), act('B', 5)], GUN)).toBeNull();
    expect(conflictOf([act('A', 1), act('B', 3)], GUN)).toBeNull();
  });
});

describe('personActs reads acts as the record script does', () => {
  const table: Record<string, RuleBillRow & { why?: string }> = {
    R4: { rung: 4 }, R2: { rung: 2 }, NULL2: { rung: null, why: 'moves both ways: no rung' }, NULLOFF: { rung: null, why: 'a dealer record-keeping rule' },
  };
  const bill = (id: string) => (id === 'R2' ? { ...plainBill, multi: true } : plainBill);
  it('flips a Yea against the bill, skips gates, themes null rows, lists untabled bills', () => {
    expect(actForBill({ act: 'yea', against_bill: true })).toBe('nay');
    const a = personActs([
      f('R4'), f('R2', { act: 'sponsor' }), f('NULL2'), f('NULLOFF'), f('ELSEWHERE'),
      f('R4', { id: 'g', gate_by_topic: { t: 'near-unanimous' } }), f('R4', { id: 'k', against_bill: true }), f('R4', { id: 'o', topic_keys: ['other'] }),
    ], 't', table, bill);
    expect(a.counted.map((x) => x.bill)).toEqual(['R4']);
    expect(a.gated).toBe(2); // multi-subject sponsorship + near-unanimous vote
    expect(a.onNull.map((x) => `${x.bill}:${x.theme}`)).toEqual(['NULL2:two-way', 'NULLOFF:off-question']);
    expect(a.untabled).toEqual(['ELSEWHERE']);
  });
});

describe('seatAgainstRecord (planted seat against a one-sided record)', () => {
  it('flags a seat on the other side from every counted Yes', () => {
    expect(seatAgainstRecord(code('seated', 2), [act('A', 4), act('B', 5)], GUN).length).toBe(2);
    expect(seatAgainstRecord(code('seated', 5), [act('A', 4), act('B', 5)], GUN)).toEqual([]);
    expect(seatAgainstRecord(code('seated', 3.5), [act('A', 1)], GUN)).toEqual([]); // a half seat across the split has no side
    expect(seatAgainstRecord(code('doesnt-fit'), [act('A', 1)], GUN)).toEqual([]);
  });
});

describe('judgePerson prints a verdict and reason for everyone', () => {
  const none = { counted: [], onNull: [], gated: 0, untabled: [] };
  it('a planted misfit is unplaced; nay-only is apart', () => {
    expect(judgePerson('p', 'state:xx', code('doesnt-fit', undefined, { blank_class: 'wording' }), none, GUN, undefined, APART_CLASSES, false).verdict).toBe('unplaced');
    expect(judgePerson('p', 'state:xx', code('doesnt-fit', undefined, { blank_class: 'nay-only' }), none, GUN, undefined, APART_CLASSES, false).verdict).toBe('unplaced-apart');
    expect(judgePerson('p', 'state:xx', code('seated', 4), none, GUN, undefined, APART_CLASSES, false).verdict).toBe('placed');
    expect(judgePerson('p', 'state:xx', undefined, none, GUN, ['coders-disagree'], APART_CLASSES, false).verdict).toBe('held');
    const j = judgePerson('p', 'state:xx', code('seated', 5), { ...none, counted: [act('A', 2), act('B', 5)] }, GUN, undefined, APART_CLASSES, false);
    expect(j.verdict).toBe('conflict-hard');
    expect(j.reason).toContain('A r2 x B r5 (hard)');
  });
});

describe('drift themes', () => {
  it('buckets a null row by its why', () => {
    expect(whyTheme('direction only (loosening side), not rung 4')).toBe('direction-only');
    expect(whyTheme('restates the pre-emption already in law')).toBe('restated-or-copy');
    expect(whyTheme('something new')).toBe('other');
    expect(whyTheme('stored as multi-subject; one piece of a broad bill')).toBe('broad-bill');
    // A state budget is a broad bill however its row words it (Ohio HB 33, HB 110 and HB 96: 46 of 91 people read as a ladder gap).
    expect(whyTheme('Would set the state budget for two years, which also covers private school scholarships.')).toBe('broad-bill');
    const off = offQuestionFrom('voter-list maintenance, drop boxes, same-day, automatic or online registration');
    expect(whyTheme('it changes the rules for drop boxes', off)).toBe('off-question');
    expect(whyTheme('it changes the rules for drop boxes')).toBe('other');
    const d = tableDrift('xx', { A: { rung: null, why: 'two-way' }, B: { rung: 3, flag: 'q?' }, C: { rung: 4, per_vote: { rungs: [4, null] } } });
    expect(d).toMatchObject({ rows: 3, nullRows: 1, flagged: 1, perVote: 1, themes: { 'two-way': 1 } });
  });
});

describe('bars', () => {
  const m = (over: Partial<Measure>): Measure => ({
    summary: summarise([], []), scanned: 0, coded: 0, held: 0, conflictHard: 0, conflictAdjacent: 0, conflictUnplaced: 0, conflictWaiting: 0,
    seatVsRecord: 0, yesCounted: 0, yesOnNull: 0, yesOnGap: 0, gapOnly: 0, gapOnlyUnplaced: 0, blindUnits: [], drift: [], ...over,
  });
  const withEv = (n: number, fit: number) => ({ ...summarise([], []), withEvidence: n, barDoesntFit: fit });
  it('ruled bars stop (4); proposed bars file only (5); nothing crossed is 0', () => {
    expect(BARS.unplaced.ruled && BARS.theme.ruled).toBe(true);
    expect([BARS.conflict, BARS.conflictUnresolved, BARS.drift, BARS.driftRise].every((b) => !b.ruled)).toBe(true);
    const unplaced = barsCrossed(m({ summary: withEv(100, 21) }));
    expect(unplaced.map((h) => h.bar)).toEqual(['unplaced']);
    expect(healthExit(unplaced, 0)).toBe(4);
    expect(barsCrossed(m({ summary: withEv(100, 20) }))).toEqual([]); // the bar is MORE than 1 in 5
    const c = barsCrossed(m({ summary: withEv(100, 0), conflictHard: 3, conflictAdjacent: 3, conflictUnplaced: 3 }));
    expect(c.map((h) => h.bar)).toEqual(['conflict', 'conflictUnresolved']);
    expect(healthExit(c, 0)).toBe(5);
    expect(barsCrossed(m({ summary: withEv(100, 0), gapOnly: 6 })).map((h) => h.bar)).toEqual(['drift']);
    expect(barsCrossed(m({ summary: withEv(100, 0), yesCounted: 70, yesOnNull: 30, yesOnGap: 30 }), 0.19).map((h) => h.bar)).toEqual(['driftRise']);
    expect(barsCrossed(m({ summary: withEv(100, 0), yesCounted: 70, yesOnNull: 30, yesOnGap: 30 }), 0.21)).toEqual([]);
    expect(healthExit([], 2)).toBe(3);
  });
  it('judges one batch alone, never as a ruled stop, and only when it is big enough', () => {
    const hot = m({ summary: withEv(40, 10), conflictHard: 6, conflictAdjacent: 0, conflictUnplaced: 5, gapOnly: 5 });
    const b = barsCrossed(hot, undefined, 'batch');
    expect(b.map((h) => h.bar)).toEqual(['unplaced', 'conflictUnresolved', 'drift']); // no raw both-sides bar for a batch
    expect(barsCrossed(m({ summary: withEv(60, 0), conflictUnplaced: 5, gapOnly: 6 }), undefined, 'batch')).toEqual([]); // batch bars are 1 in 10
    expect(b.every((h) => h.scope === 'batch' && !h.ruled)).toBe(true);
    expect(healthExit(b, 0)).toBe(5);
    expect(barsCrossed(m({ summary: withEv(29, 10), conflictUnplaced: 6 }), undefined, 'batch')).toEqual([]); // under 30 people
    expect(barsCrossed(m({ summary: withEv(30, 0), conflictUnplaced: 4 }), undefined, 'batch')).toEqual([]); // 4 people: under 5
    expect(barsCrossed(m({ summary: withEv(40, 0), conflictHard: 4 })).map((h) => h.bar)).toEqual(['conflict']); // the topic has no minimum
  });
  it('reads the first batch from the trend file and refuses a wrong header', () => {
    const head = HEALTH_COLUMNS.join('\t');
    const row = HEALTH_COLUMNS.map((c) => (c === 'yes_on_gap_share' ? '0.2000' : 'x')).join('\t');
    expect(firstGapShare(`${head}\n${row}\n`)).toBe(0.2);
    expect(() => firstGapShare('a\tb\n')).toThrow();
  });
});
