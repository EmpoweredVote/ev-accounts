import { describe, expect, it } from 'vitest';
import { groupOf, inactiveWinners, ownWordsSearch, parseReasons, saysGone, seatLost, stayers, trackerFileIds, trackerIds, waitingPages } from './no-result.js';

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
  it('a seat is not lost by the person appointed after the winner gave it up (Washington House 16, 2026-12-31)', () => {
    const w = [{ office_id: 'o', politician_id: 'x', seats: 1 }], won = new Set(['x']), t = (o: object) => ({ office_id: 'o', politician_id: ID, after_election: true, term_end: null, successor: false, ...o });
    expect(seatLost(ID, 'o', w, won, stayers([t({})]))).toBe(false);
    expect(seatLost(ID, 'o', w, won, stayers([t({ after_election: false })]))).toBe(true);     // sat before the election and lost it
    expect(seatLost(ID, 'o', w, won, stayers([t({ term_end: '2027-01-03' })]))).toBe(true);    // fills in until the winner starts
    expect(seatLost(ID, 'o', w, won, stayers([t({ successor: true })]))).toBe(true);           // somebody's next term is on file
    expect(seatLost(ID, 'o', w, won, stayers([t({ office_id: 'other' })]))).toBe(true);
  });
  it('names a winner whose record is switched off, once, until a result or a reason stands under that id (2026-12-30)', () => {
    const w = [{ politician_id: ID, is_active: false }, { politician_id: ID, is_active: false }, { politician_id: 'on', is_active: true }, { politician_id: null, is_active: null }];
    expect(inactiveWinners(w, new Set(), new Map())).toEqual([w[0]]);
    expect(inactiveWinners(w, new Set([ID]), new Map())).toEqual([]);
    expect(inactiveWinners(w, new Set(), new Map([[ID, 'the same person as x, who has a result']]))).toEqual([]);
  });
  it('a line that says "leaving" is no reason for a person who keeps the seat (two Nevada members, 2026-12-31)', () => {
    const g = (reason: string, stays: boolean) => groupOf({ lost: false, reason, searched: false, stays });
    expect(g('leaving, or the seat was won by somebody else (step 23 list)', true)).toBe('unsearched');
    expect(g('left out of the search: seat won by X', true)).toBe('unsearched');
    expect(g('leaving, or the seat was won by somebody else (step 23 list)', false)).toBe('reason');
    expect(g('a page that may hold own words would not open', true)).toBe('reason');
  });
  it('knows "leaving" in every wording the topics used, and nothing else ("leaves office" hid three people who stay, 2026-12-31)', () => {
    for (const r of ['leaves office; a leaving person without a result is not written', 'leaving: 47.62% vs X 52.38%', 'leaving in January 2027: second and last term',
      'left out of the search: leaving: own seat on the 2026 ballot without them', 'left out of the search: seat won by X', 'seat won by X on 2026-11-03', 'lost the seat',
      'left office in December 2026', 'left or leaving office (step 26)', 'term ends 2026-12-31; not on the winning ticket', 'retiring', 'did not run in 2026']) {
      expect(saysGone(r), r).toBe(true);
      expect(groupOf({ lost: false, reason: r, searched: false, stays: true }), r).toBe('unsearched');
      expect(groupOf({ lost: false, reason: r, searched: false, stays: false }), r).toBe('reason');
    }
    for (const r of ['left out of the search: judge or court office: not asked', 'left out of the search: searched already', 'B only a headline is left, and it does not show the author',
      'left out of the search: won 2026 but not on the roster tool\'s list', 'a page would not open: https://x.org/mayor-leaves-office-after-he-lost']) expect(saysGone(r), r).toBe(false);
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
  it('lists every page the reasons name, with all who wait for it (healthcare closed with a list of 1 site and 194 closed pages, 2026-12-31)', () => {
    const pages = waitingPages([['a', 'G a page would not open: https://x.org/guide?race=(1)'], ['b', 'H no votes searched'],
      ['c', 'G https://y.org/q-a; also https://x.org/guide?race=(1).']]);
    expect(pages).toEqual([['https://x.org/guide?race=(1)', ['a', 'c']], ['https://y.org/q-a', ['c']]]);
    expect(waitingPages([['b', 'court office']])).toEqual([]);
  });
});

// 2027-01-01: --tracker was given the tracker's hand-kept progress.json, and one run replaced all of it with an empty list.
describe('trackerFileIds', () => {
  it('reads the ids of a file this tool wrote', () => {
    expect(trackerFileIds('{"_readme":"x","asOf":"2027-01-01","ids":["a","b"]}', 'f.json')).toEqual(['a', 'b']);
  });
  it('refuses any other file, so that it is never overwritten', () => {
    expect(() => trackerFileIds('{"_readme":"x","goal":"g","topics":{},"log":[]}', 'progress.json')).toThrow(/progress\.json is not a list of searched/);
    expect(() => trackerFileIds('{"ids":["a"],"topics":{}}', 'f.json')).toThrow(/not a list of searched/);
    expect(() => trackerFileIds('[]', 'f.json')).toThrow(/not a list of searched/);
  });
});
