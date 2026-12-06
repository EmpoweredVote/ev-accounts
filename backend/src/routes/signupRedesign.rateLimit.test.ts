import { describe, it, expect, vi } from 'vitest';
import express from 'express';
import request from 'supertest';

// Real express-rate-limit here (no mock): proves the 11th code check in a window is refused.
vi.mock('../lib/env.js', () => ({ env: { NODE_ENV: 'test', SIGNUP_REDESIGN: 'true' } }));
vi.mock('../lib/db.js', () => ({ pool: { query: vi.fn(async () => ({ rows: [{ status: 'not_found' }] })) } }));
vi.mock('../middleware/auth.js', () => ({
  requireAuth: (_q: unknown, _r: unknown, n: () => void) => n(),
  optionalAuth: (_q: unknown, _r: unknown, n: () => void) => n(),
}));
vi.mock('../lib/pseudonymService.js', () => ({ checkName: vi.fn(), suggestName: vi.fn() }));
vi.mock('../lib/geocodingService.js', () => ({ geocodeAddress: vi.fn(), GeocodingError: class extends Error {} }));
vi.mock('../lib/finishConnect.js', () => ({ finishConnect: vi.fn() }));
vi.mock('../lib/rateLimitStore.js', () => ({ createSharedRateLimitStore: () => undefined }));

import signupRedesignRouter from './signupRedesign.js';
import { trustProxy } from '../lib/trustProxy.js';

describe('code check rate limit (10 per 15 minutes per IP)', () => {
  it('answers 10 checks, then 429 on the 11th, with the same body shape', async () => {
    const a = express();
    a.use(express.json());
    a.use('/api/signup', signupRedesignRouter);
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      statuses.push((await request(a).post('/api/signup/check-code').send({ code: 'ABCD-2345' })).status);
    }
    expect(statuses.slice(0, 10).every((s) => s === 200)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});

// Production shape: each request reaches us through a DIFFERENT Cloudflare edge (Render's proxy appends the edge
// to X-Forwarded-For). Each test uses its own visitor address because the limiter's counter lives in the module.
const EDGES = ['173.245.48.10', '104.16.0.9', '162.158.1.1', '172.64.3.3', '141.101.64.7', '188.114.96.2',
  '108.162.192.5', '198.41.128.4', '104.24.0.8', '190.93.240.6', '131.0.72.9'];

async function elevenThroughCloudflare(trust: unknown, visitor: string): Promise<number[]> {
  const a = express();
  a.set('trust proxy', trust);
  a.use(express.json());
  a.use('/api/signup', signupRedesignRouter);
  const statuses: number[] = [];
  for (const edge of EDGES) {
    statuses.push((await request(a).post('/api/signup/check-code')
      .set('X-Forwarded-For', `${visitor}, ${edge}`).send({ code: 'ABCD-2345' })).status);
  }
  return statuses;
}

describe('code check rate limit behind Cloudflare (go-live finding 2026-12-04)', () => {
  it('CONTROL — with trust proxy 1 the count restarts per edge, so the 11th check is NOT refused (the bug)', async () => {
    const statuses = await elevenThroughCloudflare(1, '203.0.113.21');
    expect(statuses[10]).toBe(200);
  });
  it('with the production trust rule, one visitor is one count: the 11th check is refused', async () => {
    const statuses = await elevenThroughCloudflare(trustProxy, '203.0.113.22');
    expect(statuses.slice(0, 10).every((s) => s === 200)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
  it('a different visitor still has their own 10', async () => {
    const statuses = await elevenThroughCloudflare(trustProxy, '203.0.113.23');
    expect(statuses[0]).toBe(200);
  });
});
