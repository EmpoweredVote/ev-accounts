import { describe, expect, it } from 'vitest';
import { groupOf, inactiveWinners, ownWordsSearch, parseReasons, seatLost, trackerIds } from './no-result.js';

const ID = '13d45047-8183-46bd-a04a-5f5420b710cc';

describe('no-result', () => {
  it('names a searched person who stays and has no reason (ten people, fossil fuels, 2026-12-27)', () => {
    expect(groupOf({ lost: false, reason: undefined, searched: true })).toBe('searched');
    expect(groupOf({ lost: false, reason: undefined, searched: false })).toBe('unsearched');
    expect(groupOf({ lost: true, reason: undefined, searched: true })).toBe('leaving');
    expect(groupOf({ lost: false, reason: 'page X would not open', searched: true })).toBe('reason');
  });
  it('a look at roll calls alone is not a search of own words, nor is another topic or season', () => {
    expect(ownWordsSearch([{ topic_key: 'a', season: 3, subjects: ['roll calls', 'sponsor lists'] }], 'a', 3)).toBe(false);
    expect(ownWordsSearch([{ topic_key: 'a', season: 3, subjects: ['drilling'] }], 'a', 3)).toBe(true);
    expect(ownWordsSearch([{ topic_key: 'a', season: 3 }], 'a', 3)).toBe(true);
    expect(ownWordsSearch([{ topic_key: 'b', season: 3 }, { topic_key: 'a', season: 2 }], 'a', 3)).toBe(false);
  });
  it('a seat is lost only when every seat of the race went to others', () => {
    const w = (politician_id: string | null, seats = 1) => ({ office_id: 'o', politician_id, seats });
    expect(seatLost(ID, 'o', [w('x')], new Set(['x']))).toBe(true);
    expect(seatLost(ID, 'o', [w(null)], new Set())).toBe(true);          // the winner has no record of ours yet
    expect(seatLost(ID, 'o', [w('x', 2)], new Set(['x']))).toBe(false);  // the second winner is not on file
    expect(seatLost(ID, 'o', [w(ID)], new Set([ID]))).toBe(false);
    expect(seatLost(ID, 'o', [w('x')], new Set(['x', ID]))).toBe(false); // won another seat
    expect(seatLost(ID, 'other', [w('x')], new Set(['x']))).toBe(false);
  });
  it('names a winner whose record is switched off, once, until a result or a reason stands under that id (2026-12-30)', () => {
    const w = [{ politician_id: ID, is_active: false }, { politician_id: ID, is_active: false }, { politician_id: 'on', is_active: true }, { politician_id: null, is_active: null }];
    expect(inactiveWinners(w, new Set(), new Map())).toEqual([w[0]]);
    expect(inactiveWinners(w, new Set([ID]), new Map())).toEqual([]);
    expect(inactiveWinners(w, new Set(), new Map([[ID, 'the same person as x, who has a result']]))).toEqual([]);
  });
  it('a reason needs an id and words', () => {
    expect(parseReasons(`politician_id\treason\n${ID}\tcourt office\n`).get(ID)).toBe('court office');
    expect(() => parseReasons(`${ID}\t\n`)).toThrow(/line 1/);
    expect(() => parseReasons('Kelly Ayotte\tleaving')).toThrow(/line 1/);
  });
  it('the tracker list keeps a person it already names while they have no result (100 of 112 would have gone, 2020-election, 2026-12-28)', () => {
    const left = [{ politician_id: 'b', searched: true }, { politician_id: 'a', searched: false }, { politician_id: 'c', searched: false }];
    expect(trackerIds(left, ['a', 'has-a-result-now'])).toEqual(['a', 'b']);
    expect(trackerIds(left, [])).toEqual(['b']);
  });
});
