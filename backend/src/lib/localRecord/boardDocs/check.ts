// The gates every BoardDocs minutes vote must pass before it is written, and the cross-check against the agenda's
// motion blocks. Pure: the weekly run and the control re-read both call these.
//
// Per vote (checkVote), every gate runs and every failure is reported:
//   - every printed name resolves to one member seated on the meeting date (names.json + office_terms)
//   - no member is printed twice
//   - the members who voted are exactly the members printed present
//   - the members who voted plus the members printed absent are exactly the members seated that day
//   - the vote prints a result, and the result reads as passed or failed
//   - a "carries" result has more Yeas than Nays
//
// The agenda cross-check (matchAgenda) pairs each agenda motion block with a minutes vote: see its comment for the
// four passes. A block that contradicts a minutes vote refuses it; a block with no minutes vote at all is reported
// (the minutes may have left a vote out: MCCSC 2025-03-25 item 6.05). Minutes votes with no agenda block are normal
// (votes under discussion items, officers, split motions).
import { normaliseName, resolveName, type NameFile, type TermSpan } from '../names.js';
import type { Position } from '../types.js';
import type { AgendaVote } from './agenda.js';
import { HONORIFIC, type BdVote, type BdVoteGroup } from './minutes.js';

export type BoardCheckCause =
  | 'unknown_name'
  | 'not_seated'
  | 'ambiguous_name'
  | 'duplicate_member'
  /** The voters differ from the members printed present. */
  | 'member_count_mismatch'
  /** Voters plus absent members differ from the members seated that day. */
  | 'roster_mismatch'
  | 'no_result'
  | 'outcome_conflict'
  /** An agenda block with this vote's mover and seconder prints a different position for a member. */
  | 'agenda_disagrees';

export interface BoardCheckProblem {
  cause: BoardCheckCause;
  detail: string;
}

export const POSITION: Record<BdVote, Position> = { yes: 'yea', no: 'nay', abstain: 'present' };

export interface MeetingContext {
  date: string;
  names: NameFile;
  terms: TermSpan[];
}

/** A printed name to a politician id, or the problem. */
export function resolveOne(printed: string, ctx: MeetingContext): { id: string } | BoardCheckProblem {
  const r = resolveName(printed.replace(HONORIFIC, ''), ctx.date, ctx.names, ctx.terms);
  if ('politicianId' in r) return { id: r.politicianId };
  return { cause: r.error === 'ambiguous' ? 'ambiguous_name' : r.error, detail: r.detail };
}

/** Members of the names file seated on the date. */
export function seatedOn(ctx: MeetingContext): Set<string> {
  const listed = new Set(ctx.names.members.map((m) => m.politicianId).filter((x): x is string => x !== null));
  return new Set(
    ctx.terms.filter((t) => listed.has(t.politicianId) && t.start <= ctx.date && (t.end === null || ctx.date <= t.end)).map((t) => t.politicianId),
  );
}

export type VoteCheck =
  | { ok: true; votes: { politicianId: string; nameAsPrinted: string; position: Position }[]; tally: { yes: number; no: number; abstain: number }; outcome: 'passed' | 'failed' }
  | { ok: false; problems: BoardCheckProblem[] };

export function checkVote(group: BdVoteGroup, present: string[], absent: string[], ctx: MeetingContext): VoteCheck {
  const problems: BoardCheckProblem[] = [];
  const ids = (list: string[], what: string): Map<string, string> => {
    const out = new Map<string, string>();
    for (const n of list) {
      const r = resolveOne(n, ctx);
      if ('id' in r) out.set(r.id, n);
      else problems.push({ cause: r.cause, detail: `${what} "${n}": ${r.detail}` });
    }
    return out;
  };
  const presentIds = ids(present, 'present');
  const absentIds = ids(absent, 'absent');

  const votes: { politicianId: string; nameAsPrinted: string; position: Position }[] = [];
  const seen = new Map<string, string>();
  for (const v of group.votes) {
    const r = resolveOne(v.nameAsPrinted, ctx);
    if (!('id' in r)) {
      problems.push({ cause: r.cause, detail: `"${v.nameAsPrinted}": ${r.detail}` });
      continue;
    }
    if (seen.has(r.id)) {
      problems.push({ cause: 'duplicate_member', detail: `"${seen.get(r.id)}" and "${v.nameAsPrinted}" are the same member` });
      continue;
    }
    seen.set(r.id, v.nameAsPrinted);
    votes.push({ politicianId: r.id, nameAsPrinted: v.nameAsPrinted, position: POSITION[v.vote] });
  }

  // Only compare rosters when every name resolved: an unresolved name already refuses the vote and would show twice.
  if (!problems.length) {
    const voted = new Set(seen.keys());
    const notVoting = [...presentIds.keys()].filter((id) => !voted.has(id)).map((id) => presentIds.get(id));
    const notPresent = [...voted].filter((id) => !presentIds.has(id)).map((id) => seen.get(id));
    if (notVoting.length || notPresent.length) {
      problems.push({
        cause: 'member_count_mismatch',
        detail: `present but not voting: ${notVoting.join(', ') || 'none'}; voting but not printed present: ${notPresent.join(', ') || 'none'}`,
      });
    }
    const seated = seatedOn(ctx);
    const accounted = new Set([...voted, ...absentIds.keys()]);
    const missing = [...seated].filter((id) => !accounted.has(id));
    const extra = [...accounted].filter((id) => !seated.has(id));
    if (missing.length || extra.length) {
      problems.push({
        cause: 'roster_mismatch',
        detail: `seated but neither voting nor printed absent: ${missing.join(', ') || 'none'}; printed but not seated: ${extra.join(', ') || 'none'}`,
      });
    }
  }

  const tally = {
    yes: group.votes.filter((v) => v.vote === 'yes').length,
    no: group.votes.filter((v) => v.vote === 'no').length,
    abstain: group.votes.filter((v) => v.vote === 'abstain').length,
  };
  if (!group.result || !group.result.outcome) {
    problems.push({ cause: 'no_result', detail: group.result ? `result "${group.result.text}" reads as neither passed nor failed` : 'no result line printed for this vote' });
  } else if (group.result.outcome === 'passed' && tally.yes <= tally.no) {
    problems.push({ cause: 'outcome_conflict', detail: `"${group.result.text}" on ${tally.yes} Yea, ${tally.no} Nay` });
  }
  if (problems.length) return { ok: false, problems };
  for (const [id, n] of absentIds) votes.push({ politicianId: id, nameAsPrinted: n, position: 'absent' });
  return { ok: true, votes, tally, outcome: group.result!.outcome! };
}

/** A person's key for matching: politician id when the name resolves, else the normalised printed name. */
function personKey(name: string | null, ctx: MeetingContext): string {
  if (!name) return '';
  const r = resolveOne(name, ctx);
  return 'id' in r ? r.id : `?${normaliseName(name.replace(HONORIFIC, ''))}`;
}

function positionsKey(votes: { nameAsPrinted: string; vote: BdVote }[], ctx: MeetingContext): string {
  return votes.map((v) => `${personKey(v.nameAsPrinted, ctx)}=${v.vote}`).sort().join(',');
}

export interface AgendaMatch {
  /** Minutes vote index -> the agenda block that prints the same mover, seconder and positions. Only these take the block's title. */
  matched: Map<number, AgendaVote>;
  /** Minutes vote index -> an agenda block with the same positions but another mover or seconder: the vote is accounted for. */
  accounted: Map<number, AgendaVote>;
  /** Minutes votes an agenda block with the same mover and seconder contradicts on a member's position. */
  disputed: Map<number, { blocks: AgendaVote[]; detail: string }>;
  /** Agenda blocks with no minutes vote. */
  missing: AgendaVote[];
}

/**
 * Pair the agenda's motion blocks with the minutes' votes, in three passes over what is left:
 *   1. same mover, seconder and every member's position: matched (the vote takes the agenda item's title);
 *   2. same mover and seconder, different positions: disputed. Every unpaired minutes vote with that mover and
 *      seconder is refused, since which one the block means cannot be told, and two leftover blocks with one mover
 *      and seconder both dispute them all (MCCSC 2026-07-28 items 6.04 and 6.05: the agenda prints Pirani abstaining
 *      on 6.05, the minutes print Jester);
 *   3. same positions, another mover or seconder: accounted for. The two records often name a different mover or
 *      seconder for one vote (2026-06-23 Policy 5136: seconded by Hennessey in the agenda, by Wyatt in the minutes);
 *      the run writes positions, not movers, so this is no conflict. No title is taken: with unanimous votes the
 *      pairing is not unique. Anything still left is missing from the minutes (2025-03-25 item 6.05).
 * Pass 2 comes before pass 3 because pass 3 pairs a unanimous block with ANY unpaired unanimous vote, and so would
 * hide a disagreement whenever a spare one exists (the tamper control on 2026-10-27 Donations showed it: the merged
 * 5.05/5.06 block leaves one spare). The cost: an agenda block whose mover and seconder differ from its own minutes
 * vote, while another unpaired vote has them, refuses that other vote. Measured on 2025-2026: see the stand-in run.
 */
export function matchAgenda(groups: BdVoteGroup[], blocks: AgendaVote[], ctx: MeetingContext): AgendaMatch {
  const out: AgendaMatch = { matched: new Map(), accounted: new Map(), disputed: new Map(), missing: [] };
  const g = groups.map((x) => ({
    index: x.index,
    movers: `${personKey(x.motion?.mover ?? null, ctx)}|${personKey(x.motion?.seconder ?? null, ctx)}`,
    positions: positionsKey(x.votes, ctx),
  }));
  const b = blocks.map((x) => ({ block: x, movers: `${personKey(x.mover, ctx)}|${personKey(x.seconder, ctx)}`, positions: positionsKey(x.votes, ctx) }));
  const used = new Set<number>();
  const take = (pred: (x: (typeof g)[number]) => boolean) => {
    const hit = g.find((x) => !used.has(x.index) && pred(x));
    if (hit) used.add(hit.index);
    return hit;
  };
  let left = b.filter((x) => {
    const hit = take((y) => y.movers === x.movers && y.positions === x.positions);
    if (hit) out.matched.set(hit.index, x.block);
    return !hit;
  });
  // Pass 2 claims nothing: two leftover blocks with one mover and seconder both dispute every unpaired vote with
  // that mover and seconder, so a report never names one block where another is the one meant.
  left = left.filter((x) => {
    const hits = x.block.mover ? g.filter((y) => !used.has(y.index) && y.movers === x.movers) : [];
    for (const h of hits) {
      const d = out.disputed.get(h.index) ?? { blocks: [], detail: `the minutes print ${h.positions}` };
      d.blocks.push(x.block);
      d.detail += `; agenda item ${x.block.items.join(', ')} prints ${x.positions}`;
      out.disputed.set(h.index, d);
    }
    return !hits.length;
  });
  for (const i of out.disputed.keys()) used.add(i);
  for (const x of left) {
    const hit = take((y) => y.positions === x.positions);
    if (hit) out.accounted.set(hit.index, x.block);
    else out.missing.push(x.block);
  }
  return out;
}
