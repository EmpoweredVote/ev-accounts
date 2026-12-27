import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const { parseArgs, looksUnfinished } = createRequire(import.meta.url)('./page_window.cjs');

describe('page_window', () => {
  it('reads one address and an absolute folder', () => {
    expect(parseArgs(['open', '01-page', 'https://example.org/a', '--out', '/tmp/x', '--port', '9400'])).toMatchObject({ cmd: 'open', name: '01-page', url: 'https://example.org/a', out: '/tmp/x', port: 9400 });
  });
  it.each([
    [['open', '01', 'https://example.org/a']],
    [['open', '01', 'https://example.org/a', '--out', 'relative']],
    [['open', '../01', 'https://example.org/a', '--out', '/tmp/x']],
    [['open', '01', 'example.org', '--out', '/tmp/x']],
    [['window']],
    [['window', '--profile', '../shared']],
    [['loop', 'list.tsv']],
    [['open', '01', 'https://example.org/a', '--out', '/tmp/x', '--all', 'yes']],
  ])('refuses %j', (args) => { expect(() => parseArgs(args)).toThrow(); });
  it('waits longer for a 202 or a page with almost no text, and not for a full page', () => {
    expect(looksUnfinished(202, 5000)).toBe(true);
    expect(looksUnfinished(200, 12)).toBe(true);
    expect(looksUnfinished(200, 5000)).toBe(false);
  });
});
