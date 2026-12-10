/**
 * crosswalk.ts — the reviewed session crosswalk, backend/data/bill-history/session-crosswalk.tsv.
 *
 * ADR 0010 § 2 "Matching sessions" and § 3: one row per Open States session the backfill touches, saying
 * which LegiScan session it matches (or none) and which source holds it in the database. Two readers:
 *   - the Open States importer refuses a session with no row, and skips one held by LegiScan;
 *   - the weekly LegiScan refresh skips every LegiScan session a row marks `openstates`, so it cannot
 *     re-create rows a swap deleted.
 * The file is parsed strictly: a malformed row throws, because a silently dropped row would let either
 * importer write into a session that belongs to the other.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** src/lib/openstates → backend/data/bill-history (also right from dist/lib/openstates). */
export const CROSSWALK_PATH = path.resolve(HERE, '../../../data/bill-history/session-crosswalk.tsv');

/**
 * Who holds a session's rows in the database. `openstates+legiscan` (ADR 0010 § 3a, amendment 2026-12-07): Open States
 * is the base and LegiScan supplements it inside one session (scripts/bill-history/openstates-merge.ts). The session row
 * and its LegiScan bill rows stay; LegiScan rows Open States duplicates are gone.
 */
export type HeldBy = 'openstates' | 'legiscan' | 'openstates+legiscan';

export interface CrosswalkRow {
  state: string;
  identifier: string;
  classification: 'primary' | 'special';
  startYear: number;
  endYear: number;
  /** The LegiScan session id this session matches, or null for `none`. */
  legiscanSessionId: number | null;
  heldBy: HeldBy;
  note: string;
  /**
   * Reviewed corrections of a session date the dump has wrong, written in the note as
   * `[date-fix end_date <dump's date> -> <right date> source <url>]` (CO 2021A: end 2022-06-08 for 2021-06-08). The
   * importer refuses a fix whose old date is no longer the dump's, and a corrected range that leaves out a roll call.
   */
  dateFixes: DateFix[];
  /**
   * A reviewed correction of the session's class the dump has wrong, written in the note as
   * `[class-fix <dump's class> -> <right class> source <url>]` (AZ 55th-2nd-regular, 2022: classed `special`, a regular
   * session). The right class is the row's own `classification`. The importer refuses a fix whose old class is no longer
   * the dump's. Null when the note has none.
   */
  classFix: ClassFix | null;
  /**
   * A bill-number series inside the named LegiScan dataset, written in the note as `[series FROM-TO]` (9x TN item 3):
   * Tennessee's General Assembly dataset also holds the assembly's extraordinary sessions, numbered 7001+, 8001+, 9001+.
   * Only on a LegiScan-held special row; the regular row keeps the whole dataset (its supplement refuses the series,
   * SPECIAL_SERIES_FROM). The disk loader loads only bills numbered FROM..TO, into a session of their own whose
   * external_id is legiscanSessionExternalId(row). Null when the note has none.
   */
  series: Series | null;
}

export interface Series { from: number; to: number }

const SERIES = /\[series ([^\]]*)\]/g;

/** The `[series FROM-TO]` token of a note; throws on a malformed one, or two. */
export function parseSeries(note: string, where: string): Series | null {
  const all = [...note.matchAll(SERIES)];
  if (!all.length) {
    if (note.includes('[series')) throw new Error(`${where}: malformed [series …]`);
    return null;
  }
  if (all.length > 1) throw new Error(`${where}: two series tokens`);
  const b = all[0][1].trim().match(/^(\d+)-(\d+)$/);
  if (!b || Number(b[1]) > Number(b[2])) throw new Error(`${where}: malformed [series …]; write [series 7000-7999] (from <= to)`);
  return { from: Number(b[1]), to: Number(b[2]) };
}

/** Whether a bill number's trailing digits lie in the series (HB7001, SJR 7005). A number with no digits is in none. */
export function billInSeries(billNumber: string, series: Series): boolean {
  const m = String(billNumber ?? '').match(/(\d+)\s*$/);
  if (!m) return false;
  const n = Number(m[1]);
  return n >= series.from && n <= series.to;
}

/**
 * The legislative_sessions.external_id of a LegiScan-held row: the LegiScan id, or `<id>:<from>-<to>` for a series row, so
 * a series session never shares the dataset's own session row (the weekly job and the other tools key on the bare id).
 */
export function legiscanSessionExternalId(row: Pick<CrosswalkRow, 'legiscanSessionId' | 'series' | 'state' | 'identifier'>): string {
  if (row.legiscanSessionId === null) throw new Error(`${row.state} ${row.identifier}: no LegiScan session`);
  return row.series ? `${row.legiscanSessionId}:${row.series.from}-${row.series.to}` : String(row.legiscanSessionId);
}

/** The row a disk load of one LegiScan dataset means: the whole row when `series` is null, else the row of that series. */
export function rowForLegiscanSession(rows: CrosswalkRow[], state: string, legiscanSessionId: number, series: Series | null): CrosswalkRow | undefined {
  return rows.find((r) => r.state === state && r.legiscanSessionId === legiscanSessionId
    && (series ? r.series?.from === series.from && r.series?.to === series.to : r.series === null));
}

export interface ClassFix { from: 'primary' | 'special'; to: 'primary' | 'special'; source: string }

const CLASS_FIX = /\[class-fix ([^\]]*)\]/g;
const CLASS_FIX_BODY = /^(primary|special) -> (primary|special) source (https?:\/\/\S+)$/;

/** The `[class-fix …]` token of a note; throws on a malformed one, two, a no-op, or one whose result is not `cls`. */
export function parseClassFix(note: string, cls: string, where: string): ClassFix | null {
  const all = [...note.matchAll(CLASS_FIX)];
  if (!all.length) {
    if (note.includes('[class-fix')) throw new Error(`${where}: malformed [class-fix …]`);
    return null;
  }
  if (all.length > 1) throw new Error(`${where}: two class-fix tokens`);
  const b = all[0][1].trim().match(CLASS_FIX_BODY);
  if (!b) throw new Error(`${where}: malformed [class-fix …]; write [class-fix special -> primary source <url>]`);
  if (b[1] === b[2]) throw new Error(`${where}: a class-fix from ${b[1]} to itself`);
  if (b[2] !== cls) throw new Error(`${where}: the class-fix gives ${b[2]}, the row's classification is ${cls}`);
  return { from: b[1] as ClassFix['from'], to: b[2] as ClassFix['to'], source: b[3] };
}

export interface DateFix { field: 'start_date' | 'end_date'; from: string; to: string; source: string }

const DATE_FIX = /\[date-fix ([^\]]*)\]/g;
// The old date is `none` where the dump leaves the date empty (Missouri 2018: no end date; bill-history 4.x MO, 2026-12-08).
const DATE_FIX_BODY = /^(start_date|end_date) (\d{4}-\d{2}-\d{2}|none) -> (\d{4}-\d{2}-\d{2}) source (https?:\/\/\S+)$/;

/** The `[date-fix …]` tokens of a note; throws on a malformed one, or two for one field. */
export function parseDateFixes(note: string, where: string): DateFix[] {
  const out: DateFix[] = [];
  for (const m of note.matchAll(DATE_FIX)) {
    const b = m[1].trim().match(DATE_FIX_BODY);
    if (!b) throw new Error(`${where}: malformed [date-fix …]; write [date-fix end_date YYYY-MM-DD -> YYYY-MM-DD source <url>]`);
    if (out.some((f) => f.field === b[1])) throw new Error(`${where}: two date-fix tokens for ${b[1]}`);
    out.push({ field: b[1] as DateFix['field'], from: b[2], to: b[3], source: b[4] });
  }
  if (!out.length && note.includes('[date-fix')) throw new Error(`${where}: malformed [date-fix …]`);
  return out;
}

const HEADER = ['state', 'openstates_identifier', 'classification', 'start_year', 'end_year', 'legiscan_session_id', 'held_by', 'note'];

export function parseCrosswalk(text: string): CrosswalkRow[] {
  const lines = text.split('\n').map((l) => l.replace(/\r$/, '')).filter((l) => l.trim() && !l.startsWith('#'));
  if (!lines.length) throw new Error('session crosswalk: empty');
  const header = lines[0].split('\t');
  if (header.join('\t') !== HEADER.join('\t')) {
    throw new Error(`session crosswalk: header must be ${HEADER.join(' | ')}; got ${header.join(' | ')}`);
  }
  const rows: CrosswalkRow[] = [];
  const seen = new Set<string>();
  const seenLegiscan = new Map<number, string>();
  const seenSeries = new Map<number, Array<Series & { key: string }>>();
  for (const [i, line] of lines.slice(1).entries()) {
    const where = `session crosswalk row ${i + 2}`;
    const f = line.split('\t');
    if (f.length !== HEADER.length) throw new Error(`${where}: ${f.length} fields, expected ${HEADER.length}`);
    const [state, identifier, cls, sy, ey, ls, heldBy, note] = f.map((x) => x.trim());
    if (!/^[A-Z]{2}$/.test(state)) throw new Error(`${where}: state "${state}" is not a USPS code`);
    if (!identifier) throw new Error(`${where}: empty openstates_identifier`);
    if (cls !== 'primary' && cls !== 'special') throw new Error(`${where}: classification "${cls}" is not primary|special`);
    if (!/^\d{4}$/.test(sy) || !/^\d{4}$/.test(ey) || Number(ey) < Number(sy)) throw new Error(`${where}: bad years ${sy}-${ey}`);
    if (ls !== 'none' && !/^\d+$/.test(ls)) throw new Error(`${where}: legiscan_session_id "${ls}" is not a number or none`);
    if (heldBy !== 'openstates' && heldBy !== 'legiscan' && heldBy !== 'openstates+legiscan') {
      throw new Error(`${where}: held_by "${heldBy}" is not openstates|legiscan|openstates+legiscan`);
    }
    if (heldBy !== 'openstates' && ls === 'none') throw new Error(`${where}: held_by ${heldBy} needs the LegiScan session id`);
    if (heldBy !== 'openstates' && !note) throw new Error(`${where}: held_by ${heldBy} needs a note saying why`);
    const key = `${state}|${identifier}`;
    if (seen.has(key)) throw new Error(`${where}: ${state} ${identifier} listed twice`);
    seen.add(key);
    const legiscanSessionId = ls === 'none' ? null : Number(ls);
    const series = parseSeries(note, where);
    if (series) {
      if (heldBy !== 'legiscan' || legiscanSessionId === null) throw new Error(`${where}: a [series …] row must be held_by legiscan and name the dataset`);
      if (cls !== 'special') throw new Error(`${where}: a [series …] row must be a special session`);
      const other = (seenSeries.get(legiscanSessionId) ?? []).find((o) => o.from <= series.to && series.from <= o.to);
      if (other) throw new Error(`${where}: series ${series.from}-${series.to} overlaps ${other.key}'s ${other.from}-${other.to} of LegiScan session ${legiscanSessionId}`);
      seenSeries.set(legiscanSessionId, [...(seenSeries.get(legiscanSessionId) ?? []), { ...series, key }]);
    } else if (legiscanSessionId !== null) {
      if (seenLegiscan.has(legiscanSessionId)) {
        throw new Error(`${where}: LegiScan session ${legiscanSessionId} already matched to ${seenLegiscan.get(legiscanSessionId)}`);
      }
      seenLegiscan.set(legiscanSessionId, key);
    }
    rows.push({
      state, identifier, classification: cls, startYear: Number(sy), endYear: Number(ey),
      legiscanSessionId, heldBy, note, dateFixes: parseDateFixes(note, where), classFix: parseClassFix(note, cls, where),
      series,
    });
  }
  return rows;
}

export function loadCrosswalk(file = CROSSWALK_PATH): CrosswalkRow[] {
  return parseCrosswalk(fs.readFileSync(file, 'utf8'));
}

/**
 * LegiScan session ids whose session has moved to Open States, alone (`openstates`) or as the base LegiScan supplements
 * (`openstates+legiscan`, ADR 0010 § 3a). legiscan-member-fill, the disk loader and the legislature loader must not load
 * them: a reload would re-create the LegiScan rows the move deleted. The weekly refresh skips only the `openstates` ones
 * (legiscanSessionsMovedWhole) and loads the merged ones in add-only mode (legiscanSessionsMerged; § 3a item 5).
 */
export function legiscanSessionsHandedToOpenStates(rows: CrosswalkRow[]): Set<number> {
  return new Set(rows.filter((r) => r.heldBy !== 'legiscan' && r.legiscanSessionId !== null).map((r) => r.legiscanSessionId!));
}

/** LegiScan session ids of sessions held by Open States alone (`openstates`): never loaded from LegiScan again. */
export function legiscanSessionsMovedWhole(rows: CrosswalkRow[]): Set<number> {
  return new Set(rows.filter((r) => r.heldBy === 'openstates' && r.legiscanSessionId !== null).map((r) => r.legiscanSessionId!));
}

/**
 * LegiScan session ids of merged sessions (`openstates+legiscan`, ADR 0010 § 3a): the weekly refresh loads them in
 * add-only mode (src/lib/legiscan/addOnly.ts), writing only roll calls Open States holds no pair for.
 */
export function legiscanSessionsMerged(rows: CrosswalkRow[]): Set<number> {
  return new Set(rows.filter((r) => r.heldBy === 'openstates+legiscan' && r.legiscanSessionId !== null).map((r) => r.legiscanSessionId!));
}
