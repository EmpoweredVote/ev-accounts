import { describe, expect, it } from 'vitest';
import { loadPairs, parsePairs, sessionPairs } from './rollCallPairsFile.js';

const H = 'state\tlegiscan_session\tstored_id\tlegiscan_id\trecord_roll_call\tevidence\tchecked\tnote';
const row = (o: Partial<Record<'st' | 'ses' | 'os' | 'ls' | 'rc' | 'url', string>> = {}) =>
  [o.st ?? 'KY', o.ses ?? '1747', o.os ?? 'ocd-vote/a', o.ls ?? 'legiscan-1', o.rc ?? 'RSN# 1854', o.url ?? 'https://apps.legislature.ky.gov/record/21RS/sr101/vote_history.pdf', '2026-12-09', 'n'].join('\t');

describe('roll-call-pairs.tsv', () => {
  it('parses rows and gives one session\'s stored -> LegiScan map', () => {
    const all = parsePairs(['# c', H, row(), row({ os: 'ocd-vote/b', ls: 'legiscan-2' }), row({ ses: '1664', os: 'ocd-vote/c', ls: 'legiscan-3' })].join('\n'));
    expect(all).toHaveLength(3);
    expect([...sessionPairs(all, 'KY', '1747')]).toEqual([['ocd-vote/a', 'legiscan-1'], ['ocd-vote/b', 'legiscan-2']]);
    expect(sessionPairs(all, 'IN', '1747').size).toBe(0);
  });

  it('refuses a malformed row', () => {
    expect(() => parsePairs([H, row({ st: 'Ky' })].join('\n'))).toThrow(/state/);
    expect(() => parsePairs([H, row({ os: 'legiscan-9' })].join('\n'))).toThrow(/stored_id/);
    expect(() => parsePairs([H, row({ ls: 'ocd-vote/x' })].join('\n'))).toThrow(/legiscan_id/);
    expect(() => parsePairs([H, row({ url: 'vote_history.pdf' })].join('\n'))).toThrow(/evidence/);
    expect(() => parsePairs([H, row({ rc: '' })].join('\n'))).toThrow(/record_roll_call/);
    expect(() => parsePairs(['state\tx', row()].join('\n'))).toThrow(/header/);
  });

  it('refuses a stored or a LegiScan roll call named twice', () => {
    expect(() => parsePairs([H, row(), row({ ls: 'legiscan-2' })].join('\n'))).toThrow(/twice/);
    expect(() => parsePairs([H, row(), row({ os: 'ocd-vote/b' })].join('\n'))).toThrow(/twice/);
  });

  it('the checked-in file parses', () => {
    expect(() => loadPairs()).not.toThrow();
  });
});
