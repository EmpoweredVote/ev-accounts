/**
 * officialRecordEvidence — the saved-official-list lane of the research verifier.
 *
 * Most legislatures print a roll call or a sponsor list by surname only, so a snippet of the page can never
 * carry the person's full name, and LegiScan does not hold every session. This lane reads a FILE of official
 * records made beforehand from saved official pages, and checks one canonical line against it:
 *
 *   Official record TX 88th Legislature SB921 (Senate, 2023-03-28): "Parker" (Tan Parker, District 12) voted Yea.
 *   Official record TX 88th Legislature HB1444 (House): "Bucy" (John Bucy, District 136) is listed as a sponsor.
 *   Official record ID 2024 Regular Session S1374: Signed by the Governor on 2024-03-27.
 *
 * The third kind is a governor's signature (Idaho, 2026-12-24). A bill page prints "Signed by Governor on 03/27/24" and
 * never a name (a Maryland chapter law ends "Approved by the Governor, April 25, 2024"), so an office check stands in for the name check, as on LegiScan's pages (legiscanEvidence.ts): the
 * person must hold a dated term as governor of that state that covers the day. Its record has act `signed`, prints no
 * names and names no roster; the saved page must print the signature and that day together.
 *
 * The first name is what the page prints. The second is the one member of that chamber, at that time, whom the
 * printed name can mean. A line is verified only when every check in CHECKS passes, in that order; a refusal
 * names the check that refused it. Three rules hold throughout:
 *  - The page is the proof. The saved page must still have the hash in the file and must print the name.
 *  - A politician_id link and a fitting name are both REQUIRED, and neither is proof of the act.
 *  - Nothing falls back to our database, to LegiScan or to the live web.
 *
 * 🔴 Antipartisan rule: a record or roster that carries a party field is refused whole.
 */
import { createHash } from 'node:crypto';
import { normalizeText, type SnippetVerdict } from './researchVerifier.js';
import { getNameVariants } from './legiscan/helpers.js';
import { fitsAmong, heldGovernorship, type GovernorTerm } from './legiscanEvidence.js';

export const OFFICIAL_SIDES = ['Yea', 'Nay', 'Not voting'] as const;
export type OfficialSide = (typeof OFFICIAL_SIDES)[number];
export const OFFICIAL_CHAMBERS = ['House', 'Senate', 'Assembly', 'House and Senate'] as const;
export type OfficialChamber = (typeof OFFICIAL_CHAMBERS)[number];

/** One member of the chamber then. `politician_id` is the link to our person; without it no line verifies. */
export interface OfficialMember {
  name: string; first_name: string; middle_name?: string; last_name: string; suffix?: string; nickname?: string;
  district: string; politician_id?: string;
  /** The town or county the page prints beside this member ("BOYER of Poland", Maine). Set it only for members who share a surname. */
  place?: string;
}
export interface OfficialRecord {
  state: string; session: string; bill: string; chamber: OfficialChamber;
  /** The day of the vote or the signature. Null only for a sponsor list. */
  date: string | null;
  act: 'vote' | 'sponsor' | 'signed';
  url: string;
  /** The saved page, relative to the records file, and its sha256. */
  file: string; sha256: string;
  /** A second saved official page, for a vote page that prints no date (a bill history): it must print the date and the bill. */
  date_page?: { url: string; file: string; sha256: string };
  /** The totals the page prints. Required for a vote: the names must add up to them. */
  tally?: { yea: number; nay: number };
  /** Every name the page prints for this record, exactly as printed; `side` for a vote. */
  printed: { name: string; side?: OfficialSide }[];
  /** For a sponsor list: the store's bill id (WA-HJM-4003-2023). official-lines.ts matches on it; no check reads it. */
  instrument?: string;
  /** Key into `rosters`: every member of that chamber in that session ("House and Senate" = both). */
  roster: string;
}
export interface OfficialRecordsFile { version: 1; records: OfficialRecord[]; rosters: Record<string, OfficialMember[]> }

/** The checks, in order. A refusal reports the first one that failed. */
export const CHECKS = ['records-file', 'known-url', 'record-match', 'page-hash', 'page-date', 'record-integrity', 'name-printed', 'side',
  'one-member', 'line-member', 'linked-person', 'person-name', 'governor-then'] as const;
export type OfficialCheck = (typeof CHECKS)[number];

export interface OfficialLine {
  state: string; session: string; bill: string; chamber: OfficialChamber; date: string | null;
  printed: string; member: string; district: string; act: 'sponsor' | { voted: OfficialSide };
}

const CH = OFFICIAL_CHAMBERS.slice().sort((a, b) => b.length - a.length).join('|');
// Michigan names a joint resolution by letter, HJR U of 2004 (same-sex marriage, 2026-12-30): `HJRU` has no number.
const LINE = new RegExp(String.raw`^Official record ([A-Z]{2}) (.+) ([A-Z]{1,5}\d+[A-Z]?|[HS]JR[A-Z]{1,2}) \((${CH})(?:, (\d{4}-\d{2}-\d{2}))?\): `
  + String.raw`"([^"]+)" \((.+), District ([^()]+)\) (?:voted (${OFFICIAL_SIDES.join('|')})|(is listed as a sponsor))\.$`);

const SIGNED = /^Official record ([A-Z]{2}) (.+) ([A-Z]{1,5}\d+[A-Z]?): Signed by the Governor on (\d{4}-\d{2}-\d{2})\.$/;
export const formatSignedLine = (r: Pick<OfficialRecord, 'state' | 'session' | 'bill' | 'date'>): string =>
  `Official record ${r.state} ${r.session} ${r.bill}: Signed by the Governor on ${r.date}.`;

/** The parts of a signature line, or null. The gate reads the bill from it. */
export function parseSignedLine(text: string): { state: string; session: string; bill: string; date: string } | null {
  const g = SIGNED.exec(text.trim());
  return g && { state: g[1], session: g[2], bill: g[3], date: g[4] };
}

export function isOfficialLine(text: string): boolean { return /^Official record /.test(text.trim()); }

export function parseOfficialLine(text: string): OfficialLine | null {
  const m = LINE.exec(text.trim());
  if (!m || (m[9] && !m[5])) return null;
  return { state: m[1], session: m[2], bill: m[3], chamber: m[4] as OfficialChamber, date: m[5] ?? null, printed: m[6],
    member: m[7], district: m[8], act: m[9] ? { voted: m[9] as OfficialSide } : 'sponsor' };
}

export function formatOfficialLine(l: OfficialLine): string {
  return `Official record ${l.state} ${l.session} ${l.bill} (${l.chamber}${l.date ? `, ${l.date}` : ''}): `
    + `"${l.printed}" (${l.member}, District ${l.district}) ${l.act === 'sponsor' ? 'is listed as a sponsor' : `voted ${l.act.voted}`}.`;
}

/** A legislature's or government's own site: .gov, a state's .us host, or a named exception. */
// sutra.oslpr.org: Puerto Rico's bill tracker. Its /medidas/<id> pages are open; its robots file closes /SutraFiles/, where the /osl/ file links redirect.
const OFFICIAL_HOSTS = ['mainelegislature.org', 'palegis.us', 'sutra.oslpr.org'];
export function isOfficialHost(url: string): boolean {
  let u: URL;
  try { u = new URL(url); } catch { return false; }
  const h = u.hostname.toLowerCase();
  return u.protocol === 'https:' && (h.endsWith('.gov') || /\.state\.[a-z]{2}\.us$/.test(h)
    || OFFICIAL_HOSTS.some((o) => h === o || h.endsWith(`.${o}`)));
}

// ---------------------------------------------------------------------------------------------
// Names
// ---------------------------------------------------------------------------------------------

const SUFFIX = /\b(jr|sr|ii|iii|iv)\b/g;
const foldText = (s: string): string => normalizeText(s).replace(/'/g, '').replace(/[^a-z0-9]+/g, ' ').replace(SUFFIX, ' ')
  .replace(/\s+/g, ' ').trim();
const folded = new Map<string, string>();
/** Case, accents, apostrophes, punctuation and suffixes folded. Names repeat, so short results are kept. */
const fold = (s: string): string => {
  if (s.length > 80) return foldText(s);
  let hit = folded.get(s);
  if (hit === undefined) folded.set(s, hit = foldText(s));
  return hit;
};
const TITLE = /^\s*(?:(?:mr|madam|madame)\.?\s+)?(?:speaker|spk|president|senators?|sen|representatives?|reps?|delegates?|del)\b\.?\s*/i;

/** A printed name taken apart: its words, and the district number or the state if the page prints one beside it. */
function readPrinted(whole: string): { words: string[]; district: string | null; state: string | null; place: string | null } {
  // "Davis (IL)": the House Clerk prints the state where two members share a surname.
  const s = /\s\(([A-Z]{2})\)\s*$/.exec(whole);
  const printed = s ? whole.slice(0, s.index) : whole;
  // "Payne, 54th" and "Payne of the 54th" (Georgia), "Smith (District 12)" "Smith (12)" and "Brown 27" (Missouri).
  const d = /(?:(?:,|\sof the)\s*(\d+)(?:st|nd|rd|th)|\((?:district\s+)?(\d+)(?:st|nd|rd|th)?\)|\s(\d+))\s*$/i.exec(printed);
  const rest = (d ? printed.slice(0, d.index) : printed).replace(/\s+of\s+[A-Z].*$/, '');
  const place = /\s+of\s+([A-Z].*)$/.exec(d ? printed.slice(0, d.index) : printed);
  let bare = rest;
  for (let next = bare.replace(TITLE, ''); next !== bare; next = bare.replace(TITLE, '')) bare = next;
  return { words: fold(bare).split(' ').filter(Boolean), district: d ? String(Number(d[1] ?? d[2] ?? d[3])) : null, state: s ? s[1] : null,
    place: place ? place[1] : null };
}

const number = (district: string): string => String(Number(/\d+/.exec(district)?.[0] ?? NaN));

/** Every printed given name or initial must be one of the member's own, and the first must fit a name they go by. */
function givenFits(rest: string[], m: OfficialMember): boolean {
  if (!rest.length) return true;
  const go = [m.first_name, m.nickname ?? '', m.middle_name ?? ''].flatMap((n) => fold(n).split(' ')).filter(Boolean);
  const one = (w: string) => go.some((g) => (w.length === 1 || g.length === 1 ? g[0] === w[0]
    : g === w || getNameVariants(g).includes(w) || getNameVariants(w).includes(g)));
  // "Maloy, A. Cory" goes by the name after the initial.
  const goesBySecond = rest.length > 1 && rest[0].length === 1 && rest[1].length > 1 && one(rest[1]);
  // "Smith DB" (Oregon, David Brock Smith): two or three letters that are the first letters of the given names, in order.
  const given = [m.first_name, m.middle_name ?? ''].flatMap((n) => fold(n).split(' ')).filter(Boolean);
  if (rest.length === 1 && /^[a-z]{2,3}$/.test(rest[0]) && given.length === rest[0].length && given.map((g) => g[0]).join('') === rest[0]) return true;
  return rest.every((w, i) => one(w) || (i === 0 && goesBySecond) || (i > 0 && w.length === 1 && !fold(m.middle_name ?? '')));
}

/** Can this printed name mean this member? `part` accepts one whole word of a two-word surname. */
function printedFits(printed: string, m: OfficialMember, part = false): boolean {
  const { words, district, state, place } = readPrinted(printed);
  if (state !== null && !new RegExp(`^${state}(?![A-Za-z])`).test(m.district)) return false;
  if (district !== null && district !== number(m.district)) return false;
  if (place !== null && m.place && fold(place) !== fold(m.place)) return false;
  const last = fold(m.last_name);
  const targets = part ? last.split(' ').filter((w) => w.length > 2 && last.includes(' ')) : [last.replace(/ /g, '')];
  for (let n = 1; n <= words.length; n++) {
    if (targets.includes(words.slice(0, n).join('')) && givenFits(words.slice(n), m)) return true;
    if (targets.includes(words.slice(-n).join('')) && givenFits(words.slice(0, -n), m)) return true;
  }
  return false;
}

/** The members a printed name can mean. A part of a surname counts only when no whole surname fits. */
export function membersFor(printed: string, roster: OfficialMember[]): OfficialMember[] {
  const whole = roster.filter((m) => printedFits(printed, m));
  return whole.length ? whole : roster.filter((m) => printedFits(printed, m, true));
}

// ---------------------------------------------------------------------------------------------
// The file
// ---------------------------------------------------------------------------------------------

/** Reads a saved page: its bytes, and its text as printed. */
export type SavedPageReader = (file: string) => Promise<{ bytes: Uint8Array; text: string }>;
type Problem = { check: OfficialCheck; reason: string };
interface Loaded { record: OfficialRecord; roster: OfficialMember[]; problem: Problem | null }
export interface OfficialRecords { byUrl: Map<string, Loaded[]>; fileProblem: string | null }

const hasParty = (x: unknown): boolean => !!x && typeof x === 'object'
  && Object.entries(x).some(([k, v]) => (!Array.isArray(x) && /party/i.test(k)) || hasParty(v));

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Does the page print this day? A month and day alone ("03/07", Idaho) count only when the page prints the year too. */
export function printsDate(text: string, iso: string): boolean {
  const [y, m, d] = iso.split('-'); const M = Number(m); const D = Number(d); const name = MONTHS[M - 1];
  if (!name) return false;
  const has = (re: string) => new RegExp(`(?<!\\d)(?:${re})(?!\\d)`, 'i').test(text);
  const md = `0?${M}([/-])0?${D}`;
  return has(`${y}-${m}-${d}|${y}${m}${d}`) || has(`${md}\\1(?:${y}|${y.slice(2)})`)
    || has(`(?:${name}|${name.slice(0, 3)}\\.?|${name.slice(0, 4)}\\.)\\s+0?${D},?\\s+${y}`) || has(`0?${D}[\\s-]+(?:${name}|${name.slice(0, 3)})\\.?,?[\\s-]+${y}`)
    || (has(`${m}/${d}(?!/)`) && has(y));
}

/** The stored date is our own data, so the page must print it: Ohio's were a day late until someone looked (2026-12-22). */
async function dateProblem(r: OfficialRecord, date: string, text: string, read: SavedPageReader): Promise<string | null> {
  if (printsDate(text, date)) return null;
  const h = r.date_page;
  if (!h) return `the saved page does not print ${date}`;
  if (!isOfficialHost(h.url)) return `${h.url} is not an official site`;
  let page: { bytes: Uint8Array; text: string };
  try { page = await read(h.file); } catch (e) { return `the date page cannot be read: ${(e as Error).message}`; }
  if (createHash('sha256').update(page.bytes).digest('hex') !== h.sha256) return 'the date page does not have the hash in the file';
  const [, kind, n] = /^([A-Z]+)0*(\d+)/.exec(r.bill) ?? [];
  const bill = kind && new RegExp(`(?<![A-Za-z])${kind.split('').join('[. ]*')}[. ]*(?:No\\.? *)?0*${n}(?!\\d)`, 'i').test(page.text);
  if (!bill) return `the date page does not print ${r.bill}`;
  return printsDate(page.text, date) ? null : `the date page does not print ${date}`;
}

/** Does the page print a governor's signature on this day? The day must stand right after the words, or open the same history row, not elsewhere on the page. */
export const printsSignature = (text: string, date: string): boolean => {
  const t = text.replace(/\s+/g, ' ');
  // Massachusetts' bill history is a table of day, branch, action: "8/10/2026 Executive Signed by the Governor, Chapter 188 of the Acts of 2026".
  if ([...t.matchAll(/(?<![\d/])(\d{1,2}\/\d{1,2}\/\d{4}) Executive Signed by the Governor, Chapter \d+ of the Acts of \d{4}/g)].some((m) => printsDate(m[1], date))) return true;
  // Utah's bill history is a table of day, action, owner: "3/24/2022 Governor Signed Lieutenant Governor's office for filing".
  // Colorado's is day, location, action: "04/07/2025 Governor Governor Signed".
  if ([...t.matchAll(/(?<![\d/])(\d{1,2}\/\d{1,2}\/\d{4}) (?:Governor )?Governor Signed\b/g)].some((m) => printsDate(m[1], date))) return true;
  // Iowa's bill history is a table of day, action, journal page: "January 24, 2023 Signed by Governor . H.J. 177 .".
  if ([...t.matchAll(/(?<![\w,])([A-Z][a-z]+ \d{1,2}, \d{4}) Signed by Governor ?\. ?[HS]\.J\. \d+/g)].some((m) => printsDate(m[1], date))) return true;
  // Louisiana's is month and day, chamber, action, and the year stands in the page's heading: "06/19 S Signed by the Governor. Becomes Act No. 1.".
  if ([...t.matchAll(/(?<![\d/])(\d{2}\/\d{2}) [HS] Signed by the Governor\. Becomes Act No\. \d+/g)].some((m) => m[1] === `${date.slice(5, 7)}/${date.slice(8)}`)
    && printsDate(t, date)) return true;
  // Oregon's bill history is the open data service's list: "ActionDate":"2024-03-20T15:37:54","ActionText":"Governor signed.".
  if ([...t.matchAll(/"ActionDate": ?"(\d{4}-\d{2}-\d{2})T[\d:.]*", ?"ActionText": ?"Governor signed\.?"/g)].some((m) => m[1] === date)) return true;
  // South Dakota's action log gives two days for a signature: ActionDate is the day the Senate read the governor's letter, ActionDate2 the day the governor signed.
  if (t.split('"StatusText":').slice(1).some((x) => /^ ?"Signed by the Governor"/.test(x) && new RegExp(`"ActionDate2": ?"${date}"`).test(x))) return true;
  return [...t.matchAll(/(?<!\bnot )\b(?:signed|approved) by (?:the )?governor(?: on|,)? /gi)].some((m) => {
    const rest = t.slice(m.index + m[0].length);
    const day = /^(?:(?:Sun|Mon|Tues|Wednes|Thurs|Fri|Satur)day, (?=[A-Z]))?(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}-\d{2}-\d{2}|[A-Z][a-z]+\.? \d{1,2}, \d{4})/.exec(rest);
    return !!day && printsDate(day[0], date); // Kansas prints the weekday first: "Approved by Governor on Tuesday, April 8, 2025"
  });
};

async function problemOf(r: OfficialRecord, roster: OfficialMember[], read: SavedPageReader): Promise<Problem | null> {
  const bad = (check: OfficialCheck, reason: string): Problem => ({ check, reason });
  if (!isOfficialHost(r.url)) return bad('known-url', `${r.url} is not an official site`);
  let page: { bytes: Uint8Array; text: string };
  try { page = await read(r.file); } catch (e) { return bad('page-hash', `the saved page cannot be read: ${(e as Error).message}`); }
  if (createHash('sha256').update(page.bytes).digest('hex') !== r.sha256) return bad('page-hash', 'the saved page does not have the hash in the file');
  if (r.act === 'signed') {
    if (!r.date) return bad('record-integrity', 'a signature needs its date');
    return printsSignature(page.text, r.date) ? null : bad('page-date', `the saved page does not print a governor's signature on ${r.date}`);
  }
  if (!r.printed?.length) return bad('record-integrity', 'the record prints no names');
  if (!roster?.length) return bad('record-integrity', `no roster "${r.roster}"`);
  if (r.act === 'vote') {
    if (!r.date) return bad('record-integrity', 'a vote needs its date');
    const late = await dateProblem(r, r.date, page.text, read);
    if (late) return bad('page-date', late);
    const n = (s: OfficialSide) => r.printed.filter((p) => p.side === s).length;
    if (!r.tally || n('Yea') !== r.tally.yea || n('Nay') !== r.tally.nay) {
      return bad('record-integrity', `the names (${n('Yea')}-${n('Nay')}) do not add up to the printed totals`);
    }
    if (r.printed.length > roster.length) return bad('record-integrity', 'the page prints more names than the roster holds');
  } else if (r.act !== 'sponsor') return bad('record-integrity', 'the act must be vote, sponsor or signed');
  const words = new Set(fold(page.text).split(' '));
  const letters = fold(page.text).replace(/ /g, '');
  const lost = r.printed.find((p) => { const f = fold(p.name); return !letters.includes(f.replace(/ /g, '')) && !f.split(' ').every((w) => words.has(w)); });
  return lost ? bad('record-integrity', `the saved page does not print "${lost.name}"`) : null;
}

/** Load the file. A bad record is kept with its problem, so a line on it is refused with that reason. */
export async function loadOfficialRecords(json: string, read: SavedPageReader): Promise<OfficialRecords> {
  let f: OfficialRecordsFile;
  try { f = JSON.parse(json); } catch { return { byUrl: new Map(), fileProblem: 'the official-records file is not valid JSON' }; }
  if (f?.version !== 1 || !Array.isArray(f.records) || !f.records.length || !f.rosters) {
    return { byUrl: new Map(), fileProblem: 'the official-records file has no records' };
  }
  if (hasParty(f)) return { byUrl: new Map(), fileProblem: 'the official-records file carries a party field' };
  const byUrl = new Map<string, Loaded[]>();
  for (const record of f.records) {
    const roster = f.rosters[record.roster] ?? [];
    const at = byUrl.get(record.url) ?? byUrl.set(record.url, []).get(record.url)!;
    at.push({ record, roster, problem: await problemOf(record, roster, read) });
  }
  return { byUrl, fileProblem: null };
}

// ---------------------------------------------------------------------------------------------
// Check
// ---------------------------------------------------------------------------------------------

/** `otherNames`: names on file for this person besides the current one (politicians.alternate_names), such as a former surname. */
export interface OfficialPerson {
  fullName: string; lastName: string; politicianId: string; otherNames?: { fullName: string; lastName: string }[];
  /** Terms as governor (essentials.office_terms), for a signature. */
  governorTerms?: GovernorTerm[];
}

/** Check one canonical line. `records` is null when the batch has no official-records file. */
export function verifyOfficialLine(line: string, url: string, records: OfficialRecords | null, who: OfficialPerson): SnippetVerdict {
  const no = (check: OfficialCheck, reason: string): SnippetVerdict => ({ verdict: 'official_record_refused', check, reason });
  if (!records) return no('records-file', 'the batch has no official-records file');
  if (records.fileProblem) return no('records-file', records.fileProblem);
  const at = records.byUrl.get(url.trim());
  if (!at) return no('known-url', 'no official record has this URL');
  const g = parseSignedLine(line);
  if (g) {
    const signed = at.filter(({ record: r }) => r.act === 'signed' && r.state === g.state && r.session === g.session && r.bill === g.bill && r.date === g.date);
    if (signed.length !== 1) return no('record-match', `${signed.length} records on this page match the bill and the day it was signed`);
    if (signed[0].problem) return no(signed[0].problem.check, signed[0].problem.reason);
    return heldGovernorship(who.governorTerms, g.state, g.date) ? { verdict: 'verified', matchOffset: 0 }
      : no('governor-then', `${who.fullName} holds no dated term as governor of ${g.state} that covers ${g.date}`);
  }
  const l = parseOfficialLine(line);
  if (!l) return no('record-match', 'the line is not in the canonical form');
  const act = l.act === 'sponsor' ? 'sponsor' : 'vote';
  const hits = at.filter(({ record: r }) => r.state === l.state && r.session === l.session && r.bill === l.bill
    && r.chamber === l.chamber && r.date === l.date && r.act === act);
  if (hits.length !== 1) return no('record-match', `${hits.length} records on this page match the bill, chamber, date and act`);
  const { record, roster, problem } = hits[0];
  if (problem) return no(problem.check, problem.reason);

  const named = record.printed.filter((p) => p.name === l.printed);
  if (!named.length) return no('name-printed', `the page does not print "${l.printed}"`);
  const can = membersFor(l.printed, roster);
  // Namesakes who cast the same vote (Kansas prints "J. Claeys" twice, both Yea): when the page prints the name once for
  // each member it can be, and every one of those votes is alike, each of them cast it, whichever entry is whose.
  const alike = l.act !== 'sponsor' && named.length > 1 && named.length === can.length && named.every((p) => p.side === named[0].side);
  if (named.length > 1 && !alike) return no('one-member', `the page prints "${l.printed}" ${named.length} times`);
  if (l.act !== 'sponsor' && named[0].side !== l.act.voted) return no('side', `the page lists "${l.printed}" under ${named[0].side}`);

  if (can.length !== 1 && !alike) return no('one-member', `"${l.printed}" can be ${can.length} members of that chamber`);
  const member = can.find((m) => m.name === l.member && m.district === l.district) ?? can[0];
  // A second printed name that can also be this member means the roster or the list is not settled.
  if (record.printed.some((p) => !named.includes(p) && membersFor(p.name, roster).includes(member))) {
    return no('one-member', `the page prints a second name that can be ${member.name}`);
  }
  if (member.name !== l.member || member.district !== l.district) return no('line-member', `"${l.printed}" is ${member.name}, District ${member.district}`);
  if (!member.politician_id || member.politician_id !== who.politicianId) return no('linked-person', `${member.name} is not linked to this person`);
  if (roster.filter((m) => m.politician_id === who.politicianId).length !== 1) return no('linked-person', 'two members are linked to this person');
  if (![who, ...(who.otherNames ?? [])].some((n) => fitsAmong(member, roster, n.fullName, n.lastName))) return no('person-name', `${member.name} is not ${who.fullName}`);
  return { verdict: 'verified', matchOffset: 0 };
}

/** Every line the records hold for this person, each already verified. An evidence builder writes these. */
export function officialLinesFor(records: OfficialRecords, who: OfficialPerson): { url: string; line: string }[] {
  const out: { url: string; line: string }[] = [];
  for (const [url, at] of records.byUrl) {
    for (const { record: r, roster } of at) {
      if (r.act === 'signed') {
        const line = formatSignedLine(r);
        if (verifyOfficialLine(line, url, records, who).verdict === 'verified') out.push({ url, line });
        continue;
      }
      const member = roster.find((m) => m.politician_id === who.politicianId);
      if (!member) continue;
      for (const p of r.printed) {
        if (!membersFor(p.name, roster).includes(member)) continue;
        const line = formatOfficialLine({ state: r.state, session: r.session, bill: r.bill, chamber: r.chamber, date: r.date, printed: p.name,
          member: member.name, district: member.district, act: r.act === 'sponsor' ? 'sponsor' : { voted: p.side! } });
        if (verifyOfficialLine(line, url, records, who).verdict === 'verified') out.push({ url, line });
      }
    }
  }
  // Two entries of one printed name (Kansas, "Sen. J. Claeys" twice) give the same line: one line is enough.
  return out.filter((o, i) => out.findIndex((x) => x.url === o.url && x.line === o.line) === i);
}
