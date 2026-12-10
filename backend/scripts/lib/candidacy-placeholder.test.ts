/**
 * Candidacy placeholder terms close themselves on election day (bill-history task 86, item 4).
 *
 * The 52 "Candidate for U.S. Senate — <State>" placeholder terms were all written open-ended (term_end
 * NULL), so every one of them still read as a current holding after the 2026-11-03 election. CA_0216,
 * CA_0222 and CA_0615 then had to close them by hand, row by row. A candidacy has a known last day —
 * the election — so the term that records it carries that day from the start.
 */
import { describe, it, expect } from 'vitest';
import { candidacyPlaceholderTerm, candidacyPlaceholderTermSql } from './candidacy-placeholder.mjs';

const BASE = {
  officeId: '571ea9be-d95d-46d7-968c-9c96e9bbee08',
  officeTitle: 'Candidate for U.S. Senate — Ohio',
  politicianId: '56603da5-e7ad-48a9-8c77-259513869ed4',
  electionDate: '2026-11-03',
  source: 'declared candidate, OH SOS candidate list (read 2026-05-22)',
};

describe('candidacyPlaceholderTerm', () => {
  it('ends the candidacy on election day', () => {
    const t = candidacyPlaceholderTerm(BASE);
    expect(t.term_end).toBe('2026-11-03');
  });

  it('leaves the start unknown when no filing date is given, rather than inventing one', () => {
    const t = candidacyPlaceholderTerm(BASE);
    expect(t.term_start).toBeNull();
    expect(t.start_precision).toBe('unknown');
  });

  it('starts at the filing date when one is given', () => {
    const t = candidacyPlaceholderTerm({ ...BASE, filedDate: '2025-08-18' });
    expect(t.term_start).toBe('2025-08-18');
    expect(t.start_precision).toBe('day');
  });

  it('says in the source that the end is the election day', () => {
    const t = candidacyPlaceholderTerm(BASE);
    expect(t.source).toContain(BASE.source);
    expect(t.source).toContain('candidacy ends on election day 2026-11-03');
  });

  it('refuses a missing or malformed election date — an open-ended candidacy is the defect', () => {
    expect(() => candidacyPlaceholderTerm({ ...BASE, electionDate: undefined as unknown as string })).toThrow(/election date/);
    expect(() => candidacyPlaceholderTerm({ ...BASE, electionDate: '' })).toThrow(/election date/);
    expect(() => candidacyPlaceholderTerm({ ...BASE, electionDate: '11/03/2026' })).toThrow(/election date/);
    expect(() => candidacyPlaceholderTerm({ ...BASE, electionDate: '2026-02-30' })).toThrow(/election date/);
  });

  it('refuses a filing date after the election', () => {
    expect(() => candidacyPlaceholderTerm({ ...BASE, filedDate: '2026-11-04' })).toThrow(/after the election/);
  });

  it('refuses an office that is not a candidacy placeholder (a real seat must never get this end date)', () => {
    expect(() => candidacyPlaceholderTerm({ ...BASE, officeTitle: 'Senator' })).toThrow(/Candidate for/);
  });

  it('refuses a missing source', () => {
    expect(() => candidacyPlaceholderTerm({ ...BASE, source: '  ' })).toThrow(/source/);
  });
});

describe('candidacyPlaceholderTermSql', () => {
  it('writes term_end = the election day into the INSERT', () => {
    const sql = candidacyPlaceholderTermSql(BASE);
    expect(sql).toMatch(/INSERT INTO essentials\.office_terms/);
    expect(sql).toContain("DATE '2026-11-03'");
    // term_end is the 4th column, and its value is the election day, not NULL.
    expect(sql).toMatch(/\(office_id, politician_id, term_start, term_end, start_precision, source\)/);
    expect(sql).toMatch(/NULL, DATE '2026-11-03', 'unknown'/);
  });

  it('is idempotent: it does not insert a second term for the same person on the same placeholder', () => {
    const sql = candidacyPlaceholderTermSql(BASE);
    expect(sql).toMatch(/WHERE NOT EXISTS/);
    expect(sql).toContain(BASE.officeId);
    expect(sql).toContain(BASE.politicianId);
  });

  it('quotes a source that contains an apostrophe', () => {
    const sql = candidacyPlaceholderTermSql({ ...BASE, source: "AP's candidate list" });
    expect(sql).toContain("AP''s candidate list");
  });

  it('refuses an id that is not a uuid (the text goes into SQL)', () => {
    expect(() => candidacyPlaceholderTermSql({ ...BASE, officeId: "x'; DROP TABLE y; --" })).toThrow(/uuid/);
  });
});
