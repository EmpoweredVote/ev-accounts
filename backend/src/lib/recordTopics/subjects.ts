/**
 * The subject list for record tags (design §9b, ruling 2026-11-30). Items carry SUBJECTS from our own list, which only
 * ever grows; Compass topics point at subjects through essentials.compass_topic_subjects. This replaces tagging items
 * with Compass topic keys directly (codebook.ts), which went stale every time a topic was added, split or reworded.
 *
 * 🔴 The hash that goes into a bill's input_hash covers the CODING RULES, never the list of subjects. Adding a subject
 * must not change every bill's hash, or one addition would re-queue the whole record, which is the cost this design
 * exists to avoid. Items affected by a new subject are queued explicitly instead (plan §6).
 *
 * Pure: no database, no network. Everything here is unit-tested.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Codebook } from './codebook.js';
import type { SubjectRef } from './subjectMap.js';

export interface Subject {
  key: string;
  label: string;
  category: string;
  category_id: string;
  include: string;
  not_this: string | null;
  origin: string;
}

export interface SubjectList {
  version: string;
  status: string;
  rules: string[];
  coding_rules: string[];
  categories: Array<{ title: string; id: string }>;
  subjects: Subject[];
  compass_topic_to_subjects: Record<string, string[]>;
}

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** src/lib/recordTopics → backend/data/record-topics/subjects (also right from dist/lib/recordTopics). */
export const SUBJECT_LIST_PATH = path.resolve(HERE, '../../../data/record-topics/subjects/subject-list.json');

const sha = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 16);

/**
 * rulesHash: the coding rules plus the fixed ceremonial text. Deliberately NOT the subjects (see
 * the header). A change to a rule does re-code every bill, as it should: the rule decides every answer.
 */
export function loadSubjectList(file = SUBJECT_LIST_PATH, codebook?: Codebook): { list: SubjectList; rulesHash: string } {
  const list = JSON.parse(fs.readFileSync(file, 'utf8')) as SubjectList;
  const fixed = codebook ? [codebook.ceremonial] : [];
  return { list, rulesHash: sha(JSON.stringify([list.coding_rules, fixed])) };
}

/** Bills are never coded against an unapproved list (same rule as the codebook, ruling 2026-11-29). */
export function isListApproved(list: SubjectList): boolean {
  return /^approved\b/i.test(list.status.trim());
}

/** The model's system prompt: every rule and every subject, grouped by category, nothing added or left out. */
export function renderSubjectInstructions(list: SubjectList, codebook: Codebook): string {
  const lines: string[] = [];
  lines.push('You tag legislative items (bills, resolutions, council ordinances) with the SUBJECTS they are about.');
  lines.push('A tag says what an item is about. It never says what anyone thinks of it.', '');
  lines.push('RULES');
  list.coding_rules.forEach((r, i) => lines.push(`${i + 1}. ${r}`));
  lines.push('', `CEREMONIAL — ${codebook.ceremonial.include}`);
  for (const e of codebook.ceremonial.examples) lines.push(`  e.g. ${e}`);
  for (const n of codebook.ceremonial.not_this) lines.push(`  NOT ceremonial: ${n}`);
  // No separate "nothing fits" paragraph: rule 6 defines it. The codebook's paragraph lists salaries and historic
  // districts, which the subject list gives subjects, and the evaluated prompt (2026-11-30) did not carry it.
  lines.push('', 'SUBJECTS, BY CATEGORY (tag a subject by its key)');
  for (const c of list.categories) {
    lines.push('', `## ${c.title}`);
    for (const s of list.subjects.filter((x) => x.category === c.title)) {
      lines.push(`- ${s.key} (${s.label}): ${s.include}`);
      if (s.not_this) lines.push(`    not this: ${s.not_this}`);
    }
    const other = codebook.categories.find((x) => x.title === c.title)?.other;
    lines.push(`- Other — ${c.title}${other ? `: ${other}` : ''}`);
  }
  lines.push('');
  lines.push('ANSWER with the JSON object the schema asks for:');
  lines.push('- "ceremonial": true only for a ceremonial item; then "subjects" and "categories" are empty.');
  lines.push('- "subjects": the subject keys the item substantially addresses (usually 0 to 2).');
  lines.push('- "categories": a category title ONLY when the item clearly belongs to that category and no subject in it fits.');
  lines.push('- Both empty and ceremonial false means "No subject fits".');
  return lines.join('\n');
}

/** JSON schema for the answer; enums close the vocabulary so the answer cannot invent a subject. */
export function subjectAnswerSchema(list: SubjectList): Record<string, unknown> {
  return {
    type: 'object',
    additionalProperties: false,
    required: ['ceremonial', 'subjects', 'categories'],
    properties: {
      ceremonial: { type: 'boolean' },
      subjects: { type: 'array', items: { type: 'string', enum: list.subjects.map((s) => s.key) } },
      categories: { type: 'array', items: { type: 'string', enum: list.categories.map((c) => c.title) } },
    },
  };
}

export interface SubjectAnswer { ceremonial: boolean; subjects: string[]; categories: string[] }

/** Tags as stored in essentials.bill_subject_tags: subject keys, and category ids for Other boxes. */
export interface SubjectTags {
  ceremonial: boolean;
  subjectKeys: string[];
  categoryIds: string[];
}

export function parseSubjectAnswer(text: string): SubjectAnswer {
  const j = JSON.parse(text);
  const okList = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === 'string');
  if (typeof j?.ceremonial !== 'boolean' || !okList(j.subjects) || !okList(j.categories)) {
    throw new Error(`answer is not {ceremonial, subjects, categories}: ${text.slice(0, 200)}`);
  }
  return { ceremonial: j.ceremonial, subjects: j.subjects, categories: j.categories };
}

/**
 * Answer → tags. Unknown keys are dropped (the schema should prevent them). An Other box survives only when no tagged
 * subject sits in that category, so "Other — Healthcare" never sits beside a healthcare subject.
 */
export function deriveSubjectTags(list: SubjectList, a: SubjectAnswer): SubjectTags {
  if (a.ceremonial) return { ceremonial: true, subjectKeys: [], categoryIds: [] };
  const byKey = new Map(list.subjects.map((s) => [s.key, s]));
  const subjects = [...new Set(a.subjects)].map((k) => byKey.get(k)).filter((s): s is Subject => !!s);
  const covered = new Set(subjects.map((s) => s.category));
  const catByTitle = new Map(list.categories.map((c) => [c.title, c.id]));
  const categoryIds = [...new Set(a.categories)]
    .filter((title) => !covered.has(title))
    .map((title) => catByTitle.get(title))
    .filter((id): id is string => !!id);
  return { ceremonial: false, subjectKeys: subjects.map((s) => s.key).sort(), categoryIds: categoryIds.sort() };
}

/** A record_subject_map row as read in subject mode (CA_0440 plus the subject_key column). */
export interface SubjectMapRow {
  source: string;
  subject: string;
  target_kind: 'topic' | 'category' | 'none' | 'ceremonial' | 'subject';
  topic_id: string | null;
  category_id: string | null;
  subject_key: string | null;
}

export function indexSubjectMap(rows: SubjectMapRow[]): Map<string, SubjectMapRow[]> {
  const out = new Map<string, SubjectMapRow[]>();
  for (const r of rows) {
    const k = `${r.source}\u0000${r.subject}`;
    const list = out.get(k);
    if (list) list.push(r); else out.set(k, [r]);
  }
  return out;
}

/**
 * Federal tags from the reviewed source-subject mapping, as subjects. A 'subject' row names its subject; an older
 * 'topic' row (CA_0440's seed and earlier proposals) becomes the carried subject of the same key, never a subject the
 * topic merely points at; a 'category' row becomes that category's Other box. null when nothing maps: an unmapped
 * term says we have not decided, not that no subject fits.
 */
export function deriveFromSubjectMap(
  list: SubjectList, codebook: Codebook, map: Map<string, SubjectMapRow[]>, refs: SubjectRef[],
): { tags: SubjectTags; digest: string } | null {
  const matched = refs.flatMap((s) => map.get(`${s.source}\u0000${s.subject}`) ?? []);
  if (!matched.length) return null;
  const digest = sha(JSON.stringify(
    matched.map((r) => [r.source, r.subject, r.target_kind, r.topic_id, r.category_id, r.subject_key]).sort(),
  ));
  if (matched.some((r) => r.target_kind === 'ceremonial')) {
    return { tags: { ceremonial: true, subjectKeys: [], categoryIds: [] }, digest };
  }
  const keyByTopicId = new Map(codebook.topics.map((t) => [t.id, t.topic_key]));
  const known = new Set(list.subjects.map((s) => s.key));
  const keys = matched.flatMap((r) => {
    if (r.target_kind === 'subject' && r.subject_key) return [r.subject_key];
    if (r.target_kind === 'topic' && r.topic_id) return [keyByTopicId.get(r.topic_id) ?? ''];
    return [];
  }).filter((k) => known.has(k));
  const catTitleById = new Map(list.categories.map((c) => [c.id, c.title]));
  const covered = new Set(list.subjects.filter((s) => keys.includes(s.key)).map((s) => s.category));
  const categoryIds = [...new Set(
    matched.filter((r) => r.target_kind === 'category' && r.category_id).map((r) => r.category_id!),
  )].filter((id) => !covered.has(catTitleById.get(id) ?? ''));
  return { tags: { ceremonial: false, subjectKeys: [...new Set(keys)].sort(), categoryIds: categoryIds.sort() }, digest };
}
