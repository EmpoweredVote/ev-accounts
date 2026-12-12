/**
 * The a priori codebook for record topic tags (design §7). One file is both the model's instructions and the human
 * reviewer's checklist, so the two code against the same written rules. Its hash is part of every bill's
 * input_hash: editing the codebook re-classifies everything once.
 *
 * Pure: no database, no network. Everything here is unit-tested.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { levelOfJurisdiction } from './jurisdiction.js';

export interface CodebookTopic {
  topic_key: string;
  id: string;
  name: string;
  include: string;
  not_this: string;
  categories: string[];
  use_for_bills?: boolean;
}

export interface CodebookCategory {
  id: string;
  title: string;
  other: string;
}

export interface Codebook {
  version: string;
  status: string;
  purpose: string;
  rules: string[];
  ceremonial: { label: string; include: string; examples: string[]; not_this: string[] };
  none: { label: string; include: string };
  categories: CodebookCategory[];
  topics: CodebookTopic[];
}

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** src/lib/recordTopics → backend/data/record-topics (also right from dist/lib/recordTopics). */
export const CODEBOOK_PATH = path.resolve(HERE, '../../../data/record-topics/codebook.json');

export function loadCodebook(file = CODEBOOK_PATH): { codebook: Codebook; hash: string } {
  const raw = fs.readFileSync(file, 'utf8');
  return { codebook: JSON.parse(raw) as Codebook, hash: createHash('sha256').update(raw).digest('hex').slice(0, 16) };
}

/** An approved codebook says so in its status. Bills are never coded against a draft (ruling 2026-11-29). */
export function isApproved(cb: Codebook): boolean {
  return /^approved\b/i.test(cb.status.trim());
}

/** Topics a bill may carry. Judge-only topics (use_for_bills false) are not offered. */
export function billTopics(cb: Codebook): CodebookTopic[] {
  return cb.topics.filter((t) => t.use_for_bills !== false);
}

/** The model's system prompt: the codebook rendered as text, grouped by category, nothing added or left out. */
export function renderInstructions(cb: Codebook): string {
  const lines: string[] = [];
  lines.push('You tag legislative items (bills, resolutions, council ordinances) with policy topics.');
  lines.push(cb.purpose, '');
  lines.push('RULES');
  cb.rules.forEach((r, i) => lines.push(`${i + 1}. ${r}`));
  lines.push('', `CEREMONIAL — ${cb.ceremonial.include}`);
  for (const e of cb.ceremonial.examples) lines.push(`  e.g. ${e}`);
  for (const n of cb.ceremonial.not_this) lines.push(`  NOT ceremonial: ${n}`);
  lines.push('', `NO COMPASS TOPIC FITS — ${cb.none.include}`, '');
  lines.push('TOPICS, BY CATEGORY (a topic may sit in more than one category; tag it once by its key)');
  const topics = billTopics(cb);
  for (const c of cb.categories) {
    lines.push('', `## ${c.title}`);
    for (const t of topics.filter((x) => x.categories.includes(c.title))) {
      lines.push(`- ${t.topic_key} (${t.name}): ${t.include}`);
      if (t.not_this) lines.push(`    not this: ${t.not_this}`);
    }
    lines.push(`- Other — ${c.title}: ${c.other}`);
  }
  lines.push('');
  lines.push('ANSWER with the JSON object the schema asks for:');
  lines.push('- "ceremonial": true only for a ceremonial item; then "topics" and "categories" are empty.');
  lines.push('- "topics": the topic keys the item substantially addresses (usually 0 to 2).');
  lines.push('- "categories": a category title ONLY when the item clearly belongs to that category and no topic in it fits.');
  lines.push('- Both empty and ceremonial false means "No Compass topic fits".');
  return lines.join('\n');
}

/** JSON schema for the model's answer; enums close the vocabulary so the answer cannot invent a topic. */
export function answerSchema(cb: Codebook): Record<string, unknown> {
  return {
    type: 'object',
    additionalProperties: false,
    required: ['ceremonial', 'topics', 'categories'],
    properties: {
      ceremonial: { type: 'boolean' },
      topics: { type: 'array', items: { type: 'string', enum: billTopics(cb).map((t) => t.topic_key) } },
      categories: { type: 'array', items: { type: 'string', enum: cb.categories.map((c) => c.title) } },
    },
  };
}

export interface BillInput {
  /** legislative_bills.jurisdiction: 'federal', a state name ('indiana'), or a city scope ('place:1805860'). */
  jurisdiction: string;
  number: string;
  title: string;
  summary: string;
  /** Source subjects (LegiScan or CRS), verbatim, sorted. */
  subjects: string[];
}

const MAX_SUMMARY = 3000;


/** The user message. Never carries a sponsor, a party or a vote (codebook rule 8). */
export function renderBill(b: BillInput): string {
  const j = b.jurisdiction.trim();
  // Local rows carry a place or county key, an OCD division below the state, or a city slug; state rows a state
  // name. An unknown key throws (jurisdiction.ts) rather than being read as a state legislature.
  const level = levelOfJurisdiction(j);
  const where = level === 'federal' ? 'US Congress'
    : level === 'local' ? (j.startsWith('ocd-division/') ? 'Local governing body' : 'City or county council')
    : `${j.replace(/\b\w/g, (ch) => ch.toUpperCase())} state legislature`;
  const lines = [`Body: ${where}`, `Number: ${b.number}`, `Title: ${b.title.trim()}`];
  const summary = b.summary.trim();
  if (summary && summary !== b.title.trim()) lines.push(`Summary: ${summary.slice(0, MAX_SUMMARY)}`);
  if (b.subjects.length) lines.push(`Subjects from the source: ${b.subjects.join('; ')}`);
  return lines.join('\n');
}

/**
 * What the model reads for a bill, and what its input hash covers. A federal bill is read from its title and summary
 * only: the CRS terms attached to it are often incidental (backend/data/record-topics/subjects/checks/2026-12-federal-map/test.md; ruling 2026-12-01), and leaving them out also means a CRS
 * re-index does not re-code the bill. Every other bill keeps its source subjects.
 */
export function modelInput<B extends { source: string; subjects: string[] }>(bill: B): B {
  return bill.source === 'congress' ? { ...bill, subjects: [] } : bill;
}

export interface ModelAnswer { ceremonial: boolean; topics: string[]; categories: string[] }

export interface DerivedTags {
  ceremonial: boolean;
  topicIds: string[];
  categoryIds: string[];
}

/**
 * Turn an answer into tags. Unknown keys are dropped (the schema should prevent them). A category tag survives only
 * when no tagged topic sits in that category, so "Other — Healthcare" never sits beside a healthcare topic.
 */
export function deriveFromAnswer(cb: Codebook, a: ModelAnswer): DerivedTags {
  if (a.ceremonial) return { ceremonial: true, topicIds: [], categoryIds: [] };
  const byKey = new Map(billTopics(cb).map((t) => [t.topic_key, t]));
  const topics = [...new Set(a.topics)].map((k) => byKey.get(k)).filter((t): t is CodebookTopic => !!t);
  const covered = new Set(topics.flatMap((t) => t.categories));
  const catByTitle = new Map(cb.categories.map((c) => [c.title, c]));
  const categoryIds = [...new Set(a.categories)]
    .filter((title) => !covered.has(title))
    .map((title) => catByTitle.get(title)?.id)
    .filter((id): id is string => !!id);
  return { ceremonial: false, topicIds: topics.map((t) => t.id), categoryIds };
}

/** Parse and check the model's text answer; throws on anything that is not the schema's shape. */
export function parseAnswer(text: string): ModelAnswer {
  const j = JSON.parse(text);
  const okList = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === 'string');
  if (typeof j?.ceremonial !== 'boolean' || !okList(j.topics) || !okList(j.categories)) {
    throw new Error(`answer is not {ceremonial, topics, categories}: ${text.slice(0, 200)}`);
  }
  return { ceremonial: j.ceremonial, topics: j.topics, categories: j.categories };
}

/** input_hash: what the bill said, which rules coded it, and with what. Same hash → nothing to redo. */
export function inputHash(parts: { codebookHash: string; method: string; model?: string; bill: BillInput; mapDigest?: string }): string {
  const b = parts.bill;
  const payload = JSON.stringify([
    parts.codebookHash, parts.method, parts.model ?? '', parts.mapDigest ?? '',
    b.title.trim(), b.summary.trim(), [...b.subjects].sort(),
  ]);
  return createHash('sha256').update(payload).digest('hex').slice(0, 32);
}
