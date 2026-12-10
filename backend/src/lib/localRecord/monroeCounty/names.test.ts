// The Monroe County names file (data/local-record/monroe-county-in/names.json) against the mastheads of the minutes.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { normaliseName, sharedVariants } from '../names.js';
import { parseCountyMinutes } from './minutes.js';

const names = JSON.parse(
  readFileSync(new URL('../../../../data/local-record/monroe-county-in/names.json', import.meta.url), 'utf8'),
) as { city: string; members: { key: string; name: string; variants: string[]; politicianId: string | null; onboardId: string | null }[] };
const load = (n: string) => readFileSync(new URL(`./__fixtures__/${n}.txt`, import.meta.url), 'utf8');
const DIGITAL = ['2025-02-11', '2025-04-08', '2025-04-22', '2026-05-12', '2026-05-26', '2026-06-23', '2026-07-14', '2026-07-28'];

describe('names.json (Monroe County)', () => {
  it('is for county:18105 and lists seven members, ids not yet filled', () => {
    expect(names.city).toBe('county:18105');
    expect(names.members).toHaveLength(7);
    expect(names.members.every((m) => m.politicianId === null)).toBe(true);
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
