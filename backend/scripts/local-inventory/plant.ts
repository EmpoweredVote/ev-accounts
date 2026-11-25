/**
 * plant.ts — G4: prove the checks can fail, by planting three known faults in an in-memory copy.
 *
 *   npx tsx scripts/local-inventory/plant.ts --file <abs> --roster <abs> --known <abs> --topics <abs> --store <abs store dir> [--with <abs full.json>]
 *
 * Run it on full.json, and again on deep.json when one exists (G1-G4 apply to both files), passing
 * `--with <full.json>` so the known comparison can find known votes the deep file does not hold. The split
 * known vote must be in the file being planted, or the swap cannot be planted and G4 fails.
 *
 * Faults, one at a time:
 *   tally       — the tally gains a Yes the members do not hold          (meant for the tally check)
 *   off-roster  — a member who never sat is added, tally kept in step    (meant for the roster check)
 *   swap-known  — two members' votes on the split known vote are swapped (meant for the known comparison)
 *
 * Each fault is planted on an item the known file does not name when there is one, so only its own check can
 * fire. When the only item with a plain-tally roll call is a known vote (a small deep file), it is planted there,
 * and the known comparison fires too: such a fault counts as caught when ANY gate catches it. Otherwise a fault
 * counts as caught only when the errors it produces are ALL of the intended class, and there is at least one.
 * Each result names the gate(s) that caught it (`caught_by`), and TRUST.md prints them. A deep file with no roll
 * call at all is not planted: "G4 not applicable on deep: no roll call", and the full file carries the gate. Each fault's marker is the planted change itself (the new tally string, the planted name,
 * the swapped member-and-vote), never the item id, and it must occur more often in the copy than in the
 * original. Planting is in memory only; no planted file is ever written. `runFaults(..., { skip })`
 * drops one class of error first: the matching fault must then go uncaught (the watched-failing control).
 * Pure apart from the CLI: no db.js import, no network.
 */
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkArgs } from './cliFlags.js';
import { compareKnownVotes, KnownVotesSchema, type KnownVotes } from './known.js';
import { RosterFileSchema, type RosterFile } from './roster.js';
import { InventoryFileSchema, validateInventory, type InventoryFile, type InventoryItem, type StoreReader } from './schema.js';
import { storeReader } from './store.js';

export type Fault = 'tally' | 'off-roster' | 'swap-known';
export type CheckClass = 'tally' | 'roster' | 'known';
export const FAULTS: Fault[] = ['tally', 'off-roster', 'swap-known'];
const INTENDED: Record<Fault, CheckClass> = { tally: 'tally', 'off-roster': 'roster', 'swap-known': 'known' };
const PLAIN_TALLY = /^\s*(\d+)\s*-\s*(\d+)\s*$/;
const PLANTED_NAME = 'Zz Planted Fault';

export interface PlantContext {
  roster: RosterFile;
  known: KnownVotes;
  /** The city's source store: strict validation reads every record's saved text. */
  readStore: StoreReader;
  /** Other files of the city (full.json, when planting deep.json): read by the known comparison only, after the planted file. */
  companions?: InventoryFile[];
}

function plainNamed(file: InventoryFile): InventoryItem[] {
  return file.items.filter((it) => it.record_type === 'ACTION_ITEM_NAMED' && it.members.length > 0 && PLAIN_TALLY.test(it.tally ?? ''));
}

/** Does the file hold a roll call (an item that lists members)? A deep file without one is not planted. */
export function hasRollCall(file: InventoryFile): boolean {
  return file.items.some((it) => it.members.length > 0);
}

export const NOT_APPLICABLE_DEEP = 'G4 not applicable on deep: no roll call';

/** The gate behind each check class, as TRUST.md prints it. */
const GATE_OF: Record<CheckClass | 'other', string> = { tally: 'G1 tally check', roster: 'G1 roster check', known: 'G3 known comparison', other: 'G1 (another rule)' };

export function plant(file: InventoryFile, fault: Fault, ctx: PlantContext): { file: InventoryFile; marker: string; onKnown: boolean } {
  const copy = structuredClone(file);
  if (fault === 'swap-known') {
    const splits = ctx.known.votes.filter((v) => v.members.some((m) => m.vote === 'no') && v.members.some((m) => m.vote === 'yes'));
    // The first split known vote this file holds: with a deep file, each file needs one of its own.
    const k = splits.find((v) => copy.items.some((i) => i.id === v.item_id)) ?? splits[0];
    const it = k && copy.items.find((i) => i.id === k.item_id);
    const yes = it?.members.find((m) => m.vote === 'yes');
    const no = it?.members.find((m) => m.vote === 'no');
    if (!k) throw new Error('no split known vote to swap');
    if (!it) throw new Error(`the split known vote ${k.item_id} is not in this ${file.pass} file, so it cannot be swapped there`);
    if (!yes || !no) throw new Error('no split known vote in the file to swap');
    yes.vote = 'no';
    no.vote = 'yes';
    return { file: copy, marker: JSON.stringify(yes), onKnown: true };
  }
  const candidates = plainNamed(copy);
  if (candidates.length === 0) throw new Error('no item with a plain tally to tamper');
  // Prefer an item the known file does not name, so the known comparison is not also tripped.
  const knownIds = new Set(ctx.known.votes.map((v) => v.item_id));
  const target = candidates.find((c) => !knownIds.has(c.id)) ?? candidates[0];
  const onKnown = knownIds.has(target.id);
  const m = PLAIN_TALLY.exec(target.tally ?? '')!;
  target.tally = `${Number(m[1]) + 1}-${m[2]}`;
  if (fault === 'off-roster') {
    const added = { name: PLANTED_NAME, vote: 'yes' as const };
    target.members.push(added);
    return { file: copy, marker: JSON.stringify(added), onKnown };
  }
  return { file: copy, marker: JSON.stringify({ tally: target.tally }).slice(1, -1), onKnown };
}

const occurrences = (hay: string, needle: string): number => (needle === '' ? 0 : hay.split(needle).length - 1);

/** The fault applied: the copy differs, and holds the marker more often than the original does. */
export function assertPlanted(original: InventoryFile, planted: InventoryFile, marker: string): void {
  const a = JSON.stringify(original);
  const b = JSON.stringify(planted);
  if (a === b) throw new Error('the planted file is identical to the original — the fault did not apply');
  if (!marker || occurrences(b, marker) <= occurrences(a, marker)) {
    throw new Error(`marker ${JSON.stringify(marker)} is not added by the planted file (${occurrences(a, marker)} in the original, ${occurrences(b, marker)} in the copy)`);
  }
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
  /** Planted on a known vote (no other item had a roll call): caught when any gate catches it. */
  on_known: boolean;
  /** The relaxed rule applied: planted on a known vote and not the swap, so any gate catching it counts. */
  any_gate: boolean;
  /** The gate(s) whose checks fired, e.g. "G1 roster check + G3 known comparison"; "none" when nothing fired. */
  caught_by: string;
}

export function runFaults(
  file: InventoryFile,
  ctx: PlantContext,
  topicKeys: string[],
  opts: { skip?: CheckClass } = {},
): { results: FaultResult[]; clean: boolean } {
  const check = (f: InventoryFile): (CheckClass | 'other')[] => {
    const classes: (CheckClass | 'other')[] = validateInventory(f, topicKeys, { roster: ctx.roster, strict: true, readStore: ctx.readStore }).errors.map(classifyError);
    for (const _ of compareKnownVotes([f, ...(ctx.companions ?? [])], ctx.known, ctx.roster, ctx.readStore).errors) classes.push('known');
    return classes.filter((c) => c !== opts.skip);
  };
  const cleanClasses = [
    ...validateInventory(file, topicKeys, { roster: ctx.roster, strict: true, readStore: ctx.readStore }).errors,
    ...compareKnownVotes([file, ...(ctx.companions ?? [])], ctx.known, ctx.roster, ctx.readStore).errors,
  ];
  const results = FAULTS.map((fault): FaultResult => {
    const { file: planted, marker, onKnown } = plant(file, fault, ctx);
    assertPlanted(file, planted, marker);
    const classes = check(planted);
    const intended = INTENDED[fault];
    const seen = [...new Set(classes)];
    // On a known vote the known comparison fires as well as the check meant for the fault: any gate counts.
    const anyGate = onKnown && fault !== 'swap-known';
    return {
      fault,
      caught: classes.length > 0 && (anyGate || classes.every((c) => c === intended)),
      fired: seen.length ? seen.join('+') : 'none',
      intended,
      errors: classes.length,
      on_known: onKnown,
      any_gate: anyGate,
      caught_by: seen.length ? seen.map((c) => GATE_OF[c]).join(' + ') : 'none',
    };
  });
  return { results, clean: cleanClasses.length === 0 };
}

function arg(argv: string[], name: string): string | undefined {
  const i = argv.indexOf(name);
  return i === -1 ? undefined : argv[i + 1];
}

export function main(argv: string[], log: (s: string) => void = console.log): number {
  const checked = checkArgs('local:plant', argv);
  const paths = ['--file', '--roster', '--known', '--topics', '--store'].map((n) => arg(argv, n));
  if (checked.errors.length > 0 || paths.some((p) => !p)) {
    console.error(`${checked.errors.join('; ')}`);
    console.error('usage: plant.ts --file <abs> --roster <abs> --known <abs> --topics <abs> --store <abs store dir> [--with <abs full.json>]');
    return 2;
  }
  const withPath = arg(argv, '--with');
  let companions: InventoryFile[] = [];
  let file: InventoryFile;
  let roster: RosterFile;
  let known: KnownVotes;
  let topics: string[];
  try {
    const read = (p?: string) => JSON.parse(readFileSync(p!, 'utf8')) as unknown;
    file = InventoryFileSchema.parse(read(paths[0]));
    roster = RosterFileSchema.parse(read(paths[1]));
    known = KnownVotesSchema.parse(read(paths[2]));
    const t = read(paths[3]);
    if (!Array.isArray(t) || t.length === 0 || !t.every((x) => typeof x === 'string')) throw new Error(`${paths[3]}: expected a non-empty JSON array of topic keys (strings)`);
    topics = t as string[];
    if (withPath) companions = [InventoryFileSchema.parse(read(withPath))];
  } catch (e) {
    console.error(`cannot read input: ${(e as Error).message}`);
    return 2;
  }
  if (file.pass === 'deep' && !hasRollCall(file)) {
    log(NOT_APPLICABLE_DEEP);
    return 0;
  }
  let out: ReturnType<typeof runFaults>;
  try {
    out = runFaults(file, { roster, known, readStore: storeReader(paths[4]!), companions }, topics);
  } catch (e) {
    console.error(`cannot plant: ${(e as Error).message}`);
    return 2;
  }
  for (const r of out.results) {
    log(`${r.fault}: ${r.caught ? 'caught' : 'NOT caught'} by ${r.caught_by} — fired ${r.fired}, intended ${r.intended}${r.any_gate ? ' (planted on a known vote: any gate counts)' : ''} (${r.errors} error(s) examined)`);
  }
  const n = out.results.filter((r) => r.caught).length;
  const pass = n === 3 && out.clean;
  log(pass ? 'G4 PASS — 3 of 3 caught by the check named; clean file passes' : `G4 FAIL — ${n} of 3 caught by the check named; clean file ${out.clean ? 'passes' : 'fails'}`);
  return pass ? 0 : 1;
}

const invoked = process.argv[1] ? realpathSync(process.argv[1]) : '';
if (invoked === realpathSync(fileURLToPath(import.meta.url))) process.exit(main(process.argv.slice(2)));
