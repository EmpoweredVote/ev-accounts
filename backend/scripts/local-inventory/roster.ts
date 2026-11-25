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
  /**
   * Other printed spellings of this person. An alias matches only the whole printed string (`printedForm`
   * equality, every token kept); it never takes part in the bare-surname or initial-and-surname steps.
   */
  aliases: z.array(z.string().min(1)).optional(),
  /**
   * Who this row is, when the name alone cannot say: two different people with truly identical printed names,
   * or a father and son in one seat. Rows with the same person_id are one person; without one, the person is the
   * full roster name.
   */
  person_id: z.string().min(1).optional(),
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

/**
 * A printed name with every token kept: accents and case folded, apostrophes deleted, other punctuation to a
 * space, whitespace collapsed. "B. Smith" and "b smith" are one form; "A. Smith" and "Pat Smith Jr." keep their
 * initial and suffix. The form an alias is matched in, and the form a person key is built from.
 */
export function printedForm(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['\u2018\u2019]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * A person: the row's `person_id` when it has one, otherwise the FULL roster name (every token, generational
 * suffix and middle initials kept). Two rows with the same key are one person at different times, so "Pat Smith
 * Sr." and "Pat Smith Jr." are two people, and two "John Lee"s with different person_ids are two people.
 */
export function personKey(m: RosterMember): string {
  return m.person_id?.trim() ? `id:${m.person_id.trim()}` : printedForm(m.name);
}

/** The full name with any generational suffix (Jr, Sr, II, III, IV) removed: the part a father and son share. */
function withoutSuffix(name: string): string {
  return printedForm(name)
    .split(' ')
    .filter((t) => !SUFFIXES.has(t))
    .join(' ');
}

const overlaps = (a: RosterMember, b: RosterMember): boolean => (a.to === null || b.from <= a.to) && (b.to === null || a.from <= b.to);

/** Members seated on `date` (YYYY-MM-DD); both bounds inclusive; roster order kept. */
export function seatedOn(roster: RosterFile, date: string): RosterMember[] {
  return roster.members.filter((m) => m.from <= date && (m.to === null || date <= m.to));
}

export type Resolved = { member: RosterMember } | { error: string };

/** The generational suffix tokens of a name ("jr", "sr", "ii"…), in order, joined; '' when it carries none. */
function suffixOf(s: string): string {
  return printedForm(s)
    .split(' ')
    .filter((t) => SUFFIXES.has(t))
    .join(' ');
}

/**
 * A printed name's surname as printed: its last word once suffix words are dropped. "A. Smith" -> "Smith",
 * "Pat Park Jr." -> "Park". The word a saved text must hold for that person.
 */
export function surnameAsPrinted(s: string): string {
  const w = rawWords(s);
  return w.length === 0 ? '' : w[w.length - 1].replace(/[.,;:]+$/, '');
}

/** Does `text` hold `word` as a whole word (accents, case and punctuation folded, as `printedForm` does)? */
export function holdsWord(text: string, word: string): boolean {
  const w = printedForm(word);
  return w !== '' && ` ${printedForm(text)} `.includes(` ${w} `);
}

type Step = 'full name' | 'name' | 'surname' | 'initial and surname';
interface StepHit { member: RosterMember; step: Step; loose: boolean }

/**
 * Every candidate the name steps give for `printedName` (aliases take no part), each with the step that found it:
 *   full name — the full-token key (every word, middle initials and generational suffix kept) is equal;
 *   name      — the normalised name is equal (middle initials aside) and the suffix agrees: a printed suffix must
 *               be the member's own; a printed name with no suffix fits a member who has one (`loose`);
 *   surname   — the printed name is ONLY a surname (one word, hyphens allowed), equal to the member's whole surname;
 *   initial and surname — an initial and a surname, the initial equal to the member's first initial.
 * A printed suffix must be the member's in every step. `suffixMiss` lists members the printed name would fit
 * but for a suffix none of them carries.
 */
function nameStepHits(printedName: string, members: RosterMember[]): { hits: StepHit[]; suffixMiss: RosterMember[] } {
  const want = normName(printedName);
  const asPrinted = printedForm(printedName);
  const ps = suffixOf(printedName);
  const hits: StepHit[] = [];
  const suffixMiss: RosterMember[] = [];
  const consider = (m: RosterMember, step: Step) => {
    const ms = suffixOf(m.name);
    if (ps !== '' && ms !== ps) {
      suffixMiss.push(m);
      return;
    }
    hits.push({ member: m, step, loose: ps === '' && ms !== '' });
  };
  const words = rawWords(printedName);
  for (const m of members) {
    if (want === '') break;
    if (printedForm(m.name) === asPrinted) hits.push({ member: m, step: 'full name', loose: false });
    else if (normName(m.name) === want) consider(m, 'name');
    else if (words.length === 1 && surnameOf(m.name) === want) consider(m, 'surname');
    else if (words.length === 2 && /^\p{L}\.?$/u.test(words[0]) && surnameOf(m.name) === normName(words[1]) && firstInitial(m.name) === normName(words[0].replace(/\./g, '') + 'x').charAt(0)) consider(m, 'initial and surname');
  }
  return { hits, suffixMiss };
}

const STEP_ORDER: Step[] = ['full name', 'name', 'surname', 'initial and surname'];

/**
 * Other members (not `holder`) an alias of `holder` would also fit by a name step. When the alias is the holder's
 * own name (suffix dropped), two fits do not count: a loose fit (the printed name drops a suffix the other member
 * carries), and, when the holder carries a suffix, the other member's own unsuffixed full name. That alias is how a
 * runner settles a bare "Pat Park" with a father and son seated together, whichever of them carries a suffix.
 */
function aliasCollisions(alias: string, holder: RosterMember, others: RosterMember[]): StepHit[] {
  const own = normName(holder.name) === normName(alias);
  const holderSuffixed = suffixOf(holder.name) !== '';
  return nameStepHits(alias, others.filter((o) => personKey(o) !== personKey(holder))).hits.filter((h) => !(own && (h.loose || (holderSuffixed && h.step === 'full name'))));
}

/**
 * The only way any module turns a printed name into a person. Among the members seated on `date`:
 *   0. an alias equal to the whole printed string (`printedForm`: "B. Smith" never equals "A. Smith"). It wins only
 *      when no OTHER seated member fits the printed name by a name step; otherwise it is an error naming both.
 *   1. the full-token name (every word, generational suffix kept); then the normalised name with the suffix
 *      agreeing ("Pat Park Jr." is only Jr.; a bare "Pat Park" with Sr. and Jr. seated fits both, and so does a bare
 *      "Pat Park" with "Pat Park" and "Pat Park Jr." seated: the full-name hit does not win over the namesake);
 *   2. the printed name is ONLY a surname (one word, hyphens allowed — decided from the raw string), equal to
 *      a member's whole surname;
 *   3. the printed name is an initial and a surname, the initial equal to the member's first initial.
 * A printed suffix that no seated member it would otherwise fit carries is an error, never a match to the other.
 * Nothing else matches: "Ann Smith" never matches "Mary Ann Smith" unless an alias says so. Two candidates at
 * any step is an error naming both.
 */
export function resolveMember(roster: RosterFile, printedName: string, date: string): Resolved {
  const seated = seatedOn(roster, date);
  if (normName(printedName) === '') return { error: `"${printedName}" has no usable name` };
  const asPrinted = printedForm(printedName);
  const aliasHits = seated.filter((m) => (m.aliases ?? []).some((a) => printedForm(a) === asPrinted));
  if (aliasHits.length > 1) return { error: `"${printedName}" on ${date} is an alias of ${aliasHits.length} seated members: ${aliasHits.map((m) => m.name).join(', ')}` };
  if (aliasHits.length === 1) {
    const holder = aliasHits[0];
    const clash = aliasCollisions(printedName, holder, seated);
    if (clash.length === 0) return { member: holder };
    return { error: `"${printedName}" on ${date} is an alias of ${holder.name} but also fits ${clash.map((h) => `${h.member.name} (by ${h.step})`).join(', ')}: fix the alias or the roster` };
  }
  const { hits, suffixMiss } = nameStepHits(printedName, seated);
  for (const step of STEP_ORDER) {
    const found = hits.filter((h) => h.step === step).map((h) => h.member);
    // A bare "Pat Lee" is the unsuffixed member's full name, but it also fits a seated "Pat Lee Jr." (or Sr.) with
    // the suffix dropped: as ambiguous as with both suffixed, unless an alias settled it above.
    const namesakes = step === 'full name' && found.length === 1 ? hits.filter((h) => h.step === 'name' && h.loose).map((h) => h.member) : [];
    if (namesakes.length > 0) {
      const both = seated.filter((m) => m === found[0] || namesakes.includes(m));
      return { error: `"${printedName}" on ${date} fits ${both.length} seated members: ${both.map((m) => m.name).join(', ')} (${namesakes.map((m) => `${m.name} with its suffix dropped`).join(', ')}): add an own-name alias to one of them only if the record never prints the other one bare; if it prints both bare, those votes cannot be used` };
    }
    if (found.length === 1) return { member: found[0] };
    if (found.length > 1) return { error: `"${printedName}" on ${date} fits ${found.length} seated members${step === 'full name' || step === 'name' ? '' : ` by ${step}`}: ${found.map((m) => m.name).join(', ')}` };
  }
  if (suffixMiss.length > 0) {
    return { error: `"${printedName}" on ${date} carries the suffix "${suffixOf(printedName)}", which no member seated on ${date} carries (it would otherwise fit ${suffixMiss.map((m) => m.name).join(', ')}): add an alias if the record prints it so` };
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
      if (personKey(a) !== personKey(b)) continue;
      if (overlaps(a, b)) errors.push(`members[${i}] and members[${j}]: "${a.name}" has overlapping dates`);
    }
  }
  // Back-to-back terms in one seat whose names differ only by a generational suffix (or one has none): by name
  // alone this could be one person who began or stopped printing "Jr.", or a father and son. Ask, never guess.
  const bySeat = new Map<string, number[]>();
  ms.forEach((m, i) => bySeat.set(m.seat, [...(bySeat.get(m.seat) ?? []), i]));
  for (const [seat, idx] of bySeat) {
    const order = [...idx].sort((x, y) => ms[x].from.localeCompare(ms[y].from));
    for (let k = 0; k + 1 < order.length; k++) {
      const a = ms[order[k]];
      const b = ms[order[k + 1]];
      if (a.person_id || b.person_id) continue;
      if (printedForm(a.name) === printedForm(b.name) || withoutSuffix(a.name) !== withoutSuffix(b.name)) continue;
      errors.push(`members[${order[k]}] "${a.name}" and members[${order[k + 1]}] "${b.name}" hold seat ${seat} back to back and differ only by a generational suffix: ambiguous by name alone — give each row a person_id`);
    }
  }
  // A person_id names one person: rows sharing it carry one full name, or one row's name is an alias of the other.
  for (let i = 0; i < ms.length; i++) {
    for (let j = i + 1; j < ms.length; j++) {
      const a = ms[i];
      const b = ms[j];
      if (!a.person_id?.trim() || a.person_id.trim() !== b.person_id?.trim()) continue;
      const named = (x: RosterMember, y: RosterMember) => (x.aliases ?? []).some((al) => printedForm(al) === printedForm(y.name));
      if (printedForm(a.name) === printedForm(b.name) || named(a, b) || named(b, a)) continue;
      errors.push(`members[${i}] "${a.name}" and members[${j}] "${b.name}" share person_id "${a.person_id.trim()}" but name two people: give each its own person_id, or list one name as the other's alias`);
    }
  }
  // An alias may not capture another member seated at an overlapping time: run the name steps on the alias
  // against every other such member, and refuse it if any would resolve to them.
  ms.forEach((m, i) => {
    for (const a of m.aliases ?? []) {
      for (const h of aliasCollisions(a, m, ms.filter((o) => overlaps(m, o)))) {
        errors.push(
          h.step === 'surname'
            ? `members[${i}] ${m.name}: alias "${a}" is a bare surname that ${h.member.name}, seated at an overlapping time, also has`
            : `members[${i}] ${m.name}: alias "${a}" also fits ${h.member.name}, seated at an overlapping time, by ${h.step}`,
        );
      }
    }
  });
  return { ok: errors.length === 0, errors };
}
