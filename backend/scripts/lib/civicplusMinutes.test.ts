import { describe, it, expect } from 'vitest';
import {
  parseMinutes,
  parseRollCall,
  parseRoster,
  parseAction,

  namedActs,
  deriveAffirmative,
} from './civicplusMinutes.mjs';

// Shaped after real CivicPlus council minutes, with invented people and instruments so
// the fixture never asserts anything about a living official.
const MINUTES = `
                         City Council Minutes

                  Regular Meeting, Tuesday, March 3, 2099

Regular Meeting                                        Tuesday, March 3, 2099
Town Hall Council Chambers                                        7:00 p.m.

The regular meeting was called to order by Mayor Quillfeather. The town clerk called the roll:

Councilor Ashgrove-present            Councilor Brambleton-present
Councilor Cindervale-absent           Councilor Dunmorrow-present
Mayor Quillfeather-present

Mayor Quillfeather declared that a quorum was present.

TO: Marisol Ashgrove, Peter Brambleton, Odile Cindervale, Hank Dunmorrow, and Rosalind
Quillfeather; MEMBERS OF THE EXAMPLE TOWN COUNCIL.

A. Consent Calendar.
1. (2099-A001) ORDER Accept a donation. (Councilor Ashgrove)
2. (2099-A002) ORDER Buy a mower. (Councilor Dunmorrow)
B. New Business.
1. (2099-B003) RESOLVE Widen Larkspur Road. (Councilor Brambleton)

A. Consent Calendar.

2099-A001                                              March 3, 2099
TITLE: ORDER, ACCEPT A DONATION FOR THE TOWN LIBRARY.
Filed February 24, 2099
By Marisol Ashgrove
WHEREAS, a gift has been offered; now therefore be it ordered.

2099-A002                                              March 3, 2099
TITLE: ORDER, AUTHORIZE PURCHASE OF A REPLACEMENT MOWER.
Filed February 24, 2099
By Hank Dunmorrow
WHEREAS, the mower has failed; now therefore be it ordered.

ACTION: Councilor Dunmorrow moved that the orders on the consent calendar have passage.
Councilor Ashgrove seconded the motion. The motion passed with a unanimous vote.

B. New Business.

2099-B003                                              March 3, 2099
TITLE: RESOLVE, WIDEN LARKSPUR ROAD AND ADD A SHARED-USE PATH.
Filed February 25, 2099
By Peter Brambleton
WHEREAS, the road is narrow; now therefore be it resolved.

ACTION: Councilor Brambleton moved that the resolve be adopted. Councilor Ashgrove
seconded the motion. The motion passed with a vote of 3 to 0; Councilor Dunmorrow abstained.
`;

describe('parseRoster', () => {
  it('reads full names from the statutory notice', () => {
    const roster = parseRoster(MINUTES.replace(/\s+/g, ' '));
    expect(roster.map((r) => r.fullName)).toEqual([
      'Marisol Ashgrove',
      'Peter Brambleton',
      'Odile Cindervale',
      'Hank Dunmorrow',
      'Rosalind Quillfeather',
    ]);
  });

  it('returns nothing rather than guessing when the notice is absent', () => {
    expect(parseRoster('City Council Minutes. The clerk called the roll:')).toEqual([]);
  });
});

describe('parseRollCall', () => {
  it('records attendance including absences', () => {
    const roll = parseRollCall(MINUTES.replace(/\s+/g, ' '));
    expect(roll).toEqual([
      { title: 'Councilor', surname: 'Ashgrove', status: 'present' },
      { title: 'Councilor', surname: 'Brambleton', status: 'present' },
      { title: 'Councilor', surname: 'Cindervale', status: 'absent' },
      { title: 'Councilor', surname: 'Dunmorrow', status: 'present' },
      { title: 'Mayor', surname: 'Quillfeather', status: 'present' },
    ]);
  });
});

describe('parseItems', () => {
  const meeting = parseMinutes(MINUTES);

  it('anchors on the item body, not the agenda listing', () => {
    // The agenda at the top lists every id. Anchoring there yields a span covering most
    // of the document, which is the bug this guards against.
    expect(meeting.items.map((i) => i.id)).toEqual(['2099-A001', '2099-A002', '2099-B003']);
    for (const item of meeting.items) expect(item.length).toBeLessThan(600);
  });

  it('keeps each item title with its own action line', () => {
    const b3 = meeting.items.find((i) => i.id === '2099-B003')!;
    expect(b3.title).toContain('WIDEN LARKSPUR ROAD');
    expect(b3.action?.movedBy).toBe('Brambleton');
    expect(b3.action?.secondedBy).toBe('Ashgrove');
  });

  it('stops the filer at a roster name instead of swallowing the next word', () => {
    expect(meeting.items.map((i) => i.filedBy)).toEqual([
      'Marisol Ashgrove',
      'Hank Dunmorrow',
      'Peter Brambleton',
    ]);
  });

  it('gives offsets that address the collapsed text', () => {
    const collapsed = MINUTES.replace(/\s+/g, ' ').trim();
    for (const item of meeting.items) {
      expect(collapsed.slice(item.start, item.start + item.id.length)).toBe(item.id);
    }
  });
});

describe('consent calendars', () => {
  const meeting = parseMinutes(MINUTES);

  it('carries one block motion onto every item it disposed of', () => {
    const a1 = meeting.items.find((i) => i.id === '2099-A001')!;
    const a2 = meeting.items.find((i) => i.id === '2099-A002')!;
    expect(a1.action?.scope).toBe('consent-calendar');
    expect(a2.action?.scope).toBe('consent-calendar');
    expect(a1.action?.movedBy).toBe('Dunmorrow');
    expect(a1.action?.inherited).toBe(true);
  });

  it('marks block acts procedural so they cannot be read as a position', () => {
    const rows = namedActs(meeting);
    const consentMoves = rows.filter((r) => r.itemId === '2099-A001' && r.role !== 'filed');
    expect(consentMoves.length).toBeGreaterThan(0);
    expect(consentMoves.every((r) => r.procedural)).toBe(true);
    expect(consentMoves.map((r) => r.role)).toContain('moved-consent-block');

    const realMove = rows.find((r) => r.itemId === '2099-B003' && r.role === 'moved')!;
    expect(realMove.procedural).toBe(false);
    expect(realMove.member).toBe('Peter Brambleton');
  });

  it('does not mark a single-item motion procedural', () => {
    const b3 = meeting.items.find((i) => i.id === '2099-B003')!;
    expect(b3.action?.scope).toBe('item');
  });
});

describe('filing', () => {
  const meeting = parseMinutes(MINUTES);
  const rows = namedActs(meeting);

  it('treats a consent-calendar filing as the clerk rotation it is', () => {
    // Measured in Brewer: on consent items the filer differs from the previous item's
    // filer 190/192 times. Reading those filings as authorship produced a false lead.
    const filed = rows.filter((r) => r.itemId === '2099-A001' && /filed/.test(r.role));
    expect(filed).toHaveLength(1);
    expect(filed[0].role).toBe('filed-consent-rotation');
    expect(filed[0].procedural).toBe(true);
    expect(filed[0].sponsored).toBe(false);
  });

  it('marks a floor item the filer moved themselves as sponsorship', () => {
    const filed = rows.find((r) => r.itemId === '2099-B003' && r.role === 'filed')!;
    expect(filed.procedural).toBe(false);
    expect(filed.sponsored).toBe(true);
    expect(filed.member).toBe('Peter Brambleton');
  });

  it('does not call it sponsorship when someone else moved the floor item', () => {
    const moved = MINUTES.replace(
      'ACTION: Councilor Brambleton moved that the resolve be adopted.',
      'ACTION: Councilor Ashgrove moved that the resolve be adopted.',
    ).replace('Councilor Ashgrove\nseconded the motion.', 'Councilor Dunmorrow seconded the motion.');
    const rows2 = namedActs(parseMinutes(moved));
    const filed = rows2.find((r) => r.itemId === '2099-B003' && r.role === 'filed')!;
    expect(filed.sponsored).toBe(false);
    expect(filed.procedural).toBe(false);
  });
});

describe('parseAction', () => {
  it('captures an abstention recorded in the outcome sentence', () => {
    const action = parseAction(
      'ACTION: Councilor Brambleton moved that the resolve be adopted. Councilor Ashgrove ' +
        'seconded the motion. The motion passed with a vote of 3 to 0; Councilor Dunmorrow abstained.',
    )!;
    expect(action.tally).toEqual({ yes: 3, no: 0 });
    expect(action.abstained).toEqual(['Dunmorrow']);
  });

  it('returns null when an item has no action line', () => {
    expect(parseAction('2099-A009 TITLE: ORDER, DO A THING. Filed today.')).toBeNull();
  });

  it('reads a failed motion as failed', () => {
    const action = parseAction(
      'ACTION: Councilor Ashgrove moved that the order have passage. The motion failed with a vote of 1 to 3.',
    )!;
    expect(action.result).toBe('failed');
    expect(action.tally).toEqual({ yes: 1, no: 3 });
  });
});

describe('deriveAffirmative', () => {
  const meeting = parseMinutes(MINUTES);

  it('derives the affirmative side but never marks it citable', () => {
    const b3 = meeting.items.find((i) => i.id === '2099-B003')!;
    const d = deriveAffirmative(meeting, b3);
    expect(d.confident).toBe(true);
    expect(d.citable).toBe(false);
    expect(d.members.sort()).toEqual(['Marisol Ashgrove', 'Peter Brambleton', 'Rosalind Quillfeather']);
    expect(d.members).not.toContain('Hank Dunmorrow'); // abstained
    expect(d.members).not.toContain('Odile Cindervale'); // absent
  });

  it('refuses to derive when the tally does not reconcile with the roll', () => {
    const broken = parseMinutes(MINUTES.replace('a vote of 3 to 0;', 'a vote of 2 to 0;'));
    const b3 = broken.items.find((i) => i.id === '2099-B003')!;
    const d = deriveAffirmative(broken, b3);
    expect(d.confident).toBe(false);
    expect(d.members).toEqual([]);
    expect(d.derivation).toMatch(/does not reconcile/);
  });

  it('stays uncitable even when the derivation is sound', () => {
    for (const item of meeting.items) {
      expect(deriveAffirmative(meeting, item).citable).toBe(false);
    }
  });
});

describe('the presiding officer', () => {
  it('takes no named act, which is why a chair cannot be seated from these minutes', () => {
    const rows = namedActs(parseMinutes(MINUTES));
    expect(rows.some((r) => (r.member ?? '').includes('Quillfeather'))).toBe(false);
  });
});
