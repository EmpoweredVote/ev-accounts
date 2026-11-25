/**
 * trust.ts — the per-city trust file: gather G1-G8 from the files in a city folder, hash the inputs,
 * write trust.json and TRUST.md, and later say whether that trust has gone stale.
 *
 *   npx tsx scripts/local-inventory/trust.ts write --city <abs dir> --topics <abs topics.json> --codebook-version <v> [--rulings a,b] [--date YYYY-MM-DD]
 *   npx tsx scripts/local-inventory/trust.ts --check --city <abs dir>
 *
 * Every gate calls the module that owns its logic (schema, roster, known, plant, sample, agreement); this
 * file only reads the files, hands them over and records the count each gate examined. A missing or
 * malformed input fails the gates that need it, naming the file; gather never throws. trust.json keeps
 * the shape census.ts reads: `trusted` and `hashes` (path relative to the city folder -> SHA-256 hex).
 * confirmations.json is never hashed. Dates come from the caller, never from the clock here.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { agreement, DrawSchema, SecondTagsSchema } from './agreement.js';
import { compareKnownVotes, KnownVotesSchema } from './known.js';
import { runFaults } from './plant.js';
import { validateRoster, type RosterFile } from './roster.js';
import { drawHidden, PreregSchema, pickHandReadMeetings, preregHash, type Prereg } from './sample.js';
import { InventoryFileSchema, validateInventory, type InventoryFile, type InventoryItem } from './schema.js';

export type GateId = 'G1' | 'G2' | 'G3' | 'G4' | 'G5' | 'G6' | 'G7' | 'G8';
export interface GateResult {
  gate: GateId;
  pass: boolean;
  examined: number;
  mark: string;
  detail: string;
  date: string;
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
}

export const LIMITS = ['Two names swapped on a vote that is not a known vote are caught only by the hand-read meetings.'];
const GATES: GateId[] = ['G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8'];
/** Every file a result can rest on. Those that exist are hashed. confirmations.json is deliberately absent. */
export const HASHED_FILES = [
  'full.json', 'deep.json', 'roster.json', 'known-votes.json', 'prereg.json', 'prereg.sha256', 'draw/draw.json',
  'second-reader/pass1.json', 'second-reader/pass2.json', 'second-reader/agreement.md', 'second-reader/resolved.json',
  'hand-read.json', 'hidden.json', 'calendar.json',
];

export const sha256File = (path: string): string => createHash('sha256').update(readFileSync(path)).digest('hex');

const HandReadSchema = z.object({
  meetings: z.array(z.object({
    date: z.string(),
    pick: z.enum(['seeded', 'most_no']),
    minutes_url: z.string(),
    store_path: z.string(),
    minuted_items: z.array(z.object({ label: z.string(), item_id: z.string().nullable(), vote_matches: z.boolean() })),
  })),
});
const CalendarSchema = z.object({
  source_url: z.string(),
  store_path: z.string(),
  meetings: z.array(z.object({ date: z.string(), in_file: z.boolean(), gap_reason: z.string().optional() })),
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
function get<T>(s: Slot<T>): T {
  if (s.err !== undefined) throw new InputError(`${s.rel}: ${s.err}`);
  return s.v as T;
}
const getOptional = <T>(s: Slot<T>): T | null => (s.absent ? null : get(s));

function summarise(errors: string[]): string {
  return errors.slice(0, 3).join(' | ') + (errors.length > 3 ? ` (+${errors.length - 3} more)` : '');
}

/** Run one gate. fn returns the count examined and any errors; an InputError becomes a failure naming the file. */
function gate(id: GateId, mark: string, date: string, fn: () => { examined: number; errors: string[]; ok: string }): GateResult {
  try {
    const { examined, errors, ok } = fn();
    if (errors.length > 0) return { gate: id, pass: false, examined, mark, detail: summarise(errors), date };
    if (examined === 0) return { gate: id, pass: false, examined, mark, detail: 'examined nothing', date };
    return { gate: id, pass: true, examined, mark, detail: ok, date };
  } catch (e) {
    return { gate: id, pass: false, examined: 0, mark, detail: e instanceof InputError ? e.message : `unexpected: ${(e as Error).message}`, date };
  }
}

/** The roster as the checks use it: shape only, so a roster row missing a source fails G2 alone, not G1. */
function looseRoster(s: Slot<unknown>): RosterFile {
  const raw = get(s) as { members?: unknown } | null;
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.members)) throw new InputError(`${s.rel}: has no members list`);
  return raw as RosterFile;
}

export function gather(cityDir: string, topicKeys: string[], date: string): GateResult[] {
  const fullRaw = slot(cityDir, 'full.json');
  const deepRaw = slot(cityDir, 'deep.json');
  const full = parsed(fullRaw, InventoryFileSchema);
  const deep = parsed(deepRaw, InventoryFileSchema);
  const rosterRaw = slot(cityDir, 'roster.json');
  const known = parsed(slot(cityDir, 'known-votes.json'), KnownVotesSchema);
  const preregText = slot(cityDir, 'prereg.json', 'text');
  const prereg = parsed(slot(cityDir, 'prereg.json'), PreregSchema);
  const shaText = slot(cityDir, 'prereg.sha256', 'text');
  const draw = parsed(slot(cityDir, 'draw/draw.json'), DrawSchema);
  const pass1 = parsed(slot(cityDir, 'second-reader/pass1.json'), SecondTagsSchema);
  const pass2 = parsed(slot(cityDir, 'second-reader/pass2.json'), SecondTagsSchema);
  const resolved = parsed(slot(cityDir, 'second-reader/resolved.json'), z.array(z.string()));
  const hand = parsed(slot(cityDir, 'hand-read.json'), HandReadSchema);
  const calendar = parsed(slot(cityDir, 'calendar.json'), CalendarSchema);
  const hidden = parsed(slot(cityDir, 'hidden.json'), HiddenSchema);
  const files = (): InventoryFile[] => [get(full), ...[getOptional(deep)].filter((f): f is InventoryFile => f !== null)];
  const merged = (): Map<string, InventoryItem> => new Map(files().flatMap((f) => f.items.map((it) => [it.id, it] as const)));

  /** The prereg must belong to its hash file, and the draw to the prereg. Returns the problem, or null. */
  const preregProblem = (): string | null => {
    get(prereg);
    const hash = preregHash(get(preregText) as string);
    if (get(shaText).toString().trim() !== hash) return 'prereg.sha256 does not match the bytes of prereg.json';
    if (get(draw).prereg_sha256 !== hash) return 'draw/draw.json does not belong to this pre-registration (its prereg_sha256 differs)';
    return null;
  };

  return [
    gate('G1', '0 errors', date, () => {
      const roster = looseRoster(rosterRaw);
      const errors: string[] = [];
      let examined = 0;
      for (const s of [fullRaw, deepRaw]) {
        if (s.absent && s === deepRaw) continue;
        const raw = get(s) as { items?: unknown[] } | null;
        errors.push(...validateInventory(raw, topicKeys, { roster, strict: true }).errors.map((e) => `${s.rel}: ${e}`));
        examined += Array.isArray(raw?.items) ? raw.items.length : 0;
      }
      return { examined, errors, ok: `${examined} items pass the strict rules` };
    }),
    gate('G2', 'every date sourced; 0 voters off-roster', date, () => {
      const raw = get(rosterRaw);
      const errors = [...validateRoster(raw).errors];
      const members = looseRoster(rosterRaw).members;
      members.forEach((m, i) => {
        if (!m?.source_url?.trim()) errors.push(`roster member ${i} (${m?.name}): source_url is empty`);
        if (!m?.store_path?.trim()) errors.push(`roster member ${i} (${m?.name}): store_path is empty`);
      });
      return { examined: members.length, errors, ok: `${members.length} roster rows, each dated and sourced` };
    }),
    gate('G3', '2 of 2, 1 split', date, () => {
      const r = compareKnownVotes(files(), get(known));
      return { examined: r.examined, errors: r.errors, ok: `${r.examined} known votes match name for name (${r.split} split)` };
    }),
    gate('G4', '3 of 3 caught, each by the check named', date, () => {
      const r = runFaults(get(full), { roster: looseRoster(rosterRaw), known: get(known) }, topicKeys);
      const errors = r.results.filter((x) => !x.caught).map((x) => `${x.fault} fired ${x.fired}, intended ${x.intended}`);
      if (!r.clean) errors.push('the clean file does not pass the checks');
      return { examined: r.results.length, errors, ok: `${r.results.length} of ${r.results.length} planted faults caught by the check named; clean file passes` };
    }),
    gate('G5', '(a) all meetings accounted for; (b) 0 misses; (c) own items confirmed', date, () => {
      const f = get(full);
      const errors: string[] = [];
      const dates = new Set(f.items.map((it) => it.date));
      const cal = get(calendar).meetings;
      for (const m of cal) {
        if (m.in_file !== dates.has(m.date)) errors.push(`(a) calendar.json ${m.date}: says in_file ${m.in_file}, but full.json ${dates.has(m.date) ? 'has' : 'has no'} items that day`);
        else if (!m.in_file && !m.gap_reason?.trim()) errors.push(`(a) calendar.json ${m.date}: not in the file and no gap_reason`);
      }
      const want = pickHandReadMeetings(f, get(prereg));
      const meetings = get(hand).meetings;
      const ids = new Set(f.items.map((it) => it.id));
      let minuted = 0;
      for (const pick of ['seeded', 'most_no'] as const) {
        const mt = meetings.find((x) => x.pick === pick);
        if (!mt) errors.push(`(b) hand-read.json: no "${pick}" meeting`);
        else if (mt.date !== want[pick]) errors.push(`(b) hand-read.json: the ${pick} meeting is ${mt.date}, but the pre-registered pick is ${want[pick]}`);
      }
      for (const mt of meetings) {
        for (const mi of mt.minuted_items) {
          minuted++;
          if (!mi.item_id || !ids.has(mi.item_id)) errors.push(`(b) hand-read.json ${mt.date} "${mi.label}": item_id ${mi.item_id ?? '(none)'} is not in full.json`);
          else if (!mi.vote_matches) errors.push(`(b) hand-read.json ${mt.date} "${mi.label}": the vote does not match`);
        }
      }
      return { examined: cal.length + minuted, errors, ok: `(a) ${cal.length} calendar meetings accounted for; (b) ${minuted} minuted items match, picks as pre-registered; (c) own-item confirmation checked in G1` };
    }),
    gate('G6', 'every on-topic item resolved', date, () => {
      const onTopic = [...merged().values()].filter((it) => it.topic_key !== 'none');
      const errors = onTopic
        .filter((it) => !(it.status === 'record' || (it.status === 'lead' && /text not read:/.test(it.notes))))
        .map((it) => `${it.id}: on a topic but neither a record nor a lead with "text not read:" in its notes`);
      return { examined: onTopic.length, errors, ok: `${onTopic.length} on-topic items are records or leads with a reason` };
    }),
    gate('G7', 'at most 1 of 30 on a topic', date, () => {
      const bad = preregProblem();
      if (bad) return { examined: 0, errors: [bad], ok: '' };
      const want = drawHidden(get(full), get(prereg));
      const have = get(hidden).results.map((r) => r.item_id);
      const errors: string[] = [];
      if ([...want].sort().join('\n') !== [...have].sort().join('\n')) errors.push(`hidden.json covers ${have.length} ids; the draw is ${want.length} and the ids must be exactly those`);
      const on = get(hidden).results.filter((r) => r.on_topic).length;
      if (on > 1) errors.push(`${on} of ${have.length} hidden items are on a topic (at most 1 allowed)`);
      return { examined: have.length, errors, ok: `${have.length} hidden items read, ${on} on a topic` };
    }),
    gate('G8', '95% / 90% / 90%', date, () => {
      const bad = preregProblem();
      if (bad) return { examined: 0, errors: [bad], ok: '' };
      const r = agreement([...merged().values()], get(draw), get(pass1), get(pass2), getOptional(resolved) ?? []);
      const examined = r.figures.reduce((n, x) => n + x.of, 0);
      const ruled = new Set(getOptional(resolved) ?? []);
      const errors = r.ok ? [] : r.figures.filter((x) => x.verdict !== 'pass').map((x) => `${x.name}: ${x.agree} of ${x.of} (${x.verdict}); unruled disagreements ${r.disagreements.filter((d) => d.figure === x.name && !ruled.has(d.id)).length}`);
      return { examined, errors, ok: r.figures.map((x) => `${x.name} ${x.agree} of ${x.of} (${x.verdict})`).join('; ') };
    }),
  ];
}

export function writeTrust(cityDir: string, results: GateResult[], meta: { codebook_version: string; rulings: string[]; date: string }): TrustFile {
  const trusted = GATES.every((g) => results.some((r) => r.gate === g && r.pass));
  const hashes: Record<string, string> = {};
  for (const rel of HASHED_FILES) if (existsSync(join(cityDir, rel))) hashes[rel] = sha256File(join(cityDir, rel));
  const t: TrustFile = { trusted, gates: results, hashes, codebook_version: meta.codebook_version, rulings: meta.rulings, written_at: meta.date, limits: LIMITS };
  writeFileSync(join(cityDir, 'trust.json'), JSON.stringify(t, null, 2) + '\n');
  const cell = (s: string) => s.replace(/\|/g, '/').replace(/\n/g, ' ');
  const md = [
    `# Trust: ${trusted ? 'TRUSTED' : 'NOT TRUSTED'}`, '',
    `Codebook ${meta.codebook_version}. Rulings: ${meta.rulings.join(', ') || 'none'}. Written ${meta.date}.`, '',
    '| gate | mark | examined | result | detail |', '|---|---|---|---|---|',
    ...results.map((r) => `| ${r.gate} | ${cell(r.mark)} | ${r.examined} | ${r.pass ? 'pass' : 'FAIL'} | ${cell(r.detail)} |`),
    '', '## Hashes (SHA-256)', '', ...Object.entries(hashes).map(([k, v]) => `- ${k}: ${v}`),
    '', '## Limits', '', ...LIMITS.map((l) => `- ${l}`), '',
  ];
  writeFileSync(join(cityDir, 'TRUST.md'), md.join('\n'));
  return t;
}

/** Re-hash every file trust.json names. A changed or missing file is stale. No readable trust.json: untrusted. */
export function checkTrust(cityDir: string): { trusted: boolean; stale: string[] } {
  const p = join(cityDir, 'trust.json');
  let t: Partial<TrustFile>;
  try {
    t = JSON.parse(readFileSync(p, 'utf8')) as Partial<TrustFile>;
  } catch {
    return { trusted: false, stale: ['trust.json'] };
  }
  const stale = Object.entries(t.hashes ?? {})
    .filter(([rel, h]) => {
      try {
        return sha256File(join(cityDir, rel)) !== h;
      } catch {
        return true;
      }
    })
    .map(([rel]) => rel);
  return { trusted: t.trusted === true, stale: stale.sort() };
}

function flag(argv: string[], name: string): string | undefined {
  const i = argv.indexOf(name);
  return i === -1 || !argv[i + 1] || argv[i + 1].startsWith('--') ? undefined : argv[i + 1];
}

/** The CLI body. 0 trusted/fresh, 1 not, 2 bad usage. */
export function main(argv: string[], log: (s: string) => void = console.log, today: () => string = () => new Date().toISOString().slice(0, 10)): number {
  const city = flag(argv, '--city');
  if (argv.includes('--check')) {
    if (!city) { console.error('usage: trust.ts --check --city <abs dir>'); return 2; }
    const r = checkTrust(city);
    for (const s of r.stale) log(`STALE ${s}`);
    log(r.trusted && r.stale.length === 0 ? 'TRUSTED and fresh' : r.trusted ? 'trusted, but stale' : 'NOT TRUSTED');
    return r.trusted && r.stale.length === 0 ? 0 : 1;
  }
  const topicsPath = flag(argv, '--topics');
  const version = flag(argv, '--codebook-version');
  if (argv[0] !== 'write' || !city || !topicsPath || !version) {
    console.error('usage: trust.ts write --city <abs dir> --topics <abs topics.json> --codebook-version <v> [--rulings a,b] [--date YYYY-MM-DD]');
    return 2;
  }
  let topics: string[];
  try {
    topics = (JSON.parse(readFileSync(topicsPath, 'utf8')) as unknown[]).map((x) => (typeof x === 'string' ? x : String((x as { key: string }).key)));
  } catch (e) {
    console.error(`cannot read topics: ${(e as Error).message}`);
    return 2;
  }
  const date = flag(argv, '--date') ?? today();
  const results = gather(city, topics, date);
  for (const r of results) log(`${r.gate} ${r.pass ? 'PASS' : 'FAIL'} — examined ${r.examined} — ${r.detail}`);
  const t = writeTrust(city, results, { codebook_version: version, rulings: (flag(argv, '--rulings') ?? '').split(',').filter(Boolean), date });
  log(t.trusted ? 'TRUSTED' : 'NOT TRUSTED');
  return t.trusted ? 0 : 1;
}

const invoked = process.argv[1] ? realpathSync(process.argv[1]) : '';
if (invoked === realpathSync(fileURLToPath(import.meta.url))) process.exit(main(process.argv.slice(2)));
