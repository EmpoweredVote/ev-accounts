/**
 * leadershipDrift/plan — decide which changes the weekly job may WRITE, and hold everything else for a person.
 * Pure: no database, no network. src/lib/leadershipDrift/index.ts resolves people and runs the writes.
 *
 * The rules (agreed 2026-11-29; each has a positive control in plan.test.ts):
 *  1. Two sources must agree. A role changes only when congress-legislators AND the chamber's official page (and
 *     clerk.house.gov, when its panel lists the role) name the same people. Otherwise it is held and mailed. This is
 *     the Hern/Obernolte case: congress-legislators was wrong for 7 months and the pages were right.
 *  2. Known titles only. A new row needs a known role_kind and, for a party caucus role, a known party-free
 *     public_title (TITLE_META, from CA_0443/CA_0444). An unknown title is held for a person to word.
 *  3. Never delete. A change ends the old row (is_current = false, end_date) and inserts a new one. Only federal rows
 *     this job or CA_0443/CA_0444 wrote are ever ended (OWNED_SOURCE); CA_0442's local rows are never even read.
 *  4. A blank page is a broken page. Any source with no verdict stops the whole run, and so does a run that would end
 *     more than MAX_ENDS_OUTSIDE_NEW_CONGRESS rows outside January of an odd year (a new Congress).
 *  5. Clean person match (decidePeople): the bioguide id resolves to exactly one politician who holds a current seat in
 *     that chamber, and whose name matches the official page. Otherwise the role is held.
 *  6. Every write is reported (index.ts mails the list, with both sources, even when all went well).
 */
import {
  namesMatch,
  samePerson,
  showHolder,
  type Chamber,
  type Holder,
  type SourceReading,
} from './rules.js';

export interface OurFullRow {
  id: string;
  politicianId: string | null;
  chamber: Chamber;
  title: string;
  roleKind: string;
  publicTitle: string | null;
  source: string | null;
  startDate: Date | null;
  bioguide: string | null;
  fullName: string;
}

/** Where a role's wording comes from. `their` is filled per holder: "their party's" or "their caucus's". */
export interface TitleMeta {
  roleKind: 'chamber_office' | 'party_caucus';
  /** For party_caucus: the shown title with a `{their}` slot. */
  publicTitle?: string;
}

/** Every title CA_0443/CA_0444 worded. A title not here is held (rule 2). */
export const TITLE_META: Record<string, TitleMeta> = {
  'Speaker of the House': { roleKind: 'chamber_office' },
  'House Majority Leader': { roleKind: 'chamber_office' },
  'House Majority Whip': { roleKind: 'chamber_office' },
  'House Minority Leader': { roleKind: 'chamber_office' },
  'House Minority Whip': { roleKind: 'chamber_office' },
  'Assistant House Minority Leader': { roleKind: 'chamber_office' },
  'President Pro Tempore of the Senate': { roleKind: 'chamber_office' },
  'Senate Majority Leader': { roleKind: 'chamber_office' },
  'Senate Majority Whip': { roleKind: 'chamber_office' },
  'Senate Minority Leader': { roleKind: 'chamber_office' },
  'Senate Minority Whip': { roleKind: 'chamber_office' },
  'House Republican Conference Chair': { roleKind: 'party_caucus', publicTitle: 'Chair of {their} House caucus' },
  'House Republican Policy Committee Chair': { roleKind: 'party_caucus', publicTitle: 'Chair of {their} House policy committee' },
  'House Democratic Caucus Chair': { roleKind: 'party_caucus', publicTitle: 'Chair of {their} House caucus' },
  'House Democratic Caucus Vice Chair': { roleKind: 'party_caucus', publicTitle: 'Vice Chair of {their} House caucus' },
  'Senate Republican Conference Chair': { roleKind: 'party_caucus', publicTitle: 'Chair of {their} Senate caucus' },
  'Senate Republican Conference Vice Chair': { roleKind: 'party_caucus', publicTitle: 'Vice Chair of {their} Senate caucus' },
  'Senate Republican Policy Committee Chair': { roleKind: 'party_caucus', publicTitle: 'Chair of {their} Senate policy committee' },
  'Senate Democratic Steering Committee Chair': {
    roleKind: 'party_caucus', publicTitle: 'Chair of {their} Senate steering and policy committee',
  },
  'Senate Democratic Strategic Communications Committee Chair': {
    roleKind: 'party_caucus', publicTitle: 'Chair of {their} Senate strategic communications committee',
  },
  'Senate Democratic Conference Vice Chair': { roleKind: 'party_caucus', publicTitle: 'Vice Chair of {their} Senate caucus' },
  'Senate Democratic Outreach Chair': { roleKind: 'party_caucus', publicTitle: 'Chair of {their} Senate outreach committee' },
  'Senate Democratic Outreach Vice Chair': { roleKind: 'party_caucus', publicTitle: 'Vice Chair of {their} Senate outreach committee' },
  'Senate Democratic Conference Secretary': { roleKind: 'party_caucus', publicTitle: 'Secretary of {their} Senate caucus' },
  'Senate Democratic Conference Deputy Secretary': {
    roleKind: 'party_caucus', publicTitle: 'Deputy Secretary of {their} Senate caucus',
  },
};

/** "their party's" for a party member, "their caucus's" for an independent who sits with a caucus (Sanders). */
export function theirWord(party: string | undefined): string | null {
  if (!party) return null;
  if (/^independent$/i.test(party)) return "their caucus's";
  if (/^(republican|democrat|democratic)$/i.test(party)) return "their party's";
  return null;
}

/** Rows rule 3 lets the job end: CA_0444's, the two older congress-legislators rows CA_0443 audited, and its own. */
export const OWNED_SOURCE = /(\| CA_0444$|^congress-legislators$|\| leadership-drift \d{4}-\d{2}-\d{2}$)/;

export const MAX_ENDS_OUTSIDE_NEW_CONGRESS = 3;

/** January of an odd year: a new Congress convenes, and most leadership turns over at once. */
export const inNewCongressWindow = (d: Date) => d.getUTCMonth() === 0 && d.getUTCFullYear() % 2 === 1;

export const OFFICIAL_PAGE: Record<Chamber, string> = { senate: 'senate.gov', house: 'house.gov' };
const PRIMARY = 'congress-legislators';
const PARTIAL = 'clerk.house.gov';

export interface PlannedInsert {
  chamber: Chamber;
  title: string;
  roleKind: 'chamber_office' | 'party_caucus';
  publicTitle: string | null;
  /** From congress-legislators (it carries the id). */
  holder: Holder;
  /** The same person as the official page prints them. */
  officialHolder: Holder;
  startDate: string;
  source: string;
}

export interface PlannedEnd {
  row: OurFullRow;
  endDate: string;
}

export interface RoleChange {
  chamber: Chamber;
  title: string;
  ends: PlannedEnd[];
  inserts: PlannedInsert[];
  /** What each source said, for the report. */
  evidence: string;
}

export interface Hold {
  chamber: Chamber;
  title: string;
  reason: string;
}

export interface Plan {
  changes: RoleChange[];
  holds: Hold[];
  /** Set when nothing may be written this run (rule 4). */
  stop?: string;
}

const ymd = (d: Date) => d.toISOString().slice(0, 10);
const list = (hs: Holder[]) => (hs.length ? hs.map(showHolder).join(', ') : 'nobody');
const sameSet = (a: Holder[], b: Holder[]) =>
  a.every((x) => b.some((y) => samePerson(x, y))) && b.every((y) => a.some((x) => samePerson(x, y)));

export function planChanges(ours: OurFullRow[], sources: SourceReading[], today: Date): Plan {
  const plan: Plan = { changes: [], holds: [] };
  const blind = sources.filter((s) => s.blind);
  if (blind.length) {
    plan.stop = `no verdict from ${blind.map((s) => `${s.source} (${s.blind})`).join('; ')}`;
    return plan;
  }
  const by = (name: string) => sources.find((s) => s.source === name);
  const primary = by(PRIMARY);
  if (!primary) {
    plan.stop = `${PRIMARY} was not read`;
    return plan;
  }
  const todayYmd = ymd(today);

  const keys = new Map<string, { chamber: Chamber; title: string }>();
  const add = (chamber: Chamber, title: string) => keys.set(`${chamber}|${title}`, { chamber, title });
  for (const r of ours) add(r.chamber, r.title);
  for (const r of primary.roles) add(r.chamber, r.title);
  for (const c of ['house', 'senate'] as const) for (const r of by(OFFICIAL_PAGE[c])?.roles ?? []) if (r.chamber === c) add(c, r.title);

  for (const { chamber, title } of [...keys.values()].sort((a, b) => a.chamber.localeCompare(b.chamber) || a.title.localeCompare(b.title))) {
    const official = by(OFFICIAL_PAGE[chamber]);
    if (!official) {
      plan.holds.push({ chamber, title, reason: `${OFFICIAL_PAGE[chamber]} was not read` });
      continue;
    }
    const pick = (s: SourceReading | undefined) =>
      (s?.roles ?? []).filter((r) => r.chamber === chamber && r.title === title);
    const aRoles = pick(primary);
    const aH = aRoles.map((r) => r.holder);
    const pH = pick(official).map((r) => r.holder);
    const clerk = chamber === 'house' ? by(PARTIAL) : undefined;
    const cRoles = pick(clerk);
    const cH = cRoles.length ? cRoles.map((r) => r.holder) : null;
    const oRows = ours.filter((r) => r.chamber === chamber && r.title === title);
    const oH: Holder[] = oRows.map((r) => ({ bioguide: r.bioguide, name: r.fullName, alt: [] }));

    const evidence =
      `${PRIMARY}: ${list(aH)}; ${official.source}: ${list(pH)}` + (cH ? `; ${PARTIAL}: ${list(cH)}` : '') + `; ours: ${list(oH)}`;

    // Rule 1: congress-legislators and the official page(s) must name the same people.
    const agree = sameSet(aH, pH) && (cH === null || sameSet(aH, cH));
    if (agree && sameSet(oH, aH)) continue; // nothing to do
    if (!agree) {
      if (!sameSet(oH, pH)) plan.holds.push({ chamber, title, reason: `the sources disagree — ${evidence}` });
      continue; // ours already matches the official page: nothing to write, and the mail reports the disagreement
    }

    const incoming = aRoles.filter((r) => !oH.some((h) => samePerson(h, r.holder)));
    const leaving = oRows.filter((r) => !aH.some((h) => samePerson(h, { bioguide: r.bioguide, name: r.fullName, alt: [] })));

    // Rule 3: only rows this job owns may be ended.
    const foreign = leaving.filter((r) => !OWNED_SOURCE.test(r.source ?? ''));
    if (foreign.length) {
      plan.holds.push({
        chamber, title,
        reason: `the row to end was not written by CA_0443/CA_0444 or this job (source "${foreign.map((r) => r.source ?? 'NULL').join('", "')}") — ${evidence}`,
      });
      continue;
    }

    // Rule 2: a new row needs a known role_kind and, for a caucus role, a party-free title worded for this holder.
    const inserts: PlannedInsert[] = [];
    let held: string | null = null;
    for (const r of incoming) {
      const meta = TITLE_META[title];
      if (!meta) {
        held = `"${title}" is not a title CA_0443/CA_0444 worded; a person must choose its role_kind and public title — ${evidence}`;
        break;
      }
      let publicTitle: string | null = null;
      if (meta.roleKind === 'party_caucus') {
        const their = theirWord(r.holder.party);
        if (!their || !meta.publicTitle) {
          held = `cannot word the public title for ${showHolder(r.holder)} (party "${r.holder.party ?? 'unknown'}") — ${evidence}`;
          break;
        }
        publicTitle = meta.publicTitle.replace('{their}', their);
      }
      const officialHolder = pick(official).map((x) => x.holder).find((h) => samePerson(h, r.holder));
      if (!officialHolder || !r.holder.bioguide) {
        held = `${showHolder(r.holder)} has no bioguide id or no match on ${official.source} — ${evidence}`;
        break;
      }
      const start = r.start && r.start <= todayYmd ? r.start : todayYmd;
      inserts.push({
        chamber, title, roleKind: meta.roleKind, publicTitle, holder: r.holder, officialHolder, startDate: start,
        source: `${PRIMARY} + ${official.source}${cH ? ` + ${PARTIAL}` : ''} | leadership-drift ${todayYmd}`,
      });
    }
    if (held) {
      plan.holds.push({ chamber, title, reason: held });
      continue;
    }

    // The change date: the incoming holder's start when the source gives one after the old row began, else today.
    const ends = leaving.map((row) => {
      const s = inserts.map((i) => i.startDate).sort().at(-1);
      const rowStart = row.startDate ? ymd(row.startDate) : '0000-00-00';
      return { row, endDate: s && s > rowStart ? s : todayYmd };
    });
    plan.changes.push({ chamber, title, ends, inserts, evidence });
  }

  // Rule 4: a run that would end many roles outside a new Congress is more likely a broken read than a real turnover.
  const nEnds = plan.changes.reduce((n, c) => n + c.ends.length, 0);
  if (nEnds > MAX_ENDS_OUTSIDE_NEW_CONGRESS && !inNewCongressWindow(today)) {
    plan.stop = `the run would end ${nEnds} roles outside a new Congress (more than ${MAX_ENDS_OUTSIDE_NEW_CONGRESS}); nothing written`;
  }
  return plan;
}

/** What the database says about a bioguide id (rule 5). */
export interface PersonRecord {
  bioguide: string;
  /** Politicians with this bioguide id. */
  matches: Array<{ id: string; fullName: string; seatedHouse: boolean; seatedSenate: boolean }>;
}

export interface ResolvedInsert extends PlannedInsert {
  politicianId: string;
  dbName: string;
}

/**
 * Rule 5. Each incoming holder's bioguide id must resolve to exactly one politician, seated in that chamber, whose
 * name matches the official page. When the page identifies people by bioguide id (senate.gov), a formal-name
 * difference ("Charles E." / "Chuck") is accepted if the name matches congress-legislators' spellings. A role with
 * any failing holder is held whole, so an old holder is never ended without the new one being written.
 */
export function decidePeople(plan: Plan, people: Map<string, PersonRecord>): { changes: Array<Omit<RoleChange, 'inserts'> & { inserts: ResolvedInsert[] }>; holds: Hold[] } {
  const holds: Hold[] = [];
  const changes: Array<Omit<RoleChange, 'inserts'> & { inserts: ResolvedInsert[] }> = [];
  for (const c of plan.changes) {
    const resolved: ResolvedInsert[] = [];
    let reason: string | null = null;
    for (const ins of c.inserts) {
      const rec = people.get(ins.holder.bioguide ?? '');
      const m = rec?.matches ?? [];
      if (m.length !== 1) {
        reason = `${showHolder(ins.holder)}: bioguide id resolves to ${m.length} politicians, not 1`;
        break;
      }
      const p = m[0];
      if (!(ins.chamber === 'house' ? p.seatedHouse : p.seatedSenate)) {
        reason = `${showHolder(ins.holder)}: ${p.fullName} holds no current ${ins.chamber === 'house' ? 'House' : 'Senate'} seat`;
        break;
      }
      const pageHasId = !!ins.officialHolder.bioguide && ins.officialHolder.bioguide === ins.holder.bioguide;
      const nameOk =
        namesMatch(p.fullName, ins.officialHolder.name) ||
        (pageHasId && [ins.holder.name, ...ins.holder.alt].some((n) => namesMatch(p.fullName, n)));
      if (!nameOk) {
        reason = `${showHolder(ins.holder)}: our record is named "${p.fullName}", the official page "${ins.officialHolder.name}"`;
        break;
      }
      resolved.push({ ...ins, politicianId: p.id, dbName: p.fullName });
    }
    if (reason) holds.push({ chamber: c.chamber, title: c.title, reason: `${reason} — ${c.evidence}` });
    else changes.push({ ...c, inserts: resolved });
  }
  return { changes, holds };
}
