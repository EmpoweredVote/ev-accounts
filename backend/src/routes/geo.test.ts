import { describe, it, expect, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import geoRouter from './geo.js';
import { resetGeoDatabaseForTests } from '../lib/geoIp.js';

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

afterEach(() => resetGeoDatabaseForTests());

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
});
