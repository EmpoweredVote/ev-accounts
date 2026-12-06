/**
 * leadershipDrift/plan — decide which changes the job may WRITE, and hold everything else for a person.
 * Pure: no database, no network. src/lib/leadershipDrift/index.ts resolves people and runs the writes.
 *
 * The rules (agreed 2026-11-29; each has a positive control in plan.test.ts or titling.test.ts):
 *  1. Agreement. A role changes only when it is SETTLED (rules.ts `settle`): two or more official sources name the
 *     same people — they outrank congress-legislators, which the change mail then calls stale — or one official
 *     source and congress-legislators agree. Official sources disagreeing, or a single source, is held and mailed.
 *     This is the Hern/Obernolte case: house.gov, clerk.house.gov and republicanpolicy.house.gov named Obernolte for
 *     seven months while congress-legislators said Hern.
 *  2. Known wording only. A new row's role_kind and party-free public_title come from titling.ts (patterns checked
 *     against every CA_0443/CA_0444 title, and CA_0443's no-party CHECK). Anything else is held for a person.
 *  3. Never delete. A change ends the old row (is_current = false, end_date) and inserts a new one. Only federal rows
 *     this job or CA_0443/CA_0444 wrote are ever ended (OWNED_SOURCE); CA_0442's local rows are never even read here (localPlan.ts handles them).
 *  4. A blank page is a broken page. A main source (congress-legislators, senate.gov, house.gov, clerk.house.gov)
 *     with no verdict stops the whole run; a blind office site holds every change to the roles it covers. A run that
 *     would end more than MAX_ENDS_OUTSIDE_NEW_CONGRESS rows outside January of an odd year also stops.
 *  5. Clean person match (decidePeople): the holder resolves — by bioguide id, or by name among the chamber's seated
 *     members when no official source gives an id — to exactly one politician seated in that chamber, whose name
 *     matches every official source's spelling. Otherwise the role is held.
 *  6. Every write is reported (index.ts mails the list, with every source, even when all went well).
 */
import {
  namesMatch,
  PRIMARY,
  readingsFor,
  sameSet,
  samePerson,
  settle,
  showHolder,
  type Chamber,
  type Holder,
  type SourceReading,
} from './rules.js';
import { fillTitle, wordTitle, type RoleKind } from './titling.js';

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

/** Rows rule 3 lets the job end: CA_0444's, the two older congress-legislators rows CA_0443 audited, and its own. */
export const OWNED_SOURCE = /(\| CA_0444$|^congress-legislators$|\| leadership-drift \d{4}-\d{2}-\d{2}$)/;

export const MAX_ENDS_OUTSIDE_NEW_CONGRESS = 3;

/** January 1-21 of an odd year: a new Congress convenes, and most leadership turns over at once. */
export const inNewCongressWindow = (d: Date) => d.getUTCMonth() === 0 && d.getUTCDate() <= 21 && d.getUTCFullYear() % 2 === 1;

/** The four main sources: any of them blind stops the run (rule 4). */
export const MAIN_SOURCES = new Set([PRIMARY, 'senate.gov', 'house.gov', 'clerk.house.gov']);

export interface PlannedInsert {
  chamber: Chamber;
  title: string;
  roleKind: RoleKind;
  /** party_caucus: the public title with a {their} slot, filled per holder in decidePeople. */
  template: string | null;
  /** The person, merged from every agreeing source: a bioguide id when any source gives one, every spelling seen. */
  holder: Holder;
  /** How each OFFICIAL source spells the person (rule 5 checks our record against all of them). */
  officialNames: string[];
  /** true when an official page itself gave the bioguide id (senate.gov). */
  idFromOfficial: boolean;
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
  /** Set when two official sources outranked congress-legislators. */
  staleNote?: string;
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

export function planChanges(ours: OurFullRow[], sources: SourceReading[], today: Date): Plan {
  const plan: Plan = { changes: [], holds: [] };
  const blindMain = sources.filter((s) => s.blind && MAIN_SOURCES.has(s.source));
  if (blindMain.length) {
    plan.stop = `no verdict from ${blindMain.map((s) => `${s.source} (${s.blind})`).join('; ')}`;
    return plan;
  }
  for (const m of MAIN_SOURCES) {
    if (!sources.some((s) => s.source === m)) {
      plan.stop = `${m} was not read`;
      return plan;
    }
  }
  const primary = sources.find((s) => s.source === PRIMARY)!;
  const blindCovers = new Map<string, string[]>();
  for (const s of sources.filter((x) => x.blind && x.covers)) {
    for (const t of s.covers!) blindCovers.set(t, [...(blindCovers.get(t) ?? []), s.source]);
  }
  const todayYmd = ymd(today);

  const keys = new Map<string, { chamber: Chamber; title: string }>();
  for (const r of ours) keys.set(`${r.chamber}|${r.title}`, { chamber: r.chamber, title: r.title });
  for (const s of sources) for (const r of s.blind ? [] : s.roles) keys.set(`${r.chamber}|${r.title}`, { chamber: r.chamber, title: r.title });

  for (const { chamber, title } of [...keys.values()].sort((a, b) => a.chamber.localeCompare(b.chamber) || a.title.localeCompare(b.title))) {
    const oRows = ours.filter((r) => r.chamber === chamber && r.title === title);
    const oH: Holder[] = oRows.map((r) => ({ bioguide: r.bioguide, name: r.fullName, alt: [] }));
    const readings = readingsFor(sources, chamber, title);
    const st = settle(sources, readings);
    const evidence =
      [...readings].map(([src, hs]) => `${src}: ${hs === null ? '(not listed / no verdict)' : list(hs)}`).join('; ') + `; ours: ${list(oH)}`;

    const needsChange = [...readings.values()].some((hs) => hs && !sameSet(hs, oH));
    if (!needsChange) continue;

    if (!st.settled) {
      // Ours already matches every official source: nothing to write; the mail reports the disagreement.
      if (st.officials.length && st.officials.every((w) => sameSet(w.holders, oH))) continue;
      plan.holds.push({ chamber, title, reason: `${st.unsettled} — ${evidence}` });
      continue;
    }
    if (sameSet(st.settled, oH)) continue; // congress-legislators alone is stale: reported, nothing to write

    const blindHere = blindCovers.get(title);
    if (blindHere) {
      plan.holds.push({ chamber, title, reason: `${blindHere.join(', ')} gave no verdict this run — ${evidence}` });
      continue;
    }

    const incoming = st.settled.filter((h) => !oH.some((o) => samePerson(o, h)));
    const leaving = oRows.filter((r) => !st.settled!.some((h) => samePerson(h, { bioguide: r.bioguide, name: r.fullName, alt: [] })));

    // Rule 3: only rows this job owns may be ended.
    const foreign = leaving.filter((r) => !OWNED_SOURCE.test(r.source ?? ''));
    if (foreign.length) {
      plan.holds.push({
        chamber, title,
        reason: `the row to end was not written by CA_0443/CA_0444 or this job (source "${foreign.map((r) => r.source ?? 'NULL').join('", "')}") — ${evidence}`,
      });
      continue;
    }

    // Rule 2: known wording only.
    const w = incoming.length ? wordTitle(title) : null;
    if (w && 'held' in w) {
      plan.holds.push({ chamber, title, reason: `${w.held} — ${evidence}` });
      continue;
    }

    const primaryRoles = primary.roles.filter((r) => r.chamber === chamber && r.title === title);
    const inserts: PlannedInsert[] = incoming.map((h) => {
      // Merge every source's view of this person.
      const seen: Holder[] = [];
      const officialNames: string[] = [];
      let idFromOfficial = false;
      for (const s of sources) {
        if (s.blind) continue;
        for (const r of s.roles) {
          if (r.chamber !== chamber || r.title !== title || !samePerson(r.holder, h)) continue;
          seen.push(r.holder);
          if (s.official) {
            officialNames.push(r.holder.name);
            if (r.holder.bioguide && !r.holder.linked) idFromOfficial = true;
          }
        }
      }
      const bioguide = seen.find((x) => x.bioguide)?.bioguide ?? null;
      const names = [...new Set(seen.flatMap((x) => [x.name, ...x.alt]))].sort((a, b) => b.length - a.length);
      const fromPrimary = primaryRoles.find((r) => samePerson(r.holder, h));
      const start = fromPrimary?.start && fromPrimary.start <= todayYmd ? fromPrimary.start : todayYmd;
      return {
        chamber, title,
        roleKind: (w as Exclude<typeof w, { held: string } | null>).roleKind,
        template: (w as Exclude<typeof w, { held: string } | null>).template,
        holder: { bioguide, name: names[0] ?? h.name, alt: names.slice(1), ...(fromPrimary?.holder.party ? { party: fromPrimary.holder.party } : {}) },
        officialNames: [...new Set(officialNames)],
        idFromOfficial,
        startDate: start,
        source: `${st.basis.join(' + ')} | leadership-drift ${todayYmd}`,
      };
    });

    // The change date: the incoming holder's start when the source gives one after the old row began, else today.
    const ends = leaving.map((row) => {
      const s = inserts.map((i) => i.startDate).sort().at(-1);
      const rowStart = row.startDate ? ymd(row.startDate) : '0000-00-00';
      return { row, endDate: s && s > rowStart ? s : todayYmd };
    });
    plan.changes.push({
      chamber, title, ends, inserts, evidence,
      ...(st.primaryStale ? { staleNote: `${PRIMARY} was stale: it lists ${list(st.primary!)}; ${st.basis.join(', ')} agree on ${list(st.settled)}.` } : {}),
    });
  }

  // Rule 4: a run that would end many roles outside a new Congress is more likely a broken read than a real turnover.
  const nEnds = plan.changes.reduce((n, c) => n + c.ends.length, 0);
  if (nEnds > MAX_ENDS_OUTSIDE_NEW_CONGRESS && !inNewCongressWindow(today)) {
    plan.stop = `the run would end ${nEnds} roles outside a new Congress (more than ${MAX_ENDS_OUTSIDE_NEW_CONGRESS}); nothing written`;
  }
  return plan;
}

/** What the database says about one incoming holder (rule 5). */
export interface PersonRecord {
  /** How the person was looked up. */
  by: 'bioguide' | 'name';
  /** Politicians matching: by bioguide id, or (by name) seated members of the chamber whose name matches. */
  matches: Array<{ id: string; fullName: string; bioguide: string | null; seatedHouse: boolean; seatedSenate: boolean }>;
}

/** The lookup each insert needs: by bioguide id when any source gave one, else by name in its chamber. */
export const personKey = (i: Pick<PlannedInsert, 'holder' | 'chamber'>) =>
  i.holder.bioguide ? `bio:${i.holder.bioguide}` : `name:${i.chamber}:${i.holder.name}`;

export interface ResolvedInsert extends PlannedInsert {
  politicianId: string;
  dbName: string;
  publicTitle: string | null;
}

export type ResolvedChange = Omit<RoleChange, 'inserts'> & { inserts: ResolvedInsert[] };

/**
 * Rule 5, then the last half of rule 2. Each incoming holder must resolve to exactly one politician, seated in that
 * chamber, whose name matches every official source's spelling (a formal-name difference — "Charles E." / "Chuck" —
 * is accepted only when an official page itself gave the bioguide id and congress-legislators' spellings match). The
 * caucus title is then worded from the person's party in congress-legislators. A role with any failing holder is held
 * whole, so an old holder is never ended without the new one being written.
 */
export function decidePeople(
  plan: Plan,
  people: Map<string, PersonRecord>,
  partyByBioguide: Record<string, string> = {},
): { changes: ResolvedChange[]; holds: Hold[] } {
  const holds: Hold[] = [];
  const changes: ResolvedChange[] = [];
  for (const c of plan.changes) {
    const resolved: ResolvedInsert[] = [];
    let reason: string | null = null;
    for (const ins of c.inserts) {
      const rec = people.get(personKey(ins));
      const m = rec?.matches ?? [];
      const how = ins.holder.bioguide ? 'bioguide id' : `name among seated ${ins.chamber === 'house' ? 'House' : 'Senate'} members`;
      if (m.length !== 1) {
        reason = `${showHolder(ins.holder)}: ${how} resolves to ${m.length} politicians, not 1`;
        break;
      }
      const p = m[0];
      if (!(ins.chamber === 'house' ? p.seatedHouse : p.seatedSenate)) {
        reason = `${showHolder(ins.holder)}: ${p.fullName} holds no current ${ins.chamber === 'house' ? 'House' : 'Senate'} seat`;
        break;
      }
      const spellings = [ins.holder.name, ...ins.holder.alt];
      const bad = ins.officialNames.filter(
        (n) => !namesMatch(p.fullName, n) && !(ins.idFromOfficial && spellings.some((x) => namesMatch(x, p.fullName))),
      );
      if (!ins.officialNames.length || bad.length) {
        reason = `${showHolder(ins.holder)}: our record is named "${p.fullName}", the official source(s) "${(bad.length ? bad : ['(none)']).join('", "')}"`;
        break;
      }
      let publicTitle: string | null = null;
      if (ins.roleKind === 'party_caucus') {
        const party = ins.holder.party ?? (p.bioguide ? partyByBioguide[p.bioguide] : undefined);
        publicTitle = ins.template ? fillTitle(ins.template, party) : null;
        if (!publicTitle) {
          reason = `cannot word the public title for ${p.fullName} (party "${party ?? 'unknown'}")`;
          break;
        }
      }
      resolved.push({ ...ins, politicianId: p.id, dbName: p.fullName, publicTitle });
    }
    if (reason) holds.push({ chamber: c.chamber, title: c.title, reason: `${reason} — ${c.evidence}` });
    else changes.push({ ...c, inserts: resolved });
  }
  return { changes, holds };
}
