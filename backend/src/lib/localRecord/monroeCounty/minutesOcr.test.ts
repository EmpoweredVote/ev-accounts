// Parser rules added for scanned minutes read by OCR (and printed shapes first met in the scans). Each rule has a
// control that changes one thing in the input and shows the result changing, so no rule passes vacuously.
//
// The base document is a short minutes text in the layout the OCR step produces (masthead in the right column,
// headings at column 0, word gaps kept as runs of spaces). Every shape below was seen in a real scan; the scan and
// page are named at each test.
import { describe, expect, it } from 'vitest';
import { checkRollCall } from './check.js';
import { agendaOrderProblems, parseCountyMinutes, parseResultLine } from './minutes.js';
import { closedListMatcher } from './ocrNames.js';

const pad = (s: string) => ' '.repeat(80) + s;
const MASTHEAD = ['Jennifer Crossley, President', 'Peter Iversen, President Pro Tempore', 'Trent Deckard', 'Liz Feitl', 'Marty Hawk', 'David G. Henry', 'Kate Wiltz'].map(pad);
const roll = (votes: [string, string][], result: string, request = 'Crossley asked for a roll call vote.') =>
  [request, 'Shell called the Roll.', ...votes.map(([n, v]) => `${n.padEnd(15)}${v}`), result];
const ALL_YES: [string, string][] = ['Deckard', 'Crossley', 'Feitl', 'Hawk', 'Henry', 'Iversen', 'Wiltz'].map((n) => [n, 'Yes']);

/** A minutes document: title block, members, then `body` lines. */
function doc(body: string[], opts: { title?: string; date?: string } = {}): string {
  return [
    ...MASTHEAD,
    '',
    `                     ${opts.title ?? 'COUNTY     COUNCIL    MEETING     SUMMARY      MINUTES'}`,
    `                           ${opts.date ?? 'Tuesday,   August   25th,  2026,  at 5:00  PM'}`,
    '',
    'Members',
    ...['Jennifer Crossley', 'Peter Iversen', 'Trent Deckard', 'Liz Feitl', 'Marty Hawk', 'David Henry', 'Kate Wiltz'].map((n) => `In Person -- ${n}`),
    '',
    ...body,
    '',
  ].join('\n');
}
const BODY = [
  '1.     CALL TO  ORDER  - 5:04 PM',
  '',
  '2.     COUNTY  COUNCIL  - 5:10 PM',
  '',
  'Iversen moved  to approve the request. Deckard seconded.',
  '',
  ...roll(ALL_YES, 'Motion  Passed; 7-0; Unanimous'),
  '',
  '3.     ADJOURNMENT   - 8:58 PM',
];

describe('title block and running header as OCR lays them out', () => {
  it('reads a title and date whose words are separated by runs of spaces', () => {
    const p = parseCountyMinutes(doc(BODY));
    expect(p.meetingDate).toBe('2026-08-25');
    expect(p.rollCalls).toHaveLength(1);
    // Control: the title the old pattern required one space between words, so a gap made the file unreadable.
    expect(() => parseCountyMinutes(doc(BODY, { title: 'COUNTY COUNCIL GATHERING MINUTES' }))).toThrow(/no meeting date/);
  });

  it('reads a special meeting (2025-08-26: "COUNTY COUNCIL SPECIAL MEETING MINUTES") and strips its running header', () => {
    const header = [pad('County Council Special Meeting Summary Minutes'), pad('Tuesday, August 26, 2025'), pad('Page 1')];
    const body = [...BODY.slice(0, 6), 'Crossley asked for a roll call vote.', 'Shell called the Roll.', ...ALL_YES.slice(0, 3).map(([n, v]) => `${n.padEnd(15)}${v}`), ...header, ...ALL_YES.slice(3).map(([n, v]) => `${n.padEnd(15)}${v}`), 'Motion  Passed; 7-0; Unanimous'];
    const p = parseCountyMinutes(doc(body, { title: 'COUNTY  COUNCIL  SPECIAL  MEETING  MINUTES', date: 'Tuesday,   August   26th,   2025  at 5:00  PM' }));
    expect(p.meetingDate).toBe('2025-08-26');
    expect(p.rollCalls).toHaveLength(1);
    expect(p.rollCalls[0].votes).toHaveLength(7);
    // Control: the same header with a word the pattern does not allow is not stripped, so the roll call breaks.
    const bad = body.map((l) => l.replace('Special Meeting', 'Specal Meeting'));
    const q = parseCountyMinutes(doc(bad, { title: 'COUNTY  COUNCIL  SPECIAL  MEETING  MINUTES', date: 'Tuesday,   August   26th,   2025  at 5:00  PM' }));
    expect(q.rollCalls).toHaveLength(0);
    expect(q.unparsed.length).toBeGreaterThan(0);
  });
});

describe('headings', () => {
  it('reads "4," and "1" (period misread or lost) as section headings, but only before a gap and a capital', () => {
    const body = BODY.map((l) => l.replace(/^1\. /, '1  ').replace(/^2\. /, '2, '));
    const p = parseCountyMinutes(doc(body));
    expect(p.agendaHeadings.map((h) => h.item)).toEqual(['1', '2', '3']);
    expect(p.rollCalls[0].agendaItem).toBe('2');
    // Control: "2, county council" (no capital word after the gap) is not a heading; its roll call moves to item 1.
    const q = parseCountyMinutes(doc(BODY.map((l) => l.replace(/^2\. {5}COUNTY {2}COUNCIL/, '2,     county  council'))));
    expect(q.rollCalls[0].agendaItem).toBe('1');
  });

  it('reads "C:" and "l." (period read as a colon, "I" read as "l") as lettered items, only before a gap and a capital (2026-08-11)', () => {
    const lettered = (c: string, i: string) => [
      '1.     CALL TO  ORDER  - 5:04 PM', '', '2.     HIRING  FREEZE', '',
      ...['A.', 'B.', c, 'D.', 'E.', 'F.', 'G.', 'H.', i].flatMap((x) => [`${x}     ${x === c || x === i ? 'PLANNING  DEPARTMENT' : 'COUNTY  COUNCIL'}`, '']),
      'Iversen moved  to approve the request. Deckard seconded.', '', ...roll(ALL_YES, 'Motion  Passed; 7-0; Unanimous'), '',
    ];
    const p = parseCountyMinutes(doc(lettered('C:', 'l.')));
    expect(p.agendaHeadings.map((h) => h.item)).toEqual(['1', '2', '2A', '2B', '2C', '2D', '2E', '2F', '2G', '2H', '2I']);
    expect(agendaOrderProblems(p.agendaHeadings)).toEqual([]);
    expect(p.rollCalls[0].agendaItem).toBe('2I');
    // Controls, one change each: a lower-case word after the gap is not a heading, so the letter goes missing and
    // the order check sees the gap.
    const q = parseCountyMinutes(doc(lettered('C:', 'l.').map((l) => l.replace('C:     PLANNING  DEPARTMENT', 'C:     planning  department'))));
    expect(agendaOrderProblems(q.agendaHeadings)).toEqual([expect.stringMatching(/item 2D after 2B/)]);
    const r = parseCountyMinutes(doc(lettered('C:', 'l.').map((l) => l.replace('l.     PLANNING  DEPARTMENT', 'l.     planning  department'))));
    expect(r.rollCalls[0].agendaItem).toBe('2H');
  });

  it('reads "0." as item O, never as a section 0 (2026-02-24 page 12)', () => {
    const letters = 'ABCDEFGHIJKLMN'.split('').map((x) => `${x}.`);
    const body = (o: string) => [
      '1.     CALL TO  ORDER  - 5:04 PM', '', '2.     COUNCIL  BUSINESS', '',
      ...[...letters, o].flatMap((x) => [`${x}     HEALTH  DEPARTMENT`, '']),
      'Iversen moved  to approve the request. Deckard seconded.', '', ...roll(ALL_YES, 'Motion  Passed; 7-0; Unanimous'), '',
    ];
    const p = parseCountyMinutes(doc(body('0.')));
    expect(p.rollCalls[0].agendaItem).toBe('2O');
    expect(agendaOrderProblems(p.agendaHeadings)).toEqual([]);
    // Control: "0." before a lower-case word is not a heading, so the roll call stays under N.
    const q = parseCountyMinutes(doc(body('0.').map((l) => l.replace('0.     HEALTH  DEPARTMENT', '0.     health  department'))));
    expect(q.rollCalls[0].agendaItem).toBe('2N');
  });

  it('reads a heading set one column in (2025-01-14 " 8."), but not a deeper indent', () => {
    const p = parseCountyMinutes(doc(BODY.map((l) => l.replace(/^2\. /, ' 2. '))));
    expect(p.rollCalls[0].agendaItem).toBe('2');
    // Control: two leading spaces is a motion's own list, not a heading; the roll call stays under item 1.
    const q = parseCountyMinutes(doc(BODY.map((l) => l.replace(/^2\. /, '  2. '))));
    expect(q.rollCalls[0].agendaItem).toBe('1');
  });

  it('keeps a heading-shaped line it cannot read in headingLike, never in the prose', () => {
    const p = parseCountyMinutes(doc(BODY.map((l) => l.replace(/^2\. /, '2: '))));
    expect(p.headingLike).toEqual([expect.stringContaining('2:     COUNTY  COUNCIL')]);
    // Control: the "<><><>" separator OCR reads as "OES   IOIBIOIBIB>L>" (2026-08-25) is not heading-shaped.
    const q = parseCountyMinutes(doc([...BODY.slice(0, 4), 'OES           IOIBIOIBIB>L>', ...BODY.slice(4)]));
    expect(q.headingLike).toEqual([]);
  });

  it('agendaOrderProblems finds a skipped section and a skipped letter', () => {
    const h = (items: string[]) => items.map((item, line) => ({ item, line }));
    expect(agendaOrderProblems(h(['1', '2', '3', '3A', '3B', '4']))).toEqual([]);
    expect(agendaOrderProblems(h(['1', '3', '4']))).toEqual(['line 1: section 3 after section 1']);
    expect(agendaOrderProblems(h(['1', '2', '2A', '2C']))).toEqual(['line 3: item 2C after 2A']);
    expect(agendaOrderProblems(h(['A', '1']))).toEqual(['line 0: item "A" before any numbered section']);
  });

  it('stops at the closing "were presented and approved on" line after ADJOURNMENT (the signature block is not minutes)', () => {
    const tail = ['', 'The County Council Summary Minutes for Tuesday, August 25, 2026, were presented and approved on October 27, 2026.', 'oe        LC] Nay  [1  Abstain/Pass [I Not Present'];
    const p = parseCountyMinutes(doc([...BODY, ...tail]));
    expect(p.headingLike).toEqual([]);
    // Control: without ADJOURNMENT before it, the line does not end the minutes, and the tick-box junk is seen.
    const q = parseCountyMinutes(doc([...BODY.map((l) => l.replace('ADJOURNMENT', 'ADJOURNED ITEMS')), ...tail]));
    expect(q.headingLike).toEqual([expect.stringContaining('oe        LC] Nay')]);
  });
});

describe('roll calls and notes first printed in the scans', () => {
  it('reads "asked for a roll call vote on the amendment." (2026-02-10 page 5)', () => {
    const body = BODY.map((l) => (l === 'Crossley asked for a roll call vote.' ? 'Crossley asked for a roll call vote on the amendment.' : l));
    expect(parseCountyMinutes(doc(body)).rollCalls).toHaveLength(1);
    // Control: a request shape the pattern does not know leaves every line of the block in `unparsed`.
    const q = parseCountyMinutes(doc(BODY.map((l) => (l === 'Crossley asked for a roll call vote.' ? 'Crossley asked for a roll call vote about it.' : l))));
    expect(q.rollCalls).toHaveLength(0);
    expect(q.unparsed).toContain('Crossley asked for a roll call vote about it.');
  });

  it('reads "asked for a Voice Vote for the amendment." (2025-01-14 page 1)', () => {
    const body = [...BODY.slice(0, 5), '', 'Deckard asked for a Voice Vote for the amendment.', 'Motion  passed; 7-0; Unanimous', ...BODY.slice(5)];
    const p = parseCountyMinutes(doc(body));
    expect(p.voiceVotes).toHaveLength(1);
    expect(p.unparsed).toEqual([]);
  });

  it('a name-and-vote line outside a roll call is unparsed, whatever the name (an OCR slip such as "lversen")', () => {
    const body = [...BODY, '', 'lversen        Yes'];
    expect(parseCountyMinutes(doc(body)).unparsed).toContain('lversen        Yes');
    // Control: the same line as prose (one space) is prose.
    expect(parseCountyMinutes(doc([...BODY, '', 'lversen Yes'])).unparsed).toEqual([]);
  });

  it('a stray "called the Roll." outside a block is unparsed (its request line was misread)', () => {
    expect(parseCountyMinutes(doc([...BODY, '', 'Shell called the Roll.'])).unparsed).toContain('Shell called the Roll.');
    // Control: "roll-off containers" (2026-06-23) is prose.
    expect(parseCountyMinutes(doc([...BODY, '', 'of new roll-off containers to replace old ones.'])).unparsed).toEqual([]);
  });

  describe('"Pass" (ruling: Chris, PR #2195): not voting only when the tally prints a fourth number counting it', () => {
    const withPass = (votes: Record<string, string>, result: string) => {
      const p = parseCountyMinutes(doc([...BODY.slice(0, 6), ...roll(ALL_YES.map(([n]) => [n, votes[n] ?? 'Yes']), result), ...BODY.slice(-2)]));
      expect(p.unparsed).toEqual([]);
      expect(p.rollCalls).toHaveLength(1);
      const r = checkRollCall(p.rollCalls[0], p.masthead, p.attendance);
      return { p, r, causes: r.ok ? [] : r.exceptions.map((e) => e.cause) };
    };

    it('2026-08-25 8G "4-0-2-1 [Hawk - Pass; Henry, Wiltz — Abstain]": the fourth number counts the Pass, so it reads', () => {
      const { p, r } = withPass({ Hawk: 'Pass', Henry: 'Abstain', Wiltz: 'Abstain', Iversen: 'Abstain' },
        'Motion  Passed; 3-0-3-1; Majority [Hawk - Pass; Henry, Wiltz, Iversen — Abstain]');
      expect(p.rollCalls[0].result.passCount).toBe(1);
      expect(r.ok && r.votes.find((v) => v.member.surname === 'Hawk')?.vote).toBe('pass');
    });

    it('2025-10-14 9C "5-0-1 [Wiltz]" with Wiltz Pass: the tally counts the Pass as an abstention, so it is refused', () => {
      expect(withPass({ Wiltz: 'Pass' }, 'Motion  Passed; 6-0-1 [Wiltz]; Majority').causes).toEqual(['tally_mismatch', 'pass_not_counted']);
    });

    it('2026-02-10 7A "4-1-1 [Hawk-Pass; Wiltz-No]": refused the same way', () => {
      expect(withPass({ Hawk: 'Pass', Wiltz: 'No' }, 'Motion  Passed; 5-1-1; Majority [Hawk-Pass; Wiltz-No]').causes)
        .toEqual(['tally_mismatch', 'pass_not_counted']);
    });

    it('control for gate 2b alone: a Pass the tally leaves out ("6-0 [Hawk]") agrees with every count and is still refused', () => {
      expect(withPass({ Hawk: 'Pass' }, 'Motion  Passed; 6-0; Majority [Hawk]').causes).toEqual(['pass_not_counted']);
    });

    it('control for the fourth number: it must equal the Pass lines ("4-0-2-2" over one Pass)', () => {
      expect(withPass({ Hawk: 'Pass', Henry: 'Abstain', Wiltz: 'Abstain' }, 'Motion  Passed; 4-0-2-2; Majority [Hawk - Pass; Henry, Wiltz — Abstain]').causes)
        .toEqual(['tally_mismatch']);
      // and with no Pass at all, a fourth number is a tally the lines do not add up to
      expect(withPass({ Hawk: 'Abstain', Henry: 'Abstain', Wiltz: 'Abstain' }, 'Motion  Passed; 4-0-2-1; Majority [Hawk, Henry, Wiltz — Abstain]').causes)
        .toEqual(['tally_mismatch']);
    });

    it('"Unanimous" with a Pass counted is a conflict', () => {
      expect(withPass({ Hawk: 'Pass' }, 'Motion  Passed; 6-0-0-1; Unanimous [Hawk - Pass]').causes).toEqual(['outcome_conflict']);
    });
  });

  it('reads "Feitl returned 7:52 PM." without "to the meeting" (2026-02-10 page 8)', () => {
    const body = [...BODY.slice(0, 5), 'Feitl left the meeting at 7:47 PM.', 'Feitl returned 7:52 PM.', '', ...BODY.slice(5)];
    const p = parseCountyMinutes(doc(body));
    expect(p.notes.map((n) => [n.kind, n.surname])).toEqual([['left', 'Feitl'], ['returned', 'Feitl']]);
    expect(p.rollCalls[0].departedBefore).toEqual([]);
    // Control: a return note the parser cannot read leaves Feitl out of the room, and the member check fails.
    const q = parseCountyMinutes(doc(body.map((l) => l.replace('Feitl returned 7:52 PM.', 'Feitl came back 7:52 PM.'))));
    const r = checkRollCall(q.rollCalls[0], q.masthead, q.attendance);
    expect(r.ok ? [] : r.exceptions.map((e) => e.cause)).toEqual(['member_count_mismatch']);
  });

  it('reads a member note with two spaces between words ("Henry  left the meeting at 6:28 PM.", 2026-08-11 page 10)', () => {
    const body = [...BODY.slice(0, 5), 'Henry  left the meeting at 6:28 PM.', 'Henry  returned to the meeting at 6:30 PM.', '', ...BODY.slice(5)];
    const p = parseCountyMinutes(doc(body));
    expect(p.notes.map((n) => [n.kind, n.surname, n.time])).toEqual([['left', 'Henry', '6:28 PM'], ['returned', 'Henry', '6:30 PM']]);
    expect(p.unparsed).toEqual([]);
    // Control: without the return note Henry is out of the room, and the member check fails.
    const q = parseCountyMinutes(doc(body.filter((l) => !l.startsWith('Henry  returned'))));
    const r = checkRollCall(q.rollCalls[0], q.masthead, q.attendance);
    expect(r.ok ? [] : r.exceptions.map((e) => e.cause)).toEqual(['member_count_mismatch']);
  });

  it('reads "noted for the record Hawk and Deckard left the meeting during the recess." (2026-08-25 page 8)', () => {
    const five = ALL_YES.filter(([n]) => n !== 'Hawk' && n !== 'Deckard');
    const body = [...BODY.slice(0, 4), 'Crossley noted for the record Hawk and Deckard left the meeting during the recess.', '', BODY[4], '', ...roll(five, 'Motion  Passed; 5-0; Unanimous'), '', BODY.at(-1)!];
    const p = parseCountyMinutes(doc(body));
    expect(p.rollCalls[0].departedBefore.sort()).toEqual(['Deckard', 'Hawk']);
    expect(checkRollCall(p.rollCalls[0], p.masthead, p.attendance).ok).toBe(true);
    // Control: a name that is not a masthead surname makes the whole note unparsed, and nobody is marked out.
    const q = parseCountyMinutes(doc(body.map((l) => l.replace('Hawk and Deckard', 'Hawke and Deckard'))));
    expect(q.unparsed).toContain('Crossley noted for the record Hawke and Deckard left the meeting during the recess.');
    expect(q.rollCalls[0].departedBefore).toEqual([]);
  });
});

describe('labelled brackets ("[Henry- Abstain]", scans only)', () => {
  const votes: [string, string][] = ALL_YES.map(([n]) => [n, n === 'Henry' ? 'Abstain' : n === 'Hawk' ? 'No' : 'Yes']);
  const withResult = (result: string) => parseCountyMinutes(doc([...BODY.slice(0, 6), ...roll(votes, result), '', BODY.at(-1)!]));

  it('reads names and labels, across ";" groups and a shared label', () => {
    const p = withResult('Motion Passed; 5-1-1; Majority [Hawk - No; Henry – Abstain]');
    expect(p.rollCalls[0].result.bracketNames).toEqual(['Hawk', 'Henry']);
    expect(p.rollCalls[0].result.bracketLabels).toEqual(['No', 'Abstain']);
    expect(checkRollCall(p.rollCalls[0], p.masthead, p.attendance).ok).toBe(true);
    const shared = parseCountyMinutes(doc([...BODY.slice(0, 6), ...roll(ALL_YES.map(([n]) => [n, n === 'Henry' || n === 'Wiltz' ? 'Abstain' : 'Yes']), 'Motion Passed; 5-0-2; Majority [Henry, Wiltz – Abstain]'), '', BODY.at(-1)!]));
    expect(shared.rollCalls[0].result.bracketLabels).toEqual(['Abstain', 'Abstain']);
  });

  it('a hyphenated surname is a name, not a name plus a label', () => {
    const p = withResult('Motion Passed; 5-1-1; Majority [Turner-King]');
    expect(p.rollCalls[0].result.bracketNames).toEqual(['Turner-King']);
    expect(p.rollCalls[0].result.bracketLabels).toBeNull();
  });

  it('tamper: a label that disagrees with the member line fails the bracket check', () => {
    const p = withResult('Motion Passed; 5-1-1; Majority [Hawk - Abstain; Henry – No]');
    const r = checkRollCall(p.rollCalls[0], p.masthead, p.attendance);
    expect(r.ok ? [] : r.exceptions.map((e) => e.cause)).toEqual(['bracket_mismatch', 'bracket_mismatch']);
  });

  it('reads the bracket before the word: "Motion Passed; 6-1 [Hawk]; Majority" (2025 style, 2025-06-24 and 2025-10-14)', () => {
    const r = parseResultLine('Motion Passed; 6-1 [Hawk]; Majority');
    expect(r).toMatchObject({ outcome: 'passed', tally: { yes: 6, no: 1, abstain: 0 }, label: 'Majority', bracketNames: ['Hawk'] });
    expect(parseResultLine('Motion Passed; 5-2 [Hawk, Iversen]; Majority')?.bracketNames).toEqual(['Hawk', 'Iversen']);
    // The 2026 style still reads the same way.
    expect(parseResultLine('Motion Passed; 6-1; Majority [Hawk]')?.bracketNames).toEqual(['Hawk']);
    // Control: brackets on both sides is not a shape we have seen, so it is not a result line.
    expect(parseResultLine('Motion Passed; 6-1 [Hawk]; Majority [Hawk]')).toBeNull();
    // And the bracket check still holds the names to the votes: a wrong name before the word fails it.
    const body = (bracket: string) => [...BODY.slice(0, 6), ...roll(ALL_YES.map(([n, v]) => [n, n === 'Hawk' ? 'No' : v] as [string, string]), `Motion  Passed; 6-1 ${bracket}; Majority`), ...BODY.slice(6 + 10)];
    const ok = parseCountyMinutes(doc(body('[Hawk]')));
    expect(checkRollCall(ok.rollCalls[0], ok.masthead, ok.attendance).ok).toBe(true);
    const bad = parseCountyMinutes(doc(body('[Henry]')));
    const r2 = checkRollCall(bad.rollCalls[0], bad.masthead, bad.attendance);
    expect(r2.ok ? [] : r2.exceptions.map((e) => e.cause)).toContain('bracket_mismatch');
  });

  it('skips one blank line between two member lines inside a roll call (2026-04-28), and nowhere else', () => {
    const lines = roll(ALL_YES, 'Motion  Passed; 7-0; Unanimous');
    const withGap = [...lines.slice(0, 4), '', ...lines.slice(4)];
    const p = parseCountyMinutes(doc([...BODY.slice(0, 6), ...withGap, '', '3.     ADJOURNMENT   - 8:58 PM']));
    expect(p.rollCalls).toHaveLength(1);
    expect(p.rollCalls[0].votes).toHaveLength(7);
    expect(p.unparsed).toEqual([]);
    // Control: a blank line before the result line is not skipped, so the block does not parse.
    const beforeResult = [...lines.slice(0, -1), '', lines.at(-1)!];
    const q = parseCountyMinutes(doc([...BODY.slice(0, 6), ...beforeResult, '', '3.     ADJOURNMENT   - 8:58 PM']));
    expect(q.rollCalls).toHaveLength(0);
    expect(q.unparsed.length).toBeGreaterThan(0);
  });

  it('reads a result line ending in a period ("Motion passed; 7-0; Unanimous.", 2025-10-14), and "returned ... by 9:06 PM"', () => {
    expect(parseResultLine('Motion passed; 7-0; Unanimous.')).toMatchObject({ outcome: 'passed', tally: { yes: 7, no: 0, abstain: 0 } });
    // Control: anything after the period is not a result line.
    expect(parseResultLine('Motion passed; 7-0; Unanimous. Wiltz')).toBeNull();
    const body = [...BODY.slice(0, 5), 'Crossley left the meeting at 8:57 PM.', 'Crossley returned to the meeting by 9:06 PM.', '', ...BODY.slice(5)];
    const p = parseCountyMinutes(doc(body));
    expect(p.notes.map((n) => [n.kind, n.surname, n.time])).toEqual([['left', 'Crossley', '8:57 PM'], ['returned', 'Crossley', '9:06 PM']]);
    // Control: "around 9:06 PM" is not a printed shape; the line is unparsed.
    const q = parseCountyMinutes(doc(body.map((l) => l.replace(' by 9:06', ' around 9:06'))));
    expect(q.unparsed).toEqual(['Crossley returned to the meeting around 9:06 PM.']);
  });

  it('a mix of labelled and plain groups is not a result line', () => {
    const p = withResult('Motion Passed; 5-1-1; Majority [Hawk] [Henry - Abstain]');
    expect(p.rollCalls).toHaveLength(0);
  });
});

describe('closed-list names in the parser (ocrNames.ts; OCR text only)', () => {
  const members = [
    { id: 'crossley', names: ['Jennifer Crossley', 'Crossley'] }, { id: 'iversen', names: ['Peter Iversen', 'Iversen'] },
    { id: 'deckard', names: ['Trent Deckard', 'Deckard'] }, { id: 'feitl', names: ['Liz Feitl', 'Feitl'] },
    { id: 'hawk', names: ['Marty Hawk', 'Hawk'] }, { id: 'henry', names: ['David G. Henry', 'David Henry', 'Henry'] },
    { id: 'wiltz', names: ['Kate Wiltz', 'Wiltz'] },
  ];
  const ocr = (text: string) => {
    const m = closedListMatcher(members);
    return { p: parseCountyMinutes(text, { matchName: m.matchName }), reads: m.reads };
  };
  const hawkNo = ALL_YES.map(([n, v]) => [n === 'Hawk' ? 'Hawlk' : n, n === 'Hawk' ? 'No' : v] as [string, string]);
  const body = (result: string, votes = hawkNo, extra: string[] = []) =>
    doc([...BODY.slice(0, 5), ...extra, '', ...roll(votes, result), ...BODY.slice(-2)]);

  it('reads a slipped name on a roll-call line and in the bracket as the one member near it', () => {
    const { p, reads } = ocr(body('Motion  Passed; 6-1; Majority [Hawik]'));
    const r = checkRollCall(p.rollCalls[0], p.masthead, p.attendance);
    expect(r.ok).toBe(true);
    expect(reads.filter((x) => x.read !== x.printed).map((x) => [x.kind, x.printed, x.read])).toEqual([['vote', 'Hawlk', 'Hawk'], ['bracket', 'Hawik', 'Hawk']]);
  });

  it('a refused name can never be accepted by a check: it is kept as "?name?" and fails unknown_name', () => {
    const votes = ALL_YES.map(([n, v]) => [n === 'Hawk' ? 'Hwak' : n, v] as [string, string]);
    const { p } = ocr(body('Motion  Passed; 7-0; Unanimous', votes));
    expect(p.rollCalls[0].votes.map((v) => v.nameAsPrinted)).toContain('?Hwak?');
    const r = checkRollCall(p.rollCalls[0], p.masthead, p.attendance);
    expect(r.ok ? [] : r.exceptions.map((e) => e.cause)).toEqual(['unknown_name']);
  });

  it('an ambiguous name is refused even when it is exact for one member (seated "Hawk" and a hypothetical "Hank")', () => {
    const m = closedListMatcher([...members, { id: 'hank', names: ['Ann Hank', 'Hank'] }]);
    const p = parseCountyMinutes(body('Motion  Passed; 7-0; Unanimous', ALL_YES), { matchName: m.matchName });
    expect(m.reads.find((x) => x.kind === 'vote' && x.printed === 'Hawk')).toMatchObject({ read: null, refused: 'ambiguous' });
    const r = checkRollCall(p.rollCalls[0], p.masthead, p.attendance);
    expect(r.ok ? [] : r.exceptions.map((e) => e.cause)).toEqual(['unknown_name']);
  });

  it('reads a slipped name in a note, and refuses a note whose name is two edits away (it goes to unparsed as a note)', () => {
    const left = ocr(body('Motion  Passed; 6-0; Unanimous', ALL_YES.filter(([n]) => n !== 'Hawk'), ['Hawik left the meeting at 6:01 PM.']));
    expect(left.p.notes.map((n) => [n.kind, n.surname])).toEqual([['left', 'Hawk']]);
    // A slip that is not a letter ("Feit!") is read too; the digital pattern would not even see a name there.
    const glyph = ocr(body('Motion  Passed; 6-0; Unanimous', ALL_YES.filter(([n]) => n !== 'Feitl'), ['Feit! left the meeting at 6:01 PM.']));
    expect(glyph.p.notes.map((n) => [n.kind, n.surname])).toEqual([['left', 'Feitl']]);
    const bad = ocr(body('Motion  Passed; 6-0; Unanimous', ALL_YES.filter(([n]) => n !== 'Hawk'), ['Hwak left the meeting at 6:01 PM.']));
    expect(bad.p.notes).toEqual([]);
    expect(bad.p.unparsedAt.map((u) => u.kind)).toEqual(['note']);
  });

  it('control: digital text (no matcher) takes names exactly as printed, so the same slip is not a vote line', () => {
    const p = parseCountyMinutes(body('Motion  Passed; 6-1; Majority [Hawk]', hawkNo.map(([n, v]) => [n === 'Hawlk' ? 'Hawl!' : n, v] as [string, string])));
    expect(p.rollCalls).toHaveLength(0);
    expect(p.unparsedAt.map((u) => u.kind)).toEqual(['vote']);
  });
});
