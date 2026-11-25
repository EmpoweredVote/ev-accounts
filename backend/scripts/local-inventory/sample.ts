/**
 * sample.ts — a hashed pre-registration and seeded draws for the second-reader check.
 *
 *   npx tsx scripts/local-inventory/sample.ts prereg --city <place:NNNNNNN> --seed <fresh string> \
 *     --codebook <abs docs/codebook/local-inventory-tagging.md> --out <abs city dir>
 *   npx tsx scripts/local-inventory/sample.ts draw --prereg <abs prereg.json> --prereg-sha <abs sha file> \
 *     --full <abs full.json> [--deep <abs deep.json>] --out <abs dir>
 *   npx tsx scripts/local-inventory/sample.ts worklist2 --draw <abs draw.json> --full <abs full.json> \
 *     [--deep <abs deep.json>] --hidden <abs hidden.json> --out <abs dir>
 *
 * `prereg` writes prereg.json (every fixed mark from the constants below; codebook_version and excluded_ids read
 * from the tagging codebook by codebook.ts) and prereg.sha256 (`<hash>  <path>`, as `shasum -a 256` writes it).
 * It refuses to overwrite a prereg.json: an old pre-registration is moved to prereg-runs/ by hand first.
 * Writing prereg.json by hand stays valid; the draw checks the hash either way.
 *
 * `draw` writes draw.json and the pass-1 worklist. The pass-2 worklist needs the hidden items' saved texts,
 * which G7 reads AFTER the draw, so `worklist2` builds it once hidden.json exists: the `pass2_records` draw (60
 * on-topic records, drawn on their own from every on-topic record; their `text_store_path`) mixed with the hidden items (their hidden.json `store_path`). Both worklists are
 * plain JSON arrays of rows. Ids with no saved text go to `pass2-missing-text.json`, a file the reader is never
 * handed; any such id makes worklist2 exit 1, naming it, and write no worklist.
 *
 * The marks, quotas and seed are written down and hashed BEFORE any draw. The draw refuses to run when
 * the hash file is missing or does not match the prereg's exact bytes, so a mark cannot be tuned after
 * the sample is seen. Every draw is a pure function of (file, prereg): same seed, same ids.
 *
 * Each stratum draws with its own sub-seed (`<seed>:<stratum>`), so changing one quota never moves
 * another stratum's draw. Items are sorted by id before shuffling, so the order of the file is irrelevant.
 *
 * The worklists handed to the second reader carry no topic, subject, kind, status, notes or record type:
 * the reader must tag from the text alone.
 *
 * Pure apart from runDraw/main, which read and write files. No db.js import, no network.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { checkArgs } from './cliFlags.js';
import { parseCodebook } from './codebook.js';
import type { InventoryFile, InventoryItem } from './schema.js';

export const PreregSchema = z.object({
  city_scope: z.string().min(1),
  codebook_version: z.string().min(1),
  seed: z.string().min(1),
  /**
   * on_topic, none_own_vote, consent: the pass-1 strata. pass2_records: the on-topic records pass 2 reads, drawn on
   * their own from every on-topic record (owner decision 2026-11-25; before it, pass 2 read only the pass-1 on-topic
   * draw's records, about 28 rows, where one disagreement moved the figure 3.6 points).
   */
  quotas: z.object({ on_topic: z.literal(40), none_own_vote: z.literal(40), consent: z.literal(20), pass2_records: z.literal(60) }),
  hidden_sample: z.literal(30),
  marks: z.object({
    none_kept: z.literal(0.95),
    same_topic: z.literal(0.9),
    same_kind: z.literal(0.9),
    hidden_max_on_topic: z.literal(1),
    small_stratum: z.literal(20),
    pattern_min: z.literal(5),
  }),
  hand_read: z.literal('one seeded, plus the meeting with the most No votes (ties: earliest)'),
  /** Codebook worked cases: never drawn. */
  excluded_ids: z.array(z.string()),
});

export type Prereg = z.infer<typeof PreregSchema>;

/** The fixed part of every pre-registration: the design's marks, never tuned (PreregSchema accepts only these). */
export const PREREG_FIXED = {
  quotas: { on_topic: 40, none_own_vote: 40, consent: 20, pass2_records: 60 },
  hidden_sample: 30,
  marks: { none_kept: 0.95, same_topic: 0.9, same_kind: 0.9, hidden_max_on_topic: 1, small_stratum: 20, pattern_min: 5 },
  hand_read: 'one seeded, plus the meeting with the most No votes (ties: earliest)',
} as const;

export interface RunPreregOptions {
  city: string;
  seed: string;
  codebook: string;
  out: string;
}

/** The prereg CLI body. 0 written; 1 refused (a prereg.json is already there); 2 bad input. */
export function runPrereg(opts: RunPreregOptions): number {
  if (!/^place:\d{7}$/.test(opts.city)) {
    console.error(`--city must be the city's scope, place:<7 digits> (got ${opts.city})`);
    return 2;
  }
  if (!opts.seed.trim()) {
    console.error('--seed must be a fresh, non-empty string');
    return 2;
  }
  let cb: ReturnType<typeof parseCodebook>;
  try {
    cb = parseCodebook(readFileSync(opts.codebook, 'utf8'));
  } catch (e) {
    console.error(`${opts.codebook}: ${(e as Error).message}`);
    return 2;
  }
  const path = join(opts.out, 'prereg.json');
  if (existsSync(path)) {
    console.error(`REFUSED: ${path} exists — move it (and prereg.sha256) to prereg-runs/ before pre-registering again`);
    return 1;
  }
  const prereg: Prereg = PreregSchema.parse({
    city_scope: opts.city,
    codebook_version: cb.version,
    seed: opts.seed,
    ...structuredClone(PREREG_FIXED),
    excluded_ids: cb.workedIds,
  });
  const text = JSON.stringify(prereg, null, 2) + '\n';
  mkdirSync(opts.out, { recursive: true });
  writeFileSync(path, text);
  writeFileSync(join(opts.out, 'prereg.sha256'), `${preregHash(text)}  ${path}\n`);
  console.log(`wrote ${path} (codebook ${cb.version}, ${cb.workedIds.length} worked-case ids excluded) and prereg.sha256 ${preregHash(text)}`);
  return 0;
}

export interface Draw {
  prereg_sha256: string;
  second_reader: { on_topic: string[]; none_own_vote: string[]; consent: string[] };
  /** The on-topic records pass 2 reads (same_topic, same_kind): drawPass2Records. */
  pass2_records: string[];
  hidden: string[];
  hand_read: { seeded: string; most_no: string };
}

export interface Pass1Row {
  id: string;
  date: string;
  title: string;
  summary: string;
}
export interface Pass2Row {
  id: string;
  date: string;
  title: string;
  text_store_path: string;
}

/**
 * The hash a hash file records: its first whitespace-separated word. Accepts a bare hash and the
 * `<hash>  <path>` line `shasum -a 256` writes. The one reader of a hash file (sample.ts and trust.ts).
 */
export function recordedHash(fileText: string): string {
  return fileText.trim().split(/\s+/)[0] ?? '';
}

/** SHA-256 hex of the text's exact bytes (UTF-8). */
export function preregHash(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/** Deterministic generator: SHA-256 of the seed gives the state of a mulberry32. Values are in [0, 1). */
export function rng(seed: string): () => number {
  let a = createHash('sha256').update(seed, 'utf8').digest().readUInt32BE(0);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates on a copy. */
function shuffled<T>(xs: readonly T[], order: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(order() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Sort ids, shuffle with the seed, take the first n. Fewer than n: all of them. */
function pick(ids: string[], n: number, seed: string): string[] {
  const sorted = [...new Set(ids)].sort();
  return shuffled(sorted, rng(seed)).slice(0, n);
}

const isOwnVote = (it: InventoryItem) =>
  it.topic_key === 'none' && (it.record_type === 'ACTION_ITEM_NAMED' || it.record_type === 'ACTION_ITEM_TALLY');

export function drawSecondReader(
  full: InventoryFile,
  deep: InventoryFile | null,
  prereg: Prereg,
): { on_topic: string[]; none_own_vote: string[]; consent: string[] } {
  const excluded = new Set(prereg.excluded_ids);
  const ok = (it: InventoryItem) => !excluded.has(it.id);
  const onTopicPool = [...full.items, ...(deep ? deep.items : [])]
    .filter((it) => ok(it) && it.topic_key !== 'none' && it.record_type !== 'CONSENT')
    .map((it) => it.id);
  return {
    on_topic: pick(onTopicPool, prereg.quotas.on_topic, `${prereg.seed}:on_topic`),
    none_own_vote: pick(full.items.filter((it) => ok(it) && isOwnVote(it)).map((it) => it.id), prereg.quotas.none_own_vote, `${prereg.seed}:none_own_vote`),
    consent: pick(full.items.filter((it) => ok(it) && it.record_type === 'CONSENT').map((it) => it.id), prereg.quotas.consent, `${prereg.seed}:consent`),
  };
}

/**
 * Pass 2's on-topic rows: `quotas.pass2_records` ids drawn by seed from every on-topic record of the full and the deep
 * file (deduplicated by id; worked cases excluded), or all of them if fewer. Its own sub-seed, so it is independent of
 * the pass-1 on-topic stratum: an item may be in both.
 */
export function drawPass2Records(full: InventoryFile, deep: InventoryFile | null, prereg: Prereg): string[] {
  const excluded = new Set(prereg.excluded_ids);
  const pool = [...full.items, ...(deep ? deep.items : [])]
    .filter((it) => !excluded.has(it.id) && it.topic_key !== 'none' && it.status === 'record')
    .map((it) => it.id);
  return pick(pool, prereg.quotas.pass2_records, `${prereg.seed}:pass2_records`);
}

const REDO = 'owner decision 2026-11-25: pass 2 reads 60 on-topic records drawn on their own';

/**
 * A pre-registration written before `quotas.pass2_records` existed, named in words, or null. PreregSchema would
 * refuse it too, but with a bare "invalid input"; this names the quota and the remedy.
 */
export function preregShapeProblem(raw: unknown): string | null {
  const q = (raw as { quotas?: Record<string, unknown> } | null)?.quotas;
  if (q && typeof q === 'object' && !('pass2_records' in q)) {
    return `quotas.pass2_records is missing — this pre-registration predates the pass-2 record quota (${REDO}); move it to prereg-runs/, pre-register again with local:sample prereg, and draw again`;
  }
  return null;
}

/** A draw.json written before `pass2_records` existed, named in words, or null. */
export function drawShapeProblem(raw: unknown): string | null {
  if (raw && typeof raw === 'object' && !('pass2_records' in raw)) {
    return `pass2_records is missing — this draw predates the pass-2 record quota (${REDO}); pre-register again and draw again`;
  }
  return null;
}

/** The hidden sample: 30 none own-vote items. It may overlap the G8 none stratum. */
export function drawHidden(full: InventoryFile, prereg: Prereg): string[] {
  const excluded = new Set(prereg.excluded_ids);
  const pool = full.items.filter((it) => !excluded.has(it.id) && isOwnVote(it)).map((it) => it.id);
  return pick(pool, prereg.hidden_sample, `${prereg.seed}:hidden`);
}

/**
 * The two hand-read meetings (G5b), and whether the seeded one had to fall back.
 *
 * The seeded meeting is the first date, in the seeded shuffle of every date other than the most-No one, that holds an
 * item with its own vote (ACTION_ITEM_NAMED or ACTION_ITEM_TALLY): a meeting with no vote cannot test whether votes are
 * recorded correctly. Taking the first such date in the same shuffle keeps every earlier draw whose pick already held a
 * vote. When no other date holds one, the pick is the first date of the shuffle, as before, and `fallback` is true.
 * The one function behind the draw (sample.ts) and its re-derivation (trust.ts).
 */
export function handReadDraw(full: InventoryFile, prereg: Prereg): { pick: { seeded: string; most_no: string }; fallback: boolean } {
  const noByDate = new Map<string, number>();
  const voteDates = new Set<string>();
  for (const it of full.items) {
    const no = it.members.filter((m) => m.vote === 'no').length;
    noByDate.set(it.date, (noByDate.get(it.date) ?? 0) + no);
    if (it.record_type === 'ACTION_ITEM_NAMED' || it.record_type === 'ACTION_ITEM_TALLY') voteDates.add(it.date);
  }
  const dates = [...noByDate.keys()].sort();
  if (dates.length === 0) throw new Error('pickHandReadMeetings: the file holds no items');
  let most_no = dates[0];
  for (const d of dates) if ((noByDate.get(d) ?? 0) > (noByDate.get(most_no) ?? 0)) most_no = d;
  const others = dates.filter((d) => d !== most_no);
  if (others.length === 0) throw new Error('pickHandReadMeetings: need at least two meeting dates (found one)');
  const order = shuffled(others, rng(`${prereg.seed}:hand_read`));
  const withVote = order.find((d) => voteDates.has(d));
  return { pick: { seeded: withVote ?? order[0], most_no }, fallback: withVote === undefined };
}

/** The pre-registered hand-read picks, as draw.json holds them. */
export function pickHandReadMeetings(full: InventoryFile, prereg: Prereg): { seeded: string; most_no: string } {
  return handReadDraw(full, prereg).pick;
}

/** Rows for pass 1: id, date, title, summary only. */
export function pass1Worklist(items: InventoryItem[], order: () => number): Pass1Row[] {
  return shuffled(items, order).map((it) => ({ id: it.id, date: it.date, title: it.title, summary: it.summary ?? '' }));
}

/** Rows for pass 2: id, date, title, text_store_path only. An item with no saved text is reported, not listed. */
export function pass2Worklist(items: { id: string; date: string; title: string; text_store_path?: string }[], order: () => number): { rows: Pass2Row[]; missing_text: string[] } {
  const rows: Pass2Row[] = [];
  const missing_text: string[] = [];
  for (const it of shuffled(items, order)) {
    if (it.text_store_path) rows.push({ id: it.id, date: it.date, title: it.title, text_store_path: it.text_store_path });
    else missing_text.push(it.id);
  }
  return { rows, missing_text };
}

export interface RunDrawOptions {
  prereg: string;
  preregSha: string;
  full: string;
  deep?: string;
  out: string;
}

/** The CLI body. Returns an exit code: 0 drawn, 1 refused (hash missing or mismatched). */
export function runDraw(opts: RunDrawOptions): number {
  let text: string;
  try {
    text = readFileSync(opts.prereg, 'utf8');
  } catch {
    console.error(`REFUSED: cannot read prereg ${opts.prereg}`);
    return 1;
  }
  let recorded: string;
  try {
    recorded = recordedHash(readFileSync(opts.preregSha, 'utf8'));
  } catch {
    console.error(`REFUSED: hash file ${opts.preregSha} is missing — hash the prereg before drawing`);
    return 1;
  }
  const actual = preregHash(text);
  if (recorded !== actual) {
    console.error(`REFUSED: prereg hash mismatch (recorded ${recorded || '(empty)'}, file is ${actual}) — the prereg changed after it was hashed`);
    return 1;
  }
  const rawPrereg = JSON.parse(text) as unknown;
  const old = preregShapeProblem(rawPrereg);
  if (old) {
    console.error(`REFUSED: ${opts.prereg}: ${old}`);
    return 1;
  }
  const prereg = PreregSchema.parse(rawPrereg);
  const full = JSON.parse(readFileSync(opts.full, 'utf8')) as InventoryFile;
  const deep = opts.deep ? (JSON.parse(readFileSync(opts.deep, 'utf8')) as InventoryFile) : null;

  const second_reader = drawSecondReader(full, deep, prereg);
  const pass2_records = drawPass2Records(full, deep, prereg);
  const hidden = drawHidden(full, prereg);
  const hr = handReadDraw(full, prereg);
  const hand_read = hr.pick;
  const draw: Draw = { prereg_sha256: actual, second_reader, pass2_records, hidden, hand_read };

  const all = new Map<string, InventoryItem>();
  for (const it of [...(deep ? deep.items : []), ...full.items]) all.set(it.id, it);
  const get = (id: string) => all.get(id)!;
  const pass1Ids = [...new Set([...second_reader.on_topic, ...second_reader.none_own_vote, ...second_reader.consent])];
  const pass1 = pass1Worklist(pass1Ids.map(get), rng(`${prereg.seed}:pass1`));

  mkdirSync(opts.out, { recursive: true });
  writeFileSync(`${opts.out}/draw.json`, JSON.stringify(draw, null, 2) + '\n');
  writeFileSync(`${opts.out}/pass1-worklist.json`, JSON.stringify(pass1, null, 2) + '\n');
  console.log(
    `drew on_topic ${second_reader.on_topic.length}, none_own_vote ${second_reader.none_own_vote.length}, consent ${second_reader.consent.length}, hidden ${hidden.length}; ` +
      `pass 1 ${pass1.length} rows -> ${opts.out} (pass 2: read the hidden texts into hidden.json, then run worklist2)`,
  );
  console.log(`pass 2: ${pass2_records.length} on-topic records drawn (quota ${prereg.quotas.pass2_records}), read with the ${hidden.length} hidden items`);
  console.log(
    hr.fallback
      ? `hand-read: most No ${hand_read.most_no}; seeded ${hand_read.seeded} — FALLBACK: no meeting other than the most-No one holds an item with its own vote, so the seeded meeting was drawn from every other date and may hold no vote to read`
      : `hand-read: most No ${hand_read.most_no}; seeded ${hand_read.seeded} (drawn from the meetings that hold an item with its own vote)`,
  );
  return 0;
}

export interface RunWorklist2Options {
  draw: string;
  full: string;
  deep?: string;
  hidden: string;
  out: string;
}

/** The worklist2 CLI body. 0 written; 1 refused (an id with no saved text, or hidden.json not matching the draw). */
export function runWorklist2(opts: RunWorklist2Options): number {
  const read = (p: string) => JSON.parse(readFileSync(p, 'utf8')) as unknown;
  const rawDraw = read(opts.draw);
  const old = drawShapeProblem(rawDraw);
  if (old) {
    console.error(`REFUSED: ${opts.draw}: ${old}`);
    return 1;
  }
  const draw = rawDraw as Draw;
  const full = read(opts.full) as InventoryFile;
  const deep = opts.deep ? (read(opts.deep) as InventoryFile) : null;
  const hidden = read(opts.hidden) as { results?: { item_id: string; store_path: string }[] };
  const results = Array.isArray(hidden?.results) ? hidden.results : [];
  const listed = results.map((r) => r.item_id).sort();
  if (listed.join('\n') !== [...draw.hidden].sort().join('\n')) {
    console.error(`REFUSED: ${opts.hidden} lists ${listed.length} item(s), but the draw holds ${draw.hidden.length} hidden id(s); they must be the same ids`);
    return 1;
  }
  const all = new Map<string, InventoryItem>();
  for (const it of [...(deep ? deep.items : []), ...full.items]) all.set(it.id, it);
  const missingIds = [...draw.pass2_records, ...draw.hidden].filter((id) => !all.has(id));
  if (missingIds.length > 0) {
    console.error(`REFUSED: drawn id(s) not in the inventory files: ${missingIds.join(', ')}`);
    return 1;
  }
  const storeOf = new Map(results.map((r) => [r.item_id, r.store_path]));
  const entries = new Map<string, { id: string; date: string; title: string; text_store_path?: string }>();
  for (const id of draw.pass2_records) {
    const it = all.get(id)!;
    entries.set(id, { id, date: it.date, title: it.title, text_store_path: it.text_store_path?.trim() || undefined });
  }
  for (const id of draw.hidden) {
    const it = all.get(id)!;
    entries.set(id, { id, date: it.date, title: it.title, text_store_path: storeOf.get(id)?.trim() || undefined });
  }
  const pass2 = pass2Worklist([...entries.values()].sort((a, b) => a.id.localeCompare(b.id)), rng(`${draw.prereg_sha256}:pass2`));
  mkdirSync(opts.out, { recursive: true });
  writeFileSync(`${opts.out}/pass2-missing-text.json`, JSON.stringify(pass2.missing_text, null, 2) + '\n');
  if (pass2.missing_text.length > 0) {
    console.error(`REFUSED: ${pass2.missing_text.length} pass-2 item(s) have no saved text: ${pass2.missing_text.join(', ')} — save each text and set its path, then re-run`);
    return 1;
  }
  writeFileSync(`${opts.out}/pass2-worklist.json`, JSON.stringify(pass2.rows, null, 2) + '\n');
  console.log(`pass 2 ${pass2.rows.length} rows (${entries.size - draw.hidden.length} on-topic records, ${draw.hidden.length} hidden items), 0 without saved text -> ${opts.out}/pass2-worklist.json`);
  return 0;
}

const USAGE = [
  'usage: sample.ts prereg --city <place:NNNNNNN> --seed <string> --codebook <abs tagging codebook> --out <abs city dir>',
  '       sample.ts draw --prereg <abs> --prereg-sha <abs> --full <abs> [--deep <abs>] --out <abs dir>',
  '       sample.ts worklist2 --draw <abs> --full <abs> [--deep <abs>] --hidden <abs hidden.json> --out <abs dir>',
].join('\n');

function main(argv: string[]): number {
  const checked = checkArgs('local:sample', argv);
  if (checked.errors.length > 0) {
    console.error(`${checked.errors.join('; ')}\n${USAGE}`);
    return 2;
  }
  const flag = (name: string): string | undefined => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  if (checked.sub === 'prereg') return runPrereg({ city: flag('city')!, seed: flag('seed')!, codebook: flag('codebook')!, out: flag('out')! });
  if (checked.sub === 'worklist2') return runWorklist2({ draw: flag('draw')!, full: flag('full')!, deep: flag('deep'), hidden: flag('hidden')!, out: flag('out')! });
  return runDraw({ prereg: flag('prereg')!, preregSha: flag('prereg-sha')!, full: flag('full')!, deep: flag('deep'), out: flag('out')! });
}

// Compare real paths, so that running through a symlink still runs the CLI.
const invoked = process.argv[1] ? realpathSync(process.argv[1]) : '';
if (invoked === realpathSync(fileURLToPath(import.meta.url))) process.exit(main(process.argv.slice(2)));
