import { describe, expect, it } from 'vitest';

/**
 * Audit F6-05: no page of the hub (admin/) or of app/ may build an address
 * that carries the access token (`…#access_token=${token}`). Apps restore
 * sign-in from the shared cookie. app/ has no test runner of its own, so this
 * scan covers it from here. The regex matches only a template that
 * interpolates a value, so a comment naming the old pattern does not trip it.
 * Test files are skipped in both trees: a test may plant the fragment on
 * purpose to prove the app strips it (app/src/lib/session.f6-04.test.tsx).
 */

const WRITE = /#access_token=\$\{/;

const sources = import.meta.glob<string>(
  [
    '../**/*.ts', '../**/*.tsx', '!../**/*.test.ts', '!../**/*.test.tsx',
    '../../../app/src/**/*.ts', '../../../app/src/**/*.tsx',
    '!../../../app/src/**/*.test.ts', '!../../../app/src/**/*.test.tsx',
  ],
  { query: '?raw', import: 'default', eager: true },
);

describe('no source file puts the access token in an address (audit F6-05)', () => {
  it('reads both source trees, and the pattern catches a planted write (control)', () => {
    const names = Object.keys(sources);
    expect(names).toContain('../pages/Login.tsx');
    expect(names).toContain('../../../app/src/pages/LoginPage.tsx');
    expect(names.filter((n) => n.startsWith('../../../app/')).length).toBeGreaterThan(20);
    expect(WRITE.test('window.location.href = `${target}#access_token=${token}`;')).toBe(true);
  });

  it('finds no such address in admin/ or app/', () => {
    const offenders = Object.entries(sources).filter(([, text]) => WRITE.test(text)).map(([f]) => f);
    expect(offenders).toEqual([]);
  });
});
