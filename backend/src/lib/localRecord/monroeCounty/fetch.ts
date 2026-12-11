// Downloads for the Monroe County Council reader: the in.gov list page and the SharePoint files it links to.
//
// A SharePoint guest share link sets a cookie on its first redirect and sends a client that does not return it to a
// sign-in page (seen 2026-12-10). So redirects are followed by hand, carrying a cookie jar, and only on the file host;
// a redirect anywhere else (a Microsoft login page) is refused. A body is a file only when its bytes start "%PDF-":
// a sign-in page arrives as HTTP 200.
import { looksLikePdfBytes } from '../../pdfText.js';

export const FILE_HOST = 'monroecounty99.sharepoint.com';

/**
 * A browser's whole request shape: government WAFs score the header set, not the User-Agent alone (root CLAUDE.md,
 * "A User-Agent alone is not a browser"). Same set as leadershipDrift's BROWSER_HEADERS, copied so this module does
 * not load that one's database imports.
 */
export const BROWSER_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  'sec-ch-ua': '"Chromium";v="131", "Not_A Brand";v="24"',
  'sec-ch-ua-mobile': '?0',
  'sec-ch-ua-platform': '"macOS"',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'none',
  'Sec-Fetch-User': '?1',
  'Upgrade-Insecure-Requests': '1',
};

interface FetchOpts {
  fetch?: typeof fetch;
  timeoutMs?: number;
}

/** The share link with download=1, which makes SharePoint serve the file instead of its viewer. */
export function withDownload(url: string): string {
  if (/[?&]download=1(?:&|$)/.test(url)) return url;
  return `${url}${url.includes('?') ? '&' : '?'}download=1`;
}

/** name=value pairs from Set-Cookie headers. Attributes (path, domain, expiry) are ignored: one host is ever visited. */
function readSetCookies(res: Response, jar: Map<string, string>): void {
  const h = res.headers as Headers & { getSetCookie?: () => string[] };
  const lines = h.getSetCookie ? h.getSetCookie() : (res.headers.get('set-cookie') ?? '').split(/,(?=\s*[^;,\s]+=)/);
  for (const line of lines) {
    const pair = line.split(';')[0].trim();
    const eq = pair.indexOf('=');
    if (eq > 0) jar.set(pair.slice(0, eq), pair.slice(eq + 1));
  }
}

/** Download one file from a SharePoint share link. Throws on anything that is not the PDF itself. */
export async function fetchSharePointFile(
  shareUrl: string,
  opts: FetchOpts & { maxRedirects?: number } = {},
): Promise<Uint8Array> {
  const doFetch = opts.fetch ?? fetch;
  const maxRedirects = opts.maxRedirects ?? 10;
  let url = withDownload(shareUrl);
  if (new URL(url).host !== FILE_HOST) throw new Error(`not a ${FILE_HOST} link: ${shareUrl}`);
  const jar = new Map<string, string>();
  for (let hop = 0; ; hop++) {
    const headers: Record<string, string> = { ...BROWSER_HEADERS, Accept: '*/*' };
    if (jar.size) headers.Cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
    const res = await doFetch(url, { headers, redirect: 'manual', signal: AbortSignal.timeout(opts.timeoutMs ?? 300_000) });
    readSetCookies(res, jar);
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) throw new Error(`GET ${url}: ${res.status} with no Location`);
      if (hop + 1 > maxRedirects) throw new Error(`GET ${shareUrl}: more than ${maxRedirects} redirects`);
      const next = new URL(loc, url);
      if (next.host !== FILE_HOST) throw new Error(`GET ${shareUrl}: redirected off ${FILE_HOST} to ${next.host}`);
      url = next.toString();
      continue;
    }
    if (!res.ok) throw new Error(`GET ${url} failed: ${res.status}`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (looksLikePdfBytes(bytes)) return bytes;
    const head = new TextDecoder().decode(bytes.subarray(0, 4000));
    if (/<title>\s*Sign in/i.test(head)) {
      throw new Error(`GET ${shareUrl}: got a sign-in page, not the file (the share link may have changed or expired)`);
    }
    throw new Error(`GET ${shareUrl}: not a PDF (${bytes.byteLength} bytes starting ${JSON.stringify(head.slice(0, 40))})`);
  }
}

/** The minutes list page. A 200 without the year blocks is refused here, before anyone reads it as "no meetings". */
export async function fetchListingPage(url: string, opts: FetchOpts = {}): Promise<string> {
  const doFetch = opts.fetch ?? fetch;
  const res = await doFetch(url, { headers: BROWSER_HEADERS, signal: AbortSignal.timeout(opts.timeoutMs ?? 60_000) });
  if (!res.ok) throw new Error(`GET ${url} failed: ${res.status}`);
  const html = await res.text();
  if (!/<p class="title"\s*>\s*Meeting Minutes \d{4}\s*<\/p>/.test(html)) {
    throw new Error(`GET ${url}: no "Meeting Minutes <year>" block in ${html.length} characters (a WAF or a changed page)`);
  }
  return html;
}
