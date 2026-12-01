import { describe, it, expect } from 'vitest';
import { validateRedirectUrl, getAppNameFromRedirect } from './redirect';
// The accounts app's copy, where the leaked value would be the access token. app/ has
// no test runner of its own, so its copy is tested from here.
import { validateRedirectUrl as appValidateRedirectUrl } from '../../../app/src/lib/redirect';
// Raw file text, through Vite's ?raw import, so the drift check needs no node types.
import adminOriginsSource from './evAppOrigins.ts?raw';
import appOriginsSource from '../../../app/src/lib/evAppOrigins.ts?raw';

/**
 * These cases mirror the hand-check list in
 * ev-cto/tasks/2026-08-26-app-redirect-allowlist.md.
 *
 * The same function is duplicated at app/src/lib/redirect.ts, where the leaked
 * value would be the member's access token. app has no test runner, so that copy
 * is imported and run through the same cases below.
 *
 * Since audit F6-02 (founder decision 2026-11-29) the trusted set is a NAMED list
 * of EV's apps (evAppOrigins.ts), not "any subdomain of empowered.vote".
 */
describe('validateRedirectUrl', () => {
  describe('accepts', () => {
    it('an https subdomain of empowered.vote', () => {
      expect(validateRedirectUrl('https://essentials.empowered.vote')).toBe(
        'https://essentials.empowered.vote'
      );
    });

    it('the https apex domain', () => {
      expect(validateRedirectUrl('https://empowered.vote/')).toBe('https://empowered.vote/');
    });

    it('a listed app with a path and query', () => {
      expect(validateRedirectUrl('https://compass.empowered.vote/results?q=1')).toBe(
        'https://compass.empowered.vote/results?q=1'
      );
    });

    it('an uppercase hostname, which the URL parser normalises', () => {
      expect(validateRedirectUrl('https://APP.EMPOWERED.VOTE/')).toBe('https://APP.EMPOWERED.VOTE/');
    });
  });

  describe('rejects', () => {
    it('framer.empowered.vote, which Framer hosts, not EV (F6-02)', () => {
      expect(validateRedirectUrl('https://framer.empowered.vote/')).toBeNull();
    });

    it('a subdomain that is not on the named list (F6-02)', () => {
      expect(validateRedirectUrl('https://new-thing.empowered.vote/')).toBeNull();
    });

    it('a deep subdomain (F6-02)', () => {
      expect(validateRedirectUrl('https://a.b.empowered.vote/path?q=1')).toBeNull();
    });

    it('a listed host on another port (F6-02)', () => {
      expect(validateRedirectUrl('https://compass.empowered.vote:8443/')).toBeNull();
    });

    it('an unrelated https host', () => {
      expect(validateRedirectUrl('https://example.com')).toBeNull();
    });

    it('http on a trusted host — protocol downgrade', () => {
      expect(validateRedirectUrl('http://app.empowered.vote')).toBeNull();
    });

    it('a lookalike host that only starts with the trusted name', () => {
      // The case a hostname check written with `includes`/`startsWith` lets through.
      expect(validateRedirectUrl('https://empowered.vote.example.com')).toBeNull();
    });

    it('a userinfo trick that puts the trusted name before the @', () => {
      expect(validateRedirectUrl('https://empowered.vote@example.com')).toBeNull();
    });

    it('a suffix trick with no dot separator', () => {
      expect(validateRedirectUrl('https://notempowered.vote')).toBeNull();
    });

    it('the javascript: scheme', () => {
      expect(validateRedirectUrl('javascript:alert(1)')).toBeNull();
    });

    it('a data: URL', () => {
      expect(validateRedirectUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    });

    it('a protocol-relative URL', () => {
      expect(validateRedirectUrl('//example.com')).toBeNull();
    });

    it('a relative path', () => {
      expect(validateRedirectUrl('/dashboard')).toBeNull();
    });

    it('a malformed value', () => {
      expect(validateRedirectUrl('https://')).toBeNull();
    });

    it('an empty string', () => {
      expect(validateRedirectUrl('')).toBeNull();
    });

    it('null and undefined — the no-parameter case', () => {
      expect(validateRedirectUrl(null)).toBeNull();
      expect(validateRedirectUrl(undefined)).toBeNull();
    });
  });
});

describe('getAppNameFromRedirect', () => {
  it('names a subdomain', () => {
    expect(getAppNameFromRedirect('https://essentials.empowered.vote')).toBe('Essentials');
  });

  it('falls back for the apex domain', () => {
    expect(getAppNameFromRedirect('https://empowered.vote')).toBe('Empowered Vote');
  });

  it('falls back for a malformed URL', () => {
    expect(getAppNameFromRedirect('not a url')).toBe('Empowered Vote');
  });
});

describe('the accounts app copy behaves the same (F6-02)', () => {
  const cases = [
    'https://essentials.empowered.vote', 'https://empowered.vote/', 'https://ctc.empowered.vote/x',
    'https://framer.empowered.vote/', 'https://new-thing.empowered.vote/', 'https://a.b.empowered.vote/',
    'http://app.empowered.vote', 'https://empowered.vote.example.com', 'javascript:alert(1)', '',
  ];
  it.each(cases)('%s', (raw) => {
    expect(appValidateRedirectUrl(raw)).toBe(validateRedirectUrl(raw));
  });

  it('refuses framer.empowered.vote', () => {
    expect(appValidateRedirectUrl('https://framer.empowered.vote/')).toBeNull();
  });
});

describe('the named list is identical in both apps', () => {
  it('admin/src/lib/evAppOrigins.ts and app/src/lib/evAppOrigins.ts match byte for byte', () => {
    expect(adminOriginsSource.length).toBeGreaterThan(100);   // the import read a real file
    expect(appOriginsSource).toBe(adminOriginsSource);
  });
});
