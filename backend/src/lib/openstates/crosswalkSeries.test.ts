import { describe, expect, it } from 'vitest';
import {
  billInSeries, legiscanSessionExternalId, legiscanSessionsHandedToOpenStates, parseCrosswalk, rowForLegiscanSession,
} from './crosswalk.js';

// A bill-number series inside one LegiScan dataset (TN 112S1, 9x TN item 3): Tennessee's General Assembly dataset holds the
// assembly's extraordinary sessions, numbered 7001+ (first), 8001+ (second), 9001+ (third). A special row may name the
// regular row's dataset with `[series FROM-TO]`; the disk loader then loads only that series, into a session of its own.
const HEADER = 'state\topenstates_identifier\tclassification\tstart_year\tend_year\tlegiscan_session_id\theld_by\tnote';
const REGULAR = 'TN\t112\tprimary\t2021\t2022\t1777\topenstates+legiscan\tOpen States base, LegiScan supplement';
const S1 = 'TN\t112S1\tspecial\t2021\t2021\t1777\tlegiscan\tfrom the disk dataset [series 7000-7999]';
const cw = (...rows: string[]) => parseCrosswalk([HEADER, ...rows].join('\n'));

describe('crosswalk [series FROM-TO]', () => {
  it('lets a special row name the regular row\'s dataset for one number series', () => {
    const rows = cw(REGULAR, S1);
    expect(rows.map((r) => [r.identifier, r.legiscanSessionId, r.series])).toEqual([
      ['112', 1777, null], ['112S1', 1777, { from: 7000, to: 7999 }],
    ]);
  });

  it('keeps the session ids apart: the series session is not the dataset\'s own row', () => {
    const [reg, s1] = cw(REGULAR, S1);
    expect(legiscanSessionExternalId(reg)).toBe('1777');
    expect(legiscanSessionExternalId(s1)).toBe('1777:7000-7999');
    expect(() => legiscanSessionExternalId(cw('TN\t112S2\tspecial\t2021\t2021\tnone\topenstates\t')[0])).toThrow(/no LegiScan session/);
  });

  it('still refuses two whole rows on one dataset, and overlapping series', () => {
    expect(() => cw(REGULAR, 'TN\t112X\tprimary\t2021\t2022\t1777\tlegiscan\twhy')).toThrow(/already matched/);
    expect(() => cw(REGULAR, S1, 'TN\t112S9\tspecial\t2021\t2021\t1777\tlegiscan\twhy [series 7500-8499]')).toThrow(/overlaps/);
    // disjoint series of one dataset are fine
    expect(cw(REGULAR, S1, 'TN\t112S2\tspecial\t2021\t2021\t1777\tlegiscan\twhy [series 8000-8999]')).toHaveLength(3);
  });

  it('refuses a series on anything but a LegiScan-held special row, and a malformed tag', () => {
    expect(() => cw('TN\t112S1\tspecial\t2021\t2021\t1777\topenstates+legiscan\twhy [series 7000-7999]')).toThrow(/series.*held_by legiscan/);
    expect(() => cw('TN\t112S1\tprimary\t2021\t2021\t1777\tlegiscan\twhy [series 7000-7999]')).toThrow(/series.*special/);
    expect(() => cw('TN\t112S1\tspecial\t2021\t2021\t1777\tlegiscan\twhy [series 7000]')).toThrow(/malformed \[series/);
    expect(() => cw('TN\t112S1\tspecial\t2021\t2021\t1777\tlegiscan\twhy [series 7999-7000]')).toThrow(/malformed \[series|from.*to/);
    expect(() => cw('TN\t112S1\tspecial\t2021\t2021\t1777\tlegiscan\twhy [series 7000-7999] [series 8000-8999]')).toThrow(/two series/);
  });

  it('leaves the weekly job\'s sets as they were: the dataset stays handed to Open States by its regular row', () => {
    expect(legiscanSessionsHandedToOpenStates(cw(REGULAR, S1))).toEqual(new Set([1777]));
  });

  it('finds the row a disk load means: the whole row without a series, the series row with one', () => {
    const rows = cw(REGULAR, S1);
    expect(rowForLegiscanSession(rows, 'TN', 1777, null)?.identifier).toBe('112');
    expect(rowForLegiscanSession(rows, 'TN', 1777, { from: 7000, to: 7999 })?.identifier).toBe('112S1');
    expect(rowForLegiscanSession(rows, 'TN', 1777, { from: 8000, to: 8999 })).toBeUndefined();
  });

  it('reads a bill\'s number series from its trailing digits', () => {
    const s = { from: 7000, to: 7999 };
    expect(['HB7001', 'SJR7005', 'SB 7999', 'HB7000'].map((b) => billInSeries(b, s))).toEqual([true, true, true, true]);
    expect(['HB1', 'SB8001', 'HB6999', 'HR', ''].map((b) => billInSeries(b, s))).toEqual([false, false, false, false, false]);
  });
});
