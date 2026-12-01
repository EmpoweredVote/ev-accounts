import { describe, expect, it } from 'vitest';
import { modelInput, renderBill } from './codebook.js';

describe('modelInput (ruling 2026-12-01: federal bills are read from title and summary only)', () => {
  const base = { jurisdiction: 'federal', number: 'HR 1', title: 'A bill', summary: 'It does a thing.', subjects: ['Taxation', 'Income tax credits'] };

  it('drops the CRS terms from a federal bill', () => {
    const b = modelInput({ ...base, source: 'congress' });
    expect(b.subjects).toEqual([]);
    expect(renderBill(b)).not.toMatch(/Subjects from the source/);
  });

  it('keeps source subjects for every other bill', () => {
    const b = modelInput({ ...base, jurisdiction: 'indiana', source: 'legiscan' });
    expect(b.subjects).toEqual(base.subjects);
    expect(renderBill(b)).toMatch(/Subjects from the source: Taxation; Income tax credits/);
  });

  it('does not change the bill it was given', () => {
    const bill = { ...base, source: 'congress' };
    modelInput(bill);
    expect(bill.subjects).toEqual(base.subjects);
  });
});
