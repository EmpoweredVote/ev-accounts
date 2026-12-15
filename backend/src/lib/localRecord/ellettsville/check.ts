// The checks on one Ellettsville meeting: first the attendance (who was in the room underlies every roll call), then
// each roll call on its own. A failed check refuses; nothing is corrected.
import type { EllettsvilleAttendance, EllettsvilleMinutesParse, EllettsvilleRollCall, EllettsvilleVote } from './minutes.js';

export type EllettsvilleCheckCause =
  | 'unread'
  | 'duplicate_member'
  | 'no_result'
  | 'member_count_mismatch'
  | 'outcome_conflict'
  | 'no_votes';

export type EllettsvilleFileCause = 'other_date' | 'no_attendance' | 'attendance_conflict' | 'attendance_incomplete';

export interface Problem<C extends string> {
  cause: C;
  detail: string;
}

/**
 * The attendance must account for every seated member exactly once: present or absent. `seated` is the canonical name
 * of every member seated on the meeting date. A member named in both lists ("Pamela Samples was absent. Dan Swafford and
 * Trevor Sager Samples were absent.", 2026-03-23) or in neither is a file problem: who was in the room is not known.
 */
export function checkAttendance(parse: EllettsvilleMinutesParse, listedDate: string, seated: string[]): Problem<EllettsvilleFileCause>[] {
  const out: Problem<EllettsvilleFileCause>[] = [];
  if (parse.meetingDate !== listedDate) out.push({ cause: 'other_date', detail: `the text prints ${parse.meetingDate ?? 'no date'}, the listing ${listedDate}` });
  const a: EllettsvilleAttendance = parse.attendance;
  if (a.text === null) {
    out.push({ cause: 'no_attendance', detail: 'no "Members present" paragraph was read' });
    return out;
  }
  const present = a.present.map((r) => r.name!);
  const absent = a.absent.map((r) => r.name!);
  for (const n of new Set([...present, ...absent])) {
    const k = present.filter((x) => x === n).length + absent.filter((x) => x === n).length;
    if (present.includes(n) && absent.includes(n)) out.push({ cause: 'attendance_conflict', detail: `${n} is named both present and absent` });
    else if (k > 1) out.push({ cause: 'attendance_conflict', detail: `${n} is named ${k} times` });
  }
  for (const n of seated) {
    if (!present.includes(n) && !absent.includes(n)) out.push({ cause: 'attendance_incomplete', detail: `${n} is seated but named neither present nor absent` });
  }
  return out;
}

/**
 * One roll call. It passes when every word in it was read, each member votes once, the members who vote are exactly
 * the members present (an "absent" printed in the roll call counts as not voting), the result is printed, and the
 * result is one the tally allows.
 *
 * Outcome rule: "passed" needs more Yes than No. "failed" is flagged only when Yes outnumber No AND reach a majority
 * of the seated council: a council can need a majority of all its members for some measures,
 * so 2-1 with two absent may fail, and is not flagged (the Monroe County rule, monroeCounty/check.ts).
 */
export function checkRollCall(
  rc: EllettsvilleRollCall,
  present: string[],
  seatedCount: number,
): { ok: true; tally: { yes: number; no: number; abstain: number } } | { ok: false; problems: Problem<EllettsvilleCheckCause>[] } {
  const problems: Problem<EllettsvilleCheckCause>[] = [];
  if (rc.unread.length) problems.push({ cause: 'unread', detail: `not read: ${rc.unread.join(' | ')}` });
  if (!rc.votes.length) problems.push({ cause: 'no_votes', detail: 'no "<member> – <vote>" was read' });
  const names = rc.votes.map((v) => v.member.name!);
  for (const n of new Set(names)) {
    const k = names.filter((x) => x === n).length;
    if (k > 1) problems.push({ cause: 'duplicate_member', detail: `${n} votes ${k} times` });
  }
  const voting = new Set(rc.votes.filter((v) => v.vote !== 'absent').map((v) => v.member.name!));
  const missing = present.filter((n) => !voting.has(n));
  const extra = [...voting].filter((n) => !present.includes(n));
  if (missing.length || extra.length) {
    problems.push({
      cause: 'member_count_mismatch',
      detail: [missing.length ? `present but not in the roll call: ${missing.join(', ')}` : '', extra.length ? `in the roll call but not present: ${extra.join(', ')}` : '']
        .filter(Boolean)
        .join('; '),
    });
  }
  const count = (v: EllettsvilleVote) => rc.votes.filter((x) => x.vote === v).length;
  const tally = { yes: count('yes'), no: count('no'), abstain: count('abstain') };
  if (rc.outcome === null) problems.push({ cause: 'no_result', detail: 'no "Motion passes/carries/fails" after the votes' });
  else if (rc.outcome === 'passed' && tally.yes <= tally.no) problems.push({ cause: 'outcome_conflict', detail: `printed passed on ${tally.yes}-${tally.no}` });
  else if (rc.outcome === 'failed' && tally.yes > tally.no && tally.yes > seatedCount / 2) {
    problems.push({ cause: 'outcome_conflict', detail: `printed failed on ${tally.yes}-${tally.no} of ${seatedCount} seated` });
  }
  return problems.length ? { ok: false, problems } : { ok: true, tally };
}
