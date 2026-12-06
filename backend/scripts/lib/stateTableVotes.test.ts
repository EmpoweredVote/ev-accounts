import { describe, it, expect } from 'vitest';
import { billFits, matchStateRollCall, stateInstrumentBill, tableBillNumber } from './stateTableVotes.js';
import { groupRollCalls, type TableRollCall } from './federalTableVotes.js';

const roll = (over: Partial<TableRollCall>): TableRollCall => ({
  external_vote_id: 'ocd-vote/aaa', bill_number: 'HB 1426', congress: 'openstates:2021-2022', date: '2021-03-01',
  question: '3rd Reading & Final Passage', rc: null, yes: 74, no: 24, positions: new Map(), jurisdiction: 'washington', ...over,
});
const eshb = stateInstrumentBill('WA-ESHB-1426-2021')!;

describe('stateInstrumentBill', () => {
  it('reads state, type and number, keeping the version prefix in the type', () => {
    expect(stateInstrumentBill('WA-ESHB-1426-2021')).toEqual({ state: 'WA', type: 'ESHB', number: '1426' });
    expect(stateInstrumentBill('WA-E2SSB-5078-2021')).toEqual({ state: 'WA', type: 'E2SSB', number: '5078' });
    expect(stateInstrumentBill('MN-HF-0014-2023')).toEqual({ state: 'MN', type: 'HF', number: '14' });
  });
  it('is null for a federal id and for ids that are not one bill', () => {
    expect(stateInstrumentBill('US-HR-1808-2022')).toBeNull();
    expect(stateInstrumentBill('US-S-649-SAMDT-711-2013')).toBeNull();
    expect(stateInstrumentBill('WA-HB-1426')).toBeNull();
    expect(stateInstrumentBill('place-0644000-ORD-12-2024')).toBeNull();
  });
});

describe('billFits', () => {
  it('matches the LegiScan and the Open States spelling of the same bill', () => {
    expect(tableBillNumber('HB1426')).toEqual({ type: 'HB', number: '1426' });
    expect(billFits({ type: 'HB', number: '1426' }, 'HB1426')).toBe(true);
    expect(billFits({ type: 'HB', number: '1426' }, 'HB 1426')).toBe(true);
    expect(billFits({ type: 'SB', number: '5078' }, 'SB 05078')).toBe(true);
  });
  it('strips only version marks (E, S, digits) from the store type', () => {
    expect(billFits({ type: 'ESHB', number: '1426' }, 'HB 1426')).toBe(true);
    expect(billFits({ type: 'E2SSB', number: '5078' }, 'SB 5078')).toBe(true);
    expect(billFits({ type: 'HJR', number: '1' }, 'JR 1')).toBe(false); // H is a chamber, not a version mark
  });
  it('refuses another type or number', () => {
    expect(billFits({ type: 'HB', number: '1426' }, 'SB 1426')).toBe(false);
    expect(billFits({ type: 'HB', number: '1426' }, 'HB 14260')).toBe(false);
    expect(billFits({ type: 'HB', number: '1426' }, 'HJM 1426')).toBe(false);
  });
});

describe('matchStateRollCall', () => {
  const vote = { date: '2021-03-01', yes: 74, no: 24 };
  it('finds the one roll call of the same state, bill, date and totals (within one)', () => {
    const r = matchStateRollCall({ ...vote, yes: 73 }, eshb, 'washington', [roll({}), roll({ external_vote_id: 'x', date: '2021-04-01' })]);
    expect(r).toEqual({ kind: 'one', roll: expect.objectContaining({ external_vote_id: 'ocd-vote/aaa' }) });
  });
  it('picks none when two roll calls fit', () => {
    const r = matchStateRollCall(vote, eshb, 'washington', [roll({}), roll({ external_vote_id: 'ocd-vote/bbb', yes: 75 })]);
    expect(r).toEqual({ kind: 'many', candidates: ['ocd-vote/aaa', 'ocd-vote/bbb'] });
  });
  it('finds none for another state, another date, totals two apart, or a federal roll call', () => {
    expect(matchStateRollCall(vote, eshb, 'washington', [roll({ jurisdiction: 'oregon' })])).toEqual({ kind: 'none' });
    expect(matchStateRollCall(vote, eshb, 'washington', [roll({ date: '2021-03-02' })])).toEqual({ kind: 'none' });
    expect(matchStateRollCall(vote, eshb, 'washington', [roll({ no: 26 })])).toEqual({ kind: 'none' });
    expect(matchStateRollCall(vote, eshb, 'washington', [roll({ jurisdiction: undefined })])).toEqual({ kind: 'none' });
  });
  it('pins the session by date: the same bill number in two bienniums is two bills', () => {
    const older = roll({ external_vote_id: 'old', congress: 'openstates:2019-2020', date: '2019-03-01' });
    expect(matchStateRollCall(vote, eshb, 'washington', [older, roll({})])).toEqual({ kind: 'one', roll: expect.objectContaining({ external_vote_id: 'ocd-vote/aaa' }) });
  });
});

describe('groupRollCalls with state rows', () => {
  it('keeps the jurisdiction on the roll call', () => {
    const [r] = groupRollCalls([{ politician_id: 'p', external_vote_id: 'v', bill_number: 'HB1426', congress: '2037', vote_date: '2023-03-01',
      vote_question: 'Final Passage', position: 'yea', yea_count: 1, nay_count: 0, jurisdiction: 'washington' }]);
    expect(r.jurisdiction).toBe('washington');
    expect(r.positions.get('p')).toBe('yea');
  });
});
