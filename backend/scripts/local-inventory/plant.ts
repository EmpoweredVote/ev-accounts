/**
 * plant.ts — G4: prove the checks can fail, by planting three known faults in an in-memory copy.
 *
 *   npx tsx scripts/local-inventory/plant.ts --file <abs> --roster <abs> --known <abs> --topics <abs>
 *
 * Faults, one at a time:
 *   tally       — the tally gains a Yes the members do not hold          (meant for the tally check)
 *   off-roster  — a member who never sat is added, tally kept in step    (meant for the roster check)
 *   swap-known  — two members' votes on the split known vote are swapped (meant for the known comparison)
 *
 * A fault counts as caught only when the errors it produces are ALL of the intended class, and there is
 * at least one. Planting is in memory only; no planted file is ever written. `runFaults(..., { skip })`
 * drops one class of error first: the matching fault must then go uncaught (the watched-failing control).
 * Pure apart from the CLI: no db.js import, no network.
 */
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { compareKnownVotes, KnownVotesSchema, type KnownVotes } from './known.js';
import { RosterFileSchema, type RosterFile } from './roster.js';
import { InventoryFileSchema, validateInventory, type InventoryFile, type InventoryItem } from './schema.js';

export type Fault = 'tally' | 'off-roster' | 'swap-known';
export type CheckClass = 'tally' | 'roster' | 'known';
export const FAULTS: Fault[] = ['tally', 'off-roster', 'swap-known'];
const INTENDED: Record<Fault, CheckClass> = { tally: 'tally', 'off-roster': 'roster', 'swap-known': 'known' };
const PLAIN_TALLY = /^\s*(\d+)\s*-\s*(\d+)\s*$/;
const PLANTED_NAME = 'Zz Planted Fault';

export interface PlantContext {
  roster: RosterFile;
  known: KnownVotes;
}

function plainNamed(file: InventoryFile): InventoryItem[] {
  return file.items.filter((it) => it.record_type === 'ACTION_ITEM_NAMED' && it.members.length > 0 && PLAIN_TALLY.test(it.tally ?? ''));
}

export function plant(file: InventoryFile, fault: Fault, ctx: PlantContext): { file: InventoryFile; marker: string } {
  const copy = structuredClone(file);
  if (fault === 'swap-known') {
    const k = ctx.known.votes.find((v) => v.members.some((m) => m.vote === 'no') && v.members.some((m) => m.vote === 'yes'));
    const it = k && copy.items.find((i) => i.id === k.item_id);
    const yes = it?.members.find((m) => m.vote === 'yes');
    const no = it?.members.find((m) => m.vote === 'no');
    if (!it || !yes || !no) throw new Error('no split known vote in the file to swap');
    yes.vote = 'no';
    no.vote = 'yes';
    return { file: copy, marker: it.id };
  }
  const candidates = plainNamed(copy);
  if (candidates.length === 0) throw new Error('no item with a plain tally to tamper');
  let target = candidates[0];
  if (fault === 'off-roster') {
    // Prefer an item the known file does not name, so the known comparison is not also tripped.
    const knownIds = new Set(ctx.known.votes.map((v) => v.item_id));
    target = candidates.find((c) => !knownIds.has(c.id)) ?? candidates[0];
  }
  const m = PLAIN_TALLY.exec(target.tally ?? '')!;
  target.tally = `${Number(m[1]) + 1}-${m[2]}`;
  if (fault === 'off-roster') {
    target.members.push({ name: PLANTED_NAME, vote: 'yes' });
    return { file: copy, marker: PLANTED_NAME };
  }
  return { file: copy, marker: target.id };
}

export function assertPlanted(original: InventoryFile, planted: InventoryFile, marker: string): void {
  const a = JSON.stringify(original);
  const b = JSON.stringify(planted);
  if (a === b) throw new Error('the planted file is identical to the original — the fault did not apply');
  if (!marker || !b.includes(marker)) throw new Error(`marker ${JSON.stringify(marker)} not found in the planted file`);
}

const TALLY_ERR = /does not match the members listed|derived votes need a plain tally/;
const ROSTER_ERR = /matches no seated member|seated members|has no usable name|missing from the roll call/;

export function classifyError(e: string): CheckClass | 'other' {
  if (TALLY_ERR.test(e)) return 'tally';
  if (ROSTER_ERR.test(e)) return 'roster';
  return 'other';
}

export interface FaultResult {
  fault: Fault;
  caught: boolean;
  fired: string;
  intended: CheckClass;
  /** How many errors the checks produced (after any skip). */
  errors: number;
}

export function runFaults(
  file: InventoryFile,
  ctx: PlantContext,
  topicKeys: string[],
  opts: { skip?: CheckClass } = {},
): { results: FaultResult[]; clean: boolean } {
  const check = (f: InventoryFile): (CheckClass | 'other')[] => {
    const classes: (CheckClass | 'other')[] = validateInventory(f, topicKeys, { roster: ctx.roster, strict: true }).errors.map(classifyError);
    for (const _ of compareKnownVotes([f], ctx.known).errors) classes.push('known');
    return classes.filter((c) => c !== opts.skip);
  };
  const cleanClasses = [
    ...validateInventory(file, topicKeys, { roster: ctx.roster, strict: true }).errors,
    ...compareKnownVotes([file], ctx.known).errors,
  ];
  const results = FAULTS.map((fault): FaultResult => {
    const { file: planted, marker } = plant(file, fault, ctx);
    assertPlanted(file, planted, marker);
    const classes = check(planted);
    const intended = INTENDED[fault];
    const seen = [...new Set(classes)];
    return {
      fault,
      caught: classes.length > 0 && classes.every((c) => c === intended),
      fired: seen.length ? seen.join('+') : 'none',
      intended,
      errors: classes.length,
    };
  });
  return { results, clean: cleanClasses.length === 0 };
}

function arg(argv: string[], name: string): string | undefined {
  const i = argv.indexOf(name);
  return i === -1 ? undefined : argv[i + 1];
}

export function main(argv: string[], log: (s: string) => void = console.log): number {
  const paths = ['--file', '--roster', '--known', '--topics'].map((n) => arg(argv, n));
  if (paths.some((p) => !p)) {
    console.error('usage: plant.ts --file <abs> --roster <abs> --known <abs> --topics <abs>');
    return 2;
  }
  let file: InventoryFile;
  let roster: RosterFile;
  let known: KnownVotes;
  let topics: string[];
  try {
    const read = (p?: string) => JSON.parse(readFileSync(p!, 'utf8')) as unknown;
    file = InventoryFileSchema.parse(read(paths[0]));
    roster = RosterFileSchema.parse(read(paths[1]));
    known = KnownVotesSchema.parse(read(paths[2]));
    const t = read(paths[3]) as unknown[];
    topics = t.map((x) => (typeof x === 'string' ? x : String((x as { key: string }).key)));
  } catch (e) {
    console.error(`cannot read input: ${(e as Error).message}`);
    return 2;
  }
  let out: ReturnType<typeof runFaults>;
  try {
    out = runFaults(file, { roster, known }, topics);
  } catch (e) {
    console.error(`cannot plant: ${(e as Error).message}`);
    return 2;
  }
  for (const r of out.results) {
    log(`${r.fault}: ${r.caught ? 'caught' : 'NOT caught'} — fired ${r.fired}, intended ${r.intended} (${r.errors} error(s) examined)`);
  }
  const n = out.results.filter((r) => r.caught).length;
  const pass = n === 3 && out.clean;
  log(pass ? 'G4 PASS — 3 of 3 caught by the check named; clean file passes' : `G4 FAIL — ${n} of 3 caught by the check named; clean file ${out.clean ? 'passes' : 'fails'}`);
  return pass ? 0 : 1;
}

const invoked = process.argv[1] ? realpathSync(process.argv[1]) : '';
if (invoked === realpathSync(fileURLToPath(import.meta.url))) process.exit(main(process.argv.slice(2)));
