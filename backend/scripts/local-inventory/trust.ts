/**
 * trust.ts — the per-city trust file: gather G1-G8 from the files in a city folder, hash the inputs,
 * write trust.json and TRUST.md, and later say whether that trust has gone stale.
 *
 *   npx tsx scripts/local-inventory/trust.ts write --city <abs dir> --topics <abs topics.json> --codebook <abs local-inventory-tagging.md> \
 *     --transcript-pass1 <abs jsonl> --transcript-pass2 <abs jsonl> [--rulings a,b] [--date YYYY-MM-DD]
 *   npx tsx scripts/local-inventory/trust.ts --check --city <abs dir> --topics <abs topics.json> --codebook <abs local-inventory-tagging.md>
 *
 * The codebook pins the pre-registration: its version must equal prereg.codebook_version and every worked-case
 * id it lists must be in prereg.excluded_ids. `--check` reports a codebook of another major version, a changed
 * topic list, and a confirmations.json that disagrees with the inventory as problems (each makes the city
 * untrusted). A record's saved text, a hidden item's saved text, the hand-read minutes and the calendar pages are
 * read and hashed, under `<city>/store-staging`.
 *
 * Blindness: `write` runs the blindness check itself (blindness.ts, over the library behind
 * topic-blindness-check) on the two second readers' transcripts, with forbid lists built in code, and records per
 * pass the transcript's SHA-256, the tool calls scanned, the forbid list and the verdict. `--check` does not
 * re-read the transcripts (they live outside the city folder and may be gone); it trusts what `write` recorded.
 *
 * Every gate calls the module that owns its logic (schema, roster, known, plant, sample, agreement); this
 * file only reads the files, hands them over and records the count each gate examined. A missing or
 * malformed input fails the gates that need it, naming the file; gather never throws. trust.json keeps
 * the shape census.ts reads: `trusted` and `hashes` (path relative to the city folder -> SHA-256 hex).
 * confirmations.json is never hashed (but --check reads it). Dates come from the caller; the CLI's default is the
 * local calendar date.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { agreement, DrawSchema, HiddenRulingsSchema, ResolvedSchema, SecondTagsSchema } from './agreement.js';
import { checkBlindness, type PassBlindness } from './blindness.js';
import { CalendarSchema, calendarPageCheck, calendarPages } from './calendar.js';
import { checkArgs } from './cliFlags.js';
import { majorOf, parseCodebook, type Codebook } from './codebook.js';
import { ConfirmationsSchema, confirmedVotes } from './confirm.js';
import { compareKnownVotes, KnownVotesSchema } from './known.js';
import { hasRollCall, NOT_APPLICABLE_DEEP, runFaults } from './plant.js';
import { holdsWord, RosterFileSchema, surnameAsPrinted, validateRoster, type RosterFile } from './roster.js';
import { drawHidden, drawPass2Records, drawSecondReader, drawShapeProblem, PreregSchema, pickHandReadMeetings, preregHash, preregShapeProblem, recordedHash } from './sample.js';
import { collapseWs, compareCopies, InventoryFileSchema, isRealDate, realTextProblems, sharedTextErrors, validateInventory, type InventoryFile, type InventoryItem, type RealTextRule, type StoreReader } from './schema.js';
import { insideStore, STORE_DIR, storeFile, storeReader } from './store.js';

export type GateId = 'G1' | 'G2' | 'G3' | 'G4' | 'G5' | 'G6' | 'G7' | 'G8';
export interface GateResult {
  gate: GateId;
  pass: boolean;
  examined: number;
  mark: string;
  detail: string;
  date: string;
  /** Separate counts, printed one by one in TRUST.md (never summed into `examined`). */
  counts?: Record<string, string>;
}
export interface TrustFile {
  trusted: boolean;
  gates: GateResult[];
  /** Path relative to the city directory -> SHA-256 hex of the file when it was trusted. */
  hashes: Record<string, string>;
  codebook_version: string;
  rulings: string[];
  written_at: string;
  limits: string[];
  /** SHA-256 of the topic list file G1 and G6 were judged against. */
  topics_sha256?: string;
  /** The blindness check `write` ran on each second reader's transcript. `--check` trusts this record. */
  blindness?: PassBlindness[];
}

/** The local rulings a trust file may name (RULINGS.md "Local rulings"). */
export const LOCAL_RULINGS = ['LR1', 'LR2', 'LR3', 'LR4', 'LR5', 'LR6', 'LR7', 'LR8', 'LR9'];

export const LIMITS = ['Two names swapped on a vote that is not a known vote are caught only by the hand-read meetings.'];
const GATES: GateId[] = ['G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8'];
/** Every file a result can rest on. Those that exist are hashed. confirmations.json is deliberately absent. */
export const HASHED_FILES = [
  'full.json', 'deep.json', 'roster.json', 'known-votes.json', 'prereg.json', 'prereg.sha256', 'draw/draw.json',
  'second-reader/pass1.json', 'second-reader/pass2.json', 'second-reader/agreement.md', 'second-reader/resolved.json',
  'second-reader/disagreements.md', 'second-reader/hidden-rulings.json', 'hand-read.json', 'hidden.json', 'calendar.json',
];

/** Files a trusted city must have hashed, whatever else it holds. */
export const REQUIRED_HASHES = [
  'full.json', 'roster.json', 'prereg.json', 'prereg.sha256', 'draw/draw.json', 'second-reader/pass1.json',
  'second-reader/pass2.json', 'known-votes.json', 'hand-read.json', 'calendar.json', 'hidden.json',
];

/** One line in TRUST.md: what `--check` can and cannot know about blindness. */
export const BLINDNESS_NOTE = 'Blindness was checked by `local:trust write` from the transcripts; `--check` does not re-read them (they live outside the city folder and may be gone) and trusts this record.';

export const sha256File = (path: string): string => createHash('sha256').update(readFileSync(path)).digest('hex');

const HandReadSchema = z.object({
  meetings: z.array(z.object({
    date: z.string(),
    pick: z.enum(['seeded', 'most_no']),
    minutes_url: z.string(),
    store_path: z.string(),
    /** `quote`: the verbatim line(s) of these minutes showing the item's result or roll call. */
    minuted_items: z.array(z.object({ label: z.string(), item_id: z.string().nullable(), vote_matches: z.boolean(), quote: z.string().min(1) })),
  })),
});
const HiddenSchema = z.object({
  results: z.array(z.object({ item_id: z.string(), store_path: z.string(), on_topic: z.boolean(), topic_key: z.string() })),
});

class InputError extends Error {}
interface Slot<T> { rel: string; v?: T; err?: string; absent?: boolean }

function slot(dir: string, rel: string, kind: 'json' | 'text' = 'json'): Slot<unknown> {
  const p = join(dir, rel);
  if (!existsSync(p)) return { rel, err: 'file is missing', absent: true };
  try {
    const t = readFileSync(p, 'utf8');
    return { rel, v: kind === 'text' ? t : JSON.parse(t) };
  } catch (e) {
    return { rel, err: `cannot be read as JSON (${(e as Error).message})` };
  }
}
function parsed<T>(s: Slot<unknown>, schema: z.ZodType<T>): Slot<T> {
  if (s.err !== undefined) return s as Slot<T>;
  const r = schema.safeParse(s.v);
  if (r.success) return { rel: s.rel, v: r.data };
  return { rel: s.rel, err: r.error.issues.slice(0, 3).map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ') };
}
/** A file of an older shape, named in words (`problem`) before the schema's bare message can be. */
function shaped<T>(s: Slot<unknown>, problem: (raw: unknown) => string | null, schema: z.ZodType<T>): Slot<T> {
  const old = s.err === undefined ? problem(s.v) : null;
  return old ? { rel: s.rel, err: old } : parsed(s, schema);
}
function get<T>(s: Slot<T>): T {
  if (s.err !== undefined) throw new InputError(`${s.rel}: ${s.err}`);
  return s.v as T;
}
const getOptional = <T>(s: Slot<T>): T | null => (s.absent ? null : get(s));

function summarise(errors: string[]): string {
  return errors.slice(0, 3).join(' | ') + (errors.length > 3 ? ` (+${errors.length - 3} more)` : '');
}

/** Run one gate. fn returns the count examined and any errors; an InputError becomes a failure naming the file. */
function gate(id: GateId, mark: string, date: string, fn: () => { examined: number; errors: string[]; ok: string; counts?: Record<string, string> }): GateResult {
  try {
    const { examined, errors, ok, counts } = fn();
    const c = counts ? { counts } : {};
    if (errors.length > 0) return { gate: id, pass: false, examined, mark, detail: summarise(errors), date, ...c };
    if (examined === 0) return { gate: id, pass: false, examined, mark, detail: 'examined nothing', date, ...c };
    return { gate: id, pass: true, examined, mark, detail: ok, date, ...c };
  } catch (e) {
    return { gate: id, pass: false, examined: 0, mark, detail: e instanceof InputError ? e.message : `unexpected: ${(e as Error).message}`, date };
  }
}

/**
 * The one check for a saved text that is not a record's (a hidden item's text, the hand-read minutes, the
 * calendar page, a confirmation's minutes, a roster source): the path is set, its real file sits under the store
 * root, and it is not empty. With a rule, the text must also meet the real-text rule (schema.ts
 * realTextProblems: the quote, more than a caption, the surnames). Returns the problems, empty when none.
 */
function storeProblems(readStore: StoreReader, rel: string, rule?: RealTextRule): string[] {
  if (!rel.trim()) return ['store_path is empty'];
  const t = readStore(rel);
  if ('error' in t) return [t.error];
  if (t.text.trim() === '') return ['the saved text is empty'];
  return rule ? realTextProblems(t.text, rule) : [];
}
const storeProblem = (readStore: StoreReader, rel: string): string | null => storeProblems(readStore, rel)[0] ?? null;

/**
 * The shared-file rule (schema.ts sharedTextErrors) applied to hidden.json: one saved file may back a hidden item
 * and any other item (another hidden item, or a record of another id) only when it holds the title of every item
 * it backs. A path copied from the row above, or one path for every hidden item, would otherwise let G7 and the
 * pass-2 reader read the wrong item's text. Files are grouped by their real path when the reader gives it.
 */
function hiddenSharedErrors(results: { item_id: string; store_path: string }[], titles: Map<string, InventoryItem>, files: InventoryFile[], readStore: StoreReader): string[] {
  const fold = (s: string) => collapseWs(s).toLowerCase();
  const groups = new Map<string, { path: string; text: string; ids: Map<string, string>; hidden: boolean }>();
  const add = (rel: string, id: string, title: string, hidden: boolean) => {
    if (!rel.trim()) return;
    const got = readStore(rel);
    if ('error' in got) return;
    const key = got.real ?? rel.replace(/\\/g, '/').replace(/\/+/g, '/').replace(/^\.\//, '');
    const g = groups.get(key) ?? { path: rel, text: fold(got.text), ids: new Map<string, string>(), hidden: false };
    if (!g.ids.has(id)) g.ids.set(id, title);
    g.hidden ||= hidden;
    groups.set(key, g);
  };
  for (const r of results) add(r.store_path, r.item_id, titles.get(r.item_id)?.title ?? '', true);
  for (const f of files) for (const it of f.items) if (it.status === 'record' && it.text_store_path) add(it.text_store_path, it.id, it.title, false);
  const errors: string[] = [];
  for (const g of groups.values()) {
    if (!g.hidden || g.ids.size < 2) continue;
    const missing = [...g.ids].filter(([, t]) => !t.trim() || !g.text.includes(fold(t))).map(([id]) => id);
    if (missing.length > 0) errors.push(`hidden.json: store_path ${g.path} backs ${g.ids.size} items (${[...g.ids.keys()].join(', ')}): one file may back several items only when it holds each one's title — it does not hold the title of ${missing.join(', ')}`);
  }
  return errors;
}

/** The roster as the checks use it: shape only, so a roster row missing a source fails G2 alone, not G1. */
function looseRoster(s: Slot<unknown>): RosterFile {
  const raw = get(s) as { members?: unknown } | null;
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.members)) throw new InputError(`${s.rel}: has no members list`);
  return raw as RosterFile;
}

export interface GatherOptions {
  /** The blindness check on each pass's transcript (checkBlindness). Without both PASSing, G8 fails. */
  blindness?: PassBlindness[];
}

export function gather(cityDir: string, topicKeys: string[], date: string, codebook: Codebook, opts: GatherOptions = {}): GateResult[] {
  const fullRaw = slot(cityDir, 'full.json');
  const deepRaw = slot(cityDir, 'deep.json');
  const full = parsed(fullRaw, InventoryFileSchema);
  const deep = parsed(deepRaw, InventoryFileSchema);
  const rosterRaw = slot(cityDir, 'roster.json');
  const known = parsed(slot(cityDir, 'known-votes.json'), KnownVotesSchema);
  const preregText = slot(cityDir, 'prereg.json', 'text');
  const prereg = shaped(slot(cityDir, 'prereg.json'), preregShapeProblem, PreregSchema);
  const shaText = slot(cityDir, 'prereg.sha256', 'text');
  const draw = shaped(slot(cityDir, 'draw/draw.json'), drawShapeProblem, DrawSchema);
  const pass1 = parsed(slot(cityDir, 'second-reader/pass1.json'), SecondTagsSchema);
  const pass2 = parsed(slot(cityDir, 'second-reader/pass2.json'), SecondTagsSchema);
  const resolved = parsed(slot(cityDir, 'second-reader/resolved.json'), ResolvedSchema);
  const disagreementsMd = slot(cityDir, 'second-reader/disagreements.md', 'text');
  const hiddenRulings = parsed(slot(cityDir, 'second-reader/hidden-rulings.json'), HiddenRulingsSchema);
  const readStore = storeReader(join(cityDir, STORE_DIR));
  const hand = parsed(slot(cityDir, 'hand-read.json'), HandReadSchema);
  const calendar = parsed(slot(cityDir, 'calendar.json'), CalendarSchema);
  const hidden = parsed(slot(cityDir, 'hidden.json'), HiddenSchema);
  const files = (): InventoryFile[] => [get(full), ...[getOptional(deep)].filter((f): f is InventoryFile => f !== null)];
  const merged = (): Map<string, InventoryItem> => new Map(files().flatMap((f) => f.items.map((it) => [it.id, it] as const)));

  /** The prereg must belong to its hash file, and the draw to the prereg. Returns the problem, or null. */
  const preregProblem = (): string | null => {
    const p = get(prereg);
    const hash = preregHash(get(preregText) as string);
    if (recordedHash(String(get(shaText))) !== hash) return 'prereg.sha256 does not match the bytes of prereg.json';
    if (get(draw).prereg_sha256 !== hash) return 'draw/draw.json does not belong to this pre-registration (its prereg_sha256 differs)';
    if (p.codebook_version !== codebook.version) return `prereg.json codebook_version ${p.codebook_version} differs: the tagging codebook is ${codebook.version}`;
    const missing = codebook.workedIds.filter((id) => !p.excluded_ids.includes(id));
    if (missing.length > 0) return `prereg.json excluded_ids is missing ${missing.length} worked-case id(s) from the codebook's section 8 (${missing.slice(0, 2).join(', ')}${missing.length > 2 ? ', …' : ''})`;
    // Exactly the worked cases: an extra id would quietly drop a city item from every draw.
    const extra = [...new Set(p.excluded_ids)].filter((id) => !codebook.workedIds.includes(id));
    if (extra.length > 0) return `prereg.json excluded_ids holds ${extra.length} id(s) that are not worked cases in the codebook's section 8 (${extra.slice(0, 2).join(', ')}${extra.length > 2 ? ', …' : ''}): it must list exactly the worked-case ids`;
    const scope = get(full).city.scope;
    if (p.city_scope !== scope) return `prereg.json city_scope ${p.city_scope} is not this city's scope ${scope} (full.json)`;
    return null;
  };
  /** One part of draw.json must equal the draw recomputed from the pre-registration and the files. */
  const drawMismatch = (part: 'second_reader' | 'pass2_records' | 'hidden' | 'hand_read'): string | null => {
    const want = {
      second_reader: () => drawSecondReader(get(full), getOptional(deep), get(prereg)),
      pass2_records: () => drawPass2Records(get(full), getOptional(deep), get(prereg)),
      hidden: () => drawHidden(get(full), get(prereg)),
      hand_read: () => pickHandReadMeetings(get(full), get(prereg)),
    }[part]();
    return JSON.stringify(get(draw)[part]) === JSON.stringify(want) ? null : `draw.json does not match the pre-registered draw (${part})`;
  };

  return [
    gate('G1', '0 errors', date, () => {
      const roster = looseRoster(rosterRaw);
      const errors: string[] = [];
      let examined = 0;
      for (const s of [fullRaw, deepRaw]) {
        if (s.absent && s === deepRaw) continue;
        const raw = get(s) as { items?: unknown[] } | null;
        errors.push(...validateInventory(raw, topicKeys, { roster, strict: true, readStore }).errors.map((e) => `${s.rel}: ${e}`));
        examined += Array.isArray(raw?.items) ? raw.items.length : 0;
      }
      errors.push(...compareCopies(files(), roster));
      // One file backing records of two files (full and deep) is judged across both, once per group.
      if (!deepRaw.absent) for (const e of sharedTextErrors(files().flatMap((f) => f.items), readStore)) if (!errors.some((x) => x.endsWith(e))) errors.push(e);
      const texts = [...merged().values()].filter((it) => it.status === 'record').length;
      return { examined, errors, ok: `${examined} items pass the strict rules; ${texts} saved record texts hold their deciding quote` };
    }),
    gate('G2', 'every date sourced; 0 voters off-roster', date, () => {
      const raw = get(rosterRaw);
      const errors = [...validateRoster(raw).errors];
      const members = looseRoster(rosterRaw).members;
      // Each source is opened: inside the store by its real path, not empty, and holding the surname of every
      // member it is cited for (it is hashed in the trust file, so a later edit or deletion reads STALE).
      const sources = new Map<string, number[]>();
      members.forEach((m, i) => {
        if (!m?.source_url?.trim()) errors.push(`roster member ${i} (${m?.name}): source_url is empty`);
        if (!m?.store_path?.trim()) errors.push(`roster member ${i} (${m?.name}): store_path is empty`);
        else sources.set(m.store_path, [...(sources.get(m.store_path) ?? []), i]);
      });
      for (const [rel, idx] of sources) {
        const got = readStore(rel);
        if ('error' in got) { errors.push(`roster store_path ${rel}: ${got.error}`); continue; }
        if (got.text.trim() === '') { errors.push(`roster store_path ${rel}: the saved text is empty`); continue; }
        for (const i of idx) {
          const w = surnameAsPrinted(members[i].name);
          if (!holdsWord(got.text, w)) errors.push(`roster member ${i} (${members[i].name}): its source ${rel} does not hold the surname "${w}"`);
        }
      }
      return { examined: members.length, counts: { 'roster rows': String(members.length), 'sources opened': String(sources.size) }, errors, ok: `${members.length} roster rows, each dated and sourced; ${sources.size} source text(s) opened, each holding its members' surnames` };
    }),
    gate('G3', '2 of 2, 1 split', date, () => {
      const r = compareKnownVotes(files(), get(known), looseRoster(rosterRaw), readStore);
      return { examined: r.examined, errors: r.errors, ok: `${r.examined} known votes match name for name (${r.split} split)` };
    }),
    gate('G4', '3 of 3 caught, each by the check named, in each file', date, () => {
      // G1-G4 apply to both files: plant in full.json, and in deep.json when it exists and holds a roll call.
      const fs: [string, InventoryFile, InventoryFile[]][] = [['full.json', get(full), []]];
      const d = getOptional(deep);
      const counts: Record<string, string> = {};
      if (d) {
        fs[0][2] = [d];
        if (hasRollCall(d)) fs.push(['deep.json', d, [get(full)]]);
        else counts['deep.json'] = NOT_APPLICABLE_DEEP;
      }
      const errors: string[] = [];
      let examined = 0;
      for (const [rel, f, companions] of fs) {
        let r: ReturnType<typeof runFaults>;
        try {
          r = runFaults(f, { roster: looseRoster(rosterRaw), known: get(known), readStore, companions }, topicKeys);
        } catch (e) {
          if (e instanceof InputError) throw e;
          errors.push(`${rel}: a fault could not be planted: ${(e as Error).message}`);
          continue;
        }
        examined += r.results.length;
        // Which gate caught each fault, printed in TRUST.md.
        for (const x of r.results) counts[`${rel} ${x.fault}`] = `${x.caught ? 'caught' : 'NOT caught'} by ${x.caught_by}${x.any_gate ? ' (planted on a known vote: any gate counts)' : ''}`;
        errors.push(...r.results.filter((x) => !x.caught).map((x) => `${rel}: ${x.fault} fired ${x.fired}, intended ${x.intended}`));
        if (!r.clean) errors.push(`${rel}: the clean file does not pass the checks`);
      }
      return { examined, counts, errors, ok: `${examined} of ${examined} planted faults caught (${fs.map((x) => x[0]).join(', ')}${counts['deep.json'] ? '; ' + NOT_APPLICABLE_DEEP : ''}); clean file passes` };
    }),
    gate('G5', '(a) all meetings accounted for; (b) 0 misses; (c) own items confirmed', date, () => {
      const f = get(full);
      const errors: string[] = [];
      const dates = new Set(f.items.map((it) => it.date));
      const cal = get(calendar).meetings;
      if (cal.length === 0) errors.push('(a) calendar.json: no meetings listed, so nothing was accounted for');
      for (const m of cal) {
        if (m.date < f.window.from || m.date > f.window.to) errors.push(`(a) calendar.json ${m.date}: outside the window ${f.window.from}..${f.window.to}`);
        if (m.in_file !== dates.has(m.date)) errors.push(`(a) calendar.json ${m.date}: says in_file ${m.in_file}, but full.json ${dates.has(m.date) ? 'has' : 'has no'} items that day`);
        else if (!m.in_file && !m.gap_reason?.trim()) errors.push(`(a) calendar.json ${m.date}: not in the file and no gap_reason`);
      }
      // The saved pages are the files the collector did not write: every meeting row is read as its date on the page
      // it cites, and every date any page prints in the window is a calendar.json row or a not_meeting.
      const pages = calendarPages(get(calendar));
      const texts: Record<string, string> = {};
      const pageErrors: string[] = [];
      for (const p of pages) {
        const problem = storeProblem(readStore, p.store_path);
        if (problem) pageErrors.push(`(a) calendar.json ${p.single ? '' : `page ${p.id} `}store_path ${p.store_path}: ${problem}`);
        else { const t = readStore(p.store_path); texts[p.id] = 'text' in t ? t.text : ''; }
      }
      let pageDates = 0;
      let meetingsRead = 0;
      if (pageErrors.length > 0) errors.push(...pageErrors);
      else {
        const pc = calendarPageCheck(get(calendar), texts, f.window);
        pageDates = pc.inWindow;
        meetingsRead = pc.meetingsRead;
        errors.push(...pc.errors);
      }
      const calDates = new Set(cal.map((m) => m.date));
      for (const d of [...dates].sort()) if (!calDates.has(d)) errors.push(`(a) full.json holds items dated ${d}, a meeting not on calendar.json`);
      const want = pickHandReadMeetings(f, get(prereg));
      const meetings = get(hand).meetings;
      const byId = new Map(f.items.map((it) => [it.id, it]));
      let minuted = 0;
      for (const pick of ['seeded', 'most_no'] as const) {
        const found = meetings.filter((x) => x.pick === pick);
        if (found.length === 0) errors.push(`(b) hand-read.json: no "${pick}" meeting`);
        else if (found.length > 1) errors.push(`(b) hand-read.json: ${found.length} meetings claim the "${pick}" pick; need exactly one`);
        else if (found[0].date !== want[pick]) errors.push(`(b) hand-read.json: the ${pick} meeting is ${found[0].date}, but the pre-registered pick is ${want[pick]}`);
      }
      for (const mt of meetings) {
        const minutesStore = storeProblem(readStore, mt.store_path);
        if (minutesStore) errors.push(`(b) hand-read.json ${mt.date} store_path ${mt.store_path}: ${minutesStore}`);
        // Each minuted item's quote is in the minutes, the minutes are more than a caption, and they hold the
        // surname of every member the matched item lists.
        else for (const mi of mt.minuted_items) {
          const it = mi.item_id ? byId.get(mi.item_id) : undefined;
          for (const p of storeProblems(readStore, mt.store_path, { quote: mi.quote, title: it?.title ?? mi.label, names: (it?.members ?? []).map((m) => m.name) })) {
            errors.push(`(b) hand-read.json ${mt.date} "${mi.label}" store_path ${mt.store_path}: ${p}`);
          }
        }
        if (mt.minuted_items.length === 0) errors.push(`(b) hand-read.json ${mt.date} (${mt.pick}): no minuted items, so nothing was read`);
        // Every item with its own vote (not consent) that the file holds for the meeting must be minuted.
        const listed = new Set(mt.minuted_items.map((mi) => mi.item_id));
        for (const it of f.items) {
          if (it.date === mt.date && (it.record_type === 'ACTION_ITEM_NAMED' || it.record_type === 'ACTION_ITEM_TALLY') && !listed.has(it.id)) {
            errors.push(`(b) hand-read.json ${mt.date}: ${it.id} is in full.json for that meeting but not in the minuted items`);
          }
        }
        for (const mi of mt.minuted_items) {
          minuted++;
          const it = mi.item_id ? byId.get(mi.item_id) : undefined;
          if (!it) errors.push(`(b) hand-read.json ${mt.date} "${mi.label}": item_id ${mi.item_id ?? '(none)'} is not in full.json`);
          else if (it.date !== mt.date) errors.push(`(b) hand-read.json ${mt.date} "${mi.label}": item ${it.id} is dated ${it.date}, not the meeting date`);
          else if (!mi.vote_matches) errors.push(`(b) hand-read.json ${mt.date} "${mi.label}": the vote does not match`);
        }
      }
      for (const m of ['hand_read'] as const) {
        const bad = drawMismatch(m);
        if (bad) errors.push(bad);
      }
      return {
        examined: cal.length,
        counts: {
          'calendar meetings': String(cal.length), 'minuted items': String(minuted), 'calendar pages saved': String(pages.length),
          'calendar meetings read on their page': `${meetingsRead} of ${cal.length}`, 'calendar page dates read': String(pageDates),
        },
        errors,
        ok: `(a) ${cal.length} calendar meetings accounted for, ${meetingsRead} of ${cal.length} read as their date on their saved page, ${pageDates} dates in the window read from ${pages.length} saved page(s); (b) ${minuted} minuted items match, picks as pre-registered; (c) own-item confirmation checked in G1`,
      };
    }),
    gate('G6', 'every on-topic item resolved', date, () => {
      // Every copy, not a merge: `notes` may differ between a full and a deep copy, and each must give the reason.
      // A lead is resolved by one of two reasons: its text could not be read, or its text was read but its agenda
      // could not be found, so own_item cannot be confirmed (an ACTION_ITEM_NAMED record needs it). Either way it
      // stays a lead and feeds nothing.
      const copies = files().flatMap((f) => f.items.filter((it) => it.topic_key !== 'none').map((it) => ({ it, pass: f.pass })));
      const onTopic = new Set(copies.map((c) => c.it.id));
      const errors = copies
        .filter(({ it }) => !(it.status === 'record' || (it.status === 'lead' && /(text not read|own item not confirmed):\s*\S/.test(it.notes))))
        .map(({ it, pass }) => `${it.id} (${pass} copy): on a topic but neither a record nor a lead with "text not read: <reason>" or "own item not confirmed: <reason>" in its notes`);
      return { examined: onTopic.size, errors, ok: `${onTopic.size} on-topic items (${copies.length} copies) are records or leads with a reason` };
    }),
    gate('G7', 'at most 1 of 30 on a topic', date, () => {
      const bad = preregProblem();
      if (bad) return { examined: 0, errors: [bad], ok: '' };
      const want = drawHidden(get(full), get(prereg));
      const have = get(hidden).results.map((r) => r.item_id);
      const errors: string[] = [];
      if ([...want].sort().join('\n') !== [...have].sort().join('\n')) errors.push(`hidden.json ids differ from the drawn hidden sample (${have.length} listed, ${want.length} drawn)`);
      const dm = drawMismatch('hidden');
      if (dm) errors.push(dm);
      const fullById = new Map(get(full).items.map((it) => [it.id, it]));
      for (const r of get(hidden).results) {
        if (r.on_topic !== (r.topic_key !== 'none')) errors.push(`hidden.json ${r.item_id}: on_topic ${r.on_topic} disagrees with topic_key "${r.topic_key}"`);
        if (!r.store_path.trim()) errors.push(`hidden.json ${r.item_id}: store_path is empty`);
        // The full text, not the title: the real-text rule with the item's title taken out.
        else for (const p of storeProblems(readStore, r.store_path, { title: fullById.get(r.item_id)?.title ?? '' })) errors.push(`hidden.json ${r.item_id}: store_path ${r.store_path}: ${p}`);
      }
      errors.push(...hiddenSharedErrors(get(hidden).results, fullById, [get(full), ...(deep.err === undefined && !deep.absent ? [deep.v as InventoryFile] : [])], readStore));
      const on = get(hidden).results.filter((r) => r.on_topic).length;
      if (on > 1) errors.push(`${on} of ${have.length} hidden items are on a topic (at most 1 allowed)`);
      return { examined: have.length, errors, ok: `${have.length} hidden items read, ${on} on a topic` };
    }),
    gate('G8', '95% / 90% / 90%', date, () => {
      const bad = preregProblem();
      if (bad) return { examined: 0, errors: [bad], ok: '' };
      const mismatches = (['second_reader', 'pass2_records', 'hidden', 'hand_read'] as const).map(drawMismatch).filter((x): x is string => x !== null);
      if (mismatches.length > 0) return { examined: 0, errors: mismatches, ok: '' };
      const errors: string[] = [];
      // A forbidden read voids a pass: each blindness check must have run here, on this pass's own transcript.
      for (const n of [1, 2] as const) {
        const b = opts.blindness?.find((x) => x.pass === n);
        if (!b) errors.push(`blindness pass ${n}: no transcript was checked — give local:trust write --transcript-pass${n} <abs jsonl>`);
        else if (b.verdict !== 'PASS') errors.push(`blindness pass ${n}: ${b.verdict} — ${b.detail.split('\n').slice(0, 2).join(' / ')}`);
        else if (b.tool_calls === 0) errors.push(`blindness pass ${n}: 0 tool calls scanned — the transcript proves nothing`);
      }
      const ruledList = getOptional(resolved) ?? [];
      const r = agreement([...merged().values()], get(draw), get(pass1), get(pass2), {
        resolved: ruledList,
        disagreementsMd: disagreementsMd.absent ? null : String(get(disagreementsMd)),
        hidden: getOptional(hidden)?.results ?? [],
        hiddenRulings: getOptional(hiddenRulings) ?? [],
      });
      const ruled = new Set(ruledList.map((x) => x.id));
      if (!r.ok) {
        errors.push(...r.figures.filter((x) => x.verdict !== 'pass' && !(x.verdict === 'small — rule each disagreement' && r.disagreements.filter((d) => d.figure === x.name).every((d) => ruled.has(d.id)))).map((x) => `${x.name}: ${x.agree} of ${x.of} (${x.verdict}); unruled disagreements ${r.disagreements.filter((d) => d.figure === x.name && !ruled.has(d.id)).length}`));
        errors.push(...r.problems);
        if (errors.length === 0) errors.push('agreement did not pass');
      }
      const drawn = new Set([...get(draw).second_reader.on_topic, ...get(draw).second_reader.none_own_vote, ...get(draw).second_reader.consent, ...get(draw).pass2_records, ...get(draw).hidden]);
      const counts: Record<string, string> = Object.fromEntries(r.figures.map((x) => [x.name, `${x.agree} of ${x.of}`]));
      counts['pass 2 on-topic records drawn'] = `${get(draw).pass2_records.length} (quota ${get(prereg).quotas.pass2_records}; all of them when fewer)`;
      counts['hidden items read in pass 2'] = `${get(draw).hidden.length - r.reported.hidden_missing.length} of ${get(draw).hidden.length}`;
      for (const b of opts.blindness ?? []) counts[`blindness pass ${b.pass}`] = `${b.tool_calls} tool calls scanned`;
      return { examined: drawn.size, counts, errors, ok: `${r.figures.map((x) => `${x.name} ${x.agree} of ${x.of} (${x.verdict})`).join('; ')}; both blindness checks passed` };
    }),
  ];
}

/**
 * The saved texts a verdict rests on, as city-relative paths: every record's `text_store_path` (full and deep),
 * every hidden.json `store_path`, each hand-read meeting's minutes, each calendar page, each roster source and each
 * known vote's saved text, under the store root. Paths that escape the root are left out here; G1
 * and G7 have already failed them.
 */
export function storeTextFiles(cityDir: string): string[] {
  const out = new Set<string>();
  const json = (rel: string): unknown => {
    try {
      return JSON.parse(readFileSync(join(cityDir, rel), 'utf8'));
    } catch {
      return null;
    }
  };
  for (const rel of ['full.json', 'deep.json']) {
    const f = json(rel) as { items?: { status?: string; text_store_path?: string }[] } | null;
    for (const it of Array.isArray(f?.items) ? f!.items : []) if (it?.status === 'record' && typeof it.text_store_path === 'string') out.add(it.text_store_path);
  }
  const h = json('hidden.json') as { results?: { store_path?: string }[] } | null;
  for (const r of Array.isArray(h?.results) ? h!.results : []) if (typeof r?.store_path === 'string') out.add(r.store_path);
  const hr = json('hand-read.json') as { meetings?: { store_path?: string }[] } | null;
  for (const m of Array.isArray(hr?.meetings) ? hr!.meetings : []) if (typeof m?.store_path === 'string') out.add(m.store_path);
  const cal = json('calendar.json') as { store_path?: string; pages?: { store_path?: string }[] } | null;
  if (typeof cal?.store_path === 'string') out.add(cal.store_path);
  for (const p of Array.isArray(cal?.pages) ? cal!.pages : []) if (typeof p?.store_path === 'string') out.add(p.store_path);
  for (const [rel, list] of [['roster.json', 'members'], ['known-votes.json', 'votes']] as const) {
    const f = json(rel) as Record<string, { store_path?: string }[] | undefined> | null;
    const rows = f?.[list];
    for (const r of Array.isArray(rows) ? rows : []) if (typeof r?.store_path === 'string') out.add(r.store_path);
  }
  return [...out].filter((rel) => insideStore(rel)).map(storeFile).filter((rel) => existsSync(join(cityDir, rel))).sort();
}

export function writeTrust(cityDir: string, results: GateResult[], meta: { codebook_version: string; rulings: string[]; date: string; topics_sha256?: string; blindness?: PassBlindness[] }): TrustFile {
  const trusted = GATES.every((g) => results.some((r) => r.gate === g && r.pass));
  const hashes: Record<string, string> = {};
  for (const rel of HASHED_FILES) if (existsSync(join(cityDir, rel))) hashes[rel] = sha256File(join(cityDir, rel));
  for (const rel of storeTextFiles(cityDir)) hashes[rel] = sha256File(join(cityDir, rel));
  const t: TrustFile = { trusted, gates: results, hashes, codebook_version: meta.codebook_version, rulings: meta.rulings, written_at: meta.date, limits: LIMITS, ...(meta.topics_sha256 ? { topics_sha256: meta.topics_sha256 } : {}), ...(meta.blindness ? { blindness: meta.blindness } : {}) };
  writeFileSync(join(cityDir, 'trust.json'), JSON.stringify(t, null, 2) + '\n');
  const cell = (s: string) => s.replace(/\|/g, '/').replace(/\n/g, ' ');
  const md = [
    `# Trust: ${trusted ? 'TRUSTED' : 'NOT TRUSTED'}`, '',
    `Codebook ${meta.codebook_version}. Rulings: ${meta.rulings.join(', ') || 'none'}. Written ${meta.date}.`, '',
    '| gate | mark | examined | result | detail |', '|---|---|---|---|---|',
    // Each count on its own: a gate with several counts prints them one by one, never a sum.
    ...results.map((r) => `| ${r.gate} | ${cell(r.mark)} | ${r.counts ? cell(Object.entries(r.counts).map(([k, v]) => `${k} ${v}`).join('; ')) : r.examined} | ${r.pass ? 'pass' : 'FAIL'} | ${cell(r.detail)} |`),
    '', '## Blindness (G8)', '',
    ...(meta.blindness ?? []).map((b) => `- pass ${b.pass}: ${b.verdict}, ${b.tool_calls} tool calls scanned, ${b.forbid.length} forbidden paths; transcript sha256 ${b.transcript_sha256 || '(none)'}`),
    ...((meta.blindness ?? []).length === 0 ? ['- none checked'] : []),
    BLINDNESS_NOTE,
    '', '## Hashes (SHA-256)', '', ...Object.entries(hashes).map(([k, v]) => `- ${k}: ${v}`),
    '', '## Limits', '', ...LIMITS.map((l) => `- ${l}`), '',
  ];
  writeFileSync(join(cityDir, 'TRUST.md'), md.join('\n'));
  return t;
}

export interface TrustCheck {
  trusted: boolean;
  /** Hashed files that changed, are missing, or exist but were never hashed. */
  stale: string[];
  /** Other reasons the trust cannot be relied on: gates missing or failed, a changed topic list. */
  problems: string[];
}

const readIn = (dir: string) => (rel: string): Buffer | null => {
  const p = join(dir, rel);
  return existsSync(p) ? readFileSync(p) : null;
};

/**
 * The one staleness check. Trusted only when trust.json says so, hashes every required file, and holds
 * all eight gates passing. Re-hashes every file it names; a file in HASHED_FILES that exists but was not
 * hashed is stale. `read` lets a caller judge the bytes it already read.
 */
export function checkTrust(cityDir: string, topicsPath: string, codebook: Codebook, read: (rel: string) => Buffer | null = readIn(cityDir)): TrustCheck {
  const problems: string[] = [];
  const raw = read('trust.json');
  if (raw === null) return { trusted: false, stale: ['trust.json'], problems: [] };
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw.toString('utf8'));
  } catch {
    return { trusted: false, stale: ['trust.json'], problems: ['trust.json cannot be read as JSON'] };
  }
  if (typeof parsedJson !== 'object' || parsedJson === null || Array.isArray(parsedJson)) {
    return { trusted: false, stale: ['trust.json'], problems: ['trust.json is not an object'] };
  }
  const t = parsedJson as Partial<TrustFile>;
  const hasHashes = typeof t.hashes === 'object' && t.hashes !== null && !Array.isArray(t.hashes);
  if (!hasHashes) problems.push('trust.json has no hashes object');
  if (!Array.isArray(t.gates)) problems.push('trust.json has no gates list');
  const hashes: Record<string, string> = hasHashes ? (t.hashes as Record<string, string>) : {};
  const stale: string[] = [];
  for (const [rel, h] of Object.entries(hashes)) {
    if (isAbsolute(rel) || rel.split(/[\\/]/).includes('..')) { stale.push(`${rel} (outside the city folder)`); continue; }
    const bytes = read(rel);
    if (bytes === null || createHash('sha256').update(bytes).digest('hex') !== h) stale.push(rel);
  }
  for (const rel of HASHED_FILES) if (!(rel in hashes) && (REQUIRED_HASHES.includes(rel) || read(rel) !== null)) stale.push(`${rel} (not hashed)`);
  const gates = Array.isArray(t.gates) ? t.gates : [];
  if (Array.isArray(t.gates)) for (const g of GATES) {
    const r = gates.find((x) => x?.gate === g);
    if (!r) problems.push(`gate ${g} is missing from trust.json`);
    else if (r.pass !== true) problems.push(`gate ${g} did not pass`);
  }
  if (!t.topics_sha256) problems.push('trust.json does not record the topic list it was judged against');
  else if (!existsSync(topicsPath) || sha256File(topicsPath) !== t.topics_sha256) problems.push('the topic list changed since it was trusted');
  if (typeof t.codebook_version !== 'string') problems.push('trust.json does not record the codebook version');
  else if (majorOf(t.codebook_version) !== majorOf(codebook.version)) {
    problems.push(`trust.json was written under codebook ${t.codebook_version}; the codebook is now ${codebook.version} (a new major version: re-tag and re-run G8)`);
  }
  // Blindness is not re-checked (the transcripts may be gone): the record write made must show two PASSes.
  const blind = Array.isArray(t.blindness) ? t.blindness : [];
  for (const n of [1, 2]) {
    const b = blind.find((x) => x?.pass === n);
    if (!b) problems.push(`trust.json does not record the blindness check for pass ${n}`);
    else if (b.verdict !== 'PASS' || !(b.tool_calls > 0)) problems.push(`trust.json records the pass-${n} blindness check as ${b.verdict} over ${b.tool_calls} tool calls`);
  }
  problems.push(...confirmationProblems(read, storeReader(join(cityDir, STORE_DIR))));
  const missingHash = REQUIRED_HASHES.some((rel) => !(rel in hashes));
  return { trusted: t.trusted === true && !missingHash && problems.length === 0, stale: stale.sort(), problems };
}

/**
 * A confirmation that disagrees with the inventory is a G1-class fault: the city's trust is withdrawn until it
 * is explained. confirmations.json is never hashed (a confirmation added later never stales the city), but it
 * is read here, against the inventory and the roster, every time trust is checked.
 */
function confirmationProblems(read: (rel: string) => Buffer | null, readStore: StoreReader): string[] {
  const raw = read('confirmations.json');
  if (raw === null) return [];
  const parse = (bytes: Buffer | null) => (bytes === null ? null : (JSON.parse(bytes.toString('utf8')) as unknown));
  try {
    const conf = ConfirmationsSchema.parse(parse(raw));
    const roster = RosterFileSchema.parse(parse(read('roster.json')));
    const items = new Map<string, InventoryItem>();
    for (const rel of ['full.json', 'deep.json']) {
      const f = parse(read(rel));
      if (f !== null) for (const it of InventoryFileSchema.parse(f).items) if (!items.has(it.id)) items.set(it.id, it);
    }
    const out: string[] = [];
    for (const c of conf.confirmations) {
      const it = items.get(c.item_id);
      for (const p of storeProblems(readStore, c.store_path, { quote: c.quote, title: it?.title ?? '', names: c.members.map((m) => m.name) })) out.push(`confirmations.json ${c.item_id}: store_path ${c.store_path}: ${p}`);
      // An attendance-closure row (ruling Q1, 2026-12-06) rests on two more texts: the attendance lines in the same
      // minutes, and each official record that names a member out of the room.
      if (c.attendance) {
        for (const p of storeProblems(readStore, c.store_path, { quote: c.attendance.quote, title: it?.title ?? '', names: [...c.attendance.present, ...c.attendance.absent] })) out.push(`confirmations.json ${c.item_id}: attendance quote, store_path ${c.store_path}: ${p}`);
      }
      for (const l of c.left_room ?? []) {
        for (const p of storeProblems(readStore, l.store_path, { quote: l.quote, title: it?.title ?? '', names: [l.name] })) out.push(`confirmations.json ${c.item_id}: left_room ${l.name}, store_path ${l.store_path}: ${p}`);
      }
      if (!it) out.push(`confirmation mismatch: ${c.item_id} is in confirmations.json but not in the inventory`);
      else for (const m of confirmedVotes(it, conf, roster).mismatch) out.push(`confirmation mismatch: ${m}`);
    }
    return out;
  } catch (e) {
    return [`confirmations.json cannot be checked against the inventory: ${(e as Error).message.split('\n')[0]}`];
  }
}

function flag(argv: string[], name: string): string | undefined {
  const i = argv.indexOf(name);
  return i === -1 || !argv[i + 1] || argv[i + 1].startsWith('--') ? undefined : argv[i + 1];
}

/** The local calendar date, YYYY-MM-DD (a run late in the evening is not dated tomorrow). */
export function localDate(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** A topics file is exactly a non-empty JSON array of strings. */
export function readTopics(path: string): string[] {
  const t: unknown = JSON.parse(readFileSync(path, 'utf8'));
  if (!Array.isArray(t) || t.length === 0 || !t.every((x) => typeof x === 'string')) throw new Error(`${path}: expected a non-empty JSON array of topic keys (strings)`);
  return t as string[];
}

/** The tagging codebook, read and parsed; throws naming the file. */
export function readCodebook(path: string): Codebook {
  try {
    return parseCodebook(readFileSync(path, 'utf8'));
  } catch (e) {
    throw new Error(`${path}: ${(e as Error).message}`, { cause: e });
  }
}

const why = (errors: string[]): string => (errors.length > 0 ? ` (${errors.join('; ')})` : '');

/** The CLI body. 0 trusted/fresh, 1 not, 2 bad usage. Everything is printed through `log`. */
export function main(argv: string[], log: (s: string) => void = console.log, today: () => string = () => localDate()): number {
  const city = flag(argv, '--city');
  const topicsPath = flag(argv, '--topics');
  const codebookPath = flag(argv, '--codebook');
  const checked = checkArgs('local:trust', argv);
  if (argv.includes('--check')) {
    if (!city || !topicsPath || !codebookPath || checked.errors.length > 0) { log(`usage: trust.ts --check --city <abs dir> --topics <abs topics.json> --codebook <abs local-inventory-tagging.md>${why(checked.errors)}`); return 2; }
    let codebook: Codebook;
    try {
      codebook = readCodebook(codebookPath);
    } catch (e) {
      log(`cannot read the codebook: ${(e as Error).message}`);
      return 2;
    }
    const r = checkTrust(city, topicsPath, codebook);
    for (const s of r.stale) log(`STALE ${s}`);
    for (const p of r.problems) log(`PROBLEM ${p}`);
    const fresh = r.trusted && r.stale.length === 0 && r.problems.length === 0;
    if (fresh) log('TRUSTED and fresh');
    else if (r.problems.length > 0 || !r.trusted) log(`NOT TRUSTED: ${r.problems.length} problem(s), ${r.stale.length} stale file(s)`);
    else log(`STALE: trusted once, but ${r.stale.length} file(s) changed since`);
    return fresh ? 0 : 1;
  }
  const transcripts = [flag(argv, '--transcript-pass1'), flag(argv, '--transcript-pass2')];
  if (argv[0] !== 'write' || !city || !topicsPath || !codebookPath || transcripts.some((x) => !x) || checked.errors.length > 0) {
    log(`usage: trust.ts write --city <abs dir> --topics <abs topics.json> --codebook <abs local-inventory-tagging.md> --transcript-pass1 <abs jsonl> --transcript-pass2 <abs jsonl> [--rulings a,b] [--date YYYY-MM-DD]${why(checked.errors)}`);
    return 2;
  }
  let topics: string[];
  let codebook: Codebook;
  try {
    topics = readTopics(topicsPath);
    codebook = readCodebook(codebookPath);
  } catch (e) {
    log(`cannot read input: ${(e as Error).message}`);
    return 2;
  }
  // The rulings applied are the local rulings LR1-LR9; the date is a real calendar date. Anything else is refused
  // before anything is written, naming the flag, never recorded as typed.
  const rulings = (flag(argv, '--rulings') ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  const badRulings = rulings.filter((x) => !LOCAL_RULINGS.includes(x));
  if (badRulings.length > 0) { log(`--rulings: ${badRulings.join(', ')} ${badRulings.length === 1 ? 'is not a local ruling' : 'are not local rulings'} (expected a comma list of ${LOCAL_RULINGS[0]}-${LOCAL_RULINGS[LOCAL_RULINGS.length - 1]})`); return 2; }
  const dateFlag = flag(argv, '--date');
  if (dateFlag !== undefined && !isRealDate(dateFlag)) { log(`--date ${dateFlag}: not a real date (expected YYYY-MM-DD)`); return 2; }
  const date = dateFlag ?? today();
  const blindness = ([1, 2] as const).map((n) => checkBlindness(city, n, transcripts[n - 1]!));
  for (const b of blindness) log(`blindness pass ${b.pass}: ${b.verdict} — ${b.tool_calls} tool calls scanned, ${b.forbid.length} forbidden paths — ${b.detail.split('\n')[0]}`);
  const results = gather(city, topics, date, codebook, { blindness });
  for (const r of results) log(`${r.gate} ${r.pass ? 'PASS' : 'FAIL'} — examined ${r.counts ? Object.entries(r.counts).map(([k, v]) => `${k} ${v}`).join('; ') : r.examined} — ${r.detail}`);
  const t = writeTrust(city, results, { codebook_version: codebook.version, rulings, date, topics_sha256: sha256File(topicsPath), blindness });
  log(t.trusted ? 'TRUSTED' : 'NOT TRUSTED');
  return t.trusted ? 0 : 1;
}

const invoked = process.argv[1] ? realpathSync(process.argv[1]) : '';
if (invoked === realpathSync(fileURLToPath(import.meta.url))) process.exit(main(process.argv.slice(2)));
