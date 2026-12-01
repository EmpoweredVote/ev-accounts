import { vi, describe, it, expect } from 'vitest';
import type { Request, Response } from 'express';

// The key table is built at module load from env, so env is mocked before the import.
vi.mock('../lib/env.js', () => ({
  env: {
    TRIVIA_SERVICE_KEY: 'trivia-key-for-test',
    ADMIN_SERVICE_KEY: 'admin-key-for-test',
    LISTENING_XP_KEY: undefined,
    ESSENTIALS_SERVICE_KEY: undefined,
  },
}));

import { requireServiceKey, type ServiceKeyRequest } from './serviceKeyAuth.js';

function call(headerValue: string | undefined) {
  const req = { headers: headerValue === undefined ? {} : { 'x-service-key': headerValue } } as unknown as Request;
  const json = vi.fn();
  const status = vi.fn(() => ({ json }));
  const res = { status } as unknown as Response;
  const next = vi.fn();
  requireServiceKey(req, res, next);
  return { req: req as ServiceKeyRequest, status, json, next };
}

describe('requireServiceKey', () => {
  it('admits a configured key and attaches only that key’s sources', () => {
    const r = call('trivia-key-for-test');
    expect(r.next).toHaveBeenCalledOnce();
    expect(r.status).not.toHaveBeenCalled();
    expect(r.req.permittedSources).toEqual(['civic_trivia_championship_score']);
  });

  it('refuses a missing header', () => {
    const r = call(undefined);
    expect(r.status).toHaveBeenCalledWith(401);
    expect(r.next).not.toHaveBeenCalled();
  });

  it('refuses an unknown key', () => {
    const r = call('not-a-configured-key');
    expect(r.status).toHaveBeenCalledWith(401);
    expect(r.next).not.toHaveBeenCalled();
  });

  // 🔴 The table used to be a plain object literal, and every plain object answers to the names
  // it inherits from Object.prototype. `X-Service-Key: constructor` therefore looked up a
  // function, which is truthy, and passed. Measured on production 2026-11-28: a junk key got
  // 401, `constructor` got through to the route's own 400. Every inherited name is a key
  // nobody issued, so each must be refused exactly like an unknown one.
  it.each([
    'constructor',
    '__proto__',
    'toString',
    'valueOf',
    'hasOwnProperty',
    'isPrototypeOf',
    'propertyIsEnumerable',
    'toLocaleString',
    '__defineGetter__',
    '__lookupGetter__',
  ])('refuses the inherited property name %s', (name) => {
    const r = call(name);
    expect(r.status).toHaveBeenCalledWith(401);
    expect(r.next).not.toHaveBeenCalled();
    expect(r.req.permittedSources).toBeUndefined();
  });

  it('refuses every own property name of Object.prototype, whatever the runtime adds', () => {
    for (const name of Object.getOwnPropertyNames(Object.prototype)) {
      const r = call(name);
      expect(r.next, `inherited name "${name}" was admitted`).not.toHaveBeenCalled();
    }
  });
});
