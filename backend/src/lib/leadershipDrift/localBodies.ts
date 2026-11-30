/**
 * leadershipDrift/localBodies — the officers of the two local bodies whose whole membership is stored as one
 * full-body committee (CA_0442): the Los Angeles County Board of Supervisors (Chair, Chair Pro Tem; rotates each
 * December) and the Bloomington Common Council (President, Vice President, Parliamentarian; elected each January).
 * Pure: the readers take page text and return a reading; localPlan.ts decides, localExecute.ts writes.
 *
 * Neither body has two independent official sources, so each has its own agreement rule (rulings 2026-11-30):
 *   - LA County: the cover of the board's weekly agenda names both officers. The rule is TWO AGENDAS IN A ROW — the
 *     two newest regular agendas must name the same officers — so a typo on one cover cannot be written.
 *     Legistar's OfficeRecords (BodyId 76), the source CA_0442 cited, is NOT used: its rows were last edited on
 *     2022-01-14, it lists Solis as Chair since 2014, and it never recorded the Hahn, Horvath or Barger chair years.
 *     It could only ever answer "no change".
 *   - Bloomington: the city's OnBoard roster (JSON) names all three. The rule is THE SAME READING ON TWO WEEKLY RUNS:
 *     a reading is written only when the run at least six days earlier read the same officers (ops.job_run_log).
 *     The council page's member list is rendered from the same OnBoard record, so it is not a second source.
 */
import { nameTokens } from './rules.js';

export type BodyKey = 'la-county-bos' | 'bloomington-council';

export interface LocalBody {
  key: BodyKey;
  label: string;
  /** The full-body committee whose membership roles mirror the officers (CA_0442). */
  committeeId: string;
  /** Where the officers are seated: current holders of offices in these chambers. */
  governmentId: string;
  chamberLike: string;
  /** Officer label as the source prints it → our title and the committee-membership role code. */
  roles: Array<{ label: string; title: string; membershipRole: string }>;
  /** The source tag CA_0442 gave this body's rows; only these, and rows this job wrote, may be ended. */
  loadSource: string;
  /** How a reading becomes settled (see the header). */
  rule: 'two-agendas' | 'two-weekly-runs';
}

export const LA_AGENDAS_URL = 'https://bos.lacounty.gov/board-meeting-agendas';
export const BLOOMINGTON_ONBOARD_URL = 'https://bloomington.in.gov/onboard/committees/1/members?format=json';

export const LOCAL_BODIES: LocalBody[] = [
  {
    key: 'la-county-bos',
    label: 'Los Angeles County Board of Supervisors',
    committeeId: '8e935466-2ca2-4c34-b2bd-ddaee2cb6c99',
    governmentId: '4236875b-3909-4ae4-ae91-41ae21c07a45',
    chamberLike: 'County Board of Supervisors',
    roles: [
      { label: 'Chair', title: 'Board of Supervisors Chair', membershipRole: 'chair' },
      { label: 'Chair Pro Tem', title: 'Board of Supervisors Chair Pro Tem', membershipRole: 'chair_pro_tem' },
    ],
    loadSource: 'legistar | CA_0442',
    rule: 'two-agendas',
  },
  {
    key: 'bloomington-council',
    label: 'Bloomington Common Council',
    committeeId: 'dac05d07-f8ea-4b1e-baaa-803a0585a358',
    governmentId: 'd4131174-dfe0-4f02-bf44-6fc9194be640',
    chamberLike: 'City Common Council%',
    roles: [
      { label: 'President', title: 'Common Council President', membershipRole: 'president' },
      { label: 'Vice President', title: 'Common Council Vice President', membershipRole: 'vice_president' },
      { label: 'Parliamentarian', title: 'Common Council Parliamentarian', membershipRole: 'parliamentarian' },
    ],
    loadSource: 'onboard-scrape | CA_0442',
    rule: 'two-weekly-runs',
  },
];

/** The tag this job puts on a local row it inserts. Distinct from the federal `| leadership-drift DATE`. */
export const LOCAL_SOURCE_TAG = (ymd: string) => `| leadership-drift-local ${ymd}`;
const LOCAL_TAG_RE = /\| leadership-drift-local \d{4}-\d{2}-\d{2}$/;

/** A row of `body` this job may end: one of its titles, loaded by CA_0442 for this body, or written by this job. */
export function ownsLocalRow(body: LocalBody, row: { title: string; source: string | null }): boolean {
  if (!body.roles.some((r) => r.title === row.title)) return false;
  return row.source === body.loadSource || (!!row.source && LOCAL_TAG_RE.test(row.source));
}

/** One document's answer: officer label → the name it prints. */
export interface OfficerDoc {
  /** e.g. "agenda for 2026-12-01 (posted 2026-11-24)" */
  what: string;
  url: string;
  officers: Record<string, string>;
  /** The latest date the document vouches for (an agenda's posting date). */
  asOf?: string;
}

export interface LocalReading {
  body: BodyKey;
  /** The documents read this run (LA: the two newest agendas, newest first; Bloomington: the roster). */
  docs: OfficerDoc[];
  /** Set when the source gave no verdict; every role of the body is then held. */
  blind?: string;
  /** Officer labels the source printed that map to none of our titles (reported, not written). */
  unmapped: string[];
}

// ---------------------------------------------------------------------------------------------------------------
// LA County: the agenda listing and each agenda's cover.

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const ymd = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/**
 * The regular (not supplemental) agendas linked from the listing page, newest meeting first. A link reads
 * `<uuid>/MMDDYY_Agenda.html`; translations (`?lang=`) are skipped.
 */
export function listRegularAgendas(listingHtml: string): Array<{ url: string; meeting: string }> {
  const seen = new Map<string, string>();
  for (const m of listingHtml.matchAll(/href="(https:\/\/assets-us-01\.kc-usercontent\.com\/[^"?]+\/(\d{2})(\d{2})(\d{2})_Agenda\.html)"/g)) {
    const meeting = ymd(2000 + Number(m[4]), Number(m[2]), Number(m[3]));
    if (!seen.has(meeting)) seen.set(meeting, m[1]);
  }
  return [...seen.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([meeting, url]) => ({ url, meeting }));
}

const decode = (s: string) =>
  s
    .replace(/<[^>]+>/g, '') // a word split across spans ("Chai<span>r") is one word: no space inserted
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&rsquo;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

interface Line { left: number; top: number; text: string }

const COVER_ROLES = ['Chair', 'Chair Pro Tem', 'Supervisor'];

/**
 * Read one agenda's cover. The agenda is a PDF converted to absolutely positioned lines, so a name is paired with
 * the role printed DIRECTLY BELOW IT, by coordinates — never by the order the lines appear in the file (root
 * CLAUDE.md: "PDF text has no rows"). The cover must show exactly five members, each with a role and a district
 * line under it, and exactly one Chair and one Chair Pro Tem; anything else is no verdict.
 */
export function readAgendaCover(html: string, url: string): OfficerDoc | { blind: string } {
  const title = html.match(/<title>\s*Agenda - Board of Supervisors - (\d{1,2})\/(\d{1,2})\/(\d{4})\s*<\/title>/);
  if (!title) return { blind: 'not a Board of Supervisors agenda (title)' };
  const meeting = ymd(Number(title[3]), Number(title[1]), Number(title[2]));
  const lines: Line[] = [];
  for (const m of html.matchAll(/<div class="stl_01" style="left:([\d.]+)em;top:([\d.]+)em;">([\s\S]*?)<\/div>/g)) {
    lines.push({ left: Number(m[1]), top: Number(m[2]), text: decode(m[3]) });
  }
  // The cover is the block between the address and "Executive Officer", on the first page.
  const start = lines.findIndex((l) => /LOS ANGELES, CALIFORNIA 90012/.test(l.text));
  const end = lines.findIndex((l, i) => i > start && /^Executive Officer$/.test(l.text));
  if (start < 0 || end < 0) return { blind: 'agenda cover not found (address or "Executive Officer" line missing)' };
  const cover = lines.slice(start + 1, end);
  const roleLines = cover.filter((l) => COVER_ROLES.includes(l.text));
  if (roleLines.length !== 5) return { blind: `agenda cover shows ${roleLines.length} member roles, not 5` };
  const officers: Record<string, string> = {};
  const names = new Set<string>();
  for (const r of roleLines) {
    // The name: the line just above (about one line height), nearest horizontally. The district: just below.
    const above = cover
      .filter((l) => r.top - l.top > 0.5 && r.top - l.top < 1.6 && !COVER_ROLES.includes(l.text) && !/District$/.test(l.text))
      .sort((a, b) => Math.abs(a.left - r.left) - Math.abs(b.left - r.left))[0];
    const below = cover.find((l) => l.top - r.top > 0.5 && l.top - r.top < 1.6 && /^(First|Second|Third|Fourth|Fifth) District$/.test(l.text) && Math.abs(l.left - r.left) < 6);
    if (!above || Math.abs(above.left - r.left) > 6) return { blind: `no name above the "${r.text}" line at ${r.left}em, ${r.top}em` };
    if (!below) return { blind: `no district line under ${above.text}` };
    if (nameTokens(above.text).length < 2) return { blind: `"${above.text}" does not look like a name` };
    if (names.has(above.text)) return { blind: `${above.text} appears twice on the cover` };
    names.add(above.text);
    if (r.text !== 'Supervisor') {
      if (officers[r.text]) return { blind: `the cover names two people as ${r.text}` };
      officers[r.text] = above.text;
    }
  }
  if (!officers.Chair || !officers['Chair Pro Tem']) return { blind: 'the cover does not name both a Chair and a Chair Pro Tem' };
  const posted = html.match(/AGENDA POSTED:\s*(?:<[^>]+>|\s)*([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/);
  const month = posted ? MONTHS.indexOf(posted[1].toLowerCase()) + 1 : 0;
  const asOf = posted && month ? ymd(Number(posted[3]), month, Number(posted[2])) : undefined;
  return { what: `agenda for ${meeting}${asOf ? ` (posted ${asOf})` : ''}`, url, officers, asOf: asOf ?? meeting };
}

// ---------------------------------------------------------------------------------------------------------------
// Bloomington: the OnBoard roster.

/** OnBoard spells it "Parlimentarian" (2026-11-29); both spellings mean the same office. */
const ONBOARD_OFFICE_ALIASES: Record<string, string> = { parlimentarian: 'Parliamentarian', parliamentarian: 'Parliamentarian' };

export function readOnboardRoster(text: string, url: string, body: LocalBody): LocalReading {
  const reading: LocalReading = { body: body.key, docs: [], unmapped: [] };
  let rows: Array<Record<string, unknown>>;
  try {
    rows = JSON.parse(text);
  } catch {
    return { ...reading, blind: 'roster is not JSON' };
  }
  if (!Array.isArray(rows) || rows.length < 5 || !rows.every((r) => r && r.committee_id === 1 && r.committee_name === 'City Council')) {
    return { ...reading, blind: `roster does not look like the City Council's (${Array.isArray(rows) ? rows.length : 0} rows)` };
  }
  const officers: Record<string, string> = {};
  for (const r of rows) {
    if (!r.offices) continue;
    const name = `${String(r.member_firstname ?? '').trim()} ${String(r.member_lastname ?? '').trim()}`.trim();
    for (const part of String(r.offices).split(',')) {
      const raw = part.split('|')[1]?.trim() ?? '';
      const label = ONBOARD_OFFICE_ALIASES[raw.toLowerCase()] ?? raw;
      if (!body.roles.some((x) => x.label === label)) {
        reading.unmapped.push(`${raw} — ${name}`);
        continue;
      }
      if (officers[label]) return { ...reading, blind: `the roster names two people as ${label}` };
      officers[label] = name;
    }
  }
  const missing = body.roles.filter((x) => !officers[x.label]).map((x) => x.label);
  if (missing.length === body.roles.length) return { ...reading, blind: 'the roster names no officers at all' };
  return { ...reading, docs: [{ what: 'OnBoard roster', url, officers }] };
}
