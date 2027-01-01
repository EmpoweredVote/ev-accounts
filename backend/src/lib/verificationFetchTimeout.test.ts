import { describe, expect, it } from 'vitest';
import { HTTP_TIMEOUT_MS, httpTimeoutFor } from './verificationFetch.js';

describe('httpTimeoutFor', () => {
  // 2026-12-31: a council packet of 18 MB needs 17 seconds; at 12 the verifier called a page that opens "failed".
  it('gives a PDF more time than a web page', () => {
    expect(httpTimeoutFor('https://example.gov/Agendas/AR%2015%20CORRESPONDENCE.pdf')).toBe(45_000);
    expect(httpTimeoutFor('https://example.gov/a.PDF?v=2')).toBe(45_000);
  });
  it('leaves every other address as it was', () => {
    expect(httpTimeoutFor('https://example.gov/a.html')).toBe(HTTP_TIMEOUT_MS);
    expect(httpTimeoutFor('https://example.gov/page?file=a.pdf')).toBe(HTTP_TIMEOUT_MS);
  });
});
