import { describe, it, expect, vi } from 'vitest';
import { join, resolve } from 'node:path';
import { examineOldSources, handOpenedCited, loadBrowserPages, loadHandOpenedPages } from './handOpenedPages.js';
import { checkBlankExaminedFallback } from './stanceGate.js';
import { sha256Hex } from '../../src/lib/humanSavedCopy.js';

const DIR = '/b';
const U = 'https://legis.example/rollcall.asp?ID=1&chamber=H';
const page = (url = U, day = '2026-12-23', body = 'Roll call 154. DOE of Poland Y') => `Address: ${url}\nOpened: ${day}\n\n${body}`;
const entry = (text: string, o: Record<string, unknown> = {}) => ({ url: U, file: 'a.txt', sha256: sha256Hex(text), opened_on: '2026-12-23', ...o });
const run = (pages: unknown, files: Record<string, string>) => {
  const all: Record<string, string> = { [join(DIR, 'm.json')]: JSON.stringify({ pages }),
    ...Object.fromEntries(Object.entries(files).map(([k, v]) => [resolve(DIR, k), v])) };
  return loadHandOpenedPages(join(DIR, 'm.json'), '2026-12-24', (p) => all[p], (p) => p in all);
};

describe('loadHandOpenedPages', () => {
  it('POSITIVE CONTROL: accepts a saved page of that exact address, with its date and hash', () => {
    expect(run([entry(page())], { 'a.txt': page() }).get(U)).toEqual({ opened_on: '2026-12-23', sha256: sha256Hex(page()) });
  });
  it.each<[string, unknown, Record<string, string>, RegExp]>([
    ['a missing file', [entry(page())], {}, /does not exist/],
    ['no file named', [entry(page(), { file: undefined })], { 'a.txt': page() }, /missing or outside/],
    ['a file outside the folder', [entry(page(), { file: '../a.txt' })], { '../a.txt': page() }, /missing or outside/],
    ['a changed file', [entry(page())], { 'a.txt': page(U, '2026-12-23', 'other words') }, /sha256 differs/],
    ['a page of another address', [entry(page(`${U}ouse`))], { 'a.txt': page(`${U}ouse`) }, /of another address/],
    ['a file that does not say its address', [entry('Roll call')], { 'a.txt': 'Roll call' }, /does not start with/],
    ['another date in the file', [entry(page(U, '2026-12-22'))], { 'a.txt': page(U, '2026-12-22') }, /opened on 2026-12-22/],
    ['no date', [entry(page(), { opened_on: undefined })], { 'a.txt': page() }, /not a past date/],
    ['a date to come', [entry(page(), { opened_on: '2026-12-25' })], { 'a.txt': page() }, /not a past date/],
    ['an empty page', [entry(page(U, '2026-12-23', ' '))], { 'a.txt': page(U, '2026-12-23', ' ') }, /holds no page/],
    ['a bot check', [entry(page(U, '2026-12-23', 'Just a moment...'))], { 'a.txt': page(U, '2026-12-23', 'Just a moment...') }, /holds no page/],
    ['the same address twice', [entry(page()), entry(page())], { 'a.txt': page() }, /listed twice/],
    ['an empty list', [], {}, /lists no pages/],
  ])('refuses %s', (_n, pages, files, why) => { expect(() => run(pages, files)).toThrow(why); });
  it('refuses a manifest that is not there', () => {
    expect(() => loadHandOpenedPages('/b/none.json', '2026-12-24', () => '', () => false)).toThrow(/not found/);
  });
});

describe('loadBrowserPages', () => {
  const load = (listed: string, onDisk: string) => {
    const all: Record<string, string> = { [join(DIR, 'm.json')]: JSON.stringify({ pages: [entry(listed)] }), [resolve(DIR, 'a.txt')]: onDisk };
    return loadBrowserPages(join(DIR, 'm.json'), '2026-12-24', (p) => all[p], (p) => p in all);
  };
  it('gives the text below the two head lines, with the date and hash', () => {
    expect(load(page(), page()).get(U)).toEqual({ opened_on: '2026-12-23', sha256: sha256Hex(page()), text: 'Roll call 154. DOE of Poland Y' });
  });
  it('refuses a copy changed after it was listed', () => {
    expect(() => load(page(), page(U, '2026-12-23', 'other words'))).toThrow(/sha256 differs/);
  });
});

describe('examineOldSources', () => {
  const hand = new Map([[U, { opened_on: '2026-12-23', sha256: 'h' }]]);
  const row = { full_name: 'Jane Doe', topic_key: 't', source_urls: [] as string[] };
  const check = (sources: string[], live: Map<string, boolean>) =>
    checkBlankExaminedFallback({ row, displayedValue: 2, fallbackSources: sources, fetchable: (u) => live.get(u) ?? false });

  it('never requests a hand-opened address, and the blank is not held for it', async () => {
    const loads = vi.fn(async () => true);
    const { live, byHand } = await examineOldSources([U, `${U} `], hand, loads);
    expect(loads).not.toHaveBeenCalled();
    expect(check([U], live)).toBeNull();
    expect(byHand[0]).toEqual({ url: U, opened_on: '2026-12-23', sha256: 'h' });
  });
  it('without the list the same page is requested and holds the blank, as before', async () => {
    const loads = vi.fn(async () => true);
    const { live, byHand } = await examineOldSources([U], new Map(), loads);
    expect(loads).toHaveBeenCalledWith(U);
    expect(check([U], live)?.check_id).toBe('blank-unexamined-fallback');
    expect(byHand).toEqual([]);
  });
  it('another spelling of the address, or another page, is still requested and still holds the blank', async () => {
    const other = `${U}ouse`;
    const { live } = await examineOldSources([U, other], hand, async () => true);
    expect(check([U, other], live)?.what).toContain(other);
    expect(check([U, other], live)?.what).toMatch(/did not examine 1 of/);
  });
});

describe('handOpenedCited', () => {
  it('names a listed address the batch cites, which the verifier would request', () => {
    const hand = new Map([[U, { opened_on: '2026-12-23', sha256: 'h' }]]);
    expect(handOpenedCited(hand, ['https://ok.example/x', ` ${U}`])).toEqual([U]);
    expect(handOpenedCited(hand, ['https://ok.example/x'])).toEqual([]);
  });
});
