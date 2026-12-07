/**
 * stateRollCallAdapter — source-specific verification tier for a legislature's own roll-call page
 * (stateRollCallEvidence.ts lists the page layouts it knows; Utah's le.utah.gov/DynaBill/svotes.jsp so far).
 *
 * The plain tier would flatten the page to text, where the members' labels run together and nothing ties a
 * label to a vote. This tier reads the page's markup and returns the fixed, party-free render of
 * stateRollCallEvidence.ts, against which a canonical vote line verifies.
 *
 * It returns null (a clean fall-through to the generic ladder) for any other URL and when the page cannot be
 * fetched. A page that was fetched but does not read cleanly fails closed in the reader: the caller gets its
 * plain text, against which no vote line can verify.
 *
 * The site is public; there is no key. The fetch uses the caller's honest user-agent and is placed AFTER the
 * robots.txt gate in verificationFetch.ts, like any live fetch of a public site.
 */
import { pdfBodyFor, readStateRollCallDocs, readStateRollCallHtml, renderStateRollCall, stateRollCallDocs, stateRollCallMoreDocs, stateRollCallMinGapMs, statePostbackOf } from '../stateRollCallEvidence.js';
import { extractPdfItems, looksLikePdfBytes } from '../pdfText.js';
import { fetchWithHostTrust } from './hostTrust.js';
import { isPubinfoDoc, readPubinfoDoc } from './caPubinfo.js';

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;
export interface StateRollCallDeps {
  fetchImpl?: FetchLike;
  userAgent?: string;
  /** Decode the body by its declared charset (verificationFetch.decodeHtmlBytes); UTF-8 when not given. */
  decode?: (buf: Uint8Array, contentType: string) => string;
  /**
   * Markup -> plain text (verificationFetch.htmlToText). When given, a page that was fetched but did not read as
   * a roll call is returned as its plain text, so the caller does not ask the site for the same page a second
   * time inside its crawl delay. No vote line verifies against plain text.
   */
  toText?: (html: string) => string;
  /** Read a local PUBINFO document (California); caPubinfo.readPubinfoDoc when not given. For tests. */
  readLocal?: (doc: string) => string | null;
  /** Injectable clock and wait, for tests. */
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

/** When each host was last asked, so two requests to one site are never closer than its Crawl-delay. */
const lastAsked = new Map<string, number>();
/** How often a "429 Too Many Requests" (or a 503) is waited out before giving up, and the longest single wait. */
const MAX_RETRIES = 2;
const MAX_BACKOFF_MS = 60_000;

/**
 * Documents of a state whose vote is read from several (Ohio: the bill's Votes page, its data, the member list),
 * kept for a short while: the votes of one bill share all three, and a line step reads many votes of one bill.
 */
const kept = new Map<string, { body: string; at: number }>();
const KEEP_MS = 15 * 60_000;
const KEEP_MAX = 300;

/** Forget the pacing state and the kept documents (tests). */
export function resetStateRollCallPacing(): void {
  lastAsked.clear();
  kept.clear();
}

const HTTP_TIMEOUT_MS = 20_000;

/** The render of a legislature's roll-call page, or null (not one, unreachable, or unreadable). */
export async function fetchStateRollCallText(url: string, deps: StateRollCallDeps = {}): Promise<string | null> {
  const docs = stateRollCallDocs(url);
  if (!docs) return null;
  const gap = stateRollCallMinGapMs(url);
  const now = deps.now ?? Date.now;
  const bodies: string[] = [];
  /** One document's body onto `bodies`; false when it cannot be had. */
  const take = async (doc: string, several: boolean): Promise<boolean> => {
    // California: a file on this machine (caPubinfo.ts), never a request
    if (isPubinfoDoc(doc)) {
      const local = (deps.readLocal ?? readPubinfoDoc)(doc);
      if (local === null) return false;
      bodies.push(local);
      return true;
    }
    const hit = several ? kept.get(doc) : undefined;
    if (hit && now() - hit.at < KEEP_MS) { bodies.push(hit.body); return true; }
    const body = await fetchOne(doc, gap, deps);
    if (body === null) return false;
    if (several) {
      kept.set(doc, { body, at: now() });
      if (kept.size > KEEP_MAX) kept.delete(kept.keys().next().value as string);
    }
    bodies.push(body);
    return true;
  };
  for (const doc of docs) if (!(await take(doc, docs.length > 1))) return null;
  // Maryland: then the page of each member the vote names (stateRollCallMoreDocs), from what was fetched first
  for (const doc of stateRollCallMoreDocs(bodies, url)) if (!(await take(doc, true))) return null;
  const render = readStateRollCallDocs(bodies, url);
  if (render) return render;
  // a local data file is no page: nothing to hand on as plain text
  if (docs.every(isPubinfoDoc)) return null;
  const plain = deps.toText?.(bodies[0]).trim();
  return plain || null;
}

/**
 * One document. Most are one paced GET; a document read by a form post (Hawaii's member list for a year: statePostbackOf)
 * is its form page fetched first, then the post built from that page's hidden fields.
 */
async function fetchOne(url: string, gap: number, deps: StateRollCallDeps): Promise<string | null> {
  const pb = statePostbackOf(url);
  if (!pb) return fetchPaced(url, gap, deps);
  const page = await fetchPaced(pb.page, gap, deps);
  if (page === null) return null;
  let form: URLSearchParams;
  try { form = pb.form(page); } catch { return null; }
  return fetchPaced(pb.page, gap, deps, form);
}

/** One paced GET (or, with `form`, POST) of one document; null when it cannot be fetched. */
async function fetchPaced(url: string, gap: number, deps: StateRollCallDeps, form?: URLSearchParams): Promise<string | null> {
  const now = deps.now ?? Date.now;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const host = new URL(url.trim()).host;
  let html: string;
  try {
    let res: Response;
    for (let attempt = 0; ; attempt++) {
      // Pace by the site's Crawl-delay. Utah, 2026-11-15: 25 pages asked for without a pause drew
      // "429 Too Many Requests" on 10 of them, and a refused page falls through to plain text, which
      // verifies no vote: a real vote would have read as unverifiable.
      const wait = (lastAsked.get(host) ?? -Infinity) + gap - now();
      if (wait > 0) await sleep(wait);
      lastAsked.set(host, now());
      // www.legislature.ohio.gov leaves out a middle certificate; hostTrust.ts adds it for that host only
      res = await (deps.fetchImpl ?? fetchWithHostTrust)(url.trim(), {
        redirect: 'follow',
        signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
        ...(form ? { method: 'POST', body: form.toString() } : {}),
        // billstatus.ls.state.ms.us answers 406 to an XML file unless text/xml is accepted (Mississippi's bill
        // history and member lists): the vote would fall through to plain text and verify nothing
        headers: { ...(deps.userAgent ? { 'user-agent': deps.userAgent } : {}), accept: 'text/html, application/json, application/xml, text/xml, application/pdf',
          ...(form ? { 'content-type': 'application/x-www-form-urlencoded' } : {}) },
      });
      if ((res.status !== 429 && res.status !== 503) || attempt >= MAX_RETRIES) break;
      const asked = Number(res.headers.get('retry-after'));
      await sleep(Math.min(MAX_BACKOFF_MS, Math.max(gap, Number.isFinite(asked) && asked > 0 ? asked * 1000 : 30_000)));
    }
    if (!res.ok) return null;
    const buf = new Uint8Array(await res.arrayBuffer());
    // a vote printed as a PDF (Mississippi, Maryland) reaches the reader paired by position (pdfBodyFor)
    if (looksLikePdfBytes(buf)) return pdfBodyFor(url, await extractPdfItems(buf));
    html = deps.decode ? deps.decode(buf, res.headers.get('content-type') ?? '') : new TextDecoder('utf-8').decode(buf);
  } catch {
    return null;
  }
  return html;
}

/** Render markup already in hand (a batch tool reads a saved copy through this). */
export function renderStateRollCallHtml(html: string, url: string): string | null {
  const r = readStateRollCallHtml(html, url);
  return r ? renderStateRollCall(r) : null;
}
