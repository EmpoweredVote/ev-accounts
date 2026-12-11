/**
 * billHistory.ts — plan what one state's Open States history would write to the bill tables.
 *
 * ADR 0010 (docs/adr/0010-bill-history-backfill.md) is the rule; ADR 0009 governs person ids. Task 3.1
 * builds the plan and prints it; nothing here writes. Task 3.3 adds the writes, from this plan.
 *
 * Input: one state's extract of the Open States monthly dump (`scripts/stage5/openstates/extract.py`,
 * COPY-format TSVs). Open States' own ids are read and kept: `ocd-bill/…`, `ocd-vote/…`, `ocd-person/…`,
 * and the session identifier. Never the made-up numbers from `convert.py` (ADR 0009 § 5).
 *
 * Rules carried out here:
 *   - A session must have a row in the reviewed crosswalk (data/bill-history/session-crosswalk.tsv), or the
 *     plan refuses. A session the crosswalk gives to LegiScan is skipped. A session the crosswalk gives to
 *     Open States while the database still holds its LegiScan rows is refused: the swap migration is missing.
 *   - The crosswalk row must agree with the dump: same years, same primary/special class.
 *   - Votes, the primary sponsor and cosponsors attach only through ONE politician named by a trusted
 *     `openstates` row of the id map (seat, id_crosswalk, manual). Never by name. Everyone else is skipped
 *     and counted by reason (§ 5): no map row (a former member we do not hold), a name row only, one id on
 *     two people, or no person id at all.
 *   - name_overrides.json (task ID-8 step 6): a row `convert.py --override-routes` lists is read as tied to the
 *     person it names (opts.routes), then attaches by the id map like any other. convert.py holds the rules.
 *   - Party is never read: the people tables (`person`, `membership`) are not opened, and every other
 *     table is read by named columns only (TABLES below).
 */
import path from 'node:path';
import { readCopyTsv } from './copyTsv.js';
import type { CrosswalkRow } from './crosswalk.js';
import { checkRequiredRoutes, loadRequiredRoutes, type RequiredRoute } from './requiredRoutes.js';
import type { OverrideRoutes } from './overrideRoutes.js';
import { fixedPerson, loadChamberPersonFixes, type ChamberPersonFix } from './chamberPersonFixes.js';
import { loadBillCopies, sourceKey, type BillCopy } from './billCopies.js';
import { copyCandidates, partOf, sameVoters, sameVotersBySurname, sessionCopies, undecided, type CopyCandidateGroup, type CopyDecision } from './rollCallCopies.js';
import { resolveMemberIds } from '../memberIds.js';
import { STATE_NAMES, jurisdictionFor, normalizeVoteCast, parseIsoDate } from '../legiscan/helpers.js';

type Query = (sql: string, params: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;

/** Every table and column the planner reads. The people tables are absent on purpose: party lives there. */
export const TABLES = {
  legislativesession: ['id', 'identifier', 'name', 'classification', 'start_date', 'end_date', 'active'],
  bill: ['id', 'identifier', 'title', 'subject', 'legislative_session_id', 'first_action_date', 'latest_passage_date', 'latest_action_description'],
  billabstract: ['bill_id', 'abstract'],
  billaction: ['bill_id', 'date', 'classification'],
  billsource: ['bill_id', 'url'],
  billsponsorship: ['id', 'bill_id', 'name', 'entity_type', 'primary', 'person_id'],
  /** created_at: which scrape wrote the row (rollCallCopies.ts: a roll call listed by several scrapes). */
  voteevent: ['id', 'motion_text', 'start_date', 'result', 'bill_id', 'legislative_session_id', 'organization_id', 'created_at'],
  /** Chambers only: a roll call's organization_id names its chamber (lower | upper). */
  organization: ['id', 'classification'],
  votecount: ['vote_event_id', 'option', 'value'],
  /** note: Georgia prints the member's district there ("35TH"); read only to tell two namesakes under one person id apart. */
  personvote: ['id', 'vote_event_id', 'option', 'voter_name', 'voter_id', 'note'],
  /** Read only for a state with bill-copies.tsv rows: the roll call's source page, the witness that two listings are one. */
  votesource: ['vote_event_id', 'url'],
} as const;

/** The earliest year the backfill takes (ADR 0010 § 1). */
export const FIRST_YEAR = 2017;

export type SkipReason = 'not_held' | 'name_only' | 'two_people' | 'no_person_id';
export const SKIP_REASONS: readonly SkipReason[] = ['not_held', 'name_only', 'two_people', 'no_person_id'];

export interface BillPlan {
  externalId: string;
  number: string;
  title: string;
  summary: string | null;
  rawStatus: string | null;
  statusLabel: string;
  introducedAt: string | null;
  passedAt: string | null;
  signedAt: string | null;
  url: string | null;
  sponsorId: string | null;
  cosponsorIds: string[];
  /** The state's own subject labels (opencivicdata_bill.subject), cleaned and de-duplicated. Stored in
   *  essentials.bill_source_subjects with source 'openstates' as model input for the record-topics job (task 1.4). */
  subjects: string[];
}

export interface VotePlan {
  politicianId: string;
  billExternalId: string;
  /** The bill's number as the dump prints it (e.g. `HB 1001`). Not stored; for the overlap check (Task 3.2). */
  billNumber: string;
  /** The roll call's chamber from its organization (`lower` | `upper`), or null. Not stored; for the overlap check. */
  chamber: string | null;
  externalVoteId: string;
  voteQuestion: string;
  position: string;
  voteDate: string | null;
  result: string;
  yeaCount: number;
  nayCount: number;
}

export interface SessionCounts {
  bills: number;
  /** Bills whose primary sponsor we hold (legislative_bills.sponsor_id set). */
  sponsors: number;
  cosponsors: number;
  /** Roll calls with at least one member vote row planned. The votes table holds no roll call without one. */
  rollCalls: number;
  /** Roll calls on a bill of this session where no voter is someone we hold: nothing of them is stored. */
  rollCallsNoHeldVoter: number;
  /** Member vote rows planned: one per held member per roll call. */
  memberVotes: number;
  /** Roll calls left out: no bill, or a bill in another session. */
  rollCallsNoBill: number;
  rollCallsOtherSession: number;
  /** Member votes not stored, by reason. */
  votesSkipped: Record<SkipReason, number>;
  /** Sponsorships (primary and co) not stored, by reason; `organization` is a committee sponsor. */
  sponsorshipsSkipped: Record<SkipReason | 'organization', number>;
  /** Bills with more than one primary person sponsor: sponsor_id left null, all of them become cosponsors — unless the
   *  routes file names the lead (`leads`, South Dakota from the record): then that member is the sponsor. */
  billsSeveralPrimaries: number;
  /** Bills whose lead sponsor row the routes file names (`leads`, task 39). */
  leadsFromRecord: number;
  /** Bills with at least one subject, and subject rows planned (one per bill and distinct subject). */
  billsWithSubjects: number;
  subjectRows: number;
  /** Distinct people with at least one row planned. */
  matchedPeople: number;
  /** Distinct Open States person ids with at least one row skipped (not counting rows with no id). */
  unmatchedPeople: number;
  /** Rows read as tied to the person name_overrides.json names (opts.routes), before the id map is asked. */
  overrideRoutes: { votes: number; sponsorships: number };
  /** Votes with no person id the legislature's member list links (routes `by: "official_list"`, ADR 0010 § 5). */
  officialListVotes: number;
  /** Member votes chamber-person-fixes.tsv moved to the person the legislature's record names (task 71). */
  chamberPersonFixes: number;
  /** Roll calls a state's size rule (rollCallBySize) calls a committee's, and floor roll calls it gave a chamber. */
  rollCallsCommittee: number;
  rollCallsChamberFromSize: number;
  /** Carry-over states (CARRY_OVER_STATES): first-year roll calls the previous session holds, left out. */
  rollCallsCarryRepeat: number;
  /** Carry-over states: roll calls dated before the year before the session, left out as bad dates. */
  rollCallsBeforeTerm: number;
  /** TERM_DATED_STATES: roll calls dated after the session ended, left out. */
  rollCallsAfterTerm: number;
  /** TALLY_CHECKED_STATES: roll calls whose listed voters leave out a whole side their totals count, left out. */
  rollCallsMissingSide: number;
}

export interface SessionRow {
  externalId: string;
  jurisdiction: string;
  name: string;
  startDate: string | null;
  endDate: string | null;
  isCurrent: boolean;
  /** `legiscan` only for a session planned from a LegiScan dataset folder on disk (legiscan/diskHistory.ts). */
  source: 'openstates' | 'legiscan';
}

export interface UnmatchedPerson {
  personId: string;
  name: string;
  reason: SkipReason;
  votes: number;
  sponsorships: number;
}

export interface SessionPlan {
  identifier: string;
  status: 'load' | 'skip_held';
  /** Why it is skipped (the crosswalk note), for a skip. */
  reason?: string;
  session?: SessionRow;
  bills: BillPlan[];
  votes: VotePlan[];
  counts: SessionCounts;
  unmatched: UnmatchedPerson[];
  /**
   * One roll call listed several times (rollCallCopies.ts). `dropped`: roll calls roll-call-copies.tsv lists as a copy,
   * never written; `votesDropped`: the member votes of held people they carried. `candidates`: every group of roll calls
   * that agree on bill, date, chamber, motion, totals and voters, with the pairs the file has not decided.
   */
  copies?: { dropped: number; votesDropped: number; candidates: Array<CopyCandidateGroup & { undecided: string[] }> };
  /**
   * One bill under two bill objects (billCopies.ts, bill-copies.tsv). Per listed pair: the copy object left out, its roll
   * calls the kept bill also carries (left out) and those only it carries (planned on the kept bill).
   */
  billCopies?: { bills: number; rollCallsDropped: number; rollCallsMoved: number; pairs: BillCopyPair[] };
  /**
   * One person id listed more than once on a roll call with differing district notes (GA namesakes; NAMESAKE_SEATS_SQL).
   * `kept`: listings settled by the held person's seat; `refused`: votes left out because no listing, or more than one,
   * names that seat (each with the notes and the seats read).
   */
  namesakes?: { kept: number; refused: NamesakeRefusal[] };
}

export interface NamesakeRefusal { voteEventId: string; personId: string; notes: string[]; seats: string[] }

/**
 * Every state-legislative seat of these politicians ($1), with its term dates. Read only for a person id listed more than
 * once on one roll call with differing district notes (Georgia: "CAMPBELL 35TH" and "CAMPBELL 171ST" under one voter_id).
 * Containment against the roll call's date is done in code, so an undated term (most are) counts as covering it.
 */
export const NAMESAKE_SEATS_SQL = `SELECT t.politician_id::text AS pid, d.district_type, d.label, t.term_start::text AS term_start, t.term_end::text AS term_end
  FROM essentials.office_terms t
  JOIN essentials.offices o ON o.id = t.office_id
  JOIN essentials.districts d ON d.id = o.district_id
 WHERE t.politician_id::text = ANY($1::text[]) AND d.district_type IN ('STATE_LOWER', 'STATE_UPPER')`;

/** The seat number a district note names ("35TH" → "35", "171st" → "171"); null when it names none. */
export function noteSeat(note: string): string | null {
  const m = /^\s*0*(\d+)\s*(?:st|nd|rd|th)?\s*$/i.exec(note);
  return m ? m[1] : null;
}

/** The seat numbers a person held on a date in a chamber (lower | upper | null = either), from NAMESAKE_SEATS_SQL rows. */
export function seatsOn(rows: Array<Record<string, unknown>>, pid: string, chamber: string | null, date: string | null): Set<string> {
  const type = chamber === 'lower' ? 'STATE_LOWER' : chamber === 'upper' ? 'STATE_UPPER' : null;
  const out = new Set<string>();
  for (const r of rows) {
    if (String(r.pid) !== pid || (type && r.district_type !== type)) continue;
    const start = r.term_start ? String(r.term_start).slice(0, 10) : null;
    const end = r.term_end ? String(r.term_end).slice(0, 10) : null;
    if (date && ((start && start > date) || (end && end < date))) continue;
    const m = /(\d+)\D*$/.exec(String(r.label ?? ''));
    if (m) out.add(String(Number(m[1])));
  }
  return out;
}

export interface BillCopyPair {
  copyBill: string; keptBill: string; copyExternalId: string; keptExternalId: string;
  /** A copy of a bill of another session (bill-copies.tsv kept_session): left out; keptExternalId is empty unless that session is planned. */
  keptSession?: string;
  /** Roll calls of the copy that are the same roll call as one of the kept bill: copy id → kept id. */
  droppedRollCalls: Record<string, string>;
  /** Roll calls only the copy carries, planned on the kept bill. */
  movedRollCalls: string[];
}

export interface PlanOptions {
  /** USPS code, e.g. WA. */
  state: string;
  /** Folder holding the state's extract TSVs (…/extracts/<YYYY-MM>/<st>). */
  extractDir: string;
  /** Open States session identifiers, or 'before-legiscan' (ADR 0010 § 1). */
  sessions: string[] | 'before-legiscan';
  crosswalk: CrosswalkRow[];
  query: Query;
  /**
   * Plan a session the crosswalk gives to LegiScan instead of skipping it. For the overlap check only
   * (Task 3.2): the plan is compared with the LegiScan rows we hold, never written.
   */
  includeHeld?: boolean;
  /**
   * Plan a session held `openstates+legiscan` (an Open States base with a LegiScan supplement from disk, ADR 0010 § 3a)
   * instead of skipping it. Only for openstates-import.ts --only-people, which writes the named people's rows on top of
   * the stored session and checks that nothing else changed (onlyPeopleReadback.ts). A `legiscan` session stays skipped.
   */
  mergedForPeople?: boolean;
  /** The rows name_overrides.json moves, from `convert.py --override-routes` (overrideRoutes.ts). */
  routes?: OverrideRoutes;
  /** Decisions of backend/data/bill-history/roll-call-copies.tsv (rollCallCopies.ts loadCopies). A listed copy is never planned. */
  copies?: CopyDecision[];
  /** Reviewed fixes of a member vote tied to the wrong person in one chamber (chamberPersonFixes.ts). Default: the file. */
  chamberFixes?: ChamberPersonFix[];
  /** Reviewed pairs of bill objects that are one bill (billCopies.ts). Default: the file. */
  billCopies?: BillCopy[];
  /** Sessions that must be planned with a routes file (requiredRoutes.ts). Default: backend/data/bill-history/required-routes.tsv. */
  requiredRoutes?: RequiredRoute[];
  /** `--without-required-routes "<reason>"`: plan a listed session without its routes file, for a written reason. */
  routesWaiver?: string;
}

const emptyCounts = (): SessionCounts => ({
  bills: 0, sponsors: 0, cosponsors: 0, rollCalls: 0, rollCallsNoHeldVoter: 0, memberVotes: 0, rollCallsNoBill: 0, rollCallsOtherSession: 0,
  votesSkipped: { not_held: 0, name_only: 0, two_people: 0, no_person_id: 0 },
  sponsorshipsSkipped: { not_held: 0, name_only: 0, two_people: 0, no_person_id: 0, organization: 0 },
  billsSeveralPrimaries: 0, leadsFromRecord: 0, billsWithSubjects: 0, subjectRows: 0, matchedPeople: 0, unmatchedPeople: 0,
  overrideRoutes: { votes: 0, sponsorships: 0 },
  officialListVotes: 0,
  chamberPersonFixes: 0,
  rollCallsCommittee: 0, rollCallsChamberFromSize: 0, rollCallsCarryRepeat: 0, rollCallsBeforeTerm: 0, rollCallsAfterTerm: 0, rollCallsMissingSide: 0,
});

/** A voter as the copy test compares them: first and last word of the name (a middle initial or suffix dropped). */
export function voterKey(name: string): string {
  const t = name.toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter((w) => w.length > 1 && !['jr', 'sr', 'ii', 'iii', 'iv'].includes(w));
  return t.length ? `${t[0]} ${t[t.length - 1]}` : name;
}

interface CopyEvent { plan: SessionPlan; billId: string; date: string | null; org: string; motion: string; allCounts: string[]; voters: Map<string, string>; createdAt: number | null; rawMotion: string }
/**
 * A roll call of a session NOT planned, read only because roll-call-copies.tsv names it as the kept roll call of a copy in
 * a planned session (Oregon 2018 Regular Session repeats two 2017 SB 689 roll calls under new ids, still dated 2017; the
 * Legislature lists SB 689 only under 2017R1, its 2018 veto motion included). Never written: the earlier session's load wrote it.
 */
export interface KeptElsewhere { sessionStart: string | null; sessionIdentifier: string; billNumber: string; date: string | null; org: string; rawMotion: string; allCounts: string[]; voters: Map<string, string> }
const rollCallKey = (e: CopyEvent) => [e.billId, e.date, e.org, e.motion].join('|');
const copyKey = (e: CopyEvent) => [rollCallKey(e), [...e.allCounts].sort().join(',')].join('|');
/**
 * The key a listed `copy` is compared on. A copy may name a kept roll call on ANOTHER bill of the same session: the dump files one
 * vote under a second bill (MS 2025 1st Extraordinary, the House's SB 2050 vote sheet listed again under HB 11, follow-ups run 4,
 * Chris's ruling of 2026-12-10). Then everything but the bill must still agree: date, chamber, the dump's motion, every total and
 * (checked by the caller) every voter. Called as sameRollCallKey(copy, kept) and sameRollCallKey(kept, kept).
 */
const sameRollCallKey = (e: CopyEvent, kept: CopyEvent) => copyKey({ ...e, billId: kept.billId });

/**
 * Apply roll-call-copies.tsv to the planned sessions and list the candidates (rollCallCopies.ts). Returns the ids of
 * the roll calls not to write. Refuses a listed copy (or its kept roll call) this extract does not hold in that
 * session, a listed copy that is not the same roll call as the one it names (key and voters), and a listed partial
 * that is not an incomplete listing of it (bill, date, chamber, motion, and partOf).
 */
function planCopies(state: string, plans: SessionPlan[], events: Map<string, CopyEvent>, decisions: CopyDecision[],
  elsewhere: Map<string, KeptElsewhere> = new Map(), billNumber: (billId: string) => string = () => ''): Set<string> {
  const dropped = new Set<string>();
  for (const plan of plans) {
    if (plan.status !== 'load') continue;
    const decided = sessionCopies(decisions, state, 'openstates', plan.identifier);
    const mine = [...events].filter(([, e]) => e.plan === plan);
    const byId = new Map(mine);
    for (const [copy, kept] of decided.copies) {
      const c = byId.get(copy), k = byId.get(kept);
      const other = k ? undefined : events.get(kept); // the kept roll call in another session planned in the same run
      const far: KeptElsewhere | undefined = k ? undefined : other ? {
        sessionStart: other.plan.session?.startDate ?? null, sessionIdentifier: other.plan.identifier, billNumber: billNumber(other.billId),
        date: other.date, org: other.org, rawMotion: other.rawMotion, allCounts: other.allCounts, voters: other.voters,
      } : elsewhere.get(kept);
      if (c && far) {
        // The kept roll call is in another session: it must be an EARLIER one, and the copy must be the same roll call by
        // bill number (two bill objects), date, chamber organization, the dump's own motion, every total and every voter
        // (a departed member renamed "Rep <Surname>" by the later scrape matches by surname: sameVotersBySurname).
        if (decided.partial.has(copy)) throw new Error(`roll-call-copies: ${copy} is listed partial of ${kept}, which is in another session (${far.sessionIdentifier}); only "copy" can name a roll call of an earlier session`);
        const start = plan.session?.startDate ?? null;
        if (!far.sessionStart || !start || far.sessionStart >= start) {
          throw new Error(`roll-call-copies: ${state} ${plan.identifier}: ${kept} is in ${far.sessionIdentifier}, which is not an earlier session; a copy names the earlier listing as the one kept`);
        }
        const same = billNumber(c.billId) === far.billNumber && c.date === far.date && c.org === far.org && c.rawMotion === far.rawMotion
          && [...c.allCounts].sort().join(',') === [...far.allCounts].sort().join(',') && sameVotersBySurname(far.voters, c.voters);
        if (!same) throw new Error(`roll-call-copies: ${copy} is not the same roll call as ${kept} of ${far.sessionIdentifier} (bill number, date, chamber, motion, totals or voters differ)`);
        dropped.add(copy);
        continue;
      }
      if (!c || !k) throw new Error(`roll-call-copies: ${state} ${plan.identifier}: this extract does not hold ${!c ? copy : kept}`);
      if (decided.partial.has(copy)) {
        if (rollCallKey(c) !== rollCallKey(k) || !partOf(c.voters, k.voters)) throw new Error(`roll-call-copies: ${copy} is not an incomplete listing of ${kept} (bill, date, chamber or motion differ, a member voted differently, or ${kept} names no more members)`);
      } else if (sameRollCallKey(c, k) !== sameRollCallKey(k, k) || !sameVoters(c.voters, k.voters)) throw new Error(`roll-call-copies: ${copy} is not the same roll call as ${kept} (bill, date, chamber, motion, totals or voters differ)`);
      dropped.add(copy);
    }
    const groups = copyCandidates(mine.map(([id, e]) => ({ id, key: copyKey(e), voters: e.voters, createdAt: e.createdAt })));
    plan.copies = { dropped: decided.copies.size, votesDropped: 0, candidates: groups.map((g) => ({ ...g, undecided: undecided(g, decided) })) };
  }
  return dropped;
}

/** The sessions `before-legiscan` means: Open States rows from FIRST_YEAR that start before the first LegiScan-held one. */
export function sessionsBeforeLegiscan(rows: CrosswalkRow[], state: string): string[] {
  const mine = rows.filter((r) => r.state === state);
  const held = mine.filter((r) => r.heldBy !== 'openstates').map((r) => r.startYear);
  const firstHeld = held.length ? Math.min(...held) : Infinity;
  return mine
    .filter((r) => r.heldBy === 'openstates' && r.legiscanSessionId === null && r.startYear >= FIRST_YEAR && r.startYear < firstHeld)
    .sort((a, b) => a.startYear - b.startYear || a.identifier.localeCompare(b.identifier))
    .map((r) => r.identifier);
}

const year = (d: string | null): number | null => (d && /^\d{4}/.test(d) ? Number(d.slice(0, 4)) : null);

/**
 * Each state's IANA time zone. A state split across two zones takes its capital's (ND America/Chicago for Bismarck,
 * ID America/Boise, FL/KY/MI eastern, KS/NE/SD/TN/TX central, OR pacific, AK America/Juneau).
 */
export const STATE_ZONES: Record<string, string> = {
  AL: 'America/Chicago', AK: 'America/Juneau', AZ: 'America/Phoenix', AR: 'America/Chicago', CA: 'America/Los_Angeles',
  CO: 'America/Denver', CT: 'America/New_York', DE: 'America/New_York', DC: 'America/New_York', FL: 'America/New_York',
  GA: 'America/New_York', HI: 'Pacific/Honolulu', ID: 'America/Boise', IL: 'America/Chicago',
  IN: 'America/Indiana/Indianapolis', IA: 'America/Chicago', KS: 'America/Chicago', KY: 'America/New_York',
  LA: 'America/Chicago', ME: 'America/New_York', MD: 'America/New_York', MA: 'America/New_York', MI: 'America/Detroit',
  MN: 'America/Chicago', MS: 'America/Chicago', MO: 'America/Chicago', MT: 'America/Denver', NE: 'America/Chicago',
  NV: 'America/Los_Angeles', NH: 'America/New_York', NJ: 'America/New_York', NM: 'America/Denver', NY: 'America/New_York',
  NC: 'America/New_York', ND: 'America/Chicago', OH: 'America/New_York', OK: 'America/Chicago', OR: 'America/Los_Angeles',
  PA: 'America/New_York', RI: 'America/New_York', SC: 'America/New_York', SD: 'America/Chicago', TN: 'America/Chicago',
  TX: 'America/Chicago', UT: 'America/Denver', VT: 'America/New_York', VA: 'America/New_York', WA: 'America/Los_Angeles',
  WV: 'America/New_York', WI: 'America/Chicago', WY: 'America/Denver', PR: 'America/Puerto_Rico', US: 'America/New_York',
};

const UTC_STAMP = /^\d{4}-\d{2}-\d{2}T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:[Zz]|[+-]00:?00)$/;

/**
 * An Open States date or timestamp → the date it was in the state. Some states (UT, ND, OH, NV) store a vote's time in
 * UTC (`2026-03-06T02:50:26+00:00`), so its first 10 characters put an evening vote on the next day. A UTC timestamp is
 * converted to the state's own zone; a bare date, a UTC midnight-in-a-US-zone stamp, or a timestamp already written
 * with a local offset (`2024-02-01T23:30:00-05:00`, IN), keeps the date it was written with.
 */
export function localDay(d: string | null, state: string): string | null {
  if (!d) return null;
  const m = UTC_STAMP.exec(d);
  // A UTC time exactly on the hour from 04:00 to 10:00 is midnight in a US zone: a plain date written as a timestamp
  // (WA/ME/OH bills at 04:00/05:00 = midnight Eastern, NV at 07:00/08:00 = midnight Pacific). Its written date is the date.
  const midnightSomewhere = m && Number(m[1]) >= 4 && Number(m[1]) <= 10 && m[2] === '00' && (m[3] ?? '00') === '00';
  if (!m || midnightSomewhere) return parseIsoDate(d.slice(0, 10));
  const zone = STATE_ZONES[state];
  if (!zone) throw new Error(`no time zone for state ${state}`);
  const t = new Date(d);
  if (Number.isNaN(t.getTime())) return null;
  return parseIsoDate(new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(t));
}

/** A bill's status from its action classifications (Open States' own vocabulary), newest meaning first. */
export function statusFromActions(classes: Set<string>, passed: boolean): string {
  if (classes.has('executive-signature') || classes.has('became-law')) return 'Signed';
  if (classes.has('executive-veto') && !classes.has('veto-override-passage')) return 'Vetoed';
  if (passed) return 'Passed';
  if (classes.has('failure') || classes.has('committee-failure') || classes.has('withdrawal')) return 'Failed';
  if (classes.has('referral-committee') || classes.has('committee-passage')) return 'In Committee';
  return 'Introduced';
}

/**
 * A one-dimensional Postgres text array literal → its elements. `{reading-1,referral-committee}` →
 * ['reading-1', 'referral-committee']; `{"RESOLUTIONS, HONORS",TAXES}` → ['RESOLUTIONS, HONORS', 'TAXES'].
 * Quoted elements may hold commas, braces and backslash escapes (`\"`, `\\`). An unquoted NULL is dropped.
 */
export function pgArray(v: string | null): string[] {
  if (!v || v === '{}') return [];
  const body = v.replace(/^\{/, '').replace(/\}$/, '');
  const out: string[] = [];
  let i = 0;
  while (i < body.length) {
    let el = '';
    let quoted = false;
    if (body[i] === '"') {
      quoted = true;
      i++;
      while (i < body.length && body[i] !== '"') {
        if (body[i] === '\\' && i + 1 < body.length) i++;
        el += body[i++];
      }
      i++; // closing quote
    } else {
      while (i < body.length && body[i] !== ',') el += body[i++];
    }
    if (body[i] === ',') i++;
    if (!quoted && el === 'NULL') continue;
    if (el) out.push(el);
  }
  return out;
}

/**
 * States whose dump files a committee's roll call under the chamber, with the floor's wording, so only the number of
 * voters tells them apart. South Dakota (measured 2026-12-07 on the 2026-11 dump, 2017s–2026, every roll call): a
 * committee 20 voters or fewer, the Senate floor 21–40 (35 seats), the House floor 66 or more (70 seats), nothing
 * between. 2018 files every roll call under the whole legislature. convert.py places none of these (sd_record_is_the_floor);
 * the database keeps them all, labelled (task 4.x SD, Chris 2026-12-07).
 *
 * Colorado (measured 2026-12-07 on the 2026-11 dump, 2017A–2025B): a committee 18 voters or fewer, the Senate floor
 * 34–35 (35 seats), the House floor 63–65 (65 seats), nothing between. `sizeOverLabel`: the dump's chamber is wrong for
 * many roll calls (2018A: 419 "lower" roll calls list 35 voters, every one a senator, and 254 "upper" list 64–65
 * representatives; the two voter sets are disjoint. 2019A the same, 2025B 11), so the size decides the chamber and a
 * committee vote names none (its label cannot be checked). 2017A holds committee votes only, under the whole
 * legislature. Reported to Open States: task 41 (bill-history 4.x CO, Chris 2026-12-07).
 */
export interface SizeRule {
  committeeMax: number; upperMax: number; lowerMin: number; sizeOverLabel?: boolean; lowerCommitteeMax?: number;
  /**
   * A committee vote told by the roll call's source page, not its size (Oregon: a joint committee lists up to 48 voters,
   * more than the Senate): `null` = not a committee page; else the committee's chamber (`null` for a joint committee).
   * Throws on a page it cannot read.
   */
  committeeFromSource?: (url: string) => { chamber: 'lower' | 'upper' | null } | null;
  /** A floor roll call the dump files under a chamber keeps that chamber, whatever its size (Oregon). */
  labelOverSize?: boolean;
  /** A roll call whose source page is the floor's is never a committee's, whatever its size (Virginia: "Election by Senate", 21 voters). */
  floorFromSource?: (url: string) => boolean;
}

/**
 * Oregon's committee roll calls cite OLIS's committee meeting page, `…/liz/<session>/Committees/<code>/<meeting>/<bill>/Details`;
 * floor ones cite `…/Measures/Overview/<bill>`. The code's first letter is the chamber: H House, S Senate, J joint. Measured
 * on the 2026-11 dump (2017–2026, every roll call): each of 4,073 committee roll calls filed under the House has an H code,
 * each of 3,497 under the Senate an S code; under the whole legislature J 1,632, H 1,112 and S 932 (2017–2018 file every
 * roll call there).
 */
export function orCommitteeFromSource(url: string): { chamber: 'lower' | 'upper' | null } | null {
  if (!/\/Committees\//.test(url)) return null;
  const m = /\/liz\/[^/]+\/Committees\/([A-Z][A-Z0-9]*)\//.exec(url);
  const c = m?.[1][0];
  if (c === 'H') return { chamber: 'lower' };
  if (c === 'S') return { chamber: 'upper' };
  if (c === 'J') return { chamber: null };
  throw new Error(`OR: a committee source page whose committee code names no chamber: ${url}`);
}

/**
 * Virginia's roll calls cite LIS's vote page, `…/legp604.exe?<session>+vot+<code>+<bill>`. The code says who voted (measured on the
 * 2026-11 dump, 2017–2024, every roll call that lists voters): `HV…` / `SV…` the House or Senate floor; `H<nn>V…`, `H<nnnn>V…`
 * (a subcommittee), `S<nn>V…`, or the same with `C` for `V`, a committee of that chamber (22,720 roll calls, 22 voters or fewer;
 * each one filed under its own chamber or the whole legislature, none under the other chamber). Other pages (`+sum+`, the
 * 2025+ `vote-details/…`) say nothing: null.
 */
export function vaCommitteeFromSource(url: string): { chamber: 'lower' | 'upper' | null } | null {
  const m = /\+vot\+([HS])\d+[VC]/.exec(url);
  if (!m) return null;
  return { chamber: m[1] === 'H' ? 'lower' : 'upper' };
}

/** Virginia: a LIS floor vote page (`+vot+HV…`, `+vot+SV…`). */
export const vaFloorFromSource = (url: string): boolean => /\+vot\+[HS]V/.test(url);

export const SIZE_RULES: Record<string, SizeRule> = {
  SD: { committeeMax: 20, upperMax: 40, lowerMin: 66 },
  CO: { committeeMax: 20, upperMax: 35, lowerMin: 63, sizeOverLabel: true },
  // Hawaii (task 40 HI, 2026-12-07): the 2017–2025 dump holds committee votes only (≤ 20 voters); Senate 25, House 51.
  HI: { committeeMax: 20, upperMax: 25, lowerMin: 26 },
  // Minnesota (task 40 MN, 2026-12-07): the dump holds floor votes only (no committee roll calls; committeeMax -1 so no
  // size reads as one). Senate 67 seats, House 134; measured 2017-2018 … 2025-2026: Senate 59–67 voters, House 69–134.
  // 2017s1 files its 15 House roll calls (123–133 voters, every one a House member) under the whole legislature.
  MN: { committeeMax: -1, upperMax: 67, lowerMin: 68 },
  // California (task 40 CA, 2026-12-08, 2026-11 dump, 20172018 … 20252026): every roll call is filed under its chamber,
  // committee votes too, and every voter is a member of the chamber it names (0 of 2.6M linked votes otherwise). Senate
  // committees list 20 voters or fewer, the Senate floor 30–40 (40 seats); Assembly committees up to 32 (Budget, 2019:
  // AB 72, AB 73), the Assembly floor 61–80 (80 seats). `lowerCommitteeMax`: an Assembly roll call of 40 voters or fewer is
  // a committee's; a Senate one of 21–40 is the floor.
  CA: { committeeMax: 20, lowerCommitteeMax: 40, upperMax: 40, lowerMin: 61 },
  // Kansas (task 4.x KS, 2026-12-08, 2026-11 dump, 2017-2018 … 2025-2026): floor votes only (no committee roll calls).
  // Senate 40 seats (39–40 voters), House 125 (124–125). 2017-2018 files all 1,050 roll calls under the whole legislature
  // (494 of 40 voters, 556 of 124–125); later sessions name the chamber, and every one agrees with its size.
  KS: { committeeMax: -1, upperMax: 40, lowerMin: 100 },
  // Maryland (task 4.x MD, 2026-12-08, 2026-11 dump, 2017 … 2026): floor votes only (no committee roll calls). Senate 47
  // seats (45–47 voters), House 141 (135–141). 2017 files all 2,654 roll calls under the whole legislature (1,302 of 46–47
  // voters, 1,352 of 135–141); later sessions name the chamber, and every one agrees with its size.
  MD: { committeeMax: -1, upperMax: 47, lowerMin: 100 },
  // Mississippi (task 4.x MS, 2026-12-08, 2026-11 dump, 2017 … 2026): floor votes only (no committee roll calls). Senate 52
  // seats (44–53 voters listed), House 122 (117–122; one 2022 roll call lists 132 because
  // Open States split "Anderson, B (122nd)" into two names). 20171E and 2018 file every roll call under the whole legislature
  // (2018: 858 of 50–53 voters, 870 of 115–121); later sessions name the chamber, and every one agrees with its size.
  MS: { committeeMax: -1, upperMax: 53, lowerMin: 100 },
  // Oregon (task 4.x OR, 2026-12-08, 2026-11 dump, 2017–2026): committee votes are told by their source page
  // (orCommitteeFromSource), since a joint committee (Ways and Means) lists up to 48 voters. Floor: Senate 30 seats (28–30
  // voters), House 60 (59–60). 2017 and 2018 file every roll call under the whole legislature, so the floor's chamber comes
  // from the size; later sessions name it, and the label stands (2019 HB 2250, House third reading: 21 voters listed).
  OR: { committeeMax: -1, upperMax: 30, lowerMin: 50, labelOverSize: true, committeeFromSource: orCommitteeFromSource },
  // Idaho (task 4.x ID, 2026-12-08, 2026-11 dump, 2017–2026): floor votes only. Senate 35 seats (35 voters listed), House 70
  // (69–70). 2017 files every roll call under the whole legislature; 2018–2022 file it under its BILL's chamber (2018: 355 of 511
  // "House" roll calls list 35 voters), so the size decides (every linked voter 2017–2024 has an Open States membership in the
  // chamber its roll call's size names: 278,210 of 278,210). The 18- and 19-voter roll calls are the Senate ties
  // TALLY_CHECKED_STATES leaves out.
  ID: { committeeMax: -1, upperMax: 35, lowerMin: 60, sizeOverLabel: true },
  // Florida (task 4.x FL, 2026-12-08, 2026-11 dump, 2017A … 2024): committee roll calls are filed under their chamber with
  // the floor's. Measured over every roll call: Senate committees list 5–21 voters, the Senate floor 38–40 (40 seats); House
  // committees 11–31, the House floor 116–120 (120 seats). 2017A and 2018 file 39 roll calls under the whole legislature: 7–30
  // voters are committees ("Favorable (Appropriations Committee)", 30), 39 the Senate floor, 119 the House floor. Two floor
  // roll calls list some members twice (2019 SB 7030 Senate amendment, 46 entries; 2021 HB 421 House passage, 148), so the
  // Senate bound is 50, not 40.
  FL: { committeeMax: 31, upperMax: 50, lowerMin: 100 },
  // Kentucky (task 4.x KY, 2026-12-08, 2026-11 dump, 2020RS-2026RS): floor votes only (no committee roll calls). Senate 38
  // seats (34-42 voters listed), House 100 (95-103); nothing lists 43-94. Every session files a roll call under its BILL's
  // chamber (2024RS HB 264's Senate passage is filed "lower" with 38 voters), so the size decides; the legislature's
  // vote_history.pdf prints each Senate roll call under "COMMONWEALTH OF KENTUCKY SENATE".
  KY: { committeeMax: -1, upperMax: 45, lowerMin: 90, sizeOverLabel: true },
  // Virginia (task 4.x VA, 2026-12-08, 2026-11 dump, 2017–2024 + 2026S1): committee votes are told by their LIS vote page
  // (vaCommitteeFromSource). Floor: Senate 40 seats (21–40 voters listed: "Election by Senate" 21), House 100 (46–100: the 2018
  // "Election by House" roll calls list 46 and 51). 2017, 2018 and the 2018 specials file every roll call under the whole
  // legislature, so the floor's chamber comes from the size; later sessions name it, and every one agrees with its size.
  // 2025 and later cite LIS's new vote-details pages, which name no committee: there a roll call of 22 voters or fewer is a
  // committee's (House committees 22 seats, Senate 15-16; measured 2025-2026), unless its page is the floor's (vaFloorFromSource).
  VA: { committeeMax: 22, upperMax: 40, lowerMin: 41, committeeFromSource: vaCommitteeFromSource, floorFromSource: vaFloorFromSource },
  // Pennsylvania (task 4.x PA, 2026-12-08, 2026-11 dump, 2017-2018 … 2025-2026): committee roll calls are filed under their
  // chamber with the floor's ("Committee vote (APPROPRIATIONS): …"). Measured over every roll call: Senate committees list 9–26
  // voters, the Senate floor 47–51 (50 seats; 51 in 2017-2018); House committees 5–37 (2023 on; the dump holds none before),
  // the House floor 198–203 (203 seats). Every roll call's motion agrees with its size, except one 2023-2024 "House" roll call of
  // 50 voters (executive nominations, a Senate vote), which this rule refuses (2023-2024 is LegiScan's).
  PA: { committeeMax: 26, lowerCommitteeMax: 40, upperMax: 51, lowerMin: 190 },
};

/**
 * States whose second-year session lists each bill carried over from the first year again, with its first-year roll
 * calls under new ids (Hawaii: a bill lives for the two-year term; Open States' 2018 session repeats all 2,405 roll calls
 * of 2017 it holds, 2020 2,940, 2022 1,967, 2024 2,809). Loaded as they are, 42,046 member votes count twice.
 */
export const CARRY_OVER_STATES = new Set(['HI']);

/**
 * States whose dump files roll calls of another General Assembly under a session (Tennessee, task 4.x TN, 2026-12-08, 2026-11
 * dump): the 112th (2021-22) holds 131 roll calls dated 2007–2020 (125 on its own bills) (the bill pages of earlier assemblies' bills of the same
 * number: 112 HB 143 carries the 111th's HB 143 votes of 2019), the 111th 18 dated 2007–2018, and 22 dated 2020-08-12 on
 * regular-session bills (SB 5, SB 2, HB 11, HB 1214) that are the Second Extraordinary Session's roll calls (111S2 holds each
 * one: same day, motion and tally). A roll call dated before the year the session began, or after the day it ended, is not a
 * vote of that session (the date settles it, as for CARRY_OVER_STATES): it is left out (termVerdict).
 */
export const TERM_DATED_STATES = new Set(['TN']);

/**
 * States whose dump can list a roll call with a whole side missing (Idaho, bill-history 4.x ID, 2026-12-08, 2026-11 dump): on
 * a tie the scraper reads the record's AYES as "no" and drops its NAYS, and the totals repeat one side (2024 S 1323, Senate
 * veto override: record 17-17-1, AYES Anthon … Zuiderveld; the dump lists those 17 as "no", nobody as "yes", totals yes 17 no
 * 17). Seven roll calls in 2017–2024, every one a Senate tie. Such a roll call's member votes are wrong, so it is left out
 * (missingSide); a list off by one or two from its totals (a changed vote) is kept.
 */
export const TALLY_CHECKED_STATES = new Set(['ID']);

/** A side (yes or no) its totals count but no listed voter takes, while some voter is listed. */
export function missingSide(totals: { yes: number; no: number }, listed: { yes: number; no: number; listed: number }): boolean {
  if (!listed.listed) return false;
  return (totals.yes > 0 && listed.yes === 0) || (totals.no > 0 && listed.no === 0);
}

/** A roll call of a TERM_DATED_STATES session, by its date against the session's (corrected) start and end dates. */
export function termVerdict(startDate: string | null, endDate: string | null, date: string | null): 'keep' | 'before_term' | 'after_term' {
  if (!date) return 'keep';
  if (startDate && date.slice(0, 4) < startDate.slice(0, 4)) return 'before_term';
  if (endDate && date > endDate) return 'after_term';
  return 'keep';
}

/** The fields that say two listings are one roll call across the term: bill number, date, motion (spacing ignored). */
export const carryKey = (billNumber: string, date: string | null, motion: string) =>
  `${billNumber.replace(/\s+/g, ' ').trim()}|${date ?? ''}|${motion.replace(/\s+/g, ' ').trim()}`;

/**
 * A roll call of a carry-over state's session, by its date (Chris, 2026-12-07): one of the session's own year (or later) is
 * kept; one of the year before is a repeat when the previous session holds it (`previous`: carryKey of its roll calls),
 * else kept (a first-year vote only this listing holds); one dated earlier than that is before the term and is left out
 * (2021 HB 179 etc., dated 2017: a bad date, task 41 H4).
 */
export function carryOverVerdict(sessionStartYear: number, date: string | null, key: string, previous: Set<string>): 'keep' | 'repeat' | 'before_term' {
  if (!date) return 'keep';
  const y = Number(date.slice(0, 4));
  if (y >= sessionStartYear) return 'keep';
  if (y === sessionStartYear - 1) return previous.has(key) ? 'repeat' : 'keep';
  return 'before_term';
}

const CHAMBER_WORD: Record<string, string> = { lower: 'House', upper: 'Senate' };

/**
 * A roll call's chamber and stored question by its state's size rule. A committee vote's question names it
 * ("House Committee: Do Pass", "Committee: Do Pass" for a joint one). A floor vote's question names its chamber
 * ("House: Do Pass"), as LegiScan's do, so the stored row says which chamber voted (legislature-import.ts reads it
 * back with chamberFromQuestion); one with no chamber takes it from its size. Throws on a size between the chambers, or a
 * chamber its size contradicts, unless the state's rule says the size overrules the label (CO): then the size decides
 * (counted as chamberFromSize) and a committee vote names no chamber.
 */
export function rollCallBySize(state: string, orgChamber: string | null, voters: number, motion: string, sources: string[] = []):
  { chamber: string | null; question: string; committee: boolean; chamberFromSize: boolean } {
  const rule = SIZE_RULES[state];
  if (!rule) return { chamber: orgChamber, question: motion, committee: false, chamberFromSize: false };
  if (rule.committeeFromSource) {
    const found = sources.map((u) => rule.committeeFromSource!(u)).filter((x): x is { chamber: 'lower' | 'upper' | null } => x !== null);
    if (found.length) {
      const c = found[0].chamber;
      if (found.some((f) => f.chamber !== c)) throw new Error(`${state}: a roll call's source pages name two committees' chambers: ${sources.join(' ')}`);
      if (orgChamber && orgChamber !== c) throw new Error(`${state}: a ${orgChamber} roll call whose committee code says ${c ?? 'joint'}: ${sources.join(' ')}`);
      return { chamber: c, question: `${c ? `${CHAMBER_WORD[c]} ` : ''}Committee: ${motion}`, committee: true, chamberFromSize: false };
    }
    if (orgChamber && rule.labelOverSize) return { chamber: orgChamber, question: `${CHAMBER_WORD[orgChamber]}: ${motion}`, committee: false, chamberFromSize: false };
  }
  // A floor-only rule (committeeMax -1), or a floor page, has nothing to say about a roll call that lists no voter (totals only,
  // Virginia 2017-2018 Senate): it writes no member vote, so the dump's label stands (task 4.x VA).
  const floorBySource = !!rule.floorFromSource && sources.some((u) => rule.floorFromSource!(u));
  if (voters === 0 && (rule.committeeMax < 0 || floorBySource)) {
    return { chamber: orgChamber, question: orgChamber ? `${CHAMBER_WORD[orgChamber]}: ${motion}` : motion, committee: false, chamberFromSize: false };
  }
  if (!floorBySource && voters <= (orgChamber === 'lower' && rule.lowerCommitteeMax !== undefined ? rule.lowerCommitteeMax : rule.committeeMax)) {
    const c = rule.sizeOverLabel ? null : orgChamber;
    return { chamber: c, question: `${c ? `${CHAMBER_WORD[c]} ` : ''}Committee: ${motion}`, committee: true, chamberFromSize: false };
  }
  if (voters > rule.upperMax && voters < rule.lowerMin) {
    throw new Error(`${state}: a roll call with ${voters} voters is between the Senate (≤ ${rule.upperMax}) and the House (≥ ${rule.lowerMin}): no rule places it`);
  }
  const sized = voters <= rule.upperMax ? 'upper' : 'lower';
  if (orgChamber && orgChamber !== sized && !rule.sizeOverLabel) throw new Error(`${state}: a ${orgChamber} roll call with ${voters} voters: its size says ${sized}`);
  return { chamber: sized, question: `${CHAMBER_WORD[sized]}: ${motion}`, committee: false, chamberFromSize: orgChamber !== sized };
}

/**
 * A special session's stored name: `<identifier> <State> Special Session` ("2020B Colorado Special Session"). An identifier
 * that already reads "<year> Special Session …" (Oregon: "2018 Special Session", "2020 Special Session 2") gets the state
 * after its year instead ("2018 Oregon Special Session"), so the words are not said twice.
 */
export function specialSessionName(state: string, identifier: string): string {
  const m = /^(\d{4}) (Special Session\b.*)$/i.exec(identifier);
  return m ? `${m[1]} ${STATE_NAMES[state]} ${m[2]}` : `${identifier} ${STATE_NAMES[state]} Special Session`;
}

/**
 * A regular session's stored name, `<years> <State> Regular Session`, as LegiScan names its own ("2023-2024 California
 * Regular Session"). The years are the crosswalk's (the dump's start and end years), except where the identifier names a
 * two-year session itself: California's "20172018" is the 2017-2018 session, though it convenes on the first Monday of
 * December of the year before (dump start 2016-12-05; Cal. Const. art. IV § 3), so its start year is 2016.
 */
export function regularSessionName(state: string, identifier: string, startYear: number, endYear: number): string {
  const m = /^(\d{4})(\d{4})$/.exec(identifier);
  if (m && Number(m[2]) === Number(m[1]) + 1 && endYear === Number(m[2]) && (startYear === Number(m[1]) || startYear === Number(m[1]) - 1)) {
    return `${m[1]}-${m[2]} ${STATE_NAMES[state]} Regular Session`;
  }
  // Maine (task 4.x ME, 2026-12-08): the identifier is the Legislature's number; the 128th sits 2017-2018 (first year 2n + 1761), convening
  // the first Wednesday of December before (dump start 2016-12-07). The dump's end dates fall in either year (130th: 2021).
  const me = state === 'ME' ? /^(\d{3})$/.exec(identifier) : null;
  if (me) {
    const first = 2 * Number(me[1]) + 1761;
    if ((startYear === first || startYear === first - 1) && (endYear === first || endYear === first + 1)) {
      return `${first}-${first + 1} ${STATE_NAMES[state]} Regular Session`;
    }
  }
  return startYear === endYear ? `${startYear} ${STATE_NAMES[state]} Regular Session` : `${startYear}-${endYear} ${STATE_NAMES[state]} Regular Session`;
}

const resultLabel = (r: string | null) => (r === 'pass' ? 'passed' : r === 'fail' ? 'failed' : r ?? '');

export async function planOpenStatesImport(opts: PlanOptions): Promise<SessionPlan[]> {
  const { state, extractDir, crosswalk, query } = opts;
  if (!STATE_NAMES[state]) throw new Error(`unknown state ${state}`);
  const jurisdiction = jurisdictionFor(state);
  const day = (d: string | null): string | null => localDay(d, state);
  const file = (t: keyof typeof TABLES) => path.join(extractDir, `${t}.tsv`);
  const rows = (t: keyof typeof TABLES) => readCopyTsv(file(t), TABLES[t]);

  const wanted = opts.sessions === 'before-legiscan' ? sessionsBeforeLegiscan(crosswalk, state) : opts.sessions;
  if (!wanted.length) throw new Error(`no sessions to plan for ${state}`);

  // A session whose stored rows came through a routes file is refused without one (requiredRoutes.ts), before the dump or
  // the database is read. Only the sessions this run plans: one it skips as held (below) writes nothing.
  const toPlan = wanted.filter((id) => {
    const cw = crosswalk.find((r) => r.state === state && r.identifier === id);
    return !cw || cw.heldBy === 'openstates' || opts.includeHeld || (opts.mergedForPeople && cw.heldBy === 'openstates+legiscan');
  });
  const waived = checkRequiredRoutes({ state, identifiers: toPlan, routes: opts.routes, registry: opts.requiredRoutes ?? loadRequiredRoutes(), waiver: opts.routesWaiver });
  for (const w of waived) console.warn(`WITHOUT REQUIRED ROUTES (${JSON.stringify(opts.routesWaiver)}): ${w}`);

  // --- The dump's sessions, checked against the crosswalk.
  const dumpSessions = new Map<string, Record<string, string | null>>();
  for await (const r of rows('legislativesession')) dumpSessions.set(r.identifier!, r);

  const { rows: dbSessions } = await query(
    'SELECT external_id, source FROM essentials.legislative_sessions WHERE jurisdiction = $1',
    [jurisdiction],
  );
  const legiscanHeld = new Set(dbSessions.filter((r) => r.source === 'legiscan').map((r) => String(r.external_id)));

  const plans: SessionPlan[] = [];
  const loadBySessionUuid = new Map<string, SessionPlan>();
  for (const identifier of wanted) {
    const cw = crosswalk.find((r) => r.state === state && r.identifier === identifier);
    if (!cw) throw new Error(`${state} ${identifier}: no row in the session crosswalk. Add a reviewed row first (ADR 0010 § 2).`);
    const dumped = dumpSessions.get(identifier);
    if (!dumped) throw new Error(`${state} ${identifier}: not in the extract (${extractDir})`);
    // A reviewed correction of a date the dump has wrong (crosswalk [date-fix …]): only while the dump still says the old date.
    const ds = { ...dumped };
    for (const f of cw.dateFixes) {
      if ((day(dumped[f.field]) ?? 'none') !== f.from) { // `none`: the dump leaves the date empty
        throw new Error(`${state} ${identifier}: the crosswalk's date-fix expects ${f.field} ${f.from}, the dump says ${dumped[f.field]}. Re-check the row.`);
      }
      ds[f.field] = f.to;
    }
    let dumpClass: 'primary' | 'special' = ds.classification === 'special' ? 'special' : 'primary'; // older sessions carry an empty class
    // A reviewed correction of the class the dump has wrong (crosswalk [class-fix …]): only while the dump still says the old one.
    if (cw.classFix) {
      if (dumpClass !== cw.classFix.from) {
        throw new Error(`${state} ${identifier}: the crosswalk's class-fix expects ${cw.classFix.from}, the dump says ${dumpClass}. Re-check the row.`);
      }
      dumpClass = cw.classFix.to;
    }
    if (year(ds.start_date) !== cw.startYear || year(ds.end_date) !== cw.endYear || dumpClass !== cw.classification) {
      throw new Error(
        `${state} ${identifier}: the crosswalk says ${cw.classification} ${cw.startYear}-${cw.endYear}, the dump ` +
        `${dumpClass} ${ds.start_date}..${ds.end_date}. Fix the crosswalk row.`,
      );
    }
    if (cw.heldBy !== 'openstates' && !opts.includeHeld && !(opts.mergedForPeople && cw.heldBy === 'openstates+legiscan')) {
      plans.push({ identifier, status: 'skip_held', reason: cw.note, bills: [], votes: [], counts: emptyCounts(), unmatched: [] });
      continue;
    }
    if (cw.heldBy === 'openstates' && cw.legiscanSessionId !== null && legiscanHeld.has(String(cw.legiscanSessionId))) {
      throw new Error(
        `${state} ${identifier}: the crosswalk gives it to Open States, but the database still holds LegiScan session ` +
        `${cw.legiscanSessionId}. The swap migration (delete the LegiScan rows) comes first (ADR 0010 § 3).`,
      );
    }
    // A special session the dump gives no class (read as primary, as the crosswalk row must say: SD 2025s; Colorado calls
    // one an "Extraordinary Session": CO 2020B) is named by the dump's own name.
    const name = cw.classification === 'special' || /\b(special|extraordinary)\b/i.test(ds.name ?? '')
      ? specialSessionName(state, identifier)
      : regularSessionName(state, identifier, cw.startYear, cw.endYear);
    const plan: SessionPlan = {
      identifier, status: 'load',
      session: {
        externalId: `openstates:${identifier}`, jurisdiction, name,
        startDate: day(ds.start_date), endDate: day(ds.end_date), isCurrent: ds.active === 't', source: 'openstates',
      },
      bills: [], votes: [], counts: emptyCounts(), unmatched: [],
    };
    plans.push(plan);
    loadBySessionUuid.set(ds.id!, plan);
  }
  if (!loadBySessionUuid.size) return plans;

  // --- name_overrides.json, as convert.py applied it: a listed row is read as tied to the person the entry names.
  const routed = new Set<string>();
  const seenRows = { votes: new Set<string>(), sponsorships: new Set<string>() };
  const route = (kind: 'votes' | 'sponsorships', rowId: string, personId: string | null, plan: SessionPlan): string | null => {
    seenRows[kind].add(rowId);
    const r = opts.routes?.[kind][rowId];
    if (!r) return personId;
    if (r.from !== personId || r.session !== plan.identifier) {
      throw new Error(`${state} ${kind} row ${rowId}: the routes file says ${r.session} ${r.from ?? 'no person'}, the extract ${plan.identifier} ${personId ?? 'no person'}. Re-run convert.py --override-routes on this extract.`);
    }
    routed.add(`${kind}|${rowId}`);
    if (r.by === 'official_list') plan.counts.officialListVotes++;
    else plan.counts.overrideRoutes[kind]++;
    return r.to;
  };

  // --- Bills of the sessions to load.
  interface BillWork {
    plan: SessionPlan; sessionUuid: string; bill: BillPlan; classes: Set<string>; passed: boolean; sources: Set<string>;
    sponsorships: Array<{ rowId: string; name: string; entity: string; primary: boolean; personId: string | null }>;
  }
  const bills = new Map<string, BillWork>();
  // Carry-over states: the session before each planned one (by start year), read from the dump whether planned or not.
  const carry = CARRY_OVER_STATES.has(state);
  const previousOf = new Map<string, string>(); // previous session uuid → planned session uuid
  if (carry) {
    for (const [uuid, plan] of loadBySessionUuid) {
      const startYear = Number(plan.session!.startDate!.slice(0, 4));
      const prev = [...dumpSessions.values()].filter((d) => year(d.start_date) === startYear - 1);
      if (prev.length > 1) throw new Error(`${state} ${plan.identifier}: ${prev.length} dump sessions start in ${startYear - 1}; the carry-over rule needs one`);
      if (prev.length === 1) previousOf.set(prev[0].id!, uuid);
    }
  }
  const previousBillNumber = new Map<string, string>(); // bill uuid → number, for the previous sessions' roll calls
  // bill uuid → number of the sessions not planned, kept only when roll-call-copies.tsv names a planned session (KeptElsewhere)
  const keptElsewhereBills = (opts.copies ?? []).some((d) => d.state === state && d.source === 'openstates' && d.decision !== 'real'
    && [...loadBySessionUuid.values()].some((p) => p.identifier === d.session));
  const otherBillNumber = new Map<string, string>();
  for await (const r of rows('bill')) {
    if (carry && previousOf.has(r.legislative_session_id!)) previousBillNumber.set(r.id!, r.identifier ?? '');
    const plan = loadBySessionUuid.get(r.legislative_session_id!);
    if (!plan) { if (keptElsewhereBills) otherBillNumber.set(r.id!, r.identifier ?? ''); continue; }
    bills.set(r.id!, {
      plan, sessionUuid: r.legislative_session_id!, classes: new Set(), passed: !!r.latest_passage_date, sources: new Set(), sponsorships: [],
      bill: {
        externalId: r.id!, number: r.identifier ?? '', title: r.title ?? '', summary: null,
        rawStatus: r.latest_action_description, statusLabel: 'Introduced',
        introducedAt: day(r.first_action_date), passedAt: day(r.latest_passage_date), signedAt: null,
        url: null, sponsorId: null, cosponsorIds: [],
        subjects: [...new Set(pgArray(r.subject).map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean))],
      },
    });
  }
  for await (const r of rows('billabstract')) {
    const b = bills.get(r.bill_id!);
    if (b && !b.bill.summary && r.abstract?.trim()) b.bill.summary = r.abstract.trim();
  }
  for await (const r of rows('billsource')) {
    const b = bills.get(r.bill_id!);
    if (b && !b.bill.url && r.url) b.bill.url = r.url;
    if (b && r.url) b.sources.add(sourceKey(r.url));
  }
  for await (const r of rows('billaction')) {
    const b = bills.get(r.bill_id!);
    if (!b) continue;
    const cls = pgArray(r.classification);
    for (const c of cls) b.classes.add(c);
    if (cls.includes('executive-signature') || cls.includes('became-law')) {
      const d = day(r.date);
      if (d && (!b.bill.signedAt || d < b.bill.signedAt)) b.bill.signedAt = d;
    }
  }
  for await (const r of rows('billsponsorship')) {
    const b = bills.get(r.bill_id!);
    if (b) b.sponsorships.push({ rowId: r.id!, name: r.name ?? '', entity: r.entity_type ?? '', primary: r.primary === 't', personId: route('sponsorships', r.id!, r.person_id, b.plan) });
  }

  // --- One bill under two bill objects (bill-copies.tsv, task 75): only the kept object is planned; the copy's roll calls
  // move to it below. Every listed pair of a planned session must be one bill by the dump's own fields.
  const copyOf = new Map<string, string>(); // copy bill uuid → kept bill uuid
  const sponsorChecks: Array<{ where: string; copy: BillWork; kept: BillWork }> = [];
  const copyPairs = new Map<string, BillCopyPair>(); // by copy bill uuid
  const crossCopies = new Map<string, string>(); // copy bill uuid → row label, for a copy of a bill of another session
  const billCopyRows = (opts.billCopies ?? loadBillCopies()).filter((c) => c.state === state);
  for (const plan of loadBySessionUuid.values()) {
    const rowsHere = billCopyRows.filter((c) => c.session === plan.identifier);
    if (!rowsHere.length) continue;
    const byNumber = new Map<string, string[]>();
    for (const [id, b] of bills) if (b.plan === plan) byNumber.set(b.bill.number, [...(byNumber.get(b.bill.number) ?? []), id]);
    const sponsorSet = (b: BillWork) => b.sponsorships.filter((s) => s.entity === 'person').map((s) => `${s.personId ?? s.name}|${s.primary}`).sort().join(',');
    for (const c of rowsHere) {
      if (c.keptSession) {
        // A copy of a bill of ANOTHER session (ND 2021: the special session's bills filed under 67 too): left out, never moved.
        const where = `bill-copies.tsv: ${state} ${c.session} ${c.copyBill} = ${c.keptSession} ${c.keptBill}`;
        const ci = byNumber.get(c.copyBill) ?? [];
        if (ci.length !== 1) throw new Error(`${where}: the extract holds ${ci.length} bill object(s) ${c.copyBill} in this session, want one. Re-check the row.`);
        const keptPlan = [...loadBySessionUuid.values()].find((p) => p.identifier === c.keptSession);
        let keptId = '';
        if (keptPlan) {
          const ki = [...bills].filter(([, b]) => b.plan === keptPlan && b.bill.number === c.keptBill).map(([id]) => id);
          if (ki.length !== 1) throw new Error(`${where}: the extract holds ${ki.length} bill object(s) ${c.keptBill} in ${c.keptSession}, want one. Re-check the row.`);
          // No title test: two scrapes title one bill differently (ND 2021: the summary under 67, the act title under 67S1).
          // The identity rests on the reviewed row and its legislature page.
          keptId = ki[0];
        }
        crossCopies.set(ci[0], where);
        copyPairs.set(ci[0], { copyBill: c.copyBill, keptBill: c.keptBill, keptSession: c.keptSession, copyExternalId: ci[0], keptExternalId: keptId, droppedRollCalls: {}, movedRollCalls: [] });
        bills.delete(ci[0]);
        plan.billCopies ??= { bills: 0, rollCallsDropped: 0, rollCallsMoved: 0, pairs: [] };
        plan.billCopies.bills++;
        plan.billCopies.pairs.push(copyPairs.get(ci[0])!);
        continue;
      }
      const where = `bill-copies.tsv: ${state} ${c.session} ${c.copyBill} = ${c.keptBill}`;
      const ci = byNumber.get(c.copyBill) ?? [], ki = byNumber.get(c.keptBill) ?? [];
      if (ci.length !== 1 || ki.length !== 1) throw new Error(`${where}: the extract holds ${ci.length} bill object(s) ${c.copyBill} and ${ki.length} ${c.keptBill} in this session, want one each. Re-check the row.`);
      const cb = bills.get(ci[0])!, kb = bills.get(ki[0])!;
      if (cb.bill.title !== kb.bill.title) throw new Error(`${where}: the titles differ, so they are not shown to be one bill. Re-check the row.`);
      const cs = [...cb.sources].sort().join(' '), ks = [...kb.sources].sort().join(' ');
      if (!cs || cs !== ks) throw new Error(`${where}: the two objects do not cite the same source page (${cs || 'none'} | ${ks || 'none'}). Re-check the row.`);
      // Sponsors listed differently (SD 2022: HJR 1, the pre-filed number, lists 14 of the 31 sponsors of HJR 5001) are
      // checked once the people are resolved, below: every sponsorship the copy would store must be one the kept bill stores.
      if (sponsorSet(cb) !== sponsorSet(kb)) sponsorChecks.push({ where, copy: cb, kept: kb });
      copyOf.set(ci[0], ki[0]);
      copyPairs.set(ci[0], { copyBill: c.copyBill, keptBill: c.keptBill, copyExternalId: ci[0], keptExternalId: ki[0], droppedRollCalls: {}, movedRollCalls: [] });
      bills.delete(ci[0]);
      plan.billCopies ??= { bills: 0, rollCallsDropped: 0, rollCallsMoved: 0, pairs: [] };
      plan.billCopies.bills++;
      plan.billCopies.pairs.push(copyPairs.get(ci[0])!);
    }
  }

  // --- Roll calls of the sessions to load.
  interface EventWork {
    plan: SessionPlan; billId: string; motion: string; date: string | null; result: string; chamber: string | null; yes: number; no: number;
    /** For the copy test (rollCallCopies.ts): organization, every count, every voter by name, the scrape time. */
    org: string; allCounts: string[]; voters: Map<string, string>; createdAt: number | null;
    /** The dump's own motion text, before a size rule rewrites `motion` (compared with a roll call of another session). */
    rawMotion: string;
    /** The copy bill this roll call was listed on (bill-copies.tsv), now planned on the kept bill. */
    fromCopy?: string;
  }
  const chambers = new Map<string, string>();
  for await (const r of rows('organization')) if (r.classification === 'lower' || r.classification === 'upper') chambers.set(r.id!, r.classification);
  const events = new Map<string, EventWork>();
  // Kept roll calls of copies (roll-call-copies.tsv) that sit in a session not planned (an earlier one): read, never written.
  const plannedIdentifiers = new Set([...loadBySessionUuid.values()].map((p) => p.identifier));
  const keptElsewhereIds = new Set((opts.copies ?? []).filter((d) => d.state === state && d.source === 'openstates'
    && d.decision !== 'real' && plannedIdentifiers.has(d.session)).map((d) => d.keptId));
  const elsewhere = new Map<string, KeptElsewhere>();
  const sessionByUuid = new Map([...dumpSessions.values()].map((d) => [d.id!, d]));
  const previousKeys = new Map<string, Set<string>>(); // planned session uuid → carryKey of the previous session's roll calls
  for await (const r of rows('voteevent')) {
    const later = carry ? previousOf.get(r.legislative_session_id!) : undefined;
    if (later && r.bill_id && previousBillNumber.has(r.bill_id)) {
      const set = previousKeys.get(later) ?? new Set<string>();
      set.add(carryKey(previousBillNumber.get(r.bill_id)!, day(r.start_date), r.motion_text || 'Vote'));
      previousKeys.set(later, set);
    }
    const plan = loadBySessionUuid.get(r.legislative_session_id!);
    if (!plan) {
      if (keptElsewhereIds.has(r.id!)) {
        const s = sessionByUuid.get(r.legislative_session_id!);
        elsewhere.set(r.id!, {
          sessionStart: day(s?.start_date ?? null), sessionIdentifier: s?.identifier ?? r.legislative_session_id!,
          billNumber: (r.bill_id && otherBillNumber.get(r.bill_id)) || '', date: day(r.start_date), org: r.organization_id ?? '',
          rawMotion: r.motion_text || 'Vote', allCounts: [], voters: new Map(),
        });
      }
      continue;
    }
    if (r.bill_id && crossCopies.has(r.bill_id)) {
      throw new Error(`${crossCopies.get(r.bill_id)}: the copy carries roll call ${r.id}; a roll call is never moved across sessions. Decide it on the legislature's record first.`);
    }
    const fromCopy = r.bill_id && copyOf.has(r.bill_id) ? r.bill_id : undefined;
    const billId = fromCopy ? copyOf.get(fromCopy)! : r.bill_id;
    const b = billId ? bills.get(billId) : undefined;
    if (!billId) { plan.counts.rollCallsNoBill++; continue; }
    if (!b || b.plan !== plan) { plan.counts.rollCallsOtherSession++; continue; }
    const created = r.created_at ? Date.parse(r.created_at.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00')) : NaN;
    events.set(r.id!, {
      fromCopy, plan, billId, motion: r.motion_text || 'Vote', date: day(r.start_date), result: resultLabel(r.result), chamber: (r.organization_id && chambers.get(r.organization_id)) || null, yes: 0, no: 0,
      org: r.organization_id ?? '', allCounts: [], voters: new Map(), createdAt: Number.isFinite(created) ? created : null,
      rawMotion: r.motion_text || 'Vote',
    });
  }
  if (carry) {
    const uuidOf = new Map([...loadBySessionUuid].map(([u, p]) => [p, u]));
    for (const [id, e] of events) {
      const uuid = uuidOf.get(e.plan)!;
      const v = carryOverVerdict(Number(e.plan.session!.startDate!.slice(0, 4)), e.date,
        carryKey(bills.get(e.billId)!.bill.number, e.date, e.motion), previousKeys.get(uuid) ?? new Set());
      if (v === 'keep') continue;
      events.delete(id); // its member votes are then read as rows of no planned roll call
      if (v === 'repeat') e.plan.counts.rollCallsCarryRepeat++;
      else e.plan.counts.rollCallsBeforeTerm++;
    }
  }
  if (TERM_DATED_STATES.has(state)) {
    for (const [id, e] of events) {
      const v = termVerdict(e.plan.session!.startDate, e.plan.session!.endDate, e.date);
      if (v === 'keep') continue;
      events.delete(id); // its member votes are then read as rows of no planned roll call
      if (v === 'before_term') e.plan.counts.rollCallsBeforeTerm++;
      else e.plan.counts.rollCallsAfterTerm++;
    }
  }
  for await (const r of rows('votecount')) {
    const far = elsewhere.get(r.vote_event_id!);
    if (far) far.allCounts.push(`${r.option}=${r.value}`);
    const e = events.get(r.vote_event_id!);
    if (!e) continue;
    e.allCounts.push(`${r.option}=${r.value}`);
    if (r.option === 'yes') e.yes = Number(r.value) || 0;
    else if (r.option === 'no') e.no = Number(r.value) || 0;
  }
  const personVotes: Array<{ eventId: string; option: string; name: string; personId: string | null; note: string }> = [];
  const voters = new Map<string, number>();
  for await (const r of rows('personvote')) {
    const e = events.get(r.vote_event_id!);
    if (e) {
      personVotes.push({ eventId: r.vote_event_id!, option: r.option ?? '', name: r.voter_name ?? '', personId: route('votes', r.id!, r.voter_id, e.plan), note: (r.note ?? '').trim() });
      e.voters.set(voterKey(r.voter_name ?? ''), r.option ?? '');
      voters.set(r.vote_event_id!, (voters.get(r.vote_event_id!) ?? 0) + 1);
    }
    else {
      elsewhere.get(r.vote_event_id!)?.voters.set(voterKey(r.voter_name ?? ''), r.option ?? '');
      seenRows.votes.add(r.id!);
    }
  }
  // A roll call whose listed voters leave out a whole side its totals count (TALLY_CHECKED_STATES): left out, with its votes.
  if (TALLY_CHECKED_STATES.has(state)) {
    const listed = new Map<string, { yes: number; no: number; listed: number }>();
    for (const v of personVotes) {
      const l = listed.get(v.eventId) ?? { yes: 0, no: 0, listed: 0 };
      l.listed++;
      if (v.option === 'yes') l.yes++;
      else if (v.option === 'no') l.no++;
      listed.set(v.eventId, l);
    }
    const out = new Set<string>();
    for (const [id, e] of events) {
      if (missingSide({ yes: e.yes, no: e.no }, listed.get(id) ?? { yes: 0, no: 0, listed: 0 })) { out.add(id); e.plan.counts.rollCallsMissingSide++; }
    }
    for (const id of out) { events.delete(id); voters.delete(id); }
    for (let i = personVotes.length - 1; i >= 0; i--) if (out.has(personVotes[i].eventId)) personVotes.splice(i, 1);
  }
  // A roll call of a copy bill (bill-copies.tsv): the same roll call as one of the kept bill is left out; one only the copy
  // carries stays, on the kept bill. The witness is the roll call's source page, and the data must agree with it.
  const fromCopies = [...events].filter(([, e]) => e.fromCopy);
  if (fromCopies.length) {
    const vsrc = new Map<string, Set<string>>();
    for await (const r of rows('votesource')) {
      if (r.url && events.has(r.vote_event_id!)) vsrc.set(r.vote_event_id!, (vsrc.get(r.vote_event_id!) ?? new Set()).add(sourceKey(r.url)));
    }
    const srcOf = (id: string) => [...(vsrc.get(id) ?? [])].sort().join(' ');
    // Exact: every voter by name and by person id, no renames allowed (sameVoters' tolerance is for other scrapes).
    const keptBills = new Set(fromCopies.map(([, e]) => e.billId)); // a moved roll call already carries the kept bill's id
    const people = new Map<string, string[]>();
    for (const v of personVotes) if (keptBills.has(events.get(v.eventId)!.billId)) people.set(v.eventId, [...(people.get(v.eventId) ?? []), `${v.personId ?? v.name}|${v.option}`]);
    const peopleOf = (id: string) => (people.get(id) ?? []).sort().join(',');
    const same = (aId: string, a: EventWork, bId: string, b: EventWork) => a.date === b.date && a.org === b.org && a.motion === b.motion
      && [...a.allCounts].sort().join(',') === [...b.allCounts].sort().join(',') && sameVoters(a.voters, b.voters, 0) && peopleOf(aId) === peopleOf(bId);
    const dropIds = new Set<string>();
    for (const [id, e] of fromCopies) {
      const pair = copyPairs.get(e.fromCopy!)!;
      const kept = [...events].filter(([, k]) => !k.fromCopy && k.billId === e.billId);
      const bySource = kept.filter(([kid]) => srcOf(id) !== '' && srcOf(kid) === srcOf(id));
      const twins = bySource.filter(([kid, k]) => same(id, e, kid, k));
      if (bySource.length && twins.length !== 1) {
        throw new Error(`bill-copies.tsv: ${state} ${e.plan.identifier} ${pair.copyBill} roll call ${id} cites the same source page as ${bySource.map(([k]) => k).join(', ')} on ${pair.keptBill}, but ${twins.length ? 'matches several' : 'its date, chamber, motion, counts or voters differ'}. Re-check the row.`);
      }
      if (!twins.length && kept.some(([kid, k]) => same(id, e, kid, k))) {
        throw new Error(`bill-copies.tsv: ${state} ${e.plan.identifier} ${pair.copyBill} roll call ${id} has the data of a roll call of ${pair.keptBill} but cites another source page (or none): one roll call or two? Decide it on the legislature's record (roll-call-copies.tsv cannot list a pair across two bills yet).`);
      }
      if (twins.length === 1) {
        pair.droppedRollCalls[id] = twins[0][0];
        e.plan.billCopies!.rollCallsDropped++;
        dropIds.add(id);
      } else {
        pair.movedRollCalls.push(id);
        e.plan.billCopies!.rollCallsMoved++;
      }
    }
    for (const id of dropIds) events.delete(id);
    for (let i = personVotes.length - 1; i >= 0; i--) if (dropIds.has(personVotes[i].eventId)) personVotes.splice(i, 1);
    for (const id of dropIds) voters.delete(id);
  }
  // A corrected session date (crosswalk [date-fix …]) must still hold every one of the session's roll calls.
  for (const e of events.values()) {
    const s = e.plan.session!;
    const fixed = crosswalk.find((r) => r.state === state && r.identifier === e.plan.identifier)?.dateFixes.length;
    if (fixed && e.date && ((s.startDate && e.date < s.startDate) || (s.endDate && e.date > s.endDate))) {
      throw new Error(`${state} ${e.plan.identifier}: a roll call of ${e.date} is outside the corrected session dates ${s.startDate}..${s.endDate}. Re-check the date-fix.`);
    }
  }
  // A state's size rule (SD, CO): by every voter the dump lists, held or not.
  if (SIZE_RULES[state]) {
    const rsrc = new Map<string, string[]>(); // the roll call's source pages, for a rule that reads them (OR)
    if (SIZE_RULES[state].committeeFromSource) {
      for await (const r of rows('votesource')) if (r.url && events.has(r.vote_event_id!)) rsrc.set(r.vote_event_id!, [...(rsrc.get(r.vote_event_id!) ?? []), r.url]);
    }
    for (const [id, e] of events) {
      const r = rollCallBySize(state, e.chamber, voters.get(id) ?? 0, e.motion, rsrc.get(id) ?? []);
      e.chamber = r.chamber; e.motion = r.question;
      if (r.committee) e.plan.counts.rollCallsCommittee++;
      if (r.chamberFromSize) e.plan.counts.rollCallsChamberFromSize++;
    }
  }
  // A member vote tied to the right name in the wrong chamber (chamber-person-fixes.tsv, task 71): after the routes file and
  // the size rule, so the chamber is the one the row is stored with. A fix that moves no vote of a planned session is stale.
  const chamberFixes = (opts.chamberFixes ?? loadChamberPersonFixes()).filter((f) => f.state === state);
  if (chamberFixes.length) {
    const used = new Map<ChamberPersonFix, number>();
    for (const v of personVotes) {
      const e = events.get(v.eventId)!;
      const to = fixedPerson(chamberFixes, state, e.plan.identifier, e.chamber, v.personId, used);
      if (to !== v.personId) { v.personId = to; e.plan.counts.chamberPersonFixes++; }
    }
    const plannedIds = new Set([...loadBySessionUuid.values()].map((p) => p.identifier));
    for (const f of chamberFixes) {
      if (plannedIds.has(f.session) && !used.get(f)) {
        throw new Error(`${state} ${f.session}: chamber-person-fixes.tsv moves ${f.fromPerson} to ${f.toPerson} on ${f.chamber} roll calls, but no member vote of this extract matches. Re-check the row.`);
      }
    }
  }
  // A route for a planned session must name a row of this extract (a roll call left out above still counts as seen).
  const planned = new Set([...loadBySessionUuid.values()].map((p) => p.identifier));
  for (const kind of ['votes', 'sponsorships'] as const) {
    for (const [rowId, r] of Object.entries(opts.routes?.[kind] ?? {})) {
      if (planned.has(r.session) && !routed.has(`${kind}|${rowId}`) && !seenRows[kind].has(rowId)) {
        throw new Error(`${state} ${r.session}: the routes file lists ${kind} row ${rowId}, which this extract does not hold. Re-run convert.py --override-routes on this extract.`);
      }
    }
  }
  for (const [rowId, l] of Object.entries(opts.routes?.leads ?? {})) {
    if (planned.has(l.session) && !seenRows.sponsorships.has(rowId)) {
      throw new Error(`${state} ${l.session}: the routes file names sponsorship row ${rowId} (${l.bill}) as a lead, which this extract does not hold. Re-run convert.py --override-routes on this extract.`);
    }
  }

  const dropped = planCopies(state, [...loadBySessionUuid.values()], events, opts.copies ?? [], elsewhere, (id) => bills.get(id)?.bill.number ?? '');

  // --- Who we hold. One lookup for every person id the plan names.
  const personIds = new Set<string>();
  for (const b of bills.values()) for (const s of b.sponsorships) if (s.personId) personIds.add(s.personId);
  for (const { copy } of sponsorChecks) for (const s of copy.sponsorships) if (s.personId) personIds.add(s.personId);
  for (const v of personVotes) if (v.personId) personIds.add(v.personId);
  const resolved = await resolveMemberIds(query, 'openstates', [...personIds]);
  const resolve = (personId: string | null): { pid: string } | { skip: SkipReason } => {
    if (!personId) return { skip: 'no_person_id' };
    const r = resolved.get(personId);
    if (!r) return { skip: 'not_held' };
    if (r.trusted.length === 1) return { pid: r.trusted[0] };
    if (r.trusted.length > 1) return { skip: 'two_people' };
    return { skip: 'name_only' };
  };

  // A listed pair whose sponsors the dump lists differently: dropping the copy must lose no sponsorship we would store. Each
  // person sponsorship of the copy that resolves to a member must be one of the kept bill's, with the same primary flag.
  // One that resolves to nobody would not be stored from either object.
  for (const { where, copy, kept } of sponsorChecks) {
    const held = (b: BillWork) => new Set(b.sponsorships.filter((s) => s.entity === 'person').flatMap((s) => {
      const r = resolve(s.personId);
      return 'pid' in r ? [`${r.pid}|${s.primary}`] : [];
    }));
    const keptHeld = held(kept);
    const lost = [...held(copy)].filter((k) => !keptHeld.has(k));
    if (lost.length) throw new Error(`${where}: the sponsors differ (person ids or primary flags), and dropping ${copy.bill.number} would lose ${lost.length} sponsorship(s) of a member we hold (${lost.join(', ')}). Re-check the row.`);
  }

  const matched = new Map<SessionPlan, Set<string>>();
  const unmatched = new Map<SessionPlan, Map<string, UnmatchedPerson>>();
  const noteMatched = (plan: SessionPlan, pid: string) => {
    const s = matched.get(plan) ?? new Set<string>(); s.add(pid); matched.set(plan, s);
  };
  const noteUnmatched = (plan: SessionPlan, personId: string | null, name: string, reason: SkipReason, kind: 'votes' | 'sponsorships') => {
    if (!personId) return;
    const m = unmatched.get(plan) ?? new Map<string, UnmatchedPerson>();
    const u = m.get(personId) ?? { personId, name, reason, votes: 0, sponsorships: 0 };
    u[kind]++;
    m.set(personId, u);
    unmatched.set(plan, m);
  };

  // --- Bills: sponsor, cosponsors, status.
  for (const b of bills.values()) {
    const { plan, bill } = b;
    bill.statusLabel = statusFromActions(b.classes, b.passed);
    const primaries = b.sponsorships.filter((s) => s.primary && s.entity === 'person');
    if (primaries.length > 1) plan.counts.billsSeveralPrimaries++;
    // The lead the routes file names (South Dakota, from the legislature's record; North Dakota, from the Legislative Branch's
    // API file): the one sponsor, the rest cosponsors.
    const leads = b.sponsorships.filter((s) => opts.routes?.leads?.[s.rowId]);
    if (leads.length > 1) throw new Error(`${state} ${plan.identifier} ${bill.number}: the routes file names ${leads.length} leads (${leads.map((s) => s.rowId).join(', ')}). Re-run convert.py --override-routes.`);
    const lead = leads[0];
    if (lead) {
      const l = opts.routes!.leads![lead.rowId];
      // A non-primary lead only where the dump marks no primary person on the bill (North Dakota's 67th: none marked).
      if (lead.entity !== 'person' || (!lead.primary && primaries.length > 0) || l.session !== plan.identifier) {
        throw new Error(`${state} ${plan.identifier} ${bill.number}: the routes file names sponsorship row ${lead.rowId} as the lead (${l.session} ${l.bill}), but the extract has it as a ${lead.primary ? 'primary' : 'non-primary'} ${lead.entity} row of ${plan.identifier}. Re-run convert.py --override-routes.`);
      }
      plan.counts.leadsFromRecord++;
    }
    const co = new Set<string>();
    for (const s of b.sponsorships) {
      if (s.entity !== 'person') { plan.counts.sponsorshipsSkipped.organization++; continue; }
      const r = resolve(s.personId);
      if ('skip' in r) {
        plan.counts.sponsorshipsSkipped[r.skip]++;
        noteUnmatched(plan, s.personId, s.name, r.skip, 'sponsorships');
        continue;
      }
      noteMatched(plan, r.pid);
      if (lead ? s === lead : s.primary && primaries.length === 1) bill.sponsorId = r.pid;
      else co.add(r.pid);
    }
    if (bill.sponsorId) co.delete(bill.sponsorId);
    bill.cosponsorIds = [...co];
    plan.bills.push(bill);
    plan.counts.bills++;
    if (bill.sponsorId) plan.counts.sponsors++;
    plan.counts.cosponsors += bill.cosponsorIds.length;
    if (bill.subjects.length) plan.counts.billsWithSubjects++;
    plan.counts.subjectRows += bill.subjects.length;
  }

  // --- One person id listed more than once on a roll call, the listings' district notes differing (Georgia, task 9x GA
  // 2026-12-09: "CAMPBELL 35TH" and "CAMPBELL 171ST" under the id of the member we hold for one of the two seats). The first
  // listing used to win, so where the namesake came first the held member got the namesake's vote (CA_0652). Keep the
  // listing whose note names the held person's seat on the roll call's date and chamber (our office terms); when none or
  // more than one does, leave the vote out and list it. Never by order. Listings with no note, or the same note, are as before.
  const byListing = new Map<string, number[]>();
  personVotes.forEach((v, i) => {
    if (!v.personId) return;
    const k = `${v.eventId}|${v.personId}`;
    byListing.set(k, [...(byListing.get(k) ?? []), i]);
  });
  const namesakeGroups = [...byListing.values()].filter((ix) => ix.length > 1
    && ix.some((i) => personVotes[i].note !== '') && new Set(ix.map((i) => personVotes[i].note)).size > 1);
  if (namesakeGroups.length) {
    const held = (ix: number[]) => resolve(personVotes[ix[0]].personId);
    const pids = [...new Set(namesakeGroups.map(held).flatMap((r) => ('pid' in r ? [r.pid] : [])))];
    const seatRows = pids.length ? (await query(NAMESAKE_SEATS_SQL, [pids])).rows : [];
    const drop = new Set<number>();
    for (const ix of namesakeGroups) {
      const r = held(ix);
      if (!('pid' in r)) continue; // a person we do not hold: skipped below as before
      const v0 = personVotes[ix[0]];
      const e = events.get(v0.eventId)!;
      const ns = (e.plan.namesakes ??= { kept: 0, refused: [] });
      const seats = seatsOn(seatRows, r.pid, e.chamber, e.date);
      const match = ix.filter((i) => { const n = noteSeat(personVotes[i].note); return n !== null && seats.has(n); });
      if (match.length === 1) {
        for (const i of ix) if (i !== match[0]) drop.add(i);
        ns.kept++;
      } else {
        for (const i of ix) drop.add(i);
        ns.refused.push({ voteEventId: v0.eventId, personId: v0.personId!, notes: ix.map((i) => personVotes[i].note), seats: [...seats].sort() });
      }
    }
    for (let i = personVotes.length - 1; i >= 0; i--) if (drop.has(i)) personVotes.splice(i, 1);
  }

  // --- Member votes. One row per (politician, bill, session, roll call): the votes table's unique key.
  const seen = new Set<string>();
  const eventsWithRows = new Set<string>();
  for (const v of personVotes) {
    const e = events.get(v.eventId)!;
    const r = resolve(v.personId);
    if (dropped.has(v.eventId)) {
      if ('pid' in r) e.plan.copies!.votesDropped++;
      continue;
    }
    if ('skip' in r) {
      e.plan.counts.votesSkipped[r.skip]++;
      noteUnmatched(e.plan, v.personId, v.name, r.skip, 'votes');
      continue;
    }
    noteMatched(e.plan, r.pid);
    const key = `${r.pid}|${e.billId}|${v.eventId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    eventsWithRows.add(v.eventId);
    e.plan.votes.push({
      politicianId: r.pid, billExternalId: e.billId, billNumber: bills.get(e.billId)!.bill.number, chamber: e.chamber, externalVoteId: v.eventId, voteQuestion: e.motion,
      position: normalizeVoteCast(v.option), voteDate: e.date, result: e.result, yeaCount: e.yes, nayCount: e.no,
    });
    e.plan.counts.memberVotes++;
  }
  for (const [id, e] of events) {
    if (dropped.has(id)) continue;
    if (eventsWithRows.has(id)) e.plan.counts.rollCalls++;
    else e.plan.counts.rollCallsNoHeldVoter++;
  }

  for (const plan of plans) {
    if (plan.status !== 'load') continue;
    plan.counts.matchedPeople = matched.get(plan)?.size ?? 0;
    const u = [...(unmatched.get(plan)?.values() ?? [])].sort((a, b) => b.votes + b.sponsorships - (a.votes + a.sponsorships));
    plan.unmatched = u;
    plan.counts.unmatchedPeople = u.length;
    plan.bills.sort((a, b) => a.externalId.localeCompare(b.externalId));
  }
  return plans;
}
