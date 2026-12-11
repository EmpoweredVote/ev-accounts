import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkRollCall } from './check.js';
import { parseCountyMinutes } from './minutes.js';
import type { CountyCheckResult, CountyMinutesParse, MastheadMember } from './types.js';

const load = (name: string): string =>
  readFileSync(new URL(`./__fixtures__/${name}.txt`, import.meta.url), 'utf8');

/**
 * Apply one tamper to the fixture text. Throws unless `from` occurs exactly once and the result differs, so a tamper
 * that did not apply can never look like a passing control.
 */
function tamper(text: string, from: string, to: string): string {
  const n = text.split(from).length - 1;
  if (n !== 1) throw new Error(`tamper target must occur exactly once, found ${n}: ${JSON.stringify(from)}`);
  const out = text.replace(from, to);
  if (out === text || !out.includes(to)) throw new Error('tamper did not apply');
  return out;
}

const causes = (r: CountyCheckResult) => (r.ok ? [] : r.exceptions.map((e) => e.cause));
const checkAll = (p: CountyMinutesParse) => p.rollCalls.map((rc) => checkRollCall(rc, p.masthead, p.attendance));

describe('checkRollCall on the real fixtures', () => {
  for (const [name, count] of [['2026-07-14', 13], ['2026-07-28', 17]] as const) {
    it(`${name}: all ${count} roll calls pass every check`, () => {
      const p = parseCountyMinutes(load(name));
      const results = checkAll(p);
      expect(results).toHaveLength(count);
      expect(results.map(causes)).toEqual(results.map(() => []));
    });
  }

  it('maps each line to one masthead member', () => {
    const p = parseCountyMinutes(load('2026-07-14'));
    const r = checkRollCall(p.rollCalls[1], p.masthead, p.attendance);
    if (!r.ok) throw new Error(JSON.stringify(r.exceptions));
    expect(r.votes.map((v) => [v.member.fullName, v.vote])).toContainEqual(['Marty Hawk', 'no']);
    expect(r.votes.map((v) => v.member.fullName)).toContain('David G. Henry');
  });
});

// Each control changes one thing in a copy of the fixture text and asserts exactly which gates fire.
describe('tamper controls', () => {
  const t14 = load('2026-07-14');
  const t28 = load('2026-07-28');
  // The 6A block in 07-14 is unique from its request line to its result line.
  const SIX_A = 'Crossley asked for a roll call vote on item 6A.';
  const block6A = (t: string) => {
    const p = parseCountyMinutes(t);
    const rc = p.rollCalls.find((r) => r.requestedItem === '6A')!;
    return checkRollCall(rc, p.masthead, p.attendance);
  };

  it('baseline: 6A passes', () => {
    expect(causes(block6A(t14))).toEqual([]);
  });

  it('one member vote changed (Hawk No -> Yes on 6A): tally and bracket both fire, and nothing else', () => {
    const t = tamper(t14, `${SIX_A}\nShell called the Roll.\nCrossley         Yes\nDeckard          Yes\nFeitl            Yes\nHenry            Yes\nHawk             No`, `${SIX_A}\nShell called the Roll.\nCrossley         Yes\nDeckard          Yes\nFeitl            Yes\nHenry            Yes\nHawk             Yes`);
    expect(causes(block6A(t))).toEqual(['tally_mismatch', 'bracket_mismatch']);
  });

  it('one member vote changed on a unanimous roll call (8J Wiltz Yes -> No): tally and bracket fire', () => {
    const t = tamper(t14, 'Wiltz            Yes\nMotion Passed; 7-0; Unanimous\n___________________________________________________________________________________________\n\n9.', 'Wiltz            No\nMotion Passed; 7-0; Unanimous\n___________________________________________________________________________________________\n\n9.');
    const p = parseCountyMinutes(t);
    const rc = p.rollCalls.find((r) => r.agendaItem === '8J')!;
    // The outcome gate reads the printed words against the printed numbers (7-0 Unanimous agree), so it stays quiet.
    expect(causes(checkRollCall(rc, p.masthead, p.attendance))).toEqual(['tally_mismatch', 'bracket_mismatch']);
  });

  it('printed tally changed alone (6A 6-1 -> 5-2): only the tally gate fires', () => {
    const t = tamper(t14, 'Motion Passed; 6-1; Majority [Hawk]\n\nCrossley asked for a roll call vote on item 6B.', 'Motion Passed; 5-2; Majority [Hawk]\n\nCrossley asked for a roll call vote on item 6B.');
    expect(causes(block6A(t))).toEqual(['tally_mismatch']);
  });

  it('dissenter removed from the bracket (6A "[Hawk]" -> "[]"): only the bracket gate fires', () => {
    const t = tamper(t14, 'Motion Passed; 6-1; Majority [Hawk]\n\nCrossley asked for a roll call vote on item 6B.', 'Motion Passed; 6-1; Majority []\n\nCrossley asked for a roll call vote on item 6B.');
    expect(causes(block6A(t))).toEqual(['bracket_mismatch']);
  });

  it('bracket dropped entirely (6A "Majority [Hawk]" -> "Majority"): only the bracket gate fires', () => {
    const t = tamper(t14, 'Motion Passed; 6-1; Majority [Hawk]\n\nCrossley asked for a roll call vote on item 6B.', 'Motion Passed; 6-1; Majority\n\nCrossley asked for a roll call vote on item 6B.');
    expect(causes(block6A(t))).toEqual(['bracket_mismatch']);
  });

  it('departure note removed (07-28 "Hawk left"): only the member-count gate fires on 8N', () => {
    const t = tamper(t28, 'Hawk left the meeting at 7:57 PM.\n', '\n');
    const p = parseCountyMinutes(t);
    const rc = p.rollCalls.find((r) => r.agendaItem === '8N')!;
    expect(causes(checkRollCall(rc, p.masthead, p.attendance))).toEqual(['member_count_mismatch']);
  });

  it('result label changed (6A "Majority" -> "Unanimous"): only the outcome gate fires', () => {
    const t = tamper(t14, 'Motion Passed; 6-1; Majority [Hawk]\n\nCrossley asked for a roll call vote on item 6B.', 'Motion Passed; 6-1; Unanimous [Hawk]\n\nCrossley asked for a roll call vote on item 6B.');
    expect(causes(block6A(t))).toEqual(['outcome_conflict']);
  });

  it('a surname not in the masthead (Wiltz -> Wilts on 6A): unknown_name fires; member count waits for resolution', () => {
    const t = tamper(t14, 'Wiltz            Yes\nMotion Passed; 6-1; Majority [Hawk]\n\nCrossley asked for a roll call vote on item 6B.', 'Wilts            Yes\nMotion Passed; 6-1; Majority [Hawk]\n\nCrossley asked for a roll call vote on item 6B.');
    expect(causes(block6A(t))).toEqual(['unknown_name']);
  });
});

describe('two members sharing a surname never resolve', () => {
  const p = parseCountyMinutes(load('2026-07-14'));
  const rc = p.rollCalls[1];
  // Synthetic: a second Hawk joins the masthead. The one change is the added member.
  const masthead: MastheadMember[] = [...p.masthead, { fullName: 'Jane Hawk', surname: 'Hawk', title: null }];

  it('the real masthead resolves 6A', () => {
    expect(causes(checkRollCall(rc, p.masthead))).toEqual([]);
  });

  it('with two Hawks, "Hawk" is ambiguous and is not mapped to either', () => {
    const r = checkRollCall(rc, masthead);
    // Member count waits for every name to resolve, so the ambiguity is the only gate that can fire.
    expect(causes(r)).toEqual(['ambiguous_name']);
    if (r.ok) throw new Error('must not pass');
    expect(r.exceptions.find((e) => e.cause === 'ambiguous_name')?.detail).toMatch(/Marty Hawk.*Jane Hawk/);
  });
});

describe('checkRollCall on the May and June fixtures', () => {
  for (const [name, count] of [['2026-05-12', 10], ['2026-05-26', 11], ['2026-06-23', 23]] as const) {
    it(`${name}: all ${count} roll calls pass every check`, () => {
      const p = parseCountyMinutes(load(name));
      const results = checkAll(p);
      expect(results).toHaveLength(count);
      expect(results.map(causes)).toEqual(results.map(() => []));
    });
  }
});

describe('tamper controls: members not present at the start', () => {
  const t12 = load('2026-05-12');
  const last = (t: string) => {
    const p = parseCountyMinutes(t);
    return checkRollCall(p.rollCalls.at(-1)!, p.masthead, p.attendance);
  };

  it('baseline: the last roll call (Crossley on it) passes', () => {
    expect(causes(last(t12))).toEqual([]);
  });

  it('the "joined" note removed: Crossley is on the roll but not in the room, so only the member gate fires', () => {
    const t = tamper(t12, '*Crossley joined the meeting at 6:23 PM.\n', '\n');
    expect(causes(last(t))).toEqual(['member_count_mismatch']);
  });

  it('Deckard printed In Person instead of Not Present: he is expected and missing on every roll call', () => {
    const t = tamper(t12, 'Not Present – Trent Deckard', 'In Person – Trent Deckard');
    const p = parseCountyMinutes(t);
    const all = checkAll(p).map(causes);
    expect(all).toHaveLength(10);
    expect(all.every((c) => c.length === 1 && c[0] === 'member_count_mismatch')).toBe(true);
  });
});

describe('tamper controls: brackets on a failed motion name the losing side', () => {
  // 05-12 8I prints "Motion Failed; 1-5; Majority [Iversen]": Iversen alone voted Yes.
  const t12 = load('2026-05-12');
  const eightI = (t: string) => {
    const p = parseCountyMinutes(t);
    const rc = p.rollCalls.find((r) => r.agendaItem === '8I')!;
    expect(rc.result.outcome).toBe('failed');
    return checkRollCall(rc, p.masthead, p.attendance);
  };

  it('baseline: 8I passes', () => {
    expect(causes(eightI(t12))).toEqual([]);
  });

  it('the bracket names a No voter instead of the Yes voter: only the bracket gate fires', () => {
    expect(causes(eightI(tamper(t12, 'Motion Failed; 1-5; Majority [Iversen]', 'Motion Failed; 1-5; Majority [Wiltz]')))).toEqual([
      'bracket_mismatch',
    ]);
  });
});

describe('checkRollCall on the 2025 fixtures', () => {
  for (const [name, count] of [['2025-02-11', 15], ['2025-04-08', 7], ['2025-04-22', 13]] as const) {
    it(`${name}: all ${count} roll calls pass every check`, () => {
      const p = parseCountyMinutes(load(name));
      const results = checkAll(p);
      expect(results).toHaveLength(count);
      expect(results.map(causes)).toEqual(results.map(() => []));
    });
  }
});

describe('tamper controls: a failed motion may bracket either whole side, never part of one', () => {
  // 2025-04-22 brackets the five No voters on a 2-5 failure; 2026-05-12 brackets the one Yes voter on a 1-5 failure.
  const t22 = load('2025-04-22');
  const failed = (t: string) => {
    const p = parseCountyMinutes(t);
    const rc = p.rollCalls.find((r) => r.result.outcome === 'failed')!;
    return checkRollCall(rc, p.masthead, p.attendance);
  };
  const LINE = 'Motion Failed; 2-5; Majority [Crossley, Feitl, Iversen, Hawk, Henry]';

  it('baseline: the 2-5 failure bracketing the No side passes', () => {
    expect(causes(failed(t22))).toEqual([]);
  });

  it('the Yes side bracketed instead also passes (the 2026 convention)', () => {
    expect(causes(failed(tamper(t22, LINE, 'Motion Failed; 2-5; Majority [Deckard, Wiltz]')))).toEqual([]);
  });

  it('one name dropped from the No side: only the bracket gate fires', () => {
    expect(causes(failed(tamper(t22, LINE, 'Motion Failed; 2-5; Majority [Crossley, Feitl, Iversen, Hawk]')))).toEqual([
      'bracket_mismatch',
    ]);
  });
});
