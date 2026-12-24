import { describe, it, expect, vi } from 'vitest';
import { join, resolve } from 'node:path';
import { isClosedPage, loadClosedPages } from './closedPages.js';
import { sha256Hex } from '../../src/lib/humanSavedCopy.js';

const DIR = '/b';
const U = 'https://leginfo.example/billVotesClient.xhtml?bill_id=202320240AB2099';
const TEXT = '# CA-AB-2099-2023 | Chaptered\nCrimes: reproductive health services.';
const page = (o: Record<string, unknown> = {}) => ({ url: U, bill: 'CA-AB-2099-2023', file: 'bt/a.txt', sha256: sha256Hex(TEXT), ...o });
const run = (m: unknown, text = TEXT, file = 'bt/a.txt') => {
  const all: Record<string, string> = { [join(DIR, 'closed-pages.json')]: JSON.stringify(m), [resolve(DIR, file)]: text };
  return loadClosedPages(DIR, (p) => all[p], (p) => p in all);
};
const ok = { ruling: 'Chris Andrews, 2026-12-24', pages: [page()] };

describe('loadClosedPages', () => {
  it('POSITIVE CONTROL: accepts a page with the bill text that was read', () => { expect([...run(ok).keys()]).toEqual([U]); });
  it('is empty without the file', () => { expect(loadClosedPages(DIR, () => '', () => false).size).toBe(0); });
  it.each<[string, unknown, string, RegExp]>([
    ['no ruling', { pages: [page()] }, TEXT, /no ruling/],
    ['no pages', { ruling: 'x', pages: [] }, TEXT, /lists no pages/],
    ['another bill than the page', { ruling: 'x', pages: [page({ bill: 'CA-AB-209-2023' })] }, TEXT, /does not hold the number/],
    ['a changed text', ok, `${TEXT} more`, /sha256 differs/],
    ['a text of another bill', { ruling: 'x', pages: [page({ sha256: sha256Hex('# CA-AB-1-2023 | x') })] }, '# CA-AB-1-2023 | x', /not the store's text/],
    ['a text outside the folder', { ruling: 'x', pages: [page({ file: '../a.txt' })] }, TEXT, /missing or outside/],
    ['no text', { ruling: 'x', pages: [page({ file: undefined })] }, TEXT, /missing or outside/],
  ])('refuses %s', (_n, m, text, why) => { expect(() => run(m, text)).toThrow(why); });
});

describe('isClosedPage', () => {
  it('leaves a listed page alone only while its site refuses us', async () => {
    expect(await isClosedPage(U, run(ok), async () => false)).toBe(true);
    expect(await isClosedPage(U, run(ok), async () => true)).toBe(false);
  });
  it('never applies to a page that is not listed', async () => {
    const allows = vi.fn(async () => false);
    expect(await isClosedPage(`${U}1`, run(ok), allows)).toBe(false);
    expect(allows).not.toHaveBeenCalled();
  });
});
