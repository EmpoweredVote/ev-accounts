// MCCSC minutes from BoardDocs (__fixtures__/minutes-*.html, downloaded 2026-12-12 with fetch-boarddocs.sh). Every
// expected count below was taken by reading the file (or grep over its text), not from the parser: see each case.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseBoardMinutes } from './minutes.js';

const fx = (f: string) => readFileSync(new URL(`./__fixtures__/${f}`, import.meta.url), 'utf8');
const SEVEN = ['Erin Cooperman', 'Ross Grimes', 'Ashley Pirani', 'Tiana Iruoje', 'April Hennessey', 'Aja Jester', 'Erin Wyatt'];

describe('parseBoardMinutes: 2026-10-27', () => {
  const m = parseBoardMinutes(fx('minutes-2026-10-27.html'));

  it('reads the header date (printed without a year) and the attendance line', () => {
    expect(m.headerDates).toEqual([{ text: 'October 27', month: 10, day: 27, year: null }]);
    expect(m.present).toEqual(SEVEN); // "Dr." dropped from Iruoje and Wyatt
    expect(m.absent).toEqual([]);
    expect(m.attendanceConflict).toBeNull();
  });

  it('finds the 8 votes the file prints, each a Yea of all 7, with its motion and result', () => {
    // Hand count: 8 "Motion by" / "Final Resolution" / "Yea:" triples, lines 11-41 of the text.
    expect(m.groups).toHaveLength(8);
    for (const g of m.groups) {
      expect(g.votes.map((v) => v.vote)).toEqual(Array(7).fill('yes'));
      expect(g.result).toEqual({ text: 'Motion Carries', outcome: 'passed' });
    }
    expect(m.groups.map((g) => `${g.motion?.mover} / ${g.motion?.seconder}`)).toEqual([
      'Ross Grimes / Ashley Pirani', 'Ross Grimes / Erin Wyatt', 'Ross Grimes / April Hennessey', 'Ross Grimes / Tiana Iruoje',
      'Ross Grimes / Ashley Pirani', 'Ross Grimes / Aja Jester', 'Ross Grimes / Tiana Iruoje', 'Ross Grimes / Tiana Iruoje',
    ]);
    expect(m.unparsed).toEqual([]);
  });

  it('keeps a typo as printed: "Aja Jeser" on the Personnel vote (grep: 1 Jeser, 9 Jester)', () => {
    expect(m.groups[2].votes.map((v) => v.nameAsPrinted)).toContain('Aja Jeser');
    expect(m.groups.flatMap((g) => g.votes).filter((v) => v.nameAsPrinted === 'Aja Jeser')).toHaveLength(1);
  });

  it('takes as context the lines since the previous vote', () => {
    expect(m.groups[1].context).toEqual(['Donations were approved as presented.']);
  });
});

describe('parseBoardMinutes: 2026-07-28 (executive session and meeting in one file, a Nay and Abstains)', () => {
  const m = parseBoardMinutes(fx('minutes-2026-07-28.html'));

  it('reads both attendance lines, which agree', () => {
    expect(m.present).toEqual(['Erin Cooperman', 'Ross Grimes', 'Ashley Pirani', 'April Hennessey', 'Aja Jester']);
    expect(m.absent).toEqual(['Tiana Iruoje', 'Erin Wyatt']);
    expect(m.attendanceConflict).toBeNull();
  });

  it('finds 7 votes, with Cooperman abstaining on the 4th and Hennessey Nay, Jester Abstain on the 7th', () => {
    // Hand count: 7 "Final Resolution" lines; "Abstained: Erin Cooperman"; "Nay: April Hennessey" / "Abstain: Aja Jester".
    expect(m.groups).toHaveLength(7);
    expect(m.groups[3].votes.filter((v) => v.vote !== 'yes')).toEqual([{ nameAsPrinted: 'Erin Cooperman', vote: 'abstain' }]);
    expect(m.groups[6].votes.filter((v) => v.vote !== 'yes')).toEqual([
      { nameAsPrinted: 'April Hennessey', vote: 'no' },
      { nameAsPrinted: 'Aja Jester', vote: 'abstain' },
    ]);
    expect(m.groups[6].votes.filter((v) => v.vote === 'yes').map((v) => v.nameAsPrinted)).toEqual(['Erin Cooperman', 'Ross Grimes', 'Ashley Pirani']);
  });

  it('keeps "Yea: Members present: Erin Cooperman, …" as printed (the checks refuse it, nothing is guessed)', () => {
    expect(m.groups[2].votes[0].nameAsPrinted).toBe('Members present: Erin Cooperman');
  });
});

describe('parseBoardMinutes: 2026-03-24 (a split motion, an abstention with a note, a vote retold as prose)', () => {
  const m = parseBoardMinutes(fx('minutes-2026-03-24.html'));

  it('finds the 11 name lines as 11 votes; the split part with no result line has none', () => {
    expect(m.groups).toHaveLength(11);
    expect(m.groups.map((g) => g.result?.outcome ?? null)).toEqual([
      'passed', 'passed', 'passed', 'passed', 'passed', 'passed', 'passed', 'passed', null, 'passed', 'passed',
    ]);
  });

  it('keeps the bracketed note with the abstention it explains', () => {
    const ab = m.groups[9].votes.filter((v) => v.vote === 'abstain');
    expect(ab).toHaveLength(1);
    expect(ab[0].nameAsPrinted).toBe('Ashley Pirani');
    expect(ab[0].note).toMatch(/^Board Secretary Pirani understands/);
    expect(m.groups[9].votes.filter((v) => v.vote === 'yes')).toHaveLength(6);
  });

  it('reports the prose vote instead of reading it', () => {
    expect(m.unparsed).toEqual([{ line: 36, text: 'The motion was seconded by Board Member April Hennessey. Motion carries 7-0' }]);
  });
});

describe('parseBoardMinutes: other shapes', () => {
  it('2026-01-06: "Motion by second by" names no mover', () => {
    const m = parseBoardMinutes(fx('minutes-2026-01-06.html'));
    const last = m.groups.at(-1)!;
    expect(last.motion?.sentence).toBe('Motion by second by');
    expect(last.motion?.mover).toBeNull();
  });

  it('2025-04-02: the cancelled meeting holds the minutes of 2025-04-10', () => {
    const m = parseBoardMinutes(fx('minutes-2025-04-02.html'));
    expect(m.headerDates.map((h) => h.text)).toContain('April 10, 2025');
  });

  it('two attendance lines that differ are a conflict, not the later one', () => {
    const html = '<p>Meeting of May 1, 2026</p><p>Members present: A B, C D</p><p>Members present: A B</p><p>Motion by A B, second by C D</p><p>Final Resolution: Motion Carries</p><p>Yea: A B</p>';
    expect(parseBoardMinutes(html).attendanceConflict).toMatch(/line 3 prints present A B/);
  });

  it('a result line printed just before the next vote\'s names is that vote\'s, not the one before', () => {
    const html = '<p>May 1, 2026</p><p>Members present: A B</p><p>Item one</p><p>Yea: A B</p><p>Final Resolution: Motion Fails</p><p>Yea: A B</p>';
    const m = parseBoardMinutes(html);
    expect(m.groups).toHaveLength(2);
    expect(m.groups[0].result).toBeNull();
    expect(m.groups[1].result).toEqual({ text: 'Motion Fails', outcome: 'failed' });
  });

  it('a result line after the names, followed by anything else, belongs to that vote', () => {
    const html = '<p>May 1, 2026</p><p>Members present: A B</p><p>Item one</p><p>Yea: A B</p><p>Final Resolution: Motion Carries</p><p>Item two</p>';
    expect(parseBoardMinutes(html).groups[0].result?.outcome).toBe('passed');
  });
});
