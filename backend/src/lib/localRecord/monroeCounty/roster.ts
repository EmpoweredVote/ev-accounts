// The roster check: the members a meeting's masthead prints must be exactly the members seated on the meeting date,
// by the terms the job reads (office_terms). A meeting that fails it is not written at all.
//
// It covers both cases of 2026-12-10:
//   - 2025-01-14 prints "Vacant" for the seat Liz Feitl took on 2025-01-19. Six printed, six seated: it passes. Had
//     the masthead printed her, it would be refused.
//   - Trent Deckard leaves on 2027-01-01. Until the database closes his term, he is still "seated" in 2027, so a 2027
//     masthead that prints his successor is refused both ways (an unknown printed name, a seated member not printed).
//     The cities.json hold (holdFrom) stops 2027 meetings before this check is reached; this is the second guard.
import { resolveName, type NameFile, type TermSpan } from '../names.js';
import type { MastheadMember } from './types.js';

/** Problems, one line each; empty when the masthead is the seated council. A "Vacant" seat is not a member. */
export function checkRoster(
  date: string,
  masthead: MastheadMember[],
  names: NameFile,
  terms: TermSpan[],
): string[] {
  const problems: string[] = [];
  const printed = new Set<string>();
  for (const m of masthead) {
    const r = resolveName(m.fullName, date, names, terms);
    if ('politicianId' in r) printed.add(r.politicianId);
    else if (r.error === 'not_seated') problems.push(`${m.fullName}: printed in the masthead, but no term on ${date}`);
    else problems.push(`${m.fullName}: printed in the masthead, but ${r.error}: ${r.detail}`);
  }
  for (const member of names.members) {
    const id = member.politicianId;
    if (id === null || printed.has(id)) continue;
    const seated = terms.some((t) => t.politicianId === id && t.start <= date && (t.end === null || date <= t.end));
    if (seated) problems.push(`${member.variants[0]} (${id}): seated on ${date}, but not printed in the masthead`);
  }
  return problems;
}
