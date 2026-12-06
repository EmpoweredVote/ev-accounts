import { describe, expect, it } from 'vitest';
import { analyticsIdFor } from './analyticsId.js';

const ACCOUNT = '3f2b9c1e-8d4a-4f6b-9a2e-1c7d5e0f9b31';
const OTHER = '9a1c4e7b-2d3f-4b8a-8c6e-5f0d1a2b3c4d';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

describe('analyticsIdFor', () => {
  it('is stable for one account, so PostHog can follow the same person across apps', () => {
    expect(analyticsIdFor(ACCOUNT, 'secret-a')).toBe(analyticsIdFor(ACCOUNT, 'secret-a'));
  });

  it('differs between accounts', () => {
    expect(analyticsIdFor(ACCOUNT, 'secret-a')).not.toBe(analyticsIdFor(OTHER, 'secret-a'));
  });

  it('depends on the secret, so it cannot be recomputed from the account id alone', () => {
    expect(analyticsIdFor(ACCOUNT, 'secret-a')).not.toBe(analyticsIdFor(ACCOUNT, 'secret-b'));
  });

  it('never contains the account id and is not shaped like one', () => {
    const id = analyticsIdFor(ACCOUNT, 'secret-a')!;
    expect(id).not.toContain(ACCOUNT);
    expect(id).not.toContain(ACCOUNT.replace(/-/g, ''));
    expect(id).not.toMatch(UUID);
    expect(id).toMatch(/^[0-9a-f]{32}$/);
  });

  it('returns null without a secret, so apps skip identify instead of sending a guessable id', () => {
    expect(analyticsIdFor(ACCOUNT, undefined)).toBeNull();
    expect(analyticsIdFor(ACCOUNT, '')).toBeNull();
  });

  it('returns null without an account id', () => {
    expect(analyticsIdFor(undefined, 'secret-a')).toBeNull();
    expect(analyticsIdFor('', 'secret-a')).toBeNull();
  });
});
