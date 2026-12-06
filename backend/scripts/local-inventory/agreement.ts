/**
 * agreement.ts — second-reader agreement (gate G8), as three separate figures with fixed marks.
 *
 *   npx tsx scripts/local-inventory/agreement.ts --first <abs full> [--first <abs deep>] --draw <abs draw.json> \
 *     --pass1 <abs> --pass2 <abs> --hidden <abs hidden.json> [--resolved <abs>] [--hidden-rulings <abs>] \
 *     [--disagreements <abs md>] --out <abs md>
 *
 * Exit 0 = every figure passes (or is a small stratum whose every disagreement the owner has ruled), pass 2
 * read every hidden item, no row is TEXT NOT READ, every disagreement is recorded in disagreements.md, and
 * every resolved.json entry is a dated, signed ruling on a current disagreement; exit 1 = anything else.
 * The three figures are never blended: a strong one cannot cover a weak one.
 *
 *   resolved.json — `[{ id, ruling: "first-reader-stands", ruled_by, date }]`: the owner's rulings. A ruling
 *                   for the second reader is applied by correcting the first reader's tag and re-running; it
 *                   is then no disagreement and needs no entry.
 *   hidden items  — pass 2 reads the G7 items too. One pass 2 calls on a topic is a disagreement that blocks
 *                   until the owner rules it in hidden-rulings.json (`[{ id, ruling: "on-topic" |
 *                   "not-on-topic", ruled_by, date }]`). `on-topic` also needs hidden.json `on_topic: true`
 *                   for that id (so G7 counts it). resolved.json never settles a hidden call.
 *   disagreements.md — every disagreement under its own `### <id>` heading, with at least one line under it.
 *   TEXT NOT READ — a row whose subject starts so is missing, never agreement.
 *
 *   none_kept  — drawn none own-vote + consent items the first reader tagged "none"; pass 1 also said "none".
 *   same_topic — the `pass2_records` draw (60 on-topic records, drawn on their own: owner decision 2026-11-25);
 *                pass 2 gave the first reader's topic.
 *   same_kind  — those where the topics agreed; pass 2 gave the same item_kind.
 *
 * The marks equal the prereg literals (sample.ts) and are constants here on purpose: they are never tuned.
 * A rate is compared as integers (agree * 100 >= mark% * of), so float rounding cannot move a verdict.
 * A drawn id missing from the second reader's file throws: it is never counted as agreement.
 *
 * Pure apart from runAgreement/main. No db.js import, no network.
 */
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { checkArgs } from './cliFlags.js';
import { InventoryFileSchema, isRealDate, type InventoryItem } from './schema.js';
import { drawShapeProblem, type Draw } from './sample.js';

export const MARKS = { none_kept: 0.95, same_topic: 0.9, same_kind: 0.9 } as const;
/** A stratum smaller than this is ruled item by item, not by rate. Equals the prereg's small_stratum. */
export const SMALL_STRATUM = 20;

const KINDS = ['policy', 'project', 'step', 'statement'] as const;
export const SecondTagsSchema = z.record(
  z.string(),
  z.object({ subject: z.string(), topic_key: z.string().min(1), item_kind: z.enum(KINDS).optional() }),
);
export type SecondTags = z.infer<typeof SecondTagsSchema>;

export const ResolutionSchema = z.object({
  id: z.string().min(1),
  ruling: z.literal('first-reader-stands'),
  ruled_by: z.string(),
  date: z.string(),
});
export const ResolvedSchema = z.array(ResolutionSchema);
export type Resolution = z.infer<typeof ResolutionSchema>;

/**
 * second-reader/hidden-rulings.json: the owner's ruling on each hidden item a second reader called on a topic.
 * `on-topic` (upheld) also needs hidden.json to carry `on_topic: true` for that id, so G7 counts it;
 * `not-on-topic` is the first reader standing. A hidden call is settled by nothing else.
 */
export const HiddenRulingSchema = z.object({
  id: z.string().min(1),
  ruling: z.enum(['on-topic', 'not-on-topic']),
  ruled_by: z.string(),
  date: z.string(),
});
export const HiddenRulingsSchema = z.array(HiddenRulingSchema);
export type HiddenRuling = z.infer<typeof HiddenRulingSchema>;

export interface AgreementOptions {
  /** second-reader/resolved.json. */
  resolved?: Resolution[];
  /** The text of second-reader/disagreements.md, or null/undefined when it does not exist. */
  disagreementsMd?: string | null;
  /** hidden.json's readings: an `on-topic` hidden ruling needs `on_topic: true` here for its id. */
  hidden?: { item_id: string; on_topic: boolean }[];
  /** second-reader/hidden-rulings.json. */
  hiddenRulings?: HiddenRuling[];
}

/** A second-reader row the reader could not read: missing, never agreement. */
export const textNotRead = (t: { subject: string }): boolean => /^\s*TEXT NOT READ/i.test(t.subject);

/**
 * Is `id` recorded in the markdown: a heading line `### <id>` of its own, followed by at least one non-empty line
 * before the next heading? An id only mentioned in passing is not recorded.
 */
export function recordedUnderHeading(md: string, id: string): boolean {
  const lines = md.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim() !== `### ${id}`) continue;
    for (let j = i + 1; j < lines.length && !/^\s*#/.test(lines[j]); j++) if (lines[j].trim() !== '') return true;
  }
  return false;
}

export const DrawSchema = z.object({
  prereg_sha256: z.string(),
  second_reader: z.object({ on_topic: z.array(z.string()), none_own_vote: z.array(z.string()), consent: z.array(z.string()) }),
  pass2_records: z.array(z.string()),
  hidden: z.array(z.string()),
  hand_read: z.object({ seeded: z.string(), most_no: z.string() }),
});

export type Verdict = 'pass' | 'fail' | 'small — rule each disagreement' | 'not measured' | 'reported only';

export interface Figure {
  name: 'none_kept' | 'same_topic' | 'same_kind' | 'pass1_on_topic';
  agree: number;
  of: number;
  rate: number | null;
  mark: number;
  verdict: Verdict;
}

export interface Disagreement {
  id: string;
  figure: string;
  first: string;
  second: string;
}

export interface AgreementResult {
  figures: Figure[];
  reported: { pass1_on_topic: Figure; hidden_called_on_topic: string[]; hidden_missing: string[]; not_read: string[] };
  disagreements: Disagreement[];
  /** Every reason ok is false beyond a figure's verdict, each naming its ids. */
  problems: string[];
  ok: boolean;
}

function figure(name: Figure['name'], agree: number, of: number, mark: number): Figure {
  if (of === 0) return { name, agree, of, rate: null, mark, verdict: 'not measured' };
  const rate = agree / of;
  if (of < SMALL_STRATUM) return { name, agree, of, rate, mark, verdict: 'small — rule each disagreement' };
  // Integers only: agree/of >= mark  <=>  agree * 100 >= round(mark * 100) * of.
  const pass = agree * 100 >= Math.round(mark * 100) * of;
  return { name, agree, of, rate, mark, verdict: pass ? 'pass' : 'fail' };
}

function need(tags: SecondTags, id: string, which: string): SecondTags[string] {
  const t = tags[id];
  if (!t) throw new Error(`agreement: drawn id ${id} is missing from the ${which} file — it cannot be counted as agreement`);
  return t;
}

export function agreement(
  first: InventoryItem[],
  draw: Draw,
  pass1: SecondTags,
  pass2: SecondTags,
  opts: AgreementOptions = {},
): AgreementResult {
  const byId = new Map<string, InventoryItem>();
  for (const it of first) byId.set(it.id, it);
  const disagreements: Disagreement[] = [];
  const not_read: string[] = [];

  // Every drawn id must be in the first reader's set, or the denominators would shrink without a signal.
  const drawn = [...draw.second_reader.on_topic, ...draw.second_reader.none_own_vote, ...draw.second_reader.consent, ...draw.pass2_records, ...draw.hidden];
  const absent = [...new Set(drawn.filter((id) => !byId.has(id)))];
  if (absent.length > 0) {
    throw new Error(`agreement: ${absent.length} drawn id(s) are absent from the first-reader files: ${absent.join(', ')}`);
  }

  // none_kept (pass 1)
  const noneIds = [...draw.second_reader.none_own_vote, ...draw.second_reader.consent].filter((id) => byId.get(id)?.topic_key === 'none');
  let noneAgree = 0;
  for (const id of noneIds) {
    const t = need(pass1, id, 'pass 1');
    if (textNotRead(t)) not_read.push(id);
    else if (t.topic_key === 'none') noneAgree++;
    else disagreements.push({ id, figure: 'none_kept', first: 'none', second: t.topic_key });
  }

  // same_topic (pass 2) and same_kind, over the pass2_records draw (every id an on-topic record by construction)
  const topicIds = [...new Set(draw.pass2_records)];
  let topicAgree = 0;
  const topicAgreed: string[] = [];
  for (const id of topicIds) {
    const t = need(pass2, id, 'pass 2');
    const f = byId.get(id)!;
    if (textNotRead(t)) not_read.push(id);
    else if (t.topic_key === f.topic_key) {
      topicAgree++;
      topicAgreed.push(id);
    } else disagreements.push({ id, figure: 'same_topic', first: f.topic_key, second: t.topic_key });
  }
  let kindAgree = 0;
  for (const id of topicAgreed) {
    const f = byId.get(id)!;
    const t = pass2[id];
    if (t.item_kind !== undefined && t.item_kind === f.item_kind) kindAgree++;
    else disagreements.push({ id, figure: 'same_kind', first: f.item_kind ?? '(none)', second: t.item_kind ?? '(none)' });
  }

  // Reported only
  let p1Agree = 0;
  for (const id of draw.second_reader.on_topic) {
    const f = byId.get(id);
    const t = f ? need(pass1, id, 'pass 1') : undefined;
    if (f && t && !textNotRead(t) && t.topic_key === f.topic_key) p1Agree++;
  }
  const p1Of = draw.second_reader.on_topic.filter((id) => byId.has(id)).length;
  const p1 = figure('pass1_on_topic', p1Agree, p1Of, 0);
  p1.verdict = p1Of === 0 ? 'not measured' : 'reported only';
  const hidden_called_on_topic: string[] = [];
  const hidden_missing: string[] = [];
  for (const id of draw.hidden) {
    const t = pass2[id];
    if (!t) hidden_missing.push(id);
    else if (textNotRead(t)) not_read.push(id);
    else if (t.topic_key !== 'none') {
      hidden_called_on_topic.push(id);
      disagreements.push({ id, figure: 'hidden', first: byId.get(id)?.topic_key ?? 'none', second: t.topic_key });
    }
  }

  const figures = [
    figure('none_kept', noneAgree, noneIds.length, MARKS.none_kept),
    figure('same_topic', topicAgree, topicIds.length, MARKS.same_topic),
    figure('same_kind', kindAgree, topicAgreed.length, MARKS.same_kind),
  ];
  // The owner's rulings: each a dated, signed entry on a current disagreement. Anything else is a problem.
  const problems: string[] = [];
  const current = new Set(disagreements.map((d) => d.id));
  const hiddenCalls = new Set(hidden_called_on_topic);
  const signed = (r: { ruled_by: string; date: string }): string[] => [
    ...(r.ruled_by.trim() ? [] : ['ruled_by is empty']),
    ...(isRealDate(r.date) ? [] : [`date ${JSON.stringify(r.date)} is empty or not a real YYYY-MM-DD`]),
  ];
  const ruled = new Set<string>();
  for (const r of opts.resolved ?? []) {
    const bad = signed(r);
    if (!current.has(r.id)) bad.push('not a current disagreement');
    else if (hiddenCalls.has(r.id)) bad.push('a hidden item called on a topic is ruled in hidden-rulings.json, not here');
    if (bad.length > 0) problems.push(`resolved.json ${r.id}: ${bad.join('; ')}`);
    else ruled.add(r.id);
  }
  // A hidden on-topic call is settled only by the owner's ruling in hidden-rulings.json.
  const onTopicInHidden = new Set((opts.hidden ?? []).filter((h) => h.on_topic).map((h) => h.item_id));
  const hiddenSettled = new Set<string>();
  for (const r of opts.hiddenRulings ?? []) {
    const bad = signed(r);
    if (!hiddenCalls.has(r.id)) bad.push('not a hidden item pass 2 called on a topic');
    else if (r.ruling === 'on-topic' && !onTopicInHidden.has(r.id)) bad.push('ruled on-topic, but hidden.json does not carry on_topic: true for it');
    if (bad.length > 0) problems.push(`hidden-rulings.json ${r.id}: ${bad.join('; ')}`);
    else hiddenSettled.add(r.id);
  }
  // Every disagreement is recorded, pass or fail, in disagreements.md, under its own heading.
  if (disagreements.length > 0) {
    if (opts.disagreementsMd == null) problems.push(`second-reader/disagreements.md is required: ${disagreements.length} disagreement(s) to record`);
    else for (const id of [...current]) if (!recordedUnderHeading(opts.disagreementsMd, id)) problems.push(`${id}: not recorded in disagreements.md under its own "### ${id}" heading with at least one line under it`);
  }
  if (hidden_missing.length > 0) problems.push(`pass 2 did not read ${hidden_missing.length} hidden item(s): ${hidden_missing.join(', ')}`);
  if (not_read.length > 0) problems.push(`${not_read.length} row(s) marked TEXT NOT READ count as missing, not agreement: ${not_read.join(', ')}`);
  const unsettled = hidden_called_on_topic.filter((id) => !hiddenSettled.has(id));
  if (unsettled.length > 0) problems.push(`hidden item(s) pass 2 called on a topic, not yet ruled in hidden-rulings.json: ${unsettled.join(', ')}`);

  const figuresOk = figures.every((f) => {
    if (f.verdict === 'pass') return true;
    if (f.verdict === 'small — rule each disagreement') {
      return disagreements.filter((d) => d.figure === f.name).every((d) => ruled.has(d.id));
    }
    return false; // fail, or not measured
  });
  return { figures, reported: { pass1_on_topic: p1, hidden_called_on_topic, hidden_missing, not_read }, disagreements, problems, ok: figuresOk && problems.length === 0 };
}

const pct = (r: number | null) => (r === null ? 'n/a' : `${(r * 100).toFixed(1)}%`);

/** Markdown: one row per figure (agree of), never a blended total; then the reported lines; then every disagreement. */
export function renderAgreement(r: AgreementResult): string {
  const lines = ['# Second-reader agreement (G8)', '', '| figure | agree of | rate | mark | verdict |', '|---|---|---|---|---|'];
  for (const f of r.figures) lines.push(`| ${f.name} | ${f.agree} of ${f.of} | ${pct(f.rate)} | ${(f.mark * 100).toFixed(0)}% | ${f.verdict} |`);
  const p = r.reported.pass1_on_topic;
  lines.push('', '## Reported only (no mark)', '');
  lines.push(`- pass 1 on-topic, same topic as the first reader: ${p.agree} of ${p.of} (${pct(p.rate)}) — ${p.verdict}`);
  lines.push(`- hidden items the second reader called on-topic: ${r.reported.hidden_called_on_topic.length}${r.reported.hidden_called_on_topic.length ? ` (${r.reported.hidden_called_on_topic.join(', ')})` : ''}`);
  lines.push(`- hidden items with no pass 2 entry: ${r.reported.hidden_missing.length}${r.reported.hidden_missing.length ? ` (${r.reported.hidden_missing.join(', ')})` : ''}`);
  lines.push(`- rows marked TEXT NOT READ (missing, never agreement): ${r.reported.not_read.length}${r.reported.not_read.length ? ` (${r.reported.not_read.join(', ')})` : ''}`);
  if (r.problems.length > 0) {
    lines.push('', `## Problems (${r.problems.length})`, '');
    for (const p of r.problems) lines.push(`- ${p}`);
  }
  lines.push('', `## Disagreements (${r.disagreements.length})`, '');
  if (r.disagreements.length === 0) lines.push('None.');
  for (const d of r.disagreements) lines.push(`- ${d.figure}: ${d.id} — first reader "${d.first}", second reader "${d.second}"`);
  lines.push('', r.ok ? 'Result: PASS' : 'Result: NOT PASSED', '');
  return lines.join('\n');
}

class FileError extends Error {}

const draw_hidden_read = (r: AgreementResult) => `${r.reported.hidden_missing.length} missing, ${r.reported.hidden_called_on_topic.length} called on a topic`;

export interface RunAgreementOptions {
  first: string[];
  draw: string;
  pass1: string;
  pass2: string;
  resolved?: string;
  hiddenRulings?: string;
  disagreements?: string;
  hidden?: string;
  out: string;
}

/** The CLI body. Returns an exit code: 0 pass, 1 not passed. Throws on a missing drawn id. */
export function runAgreement(opts: RunAgreementOptions): number {
  const read = (p: string) => JSON.parse(readFileSync(p, 'utf8')) as unknown;
  const load = <T>(p: string, schema: z.ZodType<T>): T => {
    let raw: unknown;
    try {
      raw = read(p);
    } catch (e) {
      throw new FileError(`${p}: cannot read as JSON (${(e as Error).message})`);
    }
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      throw new FileError(`${p}: ${parsed.error.issues.slice(0, 3).map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ')}`);
    }
    return parsed.data;
  };
  let r: AgreementResult;
  try {
    const byId = new Map<string, InventoryItem>();
    for (const p of opts.first) for (const it of load(p, InventoryFileSchema).items) byId.set(it.id, it);
    let rawDraw: unknown;
    try {
      rawDraw = read(opts.draw);
    } catch (e) {
      throw new FileError(`${opts.draw}: cannot read as JSON (${(e as Error).message})`);
    }
    const old = drawShapeProblem(rawDraw);
    if (old) throw new FileError(`${opts.draw}: ${old}`);
    const draw = load(opts.draw, DrawSchema);
    const pass1 = load(opts.pass1, SecondTagsSchema);
    const pass2 = load(opts.pass2, SecondTagsSchema);
    const resolved = opts.resolved ? load(opts.resolved, ResolvedSchema) : [];
    const hiddenRulings = opts.hiddenRulings ? load(opts.hiddenRulings, HiddenRulingsSchema) : [];
    const hidden = opts.hidden ? load(opts.hidden, z.object({ results: z.array(z.object({ item_id: z.string(), on_topic: z.boolean() })) })).results : undefined;
    const disagreementsMd = opts.disagreements && existsSync(opts.disagreements) ? readFileSync(opts.disagreements, 'utf8') : null;
    r = agreement([...byId.values()], draw, pass1, pass2, { resolved, hiddenRulings, hidden, disagreementsMd });
  } catch (e) {
    if (!(e instanceof FileError)) throw e;
    console.error(`ERROR: ${e.message}`);
    return 1;
  }
  mkdirSync(dirname(opts.out), { recursive: true });
  writeFileSync(opts.out, renderAgreement(r));
  for (const f of r.figures) console.log(`${f.name}: ${f.agree} of ${f.of} — ${f.verdict}`);
  console.log(`hidden items read in pass 2: ${draw_hidden_read(r)}; disagreements: ${r.disagreements.length}`);
  for (const p of r.problems) console.log(`PROBLEM ${p}`);
  console.log(r.ok ? 'PASS' : 'NOT PASSED');
  return r.ok ? 0 : 1;
}

function main(argv: string[]): number {
  const checked = checkArgs('local:agreement', argv);
  if (checked.errors.length > 0) {
    console.error(`${checked.errors.join('; ')}\nusage: agreement.ts --first <abs> [--first <abs>] --draw <abs> --pass1 <abs> --pass2 <abs> --hidden <abs hidden.json> [--resolved <abs>] [--hidden-rulings <abs>] [--disagreements <abs md>] --out <abs md>`);
    return 2;
  }
  const all = (name: string) => argv.flatMap((a, i) => (a === `--${name}` && argv[i + 1] ? [argv[i + 1]] : []));
  const one = (name: string) => all(name)[0];
  const first = all('first');
  const [draw, pass1, pass2, out] = [one('draw'), one('pass1'), one('pass2'), one('out')];
  if (first.length === 0 || !draw || !pass1 || !pass2 || !out) {
    console.error('usage: agreement.ts --first <abs> [--first <abs>] --draw <abs> --pass1 <abs> --pass2 <abs> --hidden <abs hidden.json> [--resolved <abs>] [--hidden-rulings <abs>] [--disagreements <abs md>] --out <abs md>');
    return 2;
  }
  try {
    return runAgreement({ first, draw, pass1, pass2, resolved: one('resolved'), hiddenRulings: one('hidden-rulings'), disagreements: one('disagreements'), hidden: one('hidden'), out });
  } catch (e) {
    console.error(`ERROR: ${(e as Error).message}`);
    return 1;
  }
}

const invoked = process.argv[1] ? realpathSync(process.argv[1]) : '';
if (invoked === realpathSync(fileURLToPath(import.meta.url))) process.exit(main(process.argv.slice(2)));
