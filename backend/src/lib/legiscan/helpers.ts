/**
 * helpers.ts — pure helpers for the LegiScan state-legislature refresh (no I/O).
 *
 * Ported from the Python loader (backend/scripts/legiscan/import_state_legislative.py) so the
 * refresh can run as a Render cron job next to the other `ev-jobs-*` jobs. ev-cto decision 0031.
 *
 * Antipartisan rule: nothing here reads, stores or returns a legislator's party.
 */

export const STATE_NAMES: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California',
  CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia',
  FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois',
  IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana',
  ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan',
  MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana',
  NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey',
  NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota',
  OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania',
  RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee',
  TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington',
  WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
  // No PR: LegiScan has no Puerto Rico dataset (getDatasetList answers "Invalid state PR").
};

/** `legislative_sessions.jurisdiction` value for a state: the lower-case full name. */
export function jurisdictionFor(stateCode: string): string {
  return STATE_NAMES[stateCode].toLowerCase();
}

const NICKNAME_GROUPS: Array<[string, string]> = [
  ['bill', 'william'], ['bob', 'robert'], ['bobby', 'robert'], ['rob', 'robert'],
  ['jim', 'james'], ['jimmy', 'james'], ['joe', 'joseph'], ['mike', 'michael'],
  ['tom', 'thomas'], ['tommy', 'thomas'], ['tom', 'tommy'], ['dick', 'richard'], ['rick', 'richard'], ['rich', 'richard'],
  ['ron', 'ronald'], ['ron', 'ronnie'], ['ronnie', 'ronald'], ['dan', 'daniel'], ['danny', 'daniel'], ['ed', 'edward'],
  ['ted', 'theodore'], ['ted', 'edward'], ['pat', 'patricia'], ['pat', 'patrick'],
  ['chris', 'christopher'], ['chris', 'christine'], ['beth', 'elizabeth'],
  ['liz', 'elizabeth'], ['sue', 'susan'], ['barb', 'barbara'], ['cathy', 'catherine'],
  ['kathy', 'katherine'], ['jeff', 'jeffrey'], ['steve', 'steven'], ['steve', 'stephen'], ['steph', 'stephanie'],
  ['tony', 'anthony'], ['matt', 'matthew'], ['andy', 'andrew'], ['greg', 'gregory'],
  ['phil', 'philip'], ['larry', 'lawrence'], ['jerry', 'gerald'], ['terry', 'terrence'],
  ['peggy', 'margaret'], ['chuck', 'charles'], ['charlie', 'charles'], ['chip', 'charles'], ['jack', 'john'],
  ['will', 'william'], ['sam', 'samuel'], ['ben', 'benjamin'], ['tim', 'timothy'],
  ['ken', 'kenneth'], ['don', 'donald'], ['dave', 'david'], ['doug', 'douglas'],
  ['al', 'albert'], ['al', 'alan'], ['alex', 'alexander'], ['nick', 'nicholas'],
  ['nate', 'nathaniel'], ['nate', 'nathan'], ['fred', 'frederick'], ['frank', 'francis'],
  ['frank', 'franklin'], ['hank', 'henry'], ['ray', 'raymond'], ['walt', 'walter'],
  ['wes', 'wesley'], ['lenny', 'leonard'], ['len', 'leonard'], ['marty', 'martin'],
  ['jon', 'jonathan'], ['vince', 'vincent'], ['vic', 'victor'],
  // gun-policy held people, 2026-11-04: LegiScan prints Josh Thomas, Sal DiDomenico, Cynthia Friedman as these.
  ['josh', 'joshua'], ['sal', 'salvatore'], ['cindy', 'cynthia'],
  // gun-policy NC, 2026-11-06: Rep. Phil Shepard is printed "Phillip" (two l's) by LegiScan.
  ['phil', 'phillip'],
  // gun-policy WI, 2026-11-10: Rep. Clint Anderson is printed "Clinton"; Rep. Priscilla Prado is printed "Pricilla"
  // (a LegiScan misspelling: legis.wisconsin.gov spells it Priscilla; checked by hand on AB 325 of 2025).
  ['clint', 'clinton'], ['priscilla', 'pricilla'],
  // gun-policy GA, 2026-11-12: Sen. Rick Williams (HD-145, then SD-25) is printed "Ricky" by LegiScan (people_id 18708).
  ['rick', 'ricky'],
  // voting-rights TN, 2026-11-12: Sen. Janice Bowling (SD-16) is printed "Janince" by LegiScan on some records (people_id
  // 15131; a LegiScan misspelling, as with Pricilla above), e.g. the 2013 SB 125 Senate concurrence roll call 259248.
  ['janice', 'janince'],
  // gun-policy MN, 2026-11-19: the Legislature's member list (lrl.mn.gov) names Reps. Lucille Rehm, Kimberly C Hicks,
  // Peter Johnson and Patricia Anderson, with "Lucy", "Kim", "Pete" and "Patti" as the names they are known by; the
  // roster holds those.
  ['lucy', 'lucille'], ['kim', 'kimberly'], ['pete', 'peter'], ['patti', 'patricia'],
  // gun-policy NV, 2026-11-19: the Legislature's own vote pages (NELIS) print Sen. Angela D. Taylor as "Taylor, Angie".
  ['angie', 'angela'],
  // gun-policy federal, 2026-12-02: LegiScan prints Sen. Bernie Sanders as "Bernard Sanders" (people_id 9434) on the
  // 2013 S. 649 amendment roll calls (e.g. roll call 267231).
  ['bernie', 'bernard'],
  // task 35, 2026-12-06: LegiScan prints PA Sen. Judith L. Schwank as "Judy" (people_id 13010) and PA Sen. Judy Ward
  // as "Judith" (17529); found by the given-name check (legiscanSeatCheck.givenAgrees) over every link on disk.
  ['judy', 'judith'],
  // education-library-books PA, 2026-12-23: LegiScan prints Sen. Art Haywood (SD-004) as "Arthur Haywood" (people_id 16957).
  ['art', 'arthur'],
  // fossil-fuels MI, 2026-12-24: LegiScan prints Sen. Sam Singh (SD-028) as "Samir Singh" (people_id 14536).
  ['sam', 'samir'],
  // Maine's 130th House prints 'Sue Salisbury' and 'Sophie Warren' for Suzanne Salisbury and Sophia Warren (roll call 298, 2021)
  ['suzanne', 'sue'], ['sophia', 'sophie'],
];

const NICKNAME_MAP: Map<string, Set<string>> = (() => {
  const m = new Map<string, Set<string>>();
  for (const [a, b] of NICKNAME_GROUPS) {
    if (!m.has(a)) m.set(a, new Set());
    if (!m.has(b)) m.set(b, new Set());
    m.get(a)!.add(b);
    m.get(b)!.add(a);
  }
  return m;
})();

/** Lower-case first name plus its nickname variants ("dave" matches "david" and back). */
export function getNameVariants(firstName: string): string[] {
  const name = firstName.toLowerCase().trim();
  return [name, ...(NICKNAME_MAP.get(name) ?? [])];
}

/** LegiScan status integer (1-8) to a label; falls back to the last action text. */
const STATUS_MAP: Record<number, string> = {
  1: 'Introduced',
  2: 'In Committee',
  3: 'Passed',
  4: 'Passed',
  5: 'Vetoed',
  6: 'Failed',
  7: 'Passed',
  8: 'Signed',
};

export function normalizeBillStatus(statusInt: unknown, lastAction = ''): string {
  if (typeof statusInt === 'number' && STATUS_MAP[statusInt]) return STATUS_MAP[statusInt];
  const t = lastAction.toLowerCase();
  if (t.includes('signed') || t.includes('chaptered') || t.includes('public law')) return 'Signed';
  if (t.includes('passed') || t.includes('enrolled')) return 'Passed';
  if (t.includes('reported') || t.includes('engrossed')) return 'In Committee';
  if (t.includes('referred') || t.includes('committee')) return 'In Committee';
  if (t.includes('vetoed')) return 'Vetoed';
  if (t.includes('failed') || t.includes('dead')) return 'Failed';
  return 'Introduced';
}

const VOTE_MAP: Record<string, string> = {
  yea: 'yea', aye: 'yea', yes: 'yea',
  nay: 'nay', no: 'nay',
  nv: 'not_voting', 'not voting': 'not_voting',
  absent: 'absent', present: 'present',
};

export function normalizeVoteCast(voteText: string | undefined | null): string {
  return VOTE_MAP[(voteText ?? '').toLowerCase().trim()] ?? 'not_voting';
}

/**
 * LegiScan's committee chamber code -> our chamber. 'A' is an Assembly (California, Nevada, Wisconsin):
 * the lower chamber, stored as 'house' like every other lower chamber. An unknown code stays unknown
 * (null): reading it as 'joint' is how every Assembly committee came to be stored as joint.
 */
export function committeeChamber(raw: string | undefined | null): 'house' | 'senate' | 'joint' | null {
  const c = (raw ?? '').trim().toUpperCase();
  if (c === 'H' || c === 'A') return 'house';
  if (c === 'S') return 'senate';
  if (c === 'J') return 'joint';
  return null;
}

/**
 * True for a LegiScan people record that stands for a committee, not a legislator. LegiScan lists a
 * committee that sponsors bills as a "person" with a blank name, committee_sponsor = 1 and its
 * committee_id. A legislator's record has committee_id 0. LegiScan publishes no committee rosters, so
 * these records say nothing about who sits on a committee and must never become a member or a bridge.
 */
export function isCommitteeRecord(person: { committee_sponsor?: unknown; committee_id?: unknown; [k: string]: unknown }): boolean {
  return Boolean(Number(person.committee_sponsor)) || Number(person.committee_id) > 0;
}

export interface DatasetListEntry {
  session_id: number;
  year_start: number;
  year_end?: number;
  special?: number;
  dataset_hash: string;
  access_key: string;
  dataset_size?: number;
}

export type SessionLabel = 'current' | 'previous';

/**
 * The two newest regular (non-special) sessions: newest = current, next = previous.
 * Biennial states give e.g. 2025-2026 then 2023-2024; annual states give 2026 then 2025.
 */
export function pickSessionDatasets(
  datasets: DatasetListEntry[],
  wanted: SessionLabel[] = ['current', 'previous'],
): Array<{ label: SessionLabel; dataset: DatasetListEntry }> {
  const regular = datasets
    .filter((d) => (d.special ?? 0) === 0)
    .sort((a, b) => b.year_start - a.year_start);
  const labels: SessionLabel[] = ['current', 'previous'];
  return regular
    .slice(0, 2)
    .map((dataset, i) => ({ label: labels[i], dataset }))
    .filter((p) => wanted.includes(p.label));
}

/**
 * Special sessions the weekly job does not load (pickSessionDatasets takes regular sessions only) and no row of the
 * session crosswalk names by its LegiScan id, in the years the job covers (from the older of the two newest regular
 * sessions on), oldest first. Read from the getDatasetList answer the job already has: no extra query. Each one is a
 * session to load from Open States once a monthly dump holds it, then record in the crosswalk with this id
 * (Chris 2026-12-07, bill-history 4.x CO: special sessions come from Open States, not the weekly LegiScan feed).
 */
export function specialsNotInCrosswalk(datasets: DatasetListEntry[], crosswalkIds: ReadonlySet<number>): DatasetListEntry[] {
  const window = pickSessionDatasets(datasets);
  if (!window.length) return [];
  const from = Math.min(...window.map((p) => p.dataset.year_start));
  return datasets
    .filter((d) => (d.special ?? 0) !== 0 && d.year_start >= from && !crosswalkIds.has(d.session_id))
    .sort((a, b) => a.year_start - b.year_start || a.session_id - b.session_id);
}

export function sessionName(stateName: string, ds: Pick<DatasetListEntry, 'year_start' | 'year_end'>): string {
  const end = ds.year_end ?? ds.year_start;
  return end !== ds.year_start
    ? `${ds.year_start}-${end} ${stateName} Regular Session`
    : `${ds.year_start} ${stateName} Regular Session`;
}

/** 'YYYY-MM-DD' to the same string if valid, else null. Used for introduced and vote dates. */
export function parseIsoDate(s: unknown): string | null {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  // Round-trip, because the Date parser rolls 2026-02-30 forward to March instead of rejecting it.
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s ? s : null;
}
