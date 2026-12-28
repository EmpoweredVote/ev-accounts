/** `lessons` files step lessons from the stance-research skills. These tests pin add, the empty-field refusal and the due edge. */
import { describe, it, expect } from 'vitest';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JSON_SCHEMA, load as yamlLoad } from 'js-yaml';
import { runLessons } from './lessons.js';

const tmp = () => mkdtempSync(join(tmpdir(), 'lessons-'));
const base = (dir: string) => ['--lessons-dir', dir, '--date', '2026-12-11'];
const addArgs = (dir: string, over: Record<string, string> = {}) => {
  const f = { '--topic': 'gun-policy', '--stage': '3', '--what': 'the sheet was too long', '--change': 'cap the sheet', ...over };
  return ['add', ...Object.entries(f).flat(), ...base(dir)];
};

describe('lessons add', () => {
  it('writes a file with all fields', () => {
    const dir = tmp();
    expect(runLessons(addArgs(dir, { '--unit': 'ID' }))).toBe(0);
    expect(readdirSync(dir)).toEqual(['2026-12-11-gun-policy-3-1.md']);
    const text = readFileSync(join(dir, '2026-12-11-gun-policy-3-1.md'), 'utf8');
    const fm = yamlLoad(text.split('---')[1], { schema: JSON_SCHEMA }) as Record<string, unknown>;
    expect(fm).toEqual({
      date: '2026-12-11',
      topic: 'gun-policy',
      stage: '3',
      unit: 'ID',
      what_happened: 'the sheet was too long',
      suggested_change: 'cap the sheet',
      seen_in: ['2026-12-11-gun-policy-3'],
    });
  });
  it('numbers the next free file for the same date, topic and stage', () => {
    const dir = tmp();
    runLessons(addArgs(dir));
    runLessons(addArgs(dir));
    expect(readdirSync(dir).sort()).toEqual(['2026-12-11-gun-policy-3-1.md', '2026-12-11-gun-policy-3-2.md']);
  });
  it('refuses an empty change', () => {
    const dir = tmp();
    expect(() => runLessons(addArgs(dir, { '--change': '  ' }))).toThrow(/change/);
    expect(readdirSync(dir)).toEqual([]);
  });
  it('refuses a titled name or a UUID in what, change or unit (the repo is public); writes nothing', () => {
    const dir = tmp();
    for (const over of [
      { '--what': 'Sen. Smith objected' },
      { '--change': 'ask Representative Jones first' },
      { '--what': 'person 00000000-0000-4000-8000-00000000000a stalled' },
      { '--unit': 'Gov. Zedlander' },
    ]) {
      expect(() => runLessons(addArgs(dir, over)), JSON.stringify(over)).toThrow(/names a person/);
    }
    expect(readdirSync(dir)).toEqual([]);
    expect(runLessons(addArgs(dir, { '--what': 'the senate journal lagged' }))).toBe(0);
  });
  it('refuses a missing topic', () => {
    expect(() => runLessons(addArgs(tmp(), { '--topic': '' }))).toThrow(/topic/);
  });
});

describe('lessons add file-name safety', () => {
  it.each([['--topic', '../x'], ['--topic', 'a/b'], ['--topic', 'Gun'], ['--stage', '..'], ['--stage', 'a/b'], ['--date', '2026-1-1'], ['--date', 'tomorrow']])(
    'refuses %s %s',
    (k, v) => {
      const dir = tmp();
      const args = addArgs(dir, k === '--date' ? {} : { [k]: v });
      if (k === '--date') args.splice(args.indexOf('--date') + 1, 1, v);
      expect(() => runLessons(args)).toThrow();
      expect(readdirSync(dir)).toEqual([]);
    },
  );
});

describe('lessons due', () => {
  const fill = (n: number) => {
    const dir = tmp();
    writeFileSync(join(dir, 'README.md'), '# not a lesson\n');
    for (let i = 1; i <= n; i++) writeFileSync(join(dir, `2026-12-11-t-1-${i}.md`), '---\n---\n');
    return dir;
  };
  it('exits 1 at five lessons and 0 at four', () => {
    expect(runLessons(['due', '--lessons-dir', fill(4)])).toBe(0);
    expect(runLessons(['due', '--lessons-dir', fill(5)])).toBe(1);
  });
});

describe('lessons list', () => {
  it('groups by stage', () => {
    const dir = tmp();
    runLessons(addArgs(dir));
    runLessons(addArgs(dir, { '--stage': '5' }));
    expect(runLessons(['list', '--lessons-dir', dir])).toBe(0);
  });
});

describe('the lesson files in the repo', () => {
  it('can all be read: one unquoted colon stops `lessons list` and `lessons due` for everybody', () => {
    const dir = join(__dirname, '../../../.claude/skills/season-topic-prep/lessons');
    const files = readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'README.md');
    expect(files.length).toBeGreaterThan(0); // the folder was found; a review empties most of it
    const bad = files.filter((f) => {
      try {
        yamlLoad(/^---\n([\s\S]*?)\n---/.exec(readFileSync(join(dir, f), 'utf8'))![1], { schema: JSON_SCHEMA });
        return false;
      } catch {
        return true;
      }
    });
    expect(bad).toEqual([]);
  });
});
