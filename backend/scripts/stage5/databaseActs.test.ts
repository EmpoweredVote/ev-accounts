import { describe, expect, it } from 'vitest';
import { STATE_CODES, actRows, billKey, sameBill, voteAct, wantedOutcomes, type DbAct, type DbBill } from './database-acts.js';

const bill = (id: string, jurisdiction: string, number: string): DbBill => ({ id, jurisdiction, number, title: 't' });
const vote = (politician_id: string, bill_id: string, date: string): DbAct => ({ politician_id, bill_id, act: 'vote yea', date });

describe('database-acts', () => {
  it('writes a bill number one way', () => {
    expect(['H.B. 0481', 'HB-481', 'hb481'].map(billKey)).toEqual(['HB481', 'HB481', 'HB481']);
    expect(billKey('HB 100')).toBe('HB100');
  });
  it('prints what was voted on, so that a motion is not read as a vote on the bill', () => {
    expect(voteAct('nay', 'Senate: Challenge the  Chair RSN# 3269')).toBe('vote nay [Senate: Challenge the Chair RSN# 3269]');
    expect(voteAct('yea', null)).toBe('vote yea [motion not stated]');
    const acts = ['Senate: Challenge the Chair', 'Senate Third Reading'].map((q) => ({ ...vote('ann', '1', '2024-04-15'), act: voteAct('yea', q) }));
    expect(actRows(acts, [bill('1', 'kentucky', 'SB99')], STATE_CODES, () => [])[0].acts).toEqual(['vote yea [Senate: Challenge the Chair]', 'vote yea [Senate Third Reading]']);
  });
  it('knows every state by the name the database uses', () => {
    expect(STATE_CODES.size).toBe(53);
    expect(['idaho', 'new york', 'federal'].map((s) => STATE_CODES.get(s))).toEqual(['ID', 'NY', 'US']);
  });
  it('takes the same number in another state or another session for another bill', () => {
    const b = bill('1', 'georgia', 'HB481');
    expect(sameBill('GA-HB-481-2019', '2019-03-29', b, '2019-03-07', 'GA')).toBe(true);
    expect(sameBill('GA-HB-481-2019', '2019-03-29', b, '', 'GA')).toBe(true);
    expect(sameBill('SC-HB-481-2019', '2019-03-29', b, '2019-03-07', 'GA')).toBe(false);
    expect(sameBill('GA-HB-481-2023', '2023-03-29', b, '2019-03-07', 'GA')).toBe(false);
    expect(sameBill('GA-HB-48-2019', '2019-03-29', b, '2019-03-07', 'GA')).toBe(false);
  });
  it('reads "nothing found" unless asked for people with a result, and refuses an outcome that does not exist', () => {
    expect([...wantedOutcomes(undefined)!]).toEqual(['no-stance']);
    expect([...wantedOutcomes('seated,doesnt-fit')!]).toEqual(['seated', 'doesnt-fit']);
    expect(wantedOutcomes('all')!.size).toBe(3);
    expect(wantedOutcomes('placed')).toBeNull();
  });
  it('lists an act that no finding holds first, one row per person and bill', () => {
    const bills = [bill('1', 'georgia', 'HB481'), bill('2', 'idaho', 'S1059')];
    const acts = [vote('ann', '1', '2019-03-07'), vote('ann', '1', '2019-03-29'), { ...vote('bob', '2', ''), act: 'cosponsor' }, vote('bob', 'other topic', '2020-01-01')];
    const rows = actRows(acts, bills, STATE_CODES, (id) => (id === 'ann' ? [{ instrument_id: 'GA-HB-481-2019', date: '2019-03-29' }] : []));
    expect(rows.map((r) => [r.politician_id, r.acts, r.date, r.on_file])).toEqual([['bob', ['cosponsor'], '', []], ['ann', ['vote yea'], '2019-03-29', ['GA-HB-481-2019']]]);
  });
});
