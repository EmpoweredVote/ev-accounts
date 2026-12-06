/**
 * census.ts — the census a later research stage (Stage 0) uses, built only from trusted cities.
 *
 *   npx tsx scripts/local-inventory/census.ts --topic <key> --city <abs dir>... --duties <abs json> --topics <abs topics.json> --codebook <abs tagging codebook> --out <abs dir>
 *
 * A city directory holds full.json, roster.json, optionally deep.json and confirmations.json, and trust.json.
 * Every printed name is turned into a roster person by roster.ts resolveMember; a name it cannot resolve, a
 * missing roster, or any confirmation that disagrees with the inventory withdraws the whole city.
 * Reads the trusted cities' `record` items on one topic and writes:
 *   gates.tsv    one row per on-topic record, with the gate (LR1, LR4) that applies to it;
 *   records.tsv  one row per member who voted yes or no on an ungated `policy` record (LR2), with the city
 *                scope, the roster name and seat, and under_10pct_no (under 10% No among Yes+No; reported only, LR1 confirmed 2026-12-06);
 *   patterns.tsv per-member patterns from `project` records (LR3), confirmed ones only.
 * A city that is not trusted, or whose files changed since they were trusted, is refused and adds nothing.
 * Spec: docs/superpowers/specs/2026-11-24-local-inventory-gates-design.md ("How Stage L feeds Stages 0-5").
 *
 * Trust is judged by trust.ts's checkTrust (one staleness implementation); readTrust only delegates.
 * --topics is the topic list the cities were trusted against: a city whose trust.json records a different
 * list (or none) is refused, because G1 and G6 were judged against the old one.
 */
import { existsSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gateForVote } from '../lib/gatePrescreen.js';
import type { Vote } from '../lib/sourceStore.js';
import { InventoryFileSchema, type InventoryFile, type InventoryItem } from './schema.js';
import { ConfirmationsSchema, confirmedVotes, type Confirmations } from './confirm.js';
import { checkTrust, readCodebook, readTopics } from './trust.js';
import { checkArgs } from './cliFlags.js';
import { patterns as rollupPatterns, type Pattern } from './rollup.js';
import { RosterFileSchema, resolveMember, type RosterFile } from './roster.js';
import type { Codebook } from './codebook.js';

export type { TrustFile } from './trust.js';

export interface CityTrust {
  trusted: boolean;
  stale: string[];
  problems?: string[];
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
  /** The city's scope ("place:<7 digits>"): two cities can share a name. */
  scope: string;
  date: string;
  /** The roster name, never the printed spelling. */
  member: string;
  seat: string;
  vote: 'yes' | 'no';
  /** True when the vote had under 10% No among Yes+No (reported only: LR1 was confirmed 2026-12-06, so it holds nothing back). */
  under_10pct_no: boolean;
}

export interface CensusInput {
  topic: string;
  cities: { dir: string; full: InventoryFile; deep: InventoryFile | null; conf: Confirmations | null; trust: CityTrust; roster: RosterFile | null }[];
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

const readOrNull = (dir: string) => (rel: string): Buffer | null => {
  const p = join(dir, rel);
  return existsSync(p) ? readFileSync(p) : null;
};

/**
 * Judge trust with trust.ts's checkTrust, the one staleness check, on the bytes `read` returns.
 * A trust.json that exists but cannot be parsed is an input error.
 */
function trustFrom(cityDir: string, topicsPath: string, codebook: Codebook, read: (rel: string) => Buffer | null): CityTrust {
  const raw = read('trust.json');
  if (raw !== null) {
    try {
      JSON.parse(raw.toString('utf8'));
    } catch (e) {
      throw new InputError(`${join(cityDir, 'trust.json')}: ${(e as Error).message.split('\n')[0]}`);
    }
  }
  const r = checkTrust(cityDir, topicsPath, codebook, read);
  return { trusted: r.trusted, stale: r.stale, problems: r.problems };
}

/** A city is usable only when this says trusted with nothing stale and no problems. */
export function readTrust(cityDir: string, topicsPath: string, codebook: Codebook): CityTrust {
  return trustFrom(cityDir, topicsPath, codebook, readOrNull(cityDir));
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
  const cityRosters: RosterFile[] = [];
  let conf = null as Confirmations | null;

  for (const c of input.cities) {
    const name = c.full.city.name;
    if (c.trust.trusted !== true) {
      const why = [...(c.trust.problems ?? []), ...(c.trust.stale.length > 0 ? [`stale: ${c.trust.stale.join(', ')}`] : [])];
      refused.push({ city: name, reason: `not trusted: ${why.length > 0 ? why.join('; ') : 'no passing trust file'}` });
      continue;
    }
    if ((c.trust.problems ?? []).length > 0) { refused.push({ city: name, reason: `not trusted: ${c.trust.problems!.join('; ')}` }); continue; }
    if (c.trust.stale.length > 0) { refused.push({ city: name, reason: `stale: ${c.trust.stale.join(', ')} changed since it was trusted` }); continue; }

    if (!c.roster) { refused.push({ city: name, reason: 'no roster: roster.json is missing or invalid, so no name can be resolved to a person' }); continue; }
    const roster = c.roster;
    const items = mergedItems(c.full, c.deep);
    // A confirmation that disagrees with the inventory withdraws the whole city (ruling 6).
    const mismatches = items.flatMap((it) => confirmedVotes(it, c.conf, roster).mismatch);
    if (mismatches.length > 0) { refused.push({ city: name, reason: `confirmation mismatch: ${mismatches.join('; ')}` }); continue; }
    // Every voter on an item the census reads must be a roster person (ruling 2).
    const unresolved: string[] = [];
    for (const it of items) {
      if (it.status !== 'record' || it.topic_key !== input.topic) continue;
      for (const m of it.members) {
        const r = resolveMember(roster, m.name, it.date);
        if ('error' in r) unresolved.push(`${it.id}: ${r.error}`);
      }
    }
    if (unresolved.length > 0) { refused.push({ city: name, reason: `name not resolved on the roster: ${unresolved.join('; ')}` }); continue; }
    cityRosters.push(roster);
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
      const cv = confirmedVotes(it, c.conf, roster);
      let gate = cv.confirmed ? '' : 'unconfirmed-roll-call';
      if (gate === '') gate = gateForVote(asVote(it, kind), { ownMotion, higherLawDuty: duty, multiSubject: false, localBody: true }) ?? '';
      const notes: string[] = [];
      if (it.item_kind === 'step') notes.push('step — never a record');
      else if (it.item_kind === 'statement') notes.push('statement — sponsors only (LR5)');
      if (it.record_type !== 'ACTION_ITEM_NAMED') notes.push('no named roll call — not a record');
      if (notes.length === 0) notes.push('single-subject not yet judged');
      if (gate === 'consent' && kind === 'action-item' && !ownMotion) notes.push("not confirmed as the council's own item");
      const note = notes.join('; ');
      gates.push({
        instrument_id: it.id, vote_date: it.date, body: it.body, motion: it.title, kind,
        yes: count(it, 'yes'), no: count(it, 'no'), absent: count(it, 'absent'), body_size: it.members.length,
        own_motion: ownMotion, higher_law_duty: duty, multi_subject: false, gate, note,
      });
      if (gate === '' && it.item_kind === 'policy' && it.record_type === 'ACTION_ITEM_NAMED') {
        const yes = count(it, 'yes');
        const no = count(it, 'no');
        const under = yes + no > 0 && no / (yes + no) < 0.1;
        for (const m of it.members) {
          if (m.vote !== 'yes' && m.vote !== 'no') continue;
          const r = resolveMember(roster, m.name, it.date);
          if ('error' in r) continue; // unreachable: unresolved names refused the city above
          records.push({ item_id: it.id, scope: c.full.city.scope, date: it.date, member: r.member.name, seat: r.member.seat, vote: m.vote, under_10pct_no: under });
        }
      }
    }
  }

  const patterns = rollupPatterns(trustedFiles, conf, cityRosters).filter((p) => p.topic_key === input.topic && !p.provisional);
  return { refused, gates, records, patterns };
}

// ---------- CLI ----------

const GATE_COLUMNS: (keyof GateRow)[] = ['instrument_id', 'vote_date', 'body', 'motion', 'kind', 'yes', 'no', 'absent', 'body_size', 'own_motion', 'higher_law_duty', 'multi_subject', 'gate', 'note'];
const RECORD_COLUMNS: (keyof CensusRecord)[] = ['item_id', 'scope', 'date', 'member', 'seat', 'vote', 'under_10pct_no'];
const PATTERN_COLUMNS: (keyof Pattern)[] = ['scope', 'topic_key', 'member', 'seat', 'yes', 'no', 'cast'];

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
  const usage = 'usage: census.ts --topic <key> --city <abs dir>... --duties <abs json> --topics <abs topics.json> --codebook <abs tagging codebook> --out <abs dir>';
  const checked = checkArgs('local:census', args);
  if (checked.errors.length > 0) {
    console.error(`${checked.errors.join('; ')}\n${usage}`);
    return 2;
  }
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
  const topicsPath = take('--topics');
  const codebookPath = take('--codebook');
  const out = take('--out');
  if (!topic || !dutiesPath || !topicsPath || !codebookPath || !out || dirs.length === 0 || argv.length > 0) {
    console.error(usage);
    return 2;
  }
  let topicKeys: string[];
  let codebook: Codebook;
  try {
    topicKeys = readTopics(topicsPath);
    codebook = readCodebook(codebookPath);
  } catch (e) {
    throw new InputError((e as Error).message.split('\n')[0]);
  }
  if (!topicKeys.includes(topic)) throw new InputError(`--topic ${topic} is not in ${topicsPath} (${topicKeys.length} topic(s) listed)`);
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
    let full: InventoryFile, deep: InventoryFile | null, conf: Confirmations | null, roster: RosterFile | null;
    try {
      const fullBytes = read('full.json');
      if (fullBytes === null) throw new Error('full.json is missing');
      full = InventoryFileSchema.parse(JSON.parse(fullBytes.toString('utf8')));
      const deepBytes = read('deep.json');
      deep = deepBytes ? InventoryFileSchema.parse(JSON.parse(deepBytes.toString('utf8'))) : null;
      const confBytes = read('confirmations.json');
      conf = confBytes ? ConfirmationsSchema.parse(JSON.parse(confBytes.toString('utf8'))) : null;
      const rosterBytes = read('roster.json');
      if (rosterBytes === null) throw new Error('roster.json is missing');
      roster = RosterFileSchema.parse(JSON.parse(rosterBytes.toString('utf8')));
    } catch (e) {
      refused.push({ city: dir, reason: `files could not be read: ${(e as Error).message.split('\n')[0]}` });
      continue;
    }
    cities.push({ dir, full, deep, conf, roster, trust: trustFrom(dir, topicsPath, codebook, read) });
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
