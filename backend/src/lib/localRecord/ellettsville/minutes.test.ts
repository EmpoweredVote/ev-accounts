// The Ellettsville minutes parser, against the OCR text of four real scans (ellettsville.in.us document center, OCR'd
// with monroeCounty/ocr.ts on 2026-12-13). Every expected value was counted by hand from the fixture text, not from
// the parser's output.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NAMES, TERMS } from './__fixtures__/members.js';
import { checkAttendance, checkRollCall } from './check.js';
import { parseEllettsvilleMinutes } from './minutes.js';
import { parseWithClosedList } from './run.js';

const fx = (d: string) => readFileSync(new URL(`./__fixtures__/${d}.ocr.txt`, import.meta.url), 'utf8');
const parse = (date: string, text = fx(date)) => parseWithClosedList(text, date, NAMES, TERMS).parse;
const ALL5 = ['Scott Oldham', 'Dan Swafford', 'William Ellis', 'Trevor Sager', 'Pamela Samples'];
const sorted = (a: (string | null)[]) => [...a].sort();

describe('2024-03-25: a full council, four roll calls, all read', () => {
  const p = parse('2024-03-25');
  it('reads the date and the attendance: all five present, nobody absent', () => {
    expect(p.meetingDate).toBe('2024-03-25');
    expect(sorted(p.attendance.present.map((r) => r.name))).toEqual(sorted(ALL5));
    expect(p.attendance.absent).toEqual([]);
    expect(checkAttendance(p, '2024-03-25', ALL5)).toEqual([]);
  });
  it('finds four roll calls, each five yes and "Motion Carries"', () => {
    expect(p.rollCalls).toHaveLength(4);
    for (const rc of p.rollCalls) {
      expect(rc.unread).toEqual([]);
      expect(rc.outcome).toBe('passed');
      expect(sorted(rc.votes.map((v) => v.member.name))).toEqual(sorted(ALL5));
      expect(rc.votes.every((v) => v.vote === 'yes')).toBe(true);
      expect(checkRollCall(rc, ALL5, 5)).toEqual({ ok: true, tally: { yes: 5, no: 0, abstain: 0 } });
    }
  });
  it('reads "Scot / Oldham" (the scan cut the t at the right edge) as Scott Oldham in the fourth', () => {
    const v = p.rollCalls[3].votes.find((x) => x.member.name === 'Scott Oldham')!;
    expect(v.member.printed).toBe('Scot Oldham');
  });
  it('keeps each motion and counts the two voice votes ("All in favor"), writing nothing for them', () => {
    expect(p.rollCalls[1].motion).toMatch(/^Trevor Sager made\s+a motion to approve Ordinance 2024-04/);
    expect(p.voiceVotes).toBe(2);
    expect(p.strayVotes).toEqual([]);
    expect(p.memberNotes).toEqual([]);
  });
});

describe('2026-03-09: three present, an abstention, and one roll call with a vote the scan lost', () => {
  const p = parse('2026-03-09');
  const PRESENT = ['Scott Oldham', 'William Ellis', 'Pamela Samples'];
  it('reads Swafford and Sager absent ("Dan Swafford and Trevor Sager Samples were absent")', () => {
    expect(sorted(p.attendance.present.map((r) => r.name))).toEqual(sorted(PRESENT));
    expect(sorted(p.attendance.absent.map((r) => r.name))).toEqual(['Dan Swafford', 'Trevor Sager']);
    expect(checkAttendance(p, '2026-03-09', ALL5)).toEqual([]);
  });
  it('reads roll calls 1-3: 3-0, 3-0, and 2-0 with Oldham abstaining', () => {
    expect(p.rollCalls).toHaveLength(4);
    expect(checkRollCall(p.rollCalls[0], PRESENT, 5)).toEqual({ ok: true, tally: { yes: 3, no: 0, abstain: 0 } });
    expect(checkRollCall(p.rollCalls[1], PRESENT, 5)).toEqual({ ok: true, tally: { yes: 3, no: 0, abstain: 0 } });
    expect(checkRollCall(p.rollCalls[2], PRESENT, 5)).toEqual({ ok: true, tally: { yes: 2, no: 0, abstain: 1 } });
    expect(p.rollCalls[2].votes.find((v) => v.member.name === 'Scott Oldham')!.vote).toBe('abstain');
  });
  it('refuses roll call 4: "Pamela Samples:" carries no vote word', () => {
    const r = checkRollCall(p.rollCalls[3], PRESENT, 5);
    expect(r.ok).toBe(false);
    expect((r as { problems: { cause: string }[] }).problems.map((x) => x.cause)).toContain('unread');
    expect(p.rollCalls[3].votes.map((v) => v.member.name)).toEqual(['Scott Oldham', 'William Ellis']);
  });
});

describe('2026-03-23: the attendance names two members both present and absent', () => {
  const p = parse('2026-03-23');
  it('is a file problem, so no roll call of the meeting is trusted', () => {
    const probs = checkAttendance(p, '2026-03-23', ALL5);
    expect(probs.map((x) => x.cause)).toEqual(['attendance_conflict', 'attendance_conflict']);
    expect(probs.map((x) => x.detail).sort()).toEqual(['Dan Swafford is named both present and absent', 'Trevor Sager is named both present and absent']);
  });
});

describe('2024-11-12: the absent list after a colon ("Members   absent: Trevor Sager")', () => {
  const p = parse('2024-11-12');
  const PRESENT = ['Scott Oldham', 'Dan Swafford', 'William Ellis', 'Pamela Samples'];
  it('reads Sager absent, not present, and the four roll calls: 4-0, then three 3-1 with Swafford voting no', () => {
    expect(p.attendance.absent.map((r) => r.name)).toEqual(['Trevor Sager']);
    expect(sorted(p.attendance.present.map((r) => r.name))).toEqual(sorted(PRESENT));
    expect(p.rollCalls.map((rc) => checkRollCall(rc, PRESENT, 5))).toEqual([
      { ok: true, tally: { yes: 4, no: 0, abstain: 0 } },
      { ok: true, tally: { yes: 3, no: 1, abstain: 0 } },
      { ok: true, tally: { yes: 3, no: 1, abstain: 0 } },
      { ok: true, tally: { yes: 3, no: 1, abstain: 0 } },
    ]);
    expect(p.rollCalls[1].votes.find((v) => v.member.name === 'Dan Swafford')!.vote).toBe('no');
  });
});

describe('2024-01-08: the organisational meeting', () => {
  const p = parse('2024-01-08');
  it('finds 15 roll calls', () => expect(p.rollCalls).toHaveLength(15));
  it('refuses the first: the scan prints Dan Swafford twice (six voters on a five-member council)', () => {
    const r = checkRollCall(p.rollCalls[0], ALL5, 5);
    expect(r.ok).toBe(false);
    expect((r as { problems: { cause: string; detail: string }[] }).problems).toContainEqual({ cause: 'duplicate_member', detail: 'Dan Swafford votes 2 times' });
  });
  it('refuses the Clerk-Treasurer appointment: 2-3 with no printed result ("Will revisit")', () => {
    const rc = p.rollCalls[3];
    expect(rc.motion).toMatch(/appoint Noelle Conyer/);
    expect(rc.outcome).toBeNull();
    const r = checkRollCall(rc, ALL5, 5);
    expect((r as { problems: { cause: string }[] }).problems.map((x) => x.cause)).toEqual(['no_result']);
  });
});

describe('controls: one edit to a fixture, one changed answer', () => {
  const base = fx('2024-03-25');
  const once = (from: string, to: string) => {
    expect(base.split(from).length - 1).toBe(1); // the tamper applies, exactly once
    return base.replace(from, to);
  };
  it('a yes turned to no changes that tally and keeps the result', () => {
    const p = parse('2024-03-25', once('Overtime Pay is Calculated for Police Officers. Dan Swafford seconded. Roll call vote:\n              Pamela Samples  — yes;', 'Overtime Pay is Calculated for Police Officers. Dan Swafford seconded. Roll call vote:\n              Pamela Samples  — no;'));
    expect(checkRollCall(p.rollCalls[1], ALL5, 5)).toEqual({ ok: true, tally: { yes: 4, no: 1, abstain: 0 } });
  });
  it('a dropped voter is a count mismatch', () => {
    const p = parse('2024-03-25', once('Policy to Clarify the Town’s  Policy on the Supervision  of Relatives. Pamela Samples\n                  seconded. Roll call vote: Pamela Samples — yes;', 'Policy to Clarify the Town’s  Policy on the Supervision  of Relatives. Pamela Samples\n                  seconded. Roll call vote:'));
    const r = checkRollCall(p.rollCalls[2], ALL5, 5);
    expect((r as { problems: { cause: string }[] }).problems.map((x) => x.cause)).toEqual(['member_count_mismatch']);
  });
  it('a result removed is no_result', () => {
    const p = parse('2024-03-25', once('Swafford - yes. Motion Carries\n', 'Swafford - yes.\n'));
    expect(p.rollCalls[3].outcome).toBeNull();
  });
  it('"Motion fails" on 5-0 is an outcome conflict', () => {
    const p = parse('2024-03-25', once('Swafford - yes. Motion Carries\n', 'Swafford - yes. Motion fails\n'));
    expect((checkRollCall(p.rollCalls[3], ALL5, 5) as { problems: { cause: string }[] }).problems.map((x) => x.cause)).toEqual(['outcome_conflict']);
  });
  it('a vote-shaped run outside every roll call is kept as stray', () => {
    const p = parse('2024-03-25', once('Supervisor Comments', 'Supervisor Comments Trevor Sager — no.'));
    expect(p.strayVotes).toHaveLength(1);
  });
  it('a member who leaves is kept as a note', () => {
    const p = parse('2024-03-25', once('Old Business', 'Old Business Dan Swafford left the meeting at 6:50 p.m.'));
    expect(p.memberNotes.map((n) => n.name)).toEqual(['Dan Swafford']);
  });
  it('without the closed list nothing is a member', () => {
    const p = parseEllettsvilleMinutes(base, { matchName: () => null });
    expect(p.attendance.present).toEqual([]);
    expect(p.rollCalls.every((rc) => rc.votes.length === 0)).toBe(true);
  });
});
