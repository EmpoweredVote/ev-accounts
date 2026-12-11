// OCR accuracy on seven real scans, against roll calls counted by eye from the page images (__fixtures__/ocr/
// handcount.json). Each __fixtures__/ocr/<date>.txt is what ocr.ts gave for that scan; ocr.test.ts shows the engine
// gives the pinned text again for the same bytes.
//
// What this pins, per file: how many roll calls OCR found against the hand count, which roll calls are written and
// which are refused (and why), what stops the whole file, and what is left near no roll call (run.ts scanRead, with
// member names matched against the seated council, ocrNames.ts). For every file that writes, each written vote is
// compared with the votes read off the page images by hand (2026-12-11; 08-25, 02-10 and 10-14 re-checked page by
// page after per-roll-call writing, PR #2195).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { NameFile, TermSpan } from '../names.js';
import { parseScan, scanRead } from './run.js';

const fx = (n: string) => new URL(`./__fixtures__/ocr/${n}`, import.meta.url);
const HAND = JSON.parse(readFileSync(fx('handcount.json'), 'utf8')) as { files: { date: string; rollCalls: number }[] };
const file = JSON.parse(readFileSync(new URL('../../../../data/local-record/monroe-county-in/names.json', import.meta.url), 'utf8')) as {
  city: string;
  members: { key: string; politicianId: string; variants: string[]; termStart: string; termEnd?: string | null }[];
};
const names: NameFile = { city: file.city, members: file.members.map((m) => ({ politicianId: m.politicianId, onboardId: null, variants: m.variants })) };
const terms: TermSpan[] = file.members.map((m) => ({ politicianId: m.politicianId, start: m.termStart, end: m.termEnd ?? null }));
const keyOf = Object.fromEntries(file.members.map((m) => [m.politicianId, m.key]));

const tally = (ps: { cause: string }[]) => ps.reduce<Record<string, number>>((a, p) => ({ ...a, [p.cause]: (a[p.cause] ?? 0) + 1 }), {});
function read(date: string, text = readFileSync(fx(`${date}.txt`), 'utf8')) {
  const { parse, reads } = parseScan(text, date, names, terms);
  const r = scanRead(parse, date, names, terms);
  return {
    found: parse.rollCalls.length,
    written: r.writes.length,
    file: tally(r.fileProblems),
    refused: Object.fromEntries(r.refused.map((x) => [x.id.replace(/^monroe-county-\d{4}-\d\d-\d\d-item-/, ''), tally(x.problems)])),
    leftovers: tally(r.leftovers),
    writes: r.writes,
    reads,
  };
}
/** One line per roll call written: item, tally, outcome, and every member who did not vote yea. */
const summary = (writes: ReturnType<typeof read>['writes']) =>
  writes.map((w) => {
    const other = w.votes.filter((v) => v.position !== 'yea').map((v) => `${keyOf[v.politicianId]}:${v.position}`).sort();
    return `${w.bill.number.replace(/^.* item /, '')} ${w.tally.yes}-${w.tally.no}-${w.tally.abstain} ${w.outcome}${other.length ? ' ' + other.join(' ') : ''}`;
  });

// Pinned from the OCR text beside each file (2026-12-11). `found` never exceeds the hand count.
const PINNED: Record<string, { found: number; written: number; file: Record<string, number>; refused: Record<string, Record<string, number>>; leftovers: Record<string, number> }> = {
  // 11 by hand, 11 written. 8G prints "4-0-2-1 [Hawk - Pass; ...]": the fourth number counts the Pass, so Hawk is
  // written as not voting (before PR #2195's ruling the 4-number line was unparsed and the whole file refused).
  '2026-08-25': { found: 11, written: 11, file: {}, refused: {}, leftovers: {} },
  '2026-08-11': { found: 11, written: 11, file: {}, refused: {}, leftovers: {} },
  // The masthead reads "Liz Feit"; closed-list matching reads it as Liz Feitl (one edit). 7A prints "4-1-1 [Hawk-Pass;
  // Wiltz-No]": the Pass sits in the abstain count, so 7A is refused (checked on the page image).
  '2026-02-10': { found: 10, written: 9, file: {}, refused: { '7a-roll-call-01': { tally_mismatch: 1, pass_not_counted: 1 } }, leftovers: {} },
  '2026-02-24': { found: 18, written: 18, file: {}, refused: {}, leftovers: {} },
  // 13 of 13 found ("Peter lversen" and "Liz Feit]" read by the closed list). Four refused, each checked on the page
  // image: 10A as the clerk printed it ("5-2 [Iversen; Wiltz]" over a roll listing Wiltz Yes); 11B lists six names
  // after "Feitl returned"; 12C "Wiltz Pass" under "5-0-1 [Wiltz]"; 12E (taken at 7:08 PM, moved by an agenda motion)
  // is printed after Hawk left at 9:16 PM and lists Hawk, so in page order the roll holds a member out of the room.
  '2025-10-14': {
    found: 13, written: 9, file: {}, leftovers: {},
    refused: {
      '10a-roll-call-01': { tally_mismatch: 1, bracket_mismatch: 1 },
      '11b-roll-call-01': { member_count_mismatch: 1 },
      '12c-roll-call-01': { tally_mismatch: 1, pass_not_counted: 1 },
      '12e-roll-call-01': { member_count_mismatch: 1 },
    },
  },
  '2025-08-26': { found: 0, written: 0, file: {}, refused: {}, leftovers: {} },
  // Every roll call is written. The adjournment heading prints a struck-through 13 ("1314." in OCR), so the parser
  // reads on into the Chamber exhibit and the signature page, whose lines look like headings: five heading-shaped lines,
  // all after the last roll call's heading span, recorded and holding nothing back.
  '2025-01-14': { found: 6, written: 6, file: {}, refused: {}, leftovers: { heading_unread: 5 } },
};

describe('OCR accuracy against hand counts', () => {
  for (const f of HAND.files) {
    it(`${f.date}: ${f.rollCalls} roll calls by hand`, () => {
      const r = read(f.date);
      expect(r.found).toBeLessThanOrEqual(f.rollCalls);
      expect({ found: r.found, written: r.written, file: r.file, refused: r.refused, leftovers: r.leftovers }).toEqual(PINNED[f.date]);
      expect(r.written + Object.keys(r.refused).length).toBe(r.found);
    });
  }

  it('2026-02-24: every vote matches the page images', () => {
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

  it('2026-08-11: every vote matches the page images (Hawk not present all meeting)', () => {
    expect(summary(read('2026-08-11').writes)).toEqual(
      ['7A', '7B', '7C', '7D', '7E', '8B', '8C', '8D', '8E', '8F', '8G'].map((i) => `${i} 6-0-0 passed hawk:absent`),
    );
  });

  it('2026-08-25: every vote matches the page images, Hawk\'s Pass on 8G written as not voting', () => {
    const left = 'deckard:not_voting hawk:not_voting'; // "Hawk and Deckard left the meeting during the recess"
    expect(summary(read('2026-08-25').writes)).toEqual([
      '7A 7-0-0 passed', '7B 7-0-0 passed', '7C 7-0-0 passed', '8B 7-0-0 passed', '8C 7-0-0 passed', '8D 7-0-0 passed',
      '8F 7-0-0 passed', '8G 4-0-2 passed hawk:not_voting henry:present wiltz:present',
      `9B 5-0-0 passed ${left}`, `9D 5-0-0 passed ${left}`, `9E 5-0-0 passed ${left}`,
    ]);
  });

  it('2026-02-10: every vote written matches the page images (Iversen not present all meeting)', () => {
    const iv = 'iversen:absent';
    expect(summary(read('2026-02-10').writes)).toEqual([
      `7B 6-0-0 passed ${iv}`, `7C 5-1-0 passed hawk:nay ${iv}`, `7D 5-1-0 passed hawk:nay ${iv}`, `8A 6-0-0 passed ${iv}`,
      `8A 6-0-0 passed ${iv}`, `8B 5-0-0 passed henry:not_voting ${iv}`, `9A 5-0-1 passed henry:present ${iv}`,
      `9C 6-0-0 passed ${iv}`, `9D 6-0-0 passed ${iv}`,
    ]);
  });

  it('2025-10-14: every vote written matches the page images (9A and 9B file under 9: the clerk indented the letters)', () => {
    expect(summary(read('2025-10-14').writes)).toEqual([
      '6 7-0-0 passed', '7 7-0-0 passed', '8 6-1-0 passed hawk:nay', '9 6-1-0 passed hawk:nay', '9 6-1-0 passed hawk:nay',
      '11A 6-1-0 passed iversen:nay', '11A 6-1-0 passed iversen:nay', '12B 6-0-0 passed wiltz:not_voting', '12D 6-0-0 passed hawk:not_voting',
    ]);
  });

  it('control: one misread vote fails that roll call\'s checks: it alone is refused, never written as read', () => {
    const text = readFileSync(fx('2026-02-24.txt'), 'utf8');
    // The 9A roll call: Hawk "No" read as "Yes". The tally and bracket still say 6-1 [Hawk].
    const at = text.indexOf('Hawk           No');
    expect(at).toBeGreaterThan(0);
    const r = read('2026-02-24', text.slice(0, at) + 'Hawk           Yes' + text.slice(at + 'Hawk           No'.length));
    expect(r.refused).toEqual({ '9a-roll-call-01': { tally_mismatch: 1, bracket_mismatch: 1 } });
    expect(r.written).toBe(17);
    expect(summary(r.writes).some((l) => l.startsWith('9A '))).toBe(false);
  });

  it('control: a misread name two edits from every member is refused, and so is its roll call; one edit away is read', () => {
    const text = readFileSync(fx('2026-08-11.txt'), 'utf8');
    const at = text.indexOf('Wiltz          Yes');
    expect(at).toBeGreaterThan(0);
    const swap = (to: string) => text.slice(0, at) + to + text.slice(at + 'Wiltz          Yes'.length);
    const two = read('2026-08-11', swap('Wixtx          Yes'));
    expect(two.reads.find((x) => x.printed === 'Wixtx')).toMatchObject({ read: null, refused: 'none' });
    expect(two.refused).toEqual({ '7a-roll-call-01': { unknown_name: 1 } });
    expect(two.written).toBe(10);
    const one = read('2026-08-11', swap('Wiltx          Yes'));
    expect(one.reads.find((x) => x.printed === 'Wiltx')).toMatchObject({ read: 'Wiltz', distance: 1 });
    expect(one.written).toBe(11);
  });
});
