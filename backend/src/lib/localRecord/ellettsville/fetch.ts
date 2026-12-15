// Downloads for the Ellettsville reader: the document center's listing pages and the files they link to. The site
// serves both to a plain client (measured 2026-12-13: HTTP 200, no cookie, no firewall page), so no browser header set
// is sent. A file is accepted only when its bytes start "%PDF-": an error page can arrive as HTTP 200.
import { looksLikePdfBytes } from '../../pdfText.js';
import { listingPageUrl, parseListingPage, type ListedFile } from './listing.js';

export const SITE_HOST = 'ellettsville.in.us';
const UA = 'Mozilla/5.0 (compatible; EmpoweredVote local-record)';

interface FetchOpts {
  fetch?: typeof fetch;
  timeoutMs?: number;
}

function checkHost(url: string): void {
  const u = new URL(url);
  if (u.protocol !== 'https:' || u.hostname !== SITE_HOST) throw new Error(`refused: ${url} is not on https://${SITE_HOST}`);
}

export async function fetchEllettsvilleText(url: string, o: FetchOpts = {}): Promise<string> {
  checkHost(url);
  const res = await (o.fetch ?? fetch)(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(o.timeoutMs ?? 60_000) });
  const body = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return body;
}

export async function fetchEllettsvilleFile(url: string, o: FetchOpts = {}): Promise<Uint8Array> {
  checkHost(url);
  const res = await (o.fetch ?? fetch)(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(o.timeoutMs ?? 120_000) });
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  if (!looksLikePdfBytes(bytes)) throw new Error(`not a PDF (starts "${new TextDecoder().decode(bytes.slice(0, 40))}") for ${url}`);
  return bytes;
}

/**
 * Every listed file, page by page, until a page adds no file not seen before or reaches one older than `stopBefore`
 * (the list is newest first by posting date, so later pages only hold older files). At most `maxPages` pages.
 */
export async function fetchListing(
  listUrl: string,
  stopBefore: string,
  getText: (url: string) => Promise<string> = (u) => fetchEllettsvilleText(u),
  maxPages = 40,
): Promise<ListedFile[]> {
  const seen = new Map<string, ListedFile>();
  for (let n = 1; n <= maxPages; n++) {
    const rows = parseListingPage(await getText(listingPageUrl(listUrl, n)));
    const fresh = rows.filter((r) => !seen.has(r.id));
    for (const r of fresh) seen.set(r.id, r);
    if (!fresh.length || rows.every((r) => r.posted < stopBefore)) break;
  }
  return [...seen.values()];
}
