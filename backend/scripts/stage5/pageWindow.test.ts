import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const { parseArgs, looksUnfinished, manifestLine, wallOf } = createRequire(import.meta.url)('./page_window.cjs');

const ID = '1f6efcdf-be32-42d5-82c9-cabd050085d1';
const FOR = ['--topic', 'fossil-fuels', '--people', ID];

describe('page_window', () => {
  it('reads one address and an absolute folder', () => {
    expect(parseArgs(['open', '01-page', 'https://example.org/a', '--out', '/tmp/x', '--port', '9400', ...FOR])).toMatchObject({ cmd: 'open', name: '01-page', url: 'https://example.org/a', out: '/tmp/x', port: 9400 });
  });
  it.each([
    [['open', '01', 'https://example.org/a', '--out', '/tmp/x']],
    [['open', '01', 'https://example.org/a', '--out', '/tmp/x', '--topic', 'fossil-fuels', '--people', 'nobody']],
    [['open', '01', 'https://example.org/a', ...FOR]],
    [['open', '01', 'https://example.org/a', '--out', 'relative', ...FOR]],
    [['open', '../01', 'https://example.org/a', '--out', '/tmp/x', ...FOR]],
    [['open', '01', 'example.org', '--out', '/tmp/x', ...FOR]],
    [['window']],
    [['window', '--profile', '../shared']],
    [['loop', 'list.tsv']],
    [['open', '01', 'https://example.org/a', '--out', '/tmp/x', ...FOR, '--all', 'yes']],
  ])('refuses %j', (args) => { expect(() => parseArgs(args)).toThrow(); });
  it('reads a search on a council page', () => {
    expect(parseArgs(['search', 's1', 'https://x.legistar.com/Legislation.aspx', '--words', 'oil drilling', '--year', 'All Years', '--out', '/tmp/x'])).toMatchObject({ cmd: 'search', words: 'oil drilling', year: 'All Years' });
  });
  it.each([
    [['search', 's1', 'https://x.legistar.com/Legislation.aspx', '--out', '/tmp/x']],
    [['search', 's1', 'https://x.legistar.com/Calendar.aspx', '--words', 'oil', '--out', '/tmp/x']],
    [['search', 's1', 'https://x.legistar.com/Legislation.aspx', '--words', 'oil', '--out', 'relative']],
    [['open', '01', 'https://example.org/a', '--out', '/tmp/x', ...FOR, '--words', 'oil']],
  ])('refuses the search %j', (args) => { expect(() => parseArgs(args)).toThrow(); });
  it('writes the manifest line saved_pages.py takes', () => {
    expect(manifestLine('/tmp/x/01.txt', { people: `${ID}, ${ID}`, topic: 'guns' }, 'https://example.org/a', '2026-12-27')).toBe(`/tmp/x/01.txt\thttps://example.org/a\t${ID} ${ID}\tguns\topened in a visible browser window (page_window.cjs)\t2026-12-27\n`);
  });
  it('waits longer for a 202 or a page with almost no text, and not for a full page', () => {
    expect(looksUnfinished(202, 5000)).toBe(true);
    expect(looksUnfinished(200, 12)).toBe(true);
    expect(looksUnfinished(200, 5000)).toBe(false);
  });
  it.each([
    ['a human check that answers 200', 200, 'Security', "Let's confirm you are human  Complete the security check before continuing. This step verifies that you are not a bot"],
    ['a Cloudflare wait page', 403, 'Just a moment...', 'Verifying you are human. This may take a few seconds.'],
    ['a block page', 403, 'Attention Required!', 'Sorry, you have been blocked You are unable to access example.com'],
    ['a short error page', 404, 'Not found', 'HTTP Error 404.0 - Not Found'],
  ])('calls %s a wall', (_what, status, title, text) => { expect(wallOf(status, title, text)).toBeTruthy(); });
  it('judges by the words: a 403 with the whole article is the article, and a long page may speak of robots', () => {
    const article = 'The senator testified for the marriage bill. '.repeat(120);
    expect(wallOf(403, 'Senator testifies', article)).toBe('');
    expect(wallOf(200, 'Council minutes', `${article} Residents asked how the site can verify you are human.`)).toBe('');
    expect(wallOf(200, 'Short bio', 'Council Member, District 7. Elected 2020.')).toBe('');
  });
});
