/**
 * sample.ts — a hashed pre-registration and seeded draws for the second-reader check.
 *
 *   npx tsx scripts/local-inventory/sample.ts draw --prereg <abs prereg.json> --prereg-sha <abs sha file> \
 *     --full <abs full.json> [--deep <abs deep.json>] --out <abs dir>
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
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import type { InventoryFile, InventoryItem } from './schema.js';

export const PreregSchema = z.object({
  city_scope: z.string().min(1),
  codebook_version: z.string().min(1),
  seed: z.string().min(1),
  quotas: z.object({ on_topic: z.literal(40), none_own_vote: z.literal(40), consent: z.literal(20) }),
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

export interface Draw {
  prereg_sha256: string;
  second_reader: { on_topic: string[]; none_own_vote: string[]; consent: string[] };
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

/** The hidden sample: 30 none own-vote items. It may overlap the G8 none stratum. */
export function drawHidden(full: InventoryFile, prereg: Prereg): string[] {
  const excluded = new Set(prereg.excluded_ids);
  const pool = full.items.filter((it) => !excluded.has(it.id) && isOwnVote(it)).map((it) => it.id);
  return pick(pool, prereg.hidden_sample, `${prereg.seed}:hidden`);
}

export function pickHandReadMeetings(full: InventoryFile, prereg: Prereg): { seeded: string; most_no: string } {
  const noByDate = new Map<string, number>();
  for (const it of full.items) {
    const no = it.members.filter((m) => m.vote === 'no').length;
    noByDate.set(it.date, (noByDate.get(it.date) ?? 0) + no);
  }
  const dates = [...noByDate.keys()].sort();
  if (dates.length === 0) throw new Error('pickHandReadMeetings: the file holds no items');
  let most_no = dates[0];
  for (const d of dates) if ((noByDate.get(d) ?? 0) > (noByDate.get(most_no) ?? 0)) most_no = d;
  const others = dates.filter((d) => d !== most_no);
  if (others.length === 0) throw new Error('pickHandReadMeetings: need at least two meeting dates (found one)');
  const seeded = shuffled(others, rng(`${prereg.seed}:hand_read`))[0];
  return { seeded, most_no };
}

/** Rows for pass 1: id, date, title, summary only. */
export function pass1Worklist(items: InventoryItem[], order: () => number): Pass1Row[] {
  return shuffled(items, order).map((it) => ({ id: it.id, date: it.date, title: it.title, summary: it.summary ?? '' }));
}

/** Rows for pass 2: id, date, title, text_store_path only. An item with no saved text is reported, not listed. */
export function pass2Worklist(items: InventoryItem[], order: () => number): { rows: Pass2Row[]; missing_text: string[] } {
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
    recorded = readFileSync(opts.preregSha, 'utf8').trim().split(/\s+/)[0] ?? '';
  } catch {
    console.error(`REFUSED: hash file ${opts.preregSha} is missing — hash the prereg before drawing`);
    return 1;
  }
  const actual = preregHash(text);
  if (recorded !== actual) {
    console.error(`REFUSED: prereg hash mismatch (recorded ${recorded || '(empty)'}, file is ${actual}) — the prereg changed after it was hashed`);
    return 1;
  }
  const prereg = PreregSchema.parse(JSON.parse(text));
  const full = JSON.parse(readFileSync(opts.full, 'utf8')) as InventoryFile;
  const deep = opts.deep ? (JSON.parse(readFileSync(opts.deep, 'utf8')) as InventoryFile) : null;

  const second_reader = drawSecondReader(full, deep, prereg);
  const hidden = drawHidden(full, prereg);
  const hand_read = pickHandReadMeetings(full, prereg);
  const draw: Draw = { prereg_sha256: actual, second_reader, hidden, hand_read };

  const all = new Map<string, InventoryItem>();
  for (const it of [...(deep ? deep.items : []), ...full.items]) all.set(it.id, it);
  const get = (id: string) => all.get(id)!;
  const pass1Ids = [...new Set([...second_reader.on_topic, ...second_reader.none_own_vote, ...second_reader.consent])];
  const pass2Ids = [...new Set([...second_reader.on_topic.filter((id) => get(id).status === 'record'), ...hidden])];
  const pass1 = pass1Worklist(pass1Ids.map(get), rng(`${prereg.seed}:pass1`));
  const pass2 = pass2Worklist(pass2Ids.map(get), rng(`${prereg.seed}:pass2`));

  mkdirSync(opts.out, { recursive: true });
  writeFileSync(`${opts.out}/draw.json`, JSON.stringify(draw, null, 2) + '\n');
  writeFileSync(`${opts.out}/pass1-worklist.json`, JSON.stringify(pass1, null, 2) + '\n');
  writeFileSync(`${opts.out}/pass2-worklist.json`, JSON.stringify(pass2, null, 2) + '\n');
  console.log(
    `drew on_topic ${second_reader.on_topic.length}, none_own_vote ${second_reader.none_own_vote.length}, consent ${second_reader.consent.length}, hidden ${hidden.length}; ` +
      `pass 1 ${pass1.length} rows, pass 2 ${pass2.rows.length} rows (${pass2.missing_text.length} without saved text) -> ${opts.out}`,
  );
  return 0;
}

function main(argv: string[]): number {
  const flag = (name: string): string | undefined => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  if (argv[0] !== 'draw') {
    console.error('usage: sample.ts draw --prereg <abs> --prereg-sha <abs> --full <abs> [--deep <abs>] --out <abs dir>');
    return 2;
  }
  const prereg = flag('prereg');
  const preregSha = flag('prereg-sha');
  const full = flag('full');
  const out = flag('out');
  if (!prereg || !preregSha || !full || !out) {
    console.error('draw needs --prereg, --prereg-sha, --full and --out');
    return 2;
  }
  return runDraw({ prereg, preregSha, full, deep: flag('deep'), out });
}

// Compare real paths, so that running through a symlink still runs the CLI.
const invoked = process.argv[1] ? realpathSync(process.argv[1]) : '';
if (invoked === realpathSync(fileURLToPath(import.meta.url))) process.exit(main(process.argv.slice(2)));
