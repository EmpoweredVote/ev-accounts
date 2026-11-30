import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../db.js', () => ({ pool: { query: vi.fn() } }));
import { inputHash, loadCodebook } from './codebook.js';
import { composeRecordTags } from './read.js';
import {
  deriveFromSubjectMap, deriveSubjectTags, indexSubjectMap, isListApproved, loadSubjectList, parseSubjectAnswer,
  renderSubjectInstructions, subjectAnswerSchema, SUBJECT_LIST_PATH, type SubjectMapRow,
} from './subjects.js';

const { codebook: cb } = loadCodebook();
const { list, rulesHash } = loadSubjectList(undefined, cb);
const cat = (title: string) => list.categories.find((c) => c.title === title)!.id;
const ECON = 'Economic Policy and Labor';
const HEALTH = 'Healthcare and Social Safety Nets';

describe('subject list file', () => {
  it('is approved, has 130 unique subjects, each in a known category', () => {
    expect(isListApproved(list)).toBe(true);
    const keys = list.subjects.map((s) => s.key);
    expect(keys.length).toBe(130);
    expect(new Set(keys).size).toBe(130);
    const titles = new Set(list.categories.map((c) => c.title));
    for (const s of list.subjects) expect(titles.has(s.category), s.key).toBe(true);
  });

  it('carries every bill topic of the codebook as a subject of the same key, and no judge-only topic', () => {
    const keys = new Set(list.subjects.map((s) => s.key));
    for (const t of cb.topics) {
      const judgeOnly = /^judge-only|prosecutor-office topic/i.test(t.include.trim());
      expect(keys.has(t.topic_key), t.topic_key).toBe(!judgeOnly);
    }
  });
});

describe('rulesHash', () => {
  // The design's central rule (subjects.ts header, plan §3): adding a subject must not change any bill's hash.
  const withList = (mutate: (j: any) => void) => {
    const j = JSON.parse(fs.readFileSync(SUBJECT_LIST_PATH, 'utf8'));
    mutate(j);
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'subjects-')), 'list.json');
    fs.writeFileSync(f, JSON.stringify(j));
    return loadSubjectList(f, cb).rulesHash;
  };
  const bill = { jurisdiction: 'indiana', number: 'HB1', title: 'A title', summary: '', subjects: [] };
  const hashWith = (h: string) => inputHash({ codebookHash: `subjects ${h}`, method: 'model', model: 'm', bill });

  it('does not change when a subject is added, so no bill is re-queued by an addition', () => {
    const added = withList((j) => j.subjects.push({ ...j.subjects[0], key: 'a-new-subject', label: 'New' }));
    expect(added).toBe(rulesHash);
    expect(hashWith(added)).toBe(hashWith(rulesHash));
  });

  it('does change when a coding rule changes, so a rule change re-codes everything', () => {
    const ruled = withList((j) => { j.coding_rules[0] += ' (edited)'; });
    expect(ruled).not.toBe(rulesHash);
    expect(hashWith(ruled)).not.toBe(hashWith(rulesHash));
  });
});

describe('renderSubjectInstructions and schema', () => {
  const text = renderSubjectInstructions(list, cb);
  it('renders every rule and every subject key, and no "nothing fits" paragraph that names salaries', () => {
    for (const r of list.coding_rules) expect(text).toContain(r);
    for (const s of list.subjects) expect(text).toContain(`- ${s.key} (${s.label}):`);
    expect(text).not.toMatch(/NO (SUBJECT|COMPASS TOPIC) FITS —/);
  });
  it('closes the vocabulary with enums', () => {
    const p = (subjectAnswerSchema(list) as any).properties;
    expect(p.subjects.items.enum).toHaveLength(130);
    expect(p.categories.items.enum).toContain(ECON);
  });
});

describe('deriveSubjectTags', () => {
  it('keeps known subjects, drops unknown ones, and drops an Other box its own subject already covers', () => {
    const t = deriveSubjectTags(list, parseSubjectAnswer(JSON.stringify({
      ceremonial: false, subjects: ['unions-and-collective-bargaining', 'not-a-subject'], categories: [ECON, HEALTH],
    })));
    expect(t).toEqual({ ceremonial: false, subjectKeys: ['unions-and-collective-bargaining'], categoryIds: [cat(HEALTH)] });
  });
  it('a ceremonial answer carries nothing else', () => {
    const t = deriveSubjectTags(list, { ceremonial: true, subjects: ['taxes'], categories: [ECON] });
    expect(t).toEqual({ ceremonial: true, subjectKeys: [], categoryIds: [] });
  });
  it('rejects an answer in the old topics shape', () => {
    expect(() => parseSubjectAnswer(JSON.stringify({ ceremonial: false, topics: [], categories: [] }))).toThrow();
  });
});

describe('deriveFromSubjectMap (federal)', () => {
  const taxesTopicId = cb.topics.find((t) => t.topic_key === 'taxes')!.id;
  const rows: SubjectMapRow[] = [
    { source: 'crs_subject', subject: 'Collective bargaining', target_kind: 'subject', topic_id: null, category_id: null, subject_key: 'unions-and-collective-bargaining' },
    { source: 'crs_policy_area', subject: 'Taxation', target_kind: 'topic', topic_id: taxesTopicId, category_id: null, subject_key: null },
    { source: 'crs_policy_area', subject: 'Labor and Employment', target_kind: 'category', topic_id: null, category_id: cat(ECON), subject_key: null },
    { source: 'crs_policy_area', subject: 'Health', target_kind: 'category', topic_id: null, category_id: cat(HEALTH), subject_key: null },
    { source: 'crs_policy_area', subject: 'Commemorations', target_kind: 'ceremonial', topic_id: null, category_id: null, subject_key: null },
  ];
  const map = indexSubjectMap(rows);
  const ref = (source: string, subject: string) => ({ source, subject });

  it('maps subject rows to their subject and old topic rows to the carried subject of the same key', () => {
    const r = deriveFromSubjectMap(list, cb, map, [ref('crs_subject', 'Collective bargaining'), ref('crs_policy_area', 'Taxation')])!;
    expect(r.tags).toEqual({ ceremonial: false, subjectKeys: ['taxes', 'unions-and-collective-bargaining'], categoryIds: [] });
  });
  it('keeps an Other box only for a category no mapped subject covers', () => {
    const r = deriveFromSubjectMap(list, cb, map, [
      ref('crs_subject', 'Collective bargaining'), ref('crs_policy_area', 'Labor and Employment'), ref('crs_policy_area', 'Health'),
    ])!;
    expect(r.tags.categoryIds).toEqual([cat(HEALTH)]);
  });
  it('ceremonial wins; nothing mapped gives null, not an empty answer', () => {
    expect(deriveFromSubjectMap(list, cb, map, [ref('crs_policy_area', 'Commemorations'), ref('crs_policy_area', 'Taxation')])!.tags.ceremonial).toBe(true);
    expect(deriveFromSubjectMap(list, cb, map, [ref('crs_subject', 'Unmapped term')])).toBeNull();
  });
});

describe('composeRecordTags (read path)', () => {
  const row = (key: string | null, category: string, topic_ids: string[] = [], topic_categories: string[] = []) =>
    ({ key, label: key ?? category, category, topic_ids, topic_categories });

  it('topic_tags: topics pointing at the subjects, then categories of unmapped subjects and Other boxes not covered', () => {
    const r = composeRecordTags(false, [
      row('healthcare', HEALTH, ['t-health'], [HEALTH]),
      row('public-health', HEALTH),               // no topic points at it; its category is covered by t-health
      row('unions-and-collective-bargaining', ECON), // no topic: falls back to its category
      row(null, 'Judicial & Legal'),              // an Other box
    ]);
    expect(r.topics).toEqual(['t-health', ECON, 'Judicial & Legal']);
    expect(r.subjects!.map((s) => s.key)).toEqual(['healthcare', 'public-health', 'unions-and-collective-bargaining', null]);
  });
  it('a subject two topics point at yields both topics once', () => {
    const r = composeRecordTags(false, [row('voting-rights', 'Gov', ['t-b', 't-a'], ['Gov']), row('election-administration', 'Gov', ['t-b'], ['Gov'])]);
    expect(r.topics).toEqual(['t-a', 't-b']);
  });
  it('ceremonial and empty', () => {
    expect(composeRecordTags(true, [row('taxes', ECON, ['t'])])).toEqual({ topics: [], subjects: [] });
    expect(composeRecordTags(false, [])).toEqual({ topics: [], subjects: [] });
  });
});

describe('migration draft seed matches subject-list.json', () => {
  // The drafts are generated by data/record-topics/subjects/make_migration_drafts.py. An edit to the list without
  // regenerating them would seed the database with a different list from the one the job codes against.
  const draft = fs.readFileSync(path.resolve(path.dirname(SUBJECT_LIST_PATH), 'migration-drafts/A_record_subjects.sql'), 'utf8');
  const seeded = [...draft.matchAll(/^ {4}\('([^']+)', /gm)].map((m) => m[1]);
  it('seeds exactly the list\'s keys, in order, and checks the same counts', () => {
    expect(seeded).toEqual(list.subjects.map((s) => s.key));
    expect(draft).toContain(`IF n <> ${list.subjects.length} THEN RAISE EXCEPTION 'expected ${list.subjects.length} subjects`);
    expect(draft).toContain(`list_version`);
    expect(draft).toContain(`'${list.version}'`);
  });
});
