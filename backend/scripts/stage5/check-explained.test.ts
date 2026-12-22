import { describe, expect, it } from 'vitest';
import { missing, type ExplainedRow } from './check-explained.js';

const row = (o: Partial<ExplainedRow>): ExplainedRow =>
  ({ politician_id: 'p', outcome: 'seated', has_answer: true, has_explanation: true, sources: 1, passages: 0, ...o });

describe('check-explained', () => {
  it('a placement needs an answer, an explanation and a source', () => {
    expect(missing(row({}))).toBeNull();
    expect(missing(row({ sources: 0 }))).toMatch(/no source/);
    expect(missing(row({ has_explanation: false }))).toMatch(/no explanation/);
    expect(missing(row({ has_answer: false }))).toMatch(/no answer row/);
  });
  it('a blank needs an explanation or their own words, and no source', () => {
    const blank = { outcome: 'doesnt-fit', has_answer: false, sources: 0 };
    expect(missing(row(blank))).toBeNull();
    expect(missing(row({ ...blank, has_explanation: false, passages: 1 }))).toBeNull();
    expect(missing(row({ ...blank, has_explanation: false }))).toMatch(/nothing says they were researched/);
  });
  it('no-stance is explained by the outcome itself; an unknown outcome is never a pass', () => {
    expect(missing(row({ outcome: 'no-stance', has_answer: false, has_explanation: false, sources: 0 }))).toBeNull();
    expect(missing(row({ outcome: 'other' }))).toMatch(/unknown outcome/);
  });
});
