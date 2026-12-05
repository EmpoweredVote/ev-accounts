/**
 * legislativeServiceMatch.ts — the pure rules behind scripts/legislative-service-openstates.ts: which Open States
 * `people` record is ours, and which of its roles become essentials.legislative_service spans (CA_0296).
 *
 * Fail closed throughout: a person we cannot place gets no rows, never a guessed person's; a date the source does not
 * give stays unknown ("Don't invent dates"); a span we can show is wrong is dropped and flagged, never repaired.
 */
import { surnameMatches, type Chamber } from './termStartRules.js';

export interface OsRole { start_date?: string; end_date?: string; type: string; district: string; jurisdiction?: string }
export interface OsPerson { id: string; name: string; given_name?: string; family_name?: string; other_names?: { name: string }[]; roles: OsRole[] }
/** One of our people. A seat's chamber is OUR chamber name (essentials.chambers.name); district is its number. */
export interface Entry { politician_id: string; full_name: string; kinds: Set<string>; seats: { chamber: string; district: string | null }[] }
export interface Span { chamber: Chamber; district: string; service_start: string | null; start_precision: string; service_end: string | null; end_precision: string | null }

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const familyOf = (p: OsPerson) => p.family_name ?? p.name.split(' ').pop()!;
// "Turner Ford" and "Turner-Ford" are one surname (MS, 2026-12-05: three members refused over the hyphen alone).
// OH's YAML spells Lawson-Rowe with U+2010; any Unicode hyphen or dash counts as a hyphen (2026-12-05).
const unhyphen = (s: string) => s.replace(/[-\u2010-\u2015]/g, ' ');
// surnameMatches drops periods from our name's words but not the family name's: "St. Germaine" never matched
// "Alicia St. Germaine" (MI, 2026-12-05), so the family name loses its periods here.
/**
 * Does our name carry this record's surname? Its family name, or a surname the record itself states in a "Last, First"
 * other name ("Van Schoiack, Dean" for family VanSchoiack; "Ramos, Ana-Maria" for Rodriguez Ramos; "Fairly, Caroline"
 * for Dunmoyer, her other surname). A "First Last" other name is not read: which words are the surname is a guess.
 */
const surnameAgrees = (fullName: string, p: OsPerson) =>
  [familyOf(p), ...(p.other_names ?? []).filter((o) => o.name.includes(',')).map((o) => o.name.split(',')[0])]
    .some((fam) => fam.trim() !== '' && surnameMatches(unhyphen(fullName), unhyphen(fam).replace(/\./g, '')));
/**
 * Is our surname (the last word of our name, suffixes dropped) one whole part of the record's two-or-more-part family
 * name? "Beth Helfrich" for "Gardner Helfrich" (NC), "Bagnall" for "Bagnall Tudball" (MD) (2026-12-05). This alone is
 * NOT agreement: matchPerson accepts it only for the id our map holds AND a record sitting in our seat.
 */
const surnamePartOf = (fullName: string, p: OsPerson) => {
  const ours = fold(unhyphen(fullName)).replace(/[.,]/g, '').split(/\s+/).filter((w) => !/^(jr|sr|ii|iii|iv)$/.test(w));
  const parts = fold(unhyphen(familyOf(p))).replace(/\./g, '').split(/\s+/).filter(Boolean);
  return parts.length > 1 && ours.length > 1 && parts.includes(ours[ours.length - 1]);
};
/**
 * One spelling for a district, ours or the YAML's: case folded, leading zeros dropped, and a list of counties joined
 * the same way. MA names its districts: our "Norfolk-Plymouth-Bristol" is the YAML's "Norfolk, Plymouth and Bristol"
 * (2026-12-05, batch 3).
 */
export const districtKey = (d: string | null | undefined) =>
  String(d ?? '').toLowerCase().trim().replace(/\s*,\s*(?:and\s+)?|\s+and\s+|\s*-\s*/g, '-').replace(/\s+/g, ' ').replace(/^0+(?=\d)/, '');
const isLeg = (r: OsRole) => r.type === 'upper' || r.type === 'lower';
const today = () => new Date().toISOString().slice(0, 10);
const openRoles = (p: OsPerson) => (p.roles ?? []).filter((r) => isLeg(r) && (!r.end_date || r.end_date > today()));

/**
 * Our chamber names → upper/lower, read from the YAML rather than a hard-coded map: each member matched by Open States
 * id votes with the type of their open role in the seat's district. A chamber whose votes split is a conflict and maps
 * to nothing, unless one type holds at least 90% of at least 10 votes: then it maps to that type and the stray votes
 * are reported in `outliers` (ME, 2026-12-05: the new Senate sat on Dec 3, the YAML still shows Lucien Daigle in House
 * district 1, and our Senate district 1 seat cast one "lower" vote against 34 "upper"). A chamber with no votes maps
 * to nothing. Either way an unmapped chamber's seats cannot be seat-matched.
 */
export function learnChamberTypes(votes: { chamber: string; district: string | null; person: OsPerson }[]): { map: Record<string, Chamber>; conflicts: string[]; outliers: string[] } {
  const seen = new Map<string, Map<Chamber, string[]>>();
  for (const v of votes) {
    if (!v.district) continue;
    for (const r of openRoles(v.person)) {
      if (districtKey(r.district) !== districtKey(v.district)) continue;
      const s = seen.get(v.chamber) ?? new Map<Chamber, string[]>();
      s.set(r.type as Chamber, [...(s.get(r.type as Chamber) ?? []), `${v.person.name} (${r.type} ${r.district})`]); seen.set(v.chamber, s);
    }
  }
  const map: Record<string, Chamber> = {}; const conflicts: string[] = []; const outliers: string[] = [];
  for (const [chamber, types] of seen) {
    const ranked = [...types].sort((a, b) => b[1].length - a[1].length);
    const total = ranked.reduce((n, [, who]) => n + who.length, 0);
    if (ranked.length === 1) map[chamber] = ranked[0][0];
    else if (total >= 10 && ranked[0][1].length >= 0.9 * total) {
      map[chamber] = ranked[0][0];
      for (const [, who] of ranked.slice(1)) for (const w of who) outliers.push(`${chamber} = ${ranked[0][0]} (${ranked[0][1].length} of ${total}); stray: ${w}`);
    } else conflicts.push(`${chamber}: YAML says ${ranked.map(([t, who]) => `${t} ${who.length}`).join(' and ')}`);
  }
  return { map, conflicts, outliers };
}

export interface Match { os?: OsPerson; method: string; flags: string[] }

/**
 * 1. By the Open States person id our id map holds for this person (seat-matched by the weekly member-ids job). The
 *    record's surname must agree with ours (surnameAgrees; a hyphen counts as a space), or ours must be one whole part of
 *    its compound family name while the record sits in our seat (flagged `surname-part-of-compound`); if neither, or the map holds two ids for one person, the id is
 *    refused and NO fallback runs (a wrong id row is a defect to fix, not a reason to guess by name). An id the people
 *    data does not hold falls back to rules 2 and 3, flagged `openstates-id-not-in-people`. An id match whose person holds no open role in our seat is
 *    kept and flagged `id-seat-differs`.
 * 2. Otherwise by seat: the Open States member with an open role in the same chamber type + district whose surname agrees.
 * 3. Otherwise a UNIQUE person of the state whose family name ends our name and whose given name is our first word.
 */
export function matchPerson(e: Entry, people: OsPerson[], osIds: string[], chamberTypes: Record<string, Chamber>): Match {
  const flags: string[] = [];
  const ids = [...new Set(osIds)];
  if (ids.length > 1) return { method: '', flags: [`id-map-ambiguous-${ids.length}`] };
  if (ids.length === 1) {
    const os = people.find((p) => p.id === ids[0]);
    if (!os) flags.push('openstates-id-not-in-people');
    else {
      const inSeat = e.seats.some((s) => openRoles(os).some((r) => r.type === chamberTypes[s.chamber] && districtKey(r.district) === districtKey(s.district)));
      if (!surnameAgrees(e.full_name, os)) {
        if (!(inSeat && surnamePartOf(e.full_name, os))) return { method: '', flags: [...flags, 'id-surname-disagrees'] };
        flags.push('surname-part-of-compound');
      }
      if (e.seats.length && !inSeat) flags.push('id-seat-differs');
      return { os, method: 'openstates id (id map)', flags };
    }
  }
  for (const s of e.seats) {
    const type = chamberTypes[s.chamber];
    if (!s.district || !type) continue;
    const hit = people.filter((p) => openRoles(p).some((r) => r.type === type && districtKey(r.district) === districtKey(s.district)) && surnameAgrees(e.full_name, p));
    if (hit.length === 1) return { os: hit[0], method: `seat ${type} ${s.district} + surname`, flags };
  }
  // Name match: our surname must be the person's family name AT THE END of our name (suffixes dropped), and our first
  // word must be their given name. Open States other_names carry "Last, First" forms ("Miranda, Catherine"): read the
  // part after the comma as the given name, or "Miranda Lopez" matches Catherine Miranda (found 2026-09-27).
  const toks = fold(e.full_name).replace(/[.,]/g, ' ').split(/\s+/).filter((t) => t && !/^(jr|sr|ii|iii|iv)$/.test(t));
  const first = toks[0];
  const endsWith = (fam: string) => { const f = fold(fam).replace(/[.,]/g, ' ').split(/\s+/).filter(Boolean); return f.length > 0 && f.length < toks.length && f.every((w, j) => toks[toks.length - f.length + j] === w); };
  const givens = (p: OsPerson) => [p.given_name ?? p.name.split(' ')[0],
    ...(p.other_names ?? []).map((o) => (o.name.includes(',') ? o.name.split(',')[1].trim().split(/\s+/)[0] : o.name.split(/\s+/)[0]))];
  const hit = people.filter((p) => (p.roles ?? []).some(isLeg) && endsWith(familyOf(p)) && givens(p).some((g) => fold(g ?? '').replace(/[.,]/g, '') === first));
  if (hit.length === 1) return { os: hit[0], method: 'family + first given name (unique in state)', flags };
  flags.push(hit.length > 1 ? `openstates-ambiguous-${hit.length}` : e.kinds.has('seated') ? 'openstates-no-match-seated' : 'openstates-no-match');
  return { method: '', flags };
}

const precisionOf = (d?: string) => (!d ? 'unknown' : /^\d{4}-\d{2}-\d{2}$/.test(d) ? 'day' : /^\d{4}-\d{2}$/.test(d) ? 'month' : /^\d{4}$/.test(d) ? 'year' : 'bad');
const asDate = (d?: string) => (!d ? null : d.length === 4 ? `${d}-01-01` : d.length === 7 ? `${d}-01` : d);
const DAY = 86_400_000;

/** Do two spans share more than a hand-over day? An unknown start reaches back without limit; no end is open. */
function overlap(a: Span, b: Span): boolean {
  const start = [a.service_start ?? '0001-01-01', b.service_start ?? '0001-01-01'].sort()[1];
  const end = [a.service_end ?? '9999-12-31', b.service_end ?? '9999-12-31'].sort()[0];
  return (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / DAY > 1;
}

/**
 * Every upper/lower role in the state becomes one span, dates exactly as the source gives them (an end after `today`
 * is not yet an end: the span is open). Dropped and flagged:
 * a span that ends before it starts (`source-span-inverted`); and every CLOSED span that overlaps another span by more
 * than a day (`source-spans-overlap-<n>`) — nobody sits twice at once, so one of the two is wrong and we cannot tell
 * which. The open span is never dropped: our own seat corroborates it.
 */
export function spansOf(os: OsPerson, jurisdiction: string, today = new Date().toISOString().slice(0, 10)): { spans: Span[]; flags: string[] } {
  const flags: string[] = [];
  // An end date after today is a scheduled end, not a fact yet (UT gives sitting members their term's last day): the
  // member still serves, so the span is open. Our seat and the legislature's roster check that.
  const ended = (r: OsRole) => !!r.end_date && asDate(r.end_date)! <= today;
  const all: Span[] = (os.roles ?? []).filter((r) => isLeg(r) && (!r.jurisdiction || r.jurisdiction === jurisdiction)).map((r) => ({ ...r, end_date: ended(r) ? r.end_date : undefined })).map((r) => {
    const sp = precisionOf(r.start_date), ep = r.end_date ? precisionOf(r.end_date) : null;
    if (sp === 'bad' || ep === 'bad') flags.push('unparsed-date');
    return { chamber: r.type as Chamber, district: String(r.district ?? ''), service_start: asDate(r.start_date), start_precision: sp, service_end: asDate(r.end_date), end_precision: ep };
  }).filter((sp) => {
    if (sp.service_start && sp.service_end && sp.service_start > sp.service_end) { flags.push('source-span-inverted'); return false; }
    return true;
  });
  const drop = new Set<number>();
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    if (!overlap(all[i], all[j])) continue;
    if (all[i].service_end) drop.add(i);
    if (all[j].service_end) drop.add(j);
  }
  if (drop.size) flags.push(`source-spans-overlap-${drop.size}`);
  return { spans: all.filter((_, i) => !drop.has(i)), flags };
}
