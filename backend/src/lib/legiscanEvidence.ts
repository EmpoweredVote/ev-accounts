/**
 * legiscanEvidence — the LegiScan lane of the research verifier.
 *
 * A state seat that rests on a sponsorship or a member vote often cannot pass the snippet-plus-name
 * test. Found on the Season 3 voting-rights Texas batch (tx-01, 2026-10-29): the Legislature's
 * robots.txt blocks /BillLookup/ (authors and history pages), the archived copies list members by
 * surname only, and 12 seats verified nothing. LegiScan holds the same records for every state,
 * with each sponsor and voter as a full name. Its web pages sit behind a bot challenge, so the
 * lane reads the API. The URL on the evidence row is LegiScan's public page; the API address is
 * never stored, because it carries our key.
 *
 * An evidence row carries ONE canonical line built from LegiScan data, which prints no party:
 *
 *   LegiScan TX 89th Legislature Regular Session HB5337: Gary Gates is listed as a cosponsor.
 *   LegiScan TX 89th Legislature Regular Session SB16, roll call 1532789 (Senate, 2025-04-01, "Read 3rd time"): Sarah Eckhardt voted Nay.
 *
 * The verifier re-reads the record and checks the line field by field: state, session, bill, and
 * either the sponsor role or the roll call, chamber, date, motion and vote. The name must be the
 * one LegiScan prints for that sponsor or voter, and it must be the politician's own (first name or
 * a nickname of it, and last name; hyphens, accents and suffixes folded). The checked line is what a
 * voter reads.
 *
 * A governor's signature is a third kind of line (Indiana SEA 10 of 2025, 2026-10-31). LegiScan's bill
 * history prints "Signed by the Governor" with a date but never the governor's name, so the name check
 * is replaced by an office check: the politician must hold a DATED term as governor of that state that
 * covers the signing day (`governorTerms`, from essentials.office_terms). An undated term proves nothing
 * about the day and never passes.
 *
 *   LegiScan IN 2025 Regular Session SB0010: Signed by the Governor on 2025-04-16.
 *
 * The US Congress is state "US" here, so the lane also verifies US Senate roll calls, which senate.gov's
 * firewall keeps from us (2026-11-02). senateRollCall.ts turns a senate.gov vote URL into its LegiScan one.
 *
 *   LegiScan US 119th Congress SB5, roll call 1472537 (Senate, 2025-01-20, "On Passage of the Bill S. 5 RC# 7"): Jerry Moran voted Yea.
 *
 * LegiScan has four sponsor kinds only (sponsor, primary sponsor, cosponsor, joint sponsor), so a
 * line never says "author": Texas authors and joint authors are both LegiScan primary sponsors.
 *
 * 🔴 Antipartisan rule: LegiScan people records carry `party` and `party_id`. The record fetcher
 * drops every party field before anything else reads the record, and nothing here prints one.
 */
import { aliasesFrom, normalizeText, type PageFetcher, type SnippetVerdict } from './researchVerifier.js';
import { getNameVariants } from './legiscan/helpers.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = any;

/** One LegiScan API call: (op, params) -> parsed response with status OK, or a thrown error. */
export type LegiscanQuery = (op: string, params: Record<string, string>) => Promise<Json>;

// A bill number: letters then digits ("HB5337", "SB0303"), or a Michigan letter-named joint resolution ("HJRB").
const BILL_NO = String.raw`(?:[A-Z]{1,5}\d+[A-Z]?|[HS]JR[A-Z]{1,2})`;
const BILL_URL = new RegExp(String.raw`^https:\/\/legiscan\.com\/([A-Z]{2})\/bill\/(${BILL_NO})\/(\d{4})(\/[A-Za-z0-9]+)?\/?$`);
const ROLLCALL_URL = new RegExp(String.raw`^https:\/\/legiscan\.com\/([A-Z]{2})\/rollcall\/(${BILL_NO})\/id\/(\d+)\/?$`);

const ROLES = { 0: 'sponsor', 1: 'primary sponsor', 2: 'cosponsor', 3: 'joint sponsor' } as const;
type Role = (typeof ROLES)[keyof typeof ROLES];
const VOTES = ['Yea', 'Nay', 'NV', 'Absent'] as const;
const CHAMBERS: Record<string, string> = { H: 'House', S: 'Senate', A: 'Assembly', J: 'Joint' };

const SPONSOR_LINE = new RegExp(String.raw`^LegiScan ([A-Z]{2}) (.+) (${BILL_NO}): (.+) is listed as an? (primary sponsor|cosponsor|joint sponsor|sponsor)\.$`);
const SIGNED_LINE = new RegExp(String.raw`^LegiScan ([A-Z]{2}) (.+) (${BILL_NO}): Signed by the Governor on (\d{4}-\d{2}-\d{2})\.$`);
/**
 * The bill-history action LegiScan prints for a governor's signature. Arizona prints "Governor Signed"; Utah adds where it was
 * filed; Florida prints "Approved by Governor" and Maryland "Approved by the Governor - Chapter 129" (2026-12-24); Virginia
 * "Approved by Governor-Chapter 1 (effective July 1, 2026)" (2026-12-30); Oregon "Governor signed." with a full stop, and Kansas
 * "Approved by Governor on Tuesday, April 8, 2025" (2026-12-30); Georgia "Senate Date Signed by Governor" (2026-12-30).
 */
const SIGNED_ACTION = /^(?:(?:(?:house|senate) date )?signed by (?:the )?governor\.?|approved by (?:the )?governor\.?(?: ?- ?chapter \d+)?(?: \(effective [^()]{4,30}\))?|governor signed\.?|governor signed in lieutenant governor's office for filing)$/i;
/** Kansas prints the day of the signature in the action itself; the entry's own date is a later one (HB 2054 of 2025: signed April 8, entered April 10). */
const SIGNED_ON = /^approved by (?:the )?governor on (?:[a-z]+day, )?([a-z]+) (\d{1,2}), (\d{4})\.?$/i;
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
/** The day a history entry says the governor signed, or null when it is not a signature. */
function signedDay(h: { action?: unknown; date?: unknown }): string | null {
  const action = String(h.action ?? '').trim();
  const on = SIGNED_ON.exec(action);
  if (on) {
    const month = MONTHS.indexOf(on[1].toLowerCase()) + 1;
    return month ? `${on[3]}-${String(month).padStart(2, '0')}-${on[2].padStart(2, '0')}` : null;
  }
  return SIGNED_ACTION.test(action) ? String(h.date) : null;
}
const VOTE_LINE = new RegExp(
  `^LegiScan ([A-Z]{2}) (.+) (${BILL_NO}), roll call (\\d+) \\((\\w+), (\\d{4}-\\d{2}-\\d{2}), "(.*)"\\): (.+) voted (${VOTES.join('|')})\\.$`,
);

export type LegiscanLine =
  | { kind: 'sponsor'; state: string; session: string; bill: string; name: string; role: Role }
  | { kind: 'vote'; state: string; session: string; bill: string; rollCallId: number; chamber: string;
      date: string; motion: string; name: string; vote: (typeof VOTES)[number] }
  | { kind: 'signed'; state: string; session: string; bill: string; date: string };

/** One term as governor: two-letter state, ISO start and end days (null when unknown or still serving). */
export interface GovernorTerm { state: string; start: string | null; end: string | null }

/** The politician a line is checked for: names from the bundle, and their terms as governor (if any). */
export interface LegiscanPerson {
  fullName: string; lastName: string; governorTerms?: GovernorTerm[];
  /** The other full names on file (politicians.alternate_names); one-word names are dropped (`aliasesFrom`). */
  aliases?: string[];
}

/** Did this person hold a dated term as governor of `state` on `date`? An undated start never counts. */
export function heldGovernorship(terms: GovernorTerm[] | undefined, state: string, date: string): boolean {
  return (terms ?? []).some((t) => t.state === state && t.start !== null && t.start <= date && (t.end === null || date <= t.end));
}

export function isLegiscanUrl(url: string): boolean {
  const u = url.trim();
  return BILL_URL.test(u) || ROLLCALL_URL.test(u);
}

export function formatLegiscanLine(l: LegiscanLine): string {
  const head = `LegiScan ${l.state} ${l.session} ${l.bill}`;
  if (l.kind === 'signed') return `${head}: Signed by the Governor on ${l.date}.`;
  if (l.kind === 'sponsor') return `${head}: ${l.name} is listed as ${/^[aeiou]/.test(l.role) ? 'an' : 'a'} ${l.role}.`;
  return `${head}, roll call ${l.rollCallId} (${l.chamber}, ${l.date}, "${l.motion}"): ${l.name} voted ${l.vote}.`;
}

export function parseLegiscanLine(text: string): LegiscanLine | null {
  const t = text.trim();
  const v = VOTE_LINE.exec(t);
  if (v) {
    return { kind: 'vote', state: v[1], session: v[2], bill: v[3], rollCallId: Number(v[4]), chamber: v[5],
      date: v[6], motion: v[7], name: v[8].trim(), vote: v[9] as (typeof VOTES)[number] };
  }
  const g = SIGNED_LINE.exec(t);
  if (g) return { kind: 'signed', state: g[1], session: g[2], bill: g[3], date: g[4] };
  const s = SPONSOR_LINE.exec(t);
  if (s) return { kind: 'sponsor', state: s[1], session: s[2], bill: s[3], name: s[4].trim(), role: s[5] as Role };
  return null;
}

// ---------------------------------------------------------------------------------------------
// Record fetcher: LegiScan URL -> a party-free JSON record, through the API
// ---------------------------------------------------------------------------------------------

/** Remove every party field, at any depth. */
function dropParty(x: Json): Json {
  if (Array.isArray(x)) return x.map(dropParty);
  if (x && typeof x === 'object') {
    const out: Json = {};
    for (const [k, v] of Object.entries(x)) if (!/party/i.test(k)) out[k] = dropParty(v);
    return out;
  }
  return x;
}

const PERSON_FIELDS = ['people_id', 'name', 'first_name', 'middle_name', 'last_name', 'suffix', 'nickname'] as const;
const personOf = (p: Json) => Object.fromEntries(PERSON_FIELDS.map((f) => [f, p?.[f] ?? '']));

/**
 * Build the URL -> record function the verifier reads. Each record is JSON text:
 *  - bill URL: `{ kind: 'bill', state, bill_number, bills: [{ session_name, sponsors: [...] }] }`: the
 *    ONE bill whose LegiScan page is this URL. A regular session and its special sessions reuse bill
 *    numbers for unrelated bills (each bill also carries `signed: [{ date, action }]`, its "Signed by
 *    the Governor" history steps) (Texas 2025 has three SB16s), so a session is a candidate only if it
 *    began in the URL's year and is regular for a URL with no session suffix (special for one with a
 *    suffix), and the bill is kept only if LegiScan's own `url` for it is this URL;
 *  - roll-call URL: `{ kind: 'rollcall', state, bill_number, session_name, roll_call_id, chamber,
 *    date, desc, votes: [{ vote_text, person }] }`.
 * Session lists, master lists and session people are cached for the life of the fetcher, so a
 * batch costs about one query per bill or roll call plus one per state and session.
 */
export function createLegiscanRecordFetcher(query: LegiscanQuery): (url: string) => Promise<string> {
  const memo = new Map<string, Promise<Json>>();
  const once = (op: string, params: Record<string, string>): Promise<Json> => {
    const key = `${op}:${JSON.stringify(params)}`;
    let hit = memo.get(key);
    if (!hit) {
      hit = query(op, params).then(dropParty);
      memo.set(key, hit);
      hit.catch(() => memo.delete(key));
    }
    return hit;
  };

  async function billRecord(url: string, state: string, number: string, year: number, special: boolean): Promise<string> {
    const sessions: Json[] = (await once('getSessionList', { state })).sessions ?? [];
    const bills: Json[] = [];
    for (const s of sessions.filter((x) => Number(x.year_start) === year && Boolean(Number(x.special)) === special)) {
      const list = (await once('getMasterListRaw', { id: String(s.session_id) })).masterlist ?? {};
      const hit = Object.entries(list).find(([k, b]: [string, Json]) => k !== 'session' && b?.number === number);
      if (!hit) continue;
      const bill = (await once('getBill', { id: String((hit[1] as Json).bill_id) })).bill;
      if (bill.url && bill.url.replace(/\/$/, '') !== url.replace(/\/$/, '')) continue;
      bills.push({
        session_name: bill.session?.session_name ?? s.session_name,
        sponsors: (bill.sponsors ?? []).filter((sp: Json) => sp.people_id && !sp.committee_sponsor)
          .map((sp: Json) => ({ ...personOf(sp), sponsor_type_id: sp.sponsor_type_id, sponsor_order: sp.sponsor_order })),
        signed: (bill.history ?? []).map((h: Json) => ({ date: signedDay(h), action: h.action })).filter((h: Json) => h.date),
      });
    }
    if (!bills.length) throw new Error(`LegiScan bill ${state} ${number} (${year}) not found`);
    if (bills.length > 1) throw new Error(`LegiScan bill ${state} ${number} (${year}) is ambiguous: ${bills.length} sessions`);
    return JSON.stringify({ kind: 'bill', state, bill_number: number, bills });
  }

  async function rollCallRecord(state: string, number: string, id: string): Promise<string> {
    const rc = (await once('getRollCall', { id })).roll_call;
    const bill = (await once('getBill', { id: String(rc.bill_id) })).bill;
    if (bill.bill_number !== number || bill.state !== state) throw new Error(`LegiScan roll call ${id} is not on ${state} ${number}`);
    const people: Json[] = (await once('getSessionPeople', { id: String(bill.session.session_id) })).sessionpeople?.people ?? [];
    const byId = new Map(people.map((p) => [p.people_id, p]));
    return JSON.stringify({
      kind: 'rollcall', state, bill_number: bill.bill_number, session_name: bill.session.session_name,
      roll_call_id: rc.roll_call_id, chamber: rc.chamber, date: rc.date, desc: rc.desc,
      votes: (rc.votes ?? []).filter((v: Json) => byId.has(v.people_id))
        .map((v: Json) => ({ vote_text: v.vote_text, person: personOf(byId.get(v.people_id)) })),
    });
  }

  return async (url: string) => {
    const u = url.trim();
    const b = BILL_URL.exec(u);
    if (b) return billRecord(u, b[1], b[2], Number(b[3]), Boolean(b[4]));
    const r = ROLLCALL_URL.exec(u);
    if (r) return rollCallRecord(r[1], r[2], r[3]);
    throw new Error(`not a LegiScan bill or roll-call URL: ${u}`);
  };
}

/**
 * Wrap a PageFetcher so LegiScan bill and roll-call URLs resolve to party-free records through the
 * API. Every other URL goes to `base` unchanged. Results are cached per URL, failures included.
 */
export function withLegiscanRecords(base: PageFetcher, records: (url: string) => Promise<string>): PageFetcher {
  const cache = new Map<string, ReturnType<PageFetcher>>();
  return (url) => {
    if (!isLegiscanUrl(url)) return base(url);
    let hit = cache.get(url);
    if (!hit) {
      hit = records(url)
        .then((text) => ({ ok: true as const, text }))
        .catch((err: any) => ({ ok: false as const, reason: err?.message ?? String(err) }));
      cache.set(url, hit);
    }
    return hit;
  };
}

// ---------------------------------------------------------------------------------------------
// Check
// ---------------------------------------------------------------------------------------------

const SUFFIX = /\b(jr|sr|ii|iii|iv|v)\b\.?/g;
/** Accents and case folded as the verifier folds names; hyphens and periods become spaces; suffixes and
 * apostrophes dropped (LegiScan prints Kaiali'i Kahele as "Kaialii"). */
const fold = (s: string): string => normalizeText(s).replace(/['`\u02BB]/g, '').replace(/[-.,]/g, ' ').replace(SUFFIX, '').replace(/\s+/g, ' ').trim();

/** "J.D." / "J. D." → "JD": two or more dotted initials are one name the person goes by, not two letters. */
const joinInitials = (s: string): string =>
  s.replace(/\b[A-Za-z]\.(?:\s*[A-Za-z]\.)+/g, (m) => m.replace(/[.\s]/g, ''));

/**
 * Surnames LegiScan is known to misspell, each checked by hand against the official record: our spelling →
 * LegiScan's. Exact entries only (never a fuzzy match): the first name must still fit as usual.
 * - GA, 2026-10-31: Timothy Bearden is printed "Timothy Beardon" (SB 86 of 2009 House roll call).
 * - CA, 2026-11-13: Tasha Boerner is printed under her former surname "Tasha Boerner Horvath" (AB 1127 of 2025
 *   Assembly roll call 1584327; she dropped "Horvath" in 2024).
 */
const LEGISCAN_SURNAME_MISSPELLINGS: Readonly<Record<string, readonly string[]>> = {
  bearden: ['beardon'],
  boerner: ['boerner horvath'],
};

/**
 * People a record made before a change of name lists under the earlier one, each checked by hand (one member number in
 * LegiScan for both names): our full name → the whole name the record prints. Exact entries only.
 * - CA, 2026-12-26: Akilah Weber Pierson (member 22918) is printed "Akilah Weber" in the sessions before 2025.
 * And a given name the record gets wrong, checked against the legislature's own printed roll call:
 * - KY, 2026-12-31: Cassie Chambers Armstrong is printed "Casey Chambers Armstrong" (HB 1 of 2026, Senate roll call
 *   1665079, 31-5; the Senate's page prints one "ChambersArmstrong", with the same vote).
 */
const LEGISCAN_FORMER_NAMES: Readonly<Record<string, readonly string[]>> = {
  'akilah weber pierson': ['akilah weber'],
  'cassie chambers armstrong': ['casey chambers armstrong'],
};

/** A title before the name ("Dr. Darshana R. Patel", CA 2026-11-13) is not a given name. */
const TITLE = /^\s*(?:dr|rev|hon|sen|rep)\.?\s+/i;

/**
 * How well LegiScan's person fits the politician's own name: 2 on the first name (the usual rule), 1 on a second
 * given name only, 0 not at all. A fit of 1 is a person who goes by a middle name, and it counts only when no one
 * else of that surname in the same record fits (`fitsAmong`). South Carolina, 2026-11-14: "Josiah Magnuson" is
 * LegiScan's Roy Josiah Magnuson, "Lee Hewitt" its William Lee Hewitt, "T. Case Brittain, Jr." its Thomas Case
 * Brittain, and "Wm. Weston J. Newton" its Weston Newton; each lost every vote line, and each was held.
 *
 * Florida, 2026-11-15 (fl-01), two more kinds, each checked against the state's own roll-call sheets:
 * - A nickname our name carries in quotes is a given name the person goes by: 'Randall Scott "Randy" Maggard' is
 *   LegiScan's Randy Maggard, 'Tobin Rogers "Toby" Overdorf' its Toby Overdorf. A fit of 2, as the first name.
 * - A surname that is the first word(s) of the other side's ("Busatta" / LegiScan's "Busatta Cabrera"; "Rayner" /
 *   "Rayner-Goolsby"; "Hart-Lowman" / "Hart" in older sessions) fits only when the record prints that surname whole,
 *   only on a first-name fit, and only as a fit of 1,
 *   so it counts only when no one else of that surname in the record fits.
 */
function personFit(p: Json, fullName: string, lastName: string): 0 | 1 | 2 {
  if (LEGISCAN_FORMER_NAMES[fold(fullName)]?.includes(fold(p.name ?? ''))) return 2;
  const last = fold(lastName);
  let recLast = fold(p.last_name ?? '');
  if (LEGISCAN_SURNAME_MISSPELLINGS[last]?.includes(recLast)) recLast = last;
  // A two-word last_name the record prints as one ("Capps Balkcom", printed "Jennifer Balkcom") fits
  // the printed surname, and only when that word is one of the two.
  const printedLast = fold(p.name ?? '').split(' ').pop() ?? '';
  const exactLast = recLast === last || (recLast.split(' ').includes(last) && printedLast === last);
  // One surname the first word(s) of the other: a part fit, never above 1 (Florida, 2026-11-15).
  const leads = (a: string, b: string) => { const [x, y] = [a.split(' '), b.split(' ')]; return x.length < y.length && x.every((w, i) => w === y[i]); };
  // The record must print its whole surname: "Capps Balkcom" printed "Jennifer Balkcom" goes by Balkcom, not Capps.
  const printsWhole = ` ${fold(p.name ?? '')}`.endsWith(` ${recLast}`);
  const partLast = !exactLast && !!last && !!recLast && printsWhole && (leads(last, recLast) || leads(recLast, last));
  if (!exactLast && !partLast) return 0;
  // A nickname in quotes ('Randall Scott "Randy" Maggard') is a name the person goes by; it is not a given name below.
  const quoted = [...fullName.matchAll(/["“]([^"”]+)["”]/g)].map((m) => fold(m[1])).filter(Boolean);
  // A leading initial ("A. Reece Pyrtle") gives way to the given name the person goes by.
  const words = fold(joinInitials(fullName.replace(/["“][^"”]*["”]/g, ' ').replace(TITLE, ''))).split(' ');
  const wants = [words[0] ?? '', ...quoted];
  if (words[0]?.length === 1 && words[1] && words[1] !== last) wants.push(words[1]);
  const first = fold(joinInitials(p.first_name ?? '')).split(' ')[0];
  // A first name printed as dotted initials ("J.J.", "J. M.") fits our name written the same way ("JJ") or the
  // initials of every given name before the surname ("Jose Manuel" → "jm"), never a single letter.
  if (/^[A-Za-z]\.(?:\s*[A-Za-z]\.)+$/.test((p.first_name ?? '').trim())) {
    const given = words.slice(0, words.lastIndexOf(last.split(' ')[0]));
    if (given.length > 1 && given.every((w) => w.length > 1)) wants.push(given.map((w) => w[0]).join(''));
  }
  const have = [first, fold(joinInitials(p.nickname ?? ''))].filter(Boolean);
  // Our name written as dotted initials ("J.D. Mesnard") fits a record that prints the first name in full and the middle
  // one ("Javan" / "D."), when the initials are exactly those two. A part fit: it counts only for the one such surname there.
  const dotted = /^([A-Za-z])\.\s*([A-Za-z])\.\s/.exec(fullName.trim());
  if (dotted && !partLast && first.length > 1 && first[0] === fold(dotted[1])
    && (fold(joinInitials(p.middle_name ?? ''))[0] ?? '') === fold(dotted[2])) return 1;
  if (have.some((h) => wants.some((want) => h === want || getNameVariants(h).includes(want) || getNameVariants(want).includes(h)))) return partLast ? 1 : 2;
  if (partLast) return 0;
  // A second given name, spelled out in full on both sides and letter for letter the same: ours against the
  // record's first name or nickname ("Wm. Weston J. Newton" / Weston), or our first against the record's middle
  // name ("Lee Hewitt" / William Lee; "T. Case Brittain" / Thomas Case, the initial fitting the first name).
  const whole = (w: string) => w.length >= 3;
  const given = words.slice(0, Math.max(1, words.lastIndexOf(last.split(' ')[0])));
  if (given.slice(1).some((g) => whole(g) && have.includes(g))) return 1;
  // Pennsylvania, 2026-12-26: the record prints an initial before the name the person goes by ("H. Scott" Conklin / Scott).
  const after = /^[A-Za-z]\.?\s+(\S+)$/.exec((p.first_name ?? '').trim());
  if (after && whole(fold(after[1])) && given[0] === fold(after[1])) return 1;
  // Virginia, 2026-12-28: the same, where our name spells the initial out ("H. Otto" Wachsmann / Howard Otto).
  if (after && whole(fold(after[1])) && given[1] === fold(after[1]) && given[0][0] === fold((p.first_name ?? '').trim())[0]) return 1;
  const middle = fold(joinInitials(p.middle_name ?? '')).split(' ')[0] ?? '';
  if (!whole(middle)) return 0;
  // ... or splits one given name in two ("Mary" "Louise" Isaacson / MaryLouise).
  if (given[0] === first + middle) return 1;
  if (given[0] === middle) return 1;
  if (given[0].length === 1 && given[1] === middle && first.startsWith(given[0])) return 1;
  return 0;
}

/**
 * Does this person of the record fit the politician? `all` is every person the record lists beside them (a bill's
 * sponsors, a roll call's voters): a middle-name fit counts only when it is the one fit of that surname there.
 *
 * `aliases` are the other full names on file for the politician. One counts only when the record prints that whole name,
 * for one person, and nobody there fits the politician's own name (DE-133, 2026-12-28: Ellen H. McLaughlin is printed
 * "Ellen Campbell" in Virginia's 2023 session, Billy Bob Faulkingham "William Faulkingham" in Maine's).
 */
export function fitsAmong(p: Json, all: Json[], fullName: string, lastName: string, aliases?: string[]): boolean {
  const fit = personFit(p, fullName, lastName);
  if (fit === 0) {
    const other = new Set(aliasesFrom(aliases).map(fold));
    const named = (o: Json) => other.has(fold(o.name ?? ''));
    return other.size > 0 && named(p) && all.filter(named).length === 1
      && !all.some((o) => personFit(o, fullName, lastName) > 0);
  }
  if (fit !== 1) return true;
  return all.filter((o) => personFit(o, fullName, lastName) > 0).length === 1;
}

/**
 * Check a canonical line against the record `withLegiscanRecords` fetched for `url`. `fullName`
 * and `lastName` are the politician's own, from the bundle. Returns `verified` with offset 0 when
 * every field matches; `snippet_not_found` when the record does not say this; `name_not_present`
 * when it does, for a person whose name is not this politician's.
 */
export function verifyLegiscanLine(
  line: string, url: string, recordText: string, names: LegiscanPerson,
): SnippetVerdict {
  const l = parseLegiscanLine(line);
  let rec: Json;
  try { rec = JSON.parse(recordText); } catch { return { verdict: 'snippet_not_found' }; }
  if (!l || !isLegiscanUrl(url) || rec.state !== l.state || rec.bill_number !== l.bill) return { verdict: 'snippet_not_found' };
  if (l.kind === 'signed') {
    if (rec.kind !== 'bill') return { verdict: 'snippet_not_found' };
    const bill = (rec.bills ?? []).find((b: Json) => b.session_name === l.session);
    if (!(bill?.signed ?? []).some((h: Json) => h.date === l.date)) return { verdict: 'snippet_not_found' };
    return heldGovernorship(names.governorTerms, l.state, l.date)
      ? { verdict: 'verified', matchOffset: 0 } : { verdict: 'name_not_present' };
  }
  const sameName = (p: Json) => fold(p.name ?? '') === fold(l.name);

  let who: Json | undefined;
  let among: Json[];
  if (l.kind === 'sponsor') {
    if (rec.kind !== 'bill') return { verdict: 'snippet_not_found' };
    const bill = (rec.bills ?? []).find((b: Json) => b.session_name === l.session);
    among = bill?.sponsors ?? [];
    who = among.find((sp: Json) => sameName(sp) && ROLES[sp.sponsor_type_id as keyof typeof ROLES] === l.role);
  } else {
    if (rec.kind !== 'rollcall' || rec.session_name !== l.session || rec.roll_call_id !== l.rollCallId
      || (CHAMBERS[rec.chamber] ?? rec.chamber) !== l.chamber || rec.date !== l.date
      || normalizeText(rec.desc ?? '') !== normalizeText(l.motion)) return { verdict: 'snippet_not_found' };
    among = (rec.votes ?? []).map((v: Json) => v.person);
    who = (rec.votes ?? []).find((v: Json) => sameName(v.person) && v.vote_text === l.vote)?.person;
  }
  if (!who) return { verdict: 'snippet_not_found' };
  if (!fitsAmong(who, among, names.fullName, names.lastName, names.aliases)) return { verdict: 'name_not_present' };
  return { verdict: 'verified', matchOffset: 0 };
}

/**
 * Every canonical line a record holds for this politician: one per sponsorship on a bill URL (per
 * session), one per governor's signature they made as governor, one vote on a roll-call URL. This is how an evidence builder writes the lines, so they
 * are exactly what verifyLegiscanLine accepts.
 */
export function legiscanLinesFor(url: string, recordText: string, names: LegiscanPerson): string[] {
  const rec: Json = JSON.parse(recordText);
  const out: LegiscanLine[] = [];
  if (rec.kind === 'bill') {
    for (const b of rec.bills ?? []) {
      for (const sp of b.sponsors ?? []) {
        const role = ROLES[sp.sponsor_type_id as keyof typeof ROLES];
        if (role && fitsAmong(sp, b.sponsors, names.fullName, names.lastName, names.aliases)) {
          out.push({ kind: 'sponsor', state: rec.state, session: b.session_name, bill: rec.bill_number, name: sp.name, role });
        }
      }
      for (const h of b.signed ?? []) {
        if (heldGovernorship(names.governorTerms, rec.state, h.date)) {
          out.push({ kind: 'signed', state: rec.state, session: b.session_name, bill: rec.bill_number, date: h.date });
        }
      }
    }
  } else if (rec.kind === 'rollcall') {
    const voters: Json[] = (rec.votes ?? []).map((v: Json) => v.person);
    for (const v of rec.votes ?? []) {
      if (!fitsAmong(v.person, voters, names.fullName, names.lastName, names.aliases)) continue;
      out.push({ kind: 'vote', state: rec.state, session: rec.session_name, bill: rec.bill_number, rollCallId: rec.roll_call_id,
        chamber: CHAMBERS[rec.chamber] ?? rec.chamber, date: rec.date, motion: rec.desc, name: v.person.name, vote: v.vote_text });
    }
  }
  return out.map(formatLegiscanLine).filter((l) => verifyLegiscanLine(l, url, recordText, names).verdict === 'verified');
}
