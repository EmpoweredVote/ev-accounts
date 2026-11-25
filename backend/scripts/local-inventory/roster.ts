/**
 * roster.ts — who sat on one city's council on a given date, and the one resolver from a printed name to a person.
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
  /** Other printed spellings of this person, matched by normName equality only. */
  aliases: z.array(z.string().min(1)).optional(),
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

/** Raw whitespace words of a printed name, with suffix words (Jr., Sr., II…) dropped. Hyphens stay inside a word. */
function rawWords(s: string): string[] {
  return s
    .trim()
    .split(/\s+/)
    .filter((w) => w !== '' && !SUFFIXES.has(normName(w) || w.toLowerCase().replace(/[^a-z]/g, '')));
}

/** A member's surname: the whole last word of the roster name (suffixes dropped), normalised. "José Peña-Ruiz" -> "pena ruiz". */
function surnameOf(name: string): string {
  const w = rawWords(name);
  return w.length === 0 ? '' : normName(w[w.length - 1]);
}

/** The first letter of a member's first name, normalised. */
function firstInitial(name: string): string {
  const w = rawWords(name);
  return w.length === 0 ? '' : normName(w[0].replace(/\./g, '') + 'x').charAt(0);
}

/** A person is the normalised roster name: two rows with the same name are one person at different times. */
export function personKey(m: RosterMember): string {
  return normName(m.name);
}

/** Members seated on `date` (YYYY-MM-DD); both bounds inclusive; roster order kept. */
export function seatedOn(roster: RosterFile, date: string): RosterMember[] {
  return roster.members.filter((m) => m.from <= date && (m.to === null || date <= m.to));
}

export type Resolved = { member: RosterMember } | { error: string };

/**
 * The only way any module turns a printed name into a person. Among the members seated on `date`, in order:
 *   1. the normalised printed name equals the normalised roster name or one of its `aliases`;
 *   2. the printed name is ONLY a surname (one word, hyphens allowed — decided from the raw string), equal to
 *      a member's whole surname;
 *   3. the printed name is an initial and a surname, the initial equal to the member's first initial.
 * Nothing else matches: "Ann Smith" never matches "Mary Ann Smith" unless an alias says so. Two candidates at
 * any step is an error naming both.
 */
export function resolveMember(roster: RosterFile, printedName: string, date: string): Resolved {
  const seated = seatedOn(roster, date);
  const want = normName(printedName);
  if (want === '') return { error: `"${printedName}" has no usable name` };
  const one = (found: RosterMember[], how: string): Resolved | null => {
    if (found.length === 1) return { member: found[0] };
    if (found.length > 1) return { error: `"${printedName}" on ${date} fits ${found.length} seated members${how}: ${found.map((m) => m.name).join(', ')}` };
    return null;
  };
  const exact = one(seated.filter((m) => normName(m.name) === want || (m.aliases ?? []).some((a) => normName(a) === want)), '');
  if (exact) return exact;
  const words = rawWords(printedName);
  if (words.length === 1) {
    const r = one(seated.filter((m) => surnameOf(m.name) === want), ' by surname');
    if (r) return r;
  }
  if (words.length === 2 && /^\p{L}\.?$/u.test(words[0])) {
    const initial = normName(words[0].replace(/\./g, '') + 'x').charAt(0);
    const surname = normName(words[1]);
    const r = one(seated.filter((m) => surnameOf(m.name) === surname && firstInitial(m.name) === initial), ' by initial and surname');
    if (r) return r;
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
