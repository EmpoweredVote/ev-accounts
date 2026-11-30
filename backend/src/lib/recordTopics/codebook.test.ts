import { describe, expect, it } from 'vitest';
import {
  answerSchema, billTopics, deriveFromAnswer, inputHash, isApproved, loadCodebook, parseAnswer, renderBill,
  renderInstructions,
} from './codebook.js';

const { codebook: cb, hash } = loadCodebook();
const topic = (key: string) => cb.topics.find((t) => t.topic_key === key)!;
const category = (title: string) => cb.categories.find((c) => c.title === title)!;

describe('codebook file', () => {
  it('has 60 topics with unique ids, each in at least one known category', () => {
    expect(cb.topics).toHaveLength(60);
    expect(new Set(cb.topics.map((t) => t.id)).size).toBe(60);
    const titles = new Set(cb.categories.map((c) => c.title));
    for (const t of cb.topics) {
      expect(t.categories.length).toBeGreaterThan(0);
      for (const c of t.categories) expect(titles.has(c)).toBe(true);
    }
    expect(hash).toMatch(/^[0-9a-f]{16}$/);
  });

  it('offers no judge-only topic for bills', () => {
    const keys = billTopics(cb).map((t) => t.topic_key);
    expect(keys).not.toContain('judicial-interpretation');
    expect(keys).toHaveLength(56);
    expect((answerSchema(cb).properties as any).topics.items.enum).toEqual(keys);
  });

  it('is approved (2026-11-29); a draft status turns model coding off', () => {
    expect(isApproved(cb)).toBe(true);
    expect(isApproved({ ...cb, status: 'draft' })).toBe(false);
    expect(isApproved({ ...cb, status: 'approved 2026-12-01 by Chris Andrews' })).toBe(true);
  });

  it('renders every offered topic and every category Other into the prompt', () => {
    const text = renderInstructions(cb);
    for (const t of billTopics(cb)) expect(text).toContain(`- ${t.topic_key} (`);
    for (const c of cb.categories) expect(text).toContain(`- Other — ${c.title}:`);
    expect(text).not.toContain('judicial-interpretation (');
  });
});

describe('renderBill', () => {
  it('never carries anything but the text fields', () => {
    const s = renderBill({ jurisdiction: 'indiana', number: 'HB 1001', title: 'State budget', summary: 'Makes appropriations.', subjects: ['Budget'] });
    expect(s).toBe('Body: Indiana state legislature\nNumber: HB 1001\nTitle: State budget\nSummary: Makes appropriations.\nSubjects from the source: Budget');
  });
  it('names a council and a multi-word state', () => {
    expect(renderBill({ jurisdiction: 'place:1805860', number: 'Ord 1', title: 'X', summary: '', subjects: [] })).toContain('Body: City or county council');
    expect(renderBill({ jurisdiction: 'bloomington-in', number: 'Ord 2', title: 'X', summary: '', subjects: [] })).toContain('Body: City or county council');
    expect(renderBill({ jurisdiction: 'south carolina', number: 'H 1', title: 'X', summary: '', subjects: [] })).toContain('Body: South Carolina state legislature');
    expect(renderBill({ jurisdiction: 'new hampshire', number: 'HB 1', title: 'X', summary: '', subjects: [] })).toContain('Body: New Hampshire state legislature');
  });
  it('drops a summary that only repeats the title', () => {
    expect(renderBill({ jurisdiction: 'federal', number: 'HR 1', title: 'X', summary: 'X', subjects: [] }))
      .toBe('Body: US Congress\nNumber: HR 1\nTitle: X');
  });
});

describe('deriveFromAnswer', () => {
  it('ceremonial carries nothing, whatever else the answer says', () => {
    expect(deriveFromAnswer(cb, { ceremonial: true, topics: ['taxes'], categories: [] }))
      .toEqual({ ceremonial: true, topicIds: [], categoryIds: [] });
  });
  it('drops a category that a tagged topic already sits in, keeps one it does not', () => {
    const taxes = topic('taxes');
    const inCat = taxes.categories[0];
    const other = cb.categories.find((c) => !taxes.categories.includes(c.title))!;
    const d = deriveFromAnswer(cb, { ceremonial: false, topics: ['taxes', 'taxes'], categories: [inCat, other.title] });
    expect(d.topicIds).toEqual([taxes.id]);
    expect(d.categoryIds).toEqual([other.id]);
    expect(category(inCat)).toBeTruthy();
  });
  it('drops unknown and judge-only keys', () => {
    expect(deriveFromAnswer(cb, { ceremonial: false, topics: ['nope', 'judicial-interpretation'], categories: ['Nope'] }))
      .toEqual({ ceremonial: false, topicIds: [], categoryIds: [] });
  });
});

describe('parseAnswer', () => {
  it('accepts the schema shape and refuses anything else', () => {
    expect(parseAnswer('{"ceremonial":false,"topics":["taxes"],"categories":[]}').topics).toEqual(['taxes']);
    expect(() => parseAnswer('{"ceremonial":"no","topics":[],"categories":[]}')).toThrow();
    expect(() => parseAnswer('{"topics":[]}')).toThrow();
  });
});

describe('inputHash', () => {
  const bill = { jurisdiction: 'IN', number: 'HB 1', title: 'T', summary: 'S', subjects: ['b', 'a'] };
  const base = { codebookHash: 'c', method: 'model', model: 'm', bill };
  it('ignores subject order and changes with each input that matters', () => {
    const h = inputHash(base);
    expect(inputHash({ ...base, bill: { ...bill, subjects: ['a', 'b'] } })).toBe(h);
    expect(inputHash({ ...base, codebookHash: 'd' })).not.toBe(h);
    expect(inputHash({ ...base, model: 'n' })).not.toBe(h);
    expect(inputHash({ ...base, bill: { ...bill, summary: 'S2' } })).not.toBe(h);
    expect(inputHash({ ...base, mapDigest: 'x' })).not.toBe(h);
  });
});
