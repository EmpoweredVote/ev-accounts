// OCR accuracy on seven real scans, against roll calls counted by eye from the page images (__fixtures__/ocr/
// handcount.json). Each __fixtures__/ocr/<date>.txt is what ocr.ts gave for that scan; ocr.test.ts shows the engine
// gives the pinned text again for the same bytes.
//
// What this pins, per file: how many roll calls OCR found against the hand count, how many pass every check, and
// whether the whole file reads clean (scanProblems). A file that reads clean is written; for those, every vote is
// compared with the votes read off the page images by hand. A file that does not read clean writes nothing.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { NameFile, TermSpan } from '../names.js';
import { parseCountyMinutes } from './minutes.js';
import { countyWrites, scanProblems } from './run.js';

const fx = (n: string) => new URL(`./__fixtures__/ocr/${n}`, import.meta.url);
const HAND = JSON.parse(readFileSync(fx('handcount.json'), 'utf8')) as { files: { date: string; rollCalls: number }[] };
const file = JSON.parse(readFileSync(new URL('../../../../data/local-record/monroe-county-in/names.json', import.meta.url), 'utf8')) as {
  city: string;
  members: { key: string; politicianId: string; variants: string[]; termStart: string; termEnd?: string | null }[];
};
const names: NameFile = { city: file.city, members: file.members.map((m) => ({ politicianId: m.politicianId, onboardId: null, variants: m.variants })) };
const terms: TermSpan[] = file.members.map((m) => ({ politicianId: m.politicianId, start: m.termStart, end: m.termEnd ?? null }));
const keyOf = Object.fromEntries(file.members.map((m) => [m.politicianId, m.key]));

function read(date: string) {
  const parse = parseCountyMinutes(readFileSync(fx(`${date}.txt`), 'utf8'));
  const scan = scanProblems(parse, date, names, terms);
  const causes: Record<string, number> = {};
  for (const p of scan.problems) causes[p.cause] = (causes[p.cause] ?? 0) + 1;
  return { found: parse.rollCalls.length, passing: countyWrites(parse, names, terms).writes.length, clean: scan.problems.length === 0, causes, writes: scan.writes };
}
/** One line per roll call written: item, tally, outcome, and every member who did not vote yea. */
const summary = (writes: ReturnType<typeof read>['writes']) =>
  writes.map((w) => {
    const other = w.votes.filter((v) => v.position !== 'yea').map((v) => `${keyOf[v.politicianId]}:${v.position}`).sort();
    return `${w.bill.number.replace(/^.* item /, '')} ${w.tally.yes}-${w.tally.no}-${w.tally.abstain} ${w.outcome}${other.length ? ' ' + other.join(' ') : ''}`;
  });

// Pinned from the OCR text beside each file (2026-12-11). `found` never exceeds the hand count.
const PINNED: Record<string, { found: number; passing: number; clean: boolean; causes: Record<string, number> }> = {
  // 11 by hand; the 8G roll call has a "Pass" vote, which the reader does not record, so it is unparsed.
  '2026-08-25': { found: 10, passing: 10, clean: false, causes: { unparsed: 1 } },
  '2026-08-11': { found: 11, passing: 11, clean: true, causes: {} },
  // The masthead reads "Liz Feit" (last letter lost), so no roll call can be matched to the seated council; 7A has
  // a "Pass" vote (unparsed).
  '2026-02-10': { found: 9, passing: 0, clean: false, causes: { roster_mismatch: 2, unparsed: 1, unknown_name: 9 } },
  '2026-02-24': { found: 18, passing: 18, clean: true, causes: {} },
  // The masthead reads "Peter lversen", so no roll call matches the seated council. 12 of 13 found; 12C ("Wiltz
  // Pass") is unparsed. 10A fails tally and bracket as the clerk printed it: "5-2 [Iversen; Wiltz]" over a roll that
  // lists Wiltz Yes (checked on the page image).
  '2025-10-14': { found: 12, passing: 0, clean: false, causes: { roster_mismatch: 1, unparsed: 2, unknown_name: 12, tally_mismatch: 1, bracket_mismatch: 1 } },
  '2025-08-26': { found: 0, passing: 0, clean: true, causes: {} },
  // Every roll call passes. The adjournment heading prints a struck-through 13 ("1314." in OCR), so the parser never
  // sees ADJOURNMENT and reads on into the Chamber exhibit (pages 9-16) and the signature page, whose lines look like
  // headings.
  '2025-01-14': { found: 6, passing: 6, clean: false, causes: { heading_unread: 5 } },
};

describe('OCR accuracy against hand counts', () => {
  for (const f of HAND.files) {
    it(`${f.date}: ${f.rollCalls} roll calls by hand`, () => {
      const r = read(f.date);
      expect(r.found).toBeLessThanOrEqual(f.rollCalls);
      expect({ found: r.found, passing: r.passing, clean: r.clean, causes: r.causes }).toEqual(PINNED[f.date]);
      // A file that is not clean writes nothing, however many of its roll calls pass on their own.
      if (!r.clean) expect(r.writes).toEqual([]);
    });
  }

  it('2026-02-24 reads clean, and every vote matches the page images', () => {
    const lines = summary(read('2026-02-24').writes);
    const hawkLeft = 'hawk:not_voting';
    expect(lines).toEqual([
      '6A 7-0-0 passed',
      '9A 6-1-0 passed hawk:nay',
      '9B 7-0-0 passed',
      '9C 7-0-0 passed',
      '9D 7-0-0 passed',
      '9E 6-1-0 passed hawk:nay',
      '9G 7-0-0 passed',
      '9I 7-0-0 passed',
      '9J 7-0-0 passed',
      `9L 6-0-0 passed ${hawkLeft}`,
      `9M 6-0-0 passed ${hawkLeft}`,
      `9O 6-0-0 passed ${hawkLeft}`,
      `9P 6-0-0 passed ${hawkLeft}`,
      `9Q 6-0-0 passed ${hawkLeft}`,
      `11A 6-0-0 passed ${hawkLeft}`,
      `11B 2-4-0 failed crossley:nay deckard:nay feitl:nay ${hawkLeft} henry:nay`,
      `11B 6-0-0 passed ${hawkLeft}`,
      `11B 6-0-0 passed ${hawkLeft}`,
    ]);
  });

  it('2026-08-11 reads clean, and every vote matches the page images (Hawk not present all meeting)', () => {
    expect(summary(read('2026-08-11').writes)).toEqual(
      ['7A', '7B', '7C', '7D', '7E', '8B', '8C', '8D', '8E', '8F', '8G'].map((i) => `${i} 6-0-0 passed hawk:absent`),
    );
  });

  it('control: one misread vote in a clean file fails a check, and then nothing of the file is written', () => {
    const text = readFileSync(fx('2026-02-24.txt'), 'utf8');
    // The 9A roll call: Hawk "No" read as "Yes". The tally and bracket still say 6-1 [Hawk].
    const at = text.indexOf('Hawk           No');
    expect(at).toBeGreaterThan(0);
    const tampered = text.slice(0, at) + 'Hawk           Yes' + text.slice(at + 'Hawk           No'.length);
    const s = scanProblems(parseCountyMinutes(tampered), '2026-02-24', names, terms);
    expect(s.problems.length).toBeGreaterThan(0);
    expect(s.writes).toEqual([]);
  });

  it('control: one misread name in a clean file fails a check, and then nothing of the file is written', () => {
    const text = readFileSync(fx('2026-08-11.txt'), 'utf8');
    const at = text.indexOf('Wiltz          Yes');
    expect(at).toBeGreaterThan(0);
    const tampered = text.slice(0, at) + 'Wiltx          Yes' + text.slice(at + 'Wiltz          Yes'.length);
    const s = scanProblems(parseCountyMinutes(tampered), '2026-08-11', names, terms);
    expect(s.problems.length).toBeGreaterThan(0);
    expect(s.writes).toEqual([]);
  });
});
