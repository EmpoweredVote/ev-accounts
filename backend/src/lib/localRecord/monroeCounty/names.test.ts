// The Monroe County names file (data/local-record/monroe-county-in/names.json) against the mastheads of the minutes.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { normaliseName, sharedVariants } from '../names.js';
import { parseCountyMinutes } from './minutes.js';

const names = JSON.parse(
  readFileSync(new URL('../../../../data/local-record/monroe-county-in/names.json', import.meta.url), 'utf8'),
) as { city: string; members: { key: string; name: string; variants: string[]; politicianId: string | null; onboardId: string | null; termStart?: string; termEnd?: string | null }[] };
const load = (n: string) => readFileSync(new URL(`./__fixtures__/${n}.txt`, import.meta.url), 'utf8');
const DIGITAL = ['2025-02-11', '2025-04-08', '2025-04-22', '2026-05-12', '2026-05-26', '2026-06-23', '2026-07-14', '2026-07-28'];

describe('names.json (Monroe County)', () => {
  it('is for county:18105 and lists seven members', () => {
    expect(names.city).toBe('county:18105');
    expect(names.members).toHaveLength(7);
  });

  it('every member has a politician id, and no two members share one', () => {
    const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    const missing = names.members.filter((m) => typeof m.politicianId !== 'string' || !UUID.test(m.politicianId)).map((m) => m.key);
    expect(missing).toEqual([]);
    expect(new Set(names.members.map((m) => m.politicianId)).size).toBe(7);
  });

  it('carries the ids from the production lookup of 2026-12-10, matched by id and not by name', () => {
    expect(Object.fromEntries(names.members.map((m) => [m.key, m.politicianId]))).toEqual({
      crossley: '30753c4d-e145-417f-8448-c2192e010a14',
      iversen: '10c70231-d5a0-48c3-ac29-1480b2eaa6db',
      deckard: 'db4e6911-9dbb-430e-831c-08be094fd637',
      feitl: 'b3830ff1-3b9b-463a-bb7d-311bf1bf0168',
      hawk: '78ab8148-5919-46b1-8de3-74d9467c3357',
      henry: '0be7d42f-9363-40ad-bbc5-733c862f4395',
      wiltz: '73855d5c-f1f3-4701-90af-997d26fbe0df',
    });
    // 6972209b-... was a duplicate "Martha Hawk" row with no seat (CA_0124 seeded it; CA_0716 merged and deleted it).
    expect(names.members.map((m) => m.politicianId)).not.toContain('6972209b-13b7-4595-b7f1-8f6df06de1e9');
  });

  it('carries each member\'s term start from CA_0708 (applied 2026-12-10), with no end yet', () => {
    expect(Object.fromEntries(names.members.map((m) => [m.key, [m.termStart, m.termEnd]]))).toEqual({
      iversen: ['2019-11-14', null],
      wiltz: ['2019-01-01', null],
      hawk: ['1999-01-01', null],
      crossley: ['2021-12-19', null],
      deckard: ['2019-01-13', null],
      henry: ['2025-01-01', null],
      feitl: ['2025-01-19', null],
    });
  });

  it('no variant names two members', () => {
    expect(sharedVariants(names)).toEqual([]);
  });

  for (const d of DIGITAL) {
    it(`${d}: every masthead full name, roll-call surname and attendance name is a variant of one member`, () => {
      const p = parseCountyMinutes(load(d));
      const owner = (printed: string) =>
        names.members.filter((m) => m.variants.some((v) => normaliseName(v) === normaliseName(printed))).map((m) => m.key);
      for (const m of p.masthead) expect(owner(m.fullName), m.fullName).toHaveLength(1);
      for (const a of p.attendance) expect(owner(a.nameAsPrinted), a.nameAsPrinted).toHaveLength(1);
      for (const r of p.rollCalls) for (const v of r.votes) expect(owner(v.nameAsPrinted), v.nameAsPrinted).toHaveLength(1);
      // The file's full names are exactly the masthead's.
      expect(names.members.map((m) => m.name).sort()).toEqual(p.masthead.map((m) => m.fullName).sort());
    });
  }
});
