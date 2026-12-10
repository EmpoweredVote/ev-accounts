import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { planNextPage, SERVED_RANK_LIMIT } from './keep-looking.js';
import { PAGE_SIZE } from './rank.js';
import type { CandidateFile } from './types.js';

/**
 * 🔴 THE FIXTURES VARY WHAT THE SELECTION DEPENDS ON. selectDiverse reads shape, size,
 * coordinates, author and title; a pool uniform in any of those cannot test the rule that
 * uses it. These spread the author and the coordinates, and hold shape and size constant on
 * purpose so the ORDER under test is the rank order and nothing else.
 */
function f(title: string, i: number, author = `Photographer ${i}`): CandidateFile {
  return {
    title: `File:${title}`,
    url: `https://upload.example/${title}`,
    width: 3200, height: 1000,
    licence: 'CC BY-SA 4.0', author,
    // Spread far apart, so the distance rule never has to relax.
    lat: 40 + i * 0.5, lon: -90 - i * 0.5,
  } as unknown as CandidateFile;
}

const pool = (n: number) => Array.from({ length: n }, (_, i) => f(`Scene ${String(i).padStart(2, '0')}`, i));

describe('planNextPage — the memory', () => {
  it('marks the page the operator was shown, and nothing else', () => {
    const p = pool(20);
    const served = p.slice(0, 5).map((c) => c.title);
    const plan = planNextPage(p, served, [], null);
    expect(plan.toMark).toEqual(served);
  });

  it('never offers an option that was passed over before', () => {
    const p = pool(20);
    const first = p.slice(0, 5).map((c) => c.title);
    const plan = planNextPage(p, first, [], null);
    const second = plan.nextPage.map((c) => c.title);
    expect(second).toHaveLength(PAGE_SIZE);
    for (const t of first) expect(second).not.toContain(t);

    // ...and a third page avoids both of the first two.
    const third = planNextPage(p, second, first, null).nextPage.map((c) => c.title);
    for (const t of [...first, ...second]) expect(third).not.toContain(t);
  });

  it('does not re-mark something already marked, so the first "no" keeps its date', () => {
    const p = pool(20);
    const first = p.slice(0, 5).map((c) => c.title);
    // The same page served twice — the second run has nothing new to record.
    expect(planNextPage(p, first, first, null).toMark).toEqual([]);
  });

  /**
   * 🔴 THE WHOLE POINT OF THE FEATURE, AS A TEST. Before CC_0607 a re-choice over an
   * unchanged pool returned an identical page — measured on Polk County FL, 5 of 5 the same.
   * With no memory passed in, this reproduces that; with it, the page moves.
   */
  it('without the memory the page would not move at all', () => {
    const p = pool(20);
    const first = planNextPage(p, [], [], null).nextPage.map((c) => c.title);
    const again = planNextPage(p, [], [], null).nextPage.map((c) => c.title);
    expect(again).toEqual(first);                       // the old behaviour, reproduced
    const moved = planNextPage(p, first, [], null).nextPage.map((c) => c.title);
    expect(moved).not.toEqual(first);                   // the new behaviour
  });
});

describe('planNextPage — the operator’s own choice', () => {
  it('never marks the chosen photograph, even when it is on the page being rejected', () => {
    const p = pool(20);
    const served = p.slice(0, 5).map((c) => c.title);
    const chosen = served[2];
    const plan = planNextPage(p, served, [], chosen);
    expect(plan.toMark).not.toContain(chosen);
    expect(plan.toMark).toHaveLength(4);
  });

  it('keeps the chosen photograph off the new page, so it is not offered twice', () => {
    // The importer carries it back at CARRIED_CHOICE_RANK; a second copy would read as two
    // separate options.
    const p = pool(20);
    const served = p.slice(0, 5).map((c) => c.title);
    const chosen = served[2];
    const next = planNextPage(p, served, [], chosen).nextPage.map((c) => c.title);
    expect(next).not.toContain(chosen);
  });
});

describe('planNextPage — running out', () => {
  it('ships a SHORT page rather than re-offering a rejection', () => {
    const p = pool(7);                                   // 5 seen, 2 left
    const served = planNextPage(p, [], [], null).nextPage.map((c) => c.title);
    const plan = planNextPage(p, served, [], null);
    expect(plan.nextPage).toHaveLength(2);
    expect(plan.exhausted).toBe(false);
    expect(plan.unseenRemaining).toBe(0);
    for (const t of served) expect(plan.nextPage.map((c) => c.title)).not.toContain(t);
  });

  it('reports exhausted when there is nothing left, and offers nothing', () => {
    const p = pool(5);
    const served = p.map((c) => c.title);
    const plan = planNextPage(p, served, [], null);
    expect(plan.nextPage).toEqual([]);
    expect(plan.exhausted).toBe(true);
  });

  it('counts what is still unseen behind the page it just built', () => {
    const p = pool(20);
    const plan = planNextPage(p, [], [], null);
    expect(plan.nextPage).toHaveLength(5);
    expect(plan.unseenRemaining).toBe(15);
  });
});

describe('planNextPage — the subject filter still applies', () => {
  it('will not fill a second page with something that is not a photograph of a place', () => {
    const p = [
      ...pool(5),
      f('Pheidole navigans casent0104526 label 1', 9),   // a museum ant-specimen plate
      f('Riverside Courthouse', 10),
    ];
    const served = p.slice(0, 5).map((c) => c.title);
    const next = planNextPage(p, served, [], null).nextPage.map((c) => c.title);
    expect(next).toEqual(['File:Riverside Courthouse']);
  });
});

describe('the statements this tool writes with', () => {
  const src = fs.readFileSync(new URL('./keep-looking.ts', import.meta.url), 'utf8');
  const mark = /const MARK_SQL = `([^`]*)`/.exec(src)?.[1] ?? '';

  /**
   * 🔴 GATED ON THE TEXT, BECAUSE A RESULT-SHAPED TEST CANNOT SEE A LOST GUARD. This is the
   * only statement here that writes a fact no tool in this repo can unwrite.
   */
  it('refuses the chosen title inside the statement, not only in the caller', () => {
    expect(mark).toContain('SELECT r.chosen_title FROM essentials.county_banner_review r');
    expect(mark).toContain('IS DISTINCT FROM');
  });

  it('never restamps a rejection that is already recorded', () => {
    expect(mark).toContain('c.passed_over_at IS NULL');
  });

  it('is scoped to one county and an explicit list', () => {
    expect(mark).toContain('c.geoid = $1');
    expect(mark).toContain('c.commons_title = ANY($2::text[])');
  });

  it('returns what it marked, so a silent write is impossible', () => {
    expect(mark).toContain('RETURNING c.commons_title');
  });

  it('reads the page the operator saw, not the archive behind it', () => {
    // The bound is interpolated, so the source holds the NAME; assert both halves.
    expect(/rank_position < \$\{SERVED_RANK_LIMIT\}/.test(src)).toBe(true);
    // 🔴 And that the name is the same number import-state.ts archives at. If these drift,
    // this tool would read archived evidence back onto the page as if it were an option.
    const importSrc = fs.readFileSync(new URL('./import-state.ts', import.meta.url), 'utf8');
    expect(importSrc).toContain(`export const ARCHIVED_RANK = ${SERVED_RANK_LIMIT}`);
    expect(SERVED_RANK_LIMIT).toBe(9000);
  });
});

/**
 * 🔴🔴 THE FINDING THAT ONLY LOOKING AT THE PICTURES COULD HAVE PRODUCED. Polk County's page
 * one offered `Legoland Florida 14`, which was rejected. Page two offered `Dragon's Den` — a
 * food stall inside the same theme park. Every diversity rule compared a candidate only
 * against its own page-mates, so across pages they were blind.
 *
 * 🔴 THE FIXTURE NAMES THE PARK SHOTS SO THEY SORT **FIRST**. An earlier version called them
 * "Theme Park …" against "Courthouse …", and rank order alone then kept them off the page —
 * the test passed without the rule under test doing anything at all. The control below is
 * what caught that: it could not reproduce the defect, because the fixture had hidden it.
 */
describe('planNextPage — different from what was REJECTED, not just from itself', () => {
  const at = (title: string, lat: number, lon: number, author = 'Someone'): CandidateFile => ({
    title: `File:${title}`, url: `https://upload.example/${title}`,
    width: 3200, height: 1000, licence: 'CC BY-SA 4.0', author, lat, lon,
  } as unknown as CandidateFile);

  // 'A…' and 'B…' sort ahead of 'C Courthouse …' on the title tiebreak, so these two are the
  // top of the rank order and reach the page unless something stops them.
  const gate = at('A Theme Park main gate', 28.350, -81.650, 'Park Photographer');
  const stall = at('B Theme Park food stall', 28.351, -81.651, 'Park Photographer');
  const elsewhere = Array.from({ length: 8 }, (_, i) =>
    at(`C Courthouse ${i}`, 28.0 + i * 0.4, -81.0 - i * 0.4, `Photographer ${i}`));

  it('does not offer a second photograph from the spot whose first was turned down', () => {
    const next = planNextPage([gate, stall, ...elsewhere], [gate.title], [], null)
      .nextPage.map((c) => c.title);
    expect(next).not.toContain(stall.title);
    expect(next).toHaveLength(PAGE_SIZE);
  });

  /**
   * 🔴 THE CONTROL, AND IT IS THE REASON THE TEST ABOVE MEANS ANYTHING. The same pool with
   * nothing rejected DOES put the stall on the page — the defect, reproduced. If this ever
   * stops reproducing, the test above has stopped testing the rule.
   */
  it('offers it when nothing has been rejected — the defect, reproduced', () => {
    const next = planNextPage([stall, ...elsewhere], [], [], null).nextPage.map((c) => c.title);
    expect(next).toContain(stall.title);
  });

  /** ⚠ It must not starve a county that has nowhere else to be. The relax ladder still runs. */
  it('still fills a full page when every photograph is in one place', () => {
    const oneTown = Array.from({ length: 12 }, (_, i) =>
      at(`Scene ${i}`, 28.35 + i * 0.0001, -81.65, `Photographer ${i}`));
    const plan = planNextPage(oneTown, [oneTown[0].title, oneTown[1].title], [], null);
    expect(plan.nextPage).toHaveLength(PAGE_SIZE);
  });
});
