#!/usr/bin/env tsx
/**
 * Propose record_subject_map rows for CRS legislative subject terms (design §5, federal mappings). Reads only;
 * writes a JSON file of proposals for review. Nothing reaches the database until a person confirms a row.
 *
 *   cd backend && npx tsx scripts/record-topics/propose-crs-subject-map.ts --top 1000 --model claude-opus-5-5 \
 *     --out data/record-topics/crs-subject-map/proposals-<date>.json
 *
 * The vocabulary is the point: a bill is tagged with stable CRS terms once, and each TERM is mapped to Compass
 * topics. When the topics change, the map is edited and the affected bills re-derived from it — no bill goes back
 * to a model. So a term maps to a topic only when nearly every bill carrying it is about that topic; a broad or
 * incidental term maps to a category's Other box, or to nothing.
 *
 * Runs through the Claude Code CLI on the subscription (cliCall.ts), never the API.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { pool } from '../../src/lib/db.js';
import { billTopics, loadCodebook } from '../../src/lib/recordTopics/codebook.js';
import { claudeCliBatchCall, cliUsage } from '../../src/lib/recordTopics/cliCall.js';

const args = process.argv.slice(2);
const arg = (k: string, d?: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const TOP = Number(arg('--top', '1000'));
const model = arg('--model', 'claude-opus-5-5')!;
const out = arg('--out')!;
const BATCH = Number(arg('--batch', '25'));
if (!out) { console.error('need --out <file>'); process.exit(2); }

const { codebook: cb, hash } = loadCodebook();
const topics = billTopics(cb);

// Index on (source, subject) leads with source, so both reads touch only the CRS rows.
const { rows: terms } = await pool.query<{ subject: string; n: number }>(
  `SELECT subject, count(*)::int AS n FROM essentials.bill_source_subjects
    WHERE source = 'crs_subject' GROUP BY subject ORDER BY n DESC, subject LIMIT $1`, [TOP]);
const { rows: ex } = await pool.query<{ subject: string; titles: string[] }>(
  `SELECT t.subject, array(SELECT left(b.title, 160) FROM essentials.bill_source_subjects s
                             JOIN essentials.legislative_bills b ON b.id = s.bill_id
                            WHERE s.source = 'crs_subject' AND s.subject = t.subject
                            ORDER BY md5(s.bill_id::text) LIMIT 4) AS titles
     FROM unnest($1::text[]) AS t(subject)`, [terms.map((t) => t.subject)]);
await pool.end();
const titlesOf = new Map(ex.map((r) => [r.subject, r.titles]));
console.log(`${terms.length} terms; examples for ${ex.length}`);

const system = [
  'You map Library of Congress (CRS) legislative subject terms to Empowered Vote Compass topics.',
  'You are mapping a TERM, not a bill: every federal bill that carries the term will receive the tags you give it.',
  'A bill carries up to ten such terms, most of them incidental. A wrong mapping on a common term mis-tags thousands of bills.',
  '',
  'RULES',
  '1. Give a topic only when nearly every bill carrying this term is substantively about that topic: the term names the',
  '   topic\'s own subject (e.g. "Medicare" -> the Medicare topic). If the example bills show the term used for many',
  '   different purposes, do not give a topic.',
  '2. A term that clearly belongs to one policy area but names no single topic gets that category\'s Other box.',
  '3. Give nothing ("none") for terms that name a procedure, a kind of document, a place, a type of organization, a',
  '   population group without a policy, or a generic government action (studies, reports, oversight, grants,',
  '   appropriations as such, "Congressional tributes" excepted).',
  '4. "ceremonial" only for terms about commemorations, tributes, awards, names of buildings and observances.',
  '5. Usually one target. Two only when the term itself names both subjects.',
  '6. confidence: "high" when the term is unambiguous; "medium" when most bills fit; "low" when the examples disagree.',
  '7. note: at most 15 words saying why, for the reviewer.',
  '',
  'TOPICS, BY CATEGORY (use the topic key)',
  ...cb.categories.flatMap((c) => [
    '', `## ${c.title}`,
    ...topics.filter((t) => t.categories.includes(c.title)).flatMap((t) => [
      `- ${t.topic_key} (${t.name}): ${t.include}`, ...(t.not_this ? [`    not this: ${t.not_this}`] : []),
    ]),
    `- Other — ${c.title}: ${c.other}`,
  ]),
].join('\n');

const schema = {
  type: 'object', additionalProperties: false,
  required: ['ceremonial', 'none', 'topics', 'categories', 'confidence', 'note'],
  properties: {
    ceremonial: { type: 'boolean' },
    none: { type: 'boolean' },
    topics: { type: 'array', items: { type: 'string', enum: topics.map((t) => t.topic_key) } },
    categories: { type: 'array', items: { type: 'string', enum: cb.categories.map((c) => c.title) } },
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
  model, codebook: cb.version, codebookHash: hash, generatedAt: new Date().toISOString(), top: TOP, rows, errors,
}, null, 2) + '\n');
const kinds = { topic: 0, category: 0, none: 0, ceremonial: 0 };
for (const r of rows) {
  const p = r.proposal as any; if (!p) continue;
  if (p.ceremonial) kinds.ceremonial++; else if (p.topics.length) kinds.topic++; else if (p.categories.length) kinds.category++; else kinds.none++;
}
console.log(`wrote ${out}: ${answers.size} proposals, ${Object.keys(errors).length} errors`, kinds);
console.log('CLI usage', JSON.stringify(cliUsage));
