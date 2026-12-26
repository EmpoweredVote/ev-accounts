import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BARRED_SITES, isBarredSite, refusingBarred } from './barredSites.js';

const PAGE = 'https://ivoterguide.com/candidate/1/race/2/election/3';

describe('barred sites', () => {
  it('knows the site, its subdomains and nothing that only looks like it', () => {
    expect([PAGE, ` ${PAGE} `, 'https://www.ivoterguide.com/x', 'https://IVOTERGUIDE.com'].map(isBarredSite)).toEqual([true, true, true, true]);
    expect(['https://notivoterguide.com/x', 'https://example.org/?u=ivoterguide.com', 'no address'].map(isBarredSite)).toEqual([false, false, false]);
  });

  it('refuses before any request, with the code the verifier reads, and passes other pages on', async () => {
    const asked: string[] = [];
    const f = refusingBarred(async (u: string) => { asked.push(u); return 'text'; });
    await expect(f(PAGE)).rejects.toMatchObject({ code: 'robots_disallowed' });
    expect(asked).toEqual([]);
    expect(await f('https://example.org/a')).toBe('text');
    expect(asked).toEqual(['https://example.org/a']);
  });

  it('the Python list is the same', () => {
    const out = execFileSync('python3', ['-c', 'import sys, json; sys.path.insert(0, "scripts/stage5"); import _barred as b; print(json.dumps([b.BARRED_SITES, b.is_barred(sys.argv[1]), b.is_barred("https://example.org/")]))', PAGE], { encoding: 'utf8' });
    expect(JSON.parse(out)).toEqual([BARRED_SITES, true, false]);
  });

  // Each of these requests cited pages. A new fetch call in one of them must go through the guard too.
  it.each([
    ['scripts/verify-stance-research.ts', /createPageFetcher\(refusingBarred\(/, /createPageFetcher\(fetchSession\.fetch\)/],
    ['scripts/verify-stance-research.ts', /createHeadingCheck\(refusingBarred\(/, /createHeadingCheck\(async/],
    ['scripts/topic-stage5-write.ts', /refusePassagesNotOnPage\(planned, refusingBarred\(fetchPage\)\)/, /refusePassagesNotOnPage\(planned, fetchPage\)/],
    ['scripts/stage5/fallback-fetch.ts', /refusingBarred<any>\(/, /await s\.fetch\(/],
    ['scripts/stage5/build_evidence.py', /if is_barred\(url\): return None/, /^$/],
  ])('%s asks the guard first', (file, wanted, bare) => {
    const src = readFileSync(file, 'utf8');
    expect(src).toMatch(wanted);
    expect(src).not.toMatch(bare);
  });
});
