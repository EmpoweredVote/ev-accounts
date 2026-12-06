import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { strictFixture } from './fixture.js';
import { main } from './validate.js';

let dir: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'local-validate-')); });
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const put = (rel: string, v: unknown): string => {
  const p = join(dir, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, typeof v === 'string' ? v : JSON.stringify(v, null, 2));
  return p;
};

/** Fix wave 4, minor 3: `local:validate` compares the two copies as `trust write` does, field by field. */
describe('local:validate --strict with a full and a deep file', () => {
  const setup = (reorder: boolean) => {
    const { file, roster, store } = strictFixture();
    for (const [rel, text] of Object.entries(store)) put(`store-staging/${rel}`, text);
    const deep = structuredClone(file);
    deep.pass = 'deep';
    deep.items = [deep.items[0]];
    // The same own_item, its keys written in another order (as a hand edit or another tool may write them).
    if (reorder) deep.items[0].own_item = { source: file.items[0].own_item!.source, confirmed: true } as typeof file.items[0]['own_item'];
    return ['--topics', put('topics.json', ['residential-zoning']), '--strict', '--roster', put('roster.json', roster), '--store', join(dir, 'store-staging'), put('full.json', file), put('deep.json', deep)];
  };
  const run = (argv: string[]) => {
    const out: string[] = [];
    const code = main(argv, (s) => out.push(s), (s) => out.push(s));
    return { code, out: out.join('\n') };
  };
  it('control: identical copies pass', () => {
    const r = run(setup(false));
    expect(r.out).toMatch(/OK +full and deep copies compared/);
    expect(r.code).toBe(0);
  });
  it('the same own_item with its keys in another order is the same item', () => {
    const r = run(setup(true));
    expect(r.out).not.toMatch(/differ in own_item/);
    expect(r.code).toBe(0);
  });
});
