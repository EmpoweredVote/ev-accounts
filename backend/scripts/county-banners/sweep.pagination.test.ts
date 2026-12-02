/**
 * Two defects that both hid inside one Commons response shape.
 *
 * 🔴 THE HANG. `filesIn` paged with `for(;;) { ...; cont = d.continue }`. MediaWiki's `continue`
 * object mixes EVERY module's continuation, and `prop=imageinfo` adds `iistart` — the next OLD
 * REVISION of a re-uploaded file. Fed back, it returns the same revision with the same token, for
 * ever. Measured 2026-12-02 against Commons on Category:Samuel J. Vining, reached from Randolph
 * County, Indiana, which never completed on any sweep of the state:
 *
 *     page 1  1 file  continue={"iistart":"2012-12-12T03:53:59Z","continue":"||"}
 *     page 2  1 file  continue={"iistart":"2012-12-12T03:53:59Z","continue":"||"}   <- IDENTICAL
 *
 * Every request is HTTP 200 in milliseconds, so the per-request deadline cannot see it and it
 * reads from outside as a slow county.
 *
 * 🔴 THE TRUNCATION. `author` was `Artist.value.slice(0, 120)` — a cut through HTML, where the
 * name sits after the markup. Of Indiana's 289 shortlisted files, 67 hit the cap: 41 lost the
 * credit entirely and 26 produced a partial name that reads as a whole one.
 */
import { describe, it, expect } from 'vitest';
import { sweepCategories, type ApiFn } from './sweep.js';

const FILE = {
  title: 'File:One.jpg',
  imageinfo: [{ url: 'https://u/one', width: 2000, height: 1200, extmetadata: { LicenseShortName: { value: 'CC BY 4.0' }, Artist: { value: 'A Photographer' } } }],
};

/** Counts calls and refuses to loop for ever, so a regression fails instead of hanging the suite. */
function countingApi(reply: (p: Record<string, string | number>, n: number) => unknown, cap = 25): { api: ApiFn; calls: () => number } {
  let n = 0;
  return {
    calls: () => n,
    api: async (p) => {
      n += 1;
      if (n > cap) throw new Error(`UNBOUNDED: ${cap} calls and still paging`);
      return reply(p, n);
    },
  };
}

describe('filesIn pagination', () => {
  it('stops when the only continuation left belongs to imageinfo, not to the generator', async () => {
    // Exactly the Samuel J. Vining response: one file, and an iistart that never moves.
    const { api, calls } = countingApi((p) =>
      p.cmtype === 'subcat'
        ? { query: { categorymembers: [] } }
        : { query: { pages: [FILE] }, continue: { iistart: '2012-12-12T03:53:59Z', continue: '||' } });

    const out = await sweepCategories(['Category:Root'], { api });

    expect(out).toHaveLength(1);
    // One subcat call, one file call. The old code made the file call for ever.
    expect(calls()).toBeLessThanOrEqual(3);
  });

  it('still follows a REAL generator continuation, so the fix does not cost recall', async () => {
    const { api } = countingApi((p, n) => {
      if (p.cmtype === 'subcat') return { query: { categorymembers: [] } };
      // Page 1 carries gcmcontinue AND imageinfo's own token; page 2 carries neither.
      return n === 2
        ? { query: { pages: [{ ...FILE, title: 'File:Page1.jpg' }] }, continue: { gcmcontinue: 'next|page', iistart: '2012-12-12T03:53:59Z', continue: 'gcmcontinue||' } }
        : { query: { pages: [{ ...FILE, title: 'File:Page2.jpg' }] } };
    });

    const out = await sweepCategories(['Category:Root'], { api });

    expect(out.map((f) => f.title).sort()).toEqual(['File:Page1.jpg', 'File:Page2.jpg']);
  });

  it('passes the generator token back and does NOT pass imageinfo state back', async () => {
    const sent: Array<Record<string, string | number>> = [];
    const { api } = countingApi((p, n) => {
      if (p.cmtype === 'subcat') return { query: { categorymembers: [] } };
      sent.push(p);
      return n === 2
        ? { query: { pages: [FILE] }, continue: { gcmcontinue: 'tok-2', iistart: 'SHOULD-NOT-COME-BACK', continue: 'gcmcontinue||' } }
        : { query: { pages: [] } };
    });

    await sweepCategories(['Category:Root'], { api });

    expect(sent).toHaveLength(2);
    expect(sent[1].gcmcontinue).toBe('tok-2');
    expect(sent[1].iistart).toBeUndefined();
  });
});

describe('author is the credit, and a cap must not cut the name out of it', () => {
  /** A real Commons Artist value: 165 characters, with the name after 120 characters of markup. */
  const REAL = '<a href="//commons.wikimedia.org/w/index.php?title=User:Stickman42&amp;action=edit&amp;redlink=1" class="new" title="User:Stickman42 (page does not exist)">Stickman42</a>';

  const sweepOne = async (artist: string) => {
    const api: ApiFn = async (p) => (p.cmtype === 'subcat'
      ? { query: { categorymembers: [] } }
      : { query: { pages: [{ ...FILE, imageinfo: [{ ...FILE.imageinfo[0], extmetadata: { LicenseShortName: { value: 'CC BY-SA 4.0' }, Artist: { value: artist } } }] }] } });
    const [f] = await sweepCategories(['Category:Root'], { api });
    return f.author ?? '';
  };

  const credit = (a: string) => a.replace(/<[^>]*>/g, ' ').replace(/<[^>]*$/, ' ').replace(/\s+/g, ' ').trim();

  it('keeps a real Artist value whole, so the name survives the strip', async () => {
    expect(REAL.length).toBeGreaterThan(120);       // the old cap would have cut here
    const stored = await sweepOne(REAL);
    expect(stored).toBe(REAL);
    expect(credit(stored)).toBe('Stickman42');       // the old cap produced '' for this exact file
  });

  it('degrades a pathological value to the READABLE credit, never to a severed tag', async () => {
    const huge = `<a href="${'x'.repeat(3000)}" title="t">Jane Roe</a>`;
    const stored = await sweepOne(huge);
    expect(stored).toBe('Jane Roe');
    expect(stored).not.toContain('<');
  });

  it('leaves a plain-text Artist exactly as Commons gave it', async () => {
    expect(await sweepOne('Jane Roe')).toBe('Jane Roe');
  });
});
