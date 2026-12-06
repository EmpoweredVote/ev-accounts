/**
 * The deadline on every outbound fetch — the guard with no coverage until now.
 *
 * 🔴 WHY THIS FILE EXISTS. Node's fetch has NO default timeout, and none of this pipeline's three
 * fetches passed one. A single stalled connection therefore wedged a whole state sweep forever:
 * the process stayed alive, the event loop stayed busy, nothing was written and no exit code ever
 * came. Measured on the Indiana sweep 2026-12-01 — 67 of 92 counties done, then silence for 38
 * minutes, twice, with Commons itself answering a hand probe in 0.18s.
 *
 * ⚠ A TEST THAT ONLY PROVES A GOOD CALL SUCCEEDS WOULD HAVE PASSED BEFORE THE FIX. The load-bearing
 * case is the hang, so this server ACCEPTS the connection and then never answers — which is what a
 * stalled hop actually looks like, and what a "connection refused" test would NOT exercise.
 *
 * ⚠ Hermetic on purpose: a non-routable IP such as 10.255.255.1 fails FAST with EHOSTUNREACH on
 * some networks and hangs on others, so a test built on one would assert a different thing
 * depending on where it ran, and would go green for the wrong reason.
 */
import { describe, it, expect, afterAll } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { fetchWithDeadline, DEFAULT_TIMEOUT_MS } from './commonsClient.js';

/** Accepts the socket, reads the request, and then never replies. The real failure shape. */
const blackhole = http.createServer(() => { /* deliberately no response, ever */ });
await new Promise<void>((r) => blackhole.listen(0, '127.0.0.1', r));
const port = (blackhole.address() as AddressInfo).port;

/** Replies immediately. Proves the deadline does not break healthy traffic. */
const healthy = http.createServer((_req, res) => { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('ok'); });
await new Promise<void>((r) => healthy.listen(0, '127.0.0.1', r));
const healthyPort = (healthy.address() as AddressInfo).port;

afterAll(() => { blackhole.close(); healthy.close(); });

describe('fetchWithDeadline', () => {
  it('rejects a connection that is accepted and then never answered', async () => {
    const started = Date.now();
    await expect(fetchWithDeadline(`http://127.0.0.1:${port}/hang`, {}, 400)).rejects.toThrow(/timed out after 400ms/);
    // Not just "it rejected" — it must reject ON THE DEADLINE, not after some other failure.
    expect(Date.now() - started).toBeLessThan(4000);
  });

  it('still lets a healthy request through', async () => {
    const res = await fetchWithDeadline(`http://127.0.0.1:${healthyPort}/ok`, {}, 5000);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('ok');
  });

  it('ships a default deadline, so a caller that passes none cannot hang', () => {
    expect(DEFAULT_TIMEOUT_MS).toBeGreaterThan(0);
    expect(DEFAULT_TIMEOUT_MS).toBeLessThanOrEqual(60_000);
  });
});
