import { describe, expect, it } from 'vitest';
import { fetchListingPage, fetchSharePointFile, withDownload } from './fetch.js';

const PDF = new TextEncoder().encode('%PDF-1.7\n...');
const SIGN_IN = '<html><head><title>Sign in to your account</title></head></html>';
const SHARE = 'https://monroecounty99.sharepoint.com/:b:/s/TSDHelpdesk/IQAcMVcJbIzm?e=nlhGcr';

type Step = (req: { url: string; cookie: string | null }) => Response;

/** A stub fetch that records each request and answers with `step`. */
function stub(step: Step) {
  const seen: { url: string; cookie: string | null; redirect: string | undefined }[] = [];
  const f = (async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    const cookie = new Headers(init?.headers).get('cookie');
    seen.push({ url, cookie, redirect: init?.redirect });
    return step({ url, cookie });
  }) as typeof fetch;
  return { f, seen };
}

/**
 * The shape seen on 2026-12-10 (scout-jurisdiction skill): the share link answers with a redirect that sets a guest
 * cookie; the file URL serves the PDF only to a client that sends that cookie back, and a sign-in page otherwise.
 */
const sharePoint: Step = ({ url, cookie }) => {
  if (url.includes('/:b:/')) {
    return new Response(null, {
      status: 302,
      headers: { location: '/sites/TSDHelpdesk/_layouts/15/download.aspx?share=abc', 'set-cookie': 'FedAuth=guest123; path=/; secure; HttpOnly' },
    });
  }
  if (cookie?.includes('FedAuth=guest123')) return new Response(PDF, { status: 200 });
  return new Response(SIGN_IN, { status: 200, headers: { 'content-type': 'text/html' } });
};

describe('withDownload', () => {
  it('adds download=1 once, after an existing query', () => {
    expect(withDownload(SHARE)).toBe(`${SHARE}&download=1`);
    expect(withDownload(`${SHARE}&download=1`)).toBe(`${SHARE}&download=1`);
    expect(withDownload('https://monroecounty99.sharepoint.com/:b:/s/X/Y')).toBe('https://monroecounty99.sharepoint.com/:b:/s/X/Y?download=1');
  });
});

describe('fetchSharePointFile', () => {
  it('follows the redirect with the guest cookie and returns the PDF', async () => {
    const { f, seen } = stub(sharePoint);
    const bytes = await fetchSharePointFile(SHARE, { fetch: f });
    expect(new TextDecoder().decode(bytes)).toMatch(/^%PDF-/);
    expect(seen.map((s) => s.url)).toEqual([
      `${SHARE}&download=1`,
      'https://monroecounty99.sharepoint.com/sites/TSDHelpdesk/_layouts/15/download.aspx?share=abc',
    ]);
    expect(seen[1].cookie).toBe('FedAuth=guest123');
    expect(seen.every((s) => s.redirect === 'manual')).toBe(true);
  });

  it('control: the same SharePoint, with the cookie dropped, gives the sign-in page, and that is an error', async () => {
    const dropCookie: Step = (req) => sharePoint({ ...req, cookie: null });
    const { f } = stub(dropCookie);
    await expect(fetchSharePointFile(SHARE, { fetch: f })).rejects.toThrow(/sign-in page/);
  });

  it('refuses a redirect to another host (a Microsoft login page), without fetching it', async () => {
    const { f, seen } = stub(() =>
      new Response(null, { status: 302, headers: { location: 'https://login.microsoftonline.com/common/oauth2' } }),
    );
    await expect(fetchSharePointFile(SHARE, { fetch: f })).rejects.toThrow(/redirected off monroecounty99\.sharepoint\.com/);
    expect(seen).toHaveLength(1);
  });

  it('a 200 that is not a PDF is an error, not a file', async () => {
    const { f } = stub(() => new Response('<html>Something went wrong</html>', { status: 200 }));
    await expect(fetchSharePointFile(SHARE, { fetch: f })).rejects.toThrow(/not a PDF/);
  });

  it('an HTTP error is an error', async () => {
    const { f } = stub(() => new Response('gone', { status: 404 }));
    await expect(fetchSharePointFile(SHARE, { fetch: f })).rejects.toThrow(/404/);
  });

  it('stops after too many redirects', async () => {
    const { f } = stub(() => new Response(null, { status: 302, headers: { location: '/again' } }));
    await expect(fetchSharePointFile(SHARE, { fetch: f, maxRedirects: 3 })).rejects.toThrow(/more than 3 redirects/);
  });

  it('refuses a link to any other host before fetching', async () => {
    const { f, seen } = stub(sharePoint);
    await expect(fetchSharePointFile('https://example.com/a.pdf', { fetch: f })).rejects.toThrow(/not a monroecounty99/);
    expect(seen).toHaveLength(0);
  });
});

describe('fetchListingPage', () => {
  it('sends the browser header set and returns the HTML', async () => {
    let headers: Headers | null = null;
    const f = (async (_u: string | URL, init?: RequestInit) => {
      headers = new Headers(init?.headers);
      return new Response('<p class="title">Meeting Minutes 2026</p>', { status: 200 });
    }) as typeof fetch;
    expect(await fetchListingPage('https://www.in.gov/counties/monroe/x', { fetch: f })).toContain('Meeting Minutes 2026');
    expect(headers!.get('sec-fetch-mode')).toBe('navigate');
    expect(headers!.get('user-agent')).toMatch(/Chrome/);
  });

  it('a 200 page without the minutes blocks is an error (a WAF page can be a 200)', async () => {
    const f = (async () => new Response('<html>Request rejected</html>', { status: 200 })) as unknown as typeof fetch;
    await expect(fetchListingPage('https://www.in.gov/counties/monroe/x', { fetch: f })).rejects.toThrow(/no "Meeting Minutes/);
  });
});
