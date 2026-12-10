import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import {
  commonsApi, CommonsBlockedError, USER_AGENT,
  retryAfterMs, rateLimitWaitMs, currentPacingMs, resetPacing, fetchResource,
} from './commonsClient.js';

function stubFetch(responses: Array<{ status: number; body: string; retryAfter?: string }>) {
  let i = 0;
  const spy = vi.fn(async () => {
    const r = responses[Math.min(i++, responses.length - 1)];
    return {
      status: r.status,
      ok: r.status >= 200 && r.status < 300,
      text: async () => r.body,
      headers: { get: (n: string) => (n.toLowerCase() === 'retry-after' ? r.retryAfter ?? null : null) },
    } as unknown as Response;
  });
  vi.stubGlobal('fetch', spy);
  return spy;
}
const JSON_OK = JSON.stringify({ query: { pages: [] } });

beforeEach(() => { resetPacing(); });
afterEach(() => { vi.unstubAllGlobals(); resetPacing(); });

describe('commonsApi', () => {
  it('retries on 429 and succeeds', async () => {
    const f = stubFetch([{ status: 429, body: '' }, { status: 429, body: '' }, { status: 200, body: JSON_OK }]);
    await expect(commonsApi({ action: 'query' }, { backoffMs: 0 })).resolves.toEqual({ query: { pages: [] } });
    expect(f).toHaveBeenCalledTimes(3);
  });

  it('throws CommonsBlockedError when a 200 body is a WAF challenge, not JSON', async () => {
    stubFetch([{ status: 200, body: '<html><body>Checking your browser</body></html>' }]);
    await expect(commonsApi({ action: 'query' }, { backoffMs: 0 })).rejects.toBeInstanceOf(CommonsBlockedError);
  });

  it('gives up after 4 attempts and throws, never returning an empty result', async () => {
    const f = stubFetch([{ status: 503, body: '' }]);
    await expect(commonsApi({ action: 'query' }, { backoffMs: 0 })).rejects.toThrow();
    expect(f).toHaveBeenCalledTimes(4);
  });
});

/**
 * 🔴 THE REGRESSION THESE GUARD. Four attempts of linear backoff — twelve seconds in all,
 * with `Retry-After` unread — emptied Alameda, Los Angeles, Orange, San Diego and Santa
 * Clara on the California sweep of 2026-12-05/06. Each wrote out `candidates: []` and was
 * indistinguishable from a county holding no photographs.
 */
describe('commonsApi — rate limiting is an instruction, not a fault', () => {
  it('spends more attempts on a sustained 429 than on an ordinary failure', async () => {
    const f = stubFetch([{ status: 429, body: '' }]);
    await expect(commonsApi({ action: 'query' }, { backoffMs: 0 })).rejects.toThrow(/429/);
    // 8 for a rate limit, where a 503 gets 4.
    expect(f).toHaveBeenCalledTimes(8);
  });

  it('survives a run of rate limits that the old four-attempt budget would have failed', async () => {
    const f = stubFetch([
      { status: 429, body: '' }, { status: 429, body: '' }, { status: 429, body: '' },
      { status: 429, body: '' }, { status: 429, body: '' }, { status: 200, body: JSON_OK },
    ]);
    await expect(commonsApi({ action: 'query' }, { backoffMs: 0 })).resolves.toEqual({ query: { pages: [] } });
    expect(f).toHaveBeenCalledTimes(6);
  });

  it('slows the whole run down after a 429, and does not snap straight back', async () => {
    expect(currentPacingMs()).toBe(120);
    stubFetch([{ status: 429, body: '' }, { status: 200, body: JSON_OK }]);
    await commonsApi({ action: 'query' }, { backoffMs: 0 });
    const afterLimit = currentPacingMs();
    expect(afterLimit).toBeGreaterThan(120);
    // One good answer must not undo the lesson.
    stubFetch([{ status: 200, body: JSON_OK }]);
    await commonsApi({ action: 'query' }, { backoffMs: 0 });
    expect(currentPacingMs()).toBe(afterLimit);
  });

  it('treats a 200 {"error":{"code":"ratelimited"}} as a rate limit too, not just a throw', async () => {
    stubFetch([{ status: 200, body: JSON.stringify({ error: { code: 'ratelimited', info: 'slow down' } }) }]);
    await expect(commonsApi({ action: 'query' }, { backoffMs: 0 })).rejects.toThrow(/ratelimited/);
    expect(currentPacingMs()).toBeGreaterThan(120);
  });
});

describe('retryAfterMs', () => {
  it('reads a delay given in seconds', () => {
    expect(retryAfterMs({ headers: { get: () => '30' } })).toBe(30_000);
  });

  it('reads a delay given as an HTTP date', () => {
    const when = new Date(Date.now() + 45_000).toUTCString();
    const ms = retryAfterMs({ headers: { get: () => when } })!;
    expect(ms).toBeGreaterThan(40_000);
    expect(ms).toBeLessThanOrEqual(46_000);
  });

  it('caps an absurd delay rather than parking the sweep for an hour', () => {
    expect(retryAfterMs({ headers: { get: () => '99999' } })).toBe(120_000);
  });

  it('returns null for a missing or unparseable header, and never throws on a stub with no headers', () => {
    expect(retryAfterMs({ headers: { get: () => null } })).toBeNull();
    expect(retryAfterMs({ headers: { get: () => 'soon-ish' } })).toBeNull();
    expect(retryAfterMs({})).toBeNull();
  });
});

describe('USER_AGENT', () => {
  it('names a client and a purpose', () => {
    expect(USER_AGENT).toMatch(/EmpoweredVote/);
  });
  it('carries no personal contact details', () => {
    expect(USER_AGENT).not.toMatch(/@/);
  });
});

describe('commonsApi — a 200 that parses but carries an error', () => {
  it('throws rather than returning an error object that reads downstream as "no files"', async () => {
    stubFetch([{ status: 200, body: JSON.stringify({ error: { code: 'ratelimited', info: 'slow down' } }) }]);
    await expect(commonsApi({ action: 'query' }, { backoffMs: 0 })).rejects.toThrow(/ratelimited/);
  });
});

/**
 * 🔴🔴 THE REGRESSION THESE GUARD. The 429 work of 2026-12-06 reached `commonsApi` and
 * stopped there. The image download that writes a review frame, and the caption lane's page
 * read, both still called `fetchWithDeadline` raw -- so a rate limit on either was an outright
 * loss with no retry. Measured 2026-12-07 on California: 120 originals requested back to back,
 * 85 LOST TO HTTP 429. Each loss is an option the operator is shown with no picture.
 */
describe('fetchResource — the media and page lanes obey a rate limit too', () => {
  it('retries a 429 and returns the response that finally arrives', async () => {
    const f = stubFetch([{ status: 429, body: '' }, { status: 429, body: '' }, { status: 200, body: 'bytes' }]);
    const res = await fetchResource('https://upload.wikimedia.org/a.jpg', { backoffMs: 0 });
    expect(res.status).toBe(200);
    expect(f).toHaveBeenCalledTimes(3);
  });

  it('spends the larger rate-limit budget, not an ordinary failure’s four attempts', async () => {
    const f = stubFetch([{ status: 429, body: '' }]);
    await expect(fetchResource('https://upload.wikimedia.org/a.jpg', { backoffMs: 0 })).rejects.toThrow(/429/);
    expect(f).toHaveBeenCalledTimes(8);
  });

  it('slows the whole run down after a 429, so the API lane goes gently too', async () => {
    stubFetch([{ status: 429, body: '' }, { status: 200, body: 'bytes' }]);
    const before = currentPacingMs();
    await fetchResource('https://upload.wikimedia.org/a.jpg', { backoffMs: 0 });
    expect(currentPacingMs()).toBeGreaterThan(before);
  });

  // 🔴 A 404 IS AN ANSWER, NOT A WAIT. Retrying it would spend eight attempts on a file that
  // is gone, and flattening it into the rate-limit error would hide which of the two happened.
  it('returns a 404 at once rather than retrying it', async () => {
    const f = stubFetch([{ status: 404, body: '' }]);
    const res = await fetchResource('https://upload.wikimedia.org/gone.jpg', { backoffMs: 0 });
    expect(res.status).toBe(404);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('retries a refused connection, and names the url when the budget is spent', async () => {
    const f = vi.fn(async () => { throw new Error('ECONNREFUSED'); });
    vi.stubGlobal('fetch', f);
    await expect(fetchResource('https://upload.wikimedia.org/a.jpg', { backoffMs: 0 }))
      .rejects.toThrow(/ECONNREFUSED.*upload\.wikimedia\.org/s);
    expect(f).toHaveBeenCalledTimes(4);
  });

  // 🔴 TWELVE SECONDS OF BACKOFF ON A ROW THAT COULD NEVER WORK. Retrying an unparseable
  // url turns a data fault into a sweep that merely looks slow -- the exact failure this
  // client exists to remove. It is refused before the first attempt.
  it('refuses an unparseable url outright rather than retrying it', async () => {
    const f = stubFetch([{ status: 200, body: 'bytes' }]);
    await expect(fetchResource('u', { backoffMs: 0 })).rejects.toThrow(/not a fetchable url/);
    expect(f).not.toHaveBeenCalled();
  });

  it('sends the pipeline’s User-Agent, which is what keeps Wikimedia answering at all', async () => {
    const f = stubFetch([{ status: 200, body: 'bytes' }]);
    await fetchResource('https://upload.wikimedia.org/a.jpg', { backoffMs: 0 });
    expect(f.mock.calls[0][1]).toMatchObject({ headers: { 'User-Agent': USER_AGENT } });
  });
});

/**
 * ⚠ ONE PLACE DECIDES THE WAIT. Two would drift, and each lane would look correct alone while
 * the run as a whole obeyed two rules about one limiter.
 */
describe('rateLimitWaitMs', () => {
  it('prefers Wikimedia’s own Retry-After to our guess', () => {
    expect(rateLimitWaitMs({ headers: { get: () => '7' } }, 4)).toBe(7000);
  });

  it('backs off exponentially when Wikimedia does not say', () => {
    const headers = { get: () => null };
    expect(rateLimitWaitMs({ headers }, 1)).toBe(5000);
    expect(rateLimitWaitMs({ headers }, 2)).toBe(10_000);
    expect(rateLimitWaitMs({ headers }, 3)).toBe(20_000);
  });

  it('caps the guess rather than parking the sweep for an hour', () => {
    expect(rateLimitWaitMs({ headers: { get: () => null } }, 20)).toBe(120_000);
  });
});
