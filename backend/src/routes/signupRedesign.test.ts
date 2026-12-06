import { describe, it, expect, vi, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';

const envMock = vi.hoisted(() => ({ env: { NODE_ENV: 'test', SIGNUP_REDESIGN: 'false' } as Record<string, string> }));
const poolQuery = vi.hoisted(() => vi.fn());
const checkName = vi.hoisted(() => vi.fn());
const suggestName = vi.hoisted(() => vi.fn());
const geocode = vi.hoisted(() => vi.fn());
const finish = vi.hoisted(() => vi.fn());

vi.mock('express-rate-limit', () => ({
  default: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));
vi.mock('../lib/env.js', () => envMock);
vi.mock('../lib/db.js', () => ({ pool: { query: poolQuery } }));
vi.mock('../middleware/auth.js', () => ({
  requireAuth: (req: { userId?: string }, _res: unknown, next: () => void) => { req.userId = 'user-1'; next(); },
  optionalAuth: (req: { userId?: string; headers: Record<string, string> }, _res: unknown, next: () => void) => {
    if (req.headers.authorization) req.userId = 'user-1';
    next();
  },
}));
vi.mock('../lib/pseudonymService.js', () => ({ checkName, suggestName }));
vi.mock('../lib/geocodingService.js', () => {
  class GeocodingError extends Error {
    constructor(public readonly code: string, message: string) { super(message); }
  }
  return { geocodeAddress: geocode, GeocodingError };
});
vi.mock('../lib/finishConnect.js', () => ({ finishConnect: finish }));

import signupRedesignRouter from './signupRedesign.js';
import { GeocodingError } from '../lib/geocodingService.js';

function app() {
  const a = express();
  a.use(express.json());
  a.use('/api/signup', signupRedesignRouter);
  return a;
}

beforeEach(() => {
  envMock.env.SIGNUP_REDESIGN = 'true';
  for (const m of [poolQuery, checkName, suggestName, geocode, finish]) m.mockReset();
});

describe('flag off: nothing new is reachable', () => {
  beforeEach(() => { envMock.env.SIGNUP_REDESIGN = 'false'; });

  it('config answers enabled:false', async () => {
    const res = await request(app()).get('/api/signup/config');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ enabled: false });
  });

  for (const path of ['check-code', 'check-address', 'suggest-name', 'check-name', 'finish']) {
    it(`POST /${path} is 404 and runs nothing`, async () => {
      const res = await request(app()).post(`/api/signup/${path}`).send({ code: 'ABCD-2345', name: 'x', address: '1 Main St Town' });
      expect(res.status).toBe(404);
      expect(poolQuery).not.toHaveBeenCalled();
      expect(finish).not.toHaveBeenCalled();
      expect(checkName).not.toHaveBeenCalled();
      expect(geocode).not.toHaveBeenCalled();
    });
  }
});

describe('flag on', () => {
  it('config answers enabled:true', async () => {
    expect((await request(app()).get('/api/signup/config')).body).toEqual({ enabled: true });
  });
  it('an unknown path is still 404', async () => {
    expect((await request(app()).post('/api/signup/nope').send({})).status).toBe(404);
  });
});

describe('POST /check-code', () => {
  it.each(['ok', 'used', 'expired', 'not_found', 'own_code'])('passes the database answer %s through', async (status) => {
    poolQuery.mockResolvedValue({ rows: [{ status }] });
    const res = await request(app()).post('/api/signup/check-code').set('Authorization', 'Bearer t').send({ code: 'abcd-2345' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status });
    expect(poolQuery.mock.calls[0]![1]).toEqual(['ABCD-2345', 'user-1']);
  });
  it('an anonymous caller is passed as null, so own_code can never be asked', async () => {
    poolQuery.mockResolvedValue({ rows: [{ status: 'ok' }] });
    await request(app()).post('/api/signup/check-code').send({ code: 'ABCD-2345' });
    expect(poolQuery.mock.calls[0]![1]).toEqual(['ABCD-2345', null]);
  });
  it('a code that cannot exist never reaches the database', async () => {
    const res = await request(app()).post('/api/signup/check-code').send({ code: 'nope' });
    expect(res.body).toEqual({ status: 'not_found' });
    expect(poolQuery).not.toHaveBeenCalled();
  });
  it('a database failure is a 500 with no detail', async () => {
    poolQuery.mockRejectedValue(new Error('secret connection string'));
    const res = await request(app()).post('/api/signup/check-code').send({ code: 'ABCD-2345' });
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toMatch(/secret/);
  });
});

describe('POST /check-address', () => {
  it('returns the place only, never coordinates', async () => {
    geocode.mockResolvedValue({ lat: 1, lng: 2, matchedAddress: 'x', city: 'Bloomington', state: 'IN' });
    const res = await request(app()).post('/api/signup/check-address').send({ address: '1 Main St, Bloomington IN' });
    expect(res.body).toEqual({ ok: true, city: 'Bloomington', state: 'IN' });
  });
  it.each([['PO_BOX_REJECTED', 422], ['ADDRESS_NOT_FOUND', 422], ['GEOCODER_UNAVAILABLE', 503]])('%s -> %i', async (code, status) => {
    geocode.mockRejectedValue(new GeocodingError(code as never, 'x'));
    const res = await request(app()).post('/api/signup/check-address').send({ address: '1 Main St, Bloomington IN' });
    expect(res.status).toBe(status);
    expect(res.body).toEqual({ code });
  });
  it('a too-short address is a validation error', async () => {
    expect((await request(app()).post('/api/signup/check-address').send({ address: 'x' })).status).toBe(422);
  });
});

describe('names', () => {
  it('suggest returns a name', async () => {
    suggestName.mockResolvedValue('SwiftCedarOtter');
    expect((await request(app()).post('/api/signup/suggest-name').send({})).body).toEqual({ name: 'SwiftCedarOtter' });
  });
  it.each(['available', 'taken', 'blocked', 'bad_shape'])('check-name passes %s through', async (status) => {
    checkName.mockResolvedValue(status);
    expect((await request(app()).post('/api/signup/check-name').send({ name: 'abc' })).body).toEqual({ status });
  });
});

describe('POST /finish', () => {
  const body = { legal_name: 'Ada Lovelace', address: '1 Main St, Bloomington IN', code: 'ABCD-2345', name: 'SwiftCedarOtter', name_source: 'generated' };

  it('success is 201 with the public fields only', async () => {
    finish.mockResolvedValue({ ok: true, displayName: 'SwiftCedarOtter', city: 'Bloomington', state: 'IN', districtsMatched: true, welcomeEmailSent: false });
    const res = await request(app()).post('/api/signup/finish').send(body);
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ ok: true, display_name: 'SwiftCedarOtter', city: 'Bloomington', state: 'IN', districts_matched: true, welcome_email_sent: false });
    expect(finish).toHaveBeenCalledWith({
      userId: 'user-1', legalName: 'Ada Lovelace', address: body.address, code: 'ABCD-2345', name: 'SwiftCedarOtter', nameSource: 'generated',
    });
  });
  it.each([
    ['CODE_NOT_FOUND', 404], ['CODE_USED', 409], ['CODE_EXPIRED', 410], ['OWN_CODE', 403], ['CODE_RESERVED', 403], ['NAME_BLOCKED', 422],
    ['BAD_SHAPE', 422], ['ADDRESS_NOT_FOUND', 422], ['PO_BOX_REJECTED', 422], ['GEOCODER_UNAVAILABLE', 503],
    ['VAULT_FAILED', 500], ['SAVE_FAILED', 500], ['ALREADY_CONNECT', 409],
  ])('%s -> %i', async (code, status) => {
    finish.mockResolvedValue({ ok: false, code });
    const res = await request(app()).post('/api/signup/finish').send(body);
    expect(res.status).toBe(status);
    expect(res.body).toEqual({ code });
  });
  it('NAME_TAKEN comes with a fresh suggestion (D25)', async () => {
    finish.mockResolvedValue({ ok: false, code: 'NAME_TAKEN' });
    suggestName.mockResolvedValue('QuietHeronMaple');
    const res = await request(app()).post('/api/signup/finish').send(body);
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ code: 'NAME_TAKEN', suggestion: 'QuietHeronMaple' });
  });
  it('rejects a bad body without calling the action', async () => {
    expect((await request(app()).post('/api/signup/finish').send({ ...body, name_source: 'other' })).status).toBe(422);
    expect((await request(app()).post('/api/signup/finish').send({ ...body, code: 'short' })).status).toBe(422);
    expect(finish).not.toHaveBeenCalled();
  });
});
