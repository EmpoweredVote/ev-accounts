import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pageRequests } from './noPageRequests.js';

describe('--no-page-requests', () => {
  it('refuses before any request and remembers the address', async () => {
    const asked: string[] = [];
    const p = pageRequests(true);
    const f = p.guard(async (u: string) => { asked.push(u); return 'text'; });
    await expect(f('https://example.org/a')).rejects.toThrow('not requested');
    expect(asked).toEqual([]);
    expect([...p.refused]).toEqual(['https://example.org/a']);
  });

  it('changes nothing when the option is off', async () => {
    const p = pageRequests(false);
    expect(await p.guard(async (u: string) => `text of ${u}`)('https://example.org/a')).toBe('text of https://example.org/a');
    expect(p.refused.size).toBe(0);
  });

  it('the verifier puts every page fetch behind it, and never takes a page it did not ask for as a dead one', () => {
    const src = readFileSync('scripts/verify-stance-research.ts', 'utf8');
    expect(src).toMatch(/createPageFetcher\(refusingBarred\(pages\.guard\(fetchSession\.fetch\)\)\)/);
    expect(src).toMatch(/createRevisorAuthorCheck\(pages\.guard\(/);
    expect(src).toMatch(/createHeadingCheck\(refusingBarred\(pages\.guard\(/);
    expect(src).toMatch(/if \(NO_PAGE_REQUESTS\) return true;/);
  });
});
