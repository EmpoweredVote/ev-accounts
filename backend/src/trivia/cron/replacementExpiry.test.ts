import { describe, it, expect } from 'vitest';
import { currentOfficeholders, outlivesMinimum } from './replacementExpiry.js';

const now = new Date('2026-12-27T16:00:00Z');

describe('outlivesMinimum', () => {
  it('rejects a date already past (the Santa Monica loop)', () => {
    expect(outlivesMinimum('2026-12-01T00:00:00Z', now)).toBe(false);
  });
  it('rejects a date inside the 30-day window', () => {
    expect(outlivesMinimum('2027-01-04T00:00:00Z', now)).toBe(false);
  });
  it('accepts a later date, and a question with no expiry', () => {
    expect(outlivesMinimum('2027-12-01T00:00:00Z', now)).toBe(true);
    expect(outlivesMinimum(null, now)).toBe(true);
  });
});

describe('currentOfficeholders', () => {
  it('drops ended terms and keeps running ones', () => {
    const list = [
      { name: 'Past', termEnd: '2026-12-01T00:00:00Z' },
      { name: 'Running', termEnd: '2028-12-01T00:00:00Z' },
    ];
    expect(currentOfficeholders(list, now).map(o => o.name)).toEqual(['Running']);
  });
  it('waits for termStart before using someone who has not taken office', () => {
    const list = [
      { name: 'Incoming', termStart: '2027-01-04T00:00:00Z', termEnd: '2031-01-06T00:00:00Z' },
    ];
    expect(currentOfficeholders(list, now)).toEqual([]);
    expect(currentOfficeholders(list, new Date('2027-01-04T00:00:00Z')).map(o => o.name)).toEqual(['Incoming']);
  });
  it('treats a missing list as empty', () => {
    expect(currentOfficeholders(undefined, now)).toEqual([]);
  });
});
