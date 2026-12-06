import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import express from 'express';
import request from 'supertest';
import { trustProxy, CLOUDFLARE_RANGES } from './trustProxy.js';

// Production path: visitor -> Cloudflare -> Render's proxy -> this app. Render's proxy is the socket peer (hop 0)
// and appends the address that reached it — a Cloudflare edge — to X-Forwarded-For. supertest connects from
// 127.0.0.1, which stands in for Render's proxy here.
function appWith(setting: unknown) {
  const a = express();
  a.set('trust proxy', setting);
  a.get('/ip', (req, res) => { res.json({ ip: req.ip }); });
  return a;
}
const ipFor = async (setting: unknown, xff: string) =>
  (await request(appWith(setting)).get('/ip').set('X-Forwarded-For', xff)).body.ip as string;

describe('trustProxy: req.ip is the visitor, not a Cloudflare edge', () => {
  it('CONTROL — the old setting (1) returns the Cloudflare edge, which changes request to request (the 2026-12-04 bug)', async () => {
    expect(await ipFor(1, '203.0.113.5, 173.245.48.10')).toBe('173.245.48.10');
    expect(await ipFor(1, '203.0.113.5, 104.16.0.9')).toBe('104.16.0.9');
  });

  it('through Cloudflare: the visitor address, whichever edge carried it', async () => {
    expect(await ipFor(trustProxy, '203.0.113.5, 173.245.48.10')).toBe('203.0.113.5');
    expect(await ipFor(trustProxy, '203.0.113.5, 104.16.0.9')).toBe('203.0.113.5');
  });

  it('a visitor cannot pick their own address by sending X-Forwarded-For through Cloudflare', async () => {
    // Cloudflare appends the real visitor after whatever the visitor sent.
    expect(await ipFor(trustProxy, '6.6.6.6, 203.0.113.5, 173.245.48.10')).toBe('203.0.113.5');
  });

  it('bypassing Cloudflare (the onrender.com host) gives the real sender, not a forged header', async () => {
    // Render appends the address that reached it: the sender. That is not a Cloudflare range, so it is not trusted.
    expect(await ipFor(trustProxy, '6.6.6.6, 198.51.100.7')).toBe('198.51.100.7');
    // ...even when the forged entry claims to be a Cloudflare edge.
    expect(await ipFor(trustProxy, '6.6.6.6, 173.245.48.10, 198.51.100.7')).toBe('198.51.100.7');
  });

  it('IPv6 Cloudflare edges and IPv4-mapped addresses are recognised', async () => {
    expect(await ipFor(trustProxy, '2001:db8::1, 2606:4700::1')).toBe('2001:db8::1');
    expect(await ipFor(trustProxy, '203.0.113.5, ::ffff:162.158.1.1')).toBe('203.0.113.5');
  });

  it('the range list is the full published list (15 IPv4 + 7 IPv6, cloudflare.com/ips, 2026-12-04)', () => {
    expect(CLOUDFLARE_RANGES.filter((r) => r.includes('.'))).toHaveLength(15);
    expect(CLOUDFLARE_RANGES.filter((r) => r.includes(':'))).toHaveLength(7);
  });

  it('an address just outside a range is not trusted', async () => {
    // 173.245.48.0/20 ends at 173.245.63.255.
    expect(await ipFor(trustProxy, '203.0.113.5, 173.245.64.1')).toBe('173.245.64.1');
  });
});

describe('the server uses it', () => {
  it("index.ts sets 'trust proxy' to trustProxy, and nowhere to a hop count", () => {
    const src = readFileSync(new URL('../index.ts', import.meta.url), 'utf8');
    expect(src).toContain("app.set('trust proxy', trustProxy);");
    expect(src).not.toMatch(/app\.set\('trust proxy',\s*\d/);
  });
});
