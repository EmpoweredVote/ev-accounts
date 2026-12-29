/**
 * stateRollCallEvidence — the legislature's-own-roll-call-page lane of the research verifier.
 *
 * Why (gun-policy Stage 5, 2026-11-15): a state run can read its bills, sponsors and roll calls from Open
 * States data instead of LegiScan (scripts/stage5/openstates/). Open States hands out its own ids, so such a
 * roll call has no legiscan.com page and the LegiScan lane cannot cite it. What Open States does carry is the
 * address of the legislature's own roll-call page. This lane cites that page and reads the vote from it:
 * Open States is only the index that says where to look.
 *
 * A roll-call page lists each member under a heading, as a surname and initials ("Snider, C.", "Maloy, A.
 * Cory"). The joined page text runs the names together ("Maloy, A. Cory Mauga, V."), so no snippet can tie
 * a name to a vote, and no rule can tell where one name ends. The verifier's fetch
 * (adapters/stateRollCallAdapter.ts) therefore reads the page's own markup, one table cell per member, and
 * RENDERS it in one fixed form that prints no party:
 *
 *   Utah House roll call 100 (2025GS), 2025-01-30.
 *   Question: HB 237 - 3rd Reading Final Passage
 *   Yea 71; Nay 0; Absent or not voting 4.
 *   Yea (71): Abbott, N.; Acton, C.K.; …
 *   Nay (0):
 *   Absent or not voting (4): Bolinder, B.; …
 *
 * A vote seat carries ONE canonical line built from that render:
 *
 *   Utah House roll call 100 (2025GS), HB 237 - 3rd Reading Final Passage (2025-01-30): Snider, C. voted Yea.
 *
 * The verifier fetches the render again and checks the line field by field: state, chamber, roll-call number
 * and session (also against the URL), the bill and question, the date, and the label listed under that vote.
 * The label must fit the politician: their surname, and a given name or initial the page prints. A label is
 * refused when a second label of the same roll call also fits them.
 *
 * A page is refused (null) unless every group holds exactly the count its heading prints and those counts
 * equal the tally the page prints twice. A misread page fails closed.
 *
 * Ohio (2026-11-16) needs three documents for one vote, and its address names the vote after a #:
 * www.legislature.ohio.gov/legislation/135/hb327/votes#2024-06-12-House-85-6 (session day, chamber, tally).
 * The bill's Votes page lists every roll call of the bill and each member's full name, but no motion; the
 * action list (search-prod.lis.state.oh.us/api/v2/general_assembly_<N>/legislation/<bill>/actions/) holds
 * the motion, the session day and member ids; the Assembly's member list maps an id to a name and chamber. A
 * vote is read only when exactly one page row and one action-list vote fit the day, chamber and tally, the
 * results agree, the vote is not a committee report or a vote on a motion, and every id maps to the name the page prints, in that
 * chamber. Anything else gives no line. Ohio's render and line:
 *
 *   Ohio House vote of 2024-06-12 (135th General Assembly), HB 327, 85-6.
 *   Question: Passed
 *   Yea (85): Cindy Abrams; …
 *   Ohio House vote of 2024-06-12 (135th General Assembly), HB 327 - Passed, 85-6: Cindy Abrams voted Yea.
 *
 * A member who did not vote is on no list in Ohio, so the render has no absent group and gives no finding.
 *
 * South Dakota (2026-11-17) cites the vote's own page, sdlegislature.gov/Session/Vote/<id>, which is a script shell
 * with no vote in it, and reads one document, the vote's data at sdlegislature.gov/api/Votes/<id> (runner's standing
 * answer: cite a page a person can open, verify from the data). A vote is read only when it is a chamber's floor vote
 * on a question that is a vote on the bill (sdQuestionIsOnTheBill), in a session we know, and every count equals the
 * members listed. A consent calendar is one vote on several bills, and its render and line name them all. A member who
 * did not vote is listed as the record lists them (Excused, Absent, Not voting, Present, Suspended):
 *
 *   South Dakota House vote 84688 (2026), SB 179, 2026-03-05.
 *   Question: Do Pass
 *   Yea 42; Nay 25; Excused 3; Absent 0; Not voting 0; Present 0; Suspended 0.
 *   Yea (42): Bobbi Andera; …
 *   South Dakota House vote 84688 (2026), SB 179 - Do Pass (2026-03-05): Will Mortenson voted Yea.
 *
 * One entry of FORMATS per legislature page layout. Adding a state is adding an entry and its fixture; nothing
 * here knows a topic.
 */
import { parseHTML } from 'linkedom';
import { normalizeText, type SnippetVerdict } from './researchVerifier.js';
import { getNameVariants } from './legiscan/helpers.js';
import { ME_HOUSE_ROSTERS, ME_SENATE_LISTS, type MeHouseMember } from './maineLegislatureMembers.js';

export const STATE_VOTES = ['Yea', 'Nay', 'Absent or not voting'] as const;
export type StateVote = (typeof STATE_VOTES)[number];
export type Chamber = 'House' | 'Senate';

export interface StateRollCallRef { state: string; stateName: string; chamber: Chamber; session: string; rollNum: number }

export interface StateRollCall extends StateRollCallRef {
  /** "HB 237" */
  bill: string;
  /** "3rd Reading Final Passage" */
  question: string;
  /** ISO day */
  date: string;
  groups: Record<StateVote, string[]>;
}

export interface StateRollCallLine extends StateRollCallRef {
  bill: string;
  question: string;
  date: string;
  name: string;
  vote: StateVote;
}

interface Format {
  state: string;
  stateName: string;
  /** The wait the site's robots.txt asks of a crawler between two requests (its Crawl-delay), in ms. */
  minGapMs: number;
  ref(url: string): Omit<StateRollCallRef, 'state' | 'stateName'> | null;
  read(html: string, ref: StateRollCallRef): StateRollCall | null;
}

const squash = (s: string): string => s.replace(/\s+/g, ' ').trim();

/**
 * A printed label as [surname, given part]: "Snider, C." and "Maloy, A. Cory" by the comma; "Strong M.A." (Utah
 * prints a few members with no comma, 2019) by its closing initials. Null for anything else: a bare word is not
 * a member label.
 */
function splitLabel(printed: string): [string, string] | null {
  const p = squash(printed);
  const comma = /^([^,]+),\s*(\S.*)$/.exec(p);
  if (comma) return [comma[1].trim(), comma[2].trim()];
  const initials = /^(.+?)\s+((?:[A-Z]\.\s?)+)$/.exec(p);
  return initials ? [initials[1].trim(), initials[2].trim()] : null;
}

// ── Utah: le.utah.gov/DynaBill/svotes.jsp?sessionid=2025GS&voteid=100&house=H ─────────────────────────
// The page prints, in order: a bold header ("HB0237 Substitute 1 - - Passed 71 - 0 - 4, 1/30/2025 11:50 AM"),
// one <center> per line of the calendar entry (bill, title, sponsors, committee action, reading, motion, and
// last the tally "Yeas 71 Nays 0 N/V 4"), then three headings ("Yeas - 71", "Nays - 0", "Absent or not
// voting - 4"), each followed by a table with one member per cell.

const UT_URL = /^https:\/\/le\.utah\.gov\/DynaBill\/svotes\.jsp\?sessionid=(\d{4}[A-Za-z0-9]{1,3})&voteid=(\d+)&house=([HS])$/;
const UT_HEADER = /^([HS][A-Z]{0,3})0*(\d+)\b.*?(\d+)\s*-\s*(\d+)\s*-\s*(\d+)\s*,\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\b/;
const UT_TALLY = /^(?:Yeas|Ayes)\s+(\d+)\s+Nays\s+(\d+)\s+(?:N\/V|Abs)\s+(\d+)\b/i;
const UT_HEADING = /^(Yeas|Nays|Absent or not voting)\s*-\s*(\d+)$/i;
const UT_QUESTION_START = /\bReading\b|\bCalendar\b|\bConcur|\bConference\b|\bVeto\b|\bOverride\b/i;
const UT_GROUP: Record<string, StateVote> = { yeas: 'Yea', nays: 'Nay', 'absent or not voting': 'Absent or not voting' };

function readUtah(html: string, ref: StateRollCallRef): StateRollCall | null {
  const { document } = parseHTML(html);
  const header = squash(document.querySelector('b')?.textContent ?? '');
  const h = UT_HEADER.exec(header);
  if (!h) return null;
  const bill = `${h[1]} ${Number(h[2])}`;
  const tally = [Number(h[3]), Number(h[4]), Number(h[5])];
  const date = `${h[8]}-${h[6].padStart(2, '0')}-${h[7].padStart(2, '0')}`;

  // The calendar lines: leaf <center> elements up to and including the tally line.
  const lines: string[] = [];
  let tallyLine: RegExpExecArray | null = null;
  for (const c of document.querySelectorAll('center')) {
    if (c.querySelector('center, table, font')) continue;
    const t = squash(c.textContent ?? '');
    tallyLine = UT_TALLY.exec(t);
    if (tallyLine) break;
    if (t) lines.push(t);
  }
  if (!tallyLine || tallyLine.slice(1, 4).map(Number).join() !== tally.join()) return null;
  // The first line repeats the bill, behind the substitute number when there is one ("1HB 237").
  const first = /^\d*([HS][A-Z]{0,3})\s*0*(\d+)$/.exec(lines[0] ?? '');
  if (!first || `${first[1]} ${Number(first[2])}` !== bill) return null;
  let at = lines.findIndex((l, i) => i >= 2 && UT_QUESTION_START.test(l));
  if (at < 0) at = lines.length - 1;
  const question = lines.slice(at).join(' ');
  if (at < 2 || !question) return null;

  // Each heading, then the cells of the first table after it.
  const groups: Record<StateVote, string[]> = { Yea: [], Nay: [], 'Absent or not voting': [] };
  const seen = new Set<StateVote>();
  let open: { vote: StateVote; want: number } | null = null;
  const close = (): boolean => !open || groups[open.vote].length === open.want;
  for (const el of document.querySelectorAll('font, td')) {
    if (el.tagName === 'FONT') {
      const m = UT_HEADING.exec(squash(el.textContent ?? ''));
      if (!m || el.closest('td')) continue;
      if (!close()) return null;
      const vote = UT_GROUP[m[1].toLowerCase()];
      if (seen.has(vote)) return null;
      seen.add(vote);
      open = { vote, want: Number(m[2]) };
      continue;
    }
    const label = squash(el.textContent ?? '');
    if (!label) continue;
    if (!open) return null; // a member cell before any heading
    // A member link names the chamber it belongs to: it must be the chamber the address names.
    const house = /leglookup\.asp\?house=([HS])\b/.exec(el.querySelector('a')?.getAttribute('href') ?? '')?.[1];
    if (house && (house === 'H' ? 'House' : 'Senate') !== ref.chamber) return null;
    if (!splitLabel(label) || /;/.test(label)) return null; // every label is a surname and a given part
    groups[open.vote].push(label);
  }
  if (!close() || seen.size !== STATE_VOTES.length) return null;
  if (STATE_VOTES.map((v) => groups[v].length).join() !== tally.join()) return null;
  return { ...ref, bill, question, date, groups };
}

const FORMATS: Format[] = [
  {
    state: 'UT',
    stateName: 'Utah',
    // le.utah.gov/robots.txt: "Crawl-delay: 10" for every agent (read 2026-11-15). Faster than that, the site
    // answers 429 Too Many Requests, and a page that cannot be read verifies no vote.
    minGapMs: 10_000,
    ref(url) {
      const m = UT_URL.exec(url);
      return m ? { session: m[1], rollNum: Number(m[2]), chamber: m[3] === 'H' ? 'House' : 'Senate' } : null;
    },
    read: readUtah,
  },
];

// ── Ohio: one page per BILL, checked against the legislature's own data ──────────────────────────────
// www.legislature.ohio.gov/legislation/<GA>/<bill>/votes lists every recorded vote of the bill (committee and
// floor), newest first: the session day, the chamber, the result ("Passed", "Failed", "Favorable Passage"), the
// counts ("Yeas: 85", "Nays: 6"), and under a Breakdown each member by full name with a party letter. It does not
// print the motion: a passage, a concurrence and a veto override all read "Passed". The bill's action list at
// search-prod.lis.state.oh.us (/api/v2/general_assembly_<GA>/legislation/<bill>/actions/) holds the same votes
// with the motion, the session day and member ids ("rep_abrams_cindy_1"); the General Assembly's member list there
// (/legislators/) names each id. Neither lists an absent member: a member who did not vote is on no list, so
// absence gives no line (runner, 2026-11-16).
//
// One address holds many votes, so the citation names the vote in its fragment: the session day, the chamber and
// the tally (runner, 2026-11-16: cite the readable page, verify from it AND the data):
//   https://www.legislature.ohio.gov/legislation/135/hb327/votes#2024-06-12-House-85-6
// The vote is read only when the page and the data each hold exactly one vote of that day, chamber and tally, the
// data says it is not a committee report, both give the same result, and every member id under Yeas and under Nays
// is, by the member list, the name the page prints there, of the chamber that voted. Anything else is null.

export type OhioVote = 'Yea' | 'Nay';
const OH_VOTES: readonly OhioVote[] = ['Yea', 'Nay'];
export interface OhioVoteRef { state: 'OH'; stateName: 'Ohio'; chamber: Chamber; session: string; billCode: string; date: string; yea: number; nay: number }
export interface OhioVoteRecord extends Omit<OhioVoteRef, 'billCode'> { bill: string; question: string; groups: Record<OhioVote, string[]> }
export interface OhioVoteLine extends Omit<OhioVoteRecord, 'groups'> { name: string; vote: OhioVote }

const OH_URL = /^https:\/\/www\.legislature\.ohio\.gov\/legislation\/(1[3-9]\d)\/((?:hb|sb|hjr|sjr|hcr|scr|hr|sr)[1-9]\d{0,3})\/votes#(\d{4}-\d{2}-\d{2})-(House|Senate)-(\d{1,3})-(\d{1,3})$/;
const OH_DATA = 'https://search-prod.lis.state.oh.us/api/v2/general_assembly_';
const OH_KIND: Record<string, string> = {
  hb: 'House Bill', sb: 'Senate Bill', hjr: 'House Joint Resolution', sjr: 'Senate Joint Resolution',
  hcr: 'House Concurrent Resolution', scr: 'Senate Concurrent Resolution', hr: 'House Resolution', sr: 'Senate Resolution',
};
/** The site's own wait is not stated (no robots.txt on either host, 2026-11-16); one request a second is ours. */
const OH_GAP_MS = 1_000;
const ordinal = (n: number): string => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
const ohBill = (code: string): string => code.replace(/^([a-z]+)(\d+)$/, (_m, l: string, n: string) => `${l.toUpperCase()} ${n}`);

export function parseOhioVoteUrl(url: string): OhioVoteRef | null {
  const m = OH_URL.exec(url.trim());
  if (!m) return null;
  const [y, mo, d] = m[3].split('-').map(Number);
  const day = new Date(Date.UTC(y, mo - 1, d));
  if (day.getUTCFullYear() !== y || day.getUTCMonth() !== mo - 1 || day.getUTCDate() !== d) return null;
  return { state: 'OH', stateName: 'Ohio', session: m[1], billCode: m[2], date: m[3], chamber: m[4] as Chamber, yea: Number(m[5]), nay: Number(m[6]) };
}

function ohioDocs(r: OhioVoteRef): string[] {
  return [
    `https://www.legislature.ohio.gov/legislation/${r.session}/${r.billCode}/votes`,
    `${OH_DATA}${r.session}/legislation/${r.billCode}/actions/`,
    `${OH_DATA}${r.session}/legislators/`,
  ];
}

interface OhPageRow { date: string; chamber: string; result: string; yea: number; nay: number; groups: Record<OhioVote, string[]> }

/** A printed member: the party letter the page prints after the name is dropped ("Cindy Abrams (R)"). */
const ohName = (printed: string): string => squash(printed).replace(/\s*\([A-Z]{1,3}\)$/, '');

function readOhioPage(html: string, r: OhioVoteRef): OhPageRow[] | null {
  const { document } = parseHTML(html);
  // "House Bill 327 Votes | 135th General Assembly | Ohio Legislature"
  const title = /^(.+?) (\d+) Votes \| (\d+)(?:st|nd|rd|th) General Assembly\b/.exec(squash(document.querySelector('title')?.textContent ?? ''));
  const kind = /^([a-z]+)(\d+)$/.exec(r.billCode);
  if (!title || !kind || title[1] !== OH_KIND[kind[1]] || title[2] !== kind[2] || title[3] !== r.session) return null;
  const table = document.querySelector('table.legislation-votes-table');
  if (!table) return null;
  const out: OhPageRow[] = [];
  for (const tr of table.querySelectorAll('tr')) {
    if (tr.closest('table') !== table) continue; // a breakdown table's own rows
    const th = tr.querySelector('th.date-cell');
    if (!th) continue;
    const dm = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(squash(th.textContent ?? ''));
    const chamber = squash(tr.querySelector('td.chamber-cell')?.textContent ?? '');
    const result = squash(tr.querySelector('td.result-cell')?.textContent ?? '');
    const counts = [...tr.querySelectorAll('span.vote-count-column')].map((x) => squash(x.textContent ?? ''));
    const yc = counts.map((c) => /^Yeas: (\d+)$/.exec(c)).find(Boolean);
    const nc = counts.map((c) => /^Nays: (\d+)$/.exec(c)).find(Boolean);
    if (!dm || !chamber || !result || !yc || !nc || counts.length !== 2) return null; // a row that does not read: refuse the page
    const groups: Record<OhioVote, string[]> = { Yea: [], Nay: [] };
    const seen = new Set<OhioVote>();
    for (const h3 of tr.querySelectorAll('.vote-breakdown h3')) {
      const vote = ({ Yeas: 'Yea', Nays: 'Nay' } as Record<string, OhioVote>)[squash(h3.textContent ?? '')];
      if (!vote || seen.has(vote)) return null;
      seen.add(vote);
      const list = h3.parentElement?.querySelector('table');
      if (!list) return null;
      // One member per cell: plain text through 2024, a link to the member's page for sitting members from 2025.
      for (const td of list.querySelectorAll('td')) {
        const name = ohName(td.textContent ?? '');
        if (name) groups[vote].push(name);
      }
    }
    const row = { date: `${dm[3]}-${dm[1].padStart(2, '0')}-${dm[2].padStart(2, '0')}`, chamber, result, yea: Number(yc[1]), nay: Number(nc[1]), groups };
    // every printed count is the names under it (a group of none may print no heading)
    if (groups.Yea.length !== row.yea || groups.Nay.length !== row.nay) return null;
    out.push(row);
  }
  return out;
}

interface OhAction { chamber?: string; session_day?: string; action_code?: string; action?: string; result?: string; yeas?: unknown; nays?: unknown }
interface OhMember { lpid?: string; displayname?: string; chamber?: string }

const sameNames = (a: string[], b: string[]): boolean => {
  const k = (x: string[]) => x.map((n) => normalizeText(n)).sort().join('\n');
  return a.length === b.length && k(a) === k(b);
};

function readOhio(bodies: string[], r: OhioVoteRef): OhioVoteRecord | null {
  if (bodies.length !== 3) return null;
  const rows = readOhioPage(bodies[0], r);
  let actions: OhAction[];
  let members: OhMember[];
  try { actions = JSON.parse(bodies[1]); members = JSON.parse(bodies[2]); } catch { return null; }
  if (!rows || !Array.isArray(actions) || !Array.isArray(members)) return null;
  const want = (x: { date: string; chamber: string; yea: number; nay: number }) =>
    x.date === r.date && x.chamber === r.chamber && x.yea === r.yea && x.nay === r.nay;
  const pageHits = rows.filter(want);
  const votes = actions.filter((a) => Array.isArray(a.yeas) || Array.isArray(a.nays)).map((a) => {
    const d = /_(\d{4})(\d{2})(\d{2})$/.exec(a.session_day ?? '');
    const yeas = Array.isArray(a.yeas) ? a.yeas : [];
    const nays = Array.isArray(a.nays) ? a.nays : [];
    return { a, yeas, nays, date: d ? `${d[1]}-${d[2]}-${d[3]}` : '', chamber: a.chamber ?? '', yea: yeas.length, nay: nays.length };
  });
  const dataHits = votes.filter(want);
  if (pageHits.length !== 1 || dataHits.length !== 1) return null;
  const [page] = pageHits;
  const [data] = dataHits;
  // A committee report ("crpt_301 Reported - Substitute") is a committee's vote: never read (runner, 2026-11-16).
  // A conference report is the chamber's floor vote (confer_712, confer_713).
  if (/^crpt_/.test(data.a.action_code ?? '')) return null;
  // A vote on a motion ("motion_920 Informally passed": the bill set aside for the day) is not a vote on the
  // bill: never read (runner, 2026-11-16).
  if (/^motion_/.test(data.a.action_code ?? '')) return null;
  if (!data.a.result || squash(data.a.result) !== page.result) return null;
  const question = squash(data.a.action ?? '');
  if (!question || /\n/.test(question)) return null;
  const byId = new Map<string, OhMember>();
  for (const m of members) {
    if (!m || typeof m.lpid !== 'string') return null;
    if (byId.has(m.lpid)) return null;
    byId.set(m.lpid, m);
  }
  const prefix = r.chamber === 'House' ? 'rep_' : 'sen_';
  const names = (ids: unknown[]): string[] | null => {
    const out: string[] = [];
    for (const id of ids) {
      const m = typeof id === 'string' ? byId.get(id) : undefined;
      const name = squash(m?.displayname ?? '');
      if (!m || !name || !(id as string).startsWith(prefix) || (m.chamber && m.chamber !== r.chamber)) return null;
      out.push(name);
    }
    return out;
  };
  const yea = names(data.yeas);
  const nay = names(data.nays);
  if (!yea || !nay || !sameNames(yea, page.groups.Yea) || !sameNames(nay, page.groups.Nay)) return null;
  const all = [...page.groups.Yea, ...page.groups.Nay].map((n) => normalizeText(n));
  if (new Set(all).size !== all.length || all.some((n) => /;/.test(n))) return null; // one name, one vote
  const { billCode: _b, ...ref } = r;
  return { ...ref, bill: ohBill(r.billCode), question, groups: { Yea: page.groups.Yea, Nay: page.groups.Nay } };
}

export function renderOhioVote(v: OhioVoteRecord): string {
  return [
    `Ohio ${v.chamber} vote of ${v.date} (${ordinal(Number(v.session))} General Assembly), ${v.bill}, ${v.yea}-${v.nay}.`,
    `Question: ${v.question}`,
    ...OH_VOTES.map((k) => `${k} (${v.groups[k].length}): ${v.groups[k].join('; ')}`.trim()),
  ].join('\n');
}

const OH_RENDER_HEAD = /^Ohio (House|Senate) vote of (\d{4}-\d{2}-\d{2}) \((\d+)(?:st|nd|rd|th) General Assembly\), ([A-Z]+ \d+), (\d+)-(\d+)\.$/;

function parseOhioRender(text: string, url: string): OhioVoteRecord | null {
  const r = parseOhioVoteUrl(url);
  const rows = text.split('\n');
  const h = OH_RENDER_HEAD.exec(rows[0] ?? '');
  const q = /^Question: (.+)$/.exec(rows[1] ?? '');
  if (!r || !h || !q || rows.length !== 2 + OH_VOTES.length) return null;
  if (h[1] !== r.chamber || h[2] !== r.date || h[3] !== r.session || h[4] !== ohBill(r.billCode) || Number(h[5]) !== r.yea || Number(h[6]) !== r.nay) return null;
  const groups = {} as Record<OhioVote, string[]>;
  for (const [i, v] of OH_VOTES.entries()) {
    const m = new RegExp(`^${v} \\((\\d+)\\):(.*)$`).exec(rows[2 + i]);
    if (!m) return null;
    groups[v] = m[2].split(';').map((x) => x.trim()).filter(Boolean);
    if (groups[v].length !== Number(m[1])) return null;
  }
  if (groups.Yea.length !== r.yea || groups.Nay.length !== r.nay) return null;
  const { billCode: _b, ...ref } = r;
  return { ...ref, bill: h[4], question: q[1], groups };
}

const OH_LINE = /^Ohio (House|Senate) vote of (\d{4}-\d{2}-\d{2}) \((\d+)(?:st|nd|rd|th) General Assembly\), ([A-Z]+ \d+) - (.+), (\d+)-(\d+): (.+?) voted (Yea|Nay)\.$/;

export function formatOhioVoteLine(l: OhioVoteLine): string {
  return `Ohio ${l.chamber} vote of ${l.date} (${ordinal(Number(l.session))} General Assembly), ${l.bill} - ${l.question}, ${l.yea}-${l.nay}: ${l.name} voted ${l.vote}.`;
}

function parseOhioLine(text: string): OhioVoteLine | null {
  const m = OH_LINE.exec(text.trim());
  if (!m) return null;
  return { state: 'OH', stateName: 'Ohio', chamber: m[1] as Chamber, date: m[2], session: m[3], bill: m[4], question: m[5],
    yea: Number(m[6]), nay: Number(m[7]), name: m[8].trim(), vote: m[9] as OhioVote };
}

// ── South Dakota: the vote's own page is a script shell; the vote is read from the legislature's data ─────────
// sdlegislature.gov/Session/Vote/<id> is the page a person opens for one roll call. It is filled in by a script, and
// the HTML holds no vote (read 2026-11-17). The same record is sdlegislature.gov/api/Votes/<id> (JSON): the bill, the
// action it was taken on (StatusText, the day, and the body: "House of Representatives", "Senate", or a committee),
// the counts (Yeas, Nays, Excused, Absent, NotVoting, Present) and each member (FirstName, LastName, UniqueName,
// SessionMemberId) with the vote (Vote1: "Yea", "Nay", "Excused", ...). The citation is the vote's own page; the
// verifier reads the data (runner's standing answer, 2026-11-16: cite a page a person can open, verify from the data).
//
// A vote is read only when it is the floor vote of a chamber (a committee's vote is never read), on a question that
// is a vote on the bill (sdQuestionIsOnTheBill: a motion to table, to defer to the 41st day, to reconsider or to
// place on the calendar is not), the session is one we know, and every group holds exactly the count printed for it.
// A member who did not vote is listed as the record lists them (Excused, Absent, Not voting): never as a Yea or a Nay.

export const SD_VOTES = ['Yea', 'Nay', 'Excused', 'Absent', 'Not voting', 'Present', 'Suspended'] as const;
export type SdVote = (typeof SD_VOTES)[number];
/** Vote1 as the data prints it, and the count field that must equal the members under it. */
const SD_VOTE_OF: Record<string, SdVote> = { Yea: 'Yea', Nay: 'Nay', Excused: 'Excused', Absent: 'Absent', 'Not Voting': 'Not voting', NotVoting: 'Not voting', Present: 'Present', Suspended: 'Suspended' };
/**
 * The count the data prints for each group. A suspended member (2023: one senator, suspended by the Senate, is
 * listed "Suspended" on its votes) has no count of their own: that group is checked by the total instead.
 */
const SD_COUNT: Record<SdVote, string | null> = { Yea: 'Yeas', Nay: 'Nays', Excused: 'Excused', Absent: 'Absent', 'Not voting': 'NotVoting', Present: 'Present', Suspended: null };
/**
 * The legislature's SessionId -> the session's name in Open States (and in our dataset folders). From /api/Sessions,
 * read 2026-11-17. The two 2021 special sessions are told apart by their votes' days: 2021r voted on 2021-11-08 (the
 * First Special Session, 65), 2021i on 2021-11-09 (the Second, 66). A session not listed here gives no vote: add it.
 */
export const SD_SESSIONS: Readonly<Record<number, string>> = {
  27: '2017', 33: '2017s', 32: '2018', 37: '2018s', 36: '2019', 43: '2020', 62: '2020s', 44: '2021', 65: '2021r', 66: '2021i',
  64: '2022', 68: '2023', 69: '2024', 70: '2025', 173: '2025s', 71: '2026',
};
const SD_CHAMBER: Record<string, Chamber> = { 'House of Representatives': 'House', Senate: 'Senate' };
const SD_SIZE: Record<Chamber, number> = { House: 70, Senate: 35 };
const SD_URL = /^https:\/\/sdlegislature\.gov\/Session\/Vote\/([1-9]\d{0,6})$/;
const SD_DATA = 'https://sdlegislature.gov/api/Votes/';
/** sdlegislature.gov's robots.txt states no Crawl-delay (2026-11-17); one request a second is ours. */
const SD_GAP_MS = 1_000;

/**
 * Is a South Dakota action (its StatusText) a vote on the bill? A motion is not (runner, 2026-11-16): to table, to defer
 * to the 41st legislative day (the session has 40), to reconsider ("Reconsidered"), to place a bill on the calendar
 * ("Placed on calendar pursuant to JR 6F-6", the smoke-out), to recall it from committee ("Recalled from committee
 * (Rule 7-7)"), to lay on the table, or to amend. A concurrence, passed or failed, is a vote on the bill. Only the questions listed are read; any other wording gives no line until it is
 * added here, so a new kind of motion can never be read as a vote on the bill.
 */
export function sdQuestionIsOnTheBill(statusText: string): boolean {
  const q = squash(statusText);
  return /^(Do Pass|Do Pass Amended|Passed|Failed|Failed to pass|Do Pass Failed|Adopt Resolution|Resolution adopted|Resolution Failed|Concurred in Resolution|Adopt Resolution as amended|Concurred in Resolution as Amended|Concurred in amendments|Do not concur|Refused to concur|Failed to concur|Failed to concur, appoint Conference Committee|Conference Committee Report adopted|Conference committee report adopted|Veto override|Veto override failed|Veto sustained|Failed to override veto|Override the Governor's veto|Concurred in Governor's specific recommendations|Governor's Specific Recommendations accepted)$/i.test(q);
}

export interface SdVoteRef { state: 'SD'; stateName: 'South Dakota'; voteId: number }
export interface SdVoteRecord extends SdVoteRef {
  chamber: Chamber; session: string; bill: string; question: string; date: string;
  /** "FirstName LastName", the line's label */
  groups: Record<SdVote, string[]>;
  /** the same members by the data's UniqueName ("Greenfield (Lana)"), the label Open States stores */
  unique: Record<SdVote, string[]>;
}
export interface SdVoteLine extends Omit<SdVoteRecord, 'groups' | 'unique'> { name: string; vote: SdVote }

export function parseSouthDakotaVoteUrl(url: string): SdVoteRef | null {
  const m = SD_URL.exec(url.trim());
  return m ? { state: 'SD', stateName: 'South Dakota', voteId: Number(m[1]) } : null;
}

interface SdData {
  VoteId?: unknown; SessionId?: unknown; Bill?: unknown; RollCalls?: unknown;
  actionLog?: { ActionDate?: unknown; FullName?: unknown; StatusText?: unknown } | null;
  [count: string]: unknown;
}
interface SdMember { FirstName?: unknown; LastName?: unknown; UniqueName?: unknown; SessionMemberId?: unknown; Vote1?: unknown }

function readSouthDakota(bodies: string[], r: SdVoteRef): SdVoteRecord | null {
  if (bodies.length !== 1) return null;
  let d: SdData;
  try { d = JSON.parse(bodies[0]); } catch { return null; }
  if (!d || typeof d !== 'object' || d.VoteId !== r.voteId) return null;
  const session = typeof d.SessionId === 'number' ? SD_SESSIONS[d.SessionId] : undefined;
  if (!session) return null;
  const a = d.actionLog;
  const chamber = typeof a?.FullName === 'string' ? SD_CHAMBER[a.FullName] : undefined;
  if (!a || !chamber) return null; // a committee's vote, or an action the reader cannot place
  const question = typeof a.StatusText === 'string' ? squash(a.StatusText) : '';
  if (!question || !sdQuestionIsOnTheBill(question)) return null;
  const day = typeof a.ActionDate === 'string' ? /^(\d{4}-\d{2}-\d{2})T/.exec(a.ActionDate)?.[1] : undefined;
  if (!day) return null;
  // One roll call can carry several bills: the consent calendar is voted as one (2018 HB 1209 and SB 55, vote 25955).
  if (!Array.isArray(d.Bill) || !d.Bill.length) return null;
  // The 2020 consent calendars list each bill twice, under the same BillId: one bill. One number under two ids is refused.
  const billIds = new Map<string, unknown>();
  for (const b of d.Bill as { BillId?: unknown; BillType?: unknown; BillNumber?: unknown }[]) {
    if (typeof b?.BillType !== 'string' || !/^[HS][A-Z]{0,3}$/.test(b.BillType) || typeof b.BillNumber !== 'number' || !Number.isInteger(b.BillNumber)) return null;
    const k = `${b.BillType} ${b.BillNumber}`;
    if (typeof b.BillId !== 'number' || (billIds.has(k) && billIds.get(k) !== b.BillId)) return null;
    billIds.set(k, b.BillId);
  }
  const bills = [...billIds.keys()];
  if (!Array.isArray(d.RollCalls)) return null;
  const groups = Object.fromEntries(SD_VOTES.map((v) => [v, [] as string[]])) as Record<SdVote, string[]>;
  const unique = Object.fromEntries(SD_VOTES.map((v) => [v, [] as string[]])) as Record<SdVote, string[]>;
  const seenId = new Set<number>();
  const seenName = new Set<string>();
  const seenUnique = new Set<string>();
  for (const m of d.RollCalls as SdMember[]) {
    const vote = typeof m?.Vote1 === 'string' ? SD_VOTE_OF[m.Vote1] : undefined;
    const first = typeof m?.FirstName === 'string' ? squash(m.FirstName) : '';
    const last = typeof m?.LastName === 'string' ? squash(m.LastName) : '';
    const uniq = typeof m?.UniqueName === 'string' ? squash(m.UniqueName) : '';
    if (!vote || !first || !last || !uniq || typeof m.SessionMemberId !== 'number') return null;
    const name = `${first} ${last}`;
    if (/;/.test(name) || /;/.test(uniq)) return null;
    // one member, one vote
    if (seenId.has(m.SessionMemberId) || seenName.has(normalizeText(name)) || seenUnique.has(normalizeText(uniq))) return null;
    seenId.add(m.SessionMemberId); seenName.add(normalizeText(name)); seenUnique.add(normalizeText(uniq));
    groups[vote].push(name);
    unique[vote].push(uniq);
  }
  // every printed count is the members under it, and the chamber holds them all
  for (const v of SD_VOTES) {
    const key = SD_COUNT[v];
    if (key === null) continue;
    const n = d[key];
    if ((n ?? 0) !== groups[v].length || (n !== undefined && n !== null && typeof n !== 'number')) return null;
  }
  if (!groups.Yea.length && !groups.Nay.length) return null;
  if (seenId.size > SD_SIZE[chamber]) return null;
  return { ...r, chamber, session, bill: bills.join(', '), question, date: day, groups, unique };
}

const SD_SAID: Record<SdVote, string> = { Yea: 'voted Yea', Nay: 'voted Nay', Excused: 'was excused', Absent: 'was absent', 'Not voting': 'did not vote', Present: 'voted present', Suspended: 'was suspended' };

export function renderSouthDakotaVote(v: SdVoteRecord): string {
  return [
    `South Dakota ${v.chamber} vote ${v.voteId} (${v.session}), ${v.bill}, ${v.date}.`,
    `Question: ${v.question}`,
    SD_VOTES.map((k) => `${k} ${v.groups[k].length}`).join('; ') + '.',
    ...SD_VOTES.map((k) => `${k} (${v.groups[k].length}): ${v.groups[k].join('; ')}`.trim()),
  ].join('\n');
}

const SD_RENDER_HEAD = /^South Dakota (House|Senate) vote (\d+) \((\d{4}[a-z]?)\), ([A-Z]+ \d+(?:, [A-Z]+ \d+)*), (\d{4}-\d{2}-\d{2})\.$/;

function parseSouthDakotaRender(text: string, url: string): Omit<SdVoteRecord, 'unique'> | null {
  const r = parseSouthDakotaVoteUrl(url);
  const rows = text.split('\n');
  const h = SD_RENDER_HEAD.exec(rows[0] ?? '');
  const q = /^Question: (.+)$/.exec(rows[1] ?? '');
  if (!r || !h || !q || rows.length !== 3 + SD_VOTES.length || Number(h[2]) !== r.voteId) return null;
  const groups = {} as Record<SdVote, string[]>;
  for (const [i, v] of SD_VOTES.entries()) {
    const m = new RegExp(`^${v} \\((\\d+)\\):(.*)$`).exec(rows[3 + i]);
    if (!m) return null;
    groups[v] = m[2].split(';').map((x) => x.trim()).filter(Boolean);
    if (groups[v].length !== Number(m[1])) return null;
  }
  if (rows[2] !== SD_VOTES.map((v) => `${v} ${groups[v].length}`).join('; ') + '.') return null;
  return { ...r, chamber: h[1] as Chamber, session: h[3], bill: h[4], date: h[5], question: q[1], groups };
}

const SD_LINE = /^South Dakota (House|Senate) vote (\d+) \((\d{4}[a-z]?)\), ([A-Z]+ \d+(?:, [A-Z]+ \d+)*) - (.+) \((\d{4}-\d{2}-\d{2})\): (.+?) (voted Yea|voted Nay|was excused|was absent|did not vote|voted present|was suspended)\.$/;

export function formatSouthDakotaVoteLine(l: SdVoteLine): string {
  return `South Dakota ${l.chamber} vote ${l.voteId} (${l.session}), ${l.bill} - ${l.question} (${l.date}): ${l.name} ${SD_SAID[l.vote]}.`;
}

function parseSouthDakotaLine(text: string): SdVoteLine | null {
  const m = SD_LINE.exec(text.trim());
  const vote = m ? SD_VOTES.find((v) => SD_SAID[v] === m[8]) : undefined;
  if (!m || !vote) return null;
  return { state: 'SD', stateName: 'South Dakota', chamber: m[1] as Chamber, voteId: Number(m[2]), session: m[3], bill: m[4],
    question: m[5], date: m[6], name: m[7].trim(), vote };
}

function verifySouthDakotaLine(line: string, url: string, text: string, lastName: string, fullName: string): SnippetVerdict {
  const l = parseSouthDakotaLine(line);
  const r = parseSouthDakotaRender(text, url);
  if (!l || !r) return { verdict: 'snippet_not_found' };
  // a consent calendar's roll call names every bill it carried ("HB 1209, SB 55"), and so does its line
  if (l.voteId !== r.voteId || l.chamber !== r.chamber || l.session !== r.session || l.bill !== r.bill || l.date !== r.date) return { verdict: 'snippet_not_found' };
  if (normalizeText(l.question) !== normalizeText(r.question)) return { verdict: 'snippet_not_found' };
  if (!r.groups[l.vote].some((n) => sameLabel(n, l.name))) return { verdict: 'snippet_not_found' };
  const fits = SD_VOTES.flatMap((v) => r.groups[v]).filter((n) => fullNameLabelFits(n, lastName, fullName));
  if (fits.length !== 1 || !sameLabel(fits[0], l.name)) return { verdict: 'name_not_present' };
  return { verdict: 'verified', matchOffset: 0 };
}

function southDakotaLinesFor(url: string, text: string, lastName: string, fullName: string): string[] {
  const r = parseSouthDakotaRender(text, url);
  if (!r) return [];
  const out: string[] = [];
  for (const vote of SD_VOTES) {
    for (const name of r.groups[vote]) {
      if (fullNameLabelFits(name, lastName, fullName)) out.push(formatSouthDakotaVoteLine({ ...r, name, vote }));
    }
  }
  return out.length === 1 ? out : [];
}

/** The vote an address names, read from the legislature's data (the bodies of stateRollCallDocs). Null when any check fails. */
export function readSouthDakotaVote(bodies: string[], url: string): SdVoteRecord | null {
  const r = parseSouthDakotaVoteUrl(url);
  if (!r) return null;
  try { return readSouthDakota(bodies, r); } catch { return null; }
}

// ── Mississippi: one PDF per vote, read with the bill's history and the session's member list ─────────────────────
// billstatus.ls.state.ms.us/<session>/pdf/votes/<house|senate>/<NNNNNNN>.pdf is the vote, one PDF a person can open
// (read 2026-11-17; the site has no robots.txt). It prints the chamber, the session, the bills voted on in prose ("S.
// B. No. 2987, S. B. No. 2957 and S. B. No. 2959 passed by the following vote:"; one vote can carry several bills),
// and each group as a comma list of the labels members are known by in the chamber: "Yeas--Aguirre, Arnold, Bell
// (65th), Bell (21st), ... Mr. Speaker. Total--114." A label is a surname, with initials and the member's district
// when two members share it ("Jackson G. (15th)"). It prints no date and no member's full name.
//
// So one vote is read from three documents, and the address names the bill after a #:
//   billstatus.ls.state.ms.us/2018/pdf/votes/house/0660005.pdf#SB2987
// 1. the PDF: chamber, session, the bills named, the groups, each group's printed total;
// 2. the bill's history, /<session>/pdf/history/<SB>/<SB2987>.xml: the one action that links this PDF gives the day
//    ("03/08 (H) Passed As Amended"), the chamber, and the question, which must be a vote on the bill
//    (msQuestionIsOnTheBill); a motion to reconsider, to table, ... is not;
// 3. the session's member list for that chamber, /<session>/pdf/<h|s>_auth.xml: each member's full name and the key
//    the label stands for (house_authors/bell_(65th).xml, creekmore_iv.xml). It is the list of the session's AUTHORS,
//    so a member who wrote no bill that session is not on it (2023: Perry Bailey, "Bailey (23rd)");
// 4. the legislature's current member list, /members/<hr|ss>_membs.xml, which prints the term it covers ("2024-2027")
//    and the Speaker. It is read for a label the session's list does not hold, and only for a session inside that
//    term (2024 prints "Butler-Washington" and lists her as butler-washinton).
// A label neither list holds is printed as the PDF prints it: the vote still reads, and that member gets no line,
// because a bare label fits no politician's full name. Two lists that disagree, or a member listed twice, refuse the
// vote. "Mr. Speaker" is the Speaker of the House, who is not printed by name (MS_SPEAKER).
// A member who did not vote is listed as the PDF lists them: "Absent or those not voting" (one group), "Voting
// Present" (or "Present"), or paired ("Senator Simmons W. (13th), who would have voted yea on H. B. No. 1083,
// announced a pair with Senator Barnett, who would have voted nay."). None of these is a Yea or a Nay, and none seats
// anyone.
//
//   Mississippi House vote 0660005 (2018), SB 2987, 2018-03-08.
//   Question: Passed As Amended
//   Yea 114; Nay 0; Absent or not voting 6; Present 0.
//   Yea (114): Shane Aguirre; …
//   Mississippi House vote 0660005 (2018), SB 2987 - Passed As Amended (2018-03-08): Shane Aguirre voted Yea.

/** A PDF handed to a reader as text: the marker, then one line per printed line (runs of one baseline, left to right). */
export const PDF_LINES_MARK = '%PDF-LINES';

/**
 * A PDF's text runs as lines a reader can parse: runs of one page on one baseline (within 2 units), left to right,
 * pages and lines in reading order. A PDF stores positioned runs, not rows; pairing by position is what keeps a
 * label on its own line (root CLAUDE.md, "PDF text has no rows").
 */
export function pdfLinesBody(items: { page: number; x: number; y: number; str: string }[]): string {
  const sorted = [...items].filter((i) => i.str.trim()).sort((a, b) => a.page - b.page || b.y - a.y || a.x - b.x);
  const lines: { page: number; y: number; runs: { x: number; s: string }[] }[] = [];
  for (const i of sorted) {
    const last = lines[lines.length - 1];
    if (last && last.page === i.page && Math.abs(last.y - i.y) <= 2) last.runs.push({ x: i.x, s: i.str });
    else lines.push({ page: i.page, y: i.y, runs: [{ x: i.x, s: i.str }] });
  }
  return [PDF_LINES_MARK, ...lines.map((l) => squash(l.runs.sort((a, b) => a.x - b.x).map((r) => r.s).join(' ')))].join('\n');
}

export const MS_VOTES = ['Yea', 'Nay', 'Absent or not voting', 'Present', 'Paired'] as const;
export type MsVote = (typeof MS_VOTES)[number];
/** Each heading the PDFs print, and the group it is. A heading not listed refuses the vote. */
const MS_HEADING: [RegExp, MsVote][] = [
  [/^Yeas$/i, 'Yea'],
  [/^Nays$/i, 'Nay'],
  [/^Absent (?:or|and) those not voting$/i, 'Absent or not voting'],
  [/^(?:Voting )?Present$/i, 'Present'],
];
const MS_URL = /^https:\/\/billstatus\.ls\.state\.ms\.us\/(20\d{2}(?:[1-9]E)?)\/pdf\/votes\/(house|senate)\/(\d{7})\.pdf#([HS][A-Z]{1,2})([1-9]\d{0,3})$/;
const MS_SITE = 'https://billstatus.ls.state.ms.us/';
/** No robots.txt (404, 2026-11-17), so no Crawl-delay is stated: one request a second is ours. */
const MS_GAP_MS = 1_000;
const MS_SIZE: Record<Chamber, number> = { House: 122, Senate: 52 };
/**
 * Who "Mr. Speaker" is, by the session's year: the member-list key of the Speaker of the House. The PDFs never print
 * the Speaker's name. Philip Gunn was Speaker from 2012 until the term that began in January 2024; Jason White from
 * then (the House member list for 2024-2027, members/hr_membs.xml, names him as Speaker; read 2026-11-17). A session
 * not covered gives no vote that prints "Mr. Speaker". The key must be exactly one member of that session's list.
 */
export const MS_SPEAKER: readonly { from: number; to: number; key: string }[] = [
  { from: 2012, to: 2023, key: 'gunn' },
  { from: 2024, to: 2027, key: 'white' },
];

/**
 * Is a Mississippi history action (the words after the chamber: "Passed As Amended") a vote on the bill? A motion is
 * not (runner, 2026-11-16): to reconsider, to table, to suspend the rules, to recall, to refer. Only the questions
 * listed are read; any other wording gives no line until it is added here.
 */
export function msQuestionIsOnTheBill(q: string): boolean {
  return /^(Passed|Passed As Amended|Failed|Adopted|Adopted As Amended|Failed To Adopt|Concurred in Amend From (House|Senate)|Concurred in Amendment From (House|Senate)|Decline to Concur\/Invite Conf|Conference Report Adopted|Conference Report Failed|Veto Overridden|Veto Sustained|Failed to Override Veto|Passed Notwithstanding Veto)$/i.test(squash(q));
}

export interface MsVoteRef { state: 'MS'; stateName: 'Mississippi'; chamber: Chamber; session: string; voteNo: string; billType: string; billNum: number }
export interface MsVoteRecord extends MsVoteRef { bill: string; question: string; date: string; groups: Record<MsVote, string[]> }
export interface MsVoteLine extends Omit<MsVoteRecord, 'groups' | 'billType' | 'billNum'> { name: string; vote: MsVote }

export function parseMississippiVoteUrl(url: string): MsVoteRef | null {
  const m = MS_URL.exec(url.trim());
  if (!m) return null;
  return { state: 'MS', stateName: 'Mississippi', chamber: m[2] === 'house' ? 'House' : 'Senate', session: m[1], voteNo: m[3], billType: m[4], billNum: Number(m[5]) };
}

function mississippiDocs(r: MsVoteRef): string[] {
  const t = r.billType;
  return [
    `${MS_SITE}${r.session}/pdf/votes/${r.chamber.toLowerCase()}/${r.voteNo}.pdf`,
    `${MS_SITE}${r.session}/pdf/history/${t}/${t}${String(r.billNum).padStart(4, '0')}.xml`,
    `${MS_SITE}${r.session}/pdf/${r.chamber === 'House' ? 'h' : 's'}_auth.xml`,
    `${MS_SITE}members/${r.chamber === 'House' ? 'hr' : 'ss'}_membs.xml`,
  ];
}

const xmlText = (s: string): string => squash(s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&amp;/g, '&').replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
const xmlAll = (xml: string, tag: string): string[] => [...xml.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'g'))].map((m) => xmlText(m[1]));
/** The bills a PDF's prose names, as the history names them: "S. C. R. No. 640" -> "SC 640", "H. B. No. 1466" -> "HB 1466". */
function msBillsNamed(prose: string): string[] {
  return [...prose.matchAll(/\b([HS])\.\s*((?:[A-Z]\.\s*){1,2})No\.\s*(\d{1,4})\b/g)].map((m) => {
    const t = (m[1] + m[2].replace(/[.\s]/g, '')).replace(/CR$/, 'C');
    return `${t} ${Number(m[3])}`;
  });
}

/**
 * A member list: key (the link's file name, "bell_(65th)") -> full name(s). The session's author list links into
 * house_authors/ or senate_authors/, the current member list into house/ or senate/.
 */
function msMembers(xml: string, chamber: Chamber, current: boolean): Map<string, string[]> | null {
  const folder = `${chamber === 'House' ? 'house' : 'senate'}${current ? '' : '_authors'}`;
  const out = new Map<string, string[]>();
  for (const m of xml.matchAll(/<M(\d+)_NAME>([^<]*)<\/M\1_NAME>\s*<M\1_LINK>([^<]*)<\/M\1_LINK>/g)) {
    // [^<]* and the shared number: an empty <M5_NAME></M5_NAME> with no link must not run on into the next member.
    const name = xmlText(m[2]);
    const link = /^([a-z_]+)\/(.+)\.xml$/i.exec(xmlText(m[3]));
    if (!name || !link) return null;
    if (link[1].toLowerCase() !== folder) return null;
    const key = link[2].toLowerCase();
    out.set(key, [...(out.get(key) ?? []), name]);
  }
  return out.size ? out : null;
}

/** "Jackson G. (15th)" -> key "jackson_(15th)" and initials ["g"]; "Gillespie Isom" -> "gillespie isom"; null for no label. */
function msLabelKey(label: string): { key: string; initials: string[] } | null {
  const m = /^([A-Za-z][A-Za-z'\- ]*?[A-Za-z])((?:\s+[A-Z]\.)*)(?:\s+\((\d{1,3})(?:st|nd|rd|th)\))?$/.exec(squash(label));
  if (!m) return null;
  const sur = m[1].toLowerCase().replace(/ /g, '_');
  return { key: m[3] ? `${sur}_(${m[3]}${ordinal(Number(m[3])).slice(String(Number(m[3])).length)})` : sur, initials: (m[2].match(/[A-Z]/g) ?? []).map((c) => c.toLowerCase()) };
}

/** The vote, or why it was refused (the first check that failed). */
function readMississippi(bodies: string[], r: MsVoteRef): MsVoteRecord | { refused: string } {
  const fail = (refused: string): { refused: string } => ({ refused });
  if (bodies.length !== 4 || !bodies[0].startsWith(PDF_LINES_MARK + '\n')) return fail("not three documents, or the first is not a PDF");
  const year = Number(r.session.slice(0, 4));
  // 1. the PDF
  const lines = bodies[0].split('\n').slice(1);
  if (lines[0] !== (r.chamber === 'House' ? 'Mississippi House of Representatives' : 'Mississippi State Senate')) return fail("the PDF does not name this chamber");
  const sess = /^(\d{4}) (Regular|First Extraordinary|Second Extraordinary|Third Extraordinary) Session$/.exec(lines[1] ?? '');
  if (!sess || Number(sess[1]) !== year || (sess[2] === 'Regular') !== /^\d{4}$/.test(r.session)) return fail("the PDF does not name this session");
  const end = lines.indexOf('DISCLAIMER');
  if (end < 0) return fail("the PDF has no disclaimer to end on");
  // a line ending in a hyphen runs on without a space ("Total--" / "51.", "Williams-" / "Barnes")
  const text = lines.slice(2, end).reduce((acc, l) => (acc === '' ? l : acc.endsWith('-') ? acc + l : `${acc} ${l}`), '');
  const first = text.search(/\bYeas--/);
  if (first < 0) return fail("the PDF has no Yeas");
  const prose = text.slice(0, first);
  const bill = `${r.billType} ${r.billNum}`;
  if (!msBillsNamed(prose).includes(bill)) return fail("the PDF does not name the bill");
  const groups = Object.fromEntries(MS_VOTES.map((v) => [v, [] as string[]])) as Record<MsVote, string[]>;
  const labels = Object.fromEntries(MS_VOTES.map((v) => [v, [] as string[]])) as Record<MsVote, string[]>;
  const seenGroup = new Set<MsVote>();
  // "Heading--names. Total--N." or "Heading--None." (the Senate prints "Absent and those not voting----None."); then
  // "Vacancies--N." is a count of empty seats, not members
  let rest = text.slice(first);
  const pairs: { yea: string; nay: string }[] = [];
  while (rest) {
    // counts that name no member: empty seats, and the votes a three-fifths bill needed
    const count = /^(?:Vacancies|Necessary for Passage)--(\d+)\.\s*/.exec(rest);
    if (count) { rest = rest.slice(count[0].length); continue; }
    // a pair: two members who did not vote, each saying how they would have
    const pair = /^(Senator|Representative) (.+?), who would have voted (yea|nay) on [^,]+, announced a pair with (?:Senator|Representative) (.+?), who would have voted (yea|nay)\.\s*/.exec(rest);
    if (pair) {
      if ((pair[1] === 'Senator') !== (r.chamber === 'Senate') || pair[3] === pair[5]) return fail(`a pair the reader cannot read: ${pair[0]}`);
      pairs.push(pair[3] === 'yea' ? { yea: pair[2], nay: pair[4] } : { yea: pair[4], nay: pair[2] });
      rest = rest.slice(pair[0].length);
      continue;
    }
    if (pairs.length) return fail(`text after a pair the reader does not know: ${rest.slice(0, 60)}`);
    const h = /^([A-Za-z][A-Za-z ]*?)-{2,4}/.exec(rest);
    if (!h) return fail(`a heading the reader does not know: ${rest.slice(0, 60)}`);
    const g = MS_HEADING.find(([re]) => re.test(h[1].trim()))?.[1];
    if (!g || seenGroup.has(g)) return fail(`a heading the reader does not know, or one printed twice: ${h[1]}`);
    seenGroup.add(g);
    rest = rest.slice(h[0].length);
    const none = /^None\.\s*/.exec(rest);
    if (none) { rest = rest.slice(none[0].length); continue; }
    const body = /^(.+?)\.\s*Total--\s*(\d+)\.\s*/.exec(rest);
    if (!body) return fail(`a group whose names do not end in a printed total: ${rest.slice(0, 60)}`);
    const names = body[1].split(/,\s*/).map(squash);
    if (names.length !== Number(body[2]) || names.some((n) => !n)) return fail(`the ${g} group lists ${names.length} names and prints a total of ${body[2]}`);
    labels[g] = names;
    rest = rest.slice(body[0].length);
  }
  if (!seenGroup.has('Yea') || !seenGroup.has('Nay')) return fail('no Yeas or no Nays heading');
  for (const p of pairs) labels.Paired.push(p.yea, p.nay);
  // 2. the bill's history: the one action that links this PDF
  const h = bodies[1];
  if (xmlAll(h, 'SHORT_MSRID')[0] !== bill || Number(xmlAll(h, 'YEAR')[0]) !== year) return fail('the history is not this bill of this session');
  const pdfPath = `/${r.session}/pdf/votes/${r.chamber.toLowerCase()}/${r.voteNo}.pdf`;
  const acts = [...h.matchAll(/<ACTION>([\s\S]*?)<\/ACTION>/g)].map((m) => ({ desc: xmlAll(m[1], 'ACT_DESC')[0] ?? '', votes: xmlAll(m[1], 'ACT_VOTE') }))
    .filter((a) => a.votes.some((v) => v.replace(/^(\.\.\/)+/, '/').toLowerCase() === pdfPath.toLowerCase()));
  if (acts.length !== 1) return fail(`the history links this vote ${acts.length} times`);
  const a = /^(\d{2})\/(\d{2}) \((H|S)\) (.+)$/.exec(acts[0].desc);
  if (!a || (a[3] === 'H') !== (r.chamber === 'House')) return fail('the history action is not of this chamber');
  const question = squash(a[4]);
  if (!msQuestionIsOnTheBill(question)) return fail(`the history action is not a vote on the bill: ${question}`);
  const date = `${year}-${a[1]}-${a[2]}`;
  if (Number.isNaN(Date.parse(`${date}T00:00:00Z`))) return fail('the history action has no real date');
  // 3 and 4. the member lists
  const session = msMembers(bodies[2], r.chamber, false);
  if (!session) return fail("the session's member list cannot be read");
  const current = msMembers(bodies[3], r.chamber, true);
  const term = /<TERM>\s*(\d{4})-(\d{4})\s*<\/TERM>/.exec(bodies[3]);
  if (!current || !term) return fail('the current member list cannot be read');
  const inTerm = year >= Number(term[1]) && year <= Number(term[2]);
  const chair = /<CHAIR_LINK>\s*house\/([^<]+?)\.xml\s*<\/CHAIR_LINK>/i.exec(bodies[3])?.[1].toLowerCase();
  const lookup = (key: string): string[] | undefined => session.get(key) ?? (inTerm ? current.get(key) : undefined);
  const used = new Set<string>();
  const printed = new Set(MS_VOTES.flatMap((v) => labels[v]).map((l) => msLabelKey(l)?.key).filter(Boolean));
  for (const v of MS_VOTES) {
    for (const label of labels[v]) {
      let key: string;
      if (/^Mr\.? Speaker$/i.test(label)) {
        if (r.chamber !== 'House') return fail('Mr. Speaker outside the House');
        const sp = MS_SPEAKER.find((x) => year >= x.from && year <= x.to);
        if (!sp || printed.has(sp.key) || (inTerm && chair !== sp.key)) return fail('no Speaker for this session, the Speaker printed by name too, or not the Speaker the current list names');
        key = sp.key;
      } else {
        const k = msLabelKey(label);
        if (!k) return fail(`a label the reader cannot read: ${label}`);
        key = k.key;
        const name = lookup(key);
        // a label's initials must be the first letters of the member's given names
        if (name && name.length === 1 && k.initials.length) {
          const given = fold(name[0]).split(' ').slice(0, -1).map((w) => w[0]);
          if (!k.initials.every((i) => given.includes(i))) return fail(`the label ${label} has initials that are not ${name[0]}'s`);
        }
      }
      if (used.has(key)) return fail(`the label ${label} (${key}) is listed twice`);
      used.add(key);
      const name = lookup(key);
      if (name && name.length > 1) return fail(`the label ${label} (${key}) is ${name.length} members of the list`);
      // a label neither list holds is kept as printed: it fits no full name, so that member gets no line
      groups[v].push(name ? squash(name[0]) : label);
    }
  }
  if (used.size > MS_SIZE[r.chamber]) return fail("more members than the chamber has");
  return { ...r, bill, question, date, groups };
}

const MS_SAID: Record<MsVote, string> = { Yea: 'voted Yea', Nay: 'voted Nay', 'Absent or not voting': 'was absent or did not vote', Present: 'voted present', Paired: 'was paired' };

export function renderMississippiVote(v: MsVoteRecord): string {
  return [
    `Mississippi ${v.chamber} vote ${v.voteNo} (${v.session}), ${v.bill}, ${v.date}.`,
    `Question: ${v.question}`,
    MS_VOTES.map((k) => `${k} ${v.groups[k].length}`).join('; ') + '.',
    ...MS_VOTES.map((k) => `${k} (${v.groups[k].length}): ${v.groups[k].join('; ')}`.trim()),
  ].join('\n');
}

const MS_RENDER_HEAD = /^Mississippi (House|Senate) vote (\d{7}) \((20\d{2}(?:[1-9]E)?)\), ([A-Z]{2,3} \d+), (\d{4}-\d{2}-\d{2})\.$/;

function parseMississippiRender(text: string, url: string): Omit<MsVoteRecord, 'billType' | 'billNum'> | null {
  const r = parseMississippiVoteUrl(url);
  const rows = text.split('\n');
  const h = MS_RENDER_HEAD.exec(rows[0] ?? '');
  const q = /^Question: (.+)$/.exec(rows[1] ?? '');
  if (!r || !h || !q || rows.length !== 3 + MS_VOTES.length) return null;
  if (h[1] !== r.chamber || h[2] !== r.voteNo || h[3] !== r.session || h[4] !== `${r.billType} ${r.billNum}`) return null;
  const groups = {} as Record<MsVote, string[]>;
  for (const [i, v] of MS_VOTES.entries()) {
    const m = new RegExp(`^${v} \\((\\d+)\\):(.*)$`).exec(rows[3 + i]);
    if (!m) return null;
    groups[v] = m[2].split(';').map((x) => x.trim()).filter(Boolean);
    if (groups[v].length !== Number(m[1])) return null;
  }
  if (rows[2] !== MS_VOTES.map((v) => `${v} ${groups[v].length}`).join('; ') + '.') return null;
  return { state: 'MS', stateName: 'Mississippi', chamber: r.chamber, session: r.session, voteNo: r.voteNo, bill: h[4], date: h[5], question: q[1], groups };
}

const MS_LINE = /^Mississippi (House|Senate) vote (\d{7}) \((20\d{2}(?:[1-9]E)?)\), ([A-Z]{2,3} \d+) - (.+) \((\d{4}-\d{2}-\d{2})\): (.+?) (voted Yea|voted Nay|was absent or did not vote|voted present|was paired)\.$/;

export function formatMississippiVoteLine(l: MsVoteLine): string {
  return `Mississippi ${l.chamber} vote ${l.voteNo} (${l.session}), ${l.bill} - ${l.question} (${l.date}): ${l.name} ${MS_SAID[l.vote]}.`;
}

function parseMississippiLine(text: string): MsVoteLine | null {
  const m = MS_LINE.exec(text.trim());
  const vote = m ? MS_VOTES.find((v) => MS_SAID[v] === m[8]) : undefined;
  if (!m || !vote) return null;
  return { state: 'MS', stateName: 'Mississippi', chamber: m[1] as Chamber, voteNo: m[2], session: m[3], bill: m[4], question: m[5], date: m[6], name: m[7].trim(), vote };
}

function verifyMississippiLine(line: string, url: string, text: string, lastName: string, fullName: string): SnippetVerdict {
  const l = parseMississippiLine(line);
  const r = parseMississippiRender(text, url);
  if (!l || !r) return { verdict: 'snippet_not_found' };
  if (l.voteNo !== r.voteNo || l.chamber !== r.chamber || l.session !== r.session || l.bill !== r.bill || l.date !== r.date) return { verdict: 'snippet_not_found' };
  if (normalizeText(l.question) !== normalizeText(r.question)) return { verdict: 'snippet_not_found' };
  if (!r.groups[l.vote].some((n) => sameLabel(n, l.name))) return { verdict: 'snippet_not_found' };
  const fits = MS_VOTES.flatMap((v) => r.groups[v]).filter((n) => fullNameLabelFits(n, lastName, fullName));
  if (fits.length !== 1 || !sameLabel(fits[0], l.name)) return { verdict: 'name_not_present' };
  return { verdict: 'verified', matchOffset: 0 };
}

function mississippiLinesFor(url: string, text: string, lastName: string, fullName: string): string[] {
  const r = parseMississippiRender(text, url);
  if (!r) return [];
  const out: string[] = [];
  for (const vote of MS_VOTES) {
    for (const name of r.groups[vote]) {
      if (fullNameLabelFits(name, lastName, fullName)) out.push(formatMississippiVoteLine({ ...r, name, vote }));
    }
  }
  return out.length === 1 ? out : [];
}

/** The vote an address names, read from its three documents (stateRollCallDocs order). Null when any check fails. */
export function readMississippiVote(bodies: string[], url: string): MsVoteRecord | null {
  const v = explainMississippiVote(bodies, url);
  return 'refused' in v ? null : v;
}

/** As readMississippiVote, with the reason a vote is refused: for the fetch tool's report and the tests. */
export function explainMississippiVote(bodies: string[], url: string): MsVoteRecord | { refused: string } {
  const r = parseMississippiVoteUrl(url);
  if (!r) return { refused: 'not a Mississippi vote address' };
  try { return readMississippi(bodies, r); } catch (e) { return { refused: `the reader failed: ${e instanceof Error ? e.message : e}` }; }
}

// ── Maryland: one PDF (2018 on) or page (2013, 2017) per vote, read with the session's committee member lists ───────
// mgaleg.maryland.gov/<year>RS/votes/<house|senate>/<NNNN>.pdf is the vote (2018 on); 2013's and 2017's votes are
// pages, /2017RS/votes/<house|senate>/<NNNN>.htm, one table cell per printed item (MD_PAGE_YEARS). The site has no robots.txt (404, 2026-11-18).
// Both print the same items: "SEQ NO. 1104", "Calendar Date: Apr 8, 2026 12:36 (PM)" (the day of the vote), the
// chamber ("Maryland House of Delegates", "Senate of Maryland"), "2026 Regular Session", the bill ("SB 128"; a consent
// calendar lists several), the calendar line, sponsor, committee, title, the question ("On Third Reading", with a
// separate "(Emerg)"), the tally ("132 Yeas 0 Nays 6 Not Voting 0 Excused 3 Absent"; 2017 prints "0 Excused (Absent)
// 0 Absent"), then five headings, each followed by its members: "Voting Yea - 132", "Voting Nay - 0", "Not Voting -
// 6", "Excused from Voting - 0", "Excused (Absent) - 3". A member is printed by surname, with initials when two share
// it ("Johnson, A."), and a star when the member changed their vote ("Cluster*"). The presiding officer is printed by
// office ("Speaker", "Mr. President", "Speaker Busch"), and not reliably: 2022RS house vote 1322 prints "Speaker"
// voting Yea while the Speaker, Adrienne Jones, is listed as absent. So an office label is kept as printed and gives
// no line.
//
// A PDF prints one run per member, four or five to a row; joining a row's runs with spaces cannot tell "White Holland"
// (one member) from "White" and "Holland". The reader is therefore handed the runs themselves, one row per line and
// the runs separated by a tab (pdfCellsBody). Some PDFs are printed sideways (the 2019 consent calendars); the rows
// are taken along the text's own direction.
//
// The PDF prints no member's full name. The session's member list is the union of the chamber's standing committees,
// /mgawebsite/Committees/Details?cmte=<code>&ys=<year>RS (the Members index ignores the session): each lists its
// members as "Surname, Given M., Jr." with the member's key. A label is the one member of that chamber's lists whose
// surname it prints and whose given names its initials start; when several fit, a member another label of the same
// vote already names is taken out. A label no member fits, or more than one, is kept as printed and gives no line.
//
// So one vote is read from the vote and its chamber's committee pages, and the address names the bill after a #:
//   mgaleg.maryland.gov/2026RS/votes/house/1104.pdf#SB128
// A vote is read only when the number, chamber, session and bill are the address's, the question is a vote on the
// bill (mdQuestionIsOnTheBill), each group lists the count its heading prints, and the headings' counts are the
// tally's, in order:
//
//   Maryland House vote 1104 (2026RS), SB 128, 2026-04-08.
//   Question: On Third Reading
//   Yea 132; Nay 0; Not voting 6; Excused 0; Absent 3.
//   Yea (132): Gabriel Acevero; …
//   Maryland House vote 1104 (2026RS), SB 128 - On Third Reading (2026-04-08): Gabriel Acevero voted Yea.

/** A PDF handed to a reader as its runs: the marker, then one line per printed row, the row's runs separated by a tab. */
export const PDF_CELLS_MARK = '%PDF-CELLS';

/**
 * A PDF's text runs as rows of cells: runs of one page on one baseline (within 2 units) are a row, in reading order
 * along the text's own direction (a page printed sideways is read sideways). Each run stays a cell of its own.
 */
export function pdfCellsBody(items: { page: number; x: number; y: number; str: string; dir?: number }[]): string {
  const placed = items.filter((i) => i.str.trim()).map((i) => {
    const q = ((i.dir ?? 0) % 4 + 4) % 4;
    const [c, s] = [[1, 0], [0, 1], [-1, 0], [0, -1]][q];
    // u runs along the text, v across it (larger v is nearer the top of the page as read)
    return { page: i.page, u: i.x * c + i.y * s, v: -i.x * s + i.y * c, str: squash(i.str) };
  }).sort((a, b) => a.page - b.page || b.v - a.v || a.u - b.u);
  const rows: { page: number; v: number; cells: { u: number; s: string }[] }[] = [];
  for (const i of placed) {
    const last = rows[rows.length - 1];
    if (last && last.page === i.page && Math.abs(last.v - i.v) <= 2) last.cells.push({ u: i.u, s: i.str });
    else rows.push({ page: i.page, v: i.v, cells: [{ u: i.u, s: i.str }] });
  }
  return [PDF_CELLS_MARK, ...rows.map((r) => r.cells.sort((a, b) => a.u - b.u).map((c) => c.s).join('\t'))].join('\n');
}

export const MD_VOTES = ['Yea', 'Nay', 'Not voting', 'Excused', 'Absent'] as const;
export type MdVote = (typeof MD_VOTES)[number];
/** The five headings, in the order the record prints them; any other order or wording refuses the vote. */
const MD_HEADING: [RegExp, MdVote][] = [
  [/^Voting Yea - (\d+)$/, 'Yea'],
  [/^Voting Nay - (\d+)$/, 'Nay'],
  [/^Not Voting - (\d+)$/, 'Not voting'],
  [/^Excused from Voting - (\d+)$/, 'Excused'],
  [/^Excused \(Absent\) - (\d+)$/, 'Absent'],
];
const MD_TALLY = /^(\d+) Yeas (\d+) Nays (\d+) Not Voting (\d+) Excused(?: \(Absent\))? (\d+) Absent$/;
// A veto is overridden in the NEXT session, on a vote filed under that session ("SPECIAL ORDER CALENDAR - 2020 VETOED
// HOUSE BILL"), and that session has its own bill of the same number: the address names the bill's year, #2020-HB4.
const MD_URL = /^https:\/\/mgaleg\.maryland\.gov\/(20\d{2})RS\/votes\/(house|senate)\/(\d{4})\.(pdf|htm)#(?:(20\d{2})-)?([HS][BJ])([1-9]\d{0,3})$/;
const MD_SITE = 'https://mgaleg.maryland.gov/';
/** No robots.txt (404, 2026-11-18), so no Crawl-delay is stated: one request a second is ours. */
const MD_GAP_MS = 1_000;
const MD_SIZE: Record<Chamber, number> = { House: 141, Senate: 47 };
/**
 * The sessions whose votes are pages (.htm), one table cell per printed item; every session from 2018 is a PDF. Only
 * the sessions read and checked are listed: 2017, and 2013 (2013 SB 281, House vote 895, read 2026-11-18 for the
 * md-02 batch; its page prints the same items as 2017's, with "Legislative Date" and "Presiding" lines the reader
 * does not need). 2014-2016 are not read: add a year here only after reading one of its votes with a control.
 */
export const MD_PAGE_YEARS: readonly number[] = [2013, 2017];
const MD_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** The presiding officer, printed by office: kept as printed, so it gives no line. */
const MD_OFFICE = /^(?:Mr\.|Madam) (?:Speaker|President)$|^Speaker(?: [\p{L}'-]+)?$|^President(?: [\p{L}'-]+)?$/u;
/** A member label: a surname of one or more words, initials after a comma, a star for a changed vote. */
const MD_LABEL = /^([\p{L}][\p{L}'’ -]*[\p{L}])(?:,\s*((?:[\p{L}]\.\s?){1,3}))?\*?$/u;

/**
 * The chamber's standing committees in a session, whose member lists together are the chamber's members. The House
 * Environment and Transportation committee was Environment (env) through 2018; Health and Government Operations (hgo)
 * became Health (hlt) and Government (gvc) in 2026; the Senate's Education committee was ehe through 2022 and eee
 * from 2023 (each read 2026-11-18).
 */
export function mdCommittees(chamber: Chamber, year: number): string[] {
  if (chamber === 'House') return ['app', 'ecm', year <= 2018 ? 'env' : 'ent', 'jud', 'w%26m', 'hru', ...(year <= 2025 ? ['hgo'] : ['hlt', 'gvc'])];
  return ['b%26t', year <= 2022 ? 'ehe' : 'eee', 'fin', 'jpr', 'sru', 'exn'];
}

/**
 * Is a Maryland question (the line above the tally, its parenthesised notes left out) a vote on the bill? A motion
 * is not (runner, 2026-11-16): to suspend the rules, to recommit, to special order, to limit debate, the previous
 * question, an amendment, a second-reading report. Only the questions listed are read; any other wording gives no
 * line until it is added here. A consent calendar on third reading prints no question; its calendar line says what
 * it is (mdConsentQuestion).
 */
export function mdQuestionIsOnTheBill(q: string): boolean {
  const s = squash(q.replace(/\([^)]*\)/g, ' ')).replace(/\.$/, '');
  return /^(?:On )?Third Reading(?: (?:and|for) Final Passage)?$|^Bill is on Third Reading for Final Passage$|^Shall the bill pass notwithstanding the objections? of the Chief Executive\?$|^Veto Override$|^Conference Committee Report - Adoption$|^Third Reading Consent Calendar$/i.test(s);
}

export interface MdVoteRef { state: 'MD'; stateName: 'Maryland'; chamber: Chamber; session: string; seq: number; ext: 'pdf' | 'htm'; billType: string; billNum: number; billYear?: number }
export interface MdVoteRecord extends Omit<MdVoteRef, 'ext' | 'billType' | 'billNum' | 'billYear'> { bill: string; question: string; date: string; groups: Record<MdVote, string[]> }
export interface MdVoteLine extends Omit<MdVoteRecord, 'groups'> { name: string; vote: MdVote }

export function parseMarylandVoteUrl(url: string): MdVoteRef | null {
  const m = MD_URL.exec(url.trim());
  if (!m) return null;
  const year = Number(m[1]);
  // 2013's and 2017's votes are pages, every later session's PDFs (MD_PAGE_YEARS)
  if ((m[4] === 'htm') !== MD_PAGE_YEARS.includes(year)) return null;
  // a bill of another session is only the previous session's vetoed bill
  if (m[5] && Number(m[5]) !== year - 1) return null;
  return { state: 'MD', stateName: 'Maryland', chamber: m[2] === 'house' ? 'House' : 'Senate', session: `${m[1]}RS`, seq: Number(m[3]), ext: m[4] as 'pdf' | 'htm', billType: m[6], billNum: Number(m[7]), ...(m[5] ? { billYear: Number(m[5]) } : {}) };
}

/** The bill as a line names it: "HB 4", or "HB 4 of 2020" for the previous session's vetoed bill. */
function mdBillName(r: MdVoteRef): string {
  return `${r.billType} ${r.billNum}${r.billYear ? ` of ${r.billYear}` : ''}`;
}

function marylandDocs(r: MdVoteRef): string[] {
  const year = r.session.slice(0, 4);
  return [
    `${MD_SITE}${r.session}/votes/${r.chamber.toLowerCase()}/${String(r.seq).padStart(4, '0')}.${r.ext}`,
    ...mdCommittees(r.chamber, Number(year)).map((c) => `${MD_SITE}mgawebsite/Committees/Details?cmte=${c}&ys=${r.session}`),
  ];
}

const htmlText = (s: string): string => squash(s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (_m, n: string) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_m, n: string) => String.fromCodePoint(parseInt(n, 16))).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));

/** The vote's printed items as rows of cells: a PDF's rows (pdfCellsBody), or a 2013 or 2017 page's table cells, one row each. */
function mdRows(body: string, ext: 'pdf' | 'htm'): string[][] | null {
  if (ext === 'pdf') {
    if (!body.startsWith(PDF_CELLS_MARK + '\n')) return null;
    return body.split('\n').slice(1).map((l) => l.split('\t').map(squash).filter(Boolean)).filter((r) => r.length);
  }
  if (body.startsWith('%PDF')) return null;
  return [...body.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => [htmlText(m[1])]).filter((r) => r[0]);
}

/** A committee page's members: key -> "Surname, Given M., Jr.". Null when the page is not that session's, or lists none. */
function mdCommitteeMembers(html: string, session: string): Map<string, string> | null {
  const sel = /<select[^>]*id="valueSessions"[^>]*>\s*<option[^>]*>([^<]*)<\/option>\s*<\/select>/.exec(html);
  if (!sel || squash(sel[1]) !== `${session.slice(0, 4)} Regular Session`) return null;
  const start = html.indexOf('id="divMembership"');
  if (start < 0) return null;
  const next = html.indexOf('role="tabpanel"', start + 40);
  const block = html.slice(start, next > 0 ? next : html.length);
  const out = new Map<string, string>();
  for (const m of block.matchAll(/<a href="\/mgawebsite\/Members\/Details\/([^"?]+)">([^<]+)<\/a>/g)) {
    const key = decodeURIComponent(m[1]).toLowerCase();
    const name = htmlText(m[2]);
    if (out.has(key) && out.get(key) !== name) throw new Error(`the key ${key} names both ${out.get(key)} and ${name}`);
    out.set(key, name);
  }
  return out.size ? out : null;
}

/** "Smith, William C., Jr." -> surname "smith", given ["william", "c"], full "William C. Smith Jr."; null for any other shape. */
function mdMember(listed: string): { sur: string; given: string[]; full: string } | null {
  const m = /^([^,]+),\s*([^,]+?)(?:,\s*(Jr\.?|Sr\.?|II|III|IV|V))?$/.exec(squash(listed));
  if (!m) return null;
  return { sur: fold(m[1]), given: fold(m[2].replace(/["“][^"”]*["”]/g, ' ')).split(' ').filter(Boolean), full: squash(`${m[2]} ${m[1]}${m[3] ? ` ${m[3]}` : ''}`) };
}

/** A member's own page as of a session: it says when they were seated (mdSeatedOn). */
function mdMemberPage(key: string, session: string): string {
  return `${MD_SITE}mgawebsite/Members/Details/${encodeURIComponent(key)}?ys=${session}`;
}

const MD_MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** A day as a member page prints it: "February 5, 2025" (to the day) or "2015" (the year only). */
interface MdDay { y: number; m?: number; d?: number }
const MD_FULL_DAY = `(?:${MD_MONTH_NAMES.join('|')}) \\d{1,2},? \\d{4}`;
const MD_DAY = `(?:${MD_FULL_DAY}|\\d{4})`;
function mdDay(s: string): MdDay {
  const m = new RegExp(`^(${MD_MONTH_NAMES.join('|')}) (\\d{1,2}),? (\\d{4})$`, 'i').exec(s);
  return m ? { y: Number(m[3]), m: MD_MONTH_NAMES.findIndex((n) => n.toLowerCase() === m[1].toLowerCase()) + 1, d: Number(m[2]) } : { y: Number(s) };
}
/** -1, 0 or 1 when the vote's day is surely before, on or after the printed day; null when the printed year is the vote's year and no day is printed. */
function mdCompare(vote: string, day: MdDay): number | null {
  const [y, m, d] = vote.split('-').map(Number);
  if (y !== day.y) return y < day.y ? -1 : 1;
  if (day.m === undefined) return null;
  return Math.sign((m - day.m!) * 40 + (d - day.d!));
}
/** Misspellings a member page prints, each read on a page: "Januaey 11, 2023" (taveras01, 2026RS, 2026-12-07);
 *  "since January 9,, 2019" (feldmark01) and "Memberof the House" (johnson01), 2019RS, 2026-12-28. */
const MD_TENURE_TYPOS: [RegExp, string][] = [[/\bJanuaey\b/g, 'January'], [/,{2,}/g, ','], [/\bMemberof\b/g, 'Member of']];

/**
 * When a member was in a chamber, from the Tenure entry of their page as of the session. The pages say it in many
 * ways; only these are read (each seen on a 2013-2026 member page, 2026-12-07), and any other sentence is passed
 * over. Where the chamber is printed it may be "Maryland Senate", "Senate", "Maryland House of Delegates", "House of
 * Delegates" or "House".
 *  A start (the member sits from that day on):
 *  - "Member of the Senate since February 5, 2025" (or "since 2015")
 *  - "Sworn into the Maryland Senate on January 8, 2020"; "Sworn in as a member of the House on March 10, 2003";
 *    "Appointed and sworn in as a member of the House of Delegates, June 12, 2006"
 *  - "[First] appointed to the Senate [on|,] June 22, 2009"; "Appointed to the Senate and sworn in on February 2, 2015"
 *  - "Appointed to the Maryland Senate February 3, 2016. Sworn in February 4, 2016"; "Member of the Senate since
 *    2007. Sworn in on September 5, 2007"
 *  - "First elected to the Maryland Senate in 2014. Member since 2015"
 *  - "Member of the House ... Representing District 31B, Anne Arundel County, beginning January 14, 2015" (or "from")
 *  - where the entry names neither chamber: "Member of the Maryland General Assembly since January 12, 2022" (with
 *    "First elected to the House" beside it, it names the House: then it is the House's), "Appointed November 8,
 *    2013, and sworn in on November 19, 2013"
 *  A past stint: "Member of the House [of Delegates][,|-] [representing District 3A,] 2015-2023" (or "1999 to 2015"),
 *  "Member of the House of Delegates [from] May 16, 2019 to January 8, 2025".
 */
export function mdTenure(raw: string, chamber: Chamber): { from: MdDay; to?: MdDay }[] {
  const text = MD_TENURE_TYPOS.reduce((t, [re, to]) => t.replace(re, to), raw);
  const c = chamber === 'Senate' ? '(?:Maryland )?Senate' : '(?:Maryland )?House(?: of Delegates)?';
  const other = chamber === 'Senate' ? /\bHouse\b|\bDelegates?\b/ : /\bSenate\b|\bSenator\b/;
  const spans: { from: MdDay; to?: MdDay }[] = [];
  const all = (re: string, f: (m: RegExpExecArray) => { from: MdDay; to?: MdDay }): void => {
    for (const m of text.matchAll(new RegExp(re, 'gi'))) spans.push(f(m as RegExpExecArray));
  };
  const from = (m: RegExpExecArray) => ({ from: mdDay(m[1]) });
  all(`Member of the ${c} since (${MD_DAY})\\b`, from);
  all(`Sworn into the ${c} on (${MD_FULL_DAY})`, from);
  all(`Sworn in as a member of the ${c},? (?:on )?(${MD_FULL_DAY})`, from);
  all(`(?:First )?Appointed to the ${c}(?:,| on)? (${MD_FULL_DAY})`, from);
  all(`Appointed to the ${c}[^.]*? sworn in (?:on )?(${MD_FULL_DAY})`, from);
  all(`(?:Appointed to the ${c}|Member of the ${c} since)[^.]*\\. Sworn in (?:on )?(${MD_FULL_DAY})`, from);
  all(`First elected to the ${c}[^.]*\\. Member since (${MD_DAY})\\b`, from);
  all(`Member of the ${c}[^.]*\\. Representing District [^.]*? (?:beginning|from) (${MD_FULL_DAY})`, from);
  if (!other.test(text)) {
    all(`Member of the (?:Maryland )?General Assembly since (${MD_DAY})\\b`, from);
    if (!new RegExp(c, 'i').test(text)) all(`^Appointed ${MD_FULL_DAY},? and sworn in (?:on )?(${MD_FULL_DAY})`, from);
  }
  all(`Member of the ${c}(?:,|-| -)? (?:representing [^,]+, )?(\\d{4}) ?(?:-|–| to ) ?(\\d{4})\\b`, (m) => ({ from: mdDay(m[1]), to: mdDay(m[2]) }));
  all(`Member of the ${c} (?:representing [^,]*? )?(?:from )?(${MD_FULL_DAY}) to (${MD_FULL_DAY})`, (m) => ({ from: mdDay(m[1]), to: mdDay(m[2]) }));
  return spans;
}

/**
 * Was the member seated in the vote's chamber on its day? Read from their own page as of the session: true or false,
 * or why it cannot be told (a page that is not theirs or not the session's, no tenure the reader knows, or a
 * year-only date in the vote's own year). A member first seated after the vote (Carl Jackson, seated 2025-02-05,
 * named by the committee pages for a 2025-01-30 vote that was Michael Jackson's) is not the label's.
 */
function mdSeatedOn(html: string, key: string, r: MdVoteRef, date: string): boolean | string {
  const sel = /<select[^>]*id="valueSessions"[^>]*>\s*<option[^>]*>([^<]*)<\/option>\s*<\/select>/.exec(html);
  const photo = [...html.matchAll(/<img [^>]*src="\/(\d{4})RS\/images\/([^"/]+)\.jpg"/g)];
  if (!sel || squash(sel[1]) !== `${r.session.slice(0, 4)} Regular Session` || !photo.length
    || photo.some((p) => decodeURIComponent(p[2]).toLowerCase() !== key || `${p[1]}RS` !== r.session)) return `the member page ${key} is not that member's page for this session`;
  const ten = /<dt>\s*Tenure\s*<\/dt>\s*<dd>([\s\S]*?)<\/dd>/.exec(html);
  const spans = ten ? mdTenure(htmlText(ten[1]), r.chamber) : [];
  if (!spans.length) return `the member page ${key} says nothing the reader knows of when the member was seated in the ${r.chamber}`;
  // several starts tell of one stint (appointed, then sworn in): the member is seated from the latest of them
  const key3 = (d: MdDay): number => d.y * 10_000 + (d.m ?? 0) * 100 + (d.d ?? 0);
  const open = spans.filter((s) => !s.to).sort((a, b) => key3(b.from) - key3(a.from));
  let unsure = false;
  for (const s of [...open.slice(0, 1), ...spans.filter((x) => x.to)]) {
    const a = mdCompare(date, s.from);
    const b = s.to ? mdCompare(date, s.to) : -1;
    if (a === null || b === null) { if (a !== -1 && b !== 1) unsure = true; continue; }
    if (a >= 0 && b <= 0) return true;
  }
  if (unsure) return `the member page ${key} gives only a year, the vote's own, for when the member was in the ${r.chamber}`;
  // The committee pages list the member for this session, so a member not seated on the day joined after it or left
  // before it, that year. Any other answer is a sentence the reader did not understand (fisher, 2026RS: "Representing
  // District 27C, Calvert County, from January 14, 2015", before "from" was read): refused, never kept as printed.
  const year = Number(date.slice(0, 4));
  if (open.slice(0, 1).some((s) => s.from.y === year) || spans.some((s) => s.to && s.to.y === year)) return false;
  return `the member page ${key} does not place the member in the ${r.chamber} in ${year}, and the committee pages list them`;
}

/** The members a vote's labels name, by key, in the order their pages are read: after the vote and its committee pages. */
function mdNamedKeys(taken: Map<string, string>): string[] {
  return [...new Set(taken.values())].sort();
}

/** The vote, or why it was refused (the first check that failed). */
function readMaryland(bodies: string[], r: MdVoteRef): MdVoteRecord | { refused: string } {
  const fail = (refused: string): { refused: string } => ({ refused });
  const n = 1 + mdCommittees(r.chamber, Number(r.session.slice(0, 4))).length;
  const named = mdNamed(bodies.slice(0, n), r);
  if ('refused' in named) return named;
  const keys = mdNamedKeys(named.taken);
  if (bodies.length !== n + keys.length) return fail('not the vote, its committee pages and the page of each member it names');
  // a member seated after the vote's day is not the label's: the label is kept as printed
  const seated = new Set<string>();
  for (const [i, key] of keys.entries()) {
    const s = mdSeatedOn(bodies[n + i], key, r, named.vote.date);
    if (typeof s === 'string') return fail(s);
    if (s) seated.add(key);
  }
  const { labels, members, taken, vote } = named;
  const name = (l: string): string => (taken.has(l) && seated.has(taken.get(l)!) ? members.get(taken.get(l)!)!.full : l);
  const groups = Object.fromEntries(MD_VOTES.map((v) => [v, labels[v].map(name)])) as Record<MdVote, string[]>;
  return { ...vote, groups };
}

/** The member pages to read after the vote and its committee pages ([] when those do not read: the reader then says why). */
export function marylandMemberDocs(bodies: string[], url: string): string[] {
  const r = parseMarylandVoteUrl(url);
  if (!r) return [];
  try {
    const named = mdNamed(bodies, r);
    return 'refused' in named ? [] : mdNamedKeys(named.taken).map((k) => mdMemberPage(k, r.session));
  } catch { return []; }
}

/** The vote's labels and the committee members they name, from the vote and its committee pages; or why not. */
function mdNamed(bodies: string[], r: MdVoteRef): { vote: Omit<MdVoteRecord, 'groups'>; labels: Record<MdVote, string[]>; members: Map<string, { sur: string; given: string[]; full: string }>; taken: Map<string, string> } | { refused: string } {
  const fail = (refused: string): { refused: string } => ({ refused });
  const committees = mdCommittees(r.chamber, Number(r.session.slice(0, 4)));
  if (bodies.length !== 1 + committees.length) return fail('not the vote and its committee pages');
  const rows = mdRows(bodies[0], r.ext);
  if (!rows) return fail(`the vote is not a ${r.ext === 'pdf' ? 'PDF' : 'page'}`);
  const year = Number(r.session.slice(0, 4));
  // the header: everything before the first heading
  const first = rows.findIndex((row) => MD_HEADING[0][0].test(row.join(' ')));
  if (first < 0) return fail('the vote has no Voting Yea heading');
  const head = rows.slice(0, first);
  const cells = head.flat();
  // the chamber and session may run across rows ("General Assembly of Maryland 2022 Regular" / "Session")
  const headText = ` ${squash(cells.join(' '))} `;
  const seq = cells.map((c) => /^SEQ NO\. (\d+)$/.exec(c)).filter(Boolean);
  if (seq.length !== 1 || Number(seq[0]![1]) !== r.seq) return fail('the vote does not print this number');
  if (!headText.includes(r.chamber === 'House' ? ' Maryland House of Delegates ' : ' Senate of Maryland ')) return fail('the vote does not name this chamber');
  if (headText.includes(r.chamber === 'House' ? ' Senate of Maryland ' : ' Maryland House of Delegates ')) return fail('the vote names the other chamber');
  // the 2024 Senate's votes print "2024 Regular Sessions"
  if (!new RegExp(` ${year} Regular Sessions? `).test(headText)) return fail('the vote does not name this session');
  const cal = cells.map((c) => /^Calendar Date: ([A-Z][a-z]{2}) (\d{1,2}), (\d{4})\b/.exec(c)).filter(Boolean);
  const month = cal.length === 1 ? MD_MONTHS.indexOf(cal[0]![1]) : -1;
  if (month < 0 || Number(cal[0]![3]) !== year) return fail('the vote has no calendar date in its session year');
  const date = `${year}-${String(month + 1).padStart(2, '0')}-${cal[0]![2].padStart(2, '0')}`;
  if (Number.isNaN(Date.parse(`${date}T00:00:00Z`)) || new Date(`${date}T00:00:00Z`).getUTCDate() !== Number(cal[0]![2])) return fail('the calendar date is not a real day');
  // the bills: a cell that is a bill, or a bill and its sponsor ("SB 907 - Senator Middleton")
  // the 2021 Senate's override calendar prints the sponsor without the dash: "HB 4 Delegate Atterbeary"
  const billOf = (c: string): string | null => { const b = /^([HS][BJ]) 0*([1-9]\d{0,3})(?: - .+| (?:Delegates?|Senators?|Del\.|Sen\.) .+)?$/.exec(c); return b ? `${b[1]} ${Number(b[2])}` : null; };
  const bills = cells.map(billOf).filter((b): b is string => b !== null);
  if (!bills.includes(`${r.billType} ${r.billNum}`)) return fail('the vote does not name the bill');
  // the previous session's vetoed bills: "SPECIAL ORDER CALENDAR - 2020 VETOED HOUSE BILL". Such a file must be cited
  // with the bill's year, and a bill's year only on such a file.
  const vetoed = [...headText.matchAll(/ (20\d{2}) VETOED (HOUSE|SENATE) BILLS? /gi)];
  if (vetoed.length > 1) return fail('the vote names more than one session\'s vetoed bills');
  if (r.billYear === undefined ? vetoed.length : !vetoed.length || Number(vetoed[0][1]) !== r.billYear || vetoed[0][2].toUpperCase() !== (r.billType[0] === 'H' ? 'HOUSE' : 'SENATE'))
    return fail(r.billYear === undefined ? 'the vote is on a vetoed bill of another session: cite it with the bill\'s year' : 'the vote does not print this bill\'s session as vetoed');
  const bill = mdBillName(r);
  // the tally, and the question on the rows above it (a long question runs onto a second row)
  const tallyAt = rows.findIndex((row) => MD_TALLY.test(row.join(' ')));
  if (tallyAt < 0 || tallyAt >= first || rows.findIndex((row, i) => i > tallyAt && MD_TALLY.test(row.join(' '))) >= 0) return fail('the vote prints no tally, or more than one');
  const tally = MD_TALLY.exec(rows[tallyAt].join(' '))!.slice(1).map(Number);
  const said = (row: string[]): string => squash(row.filter((c) => !/^\(.*\)$/.test(c)).join(' '));
  let question = '';
  const above = rows.slice(0, tallyAt);
  for (const n of [1, 2]) {
    const q = squash(above.slice(-n).map(said).join(' '));
    if (q && mdQuestionIsOnTheBill(q)) { question = q; break; }
  }
  if (!question) {
    // a consent calendar prints no question: its calendar line ("Third Reading (HB) Calendar No.7", "Consent Calendar
    // No. 9") above its list of bills
    const last = above[above.length - 1] ?? [];
    const joined = squash(above.map((row) => row.join(' ')).join(' '));
    if (last.length && last.every((c) => billOf(c) !== null) && /\bThird Reading \((?:HB|SB)\) Calendar No\.\s*\d+ Consent Calendar No\.\s*\d+\b/.test(joined)) question = 'Third Reading Consent Calendar';
    else return fail(`the question is not a vote on the bill: ${said(above[above.length - 1] ?? [])}`);
  }
  // the previous session's bill is voted on only to override its veto
  if (r.billYear !== undefined && !/notwithstanding|veto override/i.test(question)) return fail(`the question is not a veto override: ${question}`);
  // the groups
  const labels = Object.fromEntries(MD_VOTES.map((v) => [v, [] as string[]])) as Record<MdVote, string[]>;
  let g = -1;
  const counts: number[] = [];
  for (const row of rows.slice(first)) {
    const joined = row.join(' ');
    // a copy's stamp: "- COPY -" over the page, "(COPY)" under the last list (2018 Senate 1326)
    if (/^(?:- COPY -|\(COPY\))$/.test(joined)) continue;
    // the footer ends the lists: "* Indicates Vote Change", "(COPY- * indicates vote change)", "COPY - * Indicates Vote Change" (2019 House 758)
    if (/^\(?(?:COPY ?- )?\* ?Indicates Vote Change\)?$/i.test(joined)) break;
    const h = MD_HEADING[g + 1] ? MD_HEADING[g + 1][0].exec(joined) : null;
    if (h) { g++; counts.push(Number(h[1])); continue; }
    if (g < 0) return fail('names before the first heading');
    for (const c of row) {
      if (!MD_LABEL.test(c) && !MD_OFFICE.test(c)) return fail(`a cell the reader cannot read: ${c}`);
      labels[MD_VOTES[g]].push(c.replace(/\*$/, ''));
    }
  }
  if (g !== MD_VOTES.length - 1) return fail('the vote does not print the five headings in order');
  for (const [i, v] of MD_VOTES.entries()) {
    if (labels[v].length !== counts[i]) return fail(`the ${v} group lists ${labels[v].length} names and prints ${counts[i]}`);
    if (counts[i] !== tally[i]) return fail(`the ${v} heading prints ${counts[i]} and the tally ${tally[i]}`);
  }
  const all = MD_VOTES.flatMap((v) => labels[v]);
  if (all.length > MD_SIZE[r.chamber]) return fail('more members than the chamber has');
  if (new Set(all.map(fold)).size !== all.length) return fail('a label is printed twice');
  // the members: every committee page of the chamber, for this session
  const members = new Map<string, { sur: string; given: string[]; full: string }>();
  for (const [i, html] of bodies.slice(1).entries()) {
    let list: Map<string, string> | null;
    try { list = mdCommitteeMembers(html, r.session); } catch (e) { return fail(String(e instanceof Error ? e.message : e)); }
    if (!list) return fail(`the committee page ${committees[i]} is not this session's, or lists no members`);
    for (const [key, listed] of list) {
      const m = mdMember(listed);
      if (!m) return fail(`a member the reader cannot read: ${listed}`);
      if (members.has(key) && members.get(key)!.full !== m.full) return fail(`the key ${key} names both ${members.get(key)!.full} and ${m.full}`);
      members.set(key, m);
    }
  }
  // each label: the members whose surname it prints and whose given names its initials start
  const fits = new Map<string, string[]>();
  for (const label of all) {
    const l = MD_OFFICE.test(label) ? null : MD_LABEL.exec(label);
    if (!l) { fits.set(label, []); continue; }
    const sur = fold(l[1]);
    const initials = (l[2] ?? '').replace(/\s/g, '').split('.').filter(Boolean).map((x) => fold(x));
    fits.set(label, [...members].filter(([, m]) => m.sur === sur && initials.every((x, k) => m.given[k]?.[0] === x)).map(([key]) => key));
  }
  // a member another label already names is not this label's (two Davises: "Davis, D.E." and "Davis")
  const taken = new Map<string, string>();
  for (let changed = true; changed;) {
    changed = false;
    for (const [label, keys] of fits) {
      if (taken.has(label)) continue;
      const left = keys.filter((k) => ![...taken].some(([other, key]) => other !== label && key === k));
      if (left.length === 1) { taken.set(label, left[0]); changed = true; }
    }
  }
  if (new Set(taken.values()).size !== taken.size) return fail('two labels name one member');
  return { vote: { state: 'MD', stateName: 'Maryland', chamber: r.chamber, session: r.session, seq: r.seq, bill, question, date }, labels, members, taken };
}

const MD_SAID: Record<MdVote, string> = { Yea: 'voted Yea', Nay: 'voted Nay', 'Not voting': 'did not vote', Excused: 'was excused from voting', Absent: 'was absent' };

export function renderMarylandVote(v: MdVoteRecord): string {
  return [
    `Maryland ${v.chamber} vote ${v.seq} (${v.session}), ${v.bill}, ${v.date}.`,
    `Question: ${v.question}`,
    MD_VOTES.map((k) => `${k} ${v.groups[k].length}`).join('; ') + '.',
    ...MD_VOTES.map((k) => `${k} (${v.groups[k].length}): ${v.groups[k].join('; ')}`.trim()),
  ].join('\n');
}

const MD_RENDER_HEAD = /^Maryland (House|Senate) vote (\d+) \((20\d{2}RS)\), ([HS][BJ] \d+(?: of 20\d{2})?), (\d{4}-\d{2}-\d{2})\.$/;

function parseMarylandRender(text: string, url: string): MdVoteRecord | null {
  const r = parseMarylandVoteUrl(url);
  const rows = text.split('\n');
  const h = MD_RENDER_HEAD.exec(rows[0] ?? '');
  const q = /^Question: (.+)$/.exec(rows[1] ?? '');
  if (!r || !h || !q || rows.length !== 3 + MD_VOTES.length) return null;
  if (h[1] !== r.chamber || Number(h[2]) !== r.seq || h[3] !== r.session || h[4] !== mdBillName(r)) return null;
  const groups = {} as Record<MdVote, string[]>;
  for (const [i, v] of MD_VOTES.entries()) {
    const m = new RegExp(`^${v} \\((\\d+)\\):(.*)$`).exec(rows[3 + i]);
    if (!m) return null;
    groups[v] = m[2].split(';').map((s) => s.trim()).filter(Boolean);
    if (groups[v].length !== Number(m[1])) return null;
  }
  if (rows[2] !== MD_VOTES.map((v) => `${v} ${groups[v].length}`).join('; ') + '.') return null;
  return { state: 'MD', stateName: 'Maryland', chamber: r.chamber, session: r.session, seq: r.seq, bill: h[4], date: h[5], question: q[1], groups };
}

const MD_LINE = /^Maryland (House|Senate) vote (\d+) \((20\d{2}RS)\), ([HS][BJ] \d+(?: of 20\d{2})?) - (.+) \((\d{4}-\d{2}-\d{2})\): (.+?) (voted Yea|voted Nay|did not vote|was excused from voting|was absent)\.$/;

export function formatMarylandVoteLine(l: MdVoteLine): string {
  return `Maryland ${l.chamber} vote ${l.seq} (${l.session}), ${l.bill} - ${l.question} (${l.date}): ${l.name} ${MD_SAID[l.vote]}.`;
}

function parseMarylandLine(text: string): MdVoteLine | null {
  const m = MD_LINE.exec(text.trim());
  const vote = m ? MD_VOTES.find((v) => MD_SAID[v] === m[8]) : undefined;
  if (!m || !vote) return null;
  return { state: 'MD', stateName: 'Maryland', chamber: m[1] as Chamber, seq: Number(m[2]), session: m[3], bill: m[4], question: m[5], date: m[6], name: m[7].trim(), vote };
}

function verifyMarylandLine(line: string, url: string, text: string, lastName: string, fullName: string): SnippetVerdict {
  const l = parseMarylandLine(line);
  const r = parseMarylandRender(text, url);
  if (!l || !r) return { verdict: 'snippet_not_found' };
  if (l.seq !== r.seq || l.chamber !== r.chamber || l.session !== r.session || l.bill !== r.bill || l.date !== r.date) return { verdict: 'snippet_not_found' };
  if (normalizeText(l.question) !== normalizeText(r.question)) return { verdict: 'snippet_not_found' };
  if (!r.groups[l.vote].some((n) => sameLabel(n, l.name))) return { verdict: 'snippet_not_found' };
  const fits = MD_VOTES.flatMap((v) => r.groups[v]).filter((n) => fullNameLabelFits(n, lastName, fullName));
  if (fits.length !== 1 || !sameLabel(fits[0], l.name)) return { verdict: 'name_not_present' };
  return { verdict: 'verified', matchOffset: 0 };
}

function marylandLinesFor(url: string, text: string, lastName: string, fullName: string): string[] {
  const r = parseMarylandRender(text, url);
  if (!r) return [];
  const out: string[] = [];
  for (const vote of MD_VOTES) {
    for (const name of r.groups[vote]) {
      if (fullNameLabelFits(name, lastName, fullName)) out.push(formatMarylandVoteLine({ ...r, name, vote }));
    }
  }
  return out.length === 1 ? out : [];
}

/** The vote an address names, read from its documents (stateRollCallDocs order). Null when any check fails. */
export function readMarylandVote(bodies: string[], url: string): MdVoteRecord | null {
  const v = explainMarylandVote(bodies, url);
  return 'refused' in v ? null : v;
}

/** As readMarylandVote, with the reason a vote is refused: for the fetch tool's report and the tests. */
export function explainMarylandVote(bodies: string[], url: string): MdVoteRecord | { refused: string } {
  const r = parseMarylandVoteUrl(url);
  if (!r) return { refused: 'not a Maryland vote address' };
  try { return readMaryland(bodies, r); } catch (e) { return { refused: `the reader failed: ${e instanceof Error ? e.message : e}` }; }
}

// ── Kansas: one page per vote, in two layouts; each member is linked to the session's own member id ───────────────────
// www.kslegislature.gov has no robots.txt (404, 2026-11-18). Two layouts, by biennium:
//
// 2017-2022 and the 2020 and 2021 special sessions are an archive, li_<YYYY>/b<biennium>/measures/vote_view/je_<stamp>/
// (li_2018/b2017_18, li_2020/b2019_20, li_2022/b2021_22, li_2020s/b2020s, li_2021s/b2021s). The Open States rows carry
// the old host's address, www.kslegislature.org/li/b2017_18/measures/vote_view/je_.../, which now redirects to a 404:
// the same vote is the archive address (convert.py ks_vote_page). The page prints the bill (<h2><a href=".../measures/
// HB2476/">HB 2476</a></h2>), one heading "House - Final Action - Passed as amended; - 02/15/2018" (chamber, question,
// day), then five headings, each followed by its members: "Yea - (107):", "Nay - (15):", "Present but not Voting -
// (0):" (the Senate: "Present and Passing"), "Absent and Not Voting - (2):", "Not Voting - (0):". Each member is a link
// to the member's page in that session, /li_2018/b2017_18/members/rep_alcala_john_1/, whose text is the surname
// ("Alcala, "; "L. Ruiz, " when two share it).
//
// 2023-2024 and 2025-2026 are the current site, b<biennium>/vote/?apn=b<biennium>/year<1|2>/<house|senate>/
// legislative_days/day<NNN>_<YYYYMMDD>/vote_records/<file>.odt (an HTML page, despite the .odt). It prints "House Roll
// Call", the question ("Final Action - Passed as amended;"), the day, the bill (twice: the crumbs and the hero), the
// tally twice ("Yea 74, Nay 49, Absent 2, Not Voting 0, Present 0" and one chip per group), and one list item per
// member, data-status yea | nay | present | absent, linked to /b2025_26/legislators/rep_anderson_avery_1/ with the text
// "Rep. Anderson". The 2023-24 rows of the dump carry the old je_ address, which leads nowhere: those votes are read
// from each bill's history (fetch-legislature-rollcalls.ts) and the dump's copies are not placed.
//
// Neither layout prints a member's given name. The member id does: rep_<surname words>_<given words>_<n>. A member is
// rendered as the given words that follow the surname words the page prints, then the surname as printed: "Blake
// Carpenter" (rep_carpenter_blake_1, "B. Carpenter"), "Wanda Brownlee Paige" (rep_paige_wanda_1), "Jo Ella Hoye"
// (rep_hoye_jo_ella_1), "Kristen O'Shea" (sen_oshea_kristen_1). A member whose id does not open with a surname word
// the page prints, or leaves no given word, or whose printed initial is not the given name's, is kept as printed and
// gives no line (a bare surname fits no one).
//
//   Kansas House vote je_20180215112754_700284 (2017-2018), HB 2476, 2018-02-15.
//   Question: Final Action - Passed as amended
//   Yea 107; Nay 15; Present 0; Absent 2; Not voting 0.
//   Yea (107): John Alcala; …
//   Kansas House vote je_20180215112754_700284 (2017-2018), HB 2476 - Final Action - Passed as amended (2018-02-15): John Alcala voted Yea.
//
// A vote is read only when the question is a vote on the bill (ksQuestionIsOnTheBill), each group lists the count its
// heading prints (and on the current site, the count both tallies print), and the page's chamber, day and session are
// the address's.

export const KS_VOTES = ['Yea', 'Nay', 'Present', 'Absent', 'Not voting'] as const;
export type KsVote = (typeof KS_VOTES)[number];
const KS_SITE = 'https://www.kslegislature.gov/';
/** No robots.txt (404, 2026-11-18), so no Crawl-delay is stated: one request a second is ours. */
const KS_GAP_MS = 1_000;
const KS_SIZE: Record<Chamber, number> = { House: 125, Senate: 40 };
/** The archive's sessions: path prefix -> the Open States session. */
export const KS_ARCHIVE: Readonly<Record<string, string>> = {
  'li_2018/b2017_18': '2017-2018', 'li_2020/b2019_20': '2019-2020', 'li_2020s/b2020s': '2020S1', 'li_2022/b2021_22': '2021-2022', 'li_2021s/b2021s': '2021S1',
};
/** The current site's sessions: biennium -> the Open States session. */
export const KS_CURRENT: Readonly<Record<string, string>> = { b2023_24: '2023-2024', b2025_26: '2025-2026' };
const KS_ARCHIVE_URL = /^https:\/\/www\.kslegislature\.gov\/(li_20\d{2}s?\/b20\d{2}(?:_\d{2}|s))\/measures\/vote_view\/(je_(\d{4})(\d{2})(\d{2})\d{6}_\d+)\/$/;
const KS_CURRENT_URL = /^https:\/\/www\.kslegislature\.gov\/(b20\d{2}_\d{2})\/vote\/\?apn=\1\/year[12]\/(house|senate)\/legislative_days\/day\d{3}_(\d{4})(\d{2})(\d{2})\/vote_records\/([A-Za-z0-9_]+)\.odt$/;
const KS_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * Is a Kansas question a vote on the bill? Final action (emergency, on a substitute, any outcome), a conference
 * committee report (adopted or not), concurring in the other chamber's amendments (Kansas then sends the bill on; no
 * other vote follows, as in Utah), a veto override (line item too), and the consent calendar. A Committee of the Whole
 * vote (an amendment, a motion, its own recommendation) and every other motion is not (runner, 2026-11-16).
 */
export function ksQuestionIsOnTheBill(q: string): boolean {
  const s = squash(q).replace(/[;.\s]+$/, '');
  return /^(?:Emergency )?Final Action\b|^Conference Committee Report (?:was )?(?:not )?adopted\b|^Adopt CCR$|^Concurred with amendments\b|^Concur$|^Motion to override (?:line item )?veto (?:prevailed|failed)\b|^Override$|^Consent Calendar Passed$/i.test(s);
}

export interface KsVoteRef { state: 'KS'; stateName: 'Kansas'; session: string; voteId: string; chamber: Chamber | null; day: string; layout: 'archive' | 'current'; prefix: string }
export interface KsVoteRecord { state: 'KS'; stateName: 'Kansas'; chamber: Chamber; session: string; voteId: string; bill: string; question: string; date: string; groups: Record<KsVote, string[]> }
export interface KsVoteLine extends Omit<KsVoteRecord, 'groups'> { name: string; vote: KsVote }

export function parseKansasVoteUrl(url: string): KsVoteRef | null {
  const u = url.trim();
  const a = KS_ARCHIVE_URL.exec(u);
  if (a) {
    const session = KS_ARCHIVE[a[1]];
    return session ? { state: 'KS', stateName: 'Kansas', session, voteId: a[2], chamber: null, day: `${a[3]}-${a[4]}-${a[5]}`, layout: 'archive', prefix: a[1] } : null;
  }
  const c = KS_CURRENT_URL.exec(u);
  if (c) {
    const session = KS_CURRENT[c[1]];
    return session ? { state: 'KS', stateName: 'Kansas', session, voteId: c[6], chamber: c[2] === 'house' ? 'House' : 'Senate', day: `${c[3]}-${c[4]}-${c[5]}`, layout: 'current', prefix: c[1] } : null;
  }
  return null;
}

/** "HB2476" or "HB 2476" -> "HB 2476"; null for anything else. */
function ksBill(s: string): string | null {
  const m = /^([HS](?:B|CR|R|JR))\s*0*([1-9]\d{0,4})$/i.exec(squash(s));
  return m ? `${m[1].toUpperCase()} ${Number(m[2])}` : null;
}

const ksWords = (s: string): string[] => fold(s.replace(/['’]/g, '')).split(' ').filter(Boolean);

/**
 * A member as rendered: the given words of the member id after the surname words the page prints, then the surname as
 * printed. The label as printed (no line) when the id does not fit the label. Throws on an id that is not a member id.
 */
export function ksMemberName(label: string, id: string, chamber: Chamber): string {
  const m = /^(rep|sen)_([a-z]+(?:_[a-z]+)*)_(\d+)$/.exec(id);
  if (!m) throw new Error(`not a member id: ${id}`);
  if ((m[1] === 'rep') !== (chamber === 'House')) throw new Error(`a ${m[1] === 'rep' ? 'House' : 'Senate'} member on a ${chamber} vote: ${id}`);
  const printed = squash(label.replace(/^(?:Rep|Sen)\.\s+/, '').replace(/,\s*$/, ''));
  // an initial tells two members of one family name apart, before it ("A. Smith") or, in 2019-2020, after ("Carpenter, W.")
  const before = /^([A-Z])\.\s+(.+)$/.exec(printed);
  const after = /^(.+?),\s*([A-Z])\.$/.exec(printed);
  const init = before ? [before[0], before[1], before[2]] : after ? [after[0], after[2], after[1]] : null;
  const surname = init ? init[2] : printed;
  const surWords = new Set(ksWords(surname).flatMap((w) => [w, w.replace(/-/g, '')]).concat([fold(surname).replace(/[\s'’-]/g, '')]));
  const tokens = m[2].split('_');
  let k = 0;
  while (k < tokens.length && surWords.has(tokens[k])) k++;
  // A member who changed her family name keeps the id she was first seated under: 2023-2024 prints "Blew" for
  // rep_arnberger_tory_1 and "Lee" for rep_leehahn_tatum_1. When the id is one family word and one given word, the
  // given word is the id's second, and the family name is the one the page prints ("Tory Blew").
  if (!k && tokens.length === 2 && !init && /^[A-Za-z][A-Za-z'’-]*$/.test(surname)) return `${tokens[1][0].toUpperCase()}${tokens[1].slice(1)} ${surname}`;
  const given = tokens.slice(k);
  if (!k || !given.length) return printed;
  if (init && given[0][0] !== init[1].toLowerCase()) return printed;
  return `${given.map((g) => g[0].toUpperCase() + g.slice(1)).join(' ')} ${surname}`;
}

/** The vote, or why it was refused (the first check that failed). */
function readKansas(bodies: string[], r: KsVoteRef): KsVoteRecord | { refused: string } {
  const fail = (refused: string): { refused: string } => ({ refused });
  if (bodies.length !== 1) return fail('not one vote page');
  const html = bodies[0];
  const labels = Object.fromEntries(KS_VOTES.map((v) => [v, [] as [string, string][]])) as Record<KsVote, [string, string][]>;
  let chamber: Chamber;
  let bill: string;
  let question: string;
  let date: string;
  const memberPath = r.layout === 'archive' ? `/${r.prefix}/members/` : `/${r.prefix}/legislators/`;
  const memberLink = new RegExp(`^${memberPath.replace(/\//g, '\\/')}((?:rep|sen)_[a-z_]+_\\d+)\\/$`);
  if (r.layout === 'archive') {
    // the bill is a link to its page (<a href="/li_2018/b2017_18/measures/HB2476/">HB 2476</a>), or, in the special
    // sessions, plain text (<h2>HB2016</h2>)
    const bills = [...html.matchAll(/<h2>\s*(?:<a href="\/([^"]+)\/measures\/([A-Za-z]+\d+)\/">[^<]*<\/a>|([A-Z]+\d+))\s*<\/h2>/g)];
    if (bills.length !== 1 || (bills[0][1] !== undefined && bills[0][1] !== r.prefix)) return fail('the page does not name one bill of this session');
    const b = ksBill(bills[0][2] ?? bills[0][3]);
    if (!b) return fail(`a bill the reader cannot read: ${bills[0][2] ?? bills[0][3]}`);
    bill = b;
    const h3 = [...html.matchAll(/<h3>([\s\S]*?)<\/h3>/g)].map((x) => htmlText(x[1]));
    const head = h3.map((x) => /^(House|Senate) - (.+?) - (\d{2})\/(\d{2})\/(\d{4})$/.exec(x)).filter(Boolean);
    if (head.length !== 1) return fail('the page has no one heading of chamber, question and day');
    chamber = head[0]![1] as Chamber;
    question = squash(head[0]![2]).replace(/;$/, '');
    date = `${head[0]![5]}-${head[0]![3]}-${head[0]![4]}`;
    if (date !== r.day) return fail(`the page's day ${date} is not the address's ${r.day}`);
    const headings: [RegExp, KsVote][] = [
      [/^Yea - \((\d+)\):$/, 'Yea'], [/^Nay - \((\d+)\):$/, 'Nay'], [/^Present (?:and Passing|but not Voting) - \((\d+)\):$/, 'Present'],
      [/^Absent and Not Voting - \((\d+)\):$/, 'Absent'], [/^Not Voting - \((\d+)\):$/, 'Not voting'],
    ];
    const parts = html.split(/<h3>/);
    let g = 0;
    for (const part of parts.slice(1)) {
      const end = part.indexOf('</h3>');
      const heading = htmlText(part.slice(0, end));
      if (!/ - \(\d+\):$/.test(heading)) continue;
      if (g >= headings.length) return fail(`a sixth group: ${heading}`);
      const h = headings[g][0].exec(heading);
      if (!h) return fail(`the groups are not in the order the reader knows: ${heading}`);
      // the group's members run to the next heading or the end of the content
      const body = part.slice(end + 5).split(/<\/?div\b|<!--/)[0];
      const links = [...body.matchAll(/<a href="([^"]*)">([^<]*)<\/a>/g)];
      if (body.replace(/<a href="[^"]*">[^<]*<\/a>/g, '').trim()) return fail(`the ${headings[g][1]} group holds something that is not a member`);
      for (const l of links) {
        const id = memberLink.exec(l[1]);
        if (!id) return fail(`a member link the reader cannot read: ${l[1]}`);
        labels[headings[g][1]].push([htmlText(l[2]), id[1]]);
      }
      if (labels[headings[g][1]].length !== Number(h[1])) return fail(`the ${headings[g][1]} group lists ${labels[headings[g][1]].length} members and prints ${h[1]}`);
      g++;
    }
    if (g !== headings.length) return fail('the page does not print the five groups');
  } else {
    const kicker = [...html.matchAll(/<span class="list-kicker">([^<]*)<\/span>/g)].map((x) => squash(x[1]));
    if (kicker.length !== 1 || kicker[0] !== `${r.chamber} Roll Call`) return fail('the page does not name the address\'s chamber');
    chamber = r.chamber!;
    const sub = [...html.matchAll(/<p class="list-hero-sub">([^<]*)<\/p>/g)];
    if (sub.length !== 1) return fail('the page prints no one question');
    question = htmlText(sub[0][1]).replace(/;$/, '');
    const crumbs = [...html.matchAll(/<li class="breadcrumbs-item"><a href="\/([^/"]+)\/(?:bills|resolutions)\/([A-Za-z]+\d+)\/">([^<]*)<\/a>/g)];
    const hero = [...html.matchAll(/gavel<\/span>\s*<a href="\/([^/"]+)\/(?:bills|resolutions)\/([A-Za-z]+\d+)\/">([^<]*)<\/a>/g)];
    if (crumbs.length !== 1 || hero.length !== 1 || crumbs[0][1] !== r.prefix || hero[0][1] !== r.prefix || crumbs[0][2] !== hero[0][2]) return fail('the page does not name one bill of this session');
    const b = ksBill(crumbs[0][2]);
    if (!b || ksBill(crumbs[0][3]) !== b || ksBill(hero[0][3]) !== b) return fail(`a bill the reader cannot read: ${crumbs[0][2]}`);
    bill = b;
    const days = [...html.matchAll(/event<\/span>\s*([A-Z][a-z]+) (\d{1,2}), (\d{4})\s*<\/span>/g)];
    const month = days.length === 1 ? KS_MONTHS.indexOf(days[0][1]) : -1;
    if (month < 0) return fail('the page prints no one day');
    date = `${days[0][3]}-${String(month + 1).padStart(2, '0')}-${days[0][2].padStart(2, '0')}`;
    // a late sitting runs past midnight: 2026 Senate vote_407_HB2535, legislative day 54 (2026-04-10), voted 2026-04-11
    const gap = (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${r.day}T00:00:00Z`)) / 86_400_000;
    if (gap !== 0 && gap !== 1) return fail(`the page's day ${date} is not the address's legislative day ${r.day}`);
    const bar = [...html.matchAll(/aria-label="Yea (\d+), Nay (\d+), Absent (\d+), Not Voting (\d+), Present (\d+)"/g)];
    if (bar.length !== 1) return fail('the page prints no tally');
    const tally: Record<KsVote, number> = { Yea: Number(bar[0][1]), Nay: Number(bar[0][2]), Absent: Number(bar[0][3]), 'Not voting': Number(bar[0][4]), Present: Number(bar[0][5]) };
    const STATUS: Record<string, KsVote> = { yea: 'Yea', nay: 'Nay', present: 'Present', absent: 'Absent', not_voting: 'Not voting', 'not-voting': 'Not voting', notvoting: 'Not voting' };
    const chips = new Map<KsVote, number>();
    for (const c of html.matchAll(/class="tally-chip tally-([a-z_-]+)[^"]*" data-vote-filter="[^"]*">([^<]*)<\/button>/g)) {
      if (c[1] === 'all') continue;
      const v = STATUS[c[1]];
      const n = /(\d+)\s*$/.exec(c[2]);
      if (!v || !n || chips.has(v)) return fail(`a tally chip the reader cannot read: ${c[1]}`);
      chips.set(v, Number(n[1]));
    }
    for (const v of KS_VOTES) if ((chips.get(v) ?? 0) !== tally[v]) return fail(`the two tallies disagree on ${v}`);
    const grid = html.indexOf('id="vote-list"');
    const gridEnd = html.indexOf('</ul>', grid);
    if (grid < 0 || gridEnd < 0) return fail('the page has no member list');
    const items = [...html.slice(grid, gridEnd).matchAll(/<li class="vote-member[^"]*"\s+data-status="([^"]*)"[\s\S]*?<span class="vote-member-name"><a href="([^"]*)">([^<]*)<\/a><\/span>[\s\S]*?<\/li>/g)];
    if ((html.slice(grid, gridEnd).match(/<li\b/g) ?? []).length !== items.length) return fail('a member item the reader cannot read');
    for (const it of items) {
      const v = STATUS[it[1]];
      const id = memberLink.exec(it[2]);
      if (!v || !id) return fail(`a member the reader cannot read: ${it[1]} ${it[2]}`);
      labels[v].push([htmlText(it[3]), id[1]]);
    }
    for (const v of KS_VOTES) if (labels[v].length !== tally[v]) return fail(`the ${v} group lists ${labels[v].length} members and prints ${tally[v]}`);
  }
  if (!ksQuestionIsOnTheBill(question)) return fail(`the question is not a vote on the bill: ${question}`);
  const all = KS_VOTES.flatMap((v) => labels[v]);
  if (all.length > KS_SIZE[chamber]) return fail('more members than the chamber has');
  if (new Set(all.map(([, id]) => id)).size !== all.length) return fail('a member is listed twice');
  let groups: Record<KsVote, string[]>;
  try {
    groups = Object.fromEntries(KS_VOTES.map((v) => [v, labels[v].map(([l, id]) => ksMemberName(l, id, chamber))])) as Record<KsVote, string[]>;
  } catch (e) { return fail(e instanceof Error ? e.message : String(e)); }
  const names = KS_VOTES.flatMap((v) => groups[v]).map(fold);
  if (new Set(names).size !== names.length) return fail('two members render as one name');
  return { state: 'KS', stateName: 'Kansas', chamber, session: r.session, voteId: r.voteId, bill, question, date, groups };
}

const KS_SAID: Record<KsVote, string> = { Yea: 'voted Yea', Nay: 'voted Nay', Present: 'was present and did not vote', Absent: 'was absent', 'Not voting': 'did not vote' };

export function renderKansasVote(v: KsVoteRecord): string {
  return [
    `Kansas ${v.chamber} vote ${v.voteId} (${v.session}), ${v.bill}, ${v.date}.`,
    `Question: ${v.question}`,
    KS_VOTES.map((k) => `${k} ${v.groups[k].length}`).join('; ') + '.',
    ...KS_VOTES.map((k) => `${k} (${v.groups[k].length}): ${v.groups[k].join('; ')}`.trim()),
  ].join('\n');
}

const KS_RENDER_HEAD = /^Kansas (House|Senate) vote ([A-Za-z0-9_]+) \((20\d{2}(?:-20\d{2}|S1))\), ([HS](?:B|CR|R|JR) \d+), (\d{4}-\d{2}-\d{2})\.$/;

function parseKansasRender(text: string, url: string): KsVoteRecord | null {
  const r = parseKansasVoteUrl(url);
  const rows = text.split('\n');
  const h = KS_RENDER_HEAD.exec(rows[0] ?? '');
  const q = /^Question: (.+)$/.exec(rows[1] ?? '');
  if (!r || !h || !q || rows.length !== 3 + KS_VOTES.length) return null;
  if (h[2] !== r.voteId || h[3] !== r.session || (r.chamber && h[1] !== r.chamber)) return null;
  const groups = {} as Record<KsVote, string[]>;
  for (const [i, v] of KS_VOTES.entries()) {
    const m = new RegExp(`^${v} \\((\\d+)\\):(.*)$`).exec(rows[3 + i]);
    if (!m) return null;
    groups[v] = m[2].split(';').map((s) => s.trim()).filter(Boolean);
    if (groups[v].length !== Number(m[1])) return null;
  }
  if (rows[2] !== KS_VOTES.map((v) => `${v} ${groups[v].length}`).join('; ') + '.') return null;
  return { state: 'KS', stateName: 'Kansas', chamber: h[1] as Chamber, session: r.session, voteId: r.voteId, bill: h[4], date: h[5], question: q[1], groups };
}

const KS_LINE = /^Kansas (House|Senate) vote ([A-Za-z0-9_]+) \((20\d{2}(?:-20\d{2}|S1))\), ([HS](?:B|CR|R|JR) \d+) - (.+) \((\d{4}-\d{2}-\d{2})\): (.+?) (voted Yea|voted Nay|was present and did not vote|was absent|did not vote)\.$/;

export function formatKansasVoteLine(l: KsVoteLine): string {
  return `Kansas ${l.chamber} vote ${l.voteId} (${l.session}), ${l.bill} - ${l.question} (${l.date}): ${l.name} ${KS_SAID[l.vote]}.`;
}

function parseKansasLine(text: string): KsVoteLine | null {
  const m = KS_LINE.exec(text.trim());
  const vote = m ? KS_VOTES.find((v) => KS_SAID[v] === m[8]) : undefined;
  if (!m || !vote) return null;
  return { state: 'KS', stateName: 'Kansas', chamber: m[1] as Chamber, voteId: m[2], session: m[3], bill: m[4], question: m[5], date: m[6], name: m[7].trim(), vote };
}

function verifyKansasLine(line: string, url: string, text: string, lastName: string, fullName: string): SnippetVerdict {
  const l = parseKansasLine(line);
  const r = parseKansasRender(text, url);
  if (!l || !r) return { verdict: 'snippet_not_found' };
  if (l.voteId !== r.voteId || l.chamber !== r.chamber || l.session !== r.session || l.bill !== r.bill || l.date !== r.date) return { verdict: 'snippet_not_found' };
  if (normalizeText(l.question) !== normalizeText(r.question)) return { verdict: 'snippet_not_found' };
  if (!r.groups[l.vote].some((n) => sameLabel(n, l.name))) return { verdict: 'snippet_not_found' };
  const fits = KS_VOTES.flatMap((v) => r.groups[v]).filter((n) => fullNameLabelFits(n, lastName, fullName));
  if (fits.length !== 1 || !sameLabel(fits[0], l.name)) return { verdict: 'name_not_present' };
  return { verdict: 'verified', matchOffset: 0 };
}

function kansasLinesFor(url: string, text: string, lastName: string, fullName: string): string[] {
  const r = parseKansasRender(text, url);
  if (!r) return [];
  const out: string[] = [];
  for (const vote of KS_VOTES) {
    for (const name of r.groups[vote]) {
      if (fullNameLabelFits(name, lastName, fullName)) out.push(formatKansasVoteLine({ ...r, name, vote }));
    }
  }
  return out.length === 1 ? out : [];
}

/** The vote an address names, read from its page. Null when any check fails. */
export function readKansasVote(bodies: string[], url: string): KsVoteRecord | null {
  const v = explainKansasVote(bodies, url);
  return 'refused' in v ? null : v;
}

/** As readKansasVote, with the reason a vote is refused: for the fetch tool's report and the tests. */
export function explainKansasVote(bodies: string[], url: string): KsVoteRecord | { refused: string } {
  const r = parseKansasVoteUrl(url);
  if (!r) return { refused: 'not a Kansas vote address' };
  try { return readKansas(bodies, r); } catch (e) { return { refused: `the reader failed: ${e instanceof Error ? e.message : e}` }; }
}

// ── Colorado: one page per vote, read with the session's member list ─────────────────────────────────────────────────
// leg.colorado.gov (robots.txt read 2026-11-18: allows /bill_votes/ and /legislators, no Crawl-delay). The Open States rows
// carry addresses on the old site (leg.colorado.gov/content/hb19-1166vote5b8aea, and 2017's committee summaries), which
// now answer 404 ("We are currently migrating legacy session data"). Every session from 2017 is on the new site: a bill's
// page, /bills/hb19-1177, lists each recorded vote with its calendar, motion and tally, linking the vote's own page,
// /bill_votes/16466. That page prints "Floor Vote", the bill ("HB19-1177"), its title, the chamber ("Senate"), one summary
// row (calendar "Third reading", motion "Bill", "03/28/2019 02:41:38 PM"), the count of each kind (Yes, No, Absent,
// Excused, and Vacant for an empty seat, printed as a row "District 57") and one row per member, printed by surname only:
// "Bacon", "Garcia Sander", "Valdez A." where two share one, "President" for the Senate's presiding officer (2019).
//
// The page names no session, so the address names the bill after a #: https://leg.colorado.gov/bill_votes/16466#HB19-1177
// (the bill's year and letter are the session: HB20B-1001 is the 2020 extraordinary session, 2020B). A bare surname fits
// no one, so the reader also reads the session's member list, /legislators?sess=2019a, which prints every member of that
// session as "Valdez, Alex" with a link to the member's page (/legislators/alex-valdez), and its leadership tiles
// ("President of the Senate", linked the same way). A printed label is rendered as the one member of the list whose family
// name it is (or, when none, the last word of whose two-word family name it is: "Kennedy" for "deGruy Kennedy, Chris") and
// whose given name starts with the initial it prints, if any; "President" and "Speaker" as the one member
// the leadership tiles title "President of the Senate" or "Speaker of the House". A label no member fits, or two fit, is
// kept as printed and gives no line (the list holds both chambers and prints no chamber of the session).
//
//   Colorado Senate vote 16461 (2019A), HB19-1177, 2019-03-28.
//   Question: Third reading - Bill
//   Yes 18; No 17; Absent 0; Excused 0.
//   Yes (18): Jeff Bridges; …
//   Colorado Senate vote 16461 (2019A), HB19-1177 - Third reading - Bill (2019-03-28): Jeff Bridges voted Yes.
//
// A vote is read only when the question is a vote on the bill (coQuestionIsOnTheBill), the page names the address's bill,
// each kind lists the count printed for it, the total is not more than the chamber's seats, and no member is listed twice.

export const CO_VOTES = ['Yes', 'No', 'Absent', 'Excused'] as const;
export type CoVote = (typeof CO_VOTES)[number];
const CO_SITE = 'https://leg.colorado.gov/';
/** robots.txt states no Crawl-delay (2026-11-18): one request a second is ours. */
const CO_GAP_MS = 1_000;
const CO_SIZE: Record<Chamber, number> = { House: 65, Senate: 35 };
const CO_URL = /^https:\/\/leg\.colorado\.gov\/bill_votes\/([1-9]\d{0,6})#((?:H|S)(?:B|R|JR|CR|JM|M|CM))(\d{2})(B?)-(\d{3,4})$/;

/**
 * Is a Colorado vote a vote on the bill? Third reading, concurring in the other chamber's amendments, the repassage that
 * follows, a conference committee report and its repassage, and a veto override. A Committee of the Whole vote (an
 * amendment, a report) and every other motion is not (runner, 2026-11-16). The question is "<calendar> - <motion>".
 */
export function coQuestionIsOnTheBill(q: string): boolean {
  const s = squash(q).toLowerCase();
  return /^third reading - (?:bill|resolution|memorial)$/.test(s)
    || /^(?:house|senate) amendments - (?:concur|repass)$/.test(s)
    || /^conference committee(?: report)? - (?:adopt(?: ccr)?|repass|adopt report)$/.test(s)
    || /^(?:veto|governor's veto|consideration of governor's veto) - (?:override|over-ride)$/.test(s);
}

/**
 * A bill as the legislature prints it on a vote page, for a session: "HB19-1177", "SB26-124", "HB20B-1013". The dump writes
 * a bill "HB 19-1177" to 2025A and "HB 1097" or "SB 2" from 2025B on. House numbers are four digits, Senate three. Null for a
 * bill whose year or letter is not the session's.
 */
export function coBillTag(session: string, bill: string): string | null {
  const s = /^20(\d{2})([AB])$/.exec(session);
  const m = /^((?:H|S)(?:B|R|JR|CR|JM|M|CM))\s*(?:(\d{2})(B?)-)?0*([1-9]\d{0,3})$/i.exec(bill.replace(/[\s.]+/g, ''));
  if (!s || !m) return null;
  if (m[2] !== undefined && (m[2] !== s[1] || (m[3] ? 'B' : 'A') !== s[2])) return null;
  const kind = m[1].toUpperCase();
  return `${kind}${s[1]}${s[2] === 'B' ? 'B' : ''}-${m[4].padStart(kind.startsWith('H') ? 4 : 3, '0')}`;
}

export interface CoVoteRef { state: 'CO'; stateName: 'Colorado'; session: string; voteId: number; bill: string }
export interface CoVoteRecord { state: 'CO'; stateName: 'Colorado'; chamber: Chamber; session: string; voteId: number; bill: string; question: string; date: string; groups: Record<CoVote, string[]> }
export interface CoVoteLine extends Omit<CoVoteRecord, 'groups'> { name: string; vote: CoVote }

export function parseColoradoVoteUrl(url: string): CoVoteRef | null {
  const m = CO_URL.exec(url.trim());
  if (!m) return null;
  return { state: 'CO', stateName: 'Colorado', session: `20${m[3]}${m[4] ? 'B' : 'A'}`, voteId: Number(m[1]), bill: `${m[2]}${m[3]}${m[4]}-${m[5]}` };
}

/** The session's member list: /legislators?sess=2019a. */
export function coMemberListUrl(session: string): string {
  return `${CO_SITE}legislators?sess=${session.toLowerCase()}`;
}

function coloradoDocs(r: CoVoteRef): string[] {
  return [`${CO_SITE}bill_votes/${r.voteId}`, coMemberListUrl(r.session)];
}

export interface CoMember { slug: string; family: string; given: string; full: string }

/** The member list's rows ("Valdez, Alex" linked /legislators/alex-valdez) and leadership tiles. Null when it reads as no list. */
export function coMembers(html: string): { members: CoMember[]; leaders: Map<string, string[]> } | null {
  const members: CoMember[] = [];
  for (const m of html.matchAll(/<th scope="row" data-label="Name"[^>]*>\s*<span>\s*<a [^>]*href="\/legislators\/([a-z0-9-]+)">([^<]*)<\/a>/g)) {
    const printed = htmlText(m[2]);
    const c = /^([^,]+),\s*(.+)$/.exec(printed);
    if (!c) return null;
    members.push({ slug: m[1], family: c[1].trim(), given: c[2].trim(), full: `${c[2].trim()} ${c[1].trim()}` });
  }
  const rows = (html.match(/data-label="Name"/g) ?? []).length;
  if (!members.length || rows !== members.length) return null;
  const leaders = new Map<string, string[]>();
  for (const t of html.matchAll(/<a href="\/legislators\/([a-z0-9-]+)">\s*<div class='leg-member-tile[\s\S]*?<p>\s*([^<]*?)\s*<\/p>\s*<p class='leg-member-name'>/g)) {
    const title = squash(t[2]);
    leaders.set(title, [...(leaders.get(title) ?? []), t[1]]);
  }
  return { members, leaders };
}

const coKey = (s: string): string => fold(s).replace(/[\s'’-]/g, '');

/** A printed label as the one member it names (full name), or the label as printed when none or several fit. */
export function coMemberName(label: string, list: { members: CoMember[]; leaders: Map<string, string[]> }): string {
  const printed = squash(label);
  const office = { President: 'President of the Senate', Speaker: 'Speaker of the House' }[printed];
  if (office) {
    const slugs = list.leaders.get(office) ?? [];
    const hit = slugs.length === 1 ? list.members.filter((m) => m.slug === slugs[0]) : [];
    return hit.length === 1 ? hit[0].full : printed;
  }
  const init = /^(.+?)\s+([A-Z])\.$/.exec(printed);
  const family = init ? init[1] : printed;
  const given = (m: CoMember): boolean => !init || fold(m.given).startsWith(init[2].toLowerCase());
  const fits = list.members.filter((m) => coKey(m.family) === coKey(family) && given(m));
  if (fits.length) return fits.length === 1 ? fits[0].full : printed;
  // the page prints the last word of a two-word family name: "Kennedy" for "deGruy Kennedy, Chris" (2019)
  const tail = list.members.filter((m) => fold(m.family).split(' ').length > 1 && fold(m.family).endsWith(` ${fold(family)}`) && given(m));
  return tail.length === 1 ? tail[0].full : printed;
}

/** The vote, or why it was refused (the first check that failed). */
function readColorado(bodies: string[], r: CoVoteRef): CoVoteRecord | { refused: string } {
  const fail = (refused: string): { refused: string } => ({ refused });
  if (bodies.length !== 2) return fail('not a vote page and a member list');
  const [html, listHtml] = bodies;
  const tag = [...html.matchAll(/<h1>\s*Floor Vote\s*<\/h1>\s*<div class='tag-heading-white'>\s*([^<]*?)\s*<\/div>/g)];
  if (tag.length !== 1) return fail('the page is not one floor vote');
  if (squash(tag[0][1]).toUpperCase() !== r.bill) return fail(`the page is for ${squash(tag[0][1])}, not ${r.bill}`);
  const ch = [...html.matchAll(/<h3><span class="icon"><i class="fa-solid fa-landmark-dome"[^>]*><\/i><\/span>\s*(House|Senate)\s*<\/h3>/g)];
  if (ch.length !== 1) return fail('the page names no one chamber');
  const chamber = ch[0][1] as Chamber;
  const cal = [...html.matchAll(/<td data-label="Calendar">\s*<span>([^<]*)<\/span>/g)];
  const mot = [...html.matchAll(/<td data-label="Motion">\s*<span>([^<]*)<\/span>/g)];
  const on = [...html.matchAll(/<td class="text-right" data-label="Voted on">\s*<span>(\d{2})\/(\d{2})\/(\d{4}) \d{2}:\d{2}:\d{2} [AP]M<\/span>/g)];
  if (cal.length !== 1 || mot.length !== 1 || on.length !== 1) return fail('the page prints no one summary row');
  const question = `${htmlText(cal[0][1])} - ${htmlText(mot[0][1])}`;
  const date = `${on[0][3]}-${on[0][1]}-${on[0][2]}`;
  if (!coQuestionIsOnTheBill(question)) return fail(`the question is not a vote on the bill: ${question}`);
  const counts = new Map<string, number>();
  for (const c of html.matchAll(/<div class="count-tag ([A-Za-z]+)">\s*(\d+)\s*<\/div>/g)) {
    if (counts.has(c[1])) return fail(`the count of ${c[1]} is printed twice`);
    counts.set(c[1], Number(c[2]));
  }
  for (const k of counts.keys()) if (!(CO_VOTES as readonly string[]).includes(k) && k !== 'Vacant') return fail(`a kind of vote the reader does not know: ${k}`);
  if (!counts.has('Yes') || !counts.has('No')) return fail('the page prints no tally');
  const heading = [...html.matchAll(/<h3 class="text-center">Votes by (House|Senate) member<\/h3>/g)];
  if (heading.length !== 1 || heading[0][1] !== chamber) return fail('the member list is not the chamber\'s');
  const table = html.slice(heading[0].index!, html.indexOf('</table>', heading[0].index!));
  const rows = [...table.matchAll(/<tr role="row">\s*<td>([^<]*)<\/td>\s*<td class="text-right">\s*<span class="icon vote-icon ([A-Za-z]+)">[\s\S]*?<span class="vote-tag ([A-Za-z]+)">\s*([A-Za-z]+)\s*<\/span>\s*<\/td>\s*<\/tr>/g)];
  if ((table.match(/<tr\b/g) ?? []).length !== rows.length) return fail('a member row the reader cannot read');
  const labels = Object.fromEntries(CO_VOTES.map((v) => [v, [] as string[]])) as Record<CoVote, string[]>;
  let vacant = 0;
  for (const row of rows) {
    const kind = row[3];
    if (row[2] !== kind || row[4] !== kind) return fail(`a member row that disagrees with itself: ${row[1]}`);
    if (kind === 'Vacant') {
      if (!/^District \d{1,2}$/.test(squash(row[1]))) return fail(`a vacant row that names no district: ${row[1]}`);
      vacant++; continue;
    }
    if (!(CO_VOTES as readonly string[]).includes(kind)) return fail(`a kind of vote the reader does not know: ${kind}`);
    labels[kind as CoVote].push(htmlText(row[1]));
  }
  if (vacant !== (counts.get('Vacant') ?? 0)) return fail(`${vacant} vacant rows and ${counts.get('Vacant') ?? 0} printed`);
  const list = coMembers(listHtml);
  if (!list) return fail('the member list did not read');
  // From 2021 the Senate page lists its presiding officer twice, by surname and again as "President", and counts one vote
  // (2026 SB 124, vote 29317: 36 rows, Yes printed 25 and listed 26, "Coleman" and "President" both Yes). The office row
  // is dropped when it is the same member, under the same vote, as a surname row; under another vote the page is refused.
  for (const office of ['President', 'Speaker']) {
    const at = CO_VOTES.filter((v) => labels[v].includes(office));
    if (!at.length) continue;
    const who = coMemberName(office, list);
    const twin = CO_VOTES.filter((v) => labels[v].some((l) => l !== office && who !== office && coMemberName(l, list) === who));
    if (!twin.length) continue;
    if (at.length !== 1 || twin.length !== 1 || at[0] !== twin[0]) return fail(`the ${office.toLowerCase()} is listed twice under different votes`);
    labels[at[0]].splice(labels[at[0]].indexOf(office), 1);
  }
  for (const v of CO_VOTES) if (labels[v].length !== (counts.get(v) ?? 0)) return fail(`the ${v} group lists ${labels[v].length} members and prints ${counts.get(v) ?? 0}`);
  const all = CO_VOTES.flatMap((v) => labels[v]);
  if (all.length + vacant > CO_SIZE[chamber]) return fail('more members than the chamber has');
  if (new Set(all.map(coKey)).size !== all.length) return fail('a member is listed twice');
  const groups = Object.fromEntries(CO_VOTES.map((v) => [v, labels[v].map((l) => coMemberName(l, list))])) as Record<CoVote, string[]>;
  const names = CO_VOTES.flatMap((v) => groups[v]).map(coKey);
  if (new Set(names).size !== names.length) return fail('two members render as one name');
  return { state: 'CO', stateName: 'Colorado', chamber, session: r.session, voteId: r.voteId, bill: r.bill, question, date, groups };
}

const CO_SAID: Record<CoVote, string> = { Yes: 'voted Yes', No: 'voted No', Absent: 'was absent', Excused: 'was excused' };

export function renderColoradoVote(v: CoVoteRecord): string {
  return [
    `Colorado ${v.chamber} vote ${v.voteId} (${v.session}), ${v.bill}, ${v.date}.`,
    `Question: ${v.question}`,
    CO_VOTES.map((k) => `${k} ${v.groups[k].length}`).join('; ') + '.',
    ...CO_VOTES.map((k) => `${k} (${v.groups[k].length}): ${v.groups[k].join('; ')}`.trim()),
  ].join('\n');
}

const CO_RENDER_HEAD = /^Colorado (House|Senate) vote (\d+) \((20\d{2}[AB])\), ([A-Z]+\d{2}B?-\d{3,4}), (\d{4}-\d{2}-\d{2})\.$/;

function parseColoradoRender(text: string, url: string): CoVoteRecord | null {
  const r = parseColoradoVoteUrl(url);
  const rows = text.split('\n');
  const h = CO_RENDER_HEAD.exec(rows[0] ?? '');
  const q = /^Question: (.+)$/.exec(rows[1] ?? '');
  if (!r || !h || !q || rows.length !== 3 + CO_VOTES.length) return null;
  if (Number(h[2]) !== r.voteId || h[3] !== r.session || h[4] !== r.bill) return null;
  const groups = {} as Record<CoVote, string[]>;
  for (const [i, v] of CO_VOTES.entries()) {
    const m = new RegExp(`^${v} \\((\\d+)\\):(.*)$`).exec(rows[3 + i]);
    if (!m) return null;
    groups[v] = m[2].split(';').map((s) => s.trim()).filter(Boolean);
    if (groups[v].length !== Number(m[1])) return null;
  }
  if (rows[2] !== CO_VOTES.map((v) => `${v} ${groups[v].length}`).join('; ') + '.') return null;
  return { state: 'CO', stateName: 'Colorado', chamber: h[1] as Chamber, session: r.session, voteId: r.voteId, bill: r.bill, date: h[5], question: q[1], groups };
}

const CO_LINE = /^Colorado (House|Senate) vote (\d+) \((20\d{2}[AB])\), ([A-Z]+\d{2}B?-\d{3,4}) - (.+) \((\d{4}-\d{2}-\d{2})\): (.+?) (voted Yes|voted No|was absent|was excused)\.$/;

export function formatColoradoVoteLine(l: CoVoteLine): string {
  return `Colorado ${l.chamber} vote ${l.voteId} (${l.session}), ${l.bill} - ${l.question} (${l.date}): ${l.name} ${CO_SAID[l.vote]}.`;
}

function parseColoradoLine(text: string): CoVoteLine | null {
  const m = CO_LINE.exec(text.trim());
  const vote = m ? CO_VOTES.find((v) => CO_SAID[v] === m[8]) : undefined;
  if (!m || !vote) return null;
  return { state: 'CO', stateName: 'Colorado', chamber: m[1] as Chamber, voteId: Number(m[2]), session: m[3], bill: m[4], question: m[5], date: m[6], name: m[7].trim(), vote };
}

function verifyColoradoLine(line: string, url: string, text: string, lastName: string, fullName: string): SnippetVerdict {
  const l = parseColoradoLine(line);
  const r = parseColoradoRender(text, url);
  if (!l || !r) return { verdict: 'snippet_not_found' };
  if (l.voteId !== r.voteId || l.chamber !== r.chamber || l.session !== r.session || l.bill !== r.bill || l.date !== r.date) return { verdict: 'snippet_not_found' };
  if (normalizeText(l.question) !== normalizeText(r.question)) return { verdict: 'snippet_not_found' };
  if (!r.groups[l.vote].some((n) => sameLabel(n, l.name))) return { verdict: 'snippet_not_found' };
  const fits = CO_VOTES.flatMap((v) => r.groups[v]).filter((n) => fullNameLabelFits(n, lastName, fullName));
  if (fits.length !== 1 || !sameLabel(fits[0], l.name)) return { verdict: 'name_not_present' };
  return { verdict: 'verified', matchOffset: 0 };
}

function coloradoLinesFor(url: string, text: string, lastName: string, fullName: string): string[] {
  const r = parseColoradoRender(text, url);
  if (!r) return [];
  const out: string[] = [];
  for (const vote of CO_VOTES) {
    for (const name of r.groups[vote]) {
      if (fullNameLabelFits(name, lastName, fullName)) out.push(formatColoradoVoteLine({ ...r, name, vote }));
    }
  }
  return out.length === 1 ? out : [];
}

/** The vote an address names, read from its page and the session's member list. Null when any check fails. */
export function readColoradoVote(bodies: string[], url: string): CoVoteRecord | null {
  const v = explainColoradoVote(bodies, url);
  return 'refused' in v ? null : v;
}

/** As readColoradoVote, with the reason a vote is refused: for the fetch tool's report and the tests. */
export function explainColoradoVote(bodies: string[], url: string): CoVoteRecord | { refused: string } {
  const r = parseColoradoVoteUrl(url);
  if (!r) return { refused: 'not a Colorado vote address' };
  try { return readColorado(bodies, r); } catch (e) { return { refused: `the reader failed: ${e instanceof Error ? e.message : e}` }; }
}

// ── North Dakota: the chamber's daily journal (a PDF), read with the Assembly's member list ──────────────────────────
// ndlegis.gov (robots.txt read 2026-11-19: a Drupal default that disallows /core/, /admin/, /search/ and the like, not
// /assembly/; no Crawl-delay). A bill's page, /assembly/65-2017/regular/bill-actions/ba1001.html, lists every action with
// a link into that day's journal ("Second reading, passed, yeas 91 nays 0" -> ../journals/hr-dailyjnl-35.pdf#Page797).
// From 2023 the page also prints each member's vote in a hidden panel; for 2017 to 2021 the journal is the only place
// the names are printed, and Open States holds no roll call at all for 2019 and 2021. So every year is read from the
// journal, which prints every recorded vote the same way from 2017 to 2025:
//
//   SECOND READING OF HOUSE BILL
//   HB 1017: A BILL for an Act to provide an appropriation for defraying the expenses of the
//   game and fish department.
//   ROLL CALL
//   The question being on the final passage of the amended bill, which has been read, and has
//   committee recommendation of DO PASS, the roll was called and there were 82 YEAS,
//   9 NAYS, 0 EXCUSED, 3 ABSENT AND NOT VOTING.
//   YEAS: Anderson, B.; Anderson, D.; ...; Speaker Bellew
//   NAYS: Becker, Rick C.; Brabandt; ...
//   ABSENT AND NOT VOTING: Blum; Boschee; Kreidt
//   Engrossed HB 1017 passed.
//
// From 2025 the last count reads "N ABSENT OR EXCUSED AND NOT VOTING" with a heading of that name. A group of 0 has no
// heading. Every page starts "Page 798" and a running head ("798 JOURNAL OF THE HOUSE 35th DAY", or "35th DAY
// WEDNESDAY, FEBRUARY 22, 2017 787"), which can fall inside a question; both are dropped. A member is printed by family
// name, with a given name or initial when two share it ("Johnson, D.", "Becker, Rich S."), and the Speaker with the
// office ("Speaker Bellew").
//
// One daily journal holds many votes, so the address names the vote after a #: the journal page the bill's page links,
// and the bill. https://ndlegis.gov/assembly/69-2025/regular/journals/hr-dailyjnl-34.pdf#Page820-HB1326 (2025 HB 1326
// failed on page 811 and passed on page 820 of one day's journal: the page tells them apart). The journal names no
// member in full, so the reader also reads the Assembly's member list, /assembly/69-2025/regular/members/members-by-district,
// which names every member who sat in that Assembly, with the chamber ("Representative", "Senator"). A label is the one
// member of that chamber whose name ends in the label's family name (one, two or three words: "Roers Jones") and whose
// given names hold each name or initial the label prints. When several fit, a member another label of the same vote
// fits alone is taken out ("Jones" and "Roers Jones"). A label no member fits, or more than one, is kept as printed and
// gives no line.
//
// A vote is read only when the journal is this chamber's journal of that day, of this Assembly; the roll call follows
// the bill's own heading; the question is a vote on the bill (ndQuestionIsOnTheBill); the address's page lies between
// the heading and the last name; each group lists the count the question prints for it; and the line after the last
// group names the bill and its result. Excused and absent members are one group ("Absent or excused"):
//
//   North Dakota House vote of 2017-02-22, journal page 797 (65th Legislative Assembly), HB 1017.
//   Question: Final passage of the amended bill
//   Yea 82; Nay 9; Absent or excused 3.
//   Yea (82): Bert Anderson; …
//   North Dakota House vote of 2017-02-22, journal page 797 (65th Legislative Assembly), HB 1017 - Final passage of the amended bill: Bert Anderson voted Yea.

export const ND_VOTES = ['Yea', 'Nay', 'Absent or excused'] as const;
export type NdVote = (typeof ND_VOTES)[number];
const ND_SITE = 'https://ndlegis.gov/';
/** robots.txt states no Crawl-delay (2026-11-19): one request a second is ours. */
const ND_GAP_MS = 1_000;
const ND_SIZE: Record<Chamber, number> = { House: 94, Senate: 47 };
const ND_URL = /^https:\/\/ndlegis\.gov\/assembly\/(\d{2})-(20\d{2})\/regular\/journals\/(hr|sr)-dailyjnl-(\d{2})\.pdf#Page([1-9]\d{0,4})-([HS][A-Z]{1,3})([1-9]\d{3})$/;
const ND_ORDINAL: Readonly<Record<number, string>> = { 65: 'Sixty-fifth', 66: 'Sixty-sixth', 67: 'Sixty-seventh', 68: 'Sixty-eighth', 69: 'Sixty-ninth', 70: 'Seventieth', 71: 'Seventy-first' };
const ND_HEADING: Readonly<Record<string, NdVote>> = { YEAS: 'Yea', NAYS: 'Nay', EXCUSED: 'Absent or excused', 'ABSENT AND NOT VOTING': 'Absent or excused', 'ABSENT OR EXCUSED AND NOT VOTING': 'Absent or excused' };

/**
 * Is a North Dakota journal question a vote on the bill? Final passage of a bill (amended, reengrossed, or enrolled over
 * the Governor's veto, and a bill whose divisions were voted first) and final adoption of a resolution. The adoption of
 * a division or of amendments, a motion to reconsider, and a confirmation are not (runner, 2026-11-16). The question is
 * the journal's words after "The question being", up to ", which" or ", the roll" or ". The roll".
 */
export function ndQuestionIsOnTheBill(q: string): boolean {
  return /^on the final (?:passage of the (?:amended |reengrossed |enrolled )?bill(?:, over the Governor's veto)?|adoption of the (?:amended )?resolution)$/i.test(squash(q));
}

export interface NdVoteRef { state: 'ND'; stateName: 'North Dakota'; chamber: Chamber; assembly: number; year: number; day: number; page: number; billType: string; billNum: number }
export interface NdVoteRecord { state: 'ND'; stateName: 'North Dakota'; chamber: Chamber; session: string; page: number; bill: string; question: string; date: string; groups: Record<NdVote, string[]> }
export interface NdVoteLine extends Omit<NdVoteRecord, 'groups'> { name: string; vote: NdVote }

export function parseNorthDakotaVoteUrl(url: string): NdVoteRef | null {
  const m = ND_URL.exec(url.trim());
  if (!m) return null;
  const assembly = Number(m[1]);
  const year = Number(m[2]);
  // the Assembly meets in odd years: the 65th in 2017, the 69th in 2025
  if (year !== 2017 + 2 * (assembly - 65) || !ND_ORDINAL[assembly]) return null;
  return { state: 'ND', stateName: 'North Dakota', chamber: m[3] === 'hr' ? 'House' : 'Senate', assembly, year, day: Number(m[4]), page: Number(m[5]), billType: m[6], billNum: Number(m[7]) };
}

/** The Assembly's member list: /assembly/69-2025/regular/members/members-by-district. */
export function ndMemberListUrl(assembly: number, year: number): string {
  return `${ND_SITE}assembly/${assembly}-${year}/regular/members/members-by-district`;
}

function northDakotaDocs(r: NdVoteRef): string[] {
  return [`${ND_SITE}assembly/${r.assembly}-${r.year}/regular/journals/${r.chamber === 'House' ? 'hr' : 'sr'}-dailyjnl-${String(r.day).padStart(2, '0')}.pdf`, ndMemberListUrl(r.assembly, r.year)];
}

export interface NdMember { slug: string; chamber: Chamber; name: string }

/** The member list's members (linked /biography/<slug>, "Representative" or "Senator", the name). Null when it reads as no list. */
export function ndMembers(html: string): NdMember[] | null {
  const out: NdMember[] = [];
  for (const m of html.matchAll(/<a href="\/biography\/([a-z0-9-]+)">([\s\S]*?)<\/a>/g)) {
    const ch = /member-chamber">\s*([^<]*?)\s*</.exec(m[2])?.[1];
    const name = /member-name">\s*([^<]*?)\s*</.exec(m[2])?.[1];
    if (!ch && !name) continue; // a link that is not a member tile
    if ((ch !== 'Representative' && ch !== 'Senator') || !name) return null;
    out.push({ slug: m[1], chamber: ch === 'Senator' ? 'Senate' : 'House', name: htmlText(name) });
  }
  const tiles = (html.match(/class="strong member-name"/g) ?? []).length;
  return out.length && tiles === out.length ? out : null;
}

const ndKey = (s: string): string => fold(s).replace(/[\s']/g, '');

/** The members of the chamber a label fits: family name, then each printed given name or initial. */
function ndFits(label: string, members: NdMember[]): NdMember[] {
  const m = /^([^,]+?)(?:,\s*(.+))?$/.exec(squash(label));
  if (!m) return [];
  const family = ndKey(m[1]);
  const printed = (m[2] ?? '').replace(/\./g, '. ').split(/\s+/).filter(Boolean);
  return members.filter((x) => {
    const words = dropSuffix(fold(x.name)).split(' ');
    for (let k = 1; k <= 3 && k < words.length; k++) {
      if (ndKey(words.slice(-k).join(' ')) !== family) continue;
      const given = words.slice(0, -k);
      // a whole given name must be one of theirs; then an initial beside it may be a middle name the list leaves out
      // ("Becker, Rick C." is the list's "Rick Becker", beside "Rich S. Becker"); initials alone must each start one
      const whole = printed.filter((p) => !/^[A-Z]\.$/.test(p));
      if (whole.length) return whole.every((p) => given.includes(fold(p)));
      return printed.every((p) => given.some((g) => g[0] === p[0].toLowerCase()));
    }
    return false;
  });
}

/**
 * The members whose hyphenated family name starts with the label's family name: the journal printed "Unruh" in 2019 for
 * the member the list names "Jessica Unruh-Bell". Tried only when no member fits outright.
 */
function ndFitsHyphenated(label: string, members: NdMember[]): NdMember[] {
  const m = /^([^,]+?)(?:,\s*(.+))?$/.exec(squash(label));
  if (!m || m[2]) return [];
  const family = ndKey(m[1]);
  return members.filter((x) => {
    const last = /\s(\S+)-\S+$/.exec(x.name.replace(/,\s*(?:Jr|Sr|II|III|IV)\.?$/, ''));
    return last !== null && ndKey(last[1]) === family;
  });
}

/** Each printed label as the one member it names (full name), or as printed when none or several fit. */
export function ndMemberNames(labels: string[], members: NdMember[]): string[] {
  const fits = labels.map((l) => { const f = ndFits(l, members); return f.length ? f : ndFitsHyphenated(l, members); });
  return labels.map((l, i) => {
    let f = fits[i];
    if (f.length > 1) {
      // a member another label of the vote fits alone is not this one ("Jones" beside "Roers Jones")
      const taken = new Set(fits.flatMap((g, j) => (j !== i && g.length === 1 ? [g[0].slug] : [])));
      f = f.filter((x) => !taken.has(x.slug));
    }
    return f.length === 1 ? f[0].name : l;
  });
}

const ND_MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];

/** The vote, or why it was refused (the first check that failed). */
function readNorthDakota(bodies: string[], r: NdVoteRef): NdVoteRecord | { refused: string } {
  const fail = (refused: string): { refused: string } => ({ refused });
  if (bodies.length !== 2 || !bodies[0].startsWith(PDF_LINES_MARK + '\n')) return fail('not a journal PDF and a member list');
  const CH = r.chamber === 'House' ? 'HOUSE' : 'SENATE';
  const raw = bodies[0].split('\n').slice(1);
  if (!raw.includes(`JOURNAL OF THE ${CH}`)) return fail(`the PDF is not the journal of the ${r.chamber}`);
  if (!raw.includes(`${ND_ORDINAL[r.assembly]} Legislative Assembly`)) return fail(`the journal is not of the ${ordinal(r.assembly)} Legislative Assembly`);
  // the running heads: the day and its date on every odd page, the chamber and day on every even page
  const dates = new Set<string>();
  const lines: { page: number; text: string }[] = [];
  // The running head sets the page. Most pages also begin with a bare "Page 798" line, and some (a journal's last page)
  // do not, so that line is dropped only where the head that follows it prints the same number.
  let page = 0;
  for (const [n, l] of raw.entries()) {
    const p = /^Page (\d+)$/.exec(l);
    if (p && new RegExp(`^(?:${p[1]} JOURNAL OF THE |\\d+(?:st|nd|rd|th) DAY .* ${p[1]}$)`).test(raw[n + 1] ?? '')) continue;
    const odd = /^(\d+)(?:st|nd|rd|th) DAY [A-Z]+, ([A-Z]+) (\d{1,2}), (\d{4}) (\d+)$/.exec(l);
    if (odd) {
      if (Number(odd[1]) !== r.day || Number(odd[5]) <= page) return fail(`a running head that is not day ${r.day}, after page ${page}: ${l}`);
      page = Number(odd[5]);
      const mo = ND_MONTHS.indexOf(odd[2]);
      if (mo < 0) return fail(`a running head with no month: ${l}`);
      dates.add(`${odd[4]}-${String(mo + 1).padStart(2, '0')}-${odd[3].padStart(2, '0')}`);
      continue;
    }
    const even = /^(\d+) JOURNAL OF THE (HOUSE|SENATE) (\d+)(?:st|nd|rd|th) DAY$/.exec(l);
    if (even) {
      if (even[2] !== CH || Number(even[3]) !== r.day || Number(even[1]) <= page) return fail(`a running head that is not the ${r.chamber}'s day ${r.day}, after page ${page}: ${l}`);
      page = Number(even[1]);
      continue;
    }
    if (!page) continue; // nothing comes before the first page's number
    lines.push({ page, text: l });
  }
  if (dates.size !== 1) return fail(`the journal prints ${dates.size} dates`);
  const date = [...dates][0];
  if (Number(date.slice(0, 4)) !== r.year) return fail(`the journal is of ${date.slice(0, 4)}, not ${r.year}`);
  const bill = `${r.billType} ${r.billNum}`;
  const heading = new RegExp(`^${r.billType} ${r.billNum}: `);
  const found: NdVoteRecord[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].text !== 'ROLL CALL') continue;
    // the bill whose heading this roll call follows: the nearest heading since the last separator
    let head = -1;
    for (let k = i - 1; k >= 0 && !/^\*+$/.test(lines[k].text); k--) {
      if (/^[HS][A-Z]{1,3} \d{4}: /.test(lines[k].text)) { head = k; break; }
    }
    if (head < 0 || !heading.test(lines[head].text)) continue;
    // the question runs to the first group heading
    let j = i + 1;
    let qtext = '';
    while (j < lines.length && !/^[A-Z ]+: /.test(lines[j].text)) { qtext = qtext ? `${qtext} ${lines[j].text}` : lines[j].text; j++; }
    const qm = /^The question being (.+?)(?:, which (?:has|have) been read\b.*?)?(?:, the roll|\. The roll) +was called and there were (\d+) YEAS, (\d+) NAYS, (?:(\d+) EXCUSED, (\d+) ABSENT AND NOT VOTING|(\d+) ABSENT OR EXCUSED AND NOT VOTING)\.$/.exec(squash(qtext));
    if (!qm) continue; // not a question the reader knows; a vote on the bill must read, or it is refused below
    const q = squash(qm[1]);
    if (!ndQuestionIsOnTheBill(q)) continue;
    const want: Record<NdVote, number> = { Yea: Number(qm[2]), Nay: Number(qm[3]), 'Absent or excused': qm[6] !== undefined ? Number(qm[6]) : Number(qm[4]) + Number(qm[5]) };
    const printedCount: Record<string, number> = { YEAS: Number(qm[2]), NAYS: Number(qm[3]), ...(qm[6] !== undefined ? { 'ABSENT OR EXCUSED AND NOT VOTING': Number(qm[6]) } : { EXCUSED: Number(qm[4]), 'ABSENT AND NOT VOTING': Number(qm[5]) }) };
    const labels = Object.fromEntries(ND_VOTES.map((v) => [v, [] as string[]])) as Record<NdVote, string[]>;
    const seen = new Set<string>();
    let bad = '';
    // each group: a heading, then labels separated by "; " over lines, to the next heading or the line that is not a name:
    // the result ("Engrossed HB 1017 passed."), a separator, or a title in capitals. A name can break over a line with no
    // semicolon ("Roers" / "Jones", "Speaker" / "Bellew"); a line ending in a hyphen runs on with no space
    // ("Schreiber-" / "Beck"). The group must then hold the count the question prints for its heading.
    while (j < lines.length) {
      const h = /^([A-Z][A-Z ]*[A-Z]): (.*)$/.exec(lines[j].text);
      if (!h) break;
      const g = ND_HEADING[h[1]];
      if (!g || seen.has(h[1]) || !(h[1] in printedCount)) { bad = `a group heading the reader does not know, or one printed twice: ${h[1]}`; break; }
      seen.add(h[1]);
      let text = h[2];
      j++;
      const isName = (l: string): boolean => !/^[A-Z][A-Z ]*[A-Z]: /.test(l) && !/\b[HS][A-Z]{1,3} \d{4}\b/.test(l) && !/^\*+$/.test(l) && !/^[A-Z]{2,}[A-Z .,']*$/.test(l);
      // a line ending in a comma, a semicolon or a hyphen always runs on ("Speaker Johnson," / "D.")
      while (j < lines.length && (/[,;-]$/.test(text) || isName(lines[j].text))) {
        text = text.endsWith('-') ? text + lines[j].text : `${text} ${lines[j].text}`;
        j++;
      }
      const got = text.split(';').map(squash);
      if (got.length !== printedCount[h[1]]) { bad = `the ${h[1]} group lists ${got.length} members and the question prints ${printedCount[h[1]]}`; break; }
      labels[g].push(...got);
    }
    if (bad) return fail(bad);
    const end = lines[j]?.text ?? '';
    if (lines[j - 1].page < r.page || lines[head].page > r.page) continue; // another vote of this bill on this day
    for (const v of ND_VOTES) {
      if (labels[v].some((l) => !l)) return fail(`an empty label in the ${v} group`);
      if (labels[v].length !== want[v]) return fail(`the ${v} group lists ${labels[v].length} members and the question prints ${want[v]}`);
    }
    // the line after the last group: "Engrossed HB 1017 passed.", "HB 1326 failed.", "HCR 3021 was declared adopted ..."
    // over a veto: "The Senate overrode the Governor's veto of SB 2360, as enrolled." (2023), "... sustained ..." (2025)
    const named = [...end.matchAll(/\b([HS][A-Z]{1,3}) (\d{4})\b/g)].map((x) => `${x[1]} ${Number(x[2])}`);
    const result = /over the Governor's veto$/i.test(q) ? /\b(?:passed|failed|overrode the Governor's veto of|sustained the Governor's veto of)\b/ : /\b(?:passed|failed|adopted|lost)\b/;
    if (named.length !== 1 || named[0] !== bill || !result.test(end)) return fail(`the roll call does not end on the bill's result: ${end}`);
    const all = ND_VOTES.flatMap((v) => labels[v]);
    if (all.length > ND_SIZE[r.chamber]) return fail('more members than the chamber has');
    if (new Set(all.map(ndKey)).size !== all.length) return fail('a member is listed twice');
    found.push({ state: 'ND', stateName: 'North Dakota', chamber: r.chamber, session: `${ordinal(r.assembly)} Legislative Assembly`, page: r.page, bill,
      question: q.replace(/^on the final/, 'Final'), date, groups: labels });
  }
  if (found.length !== 1) return fail(`the journal holds ${found.length} roll calls on ${bill} that read as a vote on the bill and take in page ${r.page}`);
  const list = ndMembers(bodies[1]);
  if (!list) return fail('the member list did not read');
  const members = list.filter((m) => m.chamber === r.chamber);
  // "Speaker Bellew" is the Speaker, printed with the office; the office is dropped to name the member
  const strip = (l: string): string => (r.chamber === 'House' ? l.replace(/^Speaker\s+/, '') : l);
  const labels = ND_VOTES.flatMap((v) => found[0].groups[v].map(strip));
  const names = ndMemberNames(labels, members);
  let k = 0;
  const groups = Object.fromEntries(ND_VOTES.map((v) => [v, found[0].groups[v].map(() => names[k++])])) as Record<NdVote, string[]>;
  const keys = ND_VOTES.flatMap((v) => groups[v]).map(ndKey);
  if (new Set(keys).size !== keys.length) return fail('two members render as one name');
  return { ...found[0], groups };
}

const ND_SAID: Record<NdVote, string> = { Yea: 'voted Yea', Nay: 'voted Nay', 'Absent or excused': 'was absent or excused and did not vote' };

export function renderNorthDakotaVote(v: NdVoteRecord): string {
  return [
    `North Dakota ${v.chamber} vote of ${v.date}, journal page ${v.page} (${v.session}), ${v.bill}.`,
    `Question: ${v.question}`,
    ND_VOTES.map((k) => `${k} ${v.groups[k].length}`).join('; ') + '.',
    ...ND_VOTES.map((k) => `${k} (${v.groups[k].length}): ${v.groups[k].join('; ')}`.trim()),
  ].join('\n');
}

const ND_RENDER_HEAD = /^North Dakota (House|Senate) vote of (\d{4}-\d{2}-\d{2}), journal page (\d+) \((\d+(?:st|nd|rd|th) Legislative Assembly)\), ([HS][A-Z]{1,3} \d{4})\.$/;

function parseNorthDakotaRender(text: string, url: string): NdVoteRecord | null {
  const r = parseNorthDakotaVoteUrl(url);
  const rows = text.split('\n');
  const h = ND_RENDER_HEAD.exec(rows[0] ?? '');
  const q = /^Question: (.+)$/.exec(rows[1] ?? '');
  if (!r || !h || !q || rows.length !== 3 + ND_VOTES.length) return null;
  if (h[1] !== r.chamber || Number(h[3]) !== r.page || h[4] !== `${ordinal(r.assembly)} Legislative Assembly` || h[5] !== `${r.billType} ${r.billNum}`) return null;
  const groups = {} as Record<NdVote, string[]>;
  for (const [i, v] of ND_VOTES.entries()) {
    const m = new RegExp(`^${v} \\((\\d+)\\):(.*)$`).exec(rows[3 + i]);
    if (!m) return null;
    groups[v] = m[2].split(';').map((s) => s.trim()).filter(Boolean);
    if (groups[v].length !== Number(m[1])) return null;
  }
  if (rows[2] !== ND_VOTES.map((v) => `${v} ${groups[v].length}`).join('; ') + '.') return null;
  return { state: 'ND', stateName: 'North Dakota', chamber: r.chamber, session: h[4], page: r.page, bill: h[5], question: q[1], date: h[2], groups };
}

const ND_LINE = /^North Dakota (House|Senate) vote of (\d{4}-\d{2}-\d{2}), journal page (\d+) \((\d+(?:st|nd|rd|th) Legislative Assembly)\), ([HS][A-Z]{1,3} \d{4}) - (.+?): (.+?) (voted Yea|voted Nay|was absent or excused and did not vote)\.$/;

export function formatNorthDakotaVoteLine(l: NdVoteLine): string {
  return `North Dakota ${l.chamber} vote of ${l.date}, journal page ${l.page} (${l.session}), ${l.bill} - ${l.question}: ${l.name} ${ND_SAID[l.vote]}.`;
}

function parseNorthDakotaLine(text: string): NdVoteLine | null {
  const m = ND_LINE.exec(text.trim());
  const vote = m ? ND_VOTES.find((v) => ND_SAID[v] === m[8]) : undefined;
  if (!m || !vote) return null;
  return { state: 'ND', stateName: 'North Dakota', chamber: m[1] as Chamber, date: m[2], page: Number(m[3]), session: m[4], bill: m[5], question: m[6], name: m[7].trim(), vote };
}

function verifyNorthDakotaLine(line: string, url: string, text: string, lastName: string, fullName: string): SnippetVerdict {
  const l = parseNorthDakotaLine(line);
  const r = parseNorthDakotaRender(text, url);
  if (!l || !r) return { verdict: 'snippet_not_found' };
  if (l.page !== r.page || l.chamber !== r.chamber || l.session !== r.session || l.bill !== r.bill || l.date !== r.date) return { verdict: 'snippet_not_found' };
  if (normalizeText(l.question) !== normalizeText(r.question)) return { verdict: 'snippet_not_found' };
  if (!r.groups[l.vote].some((n) => sameLabel(n, l.name))) return { verdict: 'snippet_not_found' };
  const fits = ND_VOTES.flatMap((v) => r.groups[v]).filter((n) => fullNameLabelFits(n, lastName, fullName));
  if (fits.length !== 1 || !sameLabel(fits[0], l.name)) return { verdict: 'name_not_present' };
  return { verdict: 'verified', matchOffset: 0 };
}

function northDakotaLinesFor(url: string, text: string, lastName: string, fullName: string): string[] {
  const r = parseNorthDakotaRender(text, url);
  if (!r) return [];
  const out: string[] = [];
  for (const vote of ND_VOTES) {
    for (const name of r.groups[vote]) {
      if (fullNameLabelFits(name, lastName, fullName)) out.push(formatNorthDakotaVoteLine({ ...r, name, vote }));
    }
  }
  return out.length === 1 ? out : [];
}

/** The vote an address names, read from the day's journal and the Assembly's member list. Null when any check fails. */
export function readNorthDakotaVote(bodies: string[], url: string): NdVoteRecord | null {
  const v = explainNorthDakotaVote(bodies, url);
  return 'refused' in v ? null : v;
}

/** As readNorthDakotaVote, with the reason a vote is refused: for the fetch tool's report and the tests. */
export function explainNorthDakotaVote(bodies: string[], url: string): NdVoteRecord | { refused: string } {
  const r = parseNorthDakotaVoteUrl(url);
  if (!r) return { refused: 'not a North Dakota vote address' };
  try { return readNorthDakota(bodies, r); } catch (e) { return { refused: `the reader failed: ${e instanceof Error ? e.message : e}` }; }
}

// ── Minnesota: each chamber's daily journal, read with the Legislative Reference Library's member list ─────────────────
// Read 2026-11-19. robots.txt: www.house.mn.gov disallows /Fiscal2/ only; www.mnsenate.gov has none (404);
// www.lrl.mn.gov disallows /legdb/ltrsearch.aspx and a few others, not /legdb/results. None states a Crawl-delay.
//
// Minnesota publishes no per-vote page a reader can use: the House's own vote pages for 2017-2020 answer 500, and the
// newer /Votes/Details page says "Please see the Journal of the House for official recorded roll call votes". Every
// floor vote is printed in the chamber's daily journal, every year the same way, and the Revisor's bill status page
// (www.revisor.mn.gov/bills/93/2023/0/SF/2909/) links each action with its tally ("Third reading Passed ... vote: 34-33")
// to the journal page it is on (fetch-legislature-rollcalls.ts, INDEX.MN).
//
// The House journal is one HTML page per day, www.house.mn.gov/cco/journals/2023-24/J0425056.htm (month, day, session
// day), written by Word in windows-1252. Each page of the printed journal begins with an anchor and a banner,
// `<a name=7013></a><center><b>Journal of the House - 56th Day - Tuesday, April 25, 2023 - Top of Page 7013</b></center>`;
// a vote reads, one paragraph per line and one member per paragraph:
//
//   S. F. No. 2934, A bill for an act relating to ...
//   The bill was read for the third time, as amended, and placed upon its final passage.
//   The question was taken on the passage of the bill and the roll was called. There were 70 yeas and 60 nays as follows:
//   Those who voted in the affirmative were:
//   Acomb / Agbaje / ... / Hansen, R. / Hanson, J. / ... / Spk. Hortman
//   Those who voted in the negative were:
//   Altendorf / Anderson, P. E. / Anderson, P. H. / ...
//   The bill was passed, as amended, and its title agreed to.
//
// The Senate journal is one PDF per day, www.mnsenate.gov/journals/2023-2024/20230414049.pdf (date, session day; a
// special session's file ends "_ss1"), read as cells (pdfCellsBody: the names stand in a grid of five columns, and a
// name can be two words, "Oumou Verbeten"). Odd pages carry the head "49TH DAY]  FRIDAY, APRIL 14, 2023  5105", even
// pages "5106  JOURNAL OF THE SENATE  [49TH DAY". A vote reads:
//
//   S.F. No. 2909 was read the third time, as amended, and placed on its final passage.
//   The question was taken on the passage of the bill, as amended.
//   The roll was called, and there were yeas 34 and nays 33, as follows:
//   Those who voted in the affirmative were:
//   Boldon  Frentz  Kupec  Mohamed  Putnam ...
//   Pursuant to Rule 40, Senator Kunesh cast the affirmative vote on behalf of the following Senators:   (2020-2023)
//   Dibble, Dziedzic, Fateh, Hawj, Pha, Port, Putnam, and Rest.
//   Those who voted in the negative were:
//   ...
//   So the bill, as amended, was passed and its title was agreed to.
//
// Neither journal names a member who did not vote, so the render holds Yea and Nay only and an absent member has no
// finding (as Ohio). The address names the vote after a #, the printed journal page and the bill:
// .../J0425056.htm#Page7013-SF2934 and .../20230414049.pdf#Page5105-SF2909.
//
// Both journals print a family name, with initials when two members share it ("Hansen, R.", "Anderson, P. E.", "Lee, K."),
// and the Speaker with the office ("Spk. Hortman"). The reader names each member from the Legislative Reference Library's
// list of everyone who sat in that chamber in that Legislature (www.lrl.mn.gov/legdb/results?search=session&gender=all
// &sess=93&body=house: "Anderson, Paul H.", "Pelowski, Jr., Gene P.", each with an LRL id). A label is the one member
// whose family name is the label's and whose given names hold its initials; a member whose list name lacks a middle
// name may still fit a printed second initial, but a member whose list name fits every initial is taken first. When
// several fit, a member another label of the vote fits alone is taken out. A label no member fits, or several, is kept
// as printed and gives no line. MN_LABEL_ALIASES names the few members the journal prints by a legal name the list
// does not give (the alias names an LRL id, and holds only if that id is on the list).
//
// A vote is read only when the question is the passage or repassage of the bill (mnQuestionIsOnTheBill), the bill read
// is the address's bill, the address's page lies between the reading and the last name, each group lists the count the
// tally prints, every page head is this chamber's and this day's, and the line after the last group is the bill's result.
//
//   Minnesota Senate vote of 2023-04-14, journal page 5105 (93rd Legislature), SF 2909.
//   Question: Passage of the bill
//   Yea 34; Nay 33.
//   Yea (34): Liz Boldon; …
//   Minnesota Senate vote of 2023-04-14, journal page 5105 (93rd Legislature), SF 2909 - Passage of the bill: Liz Boldon voted Yea.

export const MN_VOTES = ['Yea', 'Nay'] as const;
export type MnVote = (typeof MN_VOTES)[number];
/** robots.txt states no Crawl-delay on any of the three hosts (2026-11-19): one request a second is ours. */
const MN_GAP_MS = 1_000;
const MN_SIZE: Record<Chamber, number> = { House: 134, Senate: 67 };
const MN_HOUSE_URL = /^https:\/\/www\.house\.mn\.gov\/cco\/journals\/(20\d{2})-(\d{2})\/J(\d{2})(\d{2})(\d{3})\.htm#Page([1-9]\d{0,4})-([HS]F)([1-9]\d{0,4})$/;
const MN_SENATE_URL = /^https:\/\/www\.mnsenate\.gov\/journals\/(20\d{2})-(20\d{2})\/(20\d{2})(\d{2})(\d{2})(\d{1,3})(?:_ss([1-9]))?\.pdf#Page([1-9]\d{0,4})-([HS]F)([1-9]\d{0,4})$/;
const MN_LEGISLATURE_WORD = ['NINETIETH', 'NINETY-FIRST', 'NINETY-SECOND', 'NINETY-THIRD', 'NINETY-FOURTH', 'NINETY-FIFTH'];
const MN_ORDINAL_WORD = ['FIRST', 'SECOND', 'THIRD', 'FOURTH', 'FIFTH', 'SIXTH', 'SEVENTH', 'EIGHTH', 'NINTH', 'TENTH'];
const MN_MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];

/**
 * Members the journal prints by a legal name the LRL list does not give, keyed "<Legislature>|<chamber>|<label>", each
 * naming an LRL id. Checked by hand against the member's LRL record, which gives the legal name.
 */
export const MN_LABEL_ALIASES: Readonly<Record<string, number>> = {
  // LRL 15466: "Former Name: Kunesh-Podein"; LRL 15494: "Former Name: Neu". The 91st House list prints their present
  // names, "Kunesh, Mary K." and "Neu Brindley, Anne E"; the 2020 journal prints the former ones (HF 8, HF 9)
  '91|House|Kunesh-Podein': 15466,
  '91|House|Neu': 15494,
  // LRL 15409: "Former Name: O'Neill"; the list prints her present name, "Rarick, Marion"
  '90|House|O\'Neill': 15409,
  '91|House|O\'Neill': 15409,
  '92|House|O\'Neill': 15409,
  '93|House|O\'Neill': 15409,
  // LRL 15576: "Her name is Kaozouapa Elizabeth Lee, but she goes by Liz"; the list prints "Lee, Liz"
  '93|House|Lee, K.': 15576,
  '94|House|Lee, K.': 15576,
};

/**
 * Is a Minnesota journal question a vote on the bill? The passage of the bill (as amended, or of a Senate or House file
 * in the other chamber), its repassage after a conference committee or the other chamber's amendments, and passage
 * over the Governor's veto. A vote on an amendment, a motion, a point of order, or concurrence alone is not (runner,
 * 2026-11-16). The question is the journal's words after "The question was taken on the".
 */
export function mnQuestionIsOnTheBill(q: string): boolean {
  return /^(?:re)?passage of the bill(?:, as amended(?: by (?:the )?(?:Conference(?: Committee)?|the (?:House|Senate)))?)?$/i.test(squash(q))
    || /^Shall (?:H|S)\. ?F\. No\. \d+ (?:be repassed|pass|be passed),? the objections of the Governor notwithstanding\?$/i.test(squash(q));
}

export interface MnVoteRef { state: 'MN'; stateName: 'Minnesota'; chamber: Chamber; legislature: number; file: string; page: number; billType: string; billNum: number; special: number }
export interface MnVoteRecord { state: 'MN'; stateName: 'Minnesota'; chamber: Chamber; session: string; page: number; bill: string; question: string; date: string; groups: Record<MnVote, string[]> }
export interface MnVoteLine extends Omit<MnVoteRecord, 'groups'> { name: string; vote: MnVote }

export function parseMinnesotaVoteUrl(url: string): MnVoteRef | null {
  const u = url.trim();
  const h = MN_HOUSE_URL.exec(u);
  if (h) {
    const y = Number(h[1]);
    if (y % 2 !== 1 || y < 2017 || Number(h[2]) !== (y + 1) % 100) return null;
    return { state: 'MN', stateName: 'Minnesota', chamber: 'House', legislature: 90 + (y - 2017) / 2, file: `${h[1]}-${h[2]}/J${h[3]}${h[4]}${h[5]}`,
      page: Number(h[6]), billType: h[7], billNum: Number(h[8]), special: 0 };
  }
  const s = MN_SENATE_URL.exec(u);
  if (s) {
    const y = Number(s[1]);
    const fy = Number(s[3]);
    if (y % 2 !== 1 || y < 2017 || Number(s[2]) !== y + 1 || (fy !== y && fy !== y + 1)) return null;
    return { state: 'MN', stateName: 'Minnesota', chamber: 'Senate', legislature: 90 + (y - 2017) / 2, file: `${s[1]}-${s[2]}/${s[3]}${s[4]}${s[5]}${s[6]}${s[7] ? `_ss${s[7]}` : ''}`,
      page: Number(s[8]), billType: s[9], billNum: Number(s[10]), special: s[7] ? Number(s[7]) : 0 };
  }
  return null;
}

/** The LRL list of everyone who sat in that chamber in that Legislature. */
export function mnMemberListUrl(legislature: number, chamber: Chamber): string {
  return `https://www.lrl.mn.gov/legdb/results?search=session&gender=all&sess=${legislature}&body=${chamber === 'House' ? 'house' : 'senate'}`;
}

function minnesotaDocs(r: MnVoteRef): string[] {
  const doc = r.chamber === 'House' ? `https://www.house.mn.gov/cco/journals/${r.file}.htm` : `https://www.mnsenate.gov/journals/${r.file}.pdf`;
  return [doc, mnMemberListUrl(r.legislature, r.chamber)];
}

/** given: the list's given names in order; known: the names the member is also known by ("Patti, Pat"). */
export interface MnMember { id: number; family: string; given: string[]; known: string[]; name: string }

/**
 * The LRL list's members: "Anderson, Paul H.", "Pelowski, Jr., Gene P.", "Quam, II, Duane", each with its LRL id and the
 * names it is also known by (` - "Patti, Pat"`). Null unless the list says it is this Legislature's and this chamber's and
 * holds the number of records it says it matched.
 */
export function mnMembers(html: string, legislature: number, chamber: Chamber): MnMember[] | null {
  const head = /(\d+) records? matched session search for:\s*<b>\s*(?:<br\s*\/?>)?\s*Session = (\d+)(?:st|nd|rd|th) \(\d{4}-\d{4}\)\s*<br\s*\/?>\s*Body = (House|Senate)\s*<\/b>/.exec(html);
  if (!head || Number(head[2]) !== legislature || head[3] !== chamber) return null;
  const out: MnMember[] = [];
  for (const m of html.matchAll(/href="fulldetail\.aspx\?ID=(\d+)">([^<]*)<\/a>\s*<span id="[^"]*Label_othername">([^<]*)<\/span>/g)) {
    const parts = htmlText(m[2]).split(',').map((p) => p.trim()).filter(Boolean);
    const family = parts[0];
    const rest = parts.slice(1).filter((p) => !/^(?:Jr|Sr|II|III|IV)\.?$/i.test(p));
    const suffix = parts.slice(1).find((p) => /^(?:Jr|Sr|II|III|IV)\.?$/i.test(p));
    if (!family || rest.length !== 1) return null;
    const own = rest[0].split(/\s+/);
    const other = htmlText(m[3].replace(/&#34;/g, '"')).replace(/^-\s*/, '').replace(/"/g, '').split(',').map((x) => x.trim()).filter(Boolean);
    out.push({ id: Number(m[1]), family, given: own, known: other, name: `${rest[0]} ${family}${suffix ? ` ${suffix}` : ''}` });
  }
  return out.length && out.length === Number(head[1]) ? out : null;
}

const mnKey = (s: string): string => fold(s).replace(/[\s']/g, '');

/** The members a label fits: [strict, lenient]. Strict: every printed initial starts the given name in its place. */
function mnFits(label: string, members: MnMember[]): [MnMember[], MnMember[]] {
  const m = /^([^,]+?)(?:,\s*(.+))?$/.exec(squash(label));
  if (!m) return [[], []];
  const fam = mnKey(m[1]);
  const printed = (m[2] ?? '').replace(/\./g, '. ').split(/\s+/).filter(Boolean).map((p) => fold(p));
  const same = members.filter((x) => mnKey(x.family) === fam);
  if (!printed.length) return [same, same];
  // the first initial may start the first given name or a name the member is also known by; each later one starts the
  // given name in its place (strict), or there is no given name in its place on the list (lenient)
  const firstFits = (x: MnMember, p: string): boolean => [x.given[0], ...x.known].some((g) => g && fold(g)[0] === p[0]);
  const laterFits = (x: MnMember, p: string, i: number, lenient: boolean): boolean =>
    x.given[i] === undefined ? lenient : fold(x.given[i])[0] === p[0];
  const strict = same.filter((x) => printed.every((p, i) => (i === 0 ? firstFits(x, p) : laterFits(x, p, i, false))));
  const lenient = same.filter((x) => printed.every((p, i) => (i === 0 ? firstFits(x, p) : laterFits(x, p, i, true))));
  return [strict, lenient];
}

/** Each printed label as the one member it names (full name), or as printed when none or several fit. */
export function mnMemberNames(labels: string[], members: MnMember[], aliasKey?: (label: string) => number | undefined): string[] {
  const fits = labels.map((l) => {
    const alias = aliasKey?.(l);
    if (alias !== undefined) return members.filter((x) => x.id === alias);
    const [strict, lenient] = mnFits(l, members);
    if (strict.length === 1) return strict;
    return lenient;
  });
  return labels.map((l, i) => {
    let f = fits[i];
    if (f.length > 1) {
      const taken = new Set(fits.flatMap((g, j) => (j !== i && g.length === 1 ? [g[0].id] : [])));
      f = f.filter((x) => !taken.has(x.id));
    }
    return f.length === 1 ? f[0].name : l;
  });
}

const mnOrdinalLegislature = (n: number): string => `${ordinal(n)} Legislature`;

/** The House journal's text as lines, each with the printed page it is on; and the dates and days its page banners print. */
function mnHouseLines(html: string): { lines: { page: number; text: string }[]; dates: Set<string>; days: Set<number>; bad?: string } {
  // 2026 writes "<a name = 6145>" and "Journal Of the House -  63rd -Thursday, April 23, 2026 - Top of Page 6145" (J0423063)
  const BANNER = /<a\s+name\s*=\s*"?(\d+)"?\s*>\s*<\/a>\s*<center>\s*<b>\s*Journal of the House\s+-\s+(\d+)(?:st|nd|rd|th)(?:\s+Day)?\s*-\s*[A-Za-z]+,\s+([A-Za-z]+)\s+(\d{1,2}),\s+(\d{4})\s+-\s+Top of Page\s+(\d+)\s*<\/b>\s*<\/center>/gi;
  const dates = new Set<string>();
  const days = new Set<number>();
  let bad: string | undefined;
  // Word wraps the source inside a paragraph: a line break in the source is a space, and only the markup ends a line
  const marked = html.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/\r?\n/g, ' ').replace(BANNER, (_m, anchor: string, day: string, mon: string, dd: string, yyyy: string, page: string) => {
    if (anchor !== page) bad ??= `a page banner whose anchor ${anchor} is not its page ${page}`;
    const mo = MN_MONTHS.indexOf(mon.toUpperCase());
    if (mo < 0) bad ??= `a page banner with no month: ${mon}`;
    dates.add(`${yyyy}-${String(mo + 1).padStart(2, '0')}-${dd.padStart(2, '0')}`);
    days.add(Number(day));
    return `\n@@PAGE ${page}@@\n`;
  });
  const text = marked.replace(/<\/p>|<br[^>]*>|<\/div>|<\/h\d>|<\/center>/gi, '\n').replace(/<[^>]+>/g, '');
  const lines: { page: number; text: string }[] = [];
  let page = 0;
  for (const raw of text.split('\n')) {
    const p = /^@@PAGE (\d+)@@$/.exec(raw.trim());
    if (p) {
      if (Number(p[1]) <= page) bad ??= `page ${p[1]} after page ${page}`;
      page = Number(p[1]);
      continue;
    }
    const t = squash(htmlText(raw).replace(/\u00a0/g, ' '));
    if (!t || !page) continue;
    lines.push({ page, text: t });
  }
  return { lines, dates, days, bad };
}

const MN_NAME = /^(?:Spk\.\s+)?[\p{L}][\p{L}'’ -]*[\p{L}](?:,\s*(?:[\p{L}]\.\s?){1,3})?$/u;

/** The vote, or why it was refused (the first check that failed). */
function readMinnesotaHouse(bodies: string[], r: MnVoteRef): MnVoteRecord | { refused: string } {
  const fail = (refused: string): { refused: string } => ({ refused });
  const { lines, dates, days, bad } = mnHouseLines(bodies[0]);
  if (bad) return fail(bad);
  if (!lines.length) return fail('the page is not a House journal: no page banner');
  if (dates.size !== 1 || days.size !== 1) return fail(`the journal's page banners print ${dates.size} dates and ${days.size} days`);
  const date = [...dates][0];
  const day = [...days][0];
  if (Number(r.file.slice(-3)) !== day || r.file.slice(-7, -3) !== date.slice(5, 7) + date.slice(8, 10)) return fail(`the journal is day ${day} of ${date}, not the file ${r.file}`);
  const y = Number(date.slice(0, 4));
  if (y !== 2017 + 2 * (r.legislature - 90) && y !== 2018 + 2 * (r.legislature - 90)) return fail(`the journal is of ${y}, not of the ${mnOrdinalLegislature(r.legislature)}`);
  // the day's heading names the session: "STATE OF MINNESOTA / NINETY-THIRD SESSION - 2023", or "FOURTH SPECIAL SESSION -
  // 2020" (a special session's days share the biennium's folder and number their days from one)
  const sh = lines.slice(0, 12).map((l) => /^([A-Z-]+)(?: (SPECIAL))? SESSION - (\d{4})$/.exec(l.text)).find(Boolean);
  if (!sh || Number(sh[3]) !== y) return fail('the journal does not open with its session heading');
  let special = 0;
  if (sh[2]) {
    special = MN_ORDINAL_WORD.indexOf(sh[1]) + 1;
    if (!special) return fail(`a special session the reader cannot number: ${sh[1]}`);
  } else if (sh[1] !== MN_LEGISLATURE_WORD[r.legislature - 90]) return fail(`the journal is of the ${sh[1]} session, not the ${mnOrdinalLegislature(r.legislature)}`);
  const bill = `${r.billType} ${r.billNum}`;
  const billDots = `${r.billType[0]}. F. No. ${r.billNum}`;
  const found: MnVoteRecord[] = [];
  for (let i = 0; i < lines.length; i++) {
    const qm = /^The (?:question was taken on the|vote was taken on the question) (.+?),? and the roll was called\.\s*There were (\d+) yeas and (\d+) nays as follows:$/.exec(lines[i].text);
    if (!qm) continue;
    const q = squash(qm[1].replace(/^"|"$/g, '').replace(/^question "/, ''));
    if (!mnQuestionIsOnTheBill(q)) continue;
    // the bill: the nearest paragraph before this roll call that opens with a bill number, with a third reading between
    let head = -1;
    let read = -1;
    for (let k = i - 1; k >= 0; k--) {
      if (read < 0 && /\bwas read for the third time\b/.test(lines[k].text)) read = k;
      if (/^[HS]\. F\. No\. \d+\b/.test(lines[k].text)) { head = k; break; }
    }
    if (head < 0 || read < 0) continue;
    if (!lines[head].text.startsWith(billDots) || /^\d/.test(lines[head].text.slice(billDots.length))) continue;
    const want: Record<MnVote, number> = { Yea: Number(qm[2]), Nay: Number(qm[3]) };
    const groups: Record<MnVote, string[]> = { Yea: [], Nay: [] };
    let j = i + 1;
    let badGroup = '';
    for (const [v, heading] of [['Yea', 'Those who voted in the affirmative were:'], ['Nay', 'Those who voted in the negative were:']] as const) {
      if (lines[j]?.text !== heading) { if (want[v] === 0) continue; badGroup = `no "${heading}" after the ${v === 'Yea' ? 'question' : 'yeas'}`; break; }
      j++;
      while (j < lines.length && MN_NAME.test(lines[j].text) && !/^(?:The|So) /.test(lines[j].text)) { groups[v].push(lines[j].text); j++; }
    }
    if (badGroup) return fail(badGroup);
    const end = lines[j]?.text ?? '';
    if (lines[j - 1].page < r.page || lines[read].page > r.page) continue; // another vote of this bill on this day
    for (const v of MN_VOTES) if (groups[v].length !== want[v]) return fail(`the ${v} group lists ${groups[v].length} members and the tally prints ${want[v]}`);
    if (!/^The bill was (?:not )?(?:re)?passed\b|^The bill, as amended[^,]*, was (?:not )?(?:re)?passed\b|^So the bill\b|^(?:H|S)\. F\. No\. \d+, as amended[^,]*, was (?:not )?(?:re)?passed\b|^The bill was (?:not )?passed, the objections\b/.test(end)) return fail(`the roll call does not end on the bill's result: ${end}`);
    const all = MN_VOTES.flatMap((v) => groups[v]);
    if (all.length > MN_SIZE.House) return fail('more members than the chamber has');
    if (new Set(all.map(mnKey)).size !== all.length) return fail('a member is listed twice');
    found.push({ state: 'MN', stateName: 'Minnesota', chamber: 'House', session: mnSession({ ...r, special }), page: r.page, bill, question: q.charAt(0).toUpperCase() + q.slice(1), date, groups });
  }
  if (found.length !== 1) return fail(`the journal holds ${found.length} roll calls on ${bill} that read as a vote on the bill and take in page ${r.page}`);
  return found[0];
}

const mnSession = (r: Pick<MnVoteRef, 'legislature' | 'special'>): string => `${mnOrdinalLegislature(r.legislature)}${r.special ? `, ${MN_ORDINAL_WORD[r.special - 1].charAt(0)}${MN_ORDINAL_WORD[r.special - 1].slice(1).toLowerCase()} Special Session` : ''}`;

/** The vote, or why it was refused (the first check that failed). */
function readMinnesotaSenate(bodies: string[], r: MnVoteRef): MnVoteRecord | { refused: string } {
  const fail = (refused: string): { refused: string } => ({ refused });
  if (!bodies[0].startsWith(PDF_CELLS_MARK + '\n')) return fail('not a journal PDF read as cells');
  const raw = bodies[0].split('\n').slice(1).map((l) => l.replace(/\u200b/g, '').split('\t').map(squash).filter(Boolean)).filter((c) => c.length);
  if (!raw.some((c) => /^\d+ JOURNAL OF THE SENATE \[\d+(?:ST|ND|RD|TH) DAY$/.test(c.join(' ')) || c.join(' ') === 'JOURNAL OF THE SENATE')) return fail('the PDF is not the journal of the Senate');
  const dates = new Set<string>();
  const days = new Set<string>();
  const lines: { page: number; cells: string[]; text: string }[] = [];
  let page = 0;
  for (const c of raw) {
    const t = c.join(' ');
    const odd = /^(\d+)(?:ST|ND|RD|TH) DAY\] [A-Z]+, ([A-Z]+) (\d{1,2}), (\d{4}) (\d+)$/.exec(t);
    const even = /^(\d+) JOURNAL OF THE SENATE \[(\d+)(?:ST|ND|RD|TH) DAY$/.exec(t);
    if (odd) {
      const mo = MN_MONTHS.indexOf(odd[2]);
      if (mo < 0 || Number(odd[5]) <= page) return fail(`a running head out of order: ${t}`);
      dates.add(`${odd[4]}-${String(mo + 1).padStart(2, '0')}-${odd[3].padStart(2, '0')}`);
      days.add(odd[1]);
      page = Number(odd[5]);
      continue;
    }
    if (even) {
      if (Number(even[1]) <= page) return fail(`a running head out of order: ${t}`);
      days.add(even[2]);
      page = Number(even[1]);
      continue;
    }
    if (!page) continue; // the first page's masthead
    lines.push({ page, cells: c, text: t });
  }
  if (dates.size !== 1 || days.size !== 1) return fail(`the journal's running heads print ${dates.size} dates and ${days.size} days`);
  const date = [...dates][0];
  const file = r.file.split('/')[1];
  if (!file.startsWith(date.replace(/-/g, '')) || Number(file.slice(8).replace(/_ss\d$/, '')) !== Number([...days][0])) return fail(`the journal is day ${[...days][0]} of ${date}, not the file ${file}`);
  const bill = `${r.billType} ${r.billNum}`;
  const found: MnVoteRecord[] = [];
  for (let i = 0; i < lines.length; i++) {
    const tm = /^The roll was called, and there were yeas (\d+) and nays (\d+), as follows:$/.exec(lines[i].text);
    if (!tm) continue;
    // the reading and the question: the lines since the one that opens with a bill read the third time, at most eight back
    let start = -1;
    for (let k = i - 1; k >= Math.max(0, i - 8); k--) if (/^[HS]\.F\. No\. \d+ was read the third time\b/.test(lines[k].text)) { start = k; break; }
    if (start < 0) continue;
    // "read the third time, as amended, and placed" (2023) or "read the third time and placed" (2026, HF 4075)
    // a call of the Senate between the reading and the question is set aside (2026 SF 4067, page 9706)
    const prose = lines.slice(start, i).map((l) => l.text).join(' ')
      .replace(/ CALL OF THE SENATE Senator [\p{L}'’. -]+ imposed a call of the Senate for the balance of the proceedings on [HS]\.F\. No\. \d+\. The Sergeant at Arms was instructed to bring in the absent members\.(?= )/u, '');
    const pm = /^([HS])\.F\. No\. (\d+) was read the third time[^.]*?,? and placed on its (?:final passage|repassage)(?:, the objections of the Governor notwithstanding)?\. The question was taken on the (.+?)\.?$/.exec(prose)
      ?? /^([HS])\.F\. No\. (\d+) was read the third time[^.]*?\. The question being, "?(Shall .+?\?)"?$/.exec(prose);
    if (!pm) continue;
    const q = squash(pm[3]);
    if (!mnQuestionIsOnTheBill(q)) continue;
    if (`${pm[1]}F ${Number(pm[2])}` !== bill) continue;
    const want: Record<MnVote, number> = { Yea: Number(tm[1]), Nay: Number(tm[2]) };
    const groups: Record<MnVote, string[]> = { Yea: [], Nay: [] };
    let j = i + 1;
    let badGroup = '';
    for (const [v, heading] of [['Yea', 'Those who voted in the affirmative were:'], ['Nay', 'Those who voted in the negative were:']] as const) {
      if (lines[j]?.text !== heading) { if (want[v] === 0) continue; badGroup = `no "${heading}" after the ${v === 'Yea' ? 'tally' : 'yeas'}`; break; }
      j++;
      while (j < lines.length) {
        const l = lines[j];
        // a vote cast on behalf of members (Rule 40, 2020-2023): the sentence, then the names it lists, ending with "."
        if (/^Pursuant to Rule 40\b/.test(l.text)) {
          j++;
          while (j < lines.length && !/\.$/.test(lines[j - 1].text) && lines[j].cells.length === 1) j++;
          continue;
        }
        if (!l.cells.every((c) => MN_NAME.test(c)) || /^(?:Those|So|The) /.test(l.text)) break;
        groups[v].push(...l.cells);
        j++;
      }
    }
    if (badGroup) return fail(badGroup);
    const end = lines[j]?.text ?? '';
    if (lines[j - 1].page < r.page || lines[start].page > r.page) continue; // another vote of this bill on this day
    for (const v of MN_VOTES) if (groups[v].length !== want[v]) return fail(`the ${v} group lists ${groups[v].length} members and the tally prints ${want[v]}`);
    if (!/^So the bill\b.*\b(?:passed|repassed|failed|lost)\b/.test(end)) return fail(`the roll call does not end on the bill's result: ${end}`);
    const all = MN_VOTES.flatMap((v) => groups[v]);
    if (all.length > MN_SIZE.Senate) return fail('more members than the chamber has');
    if (new Set(all.map(mnKey)).size !== all.length) return fail('a member is listed twice');
    found.push({ state: 'MN', stateName: 'Minnesota', chamber: 'Senate', session: mnSession(r), page: r.page, bill, question: q.charAt(0).toUpperCase() + q.slice(1), date, groups });
  }
  if (found.length !== 1) return fail(`the journal holds ${found.length} roll calls on ${bill} that read as a vote on the bill and take in page ${r.page}`);
  return found[0];
}

function readMinnesota(bodies: string[], r: MnVoteRef): MnVoteRecord | { refused: string } {
  if (bodies.length !== 2) return { refused: 'not a journal and a member list' };
  const v = r.chamber === 'House' ? readMinnesotaHouse(bodies, r) : readMinnesotaSenate(bodies, r);
  if ('refused' in v) return v;
  const members = mnMembers(bodies[1], r.legislature, r.chamber);
  if (!members) return { refused: 'the member list did not read' };
  const strip = (l: string): string => l.replace(/^Spk\.\s+/, '');
  const labels = MN_VOTES.flatMap((k) => v.groups[k].map(strip));
  const names = mnMemberNames(labels, members, (l) => MN_LABEL_ALIASES[`${r.legislature}|${r.chamber}|${l}`]);
  let k = 0;
  const groups = Object.fromEntries(MN_VOTES.map((x) => [x, v.groups[x].map(() => names[k++])])) as Record<MnVote, string[]>;
  const keys = MN_VOTES.flatMap((x) => groups[x]).map(mnKey);
  if (new Set(keys).size !== keys.length) return { refused: 'two members render as one name' };
  return { ...v, groups };
}

const MN_SAID: Record<MnVote, string> = { Yea: 'voted Yea', Nay: 'voted Nay' };

export function renderMinnesotaVote(v: MnVoteRecord): string {
  return [
    `Minnesota ${v.chamber} vote of ${v.date}, journal page ${v.page} (${v.session}), ${v.bill}.`,
    `Question: ${v.question}`,
    MN_VOTES.map((k) => `${k} ${v.groups[k].length}`).join('; ') + '.',
    ...MN_VOTES.map((k) => `${k} (${v.groups[k].length}): ${v.groups[k].join('; ')}`.trim()),
  ].join('\n');
}

const MN_RENDER_HEAD = /^Minnesota (House|Senate) vote of (\d{4}-\d{2}-\d{2}), journal page (\d+) \((\d+(?:st|nd|rd|th) Legislature(?:, [A-Z][a-z]+ Special Session)?)\), ([HS]F \d+)\.$/;

function parseMinnesotaRender(text: string, url: string): MnVoteRecord | null {
  const r = parseMinnesotaVoteUrl(url);
  const rows = text.split('\n');
  const h = MN_RENDER_HEAD.exec(rows[0] ?? '');
  const q = /^Question: (.+)$/.exec(rows[1] ?? '');
  if (!r || !h || !q || rows.length !== 3 + MN_VOTES.length) return null;
  // a House address does not say whether the day was a special session's (the journal does): either label of its Legislature
  const sessionOk = r.chamber === 'House' ? h[4] === mnSession(r) || h[4].startsWith(`${mnSession(r)}, `) : h[4] === mnSession(r);
  if (h[1] !== r.chamber || Number(h[3]) !== r.page || !sessionOk || h[5] !== `${r.billType} ${r.billNum}`) return null;
  const groups = {} as Record<MnVote, string[]>;
  for (const [i, v] of MN_VOTES.entries()) {
    const m = new RegExp(`^${v} \\((\\d+)\\):(.*)$`).exec(rows[3 + i]);
    if (!m) return null;
    groups[v] = m[2].split(';').map((s) => s.trim()).filter(Boolean);
    if (groups[v].length !== Number(m[1])) return null;
  }
  if (rows[2] !== MN_VOTES.map((v) => `${v} ${groups[v].length}`).join('; ') + '.') return null;
  return { state: 'MN', stateName: 'Minnesota', chamber: r.chamber, session: h[4], page: r.page, bill: h[5], question: q[1], date: h[2], groups };
}

const MN_LINE = /^Minnesota (House|Senate) vote of (\d{4}-\d{2}-\d{2}), journal page (\d+) \((\d+(?:st|nd|rd|th) Legislature(?:, [A-Z][a-z]+ Special Session)?)\), ([HS]F \d+) - (.+?): (.+?) (voted Yea|voted Nay)\.$/;

export function formatMinnesotaVoteLine(l: MnVoteLine): string {
  return `Minnesota ${l.chamber} vote of ${l.date}, journal page ${l.page} (${l.session}), ${l.bill} - ${l.question}: ${l.name} ${MN_SAID[l.vote]}.`;
}

function parseMinnesotaLine(text: string): MnVoteLine | null {
  const m = MN_LINE.exec(text.trim());
  const vote = m ? MN_VOTES.find((v) => MN_SAID[v] === m[8]) : undefined;
  if (!m || !vote) return null;
  return { state: 'MN', stateName: 'Minnesota', chamber: m[1] as Chamber, date: m[2], page: Number(m[3]), session: m[4], bill: m[5], question: m[6], name: m[7].trim(), vote };
}

function verifyMinnesotaLine(line: string, url: string, text: string, lastName: string, fullName: string): SnippetVerdict {
  const l = parseMinnesotaLine(line);
  const r = parseMinnesotaRender(text, url);
  if (!l || !r) return { verdict: 'snippet_not_found' };
  if (l.page !== r.page || l.chamber !== r.chamber || l.session !== r.session || l.bill !== r.bill || l.date !== r.date) return { verdict: 'snippet_not_found' };
  if (normalizeText(l.question) !== normalizeText(r.question)) return { verdict: 'snippet_not_found' };
  if (!r.groups[l.vote].some((n) => sameLabel(n, l.name))) return { verdict: 'snippet_not_found' };
  const fits = MN_VOTES.flatMap((v) => r.groups[v]).filter((n) => fullNameLabelFits(n, lastName, fullName));
  if (fits.length !== 1 || !sameLabel(fits[0], l.name)) return { verdict: 'name_not_present' };
  return { verdict: 'verified', matchOffset: 0 };
}

function minnesotaLinesFor(url: string, text: string, lastName: string, fullName: string): string[] {
  const r = parseMinnesotaRender(text, url);
  if (!r) return [];
  const out: string[] = [];
  for (const vote of MN_VOTES) {
    for (const name of r.groups[vote]) {
      if (fullNameLabelFits(name, lastName, fullName)) out.push(formatMinnesotaVoteLine({ ...r, name, vote }));
    }
  }
  return out.length === 1 ? out : [];
}

/** The vote an address names, read from the day's journal and the LRL member list. Null when any check fails. */
export function readMinnesotaVote(bodies: string[], url: string): MnVoteRecord | null {
  const v = explainMinnesotaVote(bodies, url);
  return 'refused' in v ? null : v;
}

/** As readMinnesotaVote, with the reason a vote is refused: for the fetch tool's report and the tests. */
export function explainMinnesotaVote(bodies: string[], url: string): MnVoteRecord | { refused: string } {
  const r = parseMinnesotaVoteUrl(url);
  if (!r) return { refused: 'not a Minnesota vote address' };
  try { return readMinnesota(bodies, r); } catch (e) { return { refused: `the reader failed: ${e instanceof Error ? e.message : e}` }; }
}

// ── Nevada: NELIS, three fragments per vote (the members, the bill's vote list, the bill's page) ──────────────────────────
// www.leg.state.nv.us (robots.txt read 2026-11-19: disallows */Reports/* and a few other paths, never /App/NELIS/; no
// Crawl-delay). NELIS holds every session from 2011. The Open States rows carry 2017's votes on the old /Session/79th2017/
// Reports/ pages (moved to an archive host, 404, and a path robots.txt disallows) and hold no roll call for 2019 or 2021.
// A bill's Votes tab (/Bill/FillSelectedBillTab?selectedTab=Votes&billKey=12727) links its vote list,
// /Bill/GetBillVotes?billKey=12727&voteTypeId=3 ("Final Passage", the only kind it has shown, 2017-2025): one block per
// roll call, headed by the chamber and the version voted on ("Senate (1st Reprint)"), with the result ("Passed: Yes" or
// "Passed: No"), the day ("Thursday, May 22, 2025") and the count of each kind (All, Yea, Nay, Excused, Not Voting, Absent),
// each linking the vote's member list, /Bill/GetBillVoteMembers?voteKey=12948&voteResultPanel=All. That fragment prints
// each member as "Anderson, Natha (Yea )", family name first and given name in full, and is the page a person can read.
// It names no bill and no chamber, so the address carries the bill's key as a parameter the site ignores, and the bill
// after a #:
//   https://www.leg.state.nv.us/App/NELIS/REL/83rd2025/Bill/GetBillVoteMembers?voteKey=12948&voteResultPanel=All&billKey=12727#SB404
// The reader reads that fragment, the bill's vote list (the vote must be in it exactly once) and the bill's page
// (/Bill/12727/Overview, whose heading must be the bill and whose session label must be the address's session). A bill
// voted twice in one chamber on one version (a vote that failed for want of two thirds, then passed on reconsideration)
// is two roll calls with two keys; both are votes on the bill.
//
//   Nevada Senate vote 12636 (83rd2025), SB 404, 2025-04-22.
//   Question: Final Passage (1st Reprint) - Passed
//   Yea 21; Nay 0; Excused 0; Not voting 0; Absent 0.
//   Yea (21): Edgar Flores; …
//   Nevada Senate vote 12636 (83rd2025), SB 404 - Final Passage (1st Reprint) - Passed (2025-04-22): Edgar Flores voted Yea.
//
// A vote is read only when every kind lists the count the vote list prints for it, All is their sum and not more than the
// chamber's seats, every member row says the same kind in its class and its text, and no member is listed twice. The
// Assembly is "House" inside the record and "Assembly" in the render and the line.

export const NV_VOTES = ['Yea', 'Nay', 'Excused', 'Not voting', 'Absent'] as const;
export type NvVote = (typeof NV_VOTES)[number];
const NV_SITE = 'https://www.leg.state.nv.us/App/NELIS/REL/';
/** robots.txt states no Crawl-delay (2026-11-19): one request a second is ours. */
const NV_GAP_MS = 1_000;
const NV_SIZE: Record<Chamber, number> = { House: 42, Senate: 21 };
/** Open States' session identifier -> the NELIS session folder. */
export const NV_SESSIONS: Readonly<Record<string, string>> = {
  '79': '79th2017', '80': '80th2019', '2020Special31': '31st2020Special', '2020Special32': '32nd2020Special', '81': '81st2021',
  '2021Special33': '33rd2021Special', '82': '82nd2023', '2023Special34': '34th2023Special', '2023Special35': '35th2023Special',
  '83': '83rd2025', '2025Special36': '36th2025Special', '84': '84th2027',
};
const NV_URL = /^https:\/\/www\.leg\.state\.nv\.us\/App\/NELIS\/REL\/(\d{2}(?:st|nd|rd|th)20\d{2}(?:Special)?)\/Bill\/GetBillVoteMembers\?voteKey=([1-9]\d{0,6})&voteResultPanel=All&billKey=([1-9]\d{0,6})#((?:A|S)(?:B|R|JR|CR))([1-9]\d{0,3})$/;
/** Each kind as the vote list's panel names it, and as a member row's class and text print it. */
const NV_KIND: Record<NvVote, { panel: string; cls: string[]; text: string }> = {
  Yea: { panel: 'Yea', cls: ['yea'], text: 'Yea' },
  Nay: { panel: 'Nay', cls: ['nay'], text: 'Nay' },
  Excused: { panel: 'Excused', cls: ['excused'], text: 'Excused' },
  'Not voting': { panel: 'NotVoting', cls: ['notvoting', 'not-voting'], text: 'Not Voting' },
  Absent: { panel: 'Absent', cls: ['absent'], text: 'Absent' },
};
const NV_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export interface NvVoteRef { state: 'NV'; stateName: 'Nevada'; session: string; voteKey: number; billKey: number; bill: string }
export interface NvVoteRecord { state: 'NV'; stateName: 'Nevada'; chamber: Chamber; session: string; voteKey: number; bill: string; question: string; date: string; groups: Record<NvVote, string[]> }
export interface NvVoteLine extends Omit<NvVoteRecord, 'groups'> { name: string; vote: NvVote }

export function parseNevadaVoteUrl(url: string): NvVoteRef | null {
  const m = NV_URL.exec(url.trim());
  if (!m) return null;
  return { state: 'NV', stateName: 'Nevada', session: m[1], voteKey: Number(m[2]), billKey: Number(m[3]), bill: `${m[4]} ${m[5]}` };
}

/** The address of one vote's member list, as cited. */
export function nevadaVoteUrl(session: string, voteKey: number, billKey: number, bill: string): string {
  return `${NV_SITE}${session}/Bill/GetBillVoteMembers?voteKey=${voteKey}&voteResultPanel=All&billKey=${billKey}#${bill.replace(/\s+/g, '').toUpperCase()}`;
}

export function nevadaVoteListUrl(session: string, billKey: number): string {
  return `${NV_SITE}${session}/Bill/GetBillVotes?billKey=${billKey}&voteTypeId=3`;
}

export function nevadaBillPageUrl(session: string, billKey: number): string {
  return `${NV_SITE}${session}/Bill/${billKey}/Overview`;
}

function nevadaDocs(r: NvVoteRef): string[] {
  return [nevadaVoteUrl(r.session, r.voteKey, r.billKey, r.bill).replace(/#.*$/, ''), nevadaVoteListUrl(r.session, r.billKey), nevadaBillPageUrl(r.session, r.billKey)];
}

/** One roll call of a bill's vote list (GetBillVotes). */
export interface NvListedVote { voteKey: number; chamber: Chamber; version: string; passed: boolean; date: string; counts: Record<NvVote | 'All' | 'Vacant', number> }

/** Every roll call a bill's vote list prints, in order. Throws on a block it cannot read: nothing is guessed. */
export function nvVoteList(html: string): NvListedVote[] {
  const out: NvListedVote[] = [];
  const starts = [...html.matchAll(/<div id="billVoteTitleForVoteKey (\d+)" class="vote-revision">/g)];
  if ((html.match(/billVoteTitleForVoteKey/g) ?? []).length !== starts.length) throw new Error('a vote block the reader cannot read');
  for (const [i, s] of starts.entries()) {
    const voteKey = Number(s[1]);
    const before = html.slice(0, s.index!);
    const h = /<h2 class="h4">([^<]*)<\/h2>\s*$/.exec(before);
    const head = h ? /^(Assembly|Senate) \((As Introduced|\d{1,2}(?:st|nd|rd|th) Reprint)\)$/.exec(squash(h[1])) : null;
    if (!head) throw new Error(`vote ${voteKey} has no chamber heading`);
    const block = html.slice(s.index!, starts[i + 1]?.index ?? html.length);
    const res = [...block.matchAll(/<span>\s*Passed\s*<\/span>\s*<span>\s*(Yes|No)\b[^<]*<\/span>/g)];
    const day = [...block.matchAll(/Date\s*<span>\s*(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), ([A-Z][a-z]+) (\d{1,2}), (\d{4})\s*<\/span>/g)];
    if (res.length !== 1 || day.length !== 1) throw new Error(`vote ${voteKey} prints no one result and day`);
    const month = NV_MONTHS.indexOf(day[0][1]) + 1;
    if (!month) throw new Error(`vote ${voteKey}: a month the reader does not know: ${day[0][1]}`);
    const counts = { Vacant: 0 } as Record<NvVote | 'All' | 'Vacant', number>;
    // a seat empty on the day has its own panel, Vacant, from 2019 (80th 2019 SB 6556: All 42, Yea 40, Excused 1, Vacant 1)
    const panels = [...block.matchAll(/voteResultPanel=([A-Za-z]+)"[^>]*>\s*[A-Za-z ]+:\s*(\d+)\s*<\/a>/g)];
    const vacantPanels = panels.filter((p) => p[1] === 'Vacant').length;
    for (const p of panels) {
      if (p[1] === 'Vacant') { counts.Vacant = Number(p[2]); continue; }
      const kind = p[1] === 'All' ? 'All' : NV_VOTES.find((v) => NV_KIND[v].panel === p[1]);
      if (!kind) throw new Error(`vote ${voteKey}: a kind of vote the reader does not know: ${p[1]}`);
      if (kind in counts) throw new Error(`vote ${voteKey}: the count of ${p[1]} is printed twice`);
      counts[kind] = Number(p[2]);
    }
    if ((block.match(/voteResultPanel=/g) ?? []).length !== panels.length || vacantPanels > 1 || panels.length !== 1 + NV_VOTES.length + vacantPanels) throw new Error(`vote ${voteKey} prints no full tally`);
    for (const p of panels) if (!block.includes(`voteKey=${voteKey}&amp;voteResultPanel=${p[1]}`)) throw new Error(`vote ${voteKey} links another vote's members`);
    out.push({ voteKey, chamber: head[1] === 'Assembly' ? 'House' : 'Senate', version: head[2], passed: res[0][1] === 'Yes',
      date: `${day[0][3]}-${String(month).padStart(2, '0')}-${day[0][2].padStart(2, '0')}`, counts });
  }
  return out;
}

/** "Anderson, Natha" -> "Natha Anderson"; "Cruz-Crawford, Michelee \"Shelly\"" -> "Michelee \"Shelly\" Cruz-Crawford". Null with no comma. */
export function nvMemberName(label: string): string | null {
  const m = /^([^,]+),\s*(\S.*)$/.exec(squash(label));
  return m ? `${m[2].trim()} ${m[1].trim()}` : null;
}

/** The ordinal and kind a session folder names: "83rd2025" -> 83rd (2025) Session; "31st2020Special" -> 31st (2020) Special Session. */
function nvSessionLabelFits(label: string, session: string): boolean {
  const s = /^(\d{2}(?:st|nd|rd|th))(20\d{2})(Special)?$/.exec(session);
  const l = /^(\d{2}(?:st|nd|rd|th)) \((20\d{2})\) (Special )?Session$/.exec(squash(label));
  return !!s && !!l && s[1] === l[1] && !!s[3] === !!l[3];
}

/** The vote, or why it was refused (the first check that failed). */
function readNevada(bodies: string[], r: NvVoteRef): NvVoteRecord | { refused: string } {
  const fail = (refused: string): { refused: string } => ({ refused });
  if (bodies.length !== 3) return fail('not a member list, a vote list and a bill page');
  const [membersHtml, listHtml, pageHtml] = bodies;
  const h1 = [...pageHtml.matchAll(/<h1>\s*([^<]*?)\s*<\/h1>/g)];
  if (h1.length !== 1 || squash(h1[0][1]).replace(/\s+/g, '').toUpperCase() !== r.bill.replace(/\s+/g, '')) return fail(`the bill page is for ${h1.map((x) => squash(x[1])).join(', ') || 'no bill'}, not ${r.bill}`);
  const label = [...pageHtml.matchAll(/class="[^"]*\bsession-year\b[^"]*">\s*([^<]*?)\s*<\/div>/g)];
  if (label.length !== 1 || !nvSessionLabelFits(label[0][1], r.session)) return fail(`the bill page is not of the ${r.session} session`);
  let listed: NvListedVote[];
  try { listed = nvVoteList(listHtml); } catch (e) { return fail(`the vote list did not read: ${e instanceof Error ? e.message : e}`); }
  const hit = listed.filter((v) => v.voteKey === r.voteKey);
  if (hit.length !== 1) return fail(`the bill's vote list holds vote ${r.voteKey} ${hit.length} times`);
  const v = hit[0];
  const rows = [...membersHtml.matchAll(/<div class="vote-([a-z-]+) vote pl-1">\s*<i class="fas fa-[a-z-]+" aria-hidden="true"><\/i>\s*([^<(]+?)\s*\(\s*([A-Za-z ]+?)\s*\)\s*<\/div>/g)];
  // an empty seat is a row of its own with no icon: "District No. 17 (Vacant)"
  const vacant = [...membersHtml.matchAll(/<div class="vote-vacant vote pl-1">\s*District No\. \d{1,2}\s*\(Vacant\)\s*<\/div>/g)].length;
  if ((membersHtml.match(/<div class="vote-/g) ?? []).length !== rows.length + vacant) return fail('a member row the reader cannot read');
  if (vacant !== v.counts.Vacant) return fail(`${vacant} vacant seats listed and the vote list prints ${v.counts.Vacant}`);
  const labels = Object.fromEntries(NV_VOTES.map((k) => [k, [] as string[]])) as Record<NvVote, string[]>;
  for (const row of rows) {
    const kind = NV_VOTES.find((k) => NV_KIND[k].cls.includes(row[1]));
    if (!kind) return fail(`a kind of vote the reader does not know: ${row[1]}`);
    if (squash(row[3]) !== NV_KIND[kind].text) return fail(`a member row that disagrees with itself: ${squash(row[2])}`);
    const name = nvMemberName(htmlText(row[2]));
    if (!name) return fail(`a member label with no given name: ${squash(row[2])}`);
    labels[kind].push(name);
  }
  for (const k of NV_VOTES) if (labels[k].length !== v.counts[k]) return fail(`the ${k} group lists ${labels[k].length} members and the vote list prints ${v.counts[k]}`);
  const all = NV_VOTES.flatMap((k) => labels[k]);
  if (all.length + vacant !== v.counts.All) return fail(`${all.length} members and ${vacant} vacant seats listed and All prints ${v.counts.All}`);
  if (all.length + vacant > NV_SIZE[v.chamber]) return fail('more members than the chamber has');
  if (new Set(all.map((n) => fold(n))).size !== all.length) return fail('a member is listed twice');
  const question = `Final Passage (${v.version}) - ${v.passed ? 'Passed' : 'Failed'}`;
  return { state: 'NV', stateName: 'Nevada', chamber: v.chamber, session: r.session, voteKey: r.voteKey, bill: r.bill, question, date: v.date, groups: labels };
}

const NV_SAID: Record<NvVote, string> = { Yea: 'voted Yea', Nay: 'voted Nay', Excused: 'was excused', 'Not voting': 'did not vote', Absent: 'was absent' };
const nvChamber = (c: Chamber): string => (c === 'House' ? 'Assembly' : 'Senate');

export function renderNevadaVote(v: NvVoteRecord): string {
  return [
    `Nevada ${nvChamber(v.chamber)} vote ${v.voteKey} (${v.session}), ${v.bill}, ${v.date}.`,
    `Question: ${v.question}`,
    NV_VOTES.map((k) => `${k} ${v.groups[k].length}`).join('; ') + '.',
    ...NV_VOTES.map((k) => `${k} (${v.groups[k].length}): ${v.groups[k].join('; ')}`.trim()),
  ].join('\n');
}

const NV_RENDER_HEAD = /^Nevada (Assembly|Senate) vote (\d+) \((\d{2}(?:st|nd|rd|th)20\d{2}(?:Special)?)\), ([A-Z]{2,3} \d{1,4}), (\d{4}-\d{2}-\d{2})\.$/;

function parseNevadaRender(text: string, url: string): NvVoteRecord | null {
  const r = parseNevadaVoteUrl(url);
  const rows = text.split('\n');
  const h = NV_RENDER_HEAD.exec(rows[0] ?? '');
  const q = /^Question: (.+)$/.exec(rows[1] ?? '');
  if (!r || !h || !q || rows.length !== 3 + NV_VOTES.length) return null;
  if (Number(h[2]) !== r.voteKey || h[3] !== r.session || h[4] !== r.bill) return null;
  const groups = {} as Record<NvVote, string[]>;
  for (const [i, v] of NV_VOTES.entries()) {
    const m = new RegExp(`^${v} \\((\\d+)\\):(.*)$`).exec(rows[3 + i]);
    if (!m) return null;
    groups[v] = m[2].split(';').map((s) => s.trim()).filter(Boolean);
    if (groups[v].length !== Number(m[1])) return null;
  }
  if (rows[2] !== NV_VOTES.map((v) => `${v} ${groups[v].length}`).join('; ') + '.') return null;
  return { state: 'NV', stateName: 'Nevada', chamber: h[1] === 'Assembly' ? 'House' : 'Senate', session: r.session, voteKey: r.voteKey, bill: r.bill, date: h[5], question: q[1], groups };
}

const NV_LINE = /^Nevada (Assembly|Senate) vote (\d+) \((\d{2}(?:st|nd|rd|th)20\d{2}(?:Special)?)\), ([A-Z]{2,3} \d{1,4}) - (.+) \((\d{4}-\d{2}-\d{2})\): (.+?) (voted Yea|voted Nay|was excused|did not vote|was absent)\.$/;

export function formatNevadaVoteLine(l: NvVoteLine): string {
  return `Nevada ${nvChamber(l.chamber)} vote ${l.voteKey} (${l.session}), ${l.bill} - ${l.question} (${l.date}): ${l.name} ${NV_SAID[l.vote]}.`;
}

function parseNevadaLine(text: string): NvVoteLine | null {
  const m = NV_LINE.exec(text.trim());
  const vote = m ? NV_VOTES.find((v) => NV_SAID[v] === m[8]) : undefined;
  if (!m || !vote) return null;
  return { state: 'NV', stateName: 'Nevada', chamber: m[1] === 'Assembly' ? 'House' : 'Senate', voteKey: Number(m[2]), session: m[3], bill: m[4], question: m[5], date: m[6], name: m[7].trim(), vote };
}

function verifyNevadaLine(line: string, url: string, text: string, lastName: string, fullName: string): SnippetVerdict {
  const l = parseNevadaLine(line);
  const r = parseNevadaRender(text, url);
  if (!l || !r) return { verdict: 'snippet_not_found' };
  if (l.voteKey !== r.voteKey || l.chamber !== r.chamber || l.session !== r.session || l.bill !== r.bill || l.date !== r.date) return { verdict: 'snippet_not_found' };
  if (normalizeText(l.question) !== normalizeText(r.question)) return { verdict: 'snippet_not_found' };
  if (!r.groups[l.vote].some((n) => sameLabel(n, l.name))) return { verdict: 'snippet_not_found' };
  const fits = NV_VOTES.flatMap((v) => r.groups[v]).filter((n) => fullNameLabelFits(n, lastName, fullName));
  if (fits.length !== 1 || !sameLabel(fits[0], l.name)) return { verdict: 'name_not_present' };
  return { verdict: 'verified', matchOffset: 0 };
}

function nevadaLinesFor(url: string, text: string, lastName: string, fullName: string): string[] {
  const r = parseNevadaRender(text, url);
  if (!r) return [];
  const out: string[] = [];
  for (const vote of NV_VOTES) {
    for (const name of r.groups[vote]) {
      if (fullNameLabelFits(name, lastName, fullName)) out.push(formatNevadaVoteLine({ ...r, name, vote }));
    }
  }
  return out.length === 1 ? out : [];
}

/** The vote an address names, read from its member list, the bill's vote list and the bill's page. Null when any check fails. */
export function readNevadaVote(bodies: string[], url: string): NvVoteRecord | null {
  const v = explainNevadaVote(bodies, url);
  return 'refused' in v ? null : v;
}

/** As readNevadaVote, with the reason a vote is refused: for the fetch tool's report and the tests. */
export function explainNevadaVote(bodies: string[], url: string): NvVoteRecord | { refused: string } {
  const r = parseNevadaVoteUrl(url);
  if (!r) return { refused: 'not a Nevada vote address' };
  try { return readNevada(bodies, r); } catch (e) { return { refused: `the reader failed: ${e instanceof Error ? e.message : e}` }; }
}

// ── Oregon: the legislature's Open Data Service, cited on the vote's own OLIS page ──────────────────────────────────────
// Read 2026-11-20. olis.oregonlegislature.gov and api.oregonlegislature.gov have no robots.txt (404). The Legislature
// publishes an Open Data Service (OData, no key) and its Acceptable Use Agreement asks a client to use it and "forego
// regular scraping" of the website (www.oregonlegislature.gov/citizen_engagement/Documents/OLODataAcceptableUseAgreement.pdf),
// so the vote is READ from the service and CITED on the page a person opens, the vote's member list on OLIS:
//   https://olis.oregonlegislature.gov/liz/2025R1/Measures/MeasureVotes?id=624489#HB3041
// That page prints each member of the chamber by the label the record uses ("Levy B", "Speaker Fahey") with the vote, and
// names no bill: the bill is named after a #. The id is the bill history action's (MeasureHistoryId). The Open States rows
// point at the bill's Overview page, which holds every vote of the bill, so they cannot be cited as one vote.
//
// The reader reads four records of the service:
//   MeasureVotes?$filter=MeasureHistoryId eq 624489   one row per member: Vote (Aye, Nay, Excused, Excused for Business,
//                                                     Absent), VoteName ("Rep Isadore"), the chamber, session and bill
//   MeasureHistoryActions?$filter=MeasureHistoryId eq 624489   the action ("Third reading. Carried by McLain. Passed."),
//                                                     its day, and VoteText, the tally as the journal prints it, with
//                                                     every member who did not vote Aye named:
//                                                     "Ayes, 35; Nays, 19--Boice, ...; Excused, 6--Evans, ..."
//   Legislators?$filter=SessionKey eq '2025R1'        each member of the session by LegislatorCode ("Rep Isadore"), the
//                                                     same code VoteName carries, with first and last name
//   Legislators?$filter=SessionKey eq '2024S1'        the same for the session before, for a member who left during
//                                                     this one (OR_SESSION_ORDER)
// The list gives a member's name of today in every session ("Sheri Schouten" in 2017, when she voted as Sheri Malstrom;
// "Courtney Neron Misslin" in 2023), so a line names the member as the roster does.
// A vote is read only when the action is a vote on the bill (orQuestionIsOnTheBill), every row is of that action's bill,
// session and chamber, each kind lists exactly the count VoteText prints for it, the members VoteText names under a kind
// are exactly the members listed under it, the total is not more than the chamber's seats, and no member is listed
// twice. A member is named by the one legislator of that session and chamber whose code is the row's VoteName, else of
// the session before when no member of this session carries the code; a code neither list holds is kept as printed and
// gives no line. The render prints no party (the legislator record has one;
// it is never read):
//
//   Oregon House vote 624489 (2025R1), HB 3041, 2025-02-25.
//   Question: Third reading. Carried by McLain. Passed.
//   Aye 35; Nay 19; Excused 6; Excused for business 0; Absent 0.
//   Aye (35): Tom Andersen; …
//   Oregon House vote 624489 (2025R1), HB 3041 - Third reading. Carried by McLain. Passed. (2025-02-25): Tom Andersen voted Aye.

export const OR_VOTES = ['Aye', 'Nay', 'Excused', 'Excused for business', 'Absent'] as const;
export type OrVote = (typeof OR_VOTES)[number];
/** The kind as a MeasureVotes row prints it, and as VoteText heads its group. */
const OR_KIND: Record<OrVote, { row: string; text: RegExp }> = {
  Aye: { row: 'Aye', text: /^Ayes?$/i },
  Nay: { row: 'Nay', text: /^Nays?$/i },
  Excused: { row: 'Excused', text: /^Excused$/i },
  'Excused for business': { row: 'Excused for Business', text: /^Excused for Business of the (?:House|Senate)$/i },
  Absent: { row: 'Absent', text: /^Absent$/i },
};
export const OR_DATA = 'https://api.oregonlegislature.gov/odata/ODataService.svc/';
const OR_SITE = 'https://olis.oregonlegislature.gov/liz/';
/** No robots.txt and no rate in the use agreement (2026-11-20): one request a second is ours. */
const OR_GAP_MS = 1_000;
const OR_SIZE: Record<Chamber, number> = { House: 60, Senate: 30 };
const OR_PREFIX = '(?:HB|SB|HJR|SJR|HCR|SCR|HJM|SJM|HM|SM|HR|SR|HJ|SJ)';
const OR_URL = new RegExp(`^https://olis\\.oregonlegislature\\.gov/liz/(20\\d{2}[RS]\\d)/Measures/MeasureVotes\\?id=([1-9]\\d{0,8})#(${OR_PREFIX})([1-9]\\d{0,4})$`);
/** Open States' session identifier -> the Legislature's SessionKey. */
export const OR_SESSIONS: Readonly<Record<string, string>> = {
  '2017 Regular Session': '2017R1', '2018 Regular Session': '2018R1', '2018 Special Session': '2018S1', '2019 Regular Session': '2019R1',
  '2020 Regular Session': '2020R1', '2020S1': '2020S1', '2020S2': '2020S2', '2020S3': '2020S3', '2021 Regular Session': '2021R1',
  '2021S1': '2021S1', '2021S2': '2021S2', '2022R1': '2022R1', '2023R1': '2023R1', '2024R1': '2024R1', '2024S1': '2024S1',
  '2025R1': '2025R1', '2025S1': '2025S1', '2026R1': '2026R1',
};

export interface OrVoteRef { state: 'OR'; stateName: 'Oregon'; session: string; historyId: number; prefix: string; number: number; bill: string }
export interface OrVoteRecord { state: 'OR'; stateName: 'Oregon'; chamber: Chamber; session: string; historyId: number; bill: string; question: string; date: string; groups: Record<OrVote, string[]>; codes: Record<OrVote, string[]> }
export interface OrVoteLine extends Omit<OrVoteRecord, 'groups' | 'codes'> { name: string; vote: OrVote }

export function parseOregonVoteUrl(url: string): OrVoteRef | null {
  const m = OR_URL.exec(url.trim());
  if (!m) return null;
  return { state: 'OR', stateName: 'Oregon', session: m[1], historyId: Number(m[2]), prefix: m[3], number: Number(m[4]), bill: `${m[3]} ${Number(m[4])}` };
}

/** The address a vote is cited on: its member list on OLIS, the bill after a #. */
export function oregonVoteUrl(session: string, historyId: number, prefix: string, number: number): string {
  return `${OR_SITE}${session}/Measures/MeasureVotes?id=${historyId}#${prefix.toUpperCase()}${number}`;
}

const orQuery = (set: string, filter: string): string => `${OR_DATA}${set}?$filter=${encodeURIComponent(filter).replace(/%27/g, "'")}&$format=json`;
/** Every history action of one bill (the fetch tool's index). */
export function oregonBillActionsUrl(session: string, prefix: string, number: number): string {
  return orQuery('MeasureHistoryActions', `SessionKey eq '${session}' and MeasurePrefix eq '${prefix}' and MeasureNumber eq ${number}`);
}

/**
 * Every regular and special SessionKey from 2013, in order (the dump starts in 2017; the store holds 2015 SB 941). A
 * session's legislator list holds the members seated at its end, so a member who left during it (died, resigned, was
 * expelled, moved to the other chamber) is not on it: such a code is looked up in the session before's list (2019R1
 * "Sen Winters", 2021R1 "Rep Nearman", 2019R1 "Rep Boles", who sits in the Senate list).
 */
export const OR_SESSION_ORDER: readonly string[] = ['2013R1', '2013S1', '2013S2', '2014R1', '2015R1', '2016R1', '2017R1', '2018R1', '2018S1', '2019R1', '2020R1', '2020S1', '2020S2', '2020S3',
  '2021R1', '2021S1', '2021S2', '2022R1', '2023R1', '2024R1', '2024S1', '2025R1', '2025S1', '2026R1'];

function oregonDocs(r: OrVoteRef): string[] | null {
  const i = OR_SESSION_ORDER.indexOf(r.session);
  if (i < 1) return null;
  return [
    orQuery('MeasureVotes', `MeasureHistoryId eq ${r.historyId}`),
    orQuery('MeasureHistoryActions', `MeasureHistoryId eq ${r.historyId}`),
    orQuery('Legislators', `SessionKey eq '${r.session}'`),
    orQuery('Legislators', `SessionKey eq '${OR_SESSION_ORDER[i - 1]}'`),
  ];
}

/**
 * Is an Oregon history action a vote on the bill? Third reading (passed, failed, adopted), concurring in the other
 * chamber's amendments and repassing, repassing after a conference committee's report, and a veto override. Every other
 * recorded vote (a motion to rerefer, to substitute the minority report, to reconsider, to suspend the rules) is not.
 */
export function orQuestionIsOnTheBill(q: string): boolean {
  // "Rules suspended. Third reading. ... Passed." is one vote (2023 HB 2005); the suspension is not voted apart
  const s = squash(q).toLowerCase().replace(/^rules suspended\.\s*/, '');
  // a bare result is the vote on the third reading the row before it reads (2026 HB 4145: "Third reading. Carried by
  // McDonald." with no tally, then "Passed." with the tally)
  if (/^(?:passed|failed)\.?$/.test(s)) return true;
  if (/\b(?:motion|reconsider|rerefer|re-refer|minority report|suspend|lay on the table|tabled?)\b/.test(s)) return false;
  return /^third reading\b.*\b(?:passed|failed|adopted|failed to pass)\.?$/.test(s)
    || /\bconcurred in (?:house|senate) amendments and repassed\b/.test(s)
    || /\b(?:adopted conference committee report|conference committee report adopted)\b.*\brepassed\b/.test(s)
    || /^repassed\b/.test(s)
    || /\bveto\b.*\boverrid/.test(s);
}

/** "Rep Levy B", "Speaker Fahey", "Levy B" -> "levy b": the label without its office, for comparing VoteText with the rows. */
// 2017 prints the Speaker's row "Rep Speaker Kotek" and the tally "Speaker Kotek": every office word goes
const orLabel = (s: string): string => fold(squash(s).replace(/^(?:(?:Rep|Sen|Representative|Senator|Speaker|President)\.?\s+)+/i, ''));

/** VoteText as [kind, count, named labels or null]. Throws on a group it cannot read. */
export function orTally(voteText: string): Map<OrVote, { n: number; named: string[] | null }> {
  const out = new Map<OrVote, { n: number; named: string[] | null }>();
  const t = squash(voteText).replace(/\.$/, '');
  for (const part of t.split(/;\s*/)) {
    const m = /^([A-Za-z][A-Za-z ]*?),\s*(\d+)(?:\s*--\s*(.+))?$/.exec(part.trim());
    if (!m) throw new Error(`a tally group the reader cannot read: ${part}`);
    const kind = OR_VOTES.find((k) => OR_KIND[k].text.test(m[1].trim()));
    if (!kind) throw new Error(`a kind of vote the reader does not know: ${m[1]}`);
    if (out.has(kind)) throw new Error(`the count of ${kind} is printed twice`);
    const named = m[3] ? m[3].split(/,\s*/).map((x) => x.trim()).filter(Boolean) : null;
    if (named && named.length !== Number(m[2])) throw new Error(`${kind} prints ${m[2]} and names ${named.length}`);
    out.set(kind, { n: Number(m[2]), named });
  }
  return out;
}

type OData = { 'odata.nextLink'?: unknown; value?: unknown };
function orRows(body: string, what: string): Record<string, unknown>[] {
  const j = JSON.parse(body) as OData;
  if (!j || !Array.isArray(j.value)) throw new Error(`${what} is not a list`);
  if (j['odata.nextLink']) throw new Error(`${what} runs past one page`);
  return j.value as Record<string, unknown>[];
}
const orStr = (v: unknown): string => (typeof v === 'string' ? squash(v) : '');

/** The vote, or why it was refused (the first check that failed). */
function readOregon(bodies: string[], r: OrVoteRef): OrVoteRecord | { refused: string } {
  const fail = (refused: string): { refused: string } => ({ refused });
  if (bodies.length !== 4) return fail('not a vote, its history action and two sessions\' legislators');
  const before = OR_SESSION_ORDER[OR_SESSION_ORDER.indexOf(r.session) - 1];
  if (!before) return fail(`a session the reader does not know: ${r.session}`);
  const votes = orRows(bodies[0], 'the vote');
  const actions = orRows(bodies[1], 'the history action');
  const legs = orRows(bodies[2], 'the legislator list');
  const legsBefore = orRows(bodies[3], 'the session before\'s legislator list');
  if (actions.length !== 1) return fail(`the history holds action ${r.historyId} ${actions.length} times`);
  const a = actions[0];
  const ofBill = (x: Record<string, unknown>): boolean => x.MeasureHistoryId === r.historyId && x.SessionKey === r.session && x.MeasurePrefix === r.prefix && x.MeasureNumber === r.number;
  if (!ofBill(a)) return fail(`action ${r.historyId} is not of ${r.bill} in ${r.session}`);
  const ch = a.Chamber === 'H' ? 'House' : a.Chamber === 'S' ? 'Senate' : null;
  if (!ch) return fail('the action names no chamber');
  const day = /^(\d{4}-\d{2}-\d{2})T/.exec(orStr(a.ActionDate));
  if (!day) return fail('the action has no day');
  const question = orStr(a.ActionText);
  if (!orQuestionIsOnTheBill(question)) return fail(`the question is not a vote on the bill: ${question}`);
  if (!orStr(a.VoteText)) return fail('the action prints no tally');
  const tally = orTally(orStr(a.VoteText));
  const codes = Object.fromEntries(OR_VOTES.map((k) => [k, [] as string[]])) as Record<OrVote, string[]>;
  for (const v of votes) {
    if (!ofBill(v) || v.Chamber !== a.Chamber) return fail(`a vote row of another bill, session or chamber: ${orStr(v.VoteName)}`);
    if (orStr(v.ActionDate) !== orStr(a.ActionDate)) return fail(`a vote row of another time: ${orStr(v.VoteName)}`);
    const kind = OR_VOTES.find((k) => OR_KIND[k].row === orStr(v.Vote));
    if (!kind) return fail(`a kind of vote the reader does not know: ${orStr(v.Vote)}`);
    const code = orStr(v.VoteName);
    if (!code) return fail('a vote row names no member');
    codes[kind].push(code);
  }
  for (const k of OR_VOTES) {
    const t = tally.get(k) ?? { n: 0, named: null };
    if (codes[k].length !== t.n) return fail(`the ${k} group lists ${codes[k].length} members and the tally prints ${t.n}`);
    if (t.named) {
      const listed = codes[k].map(orLabel).sort().join('|');
      if (t.named.map(orLabel).sort().join('|') !== listed) return fail(`the ${k} members the tally names are not the members listed`);
    } else if (k !== 'Aye' && t.n > 0) return fail(`the tally names no ${k} member`);
  }
  // a group of 0 is left out (2025 SB 473: "Ayes, 29; Excused, 1--Woods."), but a vote always prints Ayes or Nays
  if (!tally.has('Aye') && !tally.has('Nay')) return fail('the tally prints no Ayes and no Nays');
  const all = OR_VOTES.flatMap((k) => codes[k]);
  if (all.length > OR_SIZE[ch]) return fail('more members than the chamber has');
  if (new Set(all.map(orLabel)).size !== all.length) return fail('a member is listed twice');
  const index = (list: Record<string, unknown>[], session: string): Map<string, string[]> | null => {
    const m = new Map<string, string[]>();
    for (const l of list) {
      if (l.SessionKey !== session) return null;
      const code = fold(orStr(l.LegislatorCode));
      const name = `${orStr(l.FirstName)} ${orStr(l.LastName)}`.trim();
      // keyed by chamber and code: "Rep Boles" is a House code even when its holder sits in the Senate list
      if (code && name) m.set(`${orStr(l.Chamber)}|${code}`, [...(m.get(`${orStr(l.Chamber)}|${code}`) ?? []), name]);
    }
    return m;
  };
  const now = index(legs, r.session);
  const prev = index(legsBefore, before);
  if (!now || !prev) return fail('a legislator list is of another session');
  if (![...now.keys()].some((k) => k.startsWith(`${orStr(a.Chamber)}|`))) return fail('the legislator list holds no member of the chamber');
  const anyChamber = (m: Map<string, string[]>, code: string): boolean => [...m.keys()].some((k) => k.endsWith(`|${fold(code)}`));
  const nameOf = (code: string): string => {
    const n = now.get(`${orStr(a.Chamber)}|${fold(code)}`) ?? [];
    if (n.length) return n.length === 1 ? n[0] : code;
    // not seated at the session's end: the session before, only when no member of this session carries the code at all
    if (anyChamber(now, code)) return code;
    const p = prev.get(`${orStr(a.Chamber)}|${fold(code)}`) ?? [];
    return p.length === 1 ? p[0] : code;
  };
  const groups = Object.fromEntries(OR_VOTES.map((k) => [k, codes[k].map(nameOf)])) as Record<OrVote, string[]>;
  const names = OR_VOTES.flatMap((k) => groups[k]).map(fold);
  if (new Set(names).size !== names.length) return fail('two members render as one name');
  return { state: 'OR', stateName: 'Oregon', chamber: ch, session: r.session, historyId: r.historyId, bill: r.bill, question, date: day[1], groups, codes };
}

const OR_SAID: Record<OrVote, string> = { Aye: 'voted Aye', Nay: 'voted Nay', Excused: 'was excused', 'Excused for business': 'was excused for legislative business', Absent: 'was absent' };

export function renderOregonVote(v: OrVoteRecord): string {
  return [
    `Oregon ${v.chamber} vote ${v.historyId} (${v.session}), ${v.bill}, ${v.date}.`,
    `Question: ${v.question}`,
    OR_VOTES.map((k) => `${k} ${v.groups[k].length}`).join('; ') + '.',
    ...OR_VOTES.map((k) => `${k} (${v.groups[k].length}): ${v.groups[k].join('; ')}`.trim()),
  ].join('\n');
}

const OR_RENDER_HEAD = /^Oregon (House|Senate) vote (\d+) \((20\d{2}[RS]\d)\), ([A-Z]{2,3} \d{1,5}), (\d{4}-\d{2}-\d{2})\.$/;

function parseOregonRender(text: string, url: string): Omit<OrVoteRecord, 'codes'> | null {
  const r = parseOregonVoteUrl(url);
  const rows = text.split('\n');
  const h = OR_RENDER_HEAD.exec(rows[0] ?? '');
  const q = /^Question: (.+)$/.exec(rows[1] ?? '');
  if (!r || !h || !q || rows.length !== 3 + OR_VOTES.length) return null;
  if (Number(h[2]) !== r.historyId || h[3] !== r.session || h[4] !== r.bill) return null;
  const groups = {} as Record<OrVote, string[]>;
  for (const [i, v] of OR_VOTES.entries()) {
    const m = /^([A-Za-z ]+) \((\d+)\):(.*)$/.exec(rows[3 + i]);
    if (!m || m[1] !== v) return null;
    groups[v] = m[3].split(';').map((s) => s.trim()).filter(Boolean);
    if (groups[v].length !== Number(m[2])) return null;
  }
  if (rows[2] !== OR_VOTES.map((v) => `${v} ${groups[v].length}`).join('; ') + '.') return null;
  return { state: 'OR', stateName: 'Oregon', chamber: h[1] as Chamber, session: r.session, historyId: r.historyId, bill: r.bill, date: h[5], question: q[1], groups };
}

const OR_LINE = /^Oregon (House|Senate) vote (\d+) \((20\d{2}[RS]\d)\), ([A-Z]{2,3} \d{1,5}) - (.+) \((\d{4}-\d{2}-\d{2})\): (.+?) (voted Aye|voted Nay|was excused for legislative business|was excused|was absent)\.$/;

export function formatOregonVoteLine(l: OrVoteLine): string {
  return `Oregon ${l.chamber} vote ${l.historyId} (${l.session}), ${l.bill} - ${l.question} (${l.date}): ${l.name} ${OR_SAID[l.vote]}.`;
}

function parseOregonLine(text: string): OrVoteLine | null {
  const m = OR_LINE.exec(text.trim());
  const vote = m ? OR_VOTES.find((v) => OR_SAID[v] === m[8]) : undefined;
  if (!m || !vote) return null;
  return { state: 'OR', stateName: 'Oregon', chamber: m[1] as Chamber, historyId: Number(m[2]), session: m[3], bill: m[4], question: m[5], date: m[6], name: m[7].trim(), vote };
}

function verifyOregonLine(line: string, url: string, text: string, lastName: string, fullName: string): SnippetVerdict {
  const l = parseOregonLine(line);
  const r = parseOregonRender(text, url);
  if (!l || !r) return { verdict: 'snippet_not_found' };
  if (l.historyId !== r.historyId || l.chamber !== r.chamber || l.session !== r.session || l.bill !== r.bill || l.date !== r.date) return { verdict: 'snippet_not_found' };
  if (normalizeText(l.question) !== normalizeText(r.question)) return { verdict: 'snippet_not_found' };
  if (!r.groups[l.vote].some((n) => sameLabel(n, l.name))) return { verdict: 'snippet_not_found' };
  const fits = OR_VOTES.flatMap((v) => r.groups[v]).filter((n) => fullNameLabelFits(n, lastName, fullName));
  if (fits.length !== 1 || !sameLabel(fits[0], l.name)) return { verdict: 'name_not_present' };
  return { verdict: 'verified', matchOffset: 0 };
}

function oregonLinesFor(url: string, text: string, lastName: string, fullName: string): string[] {
  const r = parseOregonRender(text, url);
  if (!r) return [];
  const out: string[] = [];
  for (const vote of OR_VOTES) {
    for (const name of r.groups[vote]) {
      if (fullNameLabelFits(name, lastName, fullName)) out.push(formatOregonVoteLine({ ...r, name, vote }));
    }
  }
  return out.length === 1 ? out : [];
}

/** The vote an address names, read from the Open Data Service's vote, history action and legislator list. Null when any check fails. */
export function readOregonVote(bodies: string[], url: string): OrVoteRecord | null {
  const v = explainOregonVote(bodies, url);
  return 'refused' in v ? null : v;
}

/** As readOregonVote, with the reason a vote is refused: for the fetch tool's report and the tests. */
export function explainOregonVote(bodies: string[], url: string): OrVoteRecord | { refused: string } {
  const r = parseOregonVoteUrl(url);
  if (!r) return { refused: 'not an Oregon vote address' };
  try { return readOregon(bodies, r); } catch (e) { return { refused: `the reader failed: ${e instanceof Error ? e.message : e}` }; }
}

// ── Maine: one PDF per roll call, read by position ────────────────────────────────────────────────────────────────────
// legislature.maine.gov (read 2026-11-20). robots.txt disallows /LawMakerWeb and /legis/LawMakerWeb, which hold the
// roll-call database pages: they are never read, and every House list's own roll-call links point there. Two allowed paths
// publish each floor roll call as a one-page PDF:
//
// The House: /house/Repository/Documents/<legislature>/RollCalls/<day>.<roll call>.<legislature><session>.pdf, listed at
// /house/Documents/RollCallPDF?Legislature=<n> (130th on). Roll calls are numbered through the whole Legislature; the session
// is R1, R2 (regular) or S1 (special). The page prints "First Special Session", "132nd LEGISLATURE", "ROLL CALL NO. 67",
// "MAINE HOUSE OF REPRESENTATIVES", the LD ("LD 48"), "DATE: 4/3/2025", "MOTION: OTP-AM", and one tally row: "YES: 142",
// "NO: 0", "NV: 8", "EXC DAY: 0", "EXC VOTE: 0", "RES: 1" (from the 132nd), "VACANT: 0", "MOTION: PREVAILS". Then four
// columns of members, each a mark and a label, "Y  Abdi, M.H.": the mark is one letter in one of three slots before the
// label, Y in the first, N in the second, and X (not voting), E (excused) or Z (restricted) in the third. A long label runs
// onto a second line in its column ("Schmersal-Burgess," / "T.L."). Last, "EXCUSED DAY:", "EXCUSED VOTE:" and "RESTRICTED
// VOTE:" each name their members ("Rep. Eaton, H.R., Rep. Griffin, A.W."). The 131st and 132nd print every label as
// "Surname, Initials". The 129th and 130th print the same page with surnames only, and a surname two members share with
// its initial run on ("MartinJ"); the 128th's page is laid out differently (readMaineHouse128). Those three name each
// surname from our House roster of that Legislature (maineLegislatureMembers.ts): the one member of that family name
// seated on the vote's day, in full. A surname two seated members share, or no seated member has, is kept as printed and
// gives no line (the record lists it under unnamed). The PDF list names 129th files <day>.<roll call>.pdf and 128th files
// by roll call alone (00245.pdf); the 128th's PDFs stop at roll call 476.
//
// The Senate: /uploads/visual_edit/roll-call-<n>[-<paper>].pdf, listed at /<n>th-roll-calls. The page prints "MAINE STATE
// SENATE", the LD and paper ("LD 1971", "HP 1315"), "1st Special Session", "132nd Legislature", "DATE: June 18, 2025",
// "Question: Enactment (L.D. 1971) ( H.P. 1315)" (it may run onto a second line), one tally row ("YEA: 20", "NAY: 14",
// "ABSENT: 0", "EXCUSED: 1", "MOTION: PREVAILS"), two column heads "Yea Nay Abs Exc", and per member a surname ("Bailey",
// "Talbot Ross", "Pro Tem Bennett") with an X under one head. Below: "Senator Rafferty excused." (and "Senator Hickman
// abstain.", whose X is under Exc), and "ROLL CALL #634". A surname is named in full from the saved member list of
// the vote's Legislature (maineLegislatureMembers.ts: the Senate's own member page, read live for the 132nd and from the
// Internet Archive's copies of it for the 128th to 131st). The reader never reads the live page: a vote of a Legislature
// with no saved list is refused. A surname no member or two members of the list fit is kept as printed, and gives no line.
//
// A mark is paired with its member by position, never by the order the PDF stores its text (root CLAUDE.md, "PDF text has no
// rows"): same row, the label to the right, in the slot (House) or under the head (Senate) the letter belongs to. The address
// names the bill after a #, #LD1971. A vote is read only when its question is a vote on the bill or on its Majority report (meQuestionIsRead), each
// mark sits where its letter belongs, each group holds the count the tally prints, and the members listed by the footer are
// the members marked excused or restricted.
//
//   Maine House roll call 67 (132nd Legislature, First Special Session), LD 48, 2025-04-03.
//   Question: Enactment
//   Yea 142; Nay 0; Not voting 8; Excused 0; Restricted 1.
//   Yea (142): Abdi, M.H.; …
//   Maine House roll call 67 (132nd Legislature, First Special Session), LD 48 - Enactment (2025-04-03): Abdi, M.H. voted Yea.
//
//   Maine Senate roll call 634 (132nd Legislature, First Special Session), LD 1971 - Enactment (2025-06-18): Donna Bailey voted Yea.

/** A PDF handed to a reader as its positioned runs: the marker, then one run a line, "page<TAB>x<TAB>y<TAB>text". */
export const PDF_ITEMS_MARK = '%PDF-ITEMS';

/** A PDF's runs with their positions (to a tenth of a unit), page by page from the top, left to right. */
export function pdfItemsBody(items: { page: number; x: number; y: number; str: string }[]): string {
  const r1 = (n: number): number => Math.round(n * 10) / 10;
  const kept = items.filter((i) => i.str.trim()).map((i) => ({ page: i.page, x: r1(i.x), y: r1(i.y), str: squash(i.str) }))
    .sort((a, b) => a.page - b.page || b.y - a.y || a.x - b.x);
  return [PDF_ITEMS_MARK, ...kept.map((i) => `${i.page}\t${i.x}\t${i.y}\t${i.str}`)].join('\n');
}

interface Item { page: number; x: number; y: number; s: string }
function pdfItems(body: string): Item[] | null {
  if (!body.startsWith(PDF_ITEMS_MARK + '\n')) return null;
  const out: Item[] = [];
  for (const l of body.split('\n').slice(1)) {
    const m = /^(\d+)\t(-?[\d.]+)\t(-?[\d.]+)\t(.+)$/.exec(l);
    if (!m) return null;
    out.push({ page: Number(m[1]), x: Number(m[2]), y: Number(m[3]), s: m[4] });
  }
  return out;
}

export const ME_HOUSE_VOTES = ['Yea', 'Nay', 'Not voting', 'Excused', 'Restricted'] as const;
export const ME_SENATE_VOTES = ['Yea', 'Nay', 'Absent', 'Excused'] as const;
/** Paired: a senator paired with another (131st roll call 760), who did not vote; listed after the four groups, and given no line. */
export type MeVote = (typeof ME_HOUSE_VOTES)[number] | (typeof ME_SENATE_VOTES)[number] | 'Paired';
const meVotes = (c: Chamber): readonly MeVote[] => (c === 'House' ? ME_HOUSE_VOTES : ME_SENATE_VOTES);
/** robots.txt states no Crawl-delay (2026-11-20): one request a second is ours. */
const ME_GAP_MS = 1_000;
const ME_HOUSE_SEATS = 151;
const ME_SENATE_SEATS = 35;
// 130th on: <day>.<roll call>.<legislature><session>.pdf; 129th: <day>.<roll call>.pdf; 128th: the roll call alone, 00245.pdf
const ME_HOUSE_URL = /^https:\/\/legislature\.maine\.gov\/house\/Repository\/Documents\/(12[89]|1[3-9]\d)\/RollCalls\/(?:(\d{3})\.(\d{3,4})(?:\.(1[3-9]\d)(R[12]|S[1-9]))?|(\d{5}))\.pdf#LD([1-9]\d{0,3})$/;
const ME_SENATE_URL = /^https:\/\/legislature\.maine\.gov\/uploads\/visual_edit\/(?:roll-call|rc)-([1-9]\d{0,3})(?:-[a-z0-9]+)*\.pdf#LD([1-9]\d{0,3})$/;
const ME_ORDINAL = ['First', 'Second', 'Third', 'Fourth'];
const ME_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** The House's presiding officer, printed by office: kept as printed, so it gives no line. */
const ME_SPEAKER = /^(?:Mr\.|Madam) Speaker$/;
/** A House label: a surname of one or more words, a comma, one to four initials ("McCabe, J.A.G."). */
// "Abdi, M.H."; the 132nd prints one member "Collins, A. C" on every roll call, so a space between initials and a last
// initial without its point are read too.
const ME_HOUSE_LABEL = /^[\p{L}][\p{L}'’ -]*[\p{L}], (?:[\p{L}]\. ?){0,3}[\p{L}]\.?$/u;
/** A House label of the 128th to 130th: a surname of one or more words; the 128th adds an initial ("Austin, B."), the 129th and 130th run it on ("MartinJ"). */
const ME_HOUSE_SURNAME = /^[\p{L}][\p{L}'’ -]*[\p{L}](?:, \p{Lu}\.)?$/u;
/** A Senate label: a surname of one or two words, with the office some members are printed under. */
// a surname with the senator's initial after it where two share the surname ("Sanborn H.", 130th roll call 55)
const ME_SENATE_LABEL = /^(?:(?:Pro Tem|President) )?([\p{L}][\p{L}'’-]*(?: [\p{L}][\p{L}'’-]*)?(?: \p{Lu}\.)?)$/u;

/**
 * Is a Maine question a vote on the bill? Its parenthesised papers dropped ("Enactment (L.D. 1971) ( H.P. 1315)"). Enactment,
 * final passage, passage to be engrossed, an emergency measure's passage, and the vote on a veto are. Every motion is not
 * (runner, 2026-11-16): to accept a committee's report (the Majority report is read on its own, meMajorityReport), to adopt or postpone an amendment,
 * to recede, concur, insist or adhere, to table, to reconsider, to commit. Only the wordings listed are read. One concur is read
 * (runner, 2026-12-01): the Legislative Record's House vote to concur in the Senate's passage to be engrossed, which
 * readMaineRecord words "Concur with the Senate: Passed to be Engrossed" (meConcurQuestion).
 */
export function meQuestionIsOnTheBill(q: string): boolean {
  const s = squash(q.replace(/\([^)]*\)/g, ' ')).replace(/[.?]$/, '');
  return /^(?:Final )?Enactment(?: ?- ?(?:Emer|Emergency|Bond Issue|Mandate))?$|^Emergency ?-? ?Enactment$|^Final Passage(?: ?- ?Emer)?$|^Passage$|^Passage to be Enacted$|^Passage of Emergency Measure$|^Concur with the Senate: Passed to be Engrossed(?: as Amended)?$|^Passage to be Engrossed(?: as Amended(?: by (?:Committee|Senate|House) Amendments? "[A-Z]"(?: as Amended by (?:Senate|House) Amendment "[A-Z]")?)?)?$|^Reconsideration ?- ?Veto$|^Shall (?:this|the) (?:Bill|Resolve) become (?:a )?law notwithstanding the objections? of the Governor$/i.test(s);
}

/**
 * A vote to accept a committee's Majority report, and which way it goes: 'for' the bill (Ought to Pass, as amended or not)
 * or 'against' it (Ought Not to Pass). Runner, 2026-11-20: "read majority report votes for Maine", "Both, with the flag".
 * Maine's committees report out every bill, and the chamber's vote on the Majority report decides it: accepting Ought Not
 * to Pass kills the bill, with no later vote on it. Measured 2017-2026: a member's vote to accept the Majority Ought to
 * Pass report agreed with their next vote on the bill 96.8% of the time (16,852 pairs), above the 94.6% two successive
 * votes on the bill agree. A Minority, lettered or unanimous report is still a motion (null). The House prints the motion
 * abbreviated ("ACC MAJ OUGHT NOT TO PASS REP"), the Senate in words, with the committee ("Accept Majority Ought Not to
 * Pass Report from the Committee on Judiciary"), and some pages name the amendment, drop "Report" or "to", or write
 * "Acceptance". Only the wordings listed are read.
 */
export function meMajorityReport(q: string): 'for' | 'against' | null {
  // read with every space dropped: the PDFs split words ("Accept M ajority", "Committee o n Judiciary")
  // the 129th Senate's pages curl the amendment's quotes (“A”, roll call 280) and may say "Accept the Majority" (345)
  const t = q.replace(/\([^)]*\)/g, ' ').replace(/[“”]/g, '"').replace(/\s+/g, '').replace(/[.?]$/, '').toLowerCase();
  const house = /^acc(?:ept)?maj(otp|oughttopass|ontp|otnp|oughtnottopass)(?:-a|-am|asamended)?(?:byca(?:-[a-z]|"[a-z]"))?(?:rep|rpt|report)?$/.exec(t);
  // the Legislative Record's House asks "Acceptance of the Majority Ought to Pass as Amended Report"; its Senate once prints
  // "ACCEPT the Majority OUGHT TO PASS AS AMENDMENT Report" (130th roll call 344)
  const senate = /^accept(?:ance)?(?:of)?(?:the)?majority(oughttopass|oughtnot(?:to)?pass)(?:asamend(?:ed|ment)(?:bycommitteeamendment"[a-z]")?)?(?:report)?(?:fromthecommitteeon[a-z,&'’-]+)?$/.exec(t);
  const way = (house ?? senate)?.[1];
  if (!way) return null;
  return /not|ontp|otnp/.test(way) ? 'against' : 'for';
}

/**
 * A House roll call whose PDF names the report without saying which one ("acc otp-am by ca "a""), where the bill's own official
 * history names it: one entry a roll call, with the history's words. The bare wording stays a motion everywhere else.
 */
const ME_REPORT_BY_HISTORY: Record<string, { question: RegExp; history: string }> = {
  '132/738/2208': { question: /^acc otp-am by ca "a"$/i,
    history: 'LD 2208, 2026-04-07: "On motion of Representative MATHIESON of Kittery, the Majority Ought to Pass as Amended Report was ACCEPTED. ROLL CALL NO. 738 (Yeas 77 - Nays 70)"' },
};
export function meMajorityByHistory(legislature: number, rollNum: number, ld: number, q: string): boolean {
  return ME_REPORT_BY_HISTORY[`${legislature}/${rollNum}/${ld}`]?.question.test(squash(q)) ?? false;
}

/** Is a Maine question read? A vote on the bill (meQuestionIsOnTheBill), or on its Majority report (meMajorityReport). */
export function meQuestionIsRead(q: string): boolean {
  return meQuestionIsOnTheBill(q) || meMajorityReport(q) !== null;
}

/** recordDay: a roll call read from the day's Legislative Record (readMaineRecord), on that day. */
export interface MeVoteRef { state: 'ME'; stateName: 'Maine'; chamber: Chamber; rollNum: number; ld: number; file: string; legislature?: number; session?: string; day?: number; recordDay?: string }
/** unnamed: members printed by surname whom the member list or roster does not name (two share it, or none has it), kept as printed. */
export interface MeVoteRecord { state: 'ME'; stateName: 'Maine'; chamber: Chamber; rollNum: number; session: string; bill: string; question: string; date: string; groups: Record<MeVote, string[]>; unnamed?: { label: string; why: string }[] }
export interface MeVoteLine extends Omit<MeVoteRecord, 'groups'> { name: string; vote: MeVote }

export function parseMaineVoteUrl(url: string): MeVoteRef | null {
  const u = url.trim();
  const h = ME_HOUSE_URL.exec(u);
  if (h) {
    const leg = Number(h[1]);
    const base = { state: 'ME' as const, stateName: 'Maine' as const, chamber: 'House' as Chamber, ld: Number(h[7]), file: u.replace(/#.*$/, ''), legislature: leg };
    // each Legislature's one file form: the 128th by roll call alone, the 129th with no session, the 130th on with it
    if (h[6]) return leg === 128 && Number(h[6]) > 0 ? { ...base, rollNum: Number(h[6]) } : null;
    if (h[4]) return leg >= 130 && h[4] === h[1] ? { ...base, rollNum: Number(h[3]), session: h[5], day: Number(h[2]) } : null;
    return leg === 129 ? { ...base, rollNum: Number(h[3]), day: Number(h[2]) } : null;
  }
  const s = ME_SENATE_URL.exec(u);
  if (s) return { state: 'ME', stateName: 'Maine', chamber: 'Senate', rollNum: Number(s[1]), ld: Number(s[2]), file: u.replace(/#.*$/, '') };
  // the Legislative Record: the day's file, named by its chamber twice (directory and HD/SD), in the Legislature it names
  const rec = ME_RECORD_URL.exec(u);
  if (rec) {
    const leg = Number(rec[1]);
    const chamber = rec[2] as Chamber;
    const day = meDay(Number(rec[3]), Number(rec[4]), Number(rec[5]));
    if ((chamber === 'House') !== (rec[6] === 'HD') || !day || !meInLegislature(day, leg)) return null;
    return { state: 'ME', stateName: 'Maine', chamber, rollNum: Number(rec[7]), ld: Number(rec[8]), file: u.replace(/#.*$/, ''), legislature: leg, recordDay: day };
  }
  return null;
}

function maineDocs(r: MeVoteRef): string[] {
  return [r.file];
}

/** "132nd Legislature, First Special Session" */
const meSession = (legislature: number, nth: string, kind: string): string => `${ordinal(legislature)} Legislature, ${nth} ${kind} Session`;
const meDay = (y: number, m: number, d: number): string | null => {
  const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const t = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? iso : null;
};
/** The one item whose text a pattern matches, or a refusal naming it. */
function meOne(items: Item[], re: RegExp, what: string): { it: Item; m: RegExpExecArray } {
  const hits = items.map((it) => ({ it, m: re.exec(it.s) })).filter((x): x is { it: Item; m: RegExpExecArray } => x.m !== null);
  if (hits.length !== 1) throw new Error(`the vote prints ${hits.length === 0 ? 'no' : 'more than one'} ${what}`);
  return hits[0];
}

function readMaineHouse(body: string, r: MeVoteRef): MeVoteRecord {
  const items = pdfItems(body);
  if (!items) throw new Error('the vote is not a PDF');
  if (items.some((i) => i.page !== 1)) throw new Error('the vote runs past one page');
  if (r.legislature === 128) return readMaineHouse128(items, r);
  const title = meOne(items, /^MAINE HOUSE OF REPRESENTATIVES$/, 'House heading');
  const leg = meOne(items, /^(\d{3})(?:st|nd|rd|th) LEGISLATURE$/, 'Legislature');
  if (Number(leg.m[1]) !== r.legislature) throw new Error(`the vote is of the ${leg.m[1]} Legislature`);
  const sess = meOne(items, /^(First|Second) (Regular|Special) Session$/, 'session');
  if (r.session && `${sess.m[2][0]}${ME_ORDINAL.indexOf(sess.m[1]) + 1}` !== r.session) throw new Error(`the vote is of the ${sess.m[0]}, not ${r.session}`);
  const no = meOne(items, /^ROLL CALL NO\. (\d+)V?$/, 'roll-call number');
  if (Number(no.m[1]) !== r.rollNum) throw new Error(`the vote is roll call ${no.m[1]}`);
  const ld = meOne(items, /^LD (\d+)$/, 'LD');
  if (Number(ld.m[1]) !== r.ld) throw new Error(`the vote is on LD ${ld.m[1]}`);
  const dt = meOne(items, /^DATE: (\d{1,2})\/(\d{1,2})\/(\d{4})$/, 'date');
  const date = meDay(Number(dt.m[3]), Number(dt.m[1]), Number(dt.m[2]));
  if (!date) throw new Error('the date is not a real day');
  const tallyAt = meOne(items, /^YES: \d+$/, 'YES count').it.y;
  const onTally = items.filter((i) => Math.abs(i.y - tallyAt) <= 2);
  const count = (label: string, optional = false): number => {
    const hits = onTally.map((i) => new RegExp(`^${label}: (\\d+)$`).exec(i.s)).filter(Boolean);
    if (hits.length === 0 && optional) return 0;
    if (hits.length !== 1) throw new Error(`the tally prints ${label} ${hits.length} times`);
    return Number(hits[0]![1]);
  };
  const tally = { Yea: count('YES'), Nay: count('NO'), 'Not voting': count('NV'), Excused: count('EXC DAY'), Restricted: count('RES', true) };
  const excVote = count('EXC VOTE');
  const vacant = count('VACANT');
  // a member excused from one vote is marked with a letter not yet seen on any vote read: refused until it is
  if (excVote) throw new Error(`the vote prints EXC VOTE: ${excVote}`);
  if (onTally.length !== 6 + (onTally.some((i) => /^RES: /.test(i.s)) ? 1 : 0) + 1) throw new Error('the tally row prints something the reader cannot read');
  meOne(onTally, /^MOTION: (?:PREVAILS|FAILS)$/, 'outcome');
  const motions = items.filter((i) => i.y > tallyAt + 2 && /^MOTION: /.test(i.s));
  if (motions.length !== 1) throw new Error('the vote prints no question, or more than one');
  const question = squash(motions[0].s.slice('MOTION: '.length));
  if (!meQuestionIsRead(question) && !meMajorityByHistory(r.legislature!, r.rollNum, r.ld, question)) throw new Error(`the question is not a vote on the bill: ${question}`);
  // the header: the rows above the tally hold only what is read above, the bill's title and the votes required
  const known = new Set([title.it, leg.it, sess.it, no.it, ld.it, dt.it, motions[0]]);
  for (const i of items.filter((x) => x.y > tallyAt + 2 && !known.has(x))) {
    const titleLine = i.y < title.it.y - 2 && i.y > dt.it.y + 2 && i.x > 150;
    if (!titleLine && !/^VOTES REQUIRED: \d+$/.test(i.s)) throw new Error(`a header item the reader cannot read: ${i.s}`);
  }
  // the footer: each list's label, and the members it names (in the column to its right, down to the next label)
  const footLabels = items.filter((i) => i.y < tallyAt && /^(?:EXCUSED DAY|EXCUSED VOTE|RESTRICTED VOTE):$/.test(i.s)).sort((a, b) => b.y - a.y);
  if (!footLabels.length || footLabels[0].s !== 'EXCUSED DAY:') throw new Error('the vote has no EXCUSED DAY list');
  const footTop = footLabels[0].y + 6;
  const footNames = new Map<string, string[]>();
  for (const [k, lab] of footLabels.entries()) {
    const below = footLabels[k + 1]?.y ?? -Infinity;
    const text = squash(items.filter((i) => i.x > lab.x + 20 && i.y <= lab.y + 2 && i.y > below + 2).sort((a, b) => b.y - a.y || a.x - b.x).map((i) => i.s).join(' '));
    footNames.set(lab.s.slice(0, -1), text ? text.split(/,?\s*\bRep\.\s+/).map(squash).filter(Boolean).map((n) => n.replace(/,$/, '')) : []);
  }
  if (new Set(footLabels.map((l) => l.s)).size !== footLabels.length) throw new Error('a footer list is printed twice');
  // the members: every item between the tally and the footer is a mark or a label
  const grid = items.filter((i) => i.y < tallyAt - 2 && i.y > footTop);
  const marks = grid.filter((i) => /^[A-Z]$/.test(i.s));
  const labels = grid.filter((i) => !/^[A-Z]$/.test(i.s));
  const markOf = new Map<Item, Item>();
  const SLOT: Record<string, number> = { Y: 0, N: 1, X: 2, E: 2, Z: 2 };
  const GAP = [34.6, 25.9, 17.3];
  for (const m of marks) {
    const right = labels.filter((l) => Math.abs(l.y - m.y) <= 1 && l.x > m.x && l.x - m.x < 45).sort((a, b) => a.x - b.x);
    if (!right.length) throw new Error(`a mark ${m.s} with no member beside it`);
    const slot = GAP.findIndex((g) => Math.abs(right[0].x - m.x - g) <= 1.5);
    if (slot < 0) throw new Error(`a mark ${m.s} in no slot (${(right[0].x - m.x).toFixed(1)} before ${right[0].s})`);
    if (!(m.s in SLOT)) throw new Error(`a mark the reader cannot read: ${m.s}`);
    if (SLOT[m.s] !== slot) throw new Error(`the mark ${m.s} of ${right[0].s} sits in slot ${slot + 1}`);
    if (markOf.has(right[0])) throw new Error(`two marks for ${right[0].s}`);
    markOf.set(right[0], m);
  }
  // a label with no mark is the second line of the label above it in its column, which ends with a comma
  const members: { label: string; mark: string }[] = [];
  const cont = new Set<Item>();
  for (const l of labels) {
    if (markOf.has(l)) continue;
    const above = labels.filter((a) => Math.abs(a.x - l.x) <= 1 && a.y > l.y && a.y - l.y < 16 && markOf.has(a));
    if (above.length !== 1 || !above[0].s.endsWith(',')) throw new Error(`a member with no mark: ${l.s}`);
    if (labels.some((o) => o !== l && Math.abs(o.x - l.x) <= 1 && o.y < above[0].y && o.y > l.y)) throw new Error(`a label between ${above[0].s} and ${l.s}`);
    cont.add(l);
  }
  for (const [l, m] of markOf) {
    if (l.s.endsWith(',')) {
      const next = [...cont].filter((c) => Math.abs(c.x - l.x) <= 1 && c.y < l.y && l.y - c.y < 16);
      if (next.length !== 1) throw new Error(`the label ${l.s} runs onto no line`);
      cont.delete(next[0]);
      members.push({ label: squash(`${l.s} ${next[0].s}`).replace(/\s+,/g, ','), mark: m.s });
    } else members.push({ label: squash(l.s).replace(/\s+,/g, ','), mark: m.s });
  }
  if (cont.size) throw new Error('a second line with no label above it');
  const groups = Object.fromEntries(ME_HOUSE_VOTES.map((v) => [v, [] as string[]])) as Record<MeVote, string[]>;
  const KIND: Record<string, MeVote> = { Y: 'Yea', N: 'Nay', X: 'Not voting', E: 'Excused', Z: 'Restricted' };
  // reading order: column by column, top to bottom (as printed)
  members.sort((a, b) => a.label.localeCompare(b.label));
  const labelRe = r.legislature! < 131 ? ME_HOUSE_SURNAME : ME_HOUSE_LABEL;
  for (const { label, mark } of members) {
    if (!labelRe.test(label) && !ME_SPEAKER.test(label)) throw new Error(`a label the reader cannot read: ${label}`);
    groups[KIND[mark]].push(label);
  }
  for (const v of ME_HOUSE_VOTES) if (groups[v].length !== tally[v as keyof typeof tally]) throw new Error(`the ${v} group lists ${groups[v].length} members and the tally prints ${tally[v as keyof typeof tally]}`);
  const all = members.map((m) => m.label);
  if (new Set(all.map(fold)).size !== all.length) throw new Error('a label is printed twice');
  if (all.length + vacant !== ME_HOUSE_SEATS) throw new Error(`${all.length} members and ${vacant} vacant seats are not the House's ${ME_HOUSE_SEATS}`);
  const sameSet = (a: string[], b: string[]): boolean => a.length === b.length && a.every((x) => b.some((y) => fold(y) === fold(x)));
  if (!sameSet(footNames.get('EXCUSED DAY') ?? [], groups.Excused)) throw new Error('the EXCUSED DAY list is not the members marked E');
  if ((footNames.get('EXCUSED VOTE') ?? []).length) throw new Error('the EXCUSED VOTE list names members');
  if (!sameSet(footNames.get('RESTRICTED VOTE') ?? [], groups.Restricted)) throw new Error('the RESTRICTED VOTE list is not the members marked Z');
  const out: MeVoteRecord = { state: 'ME', stateName: 'Maine', chamber: 'House', rollNum: r.rollNum, session: meSession(r.legislature!, sess.m[1], sess.m[2]), bill: `LD ${r.ld}`, question, date, groups };
  return r.legislature! < 131 ? meNameHouse(out, r.legislature!) : out;
}

/** A roster member seated on a day. A date Open States does not give counts as seated, so a surname is refused rather than guessed. */
const meSeated = (m: MeHouseMember, day: string): boolean => (m.from === null || m.from <= day) && (m.to === null || m.to >= day);
/** A family name compared without case, accents, spaces, hyphens or apostrophes ("OConnor", "O'Connor"). */
const meFamily = (s: string): string => fold(s).replace(/['’ -]/g, '');

/**
 * Name the members of a 128th to 130th House vote, printed by surname, from our House roster of that Legislature
 * (maineLegislatureMembers.ts): a label names the one member of that family name seated on the vote's day (and, when the
 * label prints an initial, whose given name starts with it), in full. A surname two seated members share, one no seated
 * member has, or two labels that fit one member are kept as printed, give no line, and are listed under unnamed. The
 * Speaker is printed by office and kept.
 */
function meNameHouse(v: MeVoteRecord, legislature: number): MeVoteRecord {
  const roster = ME_HOUSE_ROSTERS[legislature];
  if (!roster) throw new Error(`no House roster of the ${ordinal(legislature)} Legislature is saved`);
  const seated = roster.filter((m) => meSeated(m, v.date));
  const initialOf = (name: string, family: string): string => {
    const words = dropSuffix(fold(name)).split(' ');
    const given = words.slice(0, Math.max(0, words.length - fold(family).split(' ').length));
    return (given[0] ?? '')[0] ?? '';
  };
  const pick = (label: string): MeHouseMember | string => {
    const m = /^(.+), (\p{Lu})\.$/u.exec(label) ?? /^(.*\p{Ll})(\p{Lu})$/u.exec(label);
    const sur = m ? m[1] : label;
    const ini = m ? fold(m[2]) : '';
    // the family name, or the last word of a name the member is also known by ("Roberts-Lovell", 129th)
    const family = seated.filter((x) => meFamily(x.family) === meFamily(sur) || x.also.some((n) => meFamily(dropSuffix(n).split(' ').slice(-1)[0]) === meFamily(sur)));
    const fits = family.filter((x) => !ini || [x.name, ...x.also].some((n) => initialOf(n, dropSuffix(n).split(' ').slice(-1)[0]) === ini));
    if (fits.length === 1) return fits[0];
    if (fits.length) return `${fits.length} seated members share it (${fits.map((x) => x.name).join(', ')})`;
    return family.length ? `no seated ${family.map((x) => x.name).join(' or ')} has the initial ${ini.toUpperCase()}` : 'no seated member of the roster has it';
  };
  const picked = new Map<string, MeHouseMember | string>();
  for (const k of meVotes('House')) for (const l of v.groups[k]) if (!ME_SPEAKER.test(l)) picked.set(l, pick(l));
  const uses = new Map<MeHouseMember, number>();
  for (const p of picked.values()) if (typeof p !== 'string') uses.set(p, (uses.get(p) ?? 0) + 1);
  for (const [l, p] of picked) if (typeof p !== 'string' && uses.get(p)! > 1) picked.set(l, `another label fits ${p.name} too`);
  const unnamed: { label: string; why: string }[] = [];
  const groups = Object.fromEntries(Object.entries(v.groups).map(([k, ls]) => [k, ls.map((l) => {
    const p = picked.get(l);
    if (p === undefined) return l;
    if (typeof p === 'string') { unnamed.push({ label: l, why: p }); return l; }
    return p.name;
  })])) as Record<MeVote, string[]>;
  for (const k of meVotes('House')) if (new Set(groups[k].map(fold)).size !== groups[k].length) throw new Error('two members render as one name');
  unnamed.sort((a, b) => a.label.localeCompare(b.label));
  return { ...v, groups, unnamed };
}

/**
 * The 128th Legislature's House page: "First Regular Session  128th LEGISLATURE  ROLL CALL NO.  245" on one row, the
 * heading, "LD 9" with the bill's title to its right, "DATE:  6/06/2017", "MOTION: ACC MAJ OTP AS AMENDED REP" with "VOTES
 * REQUIRED: 74", one tally row "YES: 122  NO: 24  ABSENT: 4  MOTION: PREVAILS" and below it "EXCUSED: 1", then one
 * sentence a member excused ("Rep. Devin excused pursuant to House Rule 401.12."). Then four columns: a mark and a
 * label, the mark 28.8 units before its label for Y, 21.6 for N and 14.4 for X (absent) or E (excused); a mark that close
 * is sometimes stored with its label as one run ("X Lockman"). Labels are surnames, with an initial where two members
 * share one ("Austin, B."), and "Madam Speaker". It prints no count of vacant seats, so the members must add up to the
 * tally and number no more than the House's seats.
 */
function readMaineHouse128(items: Item[], r: MeVoteRef): MeVoteRecord {
  const rows = meRows(items);
  const at = (re: RegExp, what: string): { row: (typeof rows)[number]; m: RegExpExecArray } => {
    const hits = rows.map((row) => ({ row, m: re.exec(row.text) })).filter((x): x is { row: (typeof rows)[number]; m: RegExpExecArray } => x.m !== null);
    if (hits.length !== 1) throw new Error(`the vote prints ${hits.length === 0 ? 'no' : 'more than one'} ${what}`);
    return hits[0];
  };
  const top = at(/^(First|Second) (Regular|Special) Session (\d{3})(?:st|nd|rd|th) LEGISLATURE ROLL CALL NO\. ?(\d+)$/, 'heading row');
  if (Number(top.m[3]) !== r.legislature) throw new Error(`the vote is of the ${top.m[3]} Legislature`);
  if (Number(top.m[4]) !== r.rollNum) throw new Error(`the vote is roll call ${top.m[4]}`);
  const title = at(/^MAINE HOUSE OF REPRESENTATIVES$/, 'House heading');
  const ld = meOne(items, /^LD (\d+)$/, 'LD');
  if (Number(ld.m[1]) !== r.ld) throw new Error(`the vote is on LD ${ld.m[1]}`);
  const dt = at(/^DATE: ?(\d{1,2})\/(\d{1,2})\/(\d{4})$/, 'date');
  const date = meDay(Number(dt.m[3]), Number(dt.m[1]), Number(dt.m[2]));
  if (!date) throw new Error('the date is not a real day');
  const mo = at(/^MOTION: (.+?)(?: VOTES REQUIRED: \d+)?$/, 'question');
  const question = squash(mo.m[1]);
  if (!meQuestionIsRead(question)) throw new Error(`the question is not a vote on the bill: ${question}`);
  const tally = at(/^YES: (\d+) NO: (\d+) ABSENT: (\d+) MOTION: (?:PREVAILS|FAILS)$/, 'tally');
  const exc = at(/^EXCUSED: (\d+)$/, 'EXCUSED count');
  const printed = { Yea: Number(tally.m[1]), Nay: Number(tally.m[2]), 'Not voting': Number(tally.m[3]), Excused: Number(exc.m[1]) };
  // the header: the rows read above, the bill's title (right of the LD, down to the date), and nothing else
  const known = new Set([top.row, title.row, dt.row, mo.row, tally.row, exc.row]);
  for (const row of rows.filter((x) => x.y > tally.row.y + 2 && !known.has(x))) {
    const titleRow = row.y <= ld.it.y + 2 && row.y > dt.row.y + 2 && row.items.every((i) => i === ld.it || i.x > 150);
    if (!titleRow) throw new Error(`a header row the reader cannot read: ${row.text}`);
  }
  // below the EXCUSED count: the excused sentences, down to the first row of the grid (the first that holds a mark)
  const MARK = /^([YNXE])(?: (.+))?$/;
  const below = rows.filter((x) => x.y < exc.row.y - 2);
  const gridAt = below.findIndex((row) => row.items.some((i) => MARK.test(i.s)));
  if (gridAt < 0) throw new Error('the vote prints no members');
  const said: string[] = [];
  for (const row of below.slice(0, gridAt)) {
    const m = /^Reps?\. (.+?) (?:is |are )?excused pursuant to House Rule [\d.]+?\.$/.exec(row.text);
    if (!m) throw new Error(`a sentence the reader cannot read: ${row.text}`);
    said.push(...m[1].split(/,\s*(?:and\s+)?|\s+and\s+/).map((x) => squash(x.replace(/^Reps?\.\s*/, ''))).filter(Boolean));
  }
  // the grid: each mark paired with the label to its right on its row, by its distance from it
  const GAP: Record<string, number> = { Y: 28.8, N: 21.6, X: 14.4, E: 14.4 };
  const KIND: Record<string, MeVote> = { Y: 'Yea', N: 'Nay', X: 'Not voting', E: 'Excused' };
  const groups = Object.fromEntries(ME_HOUSE_VOTES.map((v) => [v, [] as string[]])) as Record<MeVote, string[]>;
  const all: string[] = [];
  for (const row of below.slice(gridAt)) {
    const used = new Set<Item>();
    for (const i of row.items) {
      const m = MARK.exec(i.s);
      if (!m) continue;
      used.add(i);
      let label: string;
      let gap: number;
      if (m[2]) { label = m[2]; gap = GAP.X; if (m[1] !== 'X' && m[1] !== 'E') throw new Error(`the mark ${m[1]} of ${label} is stored with its label`); } else {
        const right = row.items.filter((l) => !MARK.test(l.s) && l.x > i.x && l.x - i.x < 40).sort((a, b) => a.x - b.x)[0];
        if (!right) throw new Error(`a mark ${m[1]} with no member beside it`);
        if (used.has(right)) throw new Error(`two marks for ${right.s}`);
        used.add(right);
        label = right.s;
        gap = right.x - i.x;
      }
      if (Math.abs(gap - GAP[m[1]]) > 1.5) throw new Error(`the mark ${m[1]} of ${label} sits ${gap.toFixed(1)} before it`);
      label = squash(label);
      if (!ME_HOUSE_SURNAME.test(label) && !ME_SPEAKER.test(label)) throw new Error(`a label the reader cannot read: ${label}`);
      groups[KIND[m[1]]].push(label);
      all.push(label);
    }
    const loose = row.items.filter((i) => !used.has(i));
    if (loose.length) throw new Error(`a member with no mark: ${loose.map((i) => i.s).join(', ')}`);
  }
  for (const v of ['Yea', 'Nay', 'Not voting', 'Excused'] as const) {
    groups[v].sort((a, b) => a.localeCompare(b));
    if (groups[v].length !== printed[v]) throw new Error(`the ${v} group lists ${groups[v].length} members and the tally prints ${printed[v]}`);
  }
  if (new Set(all.map(fold)).size !== all.length) throw new Error('a label is printed twice');
  if (all.length > ME_HOUSE_SEATS) throw new Error(`${all.length} members are more than the House's ${ME_HOUSE_SEATS}`);
  if (said.length !== groups.Excused.length || !said.every((n) => groups.Excused.some((g) => fold(g) === fold(n)))) throw new Error('the members the sentences name excused are not the members marked E');
  const out: MeVoteRecord = { state: 'ME', stateName: 'Maine', chamber: 'House', rollNum: r.rollNum, session: meSession(128, top.m[1], top.m[2]), bill: `LD ${r.ld}`, question, date, groups };
  return meNameHouse(out, 128);
}

/**
 * Runs of one page on one baseline (within 2 units) as a row, left to right; rows from the top. With `pieces` (the
 * Senate's word-processor PDFs, which store a word or a number in pieces), a run is joined to the one before it with no
 * space when it is part of the same word: digits right after a run ending in a digit, within that run's width ("YEA: 1"
 * "6", 131st roll call 760; "1" "6" in a TOTALS row); a run opening with a colon ("Question" ": E"); and a lower-case run
 * after a lone letter ("E" "nactment", "M" "otion").
 */
function meRows(items: Item[], pieces = false): { y: number; items: Item[]; text: string }[] {
  const rows: { y: number; items: Item[]; text: string }[] = [];
  for (const i of [...items].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const last = rows[rows.length - 1];
    if (last && Math.abs(last.y - i.y) <= 2) last.items.push(i); else rows.push({ y: i.y, items: [i], text: '' });
  }
  for (const r of rows) {
    r.items.sort((a, b) => a.x - b.x);
    if (pieces) {
      const joined: Item[] = [];
      for (const i of r.items) {
        const prev = joined[joined.length - 1];
        const digits = prev && /\d$/.test(prev.s) && /^\d+$/.test(i.s) && i.x - prev.x <= prev.s.length * 6.5 + 2;
        const word = prev && (/^:/.test(i.s) || (/(?:^|[\s:])\p{L}$/u.test(prev.s) && /^\p{Ll}/u.test(i.s)));
        // the 130th's pair mark is a P and a star stored apart ("P" "*", roll call 494)
        const star = prev && prev.s === 'P' && i.s === '*' && i.x - prev.x <= 10;
        if (digits || word || star) joined[joined.length - 1] = { ...prev, s: prev.s + i.s }; else joined.push(i);
      }
      r.items = joined;
    }
    r.text = squash(r.items.map((i) => i.s).join(' '));
  }
  return rows;
}

function readMaineSenate(bodies: string[], r: MeVoteRef): MeVoteRecord {
  const items = pdfItems(bodies[0]);
  if (!items) throw new Error('the vote is not a PDF');
  if (items.some((i) => i.page !== 1)) throw new Error('the vote runs past one page');
  // the Senate's PDFs are typed in a word processor, which stores a line in pieces ("M" / "otion by Senator ..."): every
  // check below reads a row's pieces together, left to right
  const rows = meRows(items, true);
  const at = (re: RegExp, what: string): { row: (typeof rows)[number]; m: RegExpExecArray } => {
    const hits = rows.map((row) => ({ row, m: re.exec(row.text) })).filter((x): x is { row: (typeof rows)[number]; m: RegExpExecArray } => x.m !== null);
    if (hits.length !== 1) throw new Error(`the vote prints ${hits.length === 0 ? 'no' : 'more than one'} ${what}`);
    return hits[0];
  };
  meOne(items, /^MAINE STATE SENATE$/, 'Senate heading');
  // the 130th prints "130th LEGISLATURE" (roll call 494), the 131st on "131st Legislature"
  const leg = meOne(items, /^(\d{3})(?:st|nd|rd|th) (?:Legislature|LEGISLATURE)$/, 'Legislature');
  const legislature = Number(leg.m[1]);
  // the 129th spells it out, "First Regular Session" (roll call 162)
  const sess = meOne(items, /^(1st|2nd|First|Second) (Regular|Special) Session$/, 'session');
  const no = at(/^ROLL CALL #(\d+)$/, 'roll-call number');
  if (Number(no.m[1]) !== r.rollNum) throw new Error(`the vote is roll call ${no.m[1]}`);
  // the bill and its paper print at the right of the first two rows ("LD 1971", "HP 1315")
  const papers = items.filter((i) => i.y > leg.it.y + 2 && i.x > 400);
  const lds = papers.map((i) => /^LD (\d+)$/.exec(i.s)).filter(Boolean);
  if (papers.some((i) => !/^(?:LD|SP|HP|SC) \d+$/.test(i.s))) throw new Error('a paper the reader cannot read');
  if (lds.length !== 1) throw new Error(`the vote prints ${lds.length === 0 ? 'no' : 'more than one'} LD`);
  if (Number(lds[0]![1]) !== r.ld) throw new Error(`the vote is on LD ${lds[0]![1]}`);
  const dt = at(new RegExp(`^DATE: (${ME_MONTHS.join('|')}) (\\d{1,2}), (\\d{4})$`), 'date');
  const date = meDay(Number(dt.m[3]), ME_MONTHS.indexOf(dt.m[1]) + 1, Number(dt.m[2]));
  if (!date) throw new Error('the date is not a real day');
  // the Legislature is read from the page alone (the address names none), so it must fit the date: the Nth sits from its
  // swearing-in in December of an even year to the end of the second year after (the 130th, December 2020 to 2022)
  if (date < `${2 * legislature + 1760}-12-01` || date > `${2 * legislature + 1762}-12-31`) throw new Error(`the vote's date ${date} is not in the ${ordinal(legislature)} Legislature`);
  const tally = at(/^YEA: (\d+) NAY: (\d+) ABSENT: (\d+) EXCUSED: (\d+) MOTION: (?:PREVAILS|FAILS)$/, 'tally');
  const printed = { Yea: Number(tally.m[1]), Nay: Number(tally.m[2]), Absent: Number(tally.m[3]), Excused: Number(tally.m[4]) };
  // the question, and the rows it runs onto, down to the tally
  // "Question: Enactment"; a vote on a veto prints "Motion: Reconsideration - Veto" (131st roll call 797)
  // the 130th prints it in capitals, "MOTION: ENACTMENT" (roll call 494); read that form only where neither of the others is
  const q = rows.some((row) => /^(?:Question|Motion): /.test(row.text)) ? at(/^(?:Question|Motion): (.+)$/, 'question') : at(/^MOTION: (.+)$/, 'question');
  const question = squash([q.m[1], ...rows.filter((row) => row.y < q.row.y - 2 && row.y > tally.row.y + 2).map((row) => row.text)].join(' ')
    .replace(/\([^)]*\)/g, ' ')).replace(/[.?]$/, '');
  // the header: the headings read above, the bill's title, and who moved the question
  for (const row of rows.filter((x) => x.y > tally.row.y + 2 && x.y < leg.it.y - 2 && x !== dt.row && x !== q.row && x.y > q.row.y + 2)) {
    const titleLine = row.y > dt.row.y + 2 && row.items[0].x > 150;
    if (!titleLine && !/^(?:MOTION: |M ?otion by Senator )/.test(row.text)) throw new Error(`a header row the reader cannot read: ${row.text}`);
  }
  if (!meQuestionIsRead(question)) throw new Error(`the question is not a vote on the bill: ${question}`);
  // the column heads: two groups of Yea Nay Abs Exc on one row
  const headRow = at(/^Yea Nay Abs Exc Yea Nay Abs Exc$/, 'row of column heads').row;
  const heads = headRow.items;
  if (heads.length !== 8) throw new Error('the column heads are not eight');
  // between the tally and the heads, only a veto vote's outcome ("(Veto Sustained)", 131st roll call 797)
  for (const row of rows.filter((x) => x.y < tally.row.y - 2 && x.y > headRow.y + 2)) {
    if (!/^\(Veto (?:Sustained|Overridden)\)$/.test(row.text)) throw new Error(`a row the reader cannot read above the column heads: ${row.text}`);
  }
  const KIND = ['Yea', 'Nay', 'Absent', 'Excused'] as const;
  const groups = Object.fromEntries([...ME_SENATE_VOTES, 'Paired'].map((v) => [v, [] as string[]])) as Record<MeVote, string[]>;
  // a paired member (131st roll call 760): a P under Yea or Nay, the way they would have voted, and the pair's number
  // printed just above the P, on its own row; the tally does not count them. A vote with one pair may print no number
  // and mark the pair "P" and "P*" instead (roll call 759)
  const pairNo = new Map<(typeof rows)[number], Item[]>();
  const pairs: { label: string; col: number; no: string; star: boolean }[] = [];
  // the rows below the heads: members down to the footer (the first row that opens with "Senator "), then the footer
  const below = rows.filter((row) => row.y < headRow.y - 2 && row.y > no.row.y + 2);
  const footAt = below.findIndex((row) => /^\*? ?Senator /.test(row.text));
  const grid = footAt < 0 ? below : below.slice(0, footAt);
  const foot = footAt < 0 ? [] : below.slice(footAt);
  const all: string[] = [];
  // the 132nd's pages close the right column with each head's count: "TOTALS =>  20  14  0  1"
  const totals: number[][] = [];
  for (const [k, row] of grid.entries()) {
    // a row of pair numbers only: kept for the member row below it
    if (row.items.every((i) => /^\d+$/.test(i.s))) {
      const next = grid[k + 1];
      if (!next || row.y - next.y > 6) throw new Error(`a pair number with no member below it (${row.text})`);
      pairNo.set(next, row.items);
      continue;
    }
    const t = row.items.findIndex((i) => i.s === 'TOTALS =>');
    if (t >= 0) {
      const nums = row.items.slice(t + 1);
      if (row.items.slice(0, t).some((i) => i.x >= heads[3].x + 14) || nums.length !== 4 || nums.some((n, k) => !/^\d+$/.test(n.s) || Math.abs(n.x - heads[4 + k].x - 5) > 8))
        throw new Error(`a TOTALS row the reader cannot read: ${row.text}`);
      totals.push(nums.map((n) => Number(n.s)));
      row.items = row.items.slice(0, t);
    }
    for (const h of [0, 1] as const) {
      const lo = h === 0 ? -Infinity : heads[3].x + 14;
      const nameItems = row.items.filter((i) => i.x >= lo && i.x < heads[h * 4].x - 5);
      const markItems = row.items.filter((i) => i.x >= heads[h * 4].x - 5 && i.x <= heads[h * 4 + 3].x + 14);
      if (!nameItems.length && !markItems.length) continue;
      const label = squash(nameItems.map((i) => i.s).join(' '));
      if (!label) throw new Error(`a mark with no member beside it (${row.text})`);
      // the 130th names the presiding officer by office alone ("Mr. President", roll call 494): kept as printed, and
      // recorded as unnamed below
      const office = label === 'Mr. President';
      const isMark = (i: Item) => i.s === 'X' || i.s === 'P' || i.s === 'P*';
      if (markItems.length !== 1 || !isMark(markItems[0])) throw new Error(`${label} has ${markItems.filter(isMark).length} marks`);
      const col = heads.slice(h * 4, h * 4 + 4).findIndex((c) => markItems[0].x - c.x >= 2 && markItems[0].x - c.x <= 10);
      if (col < 0) throw new Error(`the mark of ${label} is under no column head`);
      const l = office ? [label, label] : ME_SENATE_LABEL.exec(label);
      if (!l) throw new Error(`a label the reader cannot read: ${label}`);
      if (markItems[0].s !== 'X') {
        if (col > 1) throw new Error(`the pair mark of ${label} is under ${KIND[col]}`);
        const no = (pairNo.get(row) ?? []).filter((n) => n.x > markItems[0].x && n.x - markItems[0].x <= 10);
        if (no.length > 1) throw new Error(`the pair mark of ${label} has ${no.length} pair numbers`);
        pairs.push({ label: l[1], col, no: no.length ? no[0].s : '', star: markItems[0].s === 'P*' });
        groups.Paired.push(l[1]);
      } else groups[KIND[col]].push(l[1]);
      all.push(l[1]);
    }
    if (row.items.some((i) => i.x > heads[7].x + 14)) throw new Error(`an item right of the column heads: ${row.text}`);
  }
  // the footer: "Senator A, Senator B excused." and "Senator C abstain.", each a sentence that may run onto a second row
  const said: string[] = [];
  // the 130th explains a starred pair (roll call 494): "* Senator Lawrence of York would have voted Yea, requested and
  // received leave of the Senate, to pair his vote with Senator Deschambault of York who would have voted Nay."
  const starNotes: { star: string; starVote: string; other: string; otherVote: string }[] = [];
  const footText = squash(foot.map((row) => row.text).join(' '));
  // a sentence ends at a period before the next "Senator" (not at an initial's: "Senator Sanborn L. excused.", 129th #345)
  for (const sentence of footText ? footText.split(/(?<=\.)\s+(?=\*? ?Senator )/) : []) {
    const pn = /^\* ?Senator ([\p{L}'’ -]+?) of [\p{L} ]+? would have voted (Yea|Nay), requested and received leave of the Senate, to pair (?:his|her|their) vote with Senator ([\p{L}'’ -]+?) of [\p{L} ]+? who would have voted (Yea|Nay)\.$/u.exec(sentence);
    if (pn) { starNotes.push({ star: pn[1], starVote: pn[2], other: pn[3], otherVote: pn[4] }); continue; }
    // "excused." ("Excused.", 129th roll call 154)
    const m = /^(Senator [\p{L}'’ .-]+?(?:, Senator [\p{L}'’ .-]+?)*) (?:[Ee]xcused|abstain)\.$/u.exec(sentence);
    if (!m) throw new Error(`a footer sentence the reader cannot read: ${sentence}`);
    said.push(...m[1].split(/,\s*/).map((x) => squash(x.replace(/^Senator /, ''))));
  }
  // every pair number by two members, one under Yea and one under Nay; every pair number printed is used
  const numbersPrinted = [...pairNo.values()].flat().length;
  // with no numbers printed, the one pair is a P and a P*; with numbers, every paired member has one and no P* is used
  if (pairs.length && !numbersPrinted && (pairs.length !== 2 || pairs.filter((p) => p.star).length !== 1)) throw new Error(`${pairs.length} paired members and no pair numbers`);
  if (numbersPrinted && pairs.some((p) => !p.no || p.star)) throw new Error('a pair mark with no pair number');
  // a footnote explaining the pair must name the P* member and the P member, each with the column of their mark
  if (starNotes.length > 1) throw new Error('the vote explains more than one pair');
  if (starNotes.length) {
    const n = starNotes[0];
    const star = pairs.find((p) => p.star);
    const other = pairs.find((p) => !p.star);
    if (!star || !other || pairs.length !== 2) throw new Error('the vote explains a pair it does not mark');
    if (fold(star.label) !== fold(n.star) || fold(other.label) !== fold(n.other)) throw new Error(`the pair footnote names ${n.star} and ${n.other}, not ${star.label} and ${other.label}`);
    if (KIND[star.col] !== n.starVote || KIND[other.col] !== n.otherVote || n.starVote === n.otherVote) throw new Error('the pair footnote and the pair marks disagree on how they would have voted');
  }
  for (const no of new Set(pairs.map((p) => p.no))) {
    const two = pairs.filter((p) => p.no === no);
    if (two.length !== 2 || two[0].col === two[1].col) throw new Error(`pair ${no} is not one Yea and one Nay`);
  }
  if (numbersPrinted && numbersPrinted !== pairs.length) throw new Error(`the vote prints ${numbersPrinted} pair numbers for ${pairs.length} paired members`);
  if (totals.length > 1) throw new Error('the vote prints more than one TOTALS row');
  if (totals.length && totals[0].join() !== [printed.Yea, printed.Nay, printed.Absent, printed.Excused].join()) throw new Error(`the TOTALS row ${totals[0].join('-')} is not the tally`);
  for (const v of ME_SENATE_VOTES) {
    groups[v].sort((a, b) => a.localeCompare(b));
    if (groups[v].length !== printed[v as keyof typeof printed]) throw new Error(`the ${v} group lists ${groups[v].length} members and the tally prints ${printed[v as keyof typeof printed]}`);
  }
  if (said.length !== groups.Excused.length || !said.every((n) => groups.Excused.some((g) => fold(g) === fold(n)))) throw new Error('the members the footer names excused or abstaining are not the members marked Exc');
  if (new Set(all.map(fold)).size !== all.length) throw new Error('a label is printed twice');
  if (all.length > ME_SENATE_SEATS) throw new Error('more members than the Senate has');
  // the members in full, from the saved member list of the same Legislature (the live page is never read here)
  const list = ME_SENATE_LISTS[legislature];
  if (!list) throw new Error(`no Senate member list of the ${ordinal(legislature)} Legislature is saved`);
  const unnamed: { label: string; why: string }[] = [];
  const full = (label: string): string => {
    if (label === 'Mr. President') { unnamed.push({ label, why: 'the vote names the President by office, not by name' }); return label; }
    const ini = / (\p{Lu})\.$/u.exec(label);
    const sur = ini ? label.slice(0, -3) : label;
    const fits = list.names.filter((n) => (dropSuffix(fold(n)) === fold(sur) || dropSuffix(fold(n)).endsWith(` ${fold(sur)}`)) && (!ini || n.startsWith(ini[1])));
    if (fits.length === 1) return fits[0];
    unnamed.push({ label, why: fits.length ? `${fits.length} senators of the list share it (${fits.join(', ')})` : 'no senator of the list has it' });
    return label;
  };
  groups.Paired.sort((a, b) => a.localeCompare(b));
  for (const v of [...ME_SENATE_VOTES, 'Paired' as const]) groups[v] = groups[v].map(full);
  const ord = sess.m[1] === '1st' || sess.m[1] === 'First' ? 'First' : 'Second';
  return { state: 'ME', stateName: 'Maine', chamber: 'Senate', rollNum: r.rollNum, session: meSession(legislature, ord, sess.m[2]), bill: `LD ${r.ld}`, question, date, groups, unnamed };
}

// ── Maine: the Legislative Record, one PDF a chamber a day ─────────────────────────────────────────────────────────────
// lldc.mainelegislature.org (the Law and Legislative Reference Library's digital library; read 2026-11-22, no robots.txt)
// publishes the Legislative Record as a directory listing, /Open/LegRec/<legislature>/<House|Senate>/, one PDF a chamber a
// sitting day: LegRec_2018-07-09_HD_pH1790-1837.pdf (House), LegRec_2021-06-14_SD_pS0915-0963.pdf (Senate; the 130th's
// later files drop the S, LegRec_2022-04-07_SD_p1785-1817.pdf). It is read only for the roll calls whose own PDF the
// legislature's site does not give on an allowed path: the 128th House past roll call 476, and the Senate rows that link
// only a /LawMakerWeb page (every 128th row, most of the 130th's).
//
// Page 1 is the library's cover; page 2 the title page ("Legislative Record House of Representatives" or "Senate
// Legislative Record", "One Hundred and Twenty-Eighth Legislature", "Second Special Session"); every later page prints the
// day at the top ("JOURNAL AND LEGISLATIVE RECORD - HOUSE, July 9, 2018", "LEGISLATIVE RECORD - SENATE, MONDAY, JUNE 14,
// 2021") and its page number at the foot ("H-1825"), and two text columns between. The text is read by position: each
// page's left column top to bottom, then its right (x 300 divides them; nothing prints between 296 and 310), lines joined.
// A roll call prints in the flow of the floor text, and may run on into the next column or page:
//
//   House:  ROLL CALL NO. 729V  YEA - Austin B, Babbidge, …, Madam Speaker.  NAY - Ackley, …  ABSENT - Duchesne, …
//           Yes, 76; No, 67; Absent, 8; Excused, 0.  76 having voted in the affirmative and 67 voted in the negative,
//           with 8 being absent, and accordingly the Veto was SUSTAINED.
//   Senate: ROLL CALL (#338)  YEAS: Senators: BALDACCI, …, PRESIDENT JACKSON  NAYS: Senators: BAILEY, …
//           25 Senators having voted in the affirmative and 10 Senators having voted in the negative, the motion by
//           Senator BALDACCI of Penobscot to ACCEPT the Majority OUGHT NOT TO PASS Report PREVAILED.
//
// A vote is read only when: its number is printed once that day; the last bill the text names before it ("S.P. 123 L.D.
// 805", "(H.P. 1303) (L.D. 1867)", or a veto letter's "vetoing LD 1884") is the bill the address names; each group holds
// the count the tally line (House) and the closing sentence print; the members and the vacancies the sentence states fill
// the chamber's seats; and its question is a vote on the bill or on its Majority report (meQuestionIsRead). The House's
// question is the last "The pending question before the House is …" printed after the roll call before it; the Senate's is
// the motion its closing sentence names ("to ACCEPT the Majority OUGHT NOT TO PASS Report"), or, for a bill read as an
// enactor, the act the sentence records ("was PASSED TO BE ENACTED" is Enactment, "was FINALLY PASSED" Final Passage).
// Members are printed by surname, a shared one with its initial ("Austin B"), the presiding officer by office: the House is
// named from the saved roster of the Legislature (meNameHouse), the Senate from its saved member list, as the PDFs are.
//
// The address is the day's file, with the roll call and the bill after a #: …/LegRec_2021-06-14_SD_pS0915-0963.pdf#RC338-LD805.

const ME_RECORD_URL = /^https:\/\/lldc\.mainelegislature\.org\/Open\/LegRec\/(12[7-9]|1[3-9]\d)\/(House|Senate)\/LegRec_(\d{4})-(\d{2})-(\d{2})_(HD|SD)_p[HS]?\d{3,4}(?:-\d{3,4})?\.pdf#RC([1-9]\d{0,3})-LD([1-9]\d{0,3})$/;
/** The Legislature as the title page spells it. */
const ME_LEG_WORDS: Record<number, string> = { 127: 'Twenty-Seventh', 128: 'Twenty-Eighth', 129: 'Twenty-Ninth', 130: 'Thirtieth', 131: 'Thirty-First', 132: 'Thirty-Second' };
/** The Nth Legislature sits from its swearing-in in December of an even year to the end of the second year after. */
const meInLegislature = (day: string, legislature: number): boolean => day >= `${2 * legislature + 1760}-12-01` && day <= `${2 * legislature + 1762}-12-31`;
const ME_COVER = 'MAINE STATE LEGISLATURE The following document is provided by the LAW AND LEGISLATIVE DIGITAL LIBRARY at the Maine State Law and Legislative Reference Library http://legislature.maine.gov/lawlib Reproduced from electronic originals (may include minor formatting differences from printed original)';
const ME_WEEKDAYS = 'MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY|SUNDAY';

/** The address of a roll call in the day's Record. */
export function maineRecordVoteUrl(file: string, rollNum: number, ld: number): string {
  return `${file}#RC${rollNum}-LD${ld}`;
}

/**
 * The day's Record as one text in reading order, checked page by page: the cover, the title page (its Legislature, and
 * the session it names, returned), and on every later page the day at the top and the page number at the foot.
 */
function meRecordText(items: Item[], r: MeVoteRef): { text: string; nth: string; kind: string } {
  const pages = new Map<number, Item[]>();
  for (const i of items) { if (!pages.has(i.page)) pages.set(i.page, []); pages.get(i.page)!.push(i); }
  const flat = (p: number): string => squash(meRows(pages.get(p) ?? []).map((row) => row.text).join(' '));
  if (flat(1) !== ME_COVER) throw new Error('the first page is not the library\'s cover');
  const title = new RegExp(`^(?:${r.chamber === 'House' ? 'Legislative Record House of Representatives' : 'Senate Legislative Record'}) One Hundred and ${ME_LEG_WORDS[r.legislature!] ?? '-'} Legislature State of Maine Daily Edition (First|Second) (Regular|Special) Session beginning (${ME_MONTHS.join('|')}) (\\d{1,2}), (\\d{4}) beginning at [Pp]age [HS]?-?\\d+$`).exec(flat(2).replace(/ ,/g, ',').replace(/(\d) (?=\d)/g, '$1'));
  if (!title) throw new Error(`the title page is not the ${r.chamber}'s Record of the ${ordinal(r.legislature!)} Legislature: ${flat(2).slice(0, 300)}`);
  const began = meDay(Number(title[5]), ME_MONTHS.indexOf(title[3]) + 1, Number(title[4]));
  if (!began || began > r.recordDay! || !meInLegislature(began, r.legislature!)) throw new Error(`the session the title page names began ${began ?? 'on no real day'}, not before ${r.recordDay}`);
  const head = r.chamber === 'House'
    ? new RegExp(`^${r.legislature === 127 ? '' : 'JOURNAL AND '}LEGISLATIVE RECORD - HOUSE, (${ME_MONTHS.join('|')}) (\\d{1,2}), (\\d{4})$`)
    : new RegExp(`^LEGISLATIVE RECORD - SENATE, (?:${ME_WEEKDAYS}), (${ME_MONTHS.join('|').toUpperCase()}) (\\d{1,2}), (\\d{4})$`);
  const foot = r.chamber === 'House' ? /^H-\d{1,4}$/ : /^S-\d{1,4}$/;
  const lines: string[] = [];
  const nums = [...pages.keys()].sort((a, b) => a - b);
  if (nums[0] !== 1 || nums[1] !== 2 || nums.length < 3) throw new Error('the Record has no pages past its title page');
  for (const p of nums.slice(2)) {
    const body: Item[] = [];
    for (const row of meRows(pages.get(p)!)) {
      if (row.y > 740) {
        const h = head.exec(row.text);
        if (!h) throw new Error(`page ${p} prints at its top something the reader cannot read: ${row.text}`);
        const day = meDay(Number(h[3]), ME_MONTHS.findIndex((m) => m.toUpperCase() === h[1].toUpperCase()) + 1, Number(h[2]));
        if (day !== r.recordDay) throw new Error(`page ${p} is of ${day ?? h[0]}, not ${r.recordDay}`);
      } else if (row.y < 45) {
        if (!foot.test(row.text)) throw new Error(`page ${p} prints at its foot something the reader cannot read: ${row.text}`);
      } else body.push(...row.items);
    }
    const gutter = body.find((i) => i.x >= 296 && i.x < 310);
    if (gutter) throw new Error(`page ${p} prints text between the columns: ${gutter.s}`);
    for (const col of [body.filter((i) => i.x < 300), body.filter((i) => i.x >= 310)]) for (const row of meRows(col)) lines.push(row.text);
  }
  // a word broken at a hyphen ("Beebe-" / "Center") is joined; every other line break is a space
  let text = '';
  for (const l of lines) text += text && !(/\p{L}-$/u.test(text) && /^\p{L}/u.test(l)) ? ` ${l}` : l;
  return { text: squash(text).replace(/ ([,.;:])/g, '$1'), nth: title[1], kind: title[2] };
}

/** A Senate label printed in capitals, its office dropped ("PRESIDENT PRO TEMPORE MASON"), with a shared surname's initial. */
const ME_RECORD_SENATOR = /^(?:PRESIDENT (?:PRO TEMPORE )?)?(\p{Lu}[\p{Lu}'’ -]*\p{Lu})(?:,? (\p{Lu})\.)?$/u;
/** The 127th's presiding officer, printed by office and full name ("THE PRESIDENT PRO TEMPORE GARRETT P. MASON", "THE PRESIDENT - MICHAEL D. THIBODEAU"). */
const ME_RECORD_PRESIDING = /^THE PRESIDENT(?: PRO TEMPORE)?(?: -)? (\p{Lu}[\p{Lu}'’-]+)(?: \p{Lu}[\p{Lu}'’.-]*)* (\p{Lu}[\p{Lu}'’-]+)$/u;
/** A House label: a surname of one or more words, a shared one with its initial after a space ("Austin B", "Talbot Ross"). */
const ME_RECORD_HOUSE = /^(\p{Lu}[\p{L}'’ -]*\p{Ll})(?: (\p{Lu}))?$/u;

/** A printed list of members; "None" is an empty one. */
/** A count in words or figures: "No Senator", "no Senators", "none being". */
const meCount = (s: string): number => (/^(?:no|none)$/i.test(s) ? 0 : Number(s));
const meList = (s: string | undefined): string[] => (s === undefined || /^none$/i.test(s.trim()) ? [] : s.split(',').map(squash).filter(Boolean));

/**
 * A House motion "to Concur", read as a vote on the bill only when what it concurs in is the Senate's passage to be
 * engrossed (runner, 2026-12-01, LD 652 of 2015: the House enacted it with no roll call, so its last recorded vote on the
 * bill is the vote to concur in the Senate's "PASSED TO BE ENGROSSED AS AMENDED ... in NON-CONCURRENCE"). Every other
 * concur stays a motion (2026-11-16). `span` is the Record's text from the bill's paper to the roll call: it must say
 * once what came from the Senate, and that must be its passage to be engrossed.
 */
function meConcurQuestion(span: string): string {
  const came = [...span.matchAll(/\bCame from the Senate,? (.+?)(?: thereto)?,? in NON-CONCURRENCE\./g)];
  if (came.length !== 1) return `to Concur (the Record says ${came.length ? `${came.length} times` : 'nowhere'} what came from the Senate)`;
  const what = squash(came[0][1]);
  if (!/^PASSED TO BE ENGROSSED\b/.test(what)) return `to Concur (in: ${what})`;
  return `Concur with the Senate: Passed to be Engrossed${/^PASSED TO BE ENGROSSED AS AMENDED\b/.test(what) ? ' as Amended' : ''}`;
}

function readMaineRecord(body: string, r: MeVoteRef): MeVoteRecord {
  const items = pdfItems(body);
  if (!items) throw new Error('the Record is not a PDF');
  const { text, nth, kind } = meRecordText(items, r);
  const heads = [...text.matchAll(r.chamber === 'House' ? /ROLL CALL NO\. ?(\d+)V?(?= )/g : /ROLL CALL \(#(\d+)\)/g)];
  const mine = heads.filter((h) => Number(h[1]) === r.rollNum);
  if (mine.length !== 1) throw new Error(`the day's Record prints roll call ${r.rollNum} ${mine.length === 0 ? 'nowhere' : `${mine.length} times`}`);
  const at = mine[0].index!;
  const k = heads.indexOf(mine[0]);
  const block = text.slice(at, heads[k + 1]?.index ?? text.length);
  // the bill: the last one the text names before the roll call
  const papers = [...text.slice(0, at).matchAll(/\b[HS]\.P\. \d+\)? \(?L\.D\. (\d+)\b|\bvetoing LD (\d+)\b/g)];
  if (!papers.length) throw new Error('the Record names no bill before the roll call');
  const ld = Number(papers[papers.length - 1][1] ?? papers[papers.length - 1][2]);
  if (ld !== r.ld) throw new Error(`the roll call follows LD ${ld}, not LD ${r.ld}`);
  const date = r.recordDay!;
  const session = meSession(r.legislature!, nth, kind);
  if (r.chamber === 'House') {
    const g = /^ROLL CALL NO\. ?\d+V? YEA - (.*?)\. NAY - (.*?)\.(?: ABSENT - (.*?)\.)?(?: EXCUSED - (.*?)\.)? Yes, (\d+); No, (\d+); Absent, (\d+);(?: Vacant, (\d+);)? Excused, (\d+)\. (\d+) having voted in the affirmative and (\d+) voted in the negative(.*?),? and accordingly (.+?)\./.exec(block);
    if (!g) throw new Error(`a roll call the reader cannot read: ${block.slice(0, 600)}`);
    const mid = /^(?:,? (\d+) vacanc(?:y|ies))?(?:,? with (\d+) being absent)?(?:,? and (\d+) being excused)?$/.exec(g[12]);
    if (!mid) throw new Error(`a closing sentence the reader cannot read: ${g[12]}`);
    const asked = [...text.slice(heads[k - 1]?.index ?? 0, at).matchAll(/The pending question before the House is ['‘’"]?(.+?)[.?]['’"]? All those in favor will vote yes/g)];
    if (!asked.length) throw new Error('the Record prints no pending question before the roll call');
    const asked1 = squash(asked[asked.length - 1][1]);
    const question = /^to Concur$/i.test(asked1) ? meConcurQuestion(text.slice(papers[papers.length - 1].index!, at)) : asked1;
    if (!meQuestionIsRead(question)) throw new Error(`the question is not a vote on the bill: ${question}`);
    const groups = Object.fromEntries([...ME_HOUSE_VOTES, ...ME_SENATE_VOTES, 'Paired'].map((v) => [v, [] as string[]])) as Record<MeVote, string[]>;
    const lists: [MeVote, string | undefined][] = [['Yea', g[1]], ['Nay', g[2]], ['Not voting', g[3]], ['Excused', g[4]]];
    for (const [v, s] of lists) {
      for (const l of meList(s)) {
        const m = ME_RECORD_HOUSE.exec(l);
        if (!m && !ME_SPEAKER.test(l)) throw new Error(`a label the reader cannot read: ${l}`);
        groups[v].push(m && !ME_SPEAKER.test(l) && m[2] ? `${m[1]}, ${m[2]}.` : l);
      }
    }
    const tally: Partial<Record<MeVote, number>> = { Yea: Number(g[5]), Nay: Number(g[6]), 'Not voting': Number(g[7]), Excused: Number(g[9]) };
    const said: Partial<Record<MeVote, number>> = { Yea: Number(g[10]), Nay: Number(g[11]), 'Not voting': Number(mid[2] ?? 0), Excused: Number(mid[3] ?? 0) };
    const vacant = Number(g[8] ?? 0);
    if (Number(mid[1] ?? 0) !== vacant) throw new Error(`the tally prints ${vacant} vacant seats and the sentence ${mid[1] ?? 0}`);
    for (const [v] of lists) {
      if (groups[v].length !== tally[v] || groups[v].length !== said[v]) throw new Error(`the ${v} group lists ${groups[v].length} members, the tally prints ${tally[v]} and the sentence ${said[v]}`);
      groups[v].sort((a, b) => a.localeCompare(b));
    }
    const all = lists.flatMap(([v]) => groups[v]);
    if (new Set(all.map(fold)).size !== all.length) throw new Error('a label is printed twice');
    if (all.length + vacant !== ME_HOUSE_SEATS) throw new Error(`${all.length} members and ${vacant} vacant seats are not the House's ${ME_HOUSE_SEATS}`);
    return meNameHouse({ state: 'ME', stateName: 'Maine', chamber: 'House', rollNum: r.rollNum, session, bill: `LD ${r.ld}`, question, date, groups }, r.legislature!);
  }
  // the four lists ("Senators: None" for an empty one), then the closing sentence
  const g = /^ROLL CALL \(#\d+\) YEAS: Senators?: (.*?) NAYS: Senators?: (.*?)(?: ABSENT: Senators?: (.*?))?(?: EXCUSED: Senators?: (.*?))? (?=(?:\d+|No) Senators? having voted in the affirmative|This being an Emergency Measure)/.exec(block);
  if (!g) throw new Error(`a roll call the reader cannot read: ${block.slice(0, 600)}`);
  const close = block.slice(g[0].length);
  // the counts: "25 Senators having voted in the affirmative and 10 Senators having voted in the negative, with 4 Senators
  // being excused, …", or an emergency measure's "This being an Emergency Measure and having received the affirmative vote
  // of 32 Members of the Senate, with 2 Senators having voted in the negative, and 32 being more than two-thirds of the
  // entire elected Membership of the Senate, was PASSED TO BE ENACTED"
  const BEING = '(?:,? (?:with |and )?(\\d+) Senators? being (absent|excused))?(?:,? and (\\d+) Senators? being (absent|excused))?';
  const plain = new RegExp(`^(\\d+|No) Senators? having voted in the affirmative and (\\d+|no) Senators? having voted in the negative${BEING}, (.*)$`).exec(close);
  const emer = new RegExp(`^This being an Emergency Measure and having received the affirmative vote of (\\d+) Members? of the Senate, with (\\d+|no) Senators? having voted in the negative${BEING}, and (\\d+) being (more|less) than two-thirds of the entire elected Membership of the Senate, (was PASSED TO BE ENACTED|FAILED (?:OF )?ENACTMENT)\\b`).exec(close);
  const c = plain ?? emer;
  if (!c) throw new Error(`a closing sentence the reader cannot read: ${close.slice(0, 300)}`);
  let question: string;
  if (emer) {
    if (Number(emer[7]) !== Number(emer[1]) || (emer[8] === 'more') !== /^was/.test(emer[9])) throw new Error(`the emergency sentence's two-thirds clause does not fit its count: ${close.slice(0, 300)}`);
    question = 'Emergency Enactment';
  } else {
    const rest = plain![7];
    // the motion it names; an act it records; a veto vote; or the Majority report it records accepted
    const motion = /^the motion by Senator [\p{L}'’. -]+? of [\p{L}. ]+? to (.+?),? (PREVAILED|FAILED)\./u.exec(rest);
    const act = /^(?:this Bill )?(?:was (PASSED TO BE ENACTED|FINALLY PASSED)|(FAILED) ENACTMENT)\b/.exec(rest);
    const veto = /^and (\d+|none) being (more|less) than two-thirds of the (?:members|Membership) present and voting, it was the vote of the Senate that the veto of the Governor be (OVERRIDDEN|SUSTAINED)\b/.exec(rest);
    const report = /^the (Majority [^.]+? Report) ACCEPTED\b/.exec(rest);
    if (motion) question = squash(motion[1].replace(/,? (?:in )?(?:NON-)?CONCURRENCE,?$/i, ''));
    else if (act) question = act[1] === 'FINALLY PASSED' ? 'Final Passage' : 'Enactment';
    else if (veto) {
      if (meCount(veto[1]) !== meCount(plain![1]) || (veto[2] === 'more') !== (veto[3] === 'OVERRIDDEN')) throw new Error(`the veto sentence's two-thirds clause does not fit its count: ${rest.slice(0, 300)}`);
      question = 'Shall this Bill become law notwithstanding the objections of the Governor';
    } else if (report) question = `ACCEPT the ${report[1]}`;
    else throw new Error(`a closing sentence the reader cannot read: ${rest.slice(0, 300)}`);
  }
  if (!meQuestionIsRead(question)) throw new Error(`the question is not a vote on the bill: ${question}`);
  const groups = Object.fromEntries([...ME_SENATE_VOTES, 'Paired'].map((v) => [v, [] as string[]])) as Record<MeVote, string[]>;
  const lists: [MeVote, string | undefined][] = [['Yea', g[1]], ['Nay', g[2]], ['Absent', g[3]], ['Excused', g[4]]];
  // a group the sentence does not count (an emergency measure's sentence counts no one excused, 130th roll call 305) is
  // closed by the seats instead: then every seat must be filled
  const said: Partial<Record<MeVote, number>> = { Yea: meCount(c[1]), Nay: meCount(c[2]) };
  for (const [n, w] of [[c[3], c[4]], [c[5], c[6]]]) if (n !== undefined) said[w === 'absent' ? 'Absent' : 'Excused'] = Number(n);
  if (plain) for (const v of ['Absent', 'Excused'] as const) said[v] ??= 0;
  if (c[4] && c[4] === c[6]) throw new Error('the sentence counts one group twice');
  const list = ME_SENATE_LISTS[r.legislature!];
  if (!list) throw new Error(`no Senate member list of the ${ordinal(r.legislature!)} Legislature is saved`);
  const unnamed: { label: string; why: string }[] = [];
  const all: string[] = [];
  for (const [v, s] of lists) {
    for (const l of meList(s)) {
      // the presiding officer by full name: the family name, and the first given name in full
      const pr = ME_RECORD_PRESIDING.exec(l);
      const m = pr ? [l, pr[2], undefined] as const : ME_RECORD_SENATOR.exec(l);
      if (!m) throw new Error(`a label the reader cannot read: ${l}`);
      all.push(`${m[1]}${m[2] ? ` ${m[2]}.` : ''}`);
      const fits = list.names.filter((n) => (dropSuffix(fold(n)) === fold(m[1]) || dropSuffix(fold(n)).endsWith(` ${fold(m[1])}`)) && (!m[2] || n.startsWith(m[2]))
        && (!pr || fold(n).startsWith(`${fold(pr[1])} `)));
      if (fits.length === 1) groups[v].push(fits[0]); else {
        unnamed.push({ label: l, why: fits.length ? `${fits.length} senators of the list share it (${fits.join(', ')})` : 'no senator of the list has it' });
        groups[v].push(l);
      }
    }
    if (said[v] !== undefined && groups[v].length !== said[v]) throw new Error(`the ${v} group lists ${groups[v].length} members and the sentence ${said[v]}`);
    groups[v].sort((a, b) => a.localeCompare(b));
  }
  if (new Set(all.map(fold)).size !== all.length) throw new Error('a label is printed twice');
  if (new Set(ME_SENATE_VOTES.flatMap((v) => groups[v]).map(fold)).size !== all.length) throw new Error('two labels name one senator');
  // the sentence prints no vacancies: fewer members than seats is read only when the sentence counts every group (the
  // 130th's Hancock seat was empty from Senator Luchini's resignation in 2022, so its April votes list 34)
  const uncounted = ME_SENATE_VOTES.filter((v) => said[v] === undefined);
  if (all.length > ME_SENATE_SEATS || (uncounted.length && all.length !== ME_SENATE_SEATS)) throw new Error(`${all.length} members are not the Senate's ${ME_SENATE_SEATS}${uncounted.length ? `, and the sentence does not count the ${uncounted.join(' or ')} group` : ''}`);
  unnamed.sort((a, b) => a.label.localeCompare(b.label));
  return { state: 'ME', stateName: 'Maine', chamber: 'Senate', rollNum: r.rollNum, session, bill: `LD ${r.ld}`, question, date, groups, unnamed };
}

const ME_SAID: Record<MeVote, string> = { Yea: 'voted Yea', Nay: 'voted Nay', 'Not voting': 'did not vote', Absent: 'was absent', Excused: 'was excused', Restricted: 'was restricted from voting', Paired: 'was paired' };

export function renderMaineVote(v: MeVoteRecord): string {
  const kinds = meVotes(v.chamber);
  return [
    `Maine ${v.chamber} roll call ${v.rollNum} (${v.session}), ${v.bill}, ${v.date}.`,
    `Question: ${v.question}`,
    kinds.map((k) => `${k} ${v.groups[k].length}`).join('; ') + '.',
    ...kinds.map((k) => `${k} (${v.groups[k].length}): ${v.groups[k].join('; ')}`.trim()),
    ...(v.groups.Paired?.length ? [`Paired (${v.groups.Paired.length}): ${v.groups.Paired.join('; ')}`] : []),
  ].join('\n');
}

const ME_SESSION_RE = '\\d{3}(?:st|nd|rd|th) Legislature, (?:First|Second|Third|Fourth) (?:Regular|Special) Session';
const ME_RENDER_HEAD = new RegExp(`^Maine (House|Senate) roll call (\\d+) \\((${ME_SESSION_RE})\\), (LD \\d+), (\\d{4}-\\d{2}-\\d{2})\\.$`);

function parseMaineRender(text: string, url: string): MeVoteRecord | null {
  const r = parseMaineVoteUrl(url);
  const rows = text.split('\n');
  const h = ME_RENDER_HEAD.exec(rows[0] ?? '');
  const q = /^Question: (.+)$/.exec(rows[1] ?? '');
  if (!r || !h || !q) return null;
  const kinds = meVotes(r.chamber);
  // a Paired row may follow the Senate's four
  const paired = r.chamber === 'Senate' && rows.length === 4 + kinds.length ? /^Paired \((\d+)\):(.*)$/.exec(rows[3 + kinds.length]) : null;
  if (rows.length !== 3 + kinds.length && !paired) return null;
  if (h[1] !== r.chamber || Number(h[2]) !== r.rollNum || h[4] !== `LD ${r.ld}`) return null;
  if (r.legislature !== undefined && !h[3].startsWith(`${ordinal(r.legislature)} Legislature, `)) return null;
  const groups = Object.fromEntries([...ME_HOUSE_VOTES, ...ME_SENATE_VOTES, 'Paired'].map((v) => [v, [] as string[]])) as Record<MeVote, string[]>;
  for (const [i, v] of kinds.entries()) {
    const m = new RegExp(`^${v} \\((\\d+)\\):(.*)$`).exec(rows[3 + i]);
    if (!m) return null;
    groups[v] = m[2].split(';').map((s) => s.trim()).filter(Boolean);
    if (groups[v].length !== Number(m[1])) return null;
  }
  if (rows[2] !== kinds.map((v) => `${v} ${groups[v].length}`).join('; ') + '.') return null;
  if (paired) {
    groups.Paired = paired[2].split(';').map((x) => x.trim()).filter(Boolean);
    if (!groups.Paired.length || groups.Paired.length !== Number(paired[1])) return null;
  }
  return { state: 'ME', stateName: 'Maine', chamber: r.chamber, rollNum: r.rollNum, session: h[3], bill: h[4], date: h[5], question: q[1], groups };
}

const ME_LINE = new RegExp(`^Maine (House|Senate) roll call (\\d+) \\((${ME_SESSION_RE})\\), (LD \\d+) - (.+) \\((\\d{4}-\\d{2}-\\d{2})\\): (.+?) (voted Yea|voted Nay|did not vote|was absent|was excused|was restricted from voting)\\.$`);

export function formatMaineVoteLine(l: MeVoteLine): string {
  return `Maine ${l.chamber} roll call ${l.rollNum} (${l.session}), ${l.bill} - ${l.question} (${l.date}): ${l.name} ${ME_SAID[l.vote]}.`;
}

function parseMaineLine(text: string): MeVoteLine | null {
  const m = ME_LINE.exec(text.trim());
  if (!m) return null;
  const chamber = m[1] as Chamber;
  const vote = meVotes(chamber).find((v) => ME_SAID[v] === m[8]);
  if (!vote) return null;
  return { state: 'ME', stateName: 'Maine', chamber, rollNum: Number(m[2]), session: m[3], bill: m[4], question: m[5], date: m[6], name: m[7].trim(), vote };
}

/**
 * A 131st-on House label ("Abdi, M.H.") fits by surname and initials. A senator, and a 128th to 130th House member, is
 * rendered in full from the member list or roster ("Donna Bailey"); one they did not name stays a bare surname (or "Austin,
 * B."), which fits no one.
 */
const meFits = (r: Pick<MeVoteRecord, 'chamber' | 'session'>, printed: string, lastName: string, fullName: string): boolean =>
  (r.chamber === 'House' && Number(r.session.slice(0, 3)) >= 131 ? stateLabelFits(printed, lastName, fullName) : fullNameLabelFits(printed, lastName, fullName));

function verifyMaineLine(line: string, url: string, text: string, lastName: string, fullName: string): SnippetVerdict {
  const l = parseMaineLine(line);
  const r = parseMaineRender(text, url);
  if (!l || !r) return { verdict: 'snippet_not_found' };
  if (l.rollNum !== r.rollNum || l.chamber !== r.chamber || l.session !== r.session || l.bill !== r.bill || l.date !== r.date) return { verdict: 'snippet_not_found' };
  if (normalizeText(l.question) !== normalizeText(r.question)) return { verdict: 'snippet_not_found' };
  if (!r.groups[l.vote].some((n) => sameLabel(n, l.name))) return { verdict: 'snippet_not_found' };
  const fits = meVotes(r.chamber).flatMap((v) => r.groups[v]).filter((n) => meFits(r, n, lastName, fullName));
  if (fits.length !== 1 || !sameLabel(fits[0], l.name)) return { verdict: 'name_not_present' };
  return { verdict: 'verified', matchOffset: 0 };
}

// ── California: the Legislature's PUBINFO bulk download, cited on the bill's leginfo Votes page ──────────────────────────
// Read 2026-11-20. The vote pages (leginfo.legislature.ca.gov/faces/billVotesClient.xhtml?bill_id=...) answer our bot with a
// Cloudflare 403 and that host's robots.txt says "Disallow: /" to every crawler (KNOWN_DISALLOW_HOSTS), so they are never
// fetched. The Legislature's own bulk download, PUBINFO (downloads.leginfo.legislature.ca.gov: open, no key, no robots.txt,
// no terms), holds the same votes: BILL_SUMMARY_VOTE_TBL one row per vote (location, time, sequence, motion, ayes, noes,
// abstain, result), BILL_DETAIL_VOTE_TBL one row per member's vote (AYE, NOE, ABS) by the member's label ("Gabriel"),
// BILL_MOTION_TBL the motion's text, LEGISLATOR_TBL each member of the session by that label (author_name) with first and
// last name. The runner's rule (2026-11-20): read each session's zip once and keep it current with the daily change files.
// scripts/stage5/openstates/ca_pubinfo.py keeps that copy (only the vote and member tables, read by range requests) and
// writes one file per bill and one member list per session, under CA_PUBINFO_DIR. Those are the documents read here, as
//   pubinfo:2025/bills/202520260AB1127.json    the bill's vote summaries, member votes and motion texts
//   pubinfo:2025/legislators.json              the session's members
// (runner's standing answer: cite a page a person can read, verify from the legislature's data). The page a person opens
// lists every vote of the bill, so the vote is named after a #: its day, location, motion id and sequence number:
//   https://leginfo.legislature.ca.gov/faces/billVotesClient.xhtml?bill_id=202520260AB1127#2025-09-13-AFLOOR-187240-1186
// That page prints each member by the same label. A vote is read only when exactly one summary row of the bill fits the
// fragment, it is a floor vote (AFLOOR, SFLOOR), its motion is a vote on the bill (caQuestionIsOnTheBill), each kind's count
// of member rows equals the summary's, every member row is of that vote's exact time, no label is listed twice and the total
// fits the chamber (80 / 40). A member is named by the one legislator of the session and chamber whose label it is; a label
// the list does not hold (2025 Senate "Weber", 4 votes) is kept as printed and gives no line. The render prints no party (the
// member table has one; it is never read):
//
//   California Assembly vote of 2025-09-13 (2025-2026), AB 1127, AFLOOR 187240 1186.
//   Question: AB 1127 GABRIEL Concurrence in Senate Amendments, passed
//   Aye 54; No 16; No vote recorded 10.
//   Aye (54): Jesse Gabriel; …
//   California Assembly vote of 2025-09-13 (2025-2026), AB 1127 - AB 1127 GABRIEL Concurrence in Senate Amendments, passed: Jesse Gabriel voted Aye.

export const CA_VOTES = ['Aye', 'No', 'No vote recorded'] as const;
export type CaVote = (typeof CA_VOTES)[number];
const CA_CODE: Record<string, CaVote> = { AYE: 'Aye', NOE: 'No', ABS: 'No vote recorded' };
const CA_SITE = 'https://leginfo.legislature.ca.gov/faces/billVotesClient.xhtml?bill_id=';
/** The documents are files on this machine: no request is made, so no wait. */
const CA_GAP_MS = 0;
const CA_SIZE: Record<Chamber, number> = { House: 80, Senate: 40 };
const CA_TYPES = '(?:AB|SB|ACR|SCR|AJR|SJR|ACA|SCA|HR|SR)';
const CA_URL = new RegExp(`^https://leginfo\\.legislature\\.ca\\.gov/faces/billVotesClient\\.xhtml\\?bill_id=((20\\d{2})(20\\d{2})([0-9])(${CA_TYPES})([1-9]\\d{0,4}))#(\\d{4}-\\d{2}-\\d{2})-(AFLOOR|SFLOOR)-([1-9]\\d{0,9})-([1-9]\\d{0,6})$`);
export const CA_DOC = 'pubinfo:';

export interface CaVoteRef { state: 'CA'; stateName: 'California'; billId: string; year: number; session: string; bill: string; date: string; location: 'AFLOOR' | 'SFLOOR'; motionId: string; seq: string }
export interface CaVoteRecord { state: 'CA'; stateName: 'California'; chamber: Chamber; session: string; billId: string; bill: string; location: string; motionId: string; seq: string; question: string; date: string; groups: Record<CaVote, string[]>; labels: Record<CaVote, string[]> }
export interface CaVoteLine { state: 'CA'; stateName: 'California'; chamber: Chamber; session: string; bill: string; question: string; date: string; name: string; vote: CaVote }

/** "2025-2026", or "2023-2024 Special Session 1": the session as Open States names it, read from the bill id. */
function caSessionName(y1: string, y2: string, n: string): string {
  return `${y1}-${y2}${n === '0' ? '' : ` Special Session ${n}`}`;
}

export function parseCaliforniaVoteUrl(url: string): CaVoteRef | null {
  const m = CA_URL.exec(url.trim());
  if (!m || Number(m[3]) !== Number(m[2]) + 1 || Number(m[2]) % 2 !== 1) return null;
  return { state: 'CA', stateName: 'California', billId: m[1], year: Number(m[2]), session: caSessionName(m[2], m[3], m[4]), bill: `${m[5]} ${m[6]}`,
    date: m[7], location: m[8] as 'AFLOOR' | 'SFLOOR', motionId: m[9], seq: m[10] };
}

/** PUBINFO's bill id: "20252026" + session number (0 regular, n the nth special session) + "AB1127". */
export function californiaBillId(sessionYears: string, specialSession: number, type: string, num: number): string {
  return `${sessionYears}${specialSession}${type.toUpperCase()}${num}`;
}

/** The address a vote is cited on: the bill's Votes page on leginfo, the vote after a #. */
export function californiaVoteUrl(billId: string, voteDateTime: string, location: string, motionId: string, seq: string): string {
  return `${CA_SITE}${billId}#${voteDateTime.slice(0, 10)}-${location}-${motionId}-${seq}`;
}

/** The local documents (under CA_PUBINFO_DIR) one bill's votes are read from: the bill's file, the session's members. */
export function californiaBillDoc(billId: string): string { return `${CA_DOC}${billId.slice(0, 4)}/bills/${billId}.json`; }
function californiaDocs(r: CaVoteRef): string[] {
  return [californiaBillDoc(r.billId), `${CA_DOC}${r.year}/legislators.json`];
}

/**
 * Is a California floor motion a vote on the bill? Third reading (and the other chamber's third reading of it), concurrence
 * in the other chamber's amendments ("Unfinished Business ... Concurrence"), a consent calendar, passage without reference to
 * file, a conference report, and the Assembly's "Third Reading Urgency" (the bill and its urgency clause in one roll call).
 * Not: the Senate's separate vote on an urgency clause, a vote on an amendment or to lay one on the table, to reconsider, to
 * appeal the chair, to suspend the rules, to re-refer, to adjourn, to postpone, to take a bill from the inactive file, and a
 * motion the text gives no reading for (a resolution's "HR 2 RENDON By CALDERON").
 */
export function caQuestionIsOnTheBill(motion: string): boolean {
  const s = squash(motion);
  if (/\b(?:reconsider\w*|motion|amend(?:ment)?s? by|amend by|amendment set|set #\s*\d|lay on (?:the )?table|urgency clause|appeal the decision|re-?refer|suspend the rules|adjourn|postpone|inactive file|final form)\b/i.test(s)) return false;
  return /\b(?:third reading|3rd reading|second reading|2nd reading|concurrence|consent|w\/o ref\. to file|conference report)\b/i.test(s);
}

interface CaSummary { location_code: string; vote_date_time: string; vote_date_seq: string; motion_id: string; ayes: string | null; noes: string | null; abstain: string | null; vote_result: string | null }
interface CaDetail { location_code: string; legislator_name: string; vote_date_time: string; vote_date_seq: string; vote_code: string | null; motion_id: string }
interface CaBillDoc { bill_id: string; summary: CaSummary[]; detail: CaDetail[]; motions: Record<string, string | null> }
interface CaMember { session_year: string; house_type: string; author_name: string | null; first_name: string | null; last_name: string | null; name_suffix: string | null }

/** A bill's PUBINFO file (ca_pubinfo.py index). Throws when it is not one. */
export function caBillDoc(body: string): CaBillDoc {
  const j = JSON.parse(body) as CaBillDoc;
  if (!j || typeof j.bill_id !== 'string' || !Array.isArray(j.summary) || !Array.isArray(j.detail) || !j.motions || typeof j.motions !== 'object') throw new Error('not a PUBINFO bill file');
  return j;
}

const caInt = (v: string | null): number => (v !== null && /^\d+$/.test(v) ? Number(v) : NaN);

function readCalifornia(bodies: string[], r: CaVoteRef): CaVoteRecord | { refused: string } {
  const fail = (refused: string): { refused: string } => ({ refused });
  if (bodies.length !== 2) return fail('not a bill file and a member list');
  const b = caBillDoc(bodies[0]);
  const legs = JSON.parse(bodies[1]) as CaMember[];
  if (!Array.isArray(legs)) return fail('the member list is not a list');
  if (b.bill_id !== r.billId) return fail(`the bill file is of ${b.bill_id}, not ${r.billId}`);
  const fits = b.summary.filter((s) => s.location_code === r.location && s.vote_date_time.slice(0, 10) === r.date && s.motion_id === r.motionId && s.vote_date_seq === r.seq);
  if (fits.length !== 1) return fail(`${fits.length} votes of the bill fit the address`);
  const s = fits[0];
  const ch: Chamber = r.location === 'AFLOOR' ? 'House' : 'Senate';
  const motion = squash(b.motions[s.motion_id] ?? '');
  if (!motion) return fail('the vote has no motion text');
  if (!caQuestionIsOnTheBill(motion)) return fail(`the question is not a vote on the bill: ${motion}`);
  const result = s.vote_result === '(PASS)' ? 'passed' : s.vote_result === '(FAIL)' ? 'failed' : null;
  if (!result) return fail(`a result the reader does not know: ${s.vote_result}`);
  const tally: Record<CaVote, number> = { Aye: caInt(s.ayes), No: caInt(s.noes), 'No vote recorded': caInt(s.abstain) };
  if (CA_VOTES.some((k) => Number.isNaN(tally[k]))) return fail('the vote prints no tally');
  const labels = Object.fromEntries(CA_VOTES.map((k) => [k, [] as string[]])) as Record<CaVote, string[]>;
  for (const d of b.detail) {
    if (d.location_code !== s.location_code || d.motion_id !== s.motion_id || d.vote_date_seq !== s.vote_date_seq || d.vote_date_time.slice(0, 10) !== r.date) continue;
    if (d.vote_date_time !== s.vote_date_time) return fail(`a member row of another time: ${d.legislator_name}`);
    const kind = CA_CODE[d.vote_code ?? ''];
    if (!kind) return fail(`a kind of vote the reader does not know: ${d.vote_code}`);
    const label = squash(d.legislator_name ?? '');
    if (!label) return fail('a member row names no member');
    labels[kind].push(label);
  }
  // Aye and No must be the summary's counts. No vote recorded is counted from the member rows, as leginfo's Votes page
  // prints it: the summary's "abstain" figure differs from the rows on 357 of 43,971 floor votes of 2015-2026 (AB 3064
  // of 2024: summary 4, rows and page 11), while Aye and No differ on 1 (which stays refused).
  for (const k of ['Aye', 'No'] as const) if (labels[k].length !== tally[k]) return fail(`the ${k} group lists ${labels[k].length} members and the tally prints ${tally[k]}`);
  const all = CA_VOTES.flatMap((k) => labels[k]);
  if (all.length > CA_SIZE[ch]) return fail('more members than the chamber has');
  if (new Set(all.map(fold)).size !== all.length) return fail('a member is listed twice');
  const sy = r.billId.slice(0, 8);
  const house = ch === 'House' ? 'A' : 'S';
  // keyed by the label exactly as the member list prints it: 2025 lists Anamarie Ávila Farías twice, as "Ávila Farías" and
  // as "Avila Farias", and the votes print the first
  const byLabel = new Map<string, string[]>();
  for (const l of legs) {
    if (l.session_year !== sy) return fail('the member list is of another session');
    if (l.house_type !== house || !l.author_name || !l.first_name || !l.last_name) continue;
    // a generational suffix is part of the name ("José Luis Solache Jr."); a degree is not ("Steven Choi" for the
    // list's "Ph.D."), and no roster name carries one
    const suffix = /^(?:Jr|Sr|I{2,3}|IV|V)\.?$/i.test(l.name_suffix ?? '') ? ` ${l.name_suffix}` : '';
    const name = squash(`${l.first_name} ${l.last_name}${suffix}`);
    const k = squash(l.author_name);
    byLabel.set(k, [...new Set([...(byLabel.get(k) ?? []), name])]);
  }
  if (!byLabel.size) return fail('the member list holds no member of the chamber');
  const nameOf = (label: string): string => { const n = byLabel.get(label) ?? []; return n.length === 1 ? n[0] : label; };
  const groups = Object.fromEntries(CA_VOTES.map((k) => [k, labels[k].map(nameOf)])) as Record<CaVote, string[]>;
  const names = CA_VOTES.flatMap((k) => groups[k]).map(fold);
  if (new Set(names).size !== names.length) return fail('two members render as one name');
  return { state: 'CA', stateName: 'California', chamber: ch, session: r.session, billId: r.billId, bill: r.bill, location: r.location, motionId: r.motionId, seq: r.seq,
    question: `${motion}, ${result}`, date: r.date, groups, labels };
}

const CA_CHAMBER: Record<Chamber, string> = { House: 'Assembly', Senate: 'Senate' };
const CA_SAID: Record<CaVote, string> = { Aye: 'voted Aye', No: 'voted No', 'No vote recorded': 'had no vote recorded' };

export function renderCaliforniaVote(v: CaVoteRecord): string {
  return [
    `California ${CA_CHAMBER[v.chamber]} vote of ${v.date} (${v.session}), ${v.bill}, ${v.location} ${v.motionId} ${v.seq}.`,
    `Question: ${v.question}`,
    CA_VOTES.map((k) => `${k} ${v.groups[k].length}`).join('; ') + '.',
    ...CA_VOTES.map((k) => `${k} (${v.groups[k].length}): ${v.groups[k].join('; ')}`.trim()),
  ].join('\n');
}

const CA_RENDER_HEAD = /^California (Assembly|Senate) vote of (\d{4}-\d{2}-\d{2}) \((20\d{2}-20\d{2}(?: Special Session \d)?)\), ([A-Z]{2,3} \d{1,5}), (AFLOOR|SFLOOR) (\d+) (\d+)\.$/;

function parseCaliforniaRender(text: string, url: string): Omit<CaVoteRecord, 'labels'> | null {
  const r = parseCaliforniaVoteUrl(url);
  const rows = text.split('\n');
  const h = CA_RENDER_HEAD.exec(rows[0] ?? '');
  const q = /^Question: (.+)$/.exec(rows[1] ?? '');
  if (!r || !h || !q || rows.length !== 3 + CA_VOTES.length) return null;
  if (h[2] !== r.date || h[3] !== r.session || h[4] !== r.bill || h[5] !== r.location || h[6] !== r.motionId || h[7] !== r.seq) return null;
  if ((h[1] === 'Assembly') !== (r.location === 'AFLOOR')) return null;
  const groups = {} as Record<CaVote, string[]>;
  for (const [i, v] of CA_VOTES.entries()) {
    const m = /^([A-Za-z ]+) \((\d+)\):(.*)$/.exec(rows[3 + i]);
    if (!m || m[1] !== v) return null;
    groups[v] = m[3].split(';').map((s) => s.trim()).filter(Boolean);
    if (groups[v].length !== Number(m[2])) return null;
  }
  if (rows[2] !== CA_VOTES.map((v) => `${v} ${groups[v].length}`).join('; ') + '.') return null;
  return { state: 'CA', stateName: 'California', chamber: h[1] === 'Assembly' ? 'House' : 'Senate', session: r.session, billId: r.billId, bill: r.bill,
    location: r.location, motionId: r.motionId, seq: r.seq, date: h[2], question: q[1], groups };
}

const CA_LINE = /^California (Assembly|Senate) vote of (\d{4}-\d{2}-\d{2}) \((20\d{2}-20\d{2}(?: Special Session \d)?)\), ([A-Z]{2,3} \d{1,5}) - (.+): (.+?) (voted Aye|voted No|had no vote recorded)\.$/;

export function formatCaliforniaVoteLine(l: CaVoteLine): string {
  return `California ${CA_CHAMBER[l.chamber]} vote of ${l.date} (${l.session}), ${l.bill} - ${l.question}: ${l.name} ${CA_SAID[l.vote]}.`;
}

function parseCaliforniaLine(text: string): CaVoteLine | null {
  const m = CA_LINE.exec(text.trim());
  const vote = m ? CA_VOTES.find((v) => CA_SAID[v] === m[7]) : undefined;
  if (!m || !vote) return null;
  return { state: 'CA', stateName: 'California', chamber: m[1] === 'Assembly' ? 'House' : 'Senate', date: m[2], session: m[3], bill: m[4], question: m[5], name: m[6].trim(), vote };
}

function verifyCaliforniaLine(line: string, url: string, text: string, lastName: string, fullName: string): SnippetVerdict {
  const l = parseCaliforniaLine(line);
  const r = parseCaliforniaRender(text, url);
  if (!l || !r) return { verdict: 'snippet_not_found' };
  if (l.chamber !== r.chamber || l.session !== r.session || l.bill !== r.bill || l.date !== r.date) return { verdict: 'snippet_not_found' };
  if (normalizeText(l.question) !== normalizeText(r.question)) return { verdict: 'snippet_not_found' };
  if (!r.groups[l.vote].some((n) => sameLabel(n, l.name))) return { verdict: 'snippet_not_found' };
  const fits = CA_VOTES.flatMap((v) => r.groups[v]).filter((n) => fullNameLabelFits(n, lastName, fullName));
  if (fits.length !== 1 || !sameLabel(fits[0], l.name)) return { verdict: 'name_not_present' };
  return { verdict: 'verified', matchOffset: 0 };
}

function maineLinesFor(url: string, text: string, lastName: string, fullName: string): string[] {
  const r = parseMaineRender(text, url);
  if (!r) return [];
  const out: string[] = [];
  for (const vote of meVotes(r.chamber)) {
    for (const name of r.groups[vote]) {
      if (meFits(r, name, lastName, fullName)) out.push(formatMaineVoteLine({ ...r, name, vote }));
    }
  }
  return out.length === 1 ? out : [];
}

function californiaLinesFor(url: string, text: string, lastName: string, fullName: string): string[] {
  const r = parseCaliforniaRender(text, url);
  if (!r) return [];
  const out: string[] = [];
  for (const vote of CA_VOTES) {
    for (const name of r.groups[vote]) {
      if (fullNameLabelFits(name, lastName, fullName)) out.push(formatCaliforniaVoteLine({ ...r, name, vote }));
    }
  }
  return out.length === 1 ? out : [];
}

/** The vote an address names, read from its PDF (and, for the Senate, the member list). Null when any check fails. */
export function readMaineVote(bodies: string[], url: string): MeVoteRecord | null {
  const v = explainMaineVote(bodies, url);
  return 'refused' in v ? null : v;
}

/** As readMaineVote, with the reason a vote is refused: for the fetch tool's report and the tests. */
export function explainMaineVote(bodies: string[], url: string): MeVoteRecord | { refused: string } {
  const r = parseMaineVoteUrl(url);
  if (!r) return { refused: 'not a Maine vote address' };
  if (bodies.length !== maineDocs(r).length) return { refused: 'not the vote and its documents' };
  try { return r.recordDay ? readMaineRecord(bodies[0], r) : r.chamber === 'House' ? readMaineHouse(bodies[0], r) : readMaineSenate(bodies, r); } catch (e) { return { refused: e instanceof Error ? e.message : String(e) }; }
}

/** The vote an address names, read from the PUBINFO bill file and member list. Null when any check fails. */
export function readCaliforniaVote(bodies: string[], url: string): CaVoteRecord | null {
  const v = explainCaliforniaVote(bodies, url);
  return 'refused' in v ? null : v;
}

/** As readCaliforniaVote, with the reason a vote is refused: for the fetch tool's report and the tests. */
export function explainCaliforniaVote(bodies: string[], url: string): CaVoteRecord | { refused: string } {
  const r = parseCaliforniaVoteUrl(url);
  if (!r) return { refused: 'not a California vote address' };
  try { return readCalifornia(bodies, r); } catch (e) { return { refused: `the reader failed: ${e instanceof Error ? e.message : e}` }; }
}

// ── Hawaii: one bill page holds every vote of the bill ───────────────────────────────────────────────────────────────
// www.capitol.hawaii.gov answers our reader 403 (a Cloudflare bot check, 2026-11-20). data.capitol.hawaii.gov serves the
// same site with an open robots.txt (User-agent: * Allow: /; only *.axd is disallowed); the runner allowed reading it and
// ruled that a vote is cited on www.capitol.hawaii.gov, the address a person opens, and read from the same path on the
// data host (2026-11-21). The bill status page (/session/measure_indiv.aspx?billtype=HB&billnumber=2033&year=2026; a past
// year redirects to /session/archives/measure_indiv_Archives.aspx with the same query) lists every action of the bill,
// one table row each: day, chamber letter, status text. A floor vote is one row:
//
//   House:  "Passed Third Reading with none voting aye with reservations; Representative(s) Amato voting no (1) and
//            Representative(s) Perruso excused (1).  Transmitted to Senate."
//   Senate: "Report adopted; Passed Third Reading, as amended (SD 2). Ayes, 24; Aye(s) with reservations: none . Noes, 1
//            (Senator(s) Awa). Excused, 0 (none).  Transmitted to House."
//
// Members who voted no, voted aye with reservations or were excused are named, by family name ("Lee, C.", "S. Chang",
// "J.Keohokalole"); a member who voted aye is a count (the Senate) or nothing at all (the House). So the Ayes are the
// chamber's members seated that day less the members named (runner, 2026-11-21: refused unless the numbers close). The
// members come from the Legislature's member list for the year (/legislature/legislators.aspx, its year chosen by a form
// post: statePostbackOf), which lists every member who sat that year with their district, and prints "Appointed
// 01/12/2026" or "Term of Office Ended: 02/13/2026" on a member who joined or left during it. A vote is read only when:
// the page is the bill and year asked for; exactly one row of that day and chamber is a floor vote of the kind the
// address names; each district holds at most one member that day (a member with no date in a district where another
// member left or joined that year may or may not have sat: they get no line, unless the page names them or the Senate's
// printed Aye count settles it); every named label is exactly one seated member; each
// printed count equals the members named under it; the Senate's printed Aye count (it includes the ayes with
// reservations) equals the seated members less the noes and the excused; and the House's override count, where printed,
// does too. A floor vote here is a third reading (passed or failed), a final reading (a conference draft, or agreeing to
// the other chamber's amendments) and a veto override. A second reading, a report adopted and referred, a recommittal and
// every committee vote are not read. The render prints no party (the member list prints one; it is never read):
//
//   Hawaii House vote of 2026-03-05 (2026), HB 2033, Third Reading.
//   Question: Passed Third Reading
//   Aye 49; Aye with reservations 0; No 1; Excused 1.
//   Aye (49): David Alcos III; …
//   Hawaii House vote of 2026-03-05 (2026), HB 2033 - Passed Third Reading: David Alcos III voted Aye.

export const HI_VOTES = ['Aye', 'Aye with reservations', 'No', 'Excused'] as const;
export type HiVote = (typeof HI_VOTES)[number];
export const HI_KINDS = ['Third-Reading', 'Final-Reading', 'Veto-Override'] as const;
export type HiKind = (typeof HI_KINDS)[number];
const HI_CITE = 'https://www.capitol.hawaii.gov/session/measure_indiv.aspx';
export const HI_DATA = 'https://data.capitol.hawaii.gov/';
/** robots.txt states no Crawl-delay (2026-11-21): one request a second is ours. */
const HI_GAP_MS = 1_000;
const HI_SIZE: Record<Chamber, number> = { House: 51, Senate: 25 };
const HI_TYPES = '(?:HB|SB|HCR|SCR|HR|SR|GM)';
const HI_URL = new RegExp(`^https://www\\.capitol\\.hawaii\\.gov/session/measure_indiv\\.aspx\\?billtype=(${HI_TYPES})&billnumber=([1-9]\\d{0,4})&year=(20\\d{2})#(20\\d{2}-\\d{2}-\\d{2})-(House|Senate)-(${HI_KINDS.join('|')})$`);
const HI_LIST = /^https:\/\/data\.capitol\.hawaii\.gov\/legislature\/legislators\.aspx\?chamber=([HS])&year=(20\d{2})$/;

export interface HiVoteRef { state: 'HI'; stateName: 'Hawaii'; type: string; number: number; year: number; date: string; chamber: Chamber; kind: HiKind; bill: string }
/** unplaced: members who may have sat (the list gives no date) and whom the page does not name: they get no line. */
export interface HiVoteRecord { state: 'HI'; stateName: 'Hawaii'; chamber: Chamber; session: string; year: number; kind: HiKind; bill: string; question: string; date: string; groups: Record<HiVote, string[]>; unplaced: string[] }
export interface HiVoteLine extends Omit<HiVoteRecord, 'groups' | 'year' | 'kind' | 'unplaced'> { name: string; vote: HiVote }

export function parseHawaiiVoteUrl(url: string): HiVoteRef | null {
  const m = HI_URL.exec(url.trim());
  if (!m) return null;
  const year = Number(m[3]);
  // a bill carried into the second year of the two-year Legislature lists the first year's votes on its page of that
  // year too (2018 SB 1037: the Senate's third reading of 2017-03-07). Such a vote is cited on the page of its own year,
  // once: an address whose day is of another year is not one
  if (Number(m[4].slice(0, 4)) !== year) return null;
  return { state: 'HI', stateName: 'Hawaii', type: m[1], number: Number(m[2]), year, date: m[4], chamber: m[5] as Chamber, kind: m[6] as HiKind, bill: `${m[1]} ${Number(m[2])}` };
}

/** The address a vote is cited on: the bill's status page on www.capitol.hawaii.gov, the vote after a #. */
export function hawaiiVoteUrl(type: string, number: number, year: number, date: string, chamber: Chamber, kind: HiKind): string {
  return `${HI_CITE}?billtype=${type.toUpperCase()}&billnumber=${number}&year=${year}#${date}-${chamber}-${kind}`;
}

/** The bill's status page on the data host (the fetch tool's index, and the reader's first document). */
export function hawaiiBillPageUrl(type: string, number: number, year: number): string {
  return `${HI_DATA}session/measure_indiv.aspx?billtype=${type.toUpperCase()}&billnumber=${number}&year=${year}`;
}

/** The member list of one chamber and year: read by a form post (statePostbackOf). */
export function hawaiiMemberListUrl(chamber: Chamber, year: number): string {
  return `${HI_DATA}legislature/legislators.aspx?chamber=${chamber === 'House' ? 'H' : 'S'}&year=${year}`;
}

function hawaiiDocs(r: HiVoteRef): string[] {
  return [hawaiiBillPageUrl(r.type, r.number, r.year), hawaiiMemberListUrl(r.chamber, r.year)];
}

/**
 * A document that is read by an ASP.NET form post rather than a plain GET: `page` is fetched first, and `form` builds the
 * post from its hidden fields. Hawaii's member list chooses its year this way and ignores a year in the address, so a
 * plain GET of the address answers with the current year's list, which the reader refuses (it checks the year chosen).
 */
export interface StatePostback { page: string; form: (pageBody: string) => URLSearchParams }

export function statePostbackOf(url: string): StatePostback | null {
  const m = HI_LIST.exec(url.trim());
  if (!m) return null;
  const page = `${HI_DATA}legislature/legislators.aspx?chamber=${m[1]}`;
  return {
    page,
    form(body: string): URLSearchParams {
      const hidden = (name: string): string => {
        const h = new RegExp(`<input[^>]*\\bname="${name}"[^>]*\\bvalue="([^"]*)"`, 'i').exec(body) ?? new RegExp(`<input[^>]*\\bid="${name}"[^>]*\\bvalue="([^"]*)"`, 'i').exec(body);
        if (!h) throw new Error(`the member list form has no ${name}`);
        return decodeEntities(h[1]);
      };
      if (!/name="ctl00\$MainContent\$DropDownListYear"/.test(body)) throw new Error('the member list has no year field');
      return new URLSearchParams({
        __EVENTTARGET: 'ctl00$MainContent$DropDownListYear', __EVENTARGUMENT: '', __VIEWSTATE: hidden('__VIEWSTATE'),
        __VIEWSTATEGENERATOR: hidden('__VIEWSTATEGENERATOR'), __EVENTVALIDATION: hidden('__EVENTVALIDATION'), ctl00$MainContent$DropDownListYear: m[2],
      });
    },
  };
}

const decodeEntities = (s: string): string => s
  .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
  .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const hiText = (html: string): string => squash(decodeEntities(html.replace(/<[^>]+>/g, ' ')));
const hiDay = (mdy: string): string | null => {
  const m = /^(\d{1,2})\/(\d{1,2})\/(20\d{2})$/.exec(mdy.trim());
  return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : null;
};

/** One row of the bill's status table. */
export interface HiStatusRow { date: string; chamber: 'H' | 'S' | 'D'; text: string }

/** Every status row of a bill page, in page order. */
export function hawaiiStatusRows(html: string): HiStatusRow[] {
  const out: HiStatusRow[] = [];
  for (const tr of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...tr[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => hiText(c[1]));
    if (cells.length !== 3) continue;
    const date = hiDay(cells[0]);
    if (!date || !/^[HSD]$/.test(cells[1])) continue;
    out.push({ date, chamber: cells[1] as 'H' | 'S' | 'D', text: cells[2] });
  }
  return out;
}

/** The bill and year a status page is of: from its title, and for the current year from its own text links. */
export function hawaiiPageBill(html: string): { bill: string; year: number | null } | null {
  const t = /<title>\s*Measure Status Details for ((?:HB|SB|HCR|SCR|HR|SR|GM) \d+)(?: \((20\d{2}) Archives\))?\s*<\/title>/i.exec(html);
  if (!t) return null;
  const bill = t[1].toUpperCase().replace(/\s+/, ' ');
  if (t[2]) return { bill, year: Number(t[2]) };
  const tag = bill.replace(' ', '');
  const years = new Set([...html.matchAll(new RegExp(`/sessions?/session(20\\d{2})/bills/${tag}_`, 'gi'))].map((m) => Number(m[1])));
  return { bill, year: years.size === 1 ? [...years][0] : null };
}

/** A floor vote's status text, read: its kind, the question as printed, the counts and the labels named. */
export interface HiFloorLine {
  kind: HiKind; passed: boolean; question: string;
  /** The Senate's (and a House override's) printed Aye count, ayes with reservations included; null when none is printed. */
  ayes: number | null;
  named: { 'Aye with reservations': string[]; No: string[]; Excused: string[] };
}

const HI_FLOOR_KIND: [RegExp, HiKind, boolean][] = [
  [/^(?:Report adopted;\s*)?Passed Third Reading\b/i, 'Third-Reading', true],
  [/^(?:Report adopted;\s*)?Failed to pass Third Reading\b/i, 'Third-Reading', false],
  [/^Passed Final Reading\b/i, 'Final-Reading', true],
  [/^Failed to pass Final Reading\b/i, 'Final-Reading', false],
  [/^Veto overridden\b/i, 'Veto-Override', true],
];
/** A row that records a vote (a tally or named members): a floor vote, or a motion the reader counts and does not read. */
export function hawaiiRowHasVote(text: string): boolean {
  return /\bvoting no \(\d+\)|\bAyes,\s*\d+|\d+\s+Aye\(s\)|\bwith \d+ Ayes\b/i.test(text);
}

/** A list of labels after "Senator(s)" or "Representative(s)", or none. Throws on any other form. */
function hiNames(s: string, who: 'Senator' | 'Representative'): string[] {
  const t = squash(s).replace(/\s*\.$/, '');
  if (/^none$/i.test(t)) return [];
  const m = new RegExp(`^${who}\\(s\\)\\s+(.+)$`).exec(t);
  if (!m) throw new Error(`a list of names the reader cannot read: ${s}`);
  const out: string[] = [];
  for (const x of m[1].split(/\s*,\s*(?:and\s+)?|\s+and\s+/).map((y) => y.trim()).filter(Boolean)) {
    // "Lee, C." is one label inside a comma list: a lone initial closes the label before it
    if (/^[A-Z]\.?$/.test(x) && out.length) out[out.length - 1] += `, ${x.replace(/\.?$/, '.')}`; else out.push(x);
  }
  return out;
}

/**
 * Read a floor vote's status text. Null when the row is not a floor vote on the bill (a second reading, a referral, a
 * recommittal, a committee report). Throws when it is one and its tally is in a form the reader does not know.
 */
export function hawaiiFloorLine(text: string, chamber: Chamber): HiFloorLine | null {
  const t = squash(text);
  const k = HI_FLOOR_KIND.find(([re]) => re.test(t));
  if (!k || !hawaiiRowHasVote(t)) return null;
  const [, kind, passed] = k;
  if (chamber === 'House') {
    const ov = /^(.+?) with (\d+) Ayes; (\d+) Noes (none|Representative\(s\) [^;]+); and (\d+) Excused (none|Representative\(s\) .+?)\.?$/.exec(t);
    if (ov && kind === 'Veto-Override') {
      const no = hiNames(ov[4], 'Representative');
      const ex = hiNames(ov[6], 'Representative');
      if (no.length !== Number(ov[3]) || ex.length !== Number(ov[5])) throw new Error(`a count that is not the members named: ${t}`);
      return { kind, passed, question: ov[1], ayes: Number(ov[2]), named: { 'Aye with reservations': [], No: no, Excused: ex } };
    }
    // the clause of ayes with reservations is left out on some votes (2017: "Passed Final Reading with none voting no (0) and ...")
    const m = /^(.+?) with (?:(none|Representative\(s\) .+?) voting aye with reservations; )?(none|Representative\(s\) .+?) voting no \((\d+)\) and (none|Representative\(s\) .+?) excused \((\d+)\)\.(?:\s+Transmitted to Senate\.)?$/.exec(t);
    if (!m) throw new Error(`a House floor vote the reader cannot read: ${t}`);
    const res = hiNames(m[2] ?? 'none', 'Representative');
    const no = hiNames(m[3], 'Representative');
    const ex = hiNames(m[5], 'Representative');
    if (no.length !== Number(m[4]) || ex.length !== Number(m[6])) throw new Error(`a count that is not the members named: ${t}`);
    return { kind, passed, question: m[1].replace(/[;,]\s*$/, ''), ayes: null, named: { 'Aye with reservations': res, No: no, Excused: ex } };
  }
  const head = /^(.+?)[.:]?\s+(?:Ayes,\s*(\d+)|(\d+)\s+Aye\(s\))[;.]\s*(.*)$/.exec(t);
  if (!head) throw new Error(`a Senate floor vote the reader cannot read: ${t}`);
  // the clause of ayes with reservations is left out on some votes ("Ayes, 9. Noes, 16 (...)")
  const rest = /^Aye\(s\) with reservations:/.test(head[4]) ? head[4].replace(/^Aye\(s\) with reservations:\s*/, '') : `none . ${head[4]}`;
  const r = /^(none|Senator\(s\) .+?)\s*\.\s+(?=Noes,|\d+\s+No\(es\):)(.*)$/.exec(rest);
  if (!r) throw new Error(`a Senate floor vote the reader cannot read: ${t}`);
  const noM = /^(?:Noes,\s*(\d+)\s*\((none|Senator\(s\) [^)]*)\)|(\d+)\s+No\(es\):\s*(none|Senator\(s\) .+?))\s*\.\s+(?=Excused,|\d+\s+Excused:)(.*)$/.exec(r[2]);
  if (!noM) throw new Error(`a Senate floor vote the reader cannot read: ${t}`);
  const exM = /^(?:Excused,\s*(\d+)\s*\((none|Senator\(s\) [^)]*)\)|(\d+)\s+Excused:\s*(none|Senator\(s\) .+?))\s*\.(?:\s+Transmitted to House\.)?$/.exec(noM[5]);
  if (!exM) throw new Error(`a Senate floor vote the reader cannot read: ${t}`);
  const res = hiNames(r[1], 'Senator');
  const no = hiNames(noM[2] ?? noM[4], 'Senator');
  const ex = hiNames(exM[2] ?? exM[4], 'Senator');
  if (no.length !== Number(noM[1] ?? noM[3]) || ex.length !== Number(exM[1] ?? exM[3])) throw new Error(`a count that is not the members named: ${t}`);
  return { kind, passed, question: head[1].replace(/[;,.]\s*$/, ''), ayes: Number(head[2] ?? head[3]), named: { 'Aye with reservations': res, No: no, Excused: ex } };
}

/** One member card of the year's member list. `name` is printed "Family, Given"; the party after it is dropped. */
export interface HiMember { name: string; family: string; given: string; district: number; from: string | null; to: string | null }

const HI_SUFFIX = /^(?:jr|sr|ii|iii|iv)\.?$/i;

/** "Alcos III, David" -> ["Alcos", "III", "David"]; "Ihara, Jr., Les" -> ["Ihara", "Jr.", "Les"]; "Richards, III, Herbert M. "Tim"". */
function hiSplitName(printed: string): { family: string; suffix: string; given: string } | null {
  const parts = squash(printed).split(/\s*,\s*/);
  if (parts.length < 2) return null;
  let family = parts[0];
  let suffix = '';
  const rest = parts.slice(1);
  if (rest.length > 1 && HI_SUFFIX.test(rest[0])) suffix = rest.shift()!;
  const fw = family.split(' ');
  if (fw.length > 1 && HI_SUFFIX.test(fw[fw.length - 1])) { suffix = fw.pop()!; family = fw.join(' '); }
  const given = rest.join(', ').trim();
  return family && given ? { family, suffix, given } : null;
}

/** The member list of the chamber and year asked for. Throws when the page is of another year or chamber, or a card cannot be read. */
export function hawaiiMembers(html: string, chamber: Chamber, year: number): HiMember[] {
  const sel = /<select[^>]*name="ctl00\$MainContent\$DropDownListYear"[^>]*>([\s\S]*?)<\/select>/i.exec(html);
  const chosen = sel ? /<option[^>]*selected="selected"[^>]*value="(\d{4})"/i.exec(sel[1]) : null;
  if (!chosen || Number(chosen[1]) !== year) throw new Error(`the member list is of ${chosen?.[1] ?? 'no year'}, not ${year}`);
  const body = html.replace(/<script[\s\S]*?<\/script>/gi, '');
  const heads = [...body.matchAll(/<h2[^>]*>\s*<strong>([\s\S]*?)<\/strong>\s*<\/h2>/gi)];
  const out: HiMember[] = [];
  for (const [i, h] of heads.entries()) {
    const seg = body.slice(h.index! + h[0].length, i + 1 < heads.length ? heads[i + 1].index : body.length);
    const head = hiText(h[1]);
    const nm = /^(.+?)\s*\([A-Z]{1,3}\)$/.exec(head); // the party letter in brackets is dropped, never read
    if (!nm) throw new Error(`a member card the reader cannot read: ${head}`);
    const txt = hiText(seg);
    const d = /\b(House|Senate) District (\d+)\b/.exec(txt);
    if (!d) throw new Error(`a member card with no district: ${nm[1]}`);
    if (d[1] !== chamber) throw new Error(`the member list holds a ${d[1]} member (${nm[1]}): it is not the ${chamber}'s`);
    const sp = hiSplitName(nm[1]);
    if (!sp) throw new Error(`a member name the reader cannot read: ${nm[1]}`);
    const from = /\bAppointed:?\s*(\d{1,2}\/\d{1,2}\/20\d{2})/.exec(txt);
    const to = /\bTerm of Office Ended:?\s*(\d{1,2}\/\d{1,2}\/20\d{2})/.exec(txt);
    const name = [sp.given, sp.family, sp.suffix].filter(Boolean).join(' ');
    out.push({ name, family: sp.family, given: sp.given, district: Number(d[2]), from: from ? hiDay(from[1]) : null, to: to ? hiDay(to[1]) : null });
  }
  if (!out.length) throw new Error('the member list holds no member');
  return out;
}

/**
 * The members seated on a day. The list prints "Appointed" on some members who joined during the year and "Term of Office
 * Ended" on members who left, so a member's start is often unknown. A member with a start sits from it to their end (or
 * the year's end). A member with no start sits from the year's start, unless another member of the district left before
 * this one's end: then this one came after, on a day the list does not give, so on a day after the other left they are
 * `uncertain` (they may or may not have been seated yet), and on a day before it they are not seated. Measured: 2023's
 * House prints "Term of Office Ended: 01/02/2023" for Tokioka and nothing for his successor Evslin; 2024's Senate prints
 * an end for both members of district 22, Shimabukuro (05/31/2024) and her successor Crabbe (11/05/2024).
 * Throws when a district holds two members on the day, or two members with no date at all.
 */
export function hawaiiSeated(members: HiMember[], day: string): { seated: HiMember[]; uncertain: HiMember[] } {
  const byDistrict = new Map<number, HiMember[]>();
  for (const m of members) byDistrict.set(m.district, [...(byDistrict.get(m.district) ?? []), m]);
  const seated: HiMember[] = [];
  const uncertain: HiMember[] = [];
  for (const [d, ms] of byDistrict) {
    if (ms.filter((m) => !m.from && !m.to).length > 1) throw new Error(`district ${d} has ${ms.filter((m) => !m.from && !m.to).length} members with no dates`);
    const sure: HiMember[] = [];
    const maybe: HiMember[] = [];
    for (const m of ms) {
      if (m.to && day > m.to) continue;
      if (m.from) { if (m.from <= day) sure.push(m); continue; }
      // the latest end, before this member's own, of another member of the district: this member came after it
      const before = ms.filter((o) => o !== m && o.to && (!m.to || o.to < m.to)).map((o) => o.to!).sort().pop();
      if (!before) sure.push(m); else if (day > before) maybe.push(m);
    }
    if (sure.length > 1) throw new Error(`district ${d} has two members on ${day}`);
    if (sure.length) seated.push(sure[0]); else uncertain.push(...maybe);
  }
  return { seated, uncertain };
}

/**
 * The seated member a printed label names: "Amato", "Lee, C.", "S. Chang", "J.Keohokalole", "Keohokapu-Lee Loy". The
 * family name must be the member's, and a printed initial the first letter of their given name. Null unless exactly one
 * member fits.
 */
export function hawaiiLabelMember(label: string, seated: HiMember[]): HiMember | null {
  const l = squash(label);
  let family = l;
  let initial = '';
  const after = /^(.+?),\s*([A-Z])\.?$/.exec(l);
  const before = /^([A-Z])\.\s*(.+)$/.exec(l);
  if (after) { family = after[1]; initial = after[2]; } else if (before) { initial = before[1]; family = before[2]; }
  const fits = seated.filter((m) => fold(m.family) === fold(family) && (!initial || fold(m.given).startsWith(initial.toLowerCase())));
  return fits.length === 1 ? fits[0] : null;
}

/** The vote, or why it was refused (the first check that failed). */
function readHawaii(bodies: string[], r: HiVoteRef): HiVoteRecord | { refused: string } {
  const fail = (refused: string): { refused: string } => ({ refused });
  if (bodies.length !== 2) return fail('not a bill page and a member list');
  const page = hawaiiPageBill(bodies[0]);
  if (!page) return fail('the page is not a bill status page');
  if (page.bill !== r.bill) return fail(`the page is for ${page.bill}, not ${r.bill}`);
  if (page.year !== r.year) return fail(`the page is of ${page.year ?? 'no year it names'}, not ${r.year}`);
  const letter = r.chamber === 'House' ? 'H' : 'S';
  const hits: { row: HiStatusRow; line: HiFloorLine }[] = [];
  for (const row of hawaiiStatusRows(bodies[0])) {
    if (row.date !== r.date || row.chamber !== letter) continue;
    const line = hawaiiFloorLine(row.text, r.chamber);
    if (line && line.kind === r.kind) hits.push({ row, line });
  }
  if (hits.length !== 1) return fail(`the page holds ${hits.length} ${r.chamber} ${r.kind.replace('-', ' ')} votes on ${r.date}`);
  const { line } = hits[0];
  const { seated, uncertain } = hawaiiSeated(hawaiiMembers(bodies[1], r.chamber, r.year), r.date);
  if (seated.length > HI_SIZE[r.chamber]) return fail('more members than the chamber has');
  const named = new Map<HiMember, HiVote>();
  for (const k of ['Aye with reservations', 'No', 'Excused'] as const) {
    for (const label of line.named[k]) {
      // a member the list does not date is placed when the page names them: they sat that day
      const m = hawaiiLabelMember(label, [...seated, ...uncertain]);
      if (!m) return fail(`"${label}" is not exactly one member seated on ${r.date}`);
      if (named.has(m)) return fail(`${m.name} is named twice`);
      named.set(m, k);
    }
  }
  const sitting = [...seated, ...uncertain.filter((m) => named.has(m))];
  let unplaced = uncertain.filter((m) => !named.has(m));
  const groups = Object.fromEntries(HI_VOTES.map((k) => [k, [] as string[]])) as Record<HiVote, string[]>;
  for (const m of sitting) groups[named.get(m) ?? 'Aye'].push(m.name);
  let ayes = groups.Aye.length + groups['Aye with reservations'].length;
  if (line.ayes !== null && unplaced.length && line.ayes === ayes + unplaced.length) {
    // the printed count settles it: the undated members sat, and voted aye
    groups.Aye.push(...unplaced.map((m) => m.name));
    ayes += unplaced.length;
    unplaced = [];
  } else if (line.ayes !== null) unplaced = [];
  if (sitting.length + (line.ayes !== null ? 0 : unplaced.length) > HI_SIZE[r.chamber]) return fail('more members than the chamber has');
  for (const k of HI_VOTES) groups[k].sort((a, b) => a.localeCompare(b));
  if (line.ayes !== null && line.ayes !== ayes) return fail(`the page prints ${line.ayes} Ayes and the members seated less those named are ${ayes}`);
  const names = HI_VOTES.flatMap((k) => groups[k]).map(fold);
  if (new Set(names).size !== names.length) return fail('two members render as one name');
  return { state: 'HI', stateName: 'Hawaii', chamber: r.chamber, session: String(r.year), year: r.year, kind: r.kind, bill: r.bill, question: line.question, date: r.date, groups, unplaced: unplaced.map((m) => m.name) };
}

const HI_SAID: Record<HiVote, string> = { Aye: 'voted Aye', 'Aye with reservations': 'voted Aye with reservations', No: 'voted No', Excused: 'was excused' };

export function renderHawaiiVote(v: HiVoteRecord): string {
  return [
    `Hawaii ${v.chamber} vote of ${v.date} (${v.session}), ${v.bill}, ${v.kind.replace('-', ' ')}.`,
    `Question: ${v.question}`,
    HI_VOTES.map((k) => `${k} ${v.groups[k].length}`).join('; ') + '.',
    ...HI_VOTES.map((k) => `${k} (${v.groups[k].length}): ${v.groups[k].join('; ')}`.trim()),
  ].join('\n');
}

const HI_RENDER_HEAD = /^Hawaii (House|Senate) vote of (\d{4}-\d{2}-\d{2}) \((20\d{2})\), ([A-Z]{2,3} \d{1,5}), (Third Reading|Final Reading|Veto Override)\.$/;

function parseHawaiiRender(text: string, url: string): Omit<HiVoteRecord, 'year' | 'unplaced'> | null {
  const r = parseHawaiiVoteUrl(url);
  const rows = text.split('\n');
  const h = HI_RENDER_HEAD.exec(rows[0] ?? '');
  const q = /^Question: (.+)$/.exec(rows[1] ?? '');
  if (!r || !h || !q || rows.length !== 3 + HI_VOTES.length) return null;
  if (h[1] !== r.chamber || h[2] !== r.date || Number(h[3]) !== r.year || h[4] !== r.bill || h[5] !== r.kind.replace('-', ' ')) return null;
  const groups = {} as Record<HiVote, string[]>;
  for (const [i, v] of HI_VOTES.entries()) {
    const m = /^([A-Za-z ]+) \((\d+)\):(.*)$/.exec(rows[3 + i]);
    if (!m || m[1] !== v) return null;
    groups[v] = m[3].split(';').map((s) => s.trim()).filter(Boolean);
    if (groups[v].length !== Number(m[2])) return null;
  }
  if (rows[2] !== HI_VOTES.map((v) => `${v} ${groups[v].length}`).join('; ') + '.') return null;
  return { state: 'HI', stateName: 'Hawaii', chamber: r.chamber, session: String(r.year), kind: r.kind, bill: r.bill, date: r.date, question: q[1], groups };
}

const HI_LINE = /^Hawaii (House|Senate) vote of (\d{4}-\d{2}-\d{2}) \((20\d{2})\), ([A-Z]{2,3} \d{1,5}) - (.+): (.+?) (voted Aye with reservations|voted Aye|voted No|was excused)\.$/;

export function formatHawaiiVoteLine(l: HiVoteLine): string {
  return `Hawaii ${l.chamber} vote of ${l.date} (${l.session}), ${l.bill} - ${l.question}: ${l.name} ${HI_SAID[l.vote]}.`;
}

function parseHawaiiLine(text: string): HiVoteLine | null {
  const m = HI_LINE.exec(text.trim());
  const vote = m ? HI_VOTES.find((v) => HI_SAID[v] === m[7]) : undefined;
  if (!m || !vote) return null;
  return { state: 'HI', stateName: 'Hawaii', chamber: m[1] as Chamber, date: m[2], session: m[3], bill: m[4], question: m[5], name: m[6].trim(), vote };
}

function verifyHawaiiLine(line: string, url: string, text: string, lastName: string, fullName: string): SnippetVerdict {
  const l = parseHawaiiLine(line);
  const r = parseHawaiiRender(text, url);
  if (!l || !r) return { verdict: 'snippet_not_found' };
  if (l.chamber !== r.chamber || l.session !== r.session || l.bill !== r.bill || l.date !== r.date) return { verdict: 'snippet_not_found' };
  if (normalizeText(l.question) !== normalizeText(r.question)) return { verdict: 'snippet_not_found' };
  if (!r.groups[l.vote].some((n) => sameLabel(n, l.name))) return { verdict: 'snippet_not_found' };
  const fits = HI_VOTES.flatMap((v) => r.groups[v]).filter((n) => fullNameLabelFits(n, lastName, fullName));
  if (fits.length !== 1 || !sameLabel(fits[0], l.name)) return { verdict: 'name_not_present' };
  return { verdict: 'verified', matchOffset: 0 };
}

function hawaiiLinesFor(url: string, text: string, lastName: string, fullName: string): string[] {
  const r = parseHawaiiRender(text, url);
  if (!r) return [];
  const out: string[] = [];
  for (const vote of HI_VOTES) {
    for (const name of r.groups[vote]) {
      if (fullNameLabelFits(name, lastName, fullName)) out.push(formatHawaiiVoteLine({ ...r, name, vote }));
    }
  }
  return out.length === 1 ? out : [];
}

/** The vote an address names, read from the bill page and the year's member list. Null when any check fails. */
export function readHawaiiVote(bodies: string[], url: string): HiVoteRecord | null {
  const v = explainHawaiiVote(bodies, url);
  return 'refused' in v ? null : v;
}

/** As readHawaiiVote, with the reason a vote is refused: for the fetch tool's report and the tests. */
export function explainHawaiiVote(bodies: string[], url: string): HiVoteRecord | { refused: string } {
  const r = parseHawaiiVoteUrl(url);
  if (!r) return { refused: 'not a Hawaii vote address' };
  try { return readHawaii(bodies, r); } catch (e) { return { refused: `the reader failed: ${e instanceof Error ? e.message : e}` }; }
}

/** How a fetched PDF reaches its reader: Maryland's and Minnesota's as cells (pdfCellsBody), every other state's as lines (pdfLinesBody). */
export function pdfBodyFor(url: string, items: { page: number; x: number; y: number; str: string; dir?: number }[]): string {
  // Maine's marks are paired with their members by position, so its reader gets every run with its place (pdfItemsBody)
  if (/^https:\/\/legislature\.maine\.gov\/(?:house\/Repository\/Documents\/\d+\/RollCalls\/|uploads\/visual_edit\/roll-call-)|^https:\/\/lldc\.mainelegislature\.org\/Open\/LegRec\//i.test(url.trim())) return pdfItemsBody(items);
  return /^https:\/\/mgaleg\.maryland\.gov\/20\d{2}RS\/votes\/|^https:\/\/www\.mnsenate\.gov\/journals\//i.test(url.trim()) ? pdfCellsBody(items) : pdfLinesBody(items);
}

function formatOf(url: string): { f: Format; ref: StateRollCallRef } | null {
  for (const f of FORMATS) {
    const r = f.ref(url.trim());
    if (r) return { f, ref: { state: f.state, stateName: f.stateName, ...r } };
  }
  return null;
}

export function parseStateRollCallUrl(url: string): StateRollCallRef | null {
  return formatOf(url)?.ref ?? null;
}

/** The wait to leave between two fetches of this site's roll-call pages; 0 for any other address. */
export function stateRollCallMinGapMs(url: string): number {
  if (parseOhioVoteUrl(url)) return OH_GAP_MS;
  if (parseSouthDakotaVoteUrl(url)) return SD_GAP_MS;
  if (parseMississippiVoteUrl(url)) return MS_GAP_MS;
  if (parseMarylandVoteUrl(url)) return MD_GAP_MS;
  if (parseKansasVoteUrl(url)) return KS_GAP_MS;
  if (parseColoradoVoteUrl(url)) return CO_GAP_MS;
  if (parseNorthDakotaVoteUrl(url)) return ND_GAP_MS;
  if (parseMinnesotaVoteUrl(url)) return MN_GAP_MS;
  if (parseNevadaVoteUrl(url)) return NV_GAP_MS;
  if (parseOregonVoteUrl(url)) return OR_GAP_MS;
  if (parseMaineVoteUrl(url)) return ME_GAP_MS;
  if (parseCaliforniaVoteUrl(url)) return CA_GAP_MS;
  if (parseHawaiiVoteUrl(url)) return HI_GAP_MS;
  return formatOf(url)?.f.minGapMs ?? 0;
}

export function isStateRollCallUrl(url: string): boolean {
  return formatOf(url) !== null || parseOhioVoteUrl(url) !== null || parseSouthDakotaVoteUrl(url) !== null || parseMississippiVoteUrl(url) !== null || parseMarylandVoteUrl(url) !== null || parseKansasVoteUrl(url) !== null || parseColoradoVoteUrl(url) !== null || parseNorthDakotaVoteUrl(url) !== null || parseMinnesotaVoteUrl(url) !== null || parseNevadaVoteUrl(url) !== null || parseOregonVoteUrl(url) !== null || parseMaineVoteUrl(url) !== null || parseCaliforniaVoteUrl(url) !== null || parseHawaiiVoteUrl(url) !== null;
}

/**
 * The documents to fetch to read the vote an address names, in order: the cited page itself, and for a state
 * whose page holds many votes and no motion (Ohio), the data and member list that prove it. Null for any other
 * address.
 */
export function stateRollCallDocs(url: string): string[] | null {
  const oh = parseOhioVoteUrl(url);
  if (oh) return ohioDocs(oh);
  const sd = parseSouthDakotaVoteUrl(url);
  if (sd) return [`${SD_DATA}${sd.voteId}`];
  const ms = parseMississippiVoteUrl(url);
  if (ms) return mississippiDocs(ms);
  const md = parseMarylandVoteUrl(url);
  if (md) return marylandDocs(md);
  if (parseKansasVoteUrl(url)) return [url.trim()];
  const co = parseColoradoVoteUrl(url);
  if (co) return coloradoDocs(co);
  const nd = parseNorthDakotaVoteUrl(url);
  if (nd) return northDakotaDocs(nd);
  const mn = parseMinnesotaVoteUrl(url);
  if (mn) return minnesotaDocs(mn);
  const nv = parseNevadaVoteUrl(url);
  if (nv) return nevadaDocs(nv);
  const or = parseOregonVoteUrl(url);
  if (or) return oregonDocs(or);
  const me = parseMaineVoteUrl(url);
  if (me) return maineDocs(me);
  const ca = parseCaliforniaVoteUrl(url);
  if (ca) return californiaDocs(ca);
  const hi = parseHawaiiVoteUrl(url);
  if (hi) return hawaiiDocs(hi);
  return formatOf(url) ? [url.trim()] : null;
}

/**
 * The documents to fetch after those of stateRollCallDocs, given their bodies, before the vote can be read: for
 * Maryland, the page of each member its labels name (marylandMemberDocs), which says when the member was seated.
 * Empty for every other address. The reader takes all the bodies in order: stateRollCallDocs', then these.
 */
export function stateRollCallMoreDocs(bodies: string[], url: string): string[] {
  return parseMarylandVoteUrl(url) ? marylandMemberDocs(bodies, url) : [];
}

/** A vote whose documents are all files on this machine (California's PUBINFO copy): read with no request at all. */
export function isLocalStateRollCallUrl(url: string): boolean {
  const docs = parseCaliforniaVoteUrl(url) ? stateRollCallDocs(url) : null;
  return !!docs && docs.every((d) => d.startsWith(CA_DOC));
}

/** The render of the vote an address names, from the bodies of stateRollCallDocs(url) and then stateRollCallMoreDocs, in order; null when any check fails. */
export function readStateRollCallDocs(bodies: string[], url: string): string | null {
  const oh = parseOhioVoteUrl(url);
  if (oh) {
    try { const v = readOhio(bodies, oh); return v ? renderOhioVote(v) : null; } catch { return null; }
  }
  if (parseSouthDakotaVoteUrl(url)) {
    const v = readSouthDakotaVote(bodies, url);
    return v ? renderSouthDakotaVote(v) : null;
  }
  if (parseMississippiVoteUrl(url)) {
    const v = readMississippiVote(bodies, url);
    return v ? renderMississippiVote(v) : null;
  }
  if (parseMarylandVoteUrl(url)) {
    const v = readMarylandVote(bodies, url);
    return v ? renderMarylandVote(v) : null;
  }
  if (parseKansasVoteUrl(url)) {
    const v = readKansasVote(bodies, url);
    return v ? renderKansasVote(v) : null;
  }
  if (parseColoradoVoteUrl(url)) {
    const v = readColoradoVote(bodies, url);
    return v ? renderColoradoVote(v) : null;
  }
  if (parseNorthDakotaVoteUrl(url)) {
    const v = readNorthDakotaVote(bodies, url);
    return v ? renderNorthDakotaVote(v) : null;
  }
  if (parseMinnesotaVoteUrl(url)) {
    const v = readMinnesotaVote(bodies, url);
    return v ? renderMinnesotaVote(v) : null;
  }
  if (parseNevadaVoteUrl(url)) {
    const v = readNevadaVote(bodies, url);
    return v ? renderNevadaVote(v) : null;
  }
  if (parseOregonVoteUrl(url)) {
    const v = readOregonVote(bodies, url);
    return v ? renderOregonVote(v) : null;
  }
  if (parseMaineVoteUrl(url)) {
    const v = readMaineVote(bodies, url);
    return v ? renderMaineVote(v) : null;
  }
  if (parseCaliforniaVoteUrl(url)) {
    const v = readCaliforniaVote(bodies, url);
    return v ? renderCaliforniaVote(v) : null;
  }
  if (parseHawaiiVoteUrl(url)) {
    const v = readHawaiiVote(bodies, url);
    return v ? renderHawaiiVote(v) : null;
  }
  if (bodies.length !== 1) return null;
  const r = readStateRollCallHtml(bodies[0], url);
  return r ? renderStateRollCall(r) : null;
}

/**
 * The vote an address names, in the supplement's shape (fetch-legislature-rollcalls.ts): bill, question, day, chamber
 * and members under Yea, Nay and absent. Ohio lists no absent member, so its absent group is empty.
 */
export function readStateRollCallRecord(bodies: string[], url: string): StateRollCall | null {
  const oh = parseOhioVoteUrl(url);
  if (oh) {
    let v: OhioVoteRecord | null;
    try { v = readOhio(bodies, oh); } catch { return null; }
    return v ? { state: v.state, stateName: v.stateName, chamber: v.chamber, session: v.session, rollNum: 0, bill: v.bill, question: v.question,
      date: v.date, groups: { Yea: v.groups.Yea, Nay: v.groups.Nay, 'Absent or not voting': [] } } : null;
  }
  if (parseSouthDakotaVoteUrl(url)) {
    // South Dakota: members by the data's UniqueName, the label Open States stores for them, so convert.py links a
    // member read here the way it links the same member in the dump. Excused, absent and not voting are one group here.
    const v = readSouthDakotaVote(bodies, url);
    return v ? { state: v.state, stateName: v.stateName, chamber: v.chamber, session: v.session, rollNum: v.voteId, bill: v.bill, question: v.question,
      date: v.date, groups: { Yea: v.unique.Yea, Nay: v.unique.Nay, 'Absent or not voting': [...v.unique.Excused, ...v.unique.Absent, ...v.unique['Not voting'], ...v.unique.Present, ...v.unique.Suspended] } } : null;
  }
  if (parseMississippiVoteUrl(url)) {
    // Mississippi: members by their full names from the session's member list. Absent and present are one group here.
    const v = readMississippiVote(bodies, url);
    return v ? { state: v.state, stateName: v.stateName, chamber: v.chamber, session: v.session, rollNum: Number(v.voteNo), bill: v.bill, question: v.question,
      date: v.date, groups: { Yea: v.groups.Yea, Nay: v.groups.Nay, 'Absent or not voting': [...v.groups['Absent or not voting'], ...v.groups.Present, ...v.groups.Paired] } } : null;
  }
  if (parseMarylandVoteUrl(url)) {
    // Maryland: members by their full names from the committee lists (a label no member fits, as printed). Not voting,
    // excused and absent are one group here.
    const v = readMarylandVote(bodies, url);
    return v ? { state: v.state, stateName: v.stateName, chamber: v.chamber, session: v.session, rollNum: v.seq, bill: v.bill, question: v.question,
      date: v.date, groups: { Yea: v.groups.Yea, Nay: v.groups.Nay, 'Absent or not voting': [...v.groups['Not voting'], ...v.groups.Excused, ...v.groups.Absent] } } : null;
  }
  if (parseKansasVoteUrl(url)) {
    // Kansas: members by the names rendered from their member ids (a member whose id does not fit, as printed). Present,
    // absent and not voting are one group here.
    const v = readKansasVote(bodies, url);
    return v ? { state: v.state, stateName: v.stateName, chamber: v.chamber, session: v.session, rollNum: 0, bill: v.bill, question: v.question,
      date: v.date, groups: { Yea: v.groups.Yea, Nay: v.groups.Nay, 'Absent or not voting': [...v.groups.Present, ...v.groups.Absent, ...v.groups['Not voting']] } } : null;
  }
  if (parseColoradoVoteUrl(url)) {
    // Colorado: members by their full names from the session's member list (a label no member fits, as printed). Absent
    // and excused are one group here.
    const v = readColoradoVote(bodies, url);
    return v ? { state: v.state, stateName: v.stateName, chamber: v.chamber, session: v.session, rollNum: v.voteId, bill: v.bill, question: v.question,
      date: v.date, groups: { Yea: v.groups.Yes, Nay: v.groups.No, 'Absent or not voting': [...v.groups.Absent, ...v.groups.Excused] } } : null;
  }
  if (parseNorthDakotaVoteUrl(url)) {
    // North Dakota: members by their full names from the Assembly's member list (a label no member fits, as printed); the
    // roll-call number is the journal page
    const v = readNorthDakotaVote(bodies, url);
    return v ? { state: v.state, stateName: v.stateName, chamber: v.chamber, session: v.session, rollNum: v.page, bill: v.bill, question: v.question,
      date: v.date, groups: { Yea: v.groups.Yea, Nay: v.groups.Nay, 'Absent or not voting': v.groups['Absent or excused'] } } : null;
  }
  if (parseMinnesotaVoteUrl(url)) {
    // Minnesota: members by their full names from the LRL member list (a label no member fits, or several, as printed);
    // the roll-call number is the journal page. The journals name no absent member, so the absent group is empty.
    const v = readMinnesotaVote(bodies, url);
    return v ? { state: v.state, stateName: v.stateName, chamber: v.chamber, session: v.session, rollNum: v.page, bill: v.bill, question: v.question,
      date: v.date, groups: { Yea: v.groups.Yea, Nay: v.groups.Nay, 'Absent or not voting': [] } } : null;
  }
  if (parseNevadaVoteUrl(url)) {
    // Nevada: members by the full names the member list prints, given name first; the roll-call number is the vote key.
    // Excused, not voting and absent are one group here.
    const v = readNevadaVote(bodies, url);
    return v ? { state: v.state, stateName: v.stateName, chamber: v.chamber, session: v.session, rollNum: v.voteKey, bill: v.bill, question: v.question,
      date: v.date, groups: { Yea: v.groups.Yea, Nay: v.groups.Nay, 'Absent or not voting': [...v.groups.Excused, ...v.groups['Not voting'], ...v.groups.Absent] } } : null;
  }
  if (parseOregonVoteUrl(url)) {
    // Oregon: members by the names the session's legislator list gives their codes (a code no legislator carries, as
    // printed); the roll-call number is the history action's id. Excused, excused for business and absent are one group here.
    const v = readOregonVote(bodies, url);
    return v ? { state: v.state, stateName: v.stateName, chamber: v.chamber, session: v.session, rollNum: v.historyId, bill: v.bill, question: v.question,
      date: v.date, groups: { Yea: v.groups.Aye, Nay: v.groups.Nay, 'Absent or not voting': [...v.groups.Excused, ...v.groups['Excused for business'], ...v.groups.Absent] } } : null;
  }
  if (parseMaineVoteUrl(url)) {
    // Maine: House members by the label the PDF prints ("Abdi, M.H."), Senate members by their full names from the Senate's
    // member list (a surname no member or two fit, as printed). Not voting, absent, excused, restricted and paired are one group here.
    const v = readMaineVote(bodies, url);
    return v ? { state: v.state, stateName: v.stateName, chamber: v.chamber, session: v.session, rollNum: v.rollNum, bill: v.bill, question: v.question,
      date: v.date, groups: { Yea: v.groups.Yea, Nay: v.groups.Nay, 'Absent or not voting': [...meVotes(v.chamber).filter((k) => k !== 'Yea' && k !== 'Nay').flatMap((k) => v.groups[k]), ...(v.groups.Paired ?? [])] } } : null;
  }
  if (parseCaliforniaVoteUrl(url)) {
    // California: members by the names the session's member list gives their labels (a label the list does not hold, as
    // printed); the roll-call number is the vote's sequence number. No vote recorded is the absent group here.
    const v = readCaliforniaVote(bodies, url);
    return v ? { state: v.state, stateName: v.stateName, chamber: v.chamber, session: v.session, rollNum: Number(v.seq), bill: v.bill, question: v.question,
      date: v.date, groups: { Yea: v.groups.Aye, Nay: v.groups.No, 'Absent or not voting': v.groups['No vote recorded'] } } : null;
  }
  if (parseHawaiiVoteUrl(url)) {
    const v = readHawaiiVote(bodies, url);
    return v ? { state: v.state, stateName: v.stateName, chamber: v.chamber, session: v.session, rollNum: 0, bill: v.bill, question: v.question,
      date: v.date, groups: { Yea: [...v.groups.Aye, ...v.groups['Aye with reservations']], Nay: v.groups.No, 'Absent or not voting': v.groups.Excused } } : null;
  }
  return bodies.length === 1 ? readStateRollCallHtml(bodies[0], url) : null;
}

/** Read a roll-call page's markup. Null when the address is not a roll-call page we know, or any count disagrees. */
export function readStateRollCallHtml(html: string, url: string): StateRollCall | null {
  const hit = formatOf(url);
  if (!hit) return null;
  try { return hit.f.read(html, hit.ref); } catch { return null; }
}

// ── render ↔ parse ────────────────────────────────────────────────────────────────────────────────

/** The fixed text the adapter hands the verifier. It prints no party: the page prints none. */
export function renderStateRollCall(r: StateRollCall): string {
  return [
    `${r.stateName} ${r.chamber} roll call ${r.rollNum} (${r.session}), ${r.date}.`,
    `Question: ${r.bill} - ${r.question}`,
    STATE_VOTES.map((v) => `${v} ${r.groups[v].length}`).join('; ') + '.',
    ...STATE_VOTES.map((v) => `${v} (${r.groups[v].length}): ${r.groups[v].join('; ')}`.trim()),
  ].join('\n');
}

const RENDER_HEAD = /^(.+) (House|Senate) roll call (\d+) \(([A-Za-z0-9]+)\), (\d{4}-\d{2}-\d{2})\.$/;

export function parseStateRollCallRender(text: string, url: string): StateRollCall | OhioVoteRecord | Omit<SdVoteRecord, 'unique'> | Omit<MsVoteRecord, 'billType' | 'billNum'> | MdVoteRecord | KsVoteRecord | CoVoteRecord | NdVoteRecord | MnVoteRecord | NvVoteRecord | Omit<OrVoteRecord, 'codes'> | Omit<CaVoteRecord, 'labels'> | MeVoteRecord | Omit<HiVoteRecord, 'year' | 'unplaced'> | null {
  if (parseHawaiiVoteUrl(url)) return parseHawaiiRender(text, url);
  if (parseMaineVoteUrl(url)) return parseMaineRender(text, url);
  if (parseCaliforniaVoteUrl(url)) return parseCaliforniaRender(text, url);
  if (parseOregonVoteUrl(url)) return parseOregonRender(text, url);
  if (parseNevadaVoteUrl(url)) return parseNevadaRender(text, url);
  if (parseMinnesotaVoteUrl(url)) return parseMinnesotaRender(text, url);
  if (parseMarylandVoteUrl(url)) return parseMarylandRender(text, url);
  if (parseNorthDakotaVoteUrl(url)) return parseNorthDakotaRender(text, url);
  if (parseColoradoVoteUrl(url)) return parseColoradoRender(text, url);
  if (parseKansasVoteUrl(url)) return parseKansasRender(text, url);
  if (parseOhioVoteUrl(url)) return parseOhioRender(text, url);
  if (parseSouthDakotaVoteUrl(url)) return parseSouthDakotaRender(text, url);
  if (parseMississippiVoteUrl(url)) return parseMississippiRender(text, url);
  return parseUtahRender(text, url);
}

function parseUtahRender(text: string, url: string): StateRollCall | null {
  const ref = parseStateRollCallUrl(url);
  const rows = text.split('\n');
  const h = RENDER_HEAD.exec(rows[0] ?? '');
  const q = /^Question: (\S+ \d+) - (.+)$/.exec(rows[1] ?? '');
  if (!ref || !h || !q || rows.length !== 3 + STATE_VOTES.length) return null;
  if (h[1] !== ref.stateName || h[2] !== ref.chamber || Number(h[3]) !== ref.rollNum || h[4] !== ref.session) return null;
  const groups = {} as Record<StateVote, string[]>;
  for (const [i, v] of STATE_VOTES.entries()) {
    const m = new RegExp(`^${v} \\((\\d+)\\):(.*)$`).exec(rows[3 + i]);
    if (!m) return null;
    groups[v] = m[2].split(';').map((s) => s.trim()).filter(Boolean);
    if (groups[v].length !== Number(m[1])) return null;
  }
  if (rows[2] !== STATE_VOTES.map((v) => `${v} ${groups[v].length}`).join('; ') + '.') return null;
  return { ...ref, bill: q[1], question: q[2], date: h[5], groups };
}

const LINE = /^(.+) (House|Senate) roll call (\d+) \(([A-Za-z0-9]+)\), (\S+ \d+) - (.+) \((\d{4}-\d{2}-\d{2})\): (.+?) (voted Yea|voted Nay|was absent or not voting)\.$/;
const SAID: Record<StateVote, string> = { Yea: 'voted Yea', Nay: 'voted Nay', 'Absent or not voting': 'was absent or not voting' };

export function formatStateRollCallLine(l: StateRollCallLine): string {
  return `${l.stateName} ${l.chamber} roll call ${l.rollNum} (${l.session}), ${l.bill} - ${l.question} (${l.date}): ${l.name} ${SAID[l.vote]}.`;
}

export function parseStateRollCallLine(text: string): StateRollCallLine | OhioVoteLine | SdVoteLine | MsVoteLine | MdVoteLine | KsVoteLine | CoVoteLine | NdVoteLine | MnVoteLine | NvVoteLine | OrVoteLine | CaVoteLine | MeVoteLine | HiVoteLine | null {
  return parseUtahLine(text) ?? parseOhioLine(text) ?? parseSouthDakotaLine(text) ?? parseMississippiLine(text) ?? parseMarylandLine(text) ?? parseKansasLine(text) ?? parseColoradoLine(text) ?? parseNorthDakotaLine(text) ?? parseMinnesotaLine(text) ?? parseNevadaLine(text) ?? parseOregonLine(text) ?? parseCaliforniaLine(text) ?? parseMaineLine(text) ?? parseHawaiiLine(text);
}

function parseUtahLine(text: string): StateRollCallLine | null {
  const m = LINE.exec(text.trim());
  if (!m) return null;
  const f = FORMATS.find((x) => x.stateName === m[1]);
  const vote = STATE_VOTES.find((v) => SAID[v] === m[9]);
  if (!f || !vote) return null;
  return { state: f.state, stateName: m[1], chamber: m[2] as Chamber, rollNum: Number(m[3]), session: m[4], bill: m[5],
    question: m[6], date: m[7], name: m[8].trim(), vote };
}

// ── whose label is it ─────────────────────────────────────────────────────────────────────────────

const fold = (s: string): string => normalizeText(s).replace(/[-.,]/g, ' ').replace(/\s+/g, ' ').trim();
/**
 * A generational suffix closes a whole name ("Ryan D. Wilcox, Jr."). It is dropped there and nowhere else: a
 * printed initial can be the same letters ("Mauga, V.", "Peterson, V."), and dropping it loses the member.
 * Utah pilot, 2026-11-15: both of those members got no line on any of their 110 votes.
 */
const dropSuffix = (folded: string): string => folded.replace(/ (jr|sr|ii|iii|iv|v)$/, '');

/**
 * Does the label a roll call prints ("Snider, C.", "Maloy, A. Cory", "Adams, J. Stuart") belong to this
 * politician? The surname must be theirs. Then one of: a whole given name the page prints is one of theirs
 * (or a nickname of it), or the page's first initial is the first letter of a given name of theirs.
 */
export function stateLabelFits(printed: string, lastName: string, fullName: string): boolean {
  const m = splitLabel(printed);
  if (!m) return false;
  // An apostrophe is dropped from the family name on both sides: Maine's House record prints "OHalloran, D.L." for
  // Dani O'Halloran (132nd, roll call 557), and the fit left her with no line.
  const bare = (s: string): string => s.replace(/['’]/g, '');
  const sur = bare(fold(m[0]));
  const last = bare(fold(lastName));
  const quoted = [...fullName.matchAll(/["“]([^"”]+)["”]/g)].map((x) => fold(x[1])).filter(Boolean);
  const full = bare(dropSuffix(fold(fullName.replace(/["“][^"”]*["”]/g, ' '))));
  if (!sur || (sur !== last && !(full === sur || full.endsWith(` ${sur}`)))) return false;
  const given = [...(full.endsWith(` ${sur}`) ? full.slice(0, -sur.length - 1) : full).split(' '), ...quoted].filter(Boolean);
  // "C.K." is two initials; "J. Stuart" an initial and a name.
  const printedGiven = m[1].replace(/\./g, ' ').split(/\s+/).map(fold).filter(Boolean);
  if (!given.length || !printedGiven.length) return false;
  const whole = printedGiven.filter((w) => w.length > 1);
  if (whole.some((w) => given.some((g) => g.length > 1 && (g === w || getNameVariants(g).includes(w) || getNameVariants(w).includes(g))))) return true;
  // A whole name the page prints that is none of theirs names someone else ("Maloy, A. Cory" is not Angela Maloy).
  if (whole.length) return false;
  return given.some((g) => g[0] === printedGiven[0][0]);
}

const sameLabel = (a: string, b: string): boolean => normalizeText(a) === normalizeText(b);

/**
 * Check a canonical line against the render fetched for `url`. `verified` (offset 0) when every field
 * matches; `name_not_present` when the page holds the vote under a label that is not this politician's, or
 * that a second label of the roll call also fits; otherwise `snippet_not_found`.
 */
/** Another full name a person is published under (a former or married name), with its surname. */
export interface OtherName { fullName: string; lastName: string }

/**
 * {@link verifyOneName} under the person's own name, then under each other name they are published under
 * (`essentials.politicians.alternate_names`). A roll call prints the name a member held on the day: Maryland's 2023
 * votes print "White" for the member the roster calls White Holland, and her vote got no line (md-01, 2026-11-18).
 * Another name is tried only when the person's own name is not on the page, and it must pass the same test: exactly
 * one label of the roll call fits it.
 */
export function verifyStateRollCallLine(line: string, url: string, text: string, lastName: string, fullName: string, otherNames: readonly OtherName[] = []): SnippetVerdict {
  const first = verifyOneName(line, url, text, lastName, fullName);
  if (first.verdict !== 'name_not_present') return first;
  for (const o of otherNames) {
    const v = verifyOneName(line, url, text, o.lastName, o.fullName);
    if (v.verdict === 'verified') return v;
  }
  return first;
}

function verifyOneName(line: string, url: string, text: string, lastName: string, fullName: string): SnippetVerdict {
  if (parseOhioVoteUrl(url)) return verifyOhioLine(line, url, text, lastName, fullName);
  if (parseSouthDakotaVoteUrl(url)) return verifySouthDakotaLine(line, url, text, lastName, fullName);
  if (parseMississippiVoteUrl(url)) return verifyMississippiLine(line, url, text, lastName, fullName);
  if (parseMarylandVoteUrl(url)) return verifyMarylandLine(line, url, text, lastName, fullName);
  if (parseKansasVoteUrl(url)) return verifyKansasLine(line, url, text, lastName, fullName);
  if (parseColoradoVoteUrl(url)) return verifyColoradoLine(line, url, text, lastName, fullName);
  if (parseNorthDakotaVoteUrl(url)) return verifyNorthDakotaLine(line, url, text, lastName, fullName);
  if (parseMinnesotaVoteUrl(url)) return verifyMinnesotaLine(line, url, text, lastName, fullName);
  if (parseNevadaVoteUrl(url)) return verifyNevadaLine(line, url, text, lastName, fullName);
  if (parseOregonVoteUrl(url)) return verifyOregonLine(line, url, text, lastName, fullName);
  if (parseMaineVoteUrl(url)) return verifyMaineLine(line, url, text, lastName, fullName);
  if (parseCaliforniaVoteUrl(url)) return verifyCaliforniaLine(line, url, text, lastName, fullName);
  if (parseHawaiiVoteUrl(url)) return verifyHawaiiLine(line, url, text, lastName, fullName);
  const l = parseUtahLine(line);
  const r = parseUtahRender(text, url);
  if (!l || !r) return { verdict: 'snippet_not_found' };
  if (l.state !== r.state || l.chamber !== r.chamber || l.rollNum !== r.rollNum || l.session !== r.session) return { verdict: 'snippet_not_found' };
  if (l.bill !== r.bill || l.date !== r.date || normalizeText(l.question) !== normalizeText(r.question)) return { verdict: 'snippet_not_found' };
  if (!r.groups[l.vote].some((n) => sameLabel(n, l.name))) return { verdict: 'snippet_not_found' };
  const fits = STATE_VOTES.flatMap((v) => r.groups[v]).filter((n) => stateLabelFits(n, lastName, fullName));
  if (fits.length !== 1 || !sameLabel(fits[0], l.name)) return { verdict: 'name_not_present' };
  return { verdict: 'verified', matchOffset: 0 };
}

/** The canonical line the render holds for this politician: one, or none when no label or several fit. */
export function stateRollCallLinesFor(url: string, text: string, lastName: string, fullName: string, otherNames: readonly OtherName[] = []): string[] {
  const own = linesForOneName(url, text, lastName, fullName);
  if (own.length || !otherNames.length) return own;
  // no label fits the person's own name: the names they are also published under, and only when they agree on one line
  const other = new Set(otherNames.flatMap((o) => linesForOneName(url, text, o.lastName, o.fullName)));
  return other.size === 1 ? [...other] : [];
}

function linesForOneName(url: string, text: string, lastName: string, fullName: string): string[] {
  if (parseOhioVoteUrl(url)) return ohioLinesFor(url, text, lastName, fullName);
  if (parseSouthDakotaVoteUrl(url)) return southDakotaLinesFor(url, text, lastName, fullName);
  if (parseMississippiVoteUrl(url)) return mississippiLinesFor(url, text, lastName, fullName);
  if (parseMarylandVoteUrl(url)) return marylandLinesFor(url, text, lastName, fullName);
  if (parseKansasVoteUrl(url)) return kansasLinesFor(url, text, lastName, fullName);
  if (parseColoradoVoteUrl(url)) return coloradoLinesFor(url, text, lastName, fullName);
  if (parseNorthDakotaVoteUrl(url)) return northDakotaLinesFor(url, text, lastName, fullName);
  if (parseMinnesotaVoteUrl(url)) return minnesotaLinesFor(url, text, lastName, fullName);
  if (parseNevadaVoteUrl(url)) return nevadaLinesFor(url, text, lastName, fullName);
  if (parseOregonVoteUrl(url)) return oregonLinesFor(url, text, lastName, fullName);
  if (parseMaineVoteUrl(url)) return maineLinesFor(url, text, lastName, fullName);
  if (parseCaliforniaVoteUrl(url)) return californiaLinesFor(url, text, lastName, fullName);
  if (parseHawaiiVoteUrl(url)) return hawaiiLinesFor(url, text, lastName, fullName);
  const r = parseUtahRender(text, url);
  if (!r) return [];
  const out: string[] = [];
  for (const vote of STATE_VOTES) {
    for (const name of r.groups[vote]) {
      if (stateLabelFits(name, lastName, fullName)) out.push(formatStateRollCallLine({ ...r, name, vote }));
    }
  }
  return out.length === 1 ? out : [];
}

// ── Ohio: whose name is it, and the line ──────────────────────────────────────────────────────────────

/**
 * Does a full printed name ("Cindy Abrams", "P. Scott Lipps", "Joseph A. Miller, III", "Monica Robb Blasdel") belong
 * to this politician? It must end with their surname (their last name, or the last word of their full name). Then
 * a whole given name the page prints before it is one of theirs (or a nickname of it); or, when the page prints
 * only initials there, the first is the first letter of a given name of theirs. A whole name the page prints
 * that is none of theirs names someone else ("Kevin D. Miller" is not Melanie Miller).
 */
export function fullNameLabelFits(printed: string, lastName: string, fullName: string): boolean {
  // A nickname in quotes is not a given name, on either side: Mississippi's 2026 list prints 'W.I. "Doc" Harris'
  // for "W. I. Harris". Out of the printed words, it may still match a given name or the person's own nickname.
  const printedQuoted = [...printed.matchAll(/["“]([^"”]+)["”]/g)].map((x) => fold(x[1])).filter(Boolean);
  const words = dropSuffix(fold(printed.replace(/["“][^"”]*["”]/g, ' '))).split(' ').filter(Boolean);
  const quoted = [...fullName.matchAll(/["“]([^"”]+)["”]/g)].map((x) => fold(x[1])).filter(Boolean);
  const full = dropSuffix(fold(fullName.replace(/["“][^"”]*["”]/g, ' '))).split(' ').filter(Boolean);
  const surnames = [...new Set([dropSuffix(fold(lastName)), full[full.length - 1] ?? ''].filter(Boolean))];
  for (const sur of surnames) {
    const sw = sur.split(' ');
    if (words.length <= sw.length || words.slice(-sw.length).join(' ') !== sur) continue;
    const printedGiven = words.slice(0, -sw.length);
    const fs = full.length > sw.length && full.slice(-sw.length).join(' ') === sur ? full.slice(0, -sw.length) : full.slice(0, -1);
    const given = [...fs, ...quoted].filter(Boolean);
    if (!given.length) continue;
    const whole = printedGiven.filter((w) => w.length > 1);
    // Initials printed run together are the same initials printed apart, in order: Nevada's NELIS prints "PK O’Neill"
    // for "P. K. O'Neill" (2026-11-19). Only all of the given initials, never a part of them.
    const initials = fs.filter((g) => g.length === 1).join('');
    const fits = (w: string) => (initials.length > 1 && w === initials)
      || given.some((g) => g.length > 1 && (g === w || getNameVariants(g).includes(w) || getNameVariants(w).includes(g)));
    if (printedQuoted.some(fits)) return true;
    if (whole.length) {
      if (whole.some(fits)) return true;
      continue;
    }
    if (printedGiven.length && given.some((g) => g[0] === printedGiven[0][0])) return true;
  }
  return false;
}

function verifyOhioLine(line: string, url: string, text: string, lastName: string, fullName: string): SnippetVerdict {
  const l = parseOhioLine(line);
  const r = parseOhioRender(text, url);
  if (!l || !r) return { verdict: 'snippet_not_found' };
  if (l.chamber !== r.chamber || l.date !== r.date || l.session !== r.session || l.bill !== r.bill || l.yea !== r.yea || l.nay !== r.nay) return { verdict: 'snippet_not_found' };
  if (normalizeText(l.question) !== normalizeText(r.question)) return { verdict: 'snippet_not_found' };
  if (!r.groups[l.vote].some((n) => sameLabel(n, l.name))) return { verdict: 'snippet_not_found' };
  const fits = OH_VOTES.flatMap((v) => r.groups[v]).filter((n) => fullNameLabelFits(n, lastName, fullName));
  if (fits.length !== 1 || !sameLabel(fits[0], l.name)) return { verdict: 'name_not_present' };
  return { verdict: 'verified', matchOffset: 0 };
}

function ohioLinesFor(url: string, text: string, lastName: string, fullName: string): string[] {
  const r = parseOhioRender(text, url);
  if (!r) return [];
  const out: string[] = [];
  for (const vote of OH_VOTES) {
    for (const name of r.groups[vote]) {
      if (fullNameLabelFits(name, lastName, fullName)) out.push(formatOhioVoteLine({ ...r, name, vote }));
    }
  }
  return out.length === 1 ? out : [];
}
