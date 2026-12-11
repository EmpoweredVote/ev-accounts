/** `find` looks a question up in the store. These tests pin scope, status, ranking and the empty answer. */
import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { find, runFind } from './find.js';
import type { Ruling } from './store.js';

function mk(id: string, over: Partial<Ruling> = {}): Ruling {
  return {
    id,
    title: id.toUpperCase(),
    question: `Question ${id}?`,
    kind: 'coding',
    section: 'coding-rulings',
    order: 1,
    scope: { topics: 'all' },
    roles: ['drafter'],
    names_instruments: false,
    names_people: false,
    status: 'active',
    body: `- **Ruling:** body of ${id}.\n`,
    root: 'repo',
    path: `${id}.md`,
    ...over,
  };
}

const RESOLUTION = mk('resolution', {
  title: 'Non-binding resolution',
  question: 'Can a resolution that is not law seat a chair?',
});
const OTHER = mk('other', { title: 'Unrelated', question: 'How is a vacancy counted?', body: 'chair appears once.' });

describe('find', () => {
  it('a reworded question finds its ruling first', () => {
    const hits = find([OTHER, RESOLUTION], { text: 'Can a federal simple resolution seat a chair?' });
    expect(hits.map((h) => h.id)).toEqual(['resolution', 'other']);
    expect(hits[0].score).toBeGreaterThan(hits[1].score);
    expect(hits[0].question).toBe(RESOLUTION.question);
  });

  it('a ruling scoped to another topic is not returned', () => {
    const away = mk('away', { question: RESOLUTION.question, scope: { topics: ['gun-policy'] } });
    const q = { text: 'resolution seat chair' };
    expect(find([away], { ...q, topic: 'voting-rights' })).toEqual([]);
    expect(find([away], { ...q, topic: 'gun-policy' }).map((h) => h.id)).toEqual(['away']);
    expect(find([away], q).map((h) => h.id)).toEqual(['away']);
  });

  it('a ruling scoped to another stage is not returned', () => {
    const s = mk('s', { question: RESOLUTION.question, scope: { topics: 'all', stages: ['stage5'] } });
    expect(find([s], { text: 'resolution chair', stage: 'stage2' })).toEqual([]);
    expect(find([s], { text: 'resolution chair', stage: 'stage5' })).toHaveLength(1);
  });

  it('filters by kind exactly', () => {
    const l = mk('l', { question: RESOLUTION.question, kind: 'ladder' });
    expect(find([l], { text: 'resolution chair', kind: 'coding' })).toEqual([]);
    expect(find([l], { text: 'resolution chair', kind: 'ladder' })).toHaveLength(1);
  });

  it('replaced and proposed rulings are not returned', () => {
    const rs = (['replaced', 'proposed', 'waiting', 'refused'] as const).map((status) =>
      mk(status, { question: RESOLUTION.question, status }),
    );
    expect(find(rs, { text: 'resolution seat chair' })).toEqual([]);
  });

  it('a query with no shared words returns []', () => {
    expect(find([RESOLUTION], { text: 'zebra xylophone' })).toEqual([]);
    expect(find([RESOLUTION], { text: 'can the a of' })).toEqual([]);
  });

  it('breaks ties by id and honours limit', () => {
    const rs = ['c', 'a', 'b'].map((id) => mk(id, { question: 'Same words here?' }));
    expect(find(rs, { text: 'same words' }).map((h) => h.id)).toEqual(['a', 'b', 'c']);
    expect(find(rs, { text: 'same words', limit: 2 })).toHaveLength(2);
  });

  it('weights question over title over body', () => {
    const inQ = mk('q', { title: 'x', question: 'zebra?', body: 'x' });
    const inT = mk('t', { title: 'zebra', question: 'x?', body: 'x' });
    const inB = mk('b', { title: 'x', question: 'x?', body: 'zebra' });
    const hits = find([inB, inT, inQ], { text: 'zebra' });
    expect(hits.map((h) => [h.id, h.score])).toEqual([['q', 3], ['t', 2], ['b', 1]]);
  });
});

describe('runFind refuses bad flags', () => {
  const dirs = () => {
    const d = mkdtempSync(join(tmpdir(), 'rulings-find-'));
    return ['--repo-root', d, '--local-root', join(d, 'none')];
  };
  it('refuses a --limit that is not a positive whole number', () => {
    for (const bad of ['abc', '0', '-2', '1.5']) {
      expect(() => runFind(['resolution', '--limit', bad, ...dirs()])).toThrow(/--limit/);
    }
  });
  it('refuses an unknown --kind and names the allowed ones', () => {
    expect(() => runFind(['resolution', '--kind', 'nonsense', ...dirs()])).toThrow(/--kind.*ladder/);
  });
  it('exits 2 from the command line', () => {
    const r = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/rulings/cli.ts', 'find', 'x', '--limit', 'abc'], {
      encoding: 'utf8',
      cwd: join(dirname(fileURLToPath(import.meta.url)), '..', '..'),
    });
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/--limit/);
  });
});
