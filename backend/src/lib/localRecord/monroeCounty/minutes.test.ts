import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseCountyMinutes, stripRunningHeaders } from './minutes.js';

const load = (name: string): string =>
  readFileSync(new URL(`./__fixtures__/${name}.txt`, import.meta.url), 'utf8');

const MASTHEAD = [
  { fullName: 'Jennifer Crossley', surname: 'Crossley', title: 'President' },
  { fullName: 'Peter Iversen', surname: 'Iversen', title: 'President Pro Tempore' },
  { fullName: 'Trent Deckard', surname: 'Deckard', title: null },
  { fullName: 'Liz Feitl', surname: 'Feitl', title: null },
  { fullName: 'Marty Hawk', surname: 'Hawk', title: null },
  { fullName: 'David G. Henry', surname: 'Henry', title: null },
  { fullName: 'Kate Wiltz', surname: 'Wiltz', title: null },
];

describe('stripRunningHeaders', () => {
  it('removes the three-line running header and the form feeds, keeping original line numbers', () => {
    const lines = stripRunningHeaders(load('2026-07-14'));
    expect(lines.some((l) => /County Council Meeting Summary Minutes/.test(l.text))).toBe(false);
    expect(lines.some((l) => /^\s*Page \d+\s*$/.test(l.text))).toBe(false);
    expect(lines.some((l) => l.text.includes('\f'))).toBe(false);
    // Iversen (line 53) is now followed directly by Wiltz (line 57).
    const i = lines.findIndex((l) => l.line === 53);
    expect(lines[i + 1]).toEqual({ line: 57, text: 'Wiltz         Yes' });
  });

  it('leaves a header line that is not followed by a date and a page number', () => {
    const text = 'a\n          County Council Meeting Summary Minutes\nb\n';
    expect(stripRunningHeaders(text).map((l) => l.text)).toContain('          County Council Meeting Summary Minutes');
  });
});

describe('parseCountyMinutes 2026-07-14', () => {
  const p = parseCountyMinutes(load('2026-07-14'));

  it('reads the date, the seven-member masthead and the attendance block', () => {
    expect(p.meetingDate).toBe('2026-07-14');
    expect(p.masthead).toEqual(MASTHEAD);
    expect(p.attendance).toHaveLength(7);
    expect(p.attendance[0]).toEqual({ nameAsPrinted: 'Jennifer Crossley', mode: 'in_person' });
    expect(p.attendance[6]).toEqual({ nameAsPrinted: 'Peter Iversen', mode: 'virtual' });
  });

  it('finds all 13 roll calls (counted by hand: lines 46,111,122,151,199,233,273,306,336,365,406,441,524)', () => {
    expect(p.rollCalls.map((r) => r.line)).toEqual([46, 111, 122, 151, 199, 233, 273, 306, 336, 365, 406, 441, 524]);
    expect(p.rollCalls.map((r) => r.index)).toEqual(p.rollCalls.map((_, i) => i));
    expect(p.voiceVotes).toEqual([]);
    expect(p.unparsed).toEqual([]);
    expect(p.notes).toEqual([]);
  });

  it('reads every roll call with seven member lines', () => {
    for (const r of p.rollCalls) expect(r.votes).toHaveLength(7);
  });

  it('reads the roll call split across the page-1 break, with Wiltz after the running header', () => {
    const r = p.rollCalls[0];
    expect(r.agendaItem).toBe('3');
    expect(r.agendaHeading).toBe('ADOPTION OF AGENDA');
    expect(r.votes.map((v) => v.nameAsPrinted)).toEqual([
      'Crossley', 'Deckard', 'Feitl', 'Henry', 'Hawk', 'Iversen', 'Wiltz',
    ]);
    expect(r.votes.every((v) => v.vote === 'yes')).toBe(true);
    expect(r.result).toEqual({
      outcome: 'passed',
      tally: { yes: 7, no: 0, abstain: 0 },
      passCount: null,
      label: 'Unanimous',
      bracketNames: null,
      bracketLabels: null,
      verbatim: 'Motion Passed; 7-0; Unanimous',
    });
    expect(r.verbatim).not.toMatch(/Page 1/);
    expect(r.verbatim.split('\n')).toHaveLength(10);
    expect(r.motion).toEqual({
      sentence:
        'Feitl moved to table items 8H and 8I, the Auditor’s additional appropriation and de-appropriation requests, indefinitely. Deckard seconded.',
      mover: 'Feitl',
      seconder: 'Deckard',
    });
  });

  it('item 6A: Hawk votes No and is the bracketed dissenter; two open motions make it ambiguous', () => {
    const r = p.rollCalls[1];
    expect(r.agendaItem).toBe('6A');
    expect(r.requestedItem).toBe('6A');
    expect(r.agendaHeading).toBe('HEALTH DEPARTMENT, Lori Kelley');
    expect(r.votes.find((v) => v.nameAsPrinted === 'Hawk')).toEqual({ nameAsPrinted: 'Hawk', vote: 'no', printed: 'No' });
    expect(r.result.tally).toEqual({ yes: 6, no: 1, abstain: 0 });
    expect(r.result.label).toBe('Majority');
    expect(r.result.bracketNames).toEqual(['Hawk']);
    // Feitl's consent motion and Hawk's motion to split are both open: the reader must not pretend to know.
    expect(r.motionsBefore).toBe(2);
    expect(r.motion?.mover).toBe('Hawk');
  });

  it('"vote on item 6B" names 6B even though the motion was printed after both headings; 8D is the second 6-1', () => {
    expect(p.rollCalls[2].requestedItem).toBe('6B');
    expect(p.rollCalls[2].agendaHeading).toBe('APPROVAL OF SUMMARY MINUTES AS PRESENTED');
    expect(p.rollCalls.map((r) => r.agendaItem)).toEqual([
      '3', '6A', '6B', '7A', '7B', '8A', '8B', '8C', '8D', '8E', '8F', '8G', '8J',
    ]);
    const sixOne = p.rollCalls.filter((r) => r.result.tally.no === 1).map((r) => r.agendaItem);
    expect(sixOne).toEqual(['6A', '8D']);
  });

  it('records mover and seconder for a plain item', () => {
    const r = p.rollCalls.find((x) => x.agendaItem === '8A')!;
    expect(r.motion?.mover).toBe('Feitl');
    expect(r.motion?.seconder).toBe('Wiltz');
    expect(r.motion?.sentence).toMatch(/^Feitl moved to approve Resolution 2026-23B, Part 2 Approval/);
    expect(r.motionsBefore).toBe(1);
  });
});

describe('parseCountyMinutes 2026-07-28', () => {
  const p = parseCountyMinutes(load('2026-07-28'));

  it('finds 17 roll calls and 5 voice votes (counted by hand), nothing unparsed', () => {
    expect(p.meetingDate).toBe('2026-07-28');
    expect(p.masthead).toEqual(MASTHEAD);
    expect(p.attendance.every((a) => a.mode === 'in_person')).toBe(true);
    expect(p.attendance).toHaveLength(7);
    expect(p.rollCalls).toHaveLength(17);
    expect(p.voiceVotes).toHaveLength(5);
    expect(p.unparsed).toEqual([]);
  });

  it('item letters follow the page-break headings (7B, 7G, 8F, 8L sit right after a form feed)', () => {
    expect(p.rollCalls.map((r) => r.agendaItem)).toEqual([
      '7A', '7B', '7C', '7D', '7G', '8A', '8B', '8C', '8D', '8E', '8F', '8G', '8H', '8I', '8L', '8M', '8N',
    ]);
  });

  it('reads the abstention: 6-0-1 with Henry bracketed', () => {
    const r = p.rollCalls.find((x) => x.agendaItem === '8M')!;
    expect(r.votes.find((v) => v.nameAsPrinted === 'Henry')?.vote).toBe('abstain');
    expect(r.result.tally).toEqual({ yes: 6, no: 0, abstain: 1 });
    expect(r.result.bracketNames).toEqual(['Henry']);
    expect(r.result.label).toBe('Majority');
  });

  it('reads the departure note and attaches it to the 6-member roll call that follows', () => {
    // Line 400 omits "at" ("Feitl returned to the meeting 6:42 PM."); missing it would leave Feitl "departed" at 8B.
    expect(p.notes.map((n) => [n.kind, n.surname, n.time])).toEqual([
      ['left', 'Wiltz', '6:31 PM'],
      ['returned', 'Wiltz', '6:32 PM'],
      ['left', 'Feitl', '6:38 PM'],
      ['returned', 'Feitl', '6:42 PM'],
      ['left', 'Deckard', '6:52 PM'],
      ['returned', 'Deckard', '6:54 PM'],
      ['left', 'Hawk', '7:57 PM'],
      ['left', 'Iversen', '9:33 PM'],
      ['returned', 'Iversen', '9:34 PM'],
    ]);
    const n = p.rollCalls.find((x) => x.agendaItem === '8N')!;
    expect(n.votes).toHaveLength(6);
    expect(n.departedBefore).toEqual(['Hawk']);
    expect(p.rollCalls.find((x) => x.agendaItem === '8M')!.departedBefore).toEqual([]);
  });

  it('the voice vote on the 8L amendment takes the amendment; the roll call takes the main motion', () => {
    const v = p.voiceVotes.find((x) => x.agendaItem === '8L')!;
    expect(v.motion?.sentence).toMatch(/^Iversen moved to amend the requested appropriation/);
    const r = p.rollCalls.find((x) => x.agendaItem === '8L')!;
    expect(r.motion?.sentence).toMatch(/^Iversen moved to approve the Board of Commissioners’ request in Fund 1000-0068/);
    expect(r.result.bracketNames).toEqual(['Henry']);
  });

  it('keeps the voice vote 6-1 [Hawk] on 7F as a voice vote, not a roll call', () => {
    const v = p.voiceVotes.find((x) => x.agendaItem === '7F')!;
    expect(v.result.tally).toEqual({ yes: 6, no: 1, abstain: 0 });
    expect(v.result.bracketNames).toEqual(['Hawk']);
    expect(p.rollCalls.some((r) => r.agendaItem === '7F')).toBe(false);
  });

  it('flags "Second reading required" on 7D, 8H and 8I (8I\'s is printed after a page break)', () => {
    expect(p.rollCalls.filter((r) => r.secondReadingRequired).map((r) => r.agendaItem)).toEqual(['7D', '8H', '8I']);
  });
});

describe('parseCountyMinutes strictness', () => {
  const base = load('2026-07-14');

  it('sends a roll call with an unreadable member line to unparsed and records no roll call for it', () => {
    const bad = base.replace('Hawk             No\nIversen          Yes\nWiltz            Yes\nMotion Passed; 6-1; Majority [Hawk]\n\nCrossley asked for a roll call vote on item 6B.', 'Hawk             Nay\nIversen          Yes\nWiltz            Yes\nMotion Passed; 6-1; Majority [Hawk]\n\nCrossley asked for a roll call vote on item 6B.');
    expect(bad).not.toBe(base);
    const p = parseCountyMinutes(bad);
    expect(p.rollCalls).toHaveLength(12);
    expect(p.unparsed).toHaveLength(1);
    expect(p.unparsed[0]).toMatch(/Hawk {13}Nay/);
  });

  it('sends a result line it cannot read to unparsed', () => {
    const bad = base.replace('Motion Passed; 6-1; Majority [Hawk]\n\nCrossley asked for a roll call vote on item 6B.', 'Motion Passed by six; Majority [Hawk]\n\nCrossley asked for a roll call vote on item 6B.');
    expect(bad).not.toBe(base);
    const p = parseCountyMinutes(bad);
    expect(p.rollCalls).toHaveLength(12);
    expect(p.unparsed).toHaveLength(1);
  });

  it('a departure sentence in an unknown shape is unparsed, not ignored', () => {
    const t28 = load('2026-07-28');
    const bad = t28.replace('Hawk left the meeting at 7:57 PM.', 'Hawk departed the meeting early, at 7:57 PM.');
    expect(bad).not.toBe(t28);
    // "departed" is in no verb list. The line starts with a member's surname and holds "meeting" and a clock time, so
    // it is unparsed rather than prose. (A shape that escapes both is still caught by the member-count check: see
    // check.test.ts "departure note removed".)
    expect(parseCountyMinutes(bad).notes.map((n) => n.surname)).not.toContain('Hawk');
    expect(parseCountyMinutes(bad).unparsed).toEqual(['Hawk departed the meeting early, at 7:57 PM.']);
    const odd = t28.replace('Hawk left the meeting at 7:57 PM.', 'Hawk left the meeting shortly before 8 PM.');
    expect(odd).not.toBe(t28);
    expect(parseCountyMinutes(odd).unparsed).toEqual(['Hawk left the meeting shortly before 8 PM.']);
  });

  it('a lone result line with no vote request is unparsed, not dropped', () => {
    const bad = base.replace('Public comment:     Jamie Ford', 'Motion Failed; 3-4; Majority [Crossley, Deckard, Feitl]');
    expect(bad).not.toBe(base);
    const p = parseCountyMinutes(bad);
    expect(p.rollCalls).toHaveLength(13);
    expect(p.unparsed).toEqual(['Motion Failed; 3-4; Majority [Crossley, Deckard, Feitl]']);
  });
});

describe('parseCountyMinutes 2026-05-12 (title without "SUMMARY", members not present, "joined")', () => {
  const p = parseCountyMinutes(load('2026-05-12'));

  it('reads the "COUNTY COUNCIL MEETING MINUTES" title and its date', () => {
    expect(p.meetingDate).toBe('2026-05-12');
    expect(p.masthead).toEqual(MASTHEAD);
  });

  it('reads "Not Present" lines, with or without the leading "*", as not present', () => {
    expect(p.attendance).toEqual([
      { nameAsPrinted: 'Peter Iversen', mode: 'in_person' },
      { nameAsPrinted: 'Liz Feitl', mode: 'in_person' },
      { nameAsPrinted: 'David Henry', mode: 'in_person' },
      { nameAsPrinted: 'Kate Wiltz', mode: 'in_person' },
      { nameAsPrinted: 'Jennifer Crossley', mode: 'not_present' },
      { nameAsPrinted: 'Trent Deckard', mode: 'not_present' },
      { nameAsPrinted: 'Marty Hawk', mode: 'not_present' },
    ]);
  });

  it('finds the 10 roll calls and 1 voice vote counted by hand; nothing unparsed', () => {
    expect(p.rollCalls.map((r) => r.line)).toEqual([80, 110, 141, 172, 209, 243, 280, 314, 350, 420]);
    expect(p.voiceVotes).toHaveLength(1);
    expect(p.unparsed).toEqual([]);
  });

  it('reads "*Hawk joined the meeting" and a "returned" line with no final period', () => {
    expect(p.notes.map((n) => [n.kind, n.surname, n.time])).toEqual([
      ['joined', 'Hawk', '5:03 PM'],
      ['left', 'Henry', '5:40 PM'],
      ['returned', 'Henry', '5:41 PM'],
      ['joined', 'Crossley', '6:23 PM'],
      ['left', 'Iversen', '8:41 PM'],
      ['returned', 'Iversen', '8:44 PM'],
    ]);
  });

  it('a member not present at the start is out of the room until the note that they joined', () => {
    expect(p.rollCalls[0].departedBefore.sort()).toEqual(['Crossley', 'Deckard']);
    expect(p.rollCalls[0].votes).toHaveLength(5);
    const last = p.rollCalls.at(-1)!;
    expect(last.departedBefore).toEqual(['Deckard']);
    expect(last.votes.map((v) => v.nameAsPrinted)).toContain('Crossley');
  });
});

describe('parseCountyMinutes 2026-05-26 and 2026-06-23', () => {
  it('05-26: 11 roll calls, 2 voice votes; Henry joined virtually', () => {
    const p = parseCountyMinutes(load('2026-05-26'));
    expect(p.meetingDate).toBe('2026-05-26');
    expect(p.rollCalls).toHaveLength(11);
    expect(p.voiceVotes).toHaveLength(2);
    expect(p.unparsed).toEqual([]);
    expect(p.notes[0]).toMatchObject({ kind: 'joined', surname: 'Henry', time: '5:04 PM' });
  });

  it('06-23: 23 roll calls; "left the meetings at 6:58 pm." is read, not dropped (17 notes in the text)', () => {
    const p = parseCountyMinutes(load('2026-06-23'));
    expect(p.rollCalls).toHaveLength(23);
    expect(p.voiceVotes).toHaveLength(2);
    expect(p.unparsed).toEqual([]);
    expect(p.notes).toHaveLength(17);
    expect(p.notes[0]).toMatchObject({ kind: 'left', surname: 'Crossley', time: '6:58 PM' });
  });

  it('a departure sentence with "meetings" in an unknown shape is unparsed, not prose', () => {
    const t = load('2026-06-23');
    const odd = t.replace('Crossley left the meetings at 6:58 pm.', 'Crossley left the meetings briefly.');
    expect(odd).not.toBe(t);
    expect(parseCountyMinutes(odd).unparsed).toEqual(['Crossley left the meetings briefly.']);
  });
});

describe('parseCountyMinutes 2026-05-26 notes and voice votes', () => {
  const t = load('2026-05-26');
  const p = parseCountyMinutes(t);

  it('reads "Henry Left the meeting" (capital L, no period) and "Hawk leaves the meeting"', () => {
    expect(p.notes.map((n) => [n.kind, n.surname, n.time])).toEqual([
      ['joined', 'Henry', '5:04 PM'],
      ['left', 'Henry', '8:14 PM'],
      ['left', 'Hawk', '8:29 PM'],
    ]);
  });

  it('reads "asked for a Voice Vote to adopt the agenda as presented." with its result on the next line', () => {
    expect(p.voiceVotes.map((v) => [v.agendaItem, v.result.verbatim])).toContainEqual(['3', 'Motion passed; 6-0; Unanimous']);
  });

  it('a sentence naming a member, "meeting" and a clock time, in no known shape, is unparsed', () => {
    const odd = t.replace('Hawk leaves the meeting at 8:29 PM.', 'Hawk stepped out of the meeting at 8:29 PM.');
    expect(odd).not.toBe(t);
    expect(parseCountyMinutes(odd).unparsed).toEqual(['Hawk stepped out of the meeting at 8:29 PM.']);
  });
});

describe('parseCountyMinutes 2025 layouts (signed, digital)', () => {
  it('02-11: reads the "SUMMARY MIINUTES" title, "--" attendance and "joined virtually" with no "the meeting"', () => {
    const p = parseCountyMinutes(load('2025-02-11'));
    expect(p.meetingDate).toBe('2025-02-11');
    expect(p.masthead).toEqual(MASTHEAD);
    expect(p.attendance).toHaveLength(7);
    expect(p.attendance.at(-1)).toEqual({ nameAsPrinted: 'Marty Hawk', mode: 'not_present' });
    expect(p.attendance.slice(0, 6).every((a) => a.mode === 'in_person')).toBe(true);
    expect(p.notes.map((n) => [n.kind, n.surname, n.time])).toEqual([
      ['joined', 'Hawk', '5:57 PM'],
      ['left', 'Iversen', '6:41 PM'],
      ['returned', 'Iversen', '6:43 PM'],
      ['left', 'Henry', '6:45 PM'],
      ['returned', 'Henry', '6:47 PM'],
    ]);
    // Line 198 asks "for a roll call vote to table item."
    expect(p.rollCalls.map((r) => r.line)).toEqual([153, 176, 198, 219, 243, 262, 314, 356, 381, 410, 542, 584, 612, 645, 689]);
    expect(p.unparsed).toEqual([]);
  });

  it('04-08: "Majority [Hawk] [Henry]" prints the No and the abstention in two brackets; both are read', () => {
    const p = parseCountyMinutes(load('2025-04-08'));
    expect(p.rollCalls).toHaveLength(7);
    expect(p.unparsed).toEqual([]);
    const r = p.rollCalls.find((x) => x.result.tally.abstain === 1)!;
    expect(r.result.verbatim).toBe('Motion Passed; 5-1-1; Majority [Hawk] [Henry]');
    expect(r.result.bracketNames).toEqual(['Hawk', 'Henry']);
  });

  it('04-22: 13 roll calls; "*Hawk left the meeting" with a "*" is a note', () => {
    const p = parseCountyMinutes(load('2025-04-22'));
    expect(p.rollCalls).toHaveLength(13);
    expect(p.unparsed).toEqual([]);
    expect(p.notes.map((n) => [n.kind, n.surname])).toEqual([
      ['joined', 'Hawk'], ['left', 'Hawk'], ['joined', 'Hawk'], ['left', 'Hawk'],
    ]);
  });
});

describe('parseCountyMinutes: a masthead seat printed "Vacant" (2025-01-14 prints one; that file is a scan)', () => {
  // The only real "Vacant" masthead is a scan, so this takes the 2025-02-11 text and prints Feitl's line as "Vacant".
  const original = load('2025-02-11');
  const vacant = original.replace(/(100 W Kirkwood Avenue {10,})Liz Feitl/, '$1Vacant');

  it('the tamper applied: one masthead line changed', () => {
    expect(vacant).not.toBe(original);
    expect(vacant.split('\n')[3]).toMatch(/ Vacant$/);
  });

  it('is an empty seat: not a member, counted in vacantSeats, and not an unparsed line', () => {
    const p = parseCountyMinutes(vacant);
    expect(p.masthead.map((m) => m.surname)).toEqual(['Crossley', 'Iversen', 'Deckard', 'Hawk', 'Henry', 'Wiltz']);
    expect(p.vacantSeats).toBe(1);
    expect(p.unparsed.filter((u) => u.startsWith('masthead:'))).toEqual([]);
  });

  it('a full masthead has no vacant seat', () => {
    expect(parseCountyMinutes(original).vacantSeats).toBe(0);
  });
});
