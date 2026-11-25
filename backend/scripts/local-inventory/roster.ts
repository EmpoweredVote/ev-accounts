/**
 * roster.ts — who sat on one city's council on a given date, and name matching against that list.
 *
 * A roster is a dated list of council members, each with a source. A printed vote name is matched only
 * against the members seated on the meeting date, so a person who left (or has not yet arrived) never
 * matches. Pure: no db.js import, no network, no filesystem.
 */
import { z } from 'zod';

const DateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD');

export const RosterMemberSchema = z.object({
  name: z.string().min(1),
  seat: z.string().min(1),
  from: DateSchema,
  /** null = still sitting. */
  to: DateSchema.nullable(),
  source_url: z.string().min(1),
  store_path: z.string().min(1),
});

export const RosterFileSchema = z.object({
  city: z.object({
    name: z.string().min(1),
    state: z.string().regex(/^[A-Z]{2}$/, 'state must be a two-letter USPS code'),
    scope: z.string().regex(/^place:\d{7}$/, 'scope must be place:<7 digits>'),
  }),
  members: z.array(RosterMemberSchema),
});

export type RosterFile = z.infer<typeof RosterFileSchema>;
export type RosterMember = z.infer<typeof RosterMemberSchema>;

const SUFFIXES = new Set(['jr', 'sr', 'ii', 'iii', 'iv']);

/** NFD, no accents, lower case, apostrophes deleted, other punctuation to a space, no suffixes, no single-letter tokens, single spaces. */
export function normName(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['\u2018\u2019]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !SUFFIXES.has(t))
    .join(' ');
}

/** The tokens normName works from, but with single-letter tokens kept (needed to read "J. Smith"). */
function printedTokens(s: string): string[] {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['\u2018\u2019]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 0 && !SUFFIXES.has(t));
}

/** Members seated on `date` (YYYY-MM-DD); both bounds inclusive; roster order kept. */
export function seatedOn(roster: RosterFile, date: string): RosterMember[] {
  return roster.members.filter((m) => m.from <= date && (m.to === null || date <= m.to));
}

export function matchMember(
  roster: RosterFile,
  printedName: string,
  date: string,
): { member: RosterMember } | { error: string } {
  const seated = seatedOn(roster, date);
  const want = normName(printedName);
  if (want === '') return { error: `"${printedName}" has no usable name` };

  const exact = seated.filter((m) => normName(m.name) === want);
  if (exact.length === 1) return { member: exact[0] };
  if (exact.length > 1) {
    return { error: `"${printedName}" on ${date} fits ${exact.length} seated members: ${exact.map((m) => m.name).join(', ')}` };
  }

  // Fallback: the printed name is a surname, or an initial and a surname, never a different first name.
  // The surname must match as whole trailing tokens of the member's name; an initial must fit that
  // member's first name.
  const wantTokens = want.split(' ');
  const initial = printedTokens(printedName)[0]?.length === 1 ? printedTokens(printedName)[0] : null;
  const bySurname = seated.filter((m) => {
    const t = normName(m.name).split(' ');
    const tail = t.slice(t.length - wantTokens.length);
    return t.length >= wantTokens.length && tail.join(' ') === want && (initial === null || t[0][0] === initial);
  });
  if (bySurname.length === 1) return { member: bySurname[0] };
  if (bySurname.length > 1) {
    return {
      error: `"${printedName}" on ${date} fits ${bySurname.length} seated members by surname: ${bySurname.map((m) => m.name).join(', ')}`,
    };
  }
  return { error: `"${printedName}" on ${date} matches no seated member (${seated.length} seated)` };
}

export function validateRoster(r: unknown): { ok: boolean; errors: string[] } {
  const parsed = RosterFileSchema.safeParse(r);
  if (!parsed.success) {
    return { ok: false, errors: parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`) };
  }
  const ms = parsed.data.members;
  const errors: string[] = [];
  ms.forEach((m, i) => {
    if (m.to !== null && m.from > m.to) errors.push(`members[${i}] ${m.name}: from ${m.from} is after to ${m.to}`);
  });
  for (let i = 0; i < ms.length; i++) {
    for (let j = i + 1; j < ms.length; j++) {
      const a = ms[i];
      const b = ms[j];
      if (normName(a.name) !== normName(b.name)) continue;
      const aEndsAfterBStarts = a.to === null || b.from <= a.to;
      const bEndsAfterAStarts = b.to === null || a.from <= b.to;
      if (aEndsAfterBStarts && bEndsAfterAStarts) {
        errors.push(`members[${i}] and members[${j}]: "${a.name}" has overlapping dates`);
      }
    }
  }
  return { ok: errors.length === 0, errors };
}
