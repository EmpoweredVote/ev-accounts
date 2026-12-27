import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseMeetingList } from './lib/localDocuments.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (f: string) => readFileSync(resolve(root, f), 'utf8');

// Research once searched the web for council minutes that were already in our storage: no skill named them.
describe('research skills look in our own local documents first', () => {
  it('every step that researches a local official names the command', () => {
    for (const f of ['CLAUDE.md', '.claude/skills/season-topic-prep/SOURCE-STORE.md', '.claude/skills/season-topic-prep/STAGE5.md',
      '.claude/skills/season-topic-prep/templates/BRIEF-stage5-find.md', '.claude/skills/research-stances/SKILL.md',
      '.claude/skills/research-stances/reference/step1-research-contract.md']) expect(read(f), f).toMatch(/npm run local-record:documents\s+--prefix (\{\{WORKTREE\}\}\/)?backend/);
  });
  it('the command exists', () => {
    expect(JSON.parse(read('backend/package.json')).scripts['local-record:documents']).toBe('tsx scripts/local-record/documents.ts');
  });
});

describe('the Bloomington meeting list', () => {
  it('reads whole: one date for each of its 563 addresses', () => {
    expect(parseMeetingList(read('backend/data/local-record/bloomington-in/meeting-documents.tsv')).size).toBe(563);
  });
});
