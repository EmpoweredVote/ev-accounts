import { describe, it, expect, vi, beforeEach } from 'vitest';

const poolQuery = vi.hoisted(() => vi.fn());
const geocode = vi.hoisted(() => vi.fn());
const sealName = vi.hoisted(() => vi.fn());
const sealAddress = vi.hoisted(() => vi.fn());
const vaultOn = vi.hoisted(() => vi.fn());
const official = vi.hoisted(() => vi.fn());
const applyLoc = vi.hoisted(() => vi.fn());
const welcome = vi.hoisted(() => vi.fn());

vi.mock('./db.js', () => ({ pool: { query: poolQuery } }));
vi.mock('./geocodingService.js', () => {
  class GeocodingError extends Error {
    constructor(public readonly code: string, message: string) { super(message); }
  }
  return { geocodeAddress: geocode, GeocodingError };
});
vi.mock('./idVault.js', () => ({ isVaultEnabled: vaultOn, sealName, sealAddress }));
vi.mock('./env.js', () => ({ env: { ID_VAULT_KEY_VERSION: 1 } }));
vi.mock('./pseudonymService.js', () => ({ isOfficialName: official }));
vi.mock('./connectLocation.js', () => ({ applyConnectLocation: applyLoc }));
vi.mock('./welcomeEmail.js', () => ({ sendWelcomeEmail: welcome }));

import { finishConnect } from './finishConnect.js';
import { GeocodingError } from './geocodingService.js';

const input = {
  userId: 'u1', legalName: 'Ada Lovelace', address: '1 Main St, Bloomington, IN 47401',
  code: 'ABCD-2345', name: 'SwiftCedarOtter', nameSource: 'generated' as const,
};

beforeEach(() => {
  for (const m of [poolQuery, geocode, sealName, sealAddress, vaultOn, official, applyLoc, welcome]) m.mockReset();
  vaultOn.mockReturnValue(true);
  official.mockResolvedValue(false);
  geocode.mockResolvedValue({ lat: 39.1, lng: -86.5, matchedAddress: 'x', state: 'IN', city: 'Bloomington' });
  sealName.mockResolvedValue(Buffer.from('SEALED-NAME'));
  sealAddress.mockResolvedValue(Buffer.from('SEALED-ADDR'));
  poolQuery.mockResolvedValue({ rows: [{ r: { display_name: 'SwiftCedarOtter' } }] });
  applyLoc.mockResolvedValue({ matched: true });
  welcome.mockResolvedValue(true);
});

describe('finishConnect: success', () => {
  it('encrypts first, then runs the one database action (which carries the ciphertext), then districts and the email', async () => {
    const order: string[] = [];
    sealName.mockImplementation(async () => { order.push('seal'); return Buffer.from('SEALED-NAME'); });
    poolQuery.mockImplementation(async () => { order.push('db'); return { rows: [{ r: { display_name: 'SwiftCedarOtter' } }] }; });
    applyLoc.mockImplementation(async () => { order.push('districts'); return { matched: true }; });
    welcome.mockImplementation(async () => { order.push('email'); return true; });
    const res = await finishConnect(input);
    expect(res).toEqual({ ok: true, displayName: 'SwiftCedarOtter', city: 'Bloomington', state: 'IN', districtsMatched: true, welcomeEmailSent: true });
    expect(order).toEqual(['seal', 'db', 'districts', 'email']);
    expect(sealName).toHaveBeenCalledWith('Ada Lovelace');
    expect(sealAddress).toHaveBeenCalledWith(input.address);
    // ciphertext and key version travel IN the database call; the plain name and address never do
    expect(poolQuery.mock.calls[0]![1]).toEqual([
      'u1', 'ABCD-2345', 'SwiftCedarOtter', 'generated', Buffer.from('SEALED-NAME'), Buffer.from('SEALED-ADDR'), 1,
    ]);
    expect(JSON.stringify(poolQuery.mock.calls[0]![1])).not.toContain('Lovelace');
  });
  it('reports no district without failing', async () => {
    applyLoc.mockResolvedValue({ matched: false });
    expect(await finishConnect(input)).toMatchObject({ ok: true, districtsMatched: false });
  });
  it('an email failure does not change the result (sendWelcomeEmail never throws, and false is fine)', async () => {
    welcome.mockResolvedValue(false);
    expect((await finishConnect(input)).ok).toBe(true);
  });
  it('reports whether the welcome email went out, so the screen never claims an email that was not sent', async () => {
    welcome.mockResolvedValue(false);
    expect(await finishConnect(input)).toMatchObject({ ok: true, welcomeEmailSent: false });
  });
});

describe('finishConnect: any failure keeps nothing (D24)', () => {
  it('encryption throws -> no database call, no districts, no email', async () => {
    sealName.mockRejectedValue(new Error('bad key'));
    expect(await finishConnect(input)).toEqual({ ok: false, code: 'VAULT_FAILED' });
    expect(poolQuery).not.toHaveBeenCalled();
    expect(applyLoc).not.toHaveBeenCalled();
    expect(welcome).not.toHaveBeenCalled();
  });
  it('vault not configured is a failure too, and seals nothing', async () => {
    vaultOn.mockReturnValue(false);
    expect(await finishConnect(input)).toEqual({ ok: false, code: 'VAULT_FAILED' });
    expect(sealName).not.toHaveBeenCalled();
    expect(poolQuery).not.toHaveBeenCalled();
  });
  it.each([
    ['PO_BOX_REJECTED'], ['ADDRESS_NOT_FOUND'], ['GEOCODER_UNAVAILABLE'],
  ])('address error %s stops before the vault', async (code) => {
    geocode.mockRejectedValue(new GeocodingError(code as never, 'x'));
    expect(await finishConnect(input)).toEqual({ ok: false, code });
    expect(sealName).not.toHaveBeenCalled();
    expect(poolQuery).not.toHaveBeenCalled();
  });
  it.each([['CODE_NOT_FOUND'], ['CODE_USED'], ['CODE_EXPIRED'], ['OWN_CODE'], ['NAME_TAKEN'], ['ALREADY_CONNECT'], ['VAULT_FAILED']])(
    'database says %s -> that code, and no districts or email', async (code) => {
      poolQuery.mockRejectedValue(new Error(code));
      expect(await finishConnect(input)).toEqual({ ok: false, code });
      expect(applyLoc).not.toHaveBeenCalled();
      expect(welcome).not.toHaveBeenCalled();
    });
  it('an unknown database error is SAVE_FAILED, and the real message is not returned', async () => {
    poolQuery.mockRejectedValue(new Error('connection terminated: secret detail'));
    expect(await finishConnect(input)).toEqual({ ok: false, code: 'SAVE_FAILED' });
  });
  it('after a database failure a retry works, and no vault write happened outside the database call', async () => {
    poolQuery.mockRejectedValueOnce(new Error('connection terminated'));
    expect((await finishConnect(input)).ok).toBe(false);
    expect((await finishConnect(input)).ok).toBe(true);
    expect(poolQuery).toHaveBeenCalledTimes(2); // the only place the ciphertext goes
  });
});

describe('finishConnect: the name rules run before any side effect', () => {
  it.each([['abc', 'BAD_SHAPE'], ['admin_ann', 'NAME_BLOCKED']])('%s -> %s', async (name, code) => {
    expect(await finishConnect({ ...input, name })).toEqual({ ok: false, code });
    expect(geocode).not.toHaveBeenCalled();
    expect(sealName).not.toHaveBeenCalled();
  });
  it('an official name is blocked', async () => {
    official.mockResolvedValue(true);
    expect(await finishConnect({ ...input, name: 'Jane_Doe' })).toEqual({ ok: false, code: 'NAME_BLOCKED' });
    expect(sealName).not.toHaveBeenCalled();
  });
  it('a generated source is held to the same rules', async () => {
    expect(await finishConnect({ ...input, name: 'f_u_c_k_1', nameSource: 'generated' })).toEqual({ ok: false, code: 'NAME_BLOCKED' });
  });
});

describe('finishConnect: a code locked to another account (CA_0460)', () => {
  it('the database CODE_RESERVED becomes CODE_RESERVED', async () => {
    poolQuery.mockRejectedValue(new Error('CODE_RESERVED'));
    expect(await finishConnect(input)).toEqual({ ok: false, code: 'CODE_RESERVED' });
  });
});
