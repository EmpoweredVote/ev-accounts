#!/usr/bin/env tsx
/**
 * Propose record_subject_map rows for CRS legislative subject terms (design §9b, plan §4). Reads only; writes a JSON
 * file of proposals for review. Nothing reaches the database until a person confirms a row
 * (import-crs-subject-map.ts).
 *
 * Since 2026-11-30 a term maps to SUBJECTS from data/record-topics/subjects/subject-list.json, not to Compass topics:
 * Compass topics point at subjects, so a Compass change no longer touches this mapping at all. Proposals made before
 * that (proposals-2026-11-30.json) target topic keys; every carried subject keeps its topic's key, so they can be
 * read side by side.
 *
 *   cd backend && npx tsx scripts/record-topics/propose-crs-subject-map.ts --top 1000 --model claude-opus-5-5 \
 *     --out data/record-topics/crs-subject-map/proposals-<date>.json
 *
 * A term maps to a subject only when nearly every bill carrying it is about that subject; a broad or incidental term
 * maps to a category's Other box, or to nothing.
 *
 * Runs through the Claude Code CLI on the subscription (cliCall.ts), never the API.
 *
 * --terms-from <proposals.json> reuses the terms, bill counts and example titles of an earlier run instead of reading
 * the database, so a second model (or a repeat run) codes exactly the same input. Used by the 2026-12 federal-map test.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { pool } from '../../src/lib/db.js';
import { loadCodebook } from '../../src/lib/recordTopics/codebook.js';
import { loadSubjectList } from '../../src/lib/recordTopics/subjects.js';
import { claudeCliBatchCall, cliUsage } from '../../src/lib/recordTopics/cliCall.js';

const args = process.argv.slice(2);
const arg = (k: string, d?: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const TOP = Number(arg('--top', '1000'));
const model = arg('--model', 'claude-opus-5-5')!;
const out = arg('--out')!;
const BATCH = Number(arg('--batch', '25'));
if (!out) { console.error('need --out <file>'); process.exit(2); }

const { codebook: cb } = loadCodebook();
const { list, rulesHash } = loadSubjectList(undefined, cb);

const termsFrom = arg('--terms-from');
let terms: Array<{ subject: string; n: number }>;
let titlesOf: Map<string, string[]>;
if (termsFrom) {
  const prior = JSON.parse(fs.readFileSync(termsFrom, 'utf8')) as { rows: Array<{ subject: string; bills: number; examples: string[] }> };
  terms = prior.rows.slice(0, TOP).map((r) => ({ subject: r.subject, n: r.bills }));
  titlesOf = new Map(prior.rows.map((r) => [r.subject, r.examples]));
} else {
  // Index on (source, subject) leads with source, so both reads touch only the CRS rows.
  ({ rows: terms } = await pool.query<{ subject: string; n: number }>(
    `SELECT subject, count(*)::int AS n FROM essentials.bill_source_subjects
      WHERE source = 'crs_subject' GROUP BY subject ORDER BY n DESC, subject LIMIT $1`, [TOP]));
  const { rows: ex } = await pool.query<{ subject: string; titles: string[] }>(
    `SELECT t.subject, array(SELECT left(b.title, 160) FROM essentials.bill_source_subjects s
                               JOIN essentials.legislative_bills b ON b.id = s.bill_id
                              WHERE s.source = 'crs_subject' AND s.subject = t.subject
                              ORDER BY md5(s.bill_id::text) LIMIT 4) AS titles
       FROM unnest($1::text[]) AS t(subject)`, [terms.map((t) => t.subject)]);
  titlesOf = new Map(ex.map((r) => [r.subject, r.titles]));
}
await pool.end();
console.log(`${terms.length} terms; examples for ${titlesOf.size}${termsFrom ? ` (from ${termsFrom})` : ''}`);

const system = [
  'You map Library of Congress (CRS) legislative subject terms to Empowered Vote record subjects.',
  'You are mapping a TERM, not a bill: every federal bill that carries the term will receive the tags you give it.',
  'A bill carries up to ten such terms, most of them incidental. A wrong mapping on a common term mis-tags thousands of bills.',
  '',
  'RULES',
  '1. Give a subject only when nearly every bill carrying this term is substantively about that subject: the term names',
  '   the subject (e.g. "Veterans\' medical care" -> veterans). If the example bills show the term used for many',
  '   different purposes, do not give a subject.',
  '2. A term that clearly belongs to one category but names no single subject gets that category\'s Other box.',
  '3. Give nothing ("none") for terms that name a procedure, a kind of document, a place, a type of organization, a',
  '   population group without a policy, or a generic government action (studies, reports, oversight, grants,',
  '   appropriations as such, "Congressional tributes" excepted).',
  '4. "ceremonial" only for terms about commemorations, tributes, awards, names of buildings and observances.',
  '5. Usually one target. Two only when the term itself names both subjects.',
  '6. confidence: "high" when the term is unambiguous; "medium" when most bills fit; "low" when the examples disagree.',
  '7. note: at most 15 words saying why, for the reviewer.',
  '',
  'SUBJECTS, BY CATEGORY (use the subject key)',
  ...list.categories.flatMap((c) => [
    '', `## ${c.title}`,
    ...list.subjects.filter((x) => x.category === c.title).flatMap((x) => [
      `- ${x.key} (${x.label}): ${x.include}`, ...(x.not_this ? [`    not this: ${x.not_this}`] : []),
    ]),
    `- Other — ${c.title}${cb.categories.find((k) => k.title === c.title)?.other ? `: ${cb.categories.find((k) => k.title === c.title)!.other}` : ''}`,
  ]),
].join('\n');

const schema = {
  type: 'object', additionalProperties: false,
  required: ['ceremonial', 'none', 'subjects', 'categories', 'confidence', 'note'],
  properties: {
    ceremonial: { type: 'boolean' },
    none: { type: 'boolean' },
    subjects: { type: 'array', items: { type: 'string', enum: list.subjects.map((x) => x.key) } },
    categories: { type: 'array', items: { type: 'string', enum: list.categories.map((c) => c.title) } },
    confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
    note: { type: 'string' },
  },
};

const call = claudeCliBatchCall(model, 600_000, 'term');
const chunks: typeof terms[] = [];
for (let i = 0; i < terms.length; i += BATCH) chunks.push(terms.slice(i, i + BATCH));
const answers = new Map<string, unknown>();
const errors: Record<string, string> = {};
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let c = chunks.shift(); c; c = chunks.shift()) {
    const users = c.map((t) => [`Term: ${t.subject}`, `Bills carrying it: ${t.n}`, 'Example bill titles:',
      ...(titlesOf.get(t.subject) ?? []).map((x) => `- ${x}`)].join('\n'));
    let raw: Array<string | Error>;
    try { raw = await call(system, schema, users); } catch (e) { raw = c.map(() => e as Error); }
    c.forEach((t, i) => {
      if (raw[i] instanceof Error) errors[t.subject] = (raw[i] as Error).message.slice(0, 200);
      else answers.set(t.subject, JSON.parse(raw[i] as string));
    });
    process.stdout.write('.');
  }
}));
console.log('');

const rows = terms.map((t) => ({ subject: t.subject, bills: t.n, examples: titlesOf.get(t.subject) ?? [], proposal: answers.get(t.subject) ?? null }));
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify({
  model, vocab: 'subjects', subjectList: list.version, rulesHash, generatedAt: new Date().toISOString(), top: TOP, rows, errors,
}, null, 2) + '\n');
const kinds = { subject: 0, category: 0, none: 0, ceremonial: 0 };
for (const r of rows) {
  const p = r.proposal as any; if (!p) continue;
  if (p.ceremonial) kinds.ceremonial++; else if (p.subjects.length) kinds.subject++; else if (p.categories.length) kinds.category++; else kinds.none++;
}
console.log(`wrote ${out}: ${answers.size} proposals, ${Object.keys(errors).length} errors`, kinds);
console.log('CLI usage', JSON.stringify(cliUsage));
