import { describe, it, expect, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import geoRouter from './geo.js';
import { resetGeoDatabaseForTests } from '../lib/geoIp.js';
import { pendingReachForTests, resetReachForTests } from '../lib/reachCounter.js';

const RECORD = {
  city: { names: { en: 'Bloomington' } },
  country: { iso_code: 'US' },
  location: { latitude: 39.1653, longitude: -86.5264 },
  subdivisions: [{ names: { en: 'Indiana' } }],
};

function appWithIp(ip: string) {
  const app = express();
  app.set('trust proxy', true);
  app.use('/api/geo', geoRouter);
  return { app, ip };
}

afterEach(() => { resetGeoDatabaseForTests(); resetReachForTests(); });

describe('GET /api/geo', () => {
  it('returns only country, region and city for the caller', async () => {
    resetGeoDatabaseForTests({ get: () => RECORD });
    const { app, ip } = appWithIp('129.79.1.1');
    const res = await request(app).get('/api/geo').set('X-Forwarded-For', ip);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ country: 'US', region: 'Indiana', city: 'Bloomington' });
    expect(JSON.stringify(res.body)).not.toContain(ip);
    expect(res.headers['cache-control']).toBe('private, max-age=3600');
  });

  it('returns nulls before the database loads', async () => {
    const { app, ip } = appWithIp('129.79.1.1');
    const res = await request(app).get('/api/geo').set('X-Forwarded-For', ip);
    expect(res.body).toEqual({ country: null, region: null, city: null });
  });

  it('adds one to the reach total for a browser, and none for a bot', async () => {
    resetGeoDatabaseForTests({ get: () => RECORD });
    const { app, ip } = appWithIp('129.79.1.1');
    await request(app).get('/api/geo').set('X-Forwarded-For', ip).set('User-Agent', 'Mozilla/5.0 (Macintosh)');
    await request(app).get('/api/geo').set('X-Forwarded-For', ip).set('User-Agent', 'Googlebot/2.1');
    const pending = pendingReachForTests();
    expect(Object.values(pending)).toEqual([1]);
    expect(Object.keys(pending)[0]).toMatch(/^\d{4}-\d{2}-\d{2}\|US\|Indiana\|Bloomington$/);
  });
});
