import { describe, it, expect } from 'vitest';
import { classifyOrigin } from './corsOrigin.js';

const PROD = {
  allowedOrigins: [
    'https://empowered.vote',
    'https://www.empowered.vote',
    'https://civic-trivia-frontend.onrender.com',
  ],
  nodeEnv: 'production',
};

describe('classifyOrigin', () => {
  it('allows a caller that sends no Origin header, with credentials', () => {
    expect(classifyOrigin(undefined, PROD)).toEqual({ allow: true, credentials: true });
  });

  it('allows any origin in development', () => {
    expect(
      classifyOrigin('http://localhost:5173', { allowedOrigins: [], nodeEnv: 'development' }),
    ).toEqual({ allow: true, credentials: true });
  });

  it('allows an exact CORS_ORIGIN entry, with credentials', () => {
    expect(classifyOrigin('https://empowered.vote', PROD)).toEqual({
      allow: true,
      credentials: true,
    });
  });

  it('blocks an origin that is not listed', () => {
    expect(classifyOrigin('https://example.invalid', PROD)).toEqual({
      allow: false,
      credentials: false,
    });
  });

  it('blocks an unlisted origin even in production when the list is empty', () => {
    expect(
      classifyOrigin('https://empowered.vote', { allowedOrigins: [], nodeEnv: 'production' }),
    ).toEqual({ allow: false, credentials: false });
  });

  describe('trivia PR previews', () => {
    it('allows a preview origin but WITHOUT credentials', () => {
      expect(classifyOrigin('https://civic-trivia-frontend-pr-9.onrender.com', PROD)).toEqual({
        allow: true,
        credentials: false,
      });
    });

    it('allows a multi-digit pull request number', () => {
      expect(classifyOrigin('https://civic-trivia-frontend-pr-1234.onrender.com', PROD)).toEqual({
        allow: true,
        credentials: false,
      });
    });

    // Everything below is the reason the pattern is anchored. Each of these is a hostname an
    // attacker could actually obtain; none of them may match.
    const mustBlock = [
      // Suffix: the real preview name followed by somebody else's domain.
      'https://civic-trivia-frontend-pr-9.onrender.com.evil.test',
      // Prefix: a Render service whose name merely ends with the preview name.
      'https://evil-civic-trivia-frontend-pr-9.onrender.com',
      // Any other Render service.
      'https://some-other-service.onrender.com',
      // Unescaped-dot check: a literal dot is required before onrender.
      'https://civic-trivia-frontend-pr-9Xonrender.com',
      // Plaintext scheme.
      'http://civic-trivia-frontend-pr-9.onrender.com',
      // Non-numeric and empty PR numbers.
      'https://civic-trivia-frontend-pr-abc.onrender.com',
      'https://civic-trivia-frontend-pr-.onrender.com',
      // The production service itself is allowed only by exact match, never by the pattern.
      'https://civic-trivia-frontend-pr-9.onrender.com:8443',
    ];

    it.each(mustBlock)('blocks %s', (origin) => {
      expect(classifyOrigin(origin, { allowedOrigins: [], nodeEnv: 'production' })).toEqual({
        allow: false,
        credentials: false,
      });
    });
  });
});
