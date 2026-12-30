/**
 * summary-assemble.ts — position summaries, step 2: turn the writers' drafts into rendered summaries
 * (plan 2026-11-22-position-summaries, task 6).
 *
 *   npx tsx scripts/stage5/summary-assemble.ts --profile <stage5>/topic-profile.json --batch <name> [--store <dir>]
 *
 * Reads `<stage5>/summaries/<batch>/people.json` and every `drafts/*.json` (one SummaryDraft or an array of them).
 * A draft in a file named `drafts/rewrite-*.json` is a marked rewrite: it is read after every other draft and, when
 * clean, replaces that person's earlier draft. A second or later rewrite for one person needs a written reason:
 * a line in `drafts/rewrite-reasons.jsonl`, `{ "file": "rewrite-2.json", "politician_id": "...", "reason": "..." }`.
 * Without one it is refused and the earlier rewrite is kept (Chris Andrews, 2026-12-22). Every replacement is
 * printed. Writes, beside them:
 *   summaries.jsonl     { politician_id, topic_key, text, sha256, sources, cites, sentences, code_outcome, code_value,
 *                       code_sha256 } per clean draft (cites: one id list per sentence; code_*: the code file the
 *                       summary is checked against, which summary-write re-reads before a write)
 *   lint-refused.jsonl  { politician_id, topic_key, file, problems } per draft that is bad, unknown, or unreadable
 *   checker/<politician_id>.md and checker/<politician_id>.2.md  two checker prompts per summary, one per Claude
 *                       check; they differ only in the output they name (claude-checks/<politician_id>.1.json and
 *                       .2.json), and summary-write needs both to pass. Files are named by person, never by position, so a rewrite changes
 *                       only that person's files. checker/ is rebuilt each run; claude-checks/ is never touched.
 * It also names each summary whose every source is a bare site address: summary-write refuses a new row like that, and
 * ten were found only after both checks had run (abortion step 14, 2026-12-24).
 * Exit 0 always; it prints the counts. A bad draft never stops the run.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isBareRoot, onlyPlainBallotpedia } from '../lib/bareSource.js';
import type { Finding } from '../lib/sourceStore.js';
import { Stage5CodeSchema } from '../lib/stage5Code.js';
import { SummaryDraftSchema, buildSummary, lintSummary, pronounProblems, type SummaryDraft } from '../lib/stage5Summary.js';
import { STORE, instrumentIndex, instrumentTexts, parseArgs, readPersonFindings } from './coder-io.js';
import { billTextWithReading, checkerPrompt, readBillSubjects } from './summary-inputs.js';

interface PersonRow { politician_id: string; name: string; outcome: 'seated' | 'doesnt-fit'; value: number | null; finding_ids: string[] }
export interface Profile { topic_key: string; topic_name?: string; stage5: string; sides: string | null }
/** What a summary was checked against: the code file's outcome, seat value and the sha256 of its exact bytes. */
export interface CodeRecord { code_outcome: string; code_value: number | null; code_sha256: string }

/** Read a code file's record; `{ error }` when it is missing or not JSON. summary-write re-reads it before a write. */
export function readCodeRecord(path: string): CodeRecord | { error: string } {
  if (!existsSync(path)) return { error: 'missing' };
  const bytes = readFileSync(path);
  let j: { outcome?: unknown; value?: unknown };
  try { j = JSON.parse(bytes.toString('utf8')); } catch { return { error: 'not JSON' }; }
  return {
    code_outcome: String(j.outcome ?? ''),
    code_value: typeof j.value === 'number' ? j.value : null,
    code_sha256: createHash('sha256').update(bytes).digest('hex'),
  };
}

/** `file|politician_id` of every rewrite that carries a written reason. A line that is not JSON, or has a blank reason, counts for nothing. */
export function readRewriteReasons(draftsDir: string): Set<string> {
  const path = join(draftsDir, 'rewrite-reasons.jsonl');
  const out = new Set<string>();
  if (!existsSync(path)) return out;
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    let j: { file?: unknown; politician_id?: unknown; reason?: unknown };
    try { j = JSON.parse(line); } catch { continue; }
    if (typeof j?.reason === 'string' && j.reason.trim()) out.add(`${String(j.file)}|${String(j.politician_id)}`);
  }
  return out;
}

export interface AssembleResult { drafted: number; lintedOut: number; toCheck: number; replaced: string[]; bareOnly: string[] }

export function assemble(o: { profile: Profile; batch: string; store?: string }): AssembleResult {
  const { profile } = o;
  const store = o.store ?? STORE;
  const dir = join(profile.stage5, 'summaries', o.batch);
  const people = new Map((JSON.parse(readFileSync(join(dir, 'people.json'), 'utf8')) as PersonRow[]).map((p) => [p.politician_id, p]));
  const draftsDir = join(dir, 'drafts');
  const isRewrite = (f: string) => f.startsWith('rewrite-');
  const byName = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });
  const all = existsSync(draftsDir) ? readdirSync(draftsDir).filter((f) => f.endsWith('.json')) : [];
  // Ordinary drafts first, then the marked rewrites, so a rewrite always meets the draft it replaces.
  const files = [...all.filter((f) => !isRewrite(f)).sort(byName), ...all.filter(isRewrite).sort(byName)];

  const refused: { politician_id: string | null; topic_key: string | null; file: string; problems: string[] }[] = [];
  const refuse = (file: string, d: { politician_id?: unknown; topic_key?: unknown } | null, problems: string[]) =>
    refused.push({ politician_id: typeof d?.politician_id === 'string' ? d.politician_id : null, topic_key: typeof d?.topic_key === 'string' ? d.topic_key : null, file, problems });

  // Ruling 8 (2026-12-01): a bill may be described only from its stored text or its reading in subjects.json.
  const index = existsSync(join(store, 'instruments')) ? instrumentIndex(store) : new Map<string, string>();
  const subjects = readBillSubjects(profile.stage5);
  const hasBillText = (id: string) => !!subjects.get(id)?.length || !!instrumentTexts(store, index, [id]).get(id)?.operative_text?.trim();
  const clean = new Map<string, { draft: SummaryDraft; text: string; sources: string[]; sha256: string; cites: string[][]; sentences: string[]; findings: Finding[]; code: CodeRecord }>();
  const rewritten = new Set<string>();
  const reasons = readRewriteReasons(draftsDir);
  const replaced: string[] = [];
  let drafted = 0;
  for (const file of files) {
    let raw: unknown;
    try { raw = JSON.parse(readFileSync(join(draftsDir, file), 'utf8')); } catch (e) { refuse(file, null, [`file is not valid JSON: ${(e as Error).message}`]); drafted += 1; continue; }
    for (const item of Array.isArray(raw) ? raw : [raw]) {
      drafted += 1;
      const parsed = SummaryDraftSchema.safeParse(item);
      if (!parsed.success) {
        refuse(file, item as { politician_id?: unknown }, [`draft fails the schema: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`]);
        continue;
      }
      const draft = parsed.data;
      const person = people.get(draft.politician_id);
      if (!person) { refuse(file, draft, ['politician is not in people.json for this batch']); continue; }
      if (draft.topic_key !== profile.topic_key) { refuse(file, draft, [`draft is for ${draft.topic_key}, not ${profile.topic_key}`]); continue; }
      const rewrite = isRewrite(file);
      if (rewrite && rewritten.has(draft.politician_id) && !reasons.has(`${file}|${draft.politician_id}`)) {
        refuse(file, draft, ['more than one rewrite for this person and no reason in drafts/rewrite-reasons.jsonl; the earlier rewrite was kept']); continue;
      }
      if (!rewrite && clean.has(draft.politician_id)) { refuse(file, draft, ['more than one draft for this person; the first one was kept']); continue; }
      // A rewrite counts when it is read, clean or not: the next one needs a reason.
      if (rewrite) rewritten.add(draft.politician_id);
      let pf: ReturnType<typeof readPersonFindings>;
      try { pf = readPersonFindings(store, draft.politician_id); } catch (e) { refuse(file, draft, [`findings file is unreadable: ${(e as Error).message.slice(0, 120)}`]); continue; }
      const offered = new Set(person.finding_ids);
      const findings = (pf?.findings ?? []).filter((f) => offered.has(f.id));
      const codePath = join(profile.stage5, 'codes', `${draft.politician_id}.json`);
      let code: ReturnType<typeof Stage5CodeSchema.safeParse>;
      if (!existsSync(codePath)) { refuse(file, draft, ['code file unreadable: missing']); continue; }
      try { code = Stage5CodeSchema.safeParse(JSON.parse(readFileSync(codePath, 'utf8'))); } catch (e) { refuse(file, draft, [`code file unreadable: ${(e as Error).message.slice(0, 120)}`]); continue; }
      if (!code.success) { refuse(file, draft, ['code file unreadable: does not match the code schema']); continue; }
      const codeRecord = readCodeRecord(codePath);
      if ('error' in codeRecord) { refuse(file, draft, [`code file unreadable: ${codeRecord.error}`]); continue; }
      const problems = [...lintSummary(draft, { findings, code: code.data, sides: profile.sides ?? '', hasBillText }), ...pronounProblems(draft, person.name)];
      if (problems.length) { refuse(file, draft, problems); continue; }
      const built = buildSummary(draft, findings);
      if (rewrite && clean.has(draft.politician_id)) replaced.push(draft.politician_id);
      clean.set(draft.politician_id, { draft, ...built, findings, code: codeRecord });
    }
  }

  // Render the checker prompts; a summary whose prompt cannot be built is refused, never half-written.
  const ids = [...clean.keys()].sort();
  // The checker sees each bill's title and capped text, as the writer did; without them every bill description reads as unsupported.
  const lines: string[] = [];
  const prompts: { file: string; text: string }[] = [];
  for (const id of ids) {
    const c = clean.get(id)!;
    const person = people.get(id)!;
    const summary = { politician_id: id, topic_key: profile.topic_key, text: c.text, sha256: c.sha256, sources: c.sources, cites: c.cites, sentences: c.sentences, ...(c.draft.sentences.some((x) => x.why) ? { why_index: c.draft.sentences.length - 1 } : {}) };
    const got = instrumentTexts(store, index, c.findings.map((f) => f.instrument_id).filter((x): x is string => !!x));
    const titles = new Map([...got].map(([k, v]) => [k, v.title]));
    const texts = new Map([...got].map(([k, v]) => [k, billTextWithReading(v.operative_text, subjects.get(k))]));
    try {
      // Two independent Claude checks per summary (summary-write REQUIRED): checker/<id>.md writes <id>.1.json and
      // checker/<id>.2.md writes <id>.2.json. The two prompts differ only in that path.
      const two = [1, 2].map((k) => ({ file: k === 1 ? `${id}.md` : `${id}.${k}.md`, text: checkerPrompt(summary, c.findings, { outcome: person.outcome, ...(person.value != null ? { value: person.value } : {}) }, profile.sides, { personName: person.name, topicName: profile.topic_name, outFile: join(resolve(dir), 'claude-checks', `${id}.${k}.json`), titles, texts }) }));
      prompts.push(...two);
    } catch (e) { refuse('(assembly)', c.draft, [`could not build the checker prompt: ${(e as Error).message}`]); continue; }
    lines.push(JSON.stringify({ ...summary, ...c.code }));
  }

  const checkerDir = join(dir, 'checker');
  rmSync(checkerDir, { recursive: true, force: true });
  mkdirSync(checkerDir, { recursive: true });
  for (const p of prompts) writeFileSync(join(checkerDir, p.file), p.text);
  writeFileSync(join(dir, 'summaries.jsonl'), lines.map((l) => `${l}\n`).join(''));
  writeFileSync(join(dir, 'lint-refused.jsonl'), refused.map((r) => `${JSON.stringify(r)}\n`).join(''));
  // summary-write refuses a new row whose every source is a bare site address. Say so here, before the two checks are paid for.
  const written = lines.map((l) => JSON.parse(l) as { politician_id: string; sources: string[]; code_outcome?: string });
  const bareOnly = written.filter((x) => x.sources.length > 0 && x.sources.every(isBareRoot)).map((x) => x.politician_id);
  // The same for a seat on plain Ballotpedia pages, unless the row in the database already holds the survey link.
  const ballotpediaOnly = written.filter((x) => x.code_outcome === 'seated' && onlyPlainBallotpedia(x.sources)).map((x) => x.politician_id);
  return { drafted, lintedOut: refused.length, toCheck: lines.length, replaced, bareOnly, ballotpediaOnly };
}

export function main(argv: string[]): void {
  const { flags } = parseArgs(argv);
  const last = (k: string) => flags.get(k)?.[flags.get(k)!.length - 1];
  const profilePath = last('profile');
  const batch = last('batch');
  if (!profilePath || !batch) { console.error('usage: summary-assemble.ts --profile <topic-profile.json> --batch <name> [--store <dir>]'); process.exit(2); }
  const profile = JSON.parse(readFileSync(profilePath, 'utf8')) as Profile;
  const r = assemble({ profile, batch, store: last('store') });
  for (const id of r.replaced) console.log(`rewrite replaced the earlier draft for ${id}`);
  for (const id of r.bareOnly) console.log(`BARE SOURCES ${id}: every source is a bare site address; summary-write refuses a new row like this. Cite the page or section before the checks.`);
  for (const id of r.ballotpediaOnly) console.log(`PLAIN BALLOTPEDIA ${id}: every source is a Ballotpedia page without #Campaign_themes; summary-write refuses it unless the row already holds the survey link.`);
  console.log(`drafted ${r.drafted}, linted out ${r.lintedOut}, to check ${r.toCheck}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); } catch (e) { console.error((e as Error).message); process.exit(1); }
}
