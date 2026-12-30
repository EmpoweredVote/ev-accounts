import { describe, expect, it } from 'vitest';
import { createVerificationFetchSession } from './verificationFetch.js';

const URL_A = 'https://www.legislature.example.gov/legislation/135/hb440';
const URL_B = 'https://www.legislature.example.gov/legislation/135/sb336';
const LIVE = 'Primary Sponsors and cosponsors of the live page. '.repeat(30);
const OLD = 'An older archived copy of the same page. '.repeat(30);

/** A session whose live tier gives `answers` in turn; counts every request and wait. */
function session(answers: (string | Error)[], waits?: number[]) {
  const seen = { live: 0, wayback: 0, slept: [] as number[] };
  const none = async () => null;
  const s = createVerificationFetchSession({
    barsClaude: async () => false, robotsAllows: async () => true, congressAdapter: none, igaAdapter: none, maRollCallAdapter: none, stateRollCallAdapter: none,
    httpFetch: async () => { const a = answers[Math.min(seen.live++, answers.length - 1)]; if (a instanceof Error) throw a; return a; },
    wayback: async () => { seen.wayback++; return OLD; },
    sleep: async (ms) => { seen.slept.push(ms); },
    ...(waits ? { liveRetryWaitsMs: waits } : {}),
  });
  return { s, seen };
}
const busy = () => new Error('HTTP 429');

describe('a live site that answers 429', () => {
  it('is asked again after a wait, so the live page is read and not an archived copy', async () => {
    const { s, seen } = session([busy(), busy(), LIVE], [10, 20, 30]);
    expect(await s.fetch(URL_A)).toBe(LIVE);
    expect(seen).toEqual({ live: 3, wayback: 0, slept: [10, 20] });
  });

  it('is not waited for again once every wait is used up', async () => {
    const { s, seen } = session([busy()], [10]);
    expect(await s.fetch(URL_A)).toBe(OLD);
    expect(await s.fetch(URL_B)).toBe(OLD);
    expect(seen).toEqual({ live: 3, wayback: 2, slept: [10] });
  });

  it('is never waited for without waits (a request handler), nor on another error', async () => {
    const plain = session([busy()]);
    expect(await plain.s.fetch(URL_A)).toBe(OLD);
    expect(plain.seen.slept).toEqual([]);
    const gone = session([new Error('HTTP 404')], [10]);
    expect(await gone.s.fetch(URL_A)).toBe(OLD);
    expect(gone.seen.slept).toEqual([]);
  });
});
