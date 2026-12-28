import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const TOOL = fileURLToPath(new URL('./saved_pages.py', import.meta.url));
let dir: string;
// A folder stands in for the store: these tests never reach production.
const run = (...a: string[]) => spawnSync('python3', ['-I', TOOL, ...a, '--research', dir], { encoding: 'utf8', env: { ...process.env, SAVED_PAGES_STORE: join(dir, 'store'), SAVED_PAGES_CACHE: join(dir, 'cache') } });
const page = (name: string, body: string) => { writeFileSync(join(dir, name), body); return join(dir, name); };
const manifest = (...r: string[][]) => page('m.tsv', [['file', 'url', 'people', 'topic', 'how', 'date'], ...r].map((x) => x.join('\t')).join('\n') + '\n');

beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'saved-pages-')); mkdirSync(join(dir, 'person-pages')); });
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('saved_pages.py', () => {
  it('finds a page saved for one topic by the words of another, for the asked person only, once', () => {
    const f = page('a.html', '<html><script>gun</script><p>Should teachers carry guns?</p><p>Yes</p></html>');
    const m = manifest([f, 'https://x.org/a', 'p1', 'abortion', 'opened with the runner present', '2026-12-26']);
    expect(run('add', '--manifest', m).stdout).toMatch(/^1 added, 1 in/);
    expect(run('add', '--manifest', m).stdout).toMatch(/^0 added, 1 in/);
    const hit = run('find', '--words', 'guns', '--person', 'p1').stdout.trim().split('\n');
    expect(hit).toHaveLength(2);
    expect(hit[1]).toContain('Should teachers carry guns? / Yes');
    expect(run('find', '--words', 'guns', '--person', 'p2').stdout.trim().split('\n')).toHaveLength(1);
    expect(run('find', '--words', 'script|abortion', '--person', 'p1').stdout.trim().split('\n')).toHaveLength(1);
  });

  it('prints how the page starts: a questionnaire names the person at the top only, far from the answers', () => {
    const f = page('q.txt', 'Address: https://guide.org/candidate/93206\nTitle: Voter Guide Profile - Alan Doe\n' + 'Other question\n'.repeat(300) + 'Should teachers carry guns?\nYes');
    run('add', '--manifest', manifest([f, 'https://guide.org/candidate/93206', 'p1', 'abortion', 'opened with Chris present', '2026-12-27']));
    const [head, hit] = run('find', '--words', 'guns', '--person', 'p1').stdout.trim().split('\n').map((x) => x.split('\t'));
    expect(head[5]).toBe('page_starts');
    expect(hit[4]).not.toContain('Alan Doe');
    expect(hit[5]).toContain('Alan Doe');
  });

  it('prints one line per hit when the page has a bare carriage return in it (2026-12-28: a page start with one broke the row, and the reader stopped)', () => {
    const f = page('cr.html', '<html><p>Name of the paper 33 Coppee Drive&#13;Bethlehem</p><p>Should teachers carry guns?</p></html>');
    run('add', '--manifest', manifest([f, 'https://paper.org/a', 'p1', 'abortion', 'opened with the runner present', '2026-12-28']));
    const out = run('find', '--words', 'guns', '--person', 'p1').stdout;
    expect(out).toContain('Bethlehem');
    expect(out.trim().split(/[\r\n\v\f\u0085\u2028\u2029]+/)).toHaveLength(2);
  });

  it('reads a scanned page only when robots.txt let us, and a hand-added page always', () => {
    const f = page('b.txt', 'guns');
    const head = ['address', 'file', 'topic', 'people', 'robots', 'state', 'best'];
    const line = (u: string, robots: string) => [u, 'b.txt', 'abortion', 'p1', robots, 'text', 'yes'].join('\t');
    writeFileSync(join(dir, 'person-pages/pages.tsv'), [head.join('\t'), line('https://open.org', 'allowed'), line('https://shut.org', 'bars Claude by name')].join('\n') + '\n');
    run('add', '--manifest', manifest([f, 'https://hand.org', 'p1', 'gun-policy', 'saved by a person', '2026-12-26']));
    const out = run('find', '--words', 'guns', '--person', 'p1').stdout;
    expect(out).toContain('https://open.org');
    expect(out).toContain('https://hand.org');
    expect(out).not.toContain('https://shut.org');
  });

  it('counts a page under 400 characters as unread, for each person, and writes it down (2026-12-27: 21 characters stood as "saved")', () => {
    const head = ['address', 'file', 'topic', 'people', 'robots', 'state', 'chars', 'best'];
    const long = 'Other words here.\n'.repeat(40);
    page('s1.txt', 'refused'); page('s2.txt', 'thin words'); page('s3.txt', long);
    const line = (u: string, f: string, state: string, robots = 'allowed') => [u, f, 'abortion', 'p1,p2', robots, state, '9', 'yes'].join('\t');
    writeFileSync(join(dir, 'person-pages/pages.tsv'), [head.join('\t'), line('https://a.org/qa-guns', 's1.txt', 'refused', 'bars Claude by name'), line('https://b.org/guns', 's2.txt', 'thin'),
      line('https://c.org/guns', 's3.txt', 'text'), line('https://www.c.org/guns/', 's1.txt', 'refused'), line('https://d.org/guns', 's1.txt', 'gone')].join('\n') + '\n');
    run('add', '--manifest', manifest([page('h.txt', 'Just a menu'), 'https://hand.org/x', 'p1', 'abortion', 'saved by a person', '2026-12-26'], [page('h2.txt', 'Carry guns? Yes'), 'https://hand.org/y', 'p1', 'abortion', 'typed by a person', '2026-12-26']));
    const out = join(dir, 'o.tsv');
    const r = run('find', '--words', 'guns', '--person', 'p1', '--out', out);
    expect(r.stderr).toMatch(/3 pages were NEVER READ/);
    const unread = readFileSync(out + '.unread.tsv', 'utf8').trim().split('\n').slice(1).map((x) => x.split('\t')[1]).sort();
    expect(unread).toEqual(['https://a.org/qa-guns', 'https://b.org/guns', 'https://hand.org/x']);
    expect(readFileSync(out, 'utf8')).toContain('https://hand.org/y');
    expect(run('find', '--words', 'guns', '--person', 'p9').stderr).not.toMatch(/NEVER READ/);
  });

  it('finds a scanned page for everybody it was listed for: pages.tsv parts people with commas', () => {
    page('e.txt', 'guns');
    const head = ['address', 'file', 'topic', 'people', 'robots', 'state', 'best'];
    writeFileSync(join(dir, 'person-pages/pages.tsv'), [head.join('\t'), ['https://two.org', 'e.txt', 'abortion', 'p1,p2', 'allowed', 'text', 'yes'].join('\t')].join('\n') + '\n');
    for (const p of ['p1', 'p2']) expect(run('find', '--words', 'guns', '--person', p).stdout, p).toContain('https://two.org');
    expect(run('find', '--words', 'guns', '--person', 'p').stdout).not.toContain('https://two.org');
  });

  it('lists apart the scanned pages that have the words and name nobody, unless robots.txt bars them', () => {
    page('d.txt', 'Doe, Jane\nSecuring the border');
    const head = ['address', 'file', 'topic', 'people', 'robots', 'state', 'best'];
    const line = (u: string, people: string, robots = 'allowed') => [u, 'd.txt', 'abortion', people, robots, 'text', 'yes'].join('\t');
    writeFileSync(join(dir, 'person-pages/pages.tsv'), [head.join('\t'), line('https://nobody.org', ''), line('https://other.org', 'p9'), line('https://shut.org', '', 'bars Claude by name')].join('\n') + '\n');
    const out = join(dir, 'hits.tsv');
    const r = run('find', '--words', 'border', '--person', 'p1', '--out', out);
    expect(readFileSync(out, 'utf8').trim().split('\n')).toHaveLength(1);
    const apart = readFileSync(`${out}.nobody.tsv`, 'utf8').trim().split('\n');
    expect(apart).toHaveLength(2);
    expect(apart[1]).toContain('https://nobody.org');
    expect(r.stderr).toContain('1 pages with the words name nobody');
  });

  it('says when a questionnaire prints YES / NO and the text copy lost the mark', () => {
    const q = (tail: string) => `Jane Doe questionnaire\n1. Do you support trains? YES / NO${tail}\n2. Would you oppose book bans? YES/ NO${tail}\n`;
    run('add', '--manifest', manifest([page('m1.txt', q('')), 'https://lost.org', 'p1', 'abortion', 'h', '2026-12-28'], [page('m2.txt', q(' Yes.')), 'https://typed.org', 'p1', 'abortion', 'h', '2026-12-28']));
    const out = join(dir, 'm.tsv');
    const r = run('find', '--words', 'book', '--person', 'p1', '--out', out);
    expect(r.stderr).toContain('1 pages print YES / NO without the answer');
    expect(readFileSync(`${out}.marks.tsv`, 'utf8')).toContain('https://lost.org');
    expect(readFileSync(`${out}.marks.tsv`, 'utf8')).not.toContain('https://typed.org');
  });

  it('refuses a page without a person, without text or outside the research folder, and writes nothing', () => {
    const ok = page('c.txt', 'guns');
    for (const [file, people] of [[ok, ' '], [page('empty.txt', ''), 'p1'], [TOOL, 'p1']]) {
      expect(run('add', '--manifest', manifest([file, 'https://x.org', people, 't', 'h', 'd'])).status).toBe(1);
    }
    expect(existsSync(join(dir, 'person-pages/hand-pages.tsv'))).toBe(false);
    expect(readFileSync(ok, 'utf8')).toBe('guns');
  });
});
