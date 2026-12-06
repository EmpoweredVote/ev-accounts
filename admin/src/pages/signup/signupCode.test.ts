// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatCodeInput, splitCode } from '../../lib/signupCode';

const mainSource = import.meta.glob<string>('../../main.tsx', { query: '?raw', import: 'default', eager: true });

afterEach(() => { vi.resetModules(); window.history.replaceState(null, '', '/'); });

describe('splitCode', () => {
  it('separates the code and keeps every other parameter', () => {
    expect(splitCode('?code=ABCD-2345&redirect=https%3A%2F%2Fcompass.empowered.vote%2F')).toEqual({
      code: 'ABCD-2345', rest: '?redirect=https%3A%2F%2Fcompass.empowered.vote%2F',
    });
    expect(splitCode('?code=ABCD-2345')).toEqual({ code: 'ABCD-2345', rest: '' });
    expect(splitCode('?redirect=x')).toEqual({ code: null, rest: '?redirect=x' });
    expect(splitCode('?code=')).toEqual({ code: null, rest: '' });
  });
});

describe('takeCodeFromAddress (D5, D38)', () => {
  it('control: before it runs, the code IS in the address (so the test can fail)', () => {
    window.history.replaceState(null, '', '/signup?code=ABCD-2345&redirect=https%3A%2F%2Fcompass.empowered.vote%2F');
    expect(window.location.search).toContain('ABCD-2345');
  });

  it('removes the code from the address, keeps the redirect, remembers the code in memory only', async () => {
    window.history.replaceState(null, '', '/signup?code=ABCD-2345&redirect=https%3A%2F%2Fcompass.empowered.vote%2F');
    const store = vi.spyOn(Storage.prototype, 'setItem');
    const { takeCodeFromAddress, peekCapturedCode, clearCapturedCode } = await import('../../lib/signupCode');
    expect(takeCodeFromAddress()).toBe('ABCD-2345');
    expect(window.location.search).toBe('?redirect=https%3A%2F%2Fcompass.empowered.vote%2F');
    expect(window.location.href).not.toContain('ABCD');
    expect(peekCapturedCode()).toBe('ABCD-2345');
    expect(store).not.toHaveBeenCalled(); // never browser storage
    clearCapturedCode();
    expect(peekCapturedCode()).toBeNull();
  });

  it('is safe to call twice: the second call still returns the remembered code', async () => {
    window.history.replaceState(null, '', '/signup?code=ABCD-2345');
    const { takeCodeFromAddress } = await import('../../lib/signupCode');
    takeCodeFromAddress();
    expect(takeCodeFromAddress()).toBe('ABCD-2345');
    expect(window.location.search).toBe('');
  });
});

describe('takeCodeFromAddress: the # form (links an admin copies)', () => {
  it('control: before it runs, the code IS after the #', () => {
    window.history.replaceState(null, '', '/signup?redirect=https%3A%2F%2Fa.test%2F#code=ABCD-2345');
    expect(window.location.hash).toContain('ABCD-2345');
  });
  it('removes it, keeps the query, remembers the code', async () => {
    window.history.replaceState(null, '', '/signup?redirect=https%3A%2F%2Fa.test%2F#code=ABCD-2345');
    const { takeCodeFromAddress, peekCapturedCode } = await import('../../lib/signupCode');
    expect(takeCodeFromAddress()).toBe('ABCD-2345');
    expect(window.location.href).not.toContain('ABCD');
    expect(window.location.search).toBe('?redirect=https%3A%2F%2Fa.test%2F');
    expect(window.location.hash).toBe('');
    expect(peekCapturedCode()).toBe('ABCD-2345');
  });
  it('keeps other # parameters', async () => {
    window.history.replaceState(null, '', '/signup#x=1&code=ABCD-2345');
    const { takeCodeFromAddress } = await import('../../lib/signupCode');
    takeCodeFromAddress();
    expect(window.location.hash).toBe('#x=1');
  });
});

describe('takeCodeFromAddress only acts on /signup pages (Phase 6 finding)', () => {
  it('leaves a WorkOS sign-in callback on /login alone', async () => {
    window.history.replaceState(null, '', '/login?code=workos-callback-value&state=abc');
    const { takeCodeFromAddress, peekCapturedCode } = await import('../../lib/signupCode');
    expect(takeCodeFromAddress()).toBeNull();
    expect(window.location.search).toBe('?code=workos-callback-value&state=abc');
    expect(peekCapturedCode()).toBeNull();
  });
});

describe('main.tsx order: the code leaves the address BEFORE anything renders (analytics page view)', () => {
  it('calls takeCodeFromAddress before ReactDOM.createRoot', () => {
    const src = Object.values(mainSource)[0]!;
    const take = src.indexOf('takeCodeFromAddress()');
    const render = src.indexOf('ReactDOM.createRoot(');
    expect(take).toBeGreaterThan(-1);
    expect(render).toBeGreaterThan(-1);
    expect(take).toBeLessThan(render);
    expect(src).toMatch(/if \(signupRedesignEnabled\) takeCodeFromAddress\(\)/);
  });
});

describe('formatCodeInput', () => {
  it.each([['abcd2345', 'ABCD-2345'], ['ab', 'AB'], ['abcd-2345-99', 'ABCD-2345'], ['ab!cd 23', 'ABCD-23'], ['', '']])('%s -> %s', (i, o) => {
    expect(formatCodeInput(i)).toBe(o);
  });
});
