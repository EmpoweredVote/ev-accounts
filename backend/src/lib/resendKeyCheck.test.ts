import { describe, it, expect, vi } from 'vitest';
import { classifyResendKeyResponse, probeResendKey } from './resendKeyCheck.js';

const json = (o: unknown) => JSON.stringify(o);

describe('classifyResendKeyResponse', () => {
  it('a full-access key that lists domains is ok', () => {
    expect(classifyResendKeyResponse(200, json({ data: [] })).state).toBe('ok');
  });

  it('a live sending-only key is ok: Resend refuses it 401 restricted_api_key on /domains', () => {
    const body = json({ statusCode: 401, name: 'restricted_api_key', message: 'This API key is restricted to only send emails' });
    expect(classifyResendKeyResponse(401, body).state).toBe('ok');
  });

  it.each([
    // A deleted or unknown key (Resend's error reference: validation_error "API key is invalid").
    [400, json({ statusCode: 400, name: 'validation_error', message: 'API key is invalid' })],
    [401, json({ statusCode: 401, name: 'validation_error', message: 'API key is invalid' })],
    [403, json({ statusCode: 403, name: 'invalid_api_key', message: 'API key is invalid' })],
    // A sending-only key that is no longer active.
    [403, json({ statusCode: 403, name: 'restricted_api_key', message: 'This API key is not active' })],
    [401, json({ statusCode: 401, name: 'missing_api_key', message: 'Missing API key in the authorization header' })],
  ])('HTTP %i %s is rejected', (status, body) => {
    const r = classifyResendKeyResponse(status, body);
    expect(r.state).toBe('rejected');
    expect(r.detail).toContain(String(status));
  });

  it.each([
    [429, json({ name: 'rate_limit_exceeded' })],
    [500, json({ name: 'internal_server_error' })],
    [503, '<html>busy</html>'],
    // Cloudflare's "no User-Agent" block says nothing about the key.
    [403, 'error code: 1010'],
  ])('HTTP %i %s is unknown, not rejected', (status, body) => {
    expect(classifyResendKeyResponse(status, body).state).toBe('unknown');
  });
});

describe('probeResendKey', () => {
  it('reports unset without calling Resend', async () => {
    const fetchImpl = vi.fn();
    expect((await probeResendKey(undefined, fetchImpl as unknown as typeof fetch)).state).toBe('unset');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('sends the key as a Bearer token with a User-Agent, and classifies the answer', async () => {
    const fetchImpl = vi.fn(async () => new Response(json({ name: 'validation_error', message: 'API key is invalid' }), { status: 401 }));
    const r = await probeResendKey('re_test', fetchImpl as unknown as typeof fetch);
    expect(r.state).toBe('rejected');
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.resend.com/domains');
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer re_test');
    expect(headers['User-Agent']).toBeTruthy();
  });

  it('a network failure is unknown, not rejected', async () => {
    const fetchImpl = vi.fn(async () => { throw new Error('ECONNRESET'); });
    expect((await probeResendKey('re_test', fetchImpl as unknown as typeof fetch)).state).toBe('unknown');
  });
});
