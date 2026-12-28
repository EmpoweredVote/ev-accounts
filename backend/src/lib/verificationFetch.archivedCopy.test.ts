import { describe, expect, it } from 'vitest';
import { createVerificationFetchSession, isArchivedCopyUrl } from './verificationFetch.js';

const COPY = 'https://web.archive.org/web/20260321025842/https://www.example.org/letter.pdf';
const PAGE = 'We ask that no new leases be sold. '.repeat(30);

/** A session whose live tier gives `answers` in turn; counts every request and wait. */
function session(answers: (string | Error)[], waits?: number[], archiveClosed = false) {
  const seen = { live: 0, wayback: 0, slept: [] as number[] };
  const none = async () => null;
  const s = createVerificationFetchSession({
    barsClaude: async () => false, robotsAllows: async () => true, congressAdapter: none, igaAdapter: none, maRollCallAdapter: none, stateRollCallAdapter: none,
    httpFetch: async () => { const a = answers[Math.min(seen.live++, answers.length - 1)]; if (a instanceof Error) throw a; return a; },
    wayback: async () => { seen.wayback++; return null; },
    sleep: async (ms) => { seen.slept.push(ms); },
    archiveClosed,
    ...(waits ? { archiveRetryWaitsMs: waits } : {}),
  });
  return { s, seen };
}

describe('a cited web.archive.org copy', () => {
  it('waits and asks again after 429, and never looks for an archived copy of the copy', async () => {
    const { s, seen } = session([new Error('HTTP 429'), new Error('HTTP 429'), PAGE], [10, 20, 30]);
    expect(await s.fetch(COPY)).toBe(PAGE);
    expect(seen).toEqual({ live: 3, wayback: 0, slept: [10, 20] });
  });

  it('names the 429 when every wait is used up', async () => {
    const { s, seen } = session([new Error('HTTP 429')], [10]);
    await expect(s.fetch(COPY)).rejects.toThrow('HTTP 429');
    expect(seen).toEqual({ live: 2, wayback: 0, slept: [10] });
  });

  it('asks the archive for nothing more after it refused, for a second copy or for a dead page', async () => {
    const { s, seen } = session([new Error('HTTP 429')], [10]);
    await expect(s.fetch(COPY)).rejects.toThrow('HTTP 429');
    await expect(s.fetch(COPY + '?b')).rejects.toThrow('not asked again');
    await expect(s.fetch('https://www.example.org/gone')).rejects.toThrow('all fetch tiers failed');
    expect(seen).toEqual({ live: 3, wayback: 0, slept: [10] });
  });

  it('asks for nothing at all when the session starts closed', async () => {
    const { s, seen } = session([PAGE], [10], true);
    await expect(s.fetch(COPY)).rejects.toThrow('not asked again');
    expect(seen).toEqual({ live: 0, wayback: 0, slept: [] });
  });

  it('does not wait by default, and does not retry a 404', async () => {
    const a = session([new Error('HTTP 429')]);
    await expect(a.s.fetch(COPY)).rejects.toThrow('HTTP 429');
    expect(a.seen).toEqual({ live: 1, wayback: 0, slept: [] });
    const b = session([new Error('HTTP 404')], [10]);
    await expect(b.s.fetch(COPY)).rejects.toThrow('HTTP 404');
    expect(b.seen).toEqual({ live: 1, wayback: 0, slept: [] });
  });

  it('leaves every other page on the usual ladder', async () => {
    const { s, seen } = session([new Error('HTTP 429')], [10]);
    await expect(s.fetch('https://www.example.org/letter.pdf')).rejects.toThrow('all fetch tiers failed');
    expect(seen).toEqual({ live: 1, wayback: 1, slept: [] });
    expect(isArchivedCopyUrl('https://web.archive.org/cdx/search/cdx?url=x')).toBe(false);
  });
});
