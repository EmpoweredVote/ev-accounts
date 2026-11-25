/**
 * census.ts — the census a later research stage (Stage 0) uses, built only from trusted cities.
 *
 *   npx tsx scripts/local-inventory/census.ts --topic <key> --city <abs dir>... --duties <abs json> --out <abs dir>
 *
 * A city directory holds full.json, optionally deep.json and confirmations.json, and trust.json.
 * Reads the trusted cities' `record` items on one topic and writes:
 *   gates.tsv    one row per on-topic record, with the gate (LR1, LR4) that applies to it;
 *   records.tsv  one row per member who voted yes or no on an ungated `policy` record (LR2);
 *   patterns.tsv per-member patterns from `project` records (LR3), confirmed ones only.
 * A city that is not trusted, or whose files changed since they were trusted, is refused and adds nothing.
 * Spec: docs/superpowers/specs/2026-11-24-local-inventory-gates-design.md ("How Stage L feeds Stages 0-5").
 *
 * The trust file shape below is defined here for now; a later task moves it.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gateForVote } from '../lib/gatePrescreen.js';
import type { Vote } from '../lib/sourceStore.js';
import { InventoryFileSchema, type InventoryFile, type InventoryItem } from './schema.js';
import { ConfirmationsSchema, confirmedVotes, type Confirmations } from './confirm.js';
import { patterns as rollupPatterns, type Pattern } from './rollup.js';

export interface TrustFile {
  trusted: boolean;
  /** Path relative to the city directory -> SHA-256 hex of the file when it was trusted. */
  hashes: Record<string, string>;
}

export interface CityTrust {
  trusted: boolean;
  stale: string[];
}

export interface GateRow {
  instrument_id: string;
  vote_date: string;
  body: string;
  motion: string;
  kind: 'consent' | 'action-item';
  yes: number;
  no: number;
  absent: number;
  body_size: number;
  own_motion: boolean;
  higher_law_duty: boolean;
  multi_subject: boolean;
  gate: string;
  note: string;
}

export interface CensusRecord {
  item_id: string;
  city: string;
  date: string;
  member: string;
  vote: 'yes' | 'no';
}

export interface CensusInput {
  topic: string;
  cities: { dir: string; full: InventoryFile; deep: InventoryFile | null; conf: Confirmations | null; trust: CityTrust }[];
  /** Item id -> the body was carrying out a duty a higher law set. */
  duties: Record<string, boolean>;
}

export interface Census {
  refused: { city: string; reason: string }[];
  gates: GateRow[];
  records: CensusRecord[];
  patterns: Pattern[];
}

/** A problem with an input file: reported as one ERROR line, exit 2. */
export class InputError extends Error {}

const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

/**
 * Judge trust from the bytes the caller actually read: `read(rel)` returns a file's bytes or null.
 * full.json must be hashed, and deep.json too when it exists. confirmations.json is never hashed.
 * A hashes key that is absolute or climbs out of the folder is stale and is never read.
 */
function trustFrom(cityDir: string, read: (rel: string) => Buffer | null): CityTrust {
  const path = join(cityDir, 'trust.json');
  if (!existsSync(path)) return { trusted: false, stale: ['trust.json'] };
  let t: TrustFile;
  try {
    t = JSON.parse(readFileSync(path, 'utf8')) as TrustFile;
  } catch (e) {
    throw new InputError(`${path}: ${(e as Error).message.split('\n')[0]}`);
  }
  if (typeof t !== 'object' || t === null || typeof t.hashes !== 'object' || t.hashes === null) {
    throw new InputError(`${path}: expected { trusted, hashes }`);
  }
  const stale: string[] = [];
  const hashes = t.hashes;
  for (const [rel, hash] of Object.entries(hashes)) {
    if (isAbsolute(rel) || rel.split(/[\\/]/).includes('..')) { stale.push(`${rel} (outside the city folder)`); continue; }
    const bytes = read(rel);
    if (bytes === null || sha256(bytes) !== hash) stale.push(rel);
  }
  for (const rel of ['full.json', 'deep.json']) {
    if (!(rel in hashes) && (rel === 'full.json' || read(rel) !== null)) stale.push(`${rel} (not hashed)`);
  }
  return { trusted: t.trusted === true, stale: stale.sort() };
}

const readOrNull = (dir: string) => (rel: string): Buffer | null => {
  const p = join(dir, rel);
  return existsSync(p) ? readFileSync(p) : null;
};

/** Re-hash every file trust.json names, and require full.json (and deep.json, if present) to be named. */
export function readTrust(cityDir: string): CityTrust {
  return trustFrom(cityDir, readOrNull(cityDir));
}

/** Full and deep passes may overlap: one copy per id, preferring the copy whose text was read. */
function mergedItems(full: InventoryFile, deep: InventoryFile | null): InventoryItem[] {
  const out = new Map<string, InventoryItem>();
  for (const f of deep ? [full, deep] : [full]) {
    for (const it of f.items) {
      const held = out.get(it.id);
      if (!held || (!held.text_read && it.text_read)) out.set(it.id, it);
    }
  }
  return [...out.values()];
}

const count = (it: InventoryItem, v: string) => it.members.filter((m) => m.vote === v).length;

/** The gateForVote shape for one item, using only the fields it reads. */
function asVote(it: InventoryItem, kind: 'consent' | 'action-item'): Vote {
  return { date: it.date, body: it.body, motion: it.title, kind, yes: count(it, 'yes'), no: count(it, 'no'), absent: count(it, 'absent'), body_size: it.members.length, members: [] };
}

export function buildCensus(input: CensusInput): Census {
  const refused: Census['refused'] = [];
  const gates: GateRow[] = [];
  const records: CensusRecord[] = [];
  const trustedFiles: InventoryFile[] = [];
  let conf: Confirmations | null = null;

  for (const c of input.cities) {
    const name = c.full.city.name;
    if (c.trust.trusted !== true) { refused.push({ city: name, reason: 'not trusted: no passing trust file' }); continue; }
    if (c.trust.stale.length > 0) { refused.push({ city: name, reason: `stale: ${c.trust.stale.join(', ')} changed since it was trusted` }); continue; }

    const items = mergedItems(c.full, c.deep);
    // Patterns read the files, so give them only items that are not gated here (consent, higher-law duty).
    const kept = (it: InventoryItem) => it.record_type !== 'CONSENT' && input.duties[it.id] !== true;
    trustedFiles.push({ ...c.full, items: c.full.items.filter(kept) });
    if (c.deep) trustedFiles.push({ ...c.deep, items: c.deep.items.filter(kept) });
    if (c.conf) conf = { confirmations: [...(conf?.confirmations ?? []), ...c.conf.confirmations] };

    for (const it of items) {
      if (it.status !== 'record' || it.topic_key !== input.topic) continue;
      const kind = it.record_type === 'CONSENT' ? 'consent' : 'action-item';
      const ownMotion = it.own_item?.confirmed === true;
      const duty = input.duties[it.id] === true;
      const cv = confirmedVotes(it, c.conf);
      let gate = cv.confirmed ? '' : 'unconfirmed-roll-call';
      if (gate === '') gate = gateForVote(asVote(it, kind), { ownMotion, higherLawDuty: duty, multiSubject: false, cityCouncil: true }) ?? '';
      const notes: string[] = [];
      if (it.item_kind === 'step') notes.push('step — never a record');
      else if (it.item_kind === 'statement') notes.push('statement — sponsors only (LR5)');
      if (it.record_type !== 'ACTION_ITEM_NAMED') notes.push('no named roll call — not a record');
      if (notes.length === 0) notes.push('single-subject not yet judged');
      if (gate === 'consent' && kind === 'action-item' && !ownMotion) notes.push("not confirmed as the council's own item");
      let note = notes.join('; ');
      if (cv.mismatch.length > 0) note += `; ${cv.mismatch.join('; ')}`;
      gates.push({
        instrument_id: it.id, vote_date: it.date, body: it.body, motion: it.title, kind,
        yes: count(it, 'yes'), no: count(it, 'no'), absent: count(it, 'absent'), body_size: it.members.length,
        own_motion: ownMotion, higher_law_duty: duty, multi_subject: false, gate, note,
      });
      if (gate === '' && it.item_kind === 'policy' && it.record_type === 'ACTION_ITEM_NAMED') {
        for (const m of it.members) {
          if (m.vote === 'yes' || m.vote === 'no') records.push({ item_id: it.id, city: name, date: it.date, member: m.name, vote: m.vote });
        }
      }
    }
  }

  const patterns = rollupPatterns(trustedFiles, conf).filter((p) => p.topic_key === input.topic && !p.provisional);
  return { refused, gates, records, patterns };
}

// ---------- CLI ----------

const GATE_COLUMNS: (keyof GateRow)[] = ['instrument_id', 'vote_date', 'body', 'motion', 'kind', 'yes', 'no', 'absent', 'body_size', 'own_motion', 'higher_law_duty', 'multi_subject', 'gate', 'note'];
const RECORD_COLUMNS: (keyof CensusRecord)[] = ['item_id', 'city', 'date', 'member', 'vote'];
const PATTERN_COLUMNS: (keyof Pattern)[] = ['city', 'topic_key', 'member', 'yes', 'no', 'cast'];

function tsv<T>(columns: (keyof T)[], rows: T[]): string {
  const cell = (v: unknown) => String(v ?? '').replace(/[\t\r\n]+/g, ' ');
  return [columns.join('\t'), ...rows.map((r) => columns.map((c) => cell(r[c])).join('\t'))].join('\n') + '\n';
}

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8'));
}

/** Returns the exit code: 0 ok, 1 every city refused, 2 bad usage or bad input (one ERROR line, no stack). */
export function runCensus(args: string[]): number {
  try {
    return run(args);
  } catch (e) {
    if (e instanceof InputError) {
      console.error(`ERROR: ${e.message}`);
      return 2;
    }
    throw e;
  }
}

function run(args: string[]): number {
  const argv = [...args];
  const take = (flag: string): string | undefined => {
    const i = argv.indexOf(flag);
    if (i === -1) return undefined;
    const [, v] = argv.splice(i, 2);
    return v;
  };
  const dirs: string[] = [];
  for (let d = take('--city'); d !== undefined; d = take('--city')) dirs.push(d);
  const topic = take('--topic');
  const dutiesPath = take('--duties');
  const out = take('--out');
  if (!topic || !dutiesPath || !out || dirs.length === 0 || argv.length > 0) {
    console.error('usage: census.ts --topic <key> --city <abs dir>... --duties <abs json> --out <abs dir>');
    return 2;
  }
  if (!existsSync(out) || !statSync(out).isDirectory()) throw new InputError(`${out}: output directory does not exist`);
  let duties: Record<string, boolean>;
  try {
    const d = readJson(dutiesPath);
    if (typeof d !== 'object' || d === null || Array.isArray(d)) throw new Error('expected an object of item id -> true/false');
    duties = d as Record<string, boolean>;
  } catch (e) {
    throw new InputError(`${dutiesPath}: ${(e as Error).message.split('\n')[0]}`);
  }

  const cities: CensusInput['cities'] = [];
  const refused: Census['refused'] = [];
  for (const dir of dirs) {
    // Each city file is read once; the bytes parsed are the bytes hashed.
    const cache = new Map<string, Buffer | null>();
    const read = (rel: string) => {
      if (!cache.has(rel)) cache.set(rel, readOrNull(dir)(rel));
      return cache.get(rel)!;
    };
    let full: InventoryFile, deep: InventoryFile | null, conf: Confirmations | null;
    try {
      const fullBytes = read('full.json');
      if (fullBytes === null) throw new Error('full.json is missing');
      full = InventoryFileSchema.parse(JSON.parse(fullBytes.toString('utf8')));
      const deepBytes = read('deep.json');
      deep = deepBytes ? InventoryFileSchema.parse(JSON.parse(deepBytes.toString('utf8'))) : null;
      const confBytes = read('confirmations.json');
      conf = confBytes ? ConfirmationsSchema.parse(JSON.parse(confBytes.toString('utf8'))) : null;
    } catch (e) {
      refused.push({ city: dir, reason: `files could not be read: ${(e as Error).message.split('\n')[0]}` });
      continue;
    }
    cities.push({ dir, full, deep, conf, trust: trustFrom(dir, read) });
  }
  const r = buildCensus({ topic, cities, duties });
  refused.push(...r.refused);
  for (const x of refused) console.log(`REFUSED ${x.city}: ${x.reason}`);
  if (refused.length === dirs.length) {
    console.error('every city was refused; nothing written');
    return 1;
  }
  writeFileSync(join(out, 'gates.tsv'), tsv(GATE_COLUMNS, r.gates));
  writeFileSync(join(out, 'records.tsv'), tsv(RECORD_COLUMNS, r.records));
  writeFileSync(join(out, 'patterns.tsv'), tsv(PATTERN_COLUMNS, r.patterns));
  const gated = r.gates.filter((g) => g.gate !== '').length;
  console.log(`${dirs.length - refused.length} of ${dirs.length} city(ies) read; ${r.gates.length} gate row(s) (${gated} gated); ${r.records.length} record row(s); ${r.patterns.length} pattern(s) -> ${out}`);
  return 0;
}

// Compare real paths, so that running through a symlink still runs the CLI.
const invoked = process.argv[1] ? realpathSync(process.argv[1]) : '';
if (invoked === realpathSync(fileURLToPath(import.meta.url))) process.exit(runCensus(process.argv.slice(2)));
