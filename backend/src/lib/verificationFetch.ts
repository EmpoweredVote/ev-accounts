/**
 * verificationFetch — a tiered, LLM-free page-fetch ladder for the stance
 * verifier. The goal is to recover the real, human-visible text of a cited page
 * so the deterministic snippet matcher (researchVerifier) can run, WITHOUT
 * falling back to an expensive re-research LLM agent just because a site is
 * unfriendly to a naive fetch.
 *
 * Ladder (cheap → expensive; stop at the first tier that returns a "real" page):
 *   1. Plain HTTP fetch + HTML→text  — static / server-rendered pages (.gov,
 *      most newspapers). No browser cost.
 *   3. Wayback Machine snapshot      — archive.org serves clean static HTML that
 *      is immune to the live site's bot protection / paywall. Rescues the case
 *      where the live page is a challenge page or an empty shell.
 *
 * The numbering keeps a gap at 2: a headless-browser rung once sat there. It was
 * removed (knowledge/decisions/0003-scraping-toolchain.md) — it could not run on
 * the Alpine/musl deployment and was unexercised. The Wayback rung keeps its
 * historical "tier 3" name so log lines and outcome codes do not shift meaning.
 * Restoring a middle rung — an anti-bot fetch for pages a plain fetch cannot
 * reach (e.g. congress.gov, ballotpedia) — is decision 0003 rung 2, tracked
 * separately.
 *
 * No LLM anywhere. The only "cost" is HTTP latency, and the net effect is FEWER
 * re-research dispatches (the only token-expensive path), so this lowers overall
 * token usage rather than raising it.
 *
 * The verifier consumes this through researchVerifier.createPageFetcher, which
 * adds per-URL caching and the {ok|reason} envelope. createVerificationFetchSession
 * is a thin batch wrapper; close() remains for callers but is now a no-op.
 */

import iconv from 'iconv-lite';
import { Readability } from '@mozilla/readability';
import { parseHTML } from 'linkedom';
import { fetchCongressPageText } from './adapters/congressAdapter.js';
import { fetchIgaPageText } from './adapters/igaAdapter.js';
import { fetchMaRollCallText } from './adapters/maLegislatureAdapter.js';
import { fetchStateRollCallText } from './adapters/stateRollCallAdapter.js';
import { isLocalStateRollCallUrl } from './stateRollCallEvidence.js';
import { fetchWithHostTrust } from './adapters/hostTrust.js';
import { fetchCouncilRecord, isCouncilRecordSite } from './councilSites.js';

/**
 * Honest user-agent. Names Empowered Vote, links a public policy page, and
 * gives a contact address so a publisher can reach us or ask to be excluded.
 *
 * The product token `EmpoweredVoteBot` is what a site's robots.txt matches on
 * (see the robots parser below), so it must stay stable — do not reword it.
 *
 * Rationale: decision knowledge/decisions/0003-scraping-toolchain.md (rung 0).
 * From 15 Sep 2026 Cloudflare's defaults classify an unlabelled fetcher that
 * pretends to be a desktop browser as "evasive". An honest, contactable UA is
 * both more defensible and more likely to be allowed.
 *
 * Contact address confirmed by the founders (Chris, 2026-09-01): info@empowered.vote.
 *
 * Also re-exported by fetchPageContent.js so existing importers (backend/scripts/*,
 * tests) that pull it from there keep working.
 */
export const EMPOWERED_VOTE_UA =
  'EmpoweredVoteBot/1.0 (+https://empowered.vote/crawler; nonprofit civic citation verification; contact info@empowered.vote)';

/**
 * The robots.txt product token for {@link EMPOWERED_VOTE_UA}. Matching is
 * case-insensitive; kept as a named constant so the fetcher and the UA cannot
 * drift apart.
 */
export const EMPOWERED_VOTE_UA_TOKEN = 'EmpoweredVoteBot';

/**
 * DEPRECATED — a spoofed desktop Chrome user-agent. Kept, exported and UNUSED
 * only so its removal is a deliberate, reviewed act rather than a silent one.
 *
 * 🔴 Do NOT reintroduce this into any live fetch path without a founder
 * decision. Pretending to be a browser is exactly the profile Cloudflare's
 * 15 Sep 2026 defaults target, and it is indefensible for a civic-trust
 * nonprofit bound by a radical-transparency clause. Use {@link EMPOWERED_VOTE_UA}.
 *
 * One such decision exists, for one family of hosts: councilSites.ts (2026-12-29).
 */
export const LEGACY_BROWSER_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

/** Exported so a caller outside this module's own fetch tiers (e.g. the amendment-markup collector
 * scripts, snapshot-sources.ts / pdf-snapshot.ts) can reuse the exact same timeout rather than
 * re-guessing a value; this module's own tiers are unaffected. */
export const HTTP_TIMEOUT_MS = 12_000;
/** A PDF of a council packet can be 20 MB: it gets more time than a web page. */
export const httpTimeoutFor = (url: string): number => (/\.pdf$/i.test(new URL(url).pathname) ? 45_000 : HTTP_TIMEOUT_MS);
const ROBOTS_TIMEOUT_MS = 8_000;
/** How long a parsed robots.txt is trusted before we re-fetch it. */
const ROBOTS_TTL_MS = 30 * 60 * 1000; // 30 minutes

/** Below this many chars a page is almost certainly a stub/challenge, not content. */
export const MIN_REAL_PAGE_CHARS = 500;

/**
 * Below this many chars, Readability's result is too thin to trust (a title-only
 * parse, or a page it could not find an article in) — fall back to the legacy
 * stripper so a hard-to-parse page is never worse off than before.
 */
export const MIN_ARTICLE_CHARS = 200;

/** Substrings that betray a bot-challenge / JS-required interstitial. */
const CHALLENGE_MARKERS = [
  'just a moment',
  'enable javascript',
  'please enable js',
  'cf-browser-verification',
  'checking your browser',
  'verifying you are human',
  'attention required',
  'access denied',
  'request unsuccessful',
];

import { decodeEntities } from './htmlEntities.js';
import { extractPdfText, isPdfResponse } from './pdfText.js';

/** Strip tags/scripts/styles from raw HTML and collapse to readable text. */
export function htmlToText(html: string): string {
  let out = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ');
  // 🔴 Decode at the ROOT, so the extracted page a snippet is matched against — and the span cut
  // from it and published — carry characters, not references. One shared table (htmlEntities.ts);
  // this module used to keep its own, and the two drifted apart unnoticed.
  out = decodeEntities(out);
  return out.replace(/\s+/g, ' ').trim();
}

/**
 * Extract the main article text from raw HTML with Mozilla Readability — the
 * same algorithm Firefox's Reader View uses — running on linkedom, a small,
 * pure-JS DOM. No jsdom (heavy, Alpine-hostile) and no native build.
 *
 * Readability drops navigation, cookie/consent banners, "related stories",
 * comment threads and footers that the legacy regex stripper leaves in, so the
 * deterministic snippet matcher sees the real article instead of boilerplate.
 *
 * Fails SAFE: if Readability throws, or returns less than {@link MIN_ARTICLE_CHARS}
 * of text (a title-only or unparseable page), fall back to {@link htmlToText}.
 * htmlToText therefore stays the floor — this can only add article text, never
 * remove the old behaviour.
 *
 * @param url only used to skip non-article documents (PDF/spreadsheet URLs that
 *   slipped past the caller's content-type check); Readability derives the text
 *   from the HTML itself.
 */
export function extractArticleText(html: string, url: string): string {
  // A direct PDF / office-doc URL has no article DOM to grab — don't waste a
  // parse; the legacy stripper's whitespace collapse is the right handling.
  if (/\.(pdf|docx?|xlsx?|pptx?|csv|json|xml)(?:$|[?#])/i.test(url)) return htmlToText(html);
  try {
    const { document } = parseHTML(html);
    const article = new Readability(document as unknown as Document).parse();
    const text = (article?.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (text.length >= MIN_ARTICLE_CHARS) return text;
  } catch {
    // Malformed / unparseable DOM — fall through to the legacy stripper.
  }
  return htmlToText(html);
}

/**
 * Choose the HTML→text extractor by the EXTRACTOR env var, read at CALL TIME so
 * it can be flipped by a redeploy env change (or a test) without touching code:
 *   EXTRACTOR=readability → {@link extractArticleText} (article body only)
 *   anything else / unset (default) → the legacy {@link htmlToText} stripper
 */
function htmlToArticleOrText(html: string, url: string): string {
  return (process.env.EXTRACTOR ?? 'legacy').toLowerCase() === 'readability'
    ? extractArticleText(html, url)
    : htmlToText(html);
}

/**
 * Heuristic: does this text look like a real article page (vs. a challenge
 * interstitial or empty shell)? Used to decide whether to escalate to the next
 * tier. Long pages are trusted even if they happen to contain a marker phrase.
 */
export function looksLikeRealPage(text: string): boolean {
  if (!text || text.length < MIN_REAL_PAGE_CHARS) return false;
  return !isChallengePage(text);
}

/**
 * A short page that holds only a bot check. The session returns one as its best effort when every tier fails, so
 * "it returned text" does not mean the page was read (Ballotpedia, abortion tn-01, 2026-12-24).
 */
export function isChallengePage(text: string): boolean {
  const low = text.toLowerCase();
  return text.length < 2000 && CHALLENGE_MARKERS.some((m) => low.includes(m));
}

// ─────────────────────────────────────────────────────────────────────────────
// robots.txt — we fetch honestly (see EMPOWERED_VOTE_UA), so we also obey the
// site's stated wishes. Before hitting a live page we check whether
// EmpoweredVoteBot is disallowed for that path; if it is, we skip the live tiers
// and fall back to an archived Wayback snapshot (which is not a fetch of the
// live site), or record a distinct `robots_disallowed` outcome.
//
// This is a deliberately small parser, not a full RFC 9309 implementation. It
// supports: per-user-agent groups, `*` groups, longest-match wins, Allow beats
// Disallow on an equal-length tie, and the `*` / `$` path wildcards. That covers
// what real newsroom robots.txt files use.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Thrown by a fetch session when robots.txt disallows the path AND no archived
 * snapshot is available. Distinct from a generic fetch failure so the two can be
 * COUNTED SEPARATELY — a policy "no" is not a broken URL. Callers detect it by
 * the stable `code`, without importing this class.
 */
export class RobotsDisallowedError extends Error {
  readonly code = 'robots_disallowed';
  constructor(url: string) {
    super('robots_disallowed: ' + url);
    this.name = 'RobotsDisallowedError';
  }
}

interface RobotsRule {
  allow: boolean;
  /** Length of the rule path excluding `*`/`$`, used as match specificity. */
  specificity: number;
  test: (path: string) => boolean;
}

/** Compile one Allow/Disallow value into a prefix matcher with `*`/`$` support. */
function compileRule(allow: boolean, value: string): RobotsRule | null {
  // An empty Disallow means "allow everything" — it contributes no constraint.
  if (value === '') return null;
  const specificity = value.replace(/[*$]/g, '').length;
  // A trailing `$` anchors the match to the end of the path.
  const anchored = value.endsWith('$');
  const body = anchored ? value.slice(0, -1) : value;
  const pattern = body
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&') // escape regex metachars, EXCEPT `*`…
    .replace(/\*/g, '.*'); // …which is the robots wildcard → `.*`.
  const rx = new RegExp('^' + pattern + (anchored ? '$' : ''));
  return { allow, specificity, test: (path) => rx.test(path) };
}

type RobotsGroup = { agents: string[]; rules: RobotsRule[] };

/** The groups of a robots.txt: who each one names, and its rules. */
function parseRobotsGroups(txt: string): RobotsGroup[] {
  // Group lines by their governing user-agent(s). Consecutive User-agent lines
  // share the following rules.
  const groups: RobotsGroup[] = [];
  let current: RobotsGroup | null = null;
  let expectingAgent = false;

  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) continue;
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const field = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();

    if (field === 'user-agent') {
      if (!current || !expectingAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
        expectingAgent = true;
      }
      current.agents.push(value.toLowerCase());
    } else if (field === 'allow' || field === 'disallow') {
      if (!current) continue; // rule before any user-agent — ignore
      expectingAgent = false;
      const rule = compileRule(field === 'allow', value);
      if (rule) current.rules.push(rule);
    }
    // Other fields (Sitemap, Crawl-delay, …) are ignored.
  }
  return groups;
}

/**
 * Parse robots.txt and return the rule set that applies to `token`. Picks the
 * most specific matching user-agent group (an exact/prefix token match beats the
 * `*` group); returns `[]` when no group applies, i.e. fully allowed.
 */
export function parseRobotsForAgent(txt: string, token: string): RobotsRule[] {
  const tok = token.toLowerCase();
  const groups = parseRobotsGroups(txt);

  // A group matches our token if any of its agents is `*` or a prefix of the
  // token (case-insensitive), e.g. `empoweredvotebot` or `empoweredvote`.
  const specific = groups.filter((g) =>
    g.agents.some((a) => a !== '*' && (tok === a || tok.startsWith(a))),
  );
  if (specific.length) return specific.flatMap((g) => g.rules);
  const star = groups.filter((g) => g.agents.includes('*'));
  return star.flatMap((g) => g.rules);
}

/** Apply parsed rules to a path. Longest match wins; Allow breaks an even tie. */
export function isPathAllowed(rules: RobotsRule[], path: string): boolean {
  let best: RobotsRule | null = null;
  for (const rule of rules) {
    if (!rule.test(path)) continue;
    if (
      !best ||
      rule.specificity > best.specificity ||
      (rule.specificity === best.specificity && rule.allow && !best.allow)
    ) {
      best = rule;
    }
  }
  return best ? best.allow : true; // no rule matched → allowed
}

/**
 * The names a site uses to keep Claude out. Claude runs our research tools, so a site that lets EmpoweredVoteBot in and
 * bars one of these is not opened by them (akleg.gov, 2026-12-27). The same list as CLAUDE in scripts/stage5/page_store.py.
 */
export const CLAUDE_ROBOT_NAMES = ['claudebot', 'anthropic-ai', 'claude-web', 'claude-user', 'claude-searchbot'] as const;

interface RobotsCacheEntry {
  rules: RobotsRule[];
  /** The rules of each group that names Claude; every one of them must let us in. */
  claude: RobotsRule[][];
  expires: number;
}
/** The live request: a council record site under its own rule (councilSites.ts), every other site as asked. */
function liveFetch(url: string, init: RequestInit, fetchImpl: FetchLike): Promise<Response> {
  return isCouncilRecordSite(url) ? fetchCouncilRecord(url, init, fetchImpl) : fetchImpl(url, init);
}

const robotsCache = new Map<string, RobotsCacheEntry>();

/** Test seam: drop the in-memory robots cache. */
export function clearRobotsCache(): void {
  robotsCache.clear();
}

/**
 * Is EmpoweredVoteBot allowed to fetch `url`? Fetches and caches robots.txt per
 * origin with a short TTL.
 *
 * Fail-open: if robots.txt is missing (404), unreachable, or errors, we treat
 * the path as ALLOWED — we only ever honour an EXPLICIT Disallow we actually
 * read. This keeps a flaky robots endpoint from silently blocking verification,
 * and matches the RFC's "unavailable → no restrictions" for 4xx.
 *
 * EXCEPT for KNOWN_DISALLOW_HOSTS (ruling 2026-09-27, Chris Andrews): a site we
 * know asks every crawler to stay out fails CLOSED when its robots.txt cannot
 * be read. leginfo answered some robots fetches with an error, and fail-open
 * then fetched pages its `Disallow: /` forbids.
 */
/**
 * Hosts whose robots.txt disallows the whole site for every crawler (read 2026-09-26/27). When their
 * robots.txt cannot be read, robotsAllows answers "not allowed" instead of failing open. Their pages
 * are saved by a person in a browser (source profiles, docs/sources/).
 */
export const KNOWN_DISALLOW_HOSTS: ReadonlySet<string> = new Set([
  'leginfo.legislature.ca.gov', // User-agent: * / Disallow: /
  'apps.azleg.gov',             // User-agent: * / Disallow: /
]);

/** A rule that disallows every path (the fail-closed answer for a known-disallow host). */
const DISALLOW_ALL: RobotsRule = { allow: false, specificity: 1, test: () => true };

export async function robotsAllows(url: string): Promise<boolean> {
  let origin: string;
  let path: string;
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return true;
    origin = u.origin;
    path = u.pathname + u.search;
  } catch {
    return true; // not a URL we can reason about — don't block
  }

  return isPathAllowed((await robotsEntry(origin)).rules, path);
}

/** One request for robots.txt per site and half hour, for both questions: may our bot read it, and does it bar Claude? */
async function robotsEntry(origin: string): Promise<RobotsCacheEntry> {
  const now = Date.now();
  const held = robotsCache.get(origin);
  if (held && held.expires > now) return held;
  const got = await fetchRobotsRules(origin);
  const entry: RobotsCacheEntry = {
    ...(got ?? { rules: KNOWN_DISALLOW_HOSTS.has(new URL(origin).hostname) ? [DISALLOW_ALL] : [], claude: [] }),
    expires: now + ROBOTS_TTL_MS,
  };
  robotsCache.set(origin, entry);
  return entry;
}

/**
 * Does the site's robots.txt bar Claude by name from this address? A copy at archive.org answers to the rules of the site
 * it was taken from. Only a rule that was read counts: a robots.txt that does not answer names nobody (page_store.py is
 * stricter there and opens nothing).
 */
export async function robotsBarsClaude(url: string): Promise<boolean> {
  const original = /^https?:\/\/web\.archive\.org\/web\/[^/]+\/(.+)$/i.exec(url.trim())?.[1];
  const sites = [url.trim(), ...(original ? [/^https?:\/\//i.test(original) ? original : 'http://' + original] : [])];
  for (const site of sites) {
    let u: URL;
    try { u = new URL(site); } catch { continue; }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') continue;
    const { claude } = await robotsEntry(u.origin);
    if (claude.some((rules) => !isPathAllowed(rules, u.pathname + u.search))) return true;
  }
  return false;
}

/** The parsed rules, no rules when the site has no robots file (404/410), or null when it could not be read. */
async function fetchRobotsRules(origin: string): Promise<Omit<RobotsCacheEntry, 'expires'> | null> {
  try {
    // fetchWithHostTrust: the global fetch, except for a host that leaves out a middle certificate (hostTrust.ts)
    const res = await liveFetch(origin + '/robots.txt', {
      redirect: 'follow',
      signal: AbortSignal.timeout(ROBOTS_TIMEOUT_MS),
      headers: { 'user-agent': EMPOWERED_VOTE_UA },
    }, fetchWithHostTrust);
    // 404/410 → no robots file → no restrictions. Any other non-2xx → could not read it (null): the
    // caller fails open, except for a known-disallow host.
    if (res.status === 404 || res.status === 410) return { rules: [], claude: [] };
    if (!res.ok) return null;
    const body = await decodeHtmlBody(res);
    return {
      rules: parseRobotsForAgent(body, EMPOWERED_VOTE_UA_TOKEN),
      claude: parseRobotsGroups(body).filter((g) => g.agents.some((a) => (CLAUDE_ROBOT_NAMES as readonly string[]).includes(a))).map((g) => g.rules),
    };
  } catch {
    return null; // unreachable / timeout → could not read it
  }
}

/** The site bars Claude by name: refused before any request, and its archived copies too. */
export class ClaudeBarredError extends RobotsDisallowedError {
  constructor(url: string) {
    super(url);
    this.message = 'robots_disallowed: ' + url + ' is on a site that bars Claude by name';
    this.name = 'ClaudeBarredError';
  }
}

/** A redirect may end on a site that bars Claude: then the text is not used. A fake Response (tests) has an empty url. */
async function refuseBarredLanding(res: Response, url: string, barsClaude: (url: string) => Promise<boolean>): Promise<void> {
  const end = res.url || url;
  if (new URL(end).origin !== new URL(url).origin && (await barsClaude(end))) throw new ClaudeBarredError(end);
}

/** Tier 1 — plain HTTP fetch + strip. Throws on network error / non-2xx. */
export async function fetchViaHttp(url: string, barsClaude: (url: string) => Promise<boolean> = async () => false): Promise<string> {
  const res = await liveFetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(httpTimeoutFor(url)),
    headers: {
      'user-agent': EMPOWERED_VOTE_UA,
      accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'accept-language': 'en-US,en;q=0.9',
    },
  }, fetchWithHostTrust);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  await refuseBarredLanding(res, url, barsClaude);
  const ctype = res.headers.get('content-type') ?? '';
  const buf = new Uint8Array(await res.arrayBuffer());
  // A PDF is extracted to text, never decoded as one: its bytes are not text (2026-10-07: a 7 MB
  // "%PDF-1.4 …" string went into a coder input as ok:true). An unreadable PDF throws, so the ladder
  // falls through to Wayback and, failing that, to a not-codable result.
  if (isPdfResponse(ctype, buf)) return await extractPdfText(buf);
  const body = decodeHtmlBytes(buf, ctype);
  return ctype.includes('html') ? htmlToArticleOrText(body, url) : body.replace(/\s+/g, ' ').trim();
}

/** How many of the newest CDX captures to consider (we pick the most recent). */
const CDX_LOOKUP_LIMIT = 5;

/** A `fetch`-shaped seam. Global `fetch` satisfies it; tests pass a fake. */
type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/**
 * Injectable seam for the Wayback tier. The default is the real global `fetch`;
 * tests pass a fake so they can assert the id_ raw-snapshot URL is built and
 * that /available is a genuine fallback — without touching the live network.
 */
export interface WaybackDeps {
  fetchImpl?: FetchLike;
}

/**
 * CDX lookup — ask archive.org's index for the MOST RECENT HTTP-200 capture of
 * `url`. This is more complete than the /available endpoint, which
 * intermittently reports "no snapshot" for a URL that is in fact archived
 * (measured on congress.gov bill pages). Returns `{timestamp, original}` of the
 * newest 200 capture, or null when the index has none.
 *
 * `limit=-N` returns the N newest captures (verified against web.archive.org);
 * we still take the max timestamp so an ordering quirk can never pick a stale
 * row. `collapse=digest` drops consecutive byte-identical captures.
 */
async function cdxLatest200(
  url: string,
  fetchImpl: FetchLike,
): Promise<{ timestamp: string; original: string } | null> {
  const noProto = url.replace(/^https?:\/\//, '');
  const cdxUrl =
    'https://web.archive.org/cdx/search/cdx?url=' +
    encodeURIComponent(noProto) +
    '&output=json&filter=statuscode:200&collapse=digest&limit=-' +
    CDX_LOOKUP_LIMIT;
  const res = await fetchImpl(cdxUrl, { signal: AbortSignal.timeout(HTTP_TIMEOUT_MS) });
  if (!res.ok) return null;
  const rows: unknown = await res.json();
  // CDX json is [header, ...rows]; the header names the columns. Fewer than two
  // rows means "no captures".
  if (!Array.isArray(rows) || rows.length < 2 || !Array.isArray(rows[0])) return null;
  const header = (rows[0] as unknown[]).map(String);
  const tsIdx = header.indexOf('timestamp');
  const origIdx = header.indexOf('original');
  if (tsIdx === -1 || origIdx === -1) return null;
  let best: { timestamp: string; original: string } | null = null;
  for (const row of rows.slice(1)) {
    if (!Array.isArray(row)) continue;
    const timestamp = String(row[tsIdx] ?? '');
    const original = String(row[origIdx] ?? '');
    if (!/^\d{14}$/.test(timestamp) || !original) continue;
    if (!best || timestamp > best.timestamp) best = { timestamp, original };
  }
  return best;
}

/**
 * CDX path — find the newest 200 capture, then fetch its RAW archived response.
 * The `id_` suffix on the timestamp returns the original bytes without the
 * archive.org toolbar/rewrite wrapper, so the extractor sees the real document.
 * Returns null on any miss or failure (the caller has already tried /available).
 */
async function fetchViaWaybackCdx(url: string, fetchImpl: FetchLike): Promise<string | null> {
  const hit = await cdxLatest200(url, fetchImpl);
  if (!hit) return null;
  const snapUrl = 'https://web.archive.org/web/' + hit.timestamp + 'id_/' + hit.original;
  const res = await fetchImpl(snapUrl, {
    signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
    headers: { 'user-agent': EMPOWERED_VOTE_UA },
  });
  if (!res.ok) return null;
  // Pass the ORIGINAL url (not the archive wrapper) so the non-article guard in
  // the extractor reasons about the real document.
  const text = await archivedBodyToText(res, url);
  return text || null;
}

/** Ask /available for the closest HTTP-200 capture of `url`; its (wrapped) snapshot URL, or null. */
async function waybackAvailableSnapshotUrl(url: string, fetchImpl: FetchLike): Promise<string | null> {
  const noProto = url.replace(/^https?:\/\//, '');
  try {
    const avail = await fetchImpl(
      'https://archive.org/wayback/available?url=' + encodeURIComponent(noProto),
      { signal: AbortSignal.timeout(HTTP_TIMEOUT_MS) },
    );
    if (!avail.ok) return null;
    const json: any = await avail.json();
    const snap = json?.archived_snapshots?.closest;
    if (!snap?.url || String(snap.status) !== '200') return null;
    return String(snap.url);
  } catch {
    return null;
  }
}

/**
 * The /available lookup — tier 3's first, cheap attempt (this is exactly the
 * pre-CDX production behaviour). CDX runs only when this does not return a real
 * page, so /available stays the fast common path.
 */
async function fetchViaWaybackAvailable(url: string, fetchImpl: FetchLike): Promise<string | null> {
  const snapUrl = await waybackAvailableSnapshotUrl(url, fetchImpl);
  if (!snapUrl) return null;
  try {
    const res = await fetchImpl(snapUrl!, {
      signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
      headers: { 'user-agent': EMPOWERED_VOTE_UA },
    });
    if (!res.ok) return null;
    // Pass the ORIGINAL url (not the archive.org wrapper) so the non-article
    // guard in extractArticleText reasons about the real document.
    return await archivedBodyToText(res, url);
  } catch {
    return null;
  }
}

/**
 * Tier 3 — closest Wayback Machine snapshot, or null if none/usable.
 *
 * Order: the /available endpoint FIRST (fast — median ~3s on a live sample),
 * then the CDX index only when /available did not yield a real page. This keeps
 * the common recovery path at its old cost while still closing the gap where
 * /available intermittently reports "no snapshot" for a URL that IS archived:
 * a flaky /available miss is still a miss, and CDX catches it (measured to
 * recover archived ballotpedia / congress.gov pages /available dropped). It only
 * ever ADDS recoveries and never removes one. Same 12s timeout, no extra
 * concurrency — one /available call, then at most one CDX index + one raw-
 * snapshot fetch.
 *
 * (Order chosen from a 200-URL before/after measurement: CDX-first added ~9s of
 * latency on the tier-1-miss path when archive.org's CDX server was slow, for
 * the identical recovery. See ev-cto task 2026-09-11-wayback-cdx-tier3.)
 */
export async function fetchViaWayback(url: string, deps: WaybackDeps = {}): Promise<string | null> {
  const fetchImpl: FetchLike = deps.fetchImpl ?? fetch;
  // /available first — cheap, and enough for most archived pages.
  const viaAvailable = await fetchViaWaybackAvailable(url, fetchImpl);
  if (viaAvailable && looksLikeRealPage(viaAvailable)) return viaAvailable;
  // /available missed or returned a non-real page (the flaky endpoint, or an
  // archived challenge shell) — give the more complete CDX index its chance.
  let viaCdx: string | null = null;
  try {
    viaCdx = await fetchViaWaybackCdx(url, fetchImpl);
  } catch {
    /* CDX unreachable / malformed — fall through to /available's best effort. */
  }
  // Prefer a CDX recovery; else return /available's best-effort text (may be thin —
  // the ladder's looksLikeRealPage gate decides whether to keep it), or null.
  return viaCdx ?? viaAvailable ?? null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Raw-HTML ladder — the same live → Wayback order and robots rules as the text
// ladder below, but it hands back the page's RAW HTML instead of stripped text.
//
// Why a second ladder: every text tier above converts (htmlToArticleOrText)
// before returning, so a caller that needs the markup itself — the
// amendment-markup snapshot path (snapshot-sources.ts), whose converter keeps
// <strike>/<del>/line-through runs as `[deleted: …]` fences — could not use the
// ladder at all and fell back to a bare live fetch with no archive fallback.
// The text ladder is left exactly as it was.
//
// Deliberate differences from the text ladder:
//   - No congress.gov adapter tier: it rebuilds text from api.congress.gov and
//     has no HTML (and so no markup) to hand back.
//   - Wayback captures are fetched in their `id_` (raw, unwrapped) form, from
//     /available as well as CDX. The wrapped copy injects the archive toolbar
//     and its stylesheets, which a markup reader would read as page content.
//   - A non-HTML live response is a hard stop (NotHtmlError), not a reason to
//     try the archive: an archived PDF is still a PDF.
//   - "Real page" is judged on htmlToText(html), the same gate as the text
//     ladder applied to the text the HTML would yield.
// ─────────────────────────────────────────────────────────────────────────────

/** Thrown by the raw-HTML ladder when the live page is not HTML. Detect by the stable `code`. */
export class NotHtmlError extends Error {
  readonly code = 'not_html';
  constructor(url: string, contentType: string) {
    super('not_html: ' + url + ' (' + (contentType || 'no content-type') + ')');
    this.name = 'NotHtmlError';
  }
}

export interface RawHtmlPage {
  html: string;
  /** Where the HTML came from: the live site, or an archived Wayback capture. */
  via: 'live' | 'wayback';
  /** The URL whose body this is — the live URL after redirects, or the `id_` capture URL. */
  fetchedUrl: string;
}

/** The HTML is a real page (not a stub/challenge) by the same gate the text ladder uses. */
function htmlLooksReal(html: string): boolean {
  return looksLikeRealPage(htmlToText(html));
}

/** Rewrite a wrapped Wayback capture URL (`/web/<ts>/<orig>`) to its raw `id_` form, or null. */
export function waybackRawCaptureUrl(snapUrl: string): string | null {
  const m = /^https?:\/\/web\.archive\.org\/web\/(\d{14})(?:[a-z]{2}_)?\/(.+)$/.exec(snapUrl);
  return m ? 'https://web.archive.org/web/' + m[1] + 'id_/' + m[2] : null;
}

/** Fetch one raw capture; its HTML if the capture is a 2xx HTML response, else null. */
async function fetchRawCapture(captureUrl: string, fetchImpl: FetchLike): Promise<RawHtmlPage | null> {
  try {
    const res = await fetchImpl(captureUrl, {
      signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
      headers: { 'user-agent': EMPOWERED_VOTE_UA },
    });
    if (!res.ok) return null;
    if (!(res.headers.get('content-type') ?? '').includes('html')) return null;
    const html = await decodeHtmlBody(res);
    return html ? { html, via: 'wayback', fetchedUrl: captureUrl } : null;
  } catch {
    return null;
  }
}

/**
 * Wayback, raw — /available first (rewritten to its `id_` capture), then the CDX
 * index when /available did not yield a real page. Same order and reasoning as
 * {@link fetchViaWayback}. Returns the best capture found (possibly thin — the
 * ladder decides), or null.
 */
export async function fetchRawHtmlViaWayback(url: string, deps: WaybackDeps = {}): Promise<RawHtmlPage | null> {
  const fetchImpl: FetchLike = deps.fetchImpl ?? fetch;
  let viaAvailable: RawHtmlPage | null = null;
  const snapUrl = await waybackAvailableSnapshotUrl(url, fetchImpl);
  const rawUrl = snapUrl ? waybackRawCaptureUrl(snapUrl) : null;
  if (rawUrl) viaAvailable = await fetchRawCapture(rawUrl, fetchImpl);
  if (viaAvailable && htmlLooksReal(viaAvailable.html)) return viaAvailable;
  let viaCdx: RawHtmlPage | null = null;
  try {
    const hit = await cdxLatest200(url, fetchImpl);
    if (hit) viaCdx = await fetchRawCapture('https://web.archive.org/web/' + hit.timestamp + 'id_/' + hit.original, fetchImpl);
  } catch {
    /* CDX unreachable / malformed — fall through to /available's best effort. */
  }
  return viaCdx ?? viaAvailable ?? null;
}

/** Outcome of a raw live fetch: the page, or a robots refusal on the redirect target's origin. */
type RawLiveResult = RawHtmlPage | { robotsDisallowed: true };

/**
 * Tier 1, raw — plain HTTP fetch, body returned unconverted. Throws on network
 * error / non-2xx, and NotHtmlError for a non-HTML body. A redirect that lands on
 * another origin gets that origin's robots.txt checked before its body is used.
 */
export async function fetchRawHtmlViaHttp(
  url: string,
  deps: { fetchImpl?: FetchLike; robotsAllows?: (url: string) => Promise<boolean>; barsClaude?: (url: string) => Promise<boolean> } = {},
): Promise<RawLiveResult> {
  const fetchImpl: FetchLike = deps.fetchImpl ?? fetch;
  const allowed = deps.robotsAllows ?? robotsAllows;
  const res = await liveFetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
    headers: {
      'user-agent': EMPOWERED_VOTE_UA,
      accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'accept-language': 'en-US,en;q=0.9',
    },
  }, fetchImpl);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  // A fake Response (tests) has an empty url; treat that as "not redirected".
  const finalUrl = res.url || url;
  await refuseBarredLanding(res, url, deps.barsClaude ?? robotsBarsClaude);
  if (new URL(finalUrl).origin !== new URL(url).origin && !(await allowed(finalUrl))) {
    return { robotsDisallowed: true };
  }
  const ctype = res.headers.get('content-type') ?? '';
  if (!ctype.includes('html')) throw new NotHtmlError(url, ctype);
  return { html: await decodeHtmlBody(res), via: 'live', fetchedUrl: finalUrl };
}

/** Injectable tiers for {@link fetchRawHtml}. Defaults are the real network paths. */
export interface RawHtmlFetchDeps {
  robotsAllows?: (url: string) => Promise<boolean>;
  /** Does the site bar Claude by name? Then neither the page nor an archived copy is asked for. */
  barsClaude?: (url: string) => Promise<boolean>;
  httpFetch?: (url: string) => Promise<RawLiveResult>;
  wayback?: (url: string) => Promise<RawHtmlPage | null>;
}

/**
 * The raw-HTML ladder: robots gate → live HTTP → Wayback (`id_`), stopping at the
 * first real page. Throws RobotsDisallowedError when robots says no (for the URL
 * or its redirect target) and the archive has no copy; NotHtmlError when the live
 * page is not HTML; otherwise an Error naming the live failure when every tier
 * failed. A thin page is returned best-effort (longest by text) as the text
 * ladder does.
 */
export async function fetchRawHtml(url: string, deps: RawHtmlFetchDeps = {}): Promise<RawHtmlPage> {
  const allowed = deps.robotsAllows ?? robotsAllows;
  const barsClaude = deps.barsClaude ?? robotsBarsClaude;
  const httpFetch = deps.httpFetch ?? ((u: string) => fetchRawHtmlViaHttp(u, { robotsAllows: allowed, barsClaude }));
  const wayback = deps.wayback ?? ((u: string) => fetchRawHtmlViaWayback(u));

  const archiveOrRefuse = async (): Promise<RawHtmlPage> => {
    try {
      const w = await wayback(url);
      if (w) return w; // an archive.org copy is fair game even when the live site says no
    } catch {
      /* fall through to the distinct signal */
    }
    throw new RobotsDisallowedError(url);
  };

  if (await barsClaude(url)) throw new ClaudeBarredError(url);
  if (!(await allowed(url))) return archiveOrRefuse();

  const candidates: RawHtmlPage[] = [];
  let liveFailure = 'no live page';
  try {
    const live = await httpFetch(url);
    if ('robotsDisallowed' in live) return archiveOrRefuse();
    if (htmlLooksReal(live.html)) return live;
    if (live.html) candidates.push(live);
  } catch (e) {
    if (e instanceof NotHtmlError || e instanceof ClaudeBarredError) throw e;
    liveFailure = (e as Error).message;
  }

  try {
    const w = await wayback(url);
    if (w && htmlLooksReal(w.html)) return w;
    if (w) candidates.push(w);
  } catch {
    /* fall through */
  }

  if (candidates.length) {
    return candidates.sort((a, b) => htmlToText(b.html).length - htmlToText(a.html).length)[0];
  }
  throw new Error(liveFailure + ' (no archived copy)');
}

export interface VerificationFetchSession {
  /** Fetch the best available text for a URL via the ladder. Throws only when every tier fails. */
  fetch(url: string): Promise<string>;
  /** No-op, retained for API compatibility (there is no browser to close). */
  close(): Promise<void>;
}

/**
 * Injectable tiers. Defaults are the real network paths; tests override them to
 * assert that a robots-disallowed URL never touches the live tiers.
 */
export interface VerificationFetchDeps {
  /** robots.txt gate — is EmpoweredVoteBot allowed to fetch this URL live? */
  robotsAllows?: (url: string) => Promise<boolean>;
  /**
   * Does the site's robots.txt bar Claude by name (default {@link robotsBarsClaude})? Then nothing is asked for, live or
   * archived. The official API tiers come first: they are no visit to the site.
   */
  barsClaude?: (url: string) => Promise<boolean>;
  /** Tier 1 — plain HTTP fetch. */
  httpFetch?: (url: string) => Promise<string>;
  /** Tier 3 — Wayback snapshot (archive, not a live-site fetch). */
  wayback?: (url: string) => Promise<string | null>;
  /** Source-specific tier — congress.gov official API. Runs before the generic tiers. */
  congressAdapter?: (url: string) => Promise<string | null>;
  /** Source-specific tier — Indiana General Assembly official API (iga.in.gov). Runs before the generic tiers. */
  igaAdapter?: (url: string) => Promise<string | null>;
  /**
   * Source-specific tier — Massachusetts House roll-call PDFs (malegislature.gov/RollCall/…). A live
   * fetch of a public site, so it runs AFTER the robots gate, before the generic tiers.
   */
  maRollCallAdapter?: (url: string) => Promise<string | null>;
  /** A legislature's own roll-call page, read into its party-free render (stateRollCallEvidence.ts). */
  stateRollCallAdapter?: (url: string) => Promise<string | null>;
  /**
   * Waits, in ms, before asking web.archive.org again after "429 too many requests", for a URL that is itself an
   * archived copy. Default none, so a request handler never waits; the verifier script passes some.
   */
  archiveRetryWaitsMs?: number[];
  /**
   * Waits, in ms, before asking a live site again after "429 too many requests". Default none. Without them the ladder
   * falls to an older archived copy, whose text can differ from the live page: the Ohio legislature answers about seven
   * bill pages in a row, and the same four of 87 people read as unverified on every run (school-vouchers, 2026-12-30).
   * A host that still answers 429 after every wait is not waited for again in this session.
   */
  liveRetryWaitsMs?: number[];
  /** Start with web.archive.org closed: ask it for nothing in this session (it has refused us already today). */
  archiveClosed?: boolean;
  /** Test seam for the waits above. */
  sleep?: (ms: number) => Promise<void>;
}

/** Is this URL itself an archived copy (`web.archive.org/web/<timestamp>/<original>`)? */
export function isArchivedCopyUrl(url: string): boolean {
  return /^https?:\/\/web\.archive\.org\/web\/\d{4,14}(?:[a-z]{2}_)?\//i.test(url);
}

/**
 * Create a fetch session over the browser-free ladder (tier 1 plain fetch →
 * tier 3 Wayback). Pass `session.fetch` to researchVerifier.createPageFetcher.
 *
 * `close()` is retained for callers (createPageFetcher / fetchForVerification
 * call it) but is now a no-op — there is no browser to tear down.
 */
export function createVerificationFetchSession(
  deps: VerificationFetchDeps = {},
): VerificationFetchSession {
  const allowed = deps.robotsAllows ?? robotsAllows;
  const barsClaude = deps.barsClaude ?? robotsBarsClaude;
  const httpFetch = deps.httpFetch ?? ((u: string) => fetchViaHttp(u, barsClaude));
  // Once the archive still answers 429 after every wait, it is refusing us ("suspected abusive bot traffic"): the rest
  // of this session asks it for nothing more, neither cited copies nor the tier 3 look-up.
  let archiveClosed = deps.archiveClosed ?? false;
  /** Hosts that answered 429 after every wait: not waited for again in this session. */
  const rateLimited = new Set<string>();
  const askWayback = deps.wayback ?? fetchViaWayback;
  const wayback = async (u: string) => (archiveClosed ? null : askWayback(u));
  const congressAdapter = deps.congressAdapter ?? fetchCongressPageText;
  const igaAdapter = deps.igaAdapter ?? fetchIgaPageText;
  const maRollCallAdapter = deps.maRollCallAdapter ?? ((url: string) => fetchMaRollCallText(url, { userAgent: EMPOWERED_VOTE_UA }));
  const stateRollCallAdapter = deps.stateRollCallAdapter
    ?? ((url: string) => fetchStateRollCallText(url, { userAgent: EMPOWERED_VOTE_UA, decode: decodeHtmlBytes, toText: htmlToText }));

  return {
    async fetch(url: string): Promise<string> {
      // Source-specific tier — congress.gov official API (before the generic
      // tiers). It calls api.congress.gov under our own key: an authorized
      // official API, not a fetch of the live congress.gov site, so it precedes
      // the robots gate. A null result (not congress.gov, unparseable, no key, or
      // no API match) falls through to today's ladder unchanged.
      try {
        const t = await congressAdapter(url);
        if (t && looksLikeRealPage(t)) return t;
      } catch {
        /* fall through to the generic ladder */
      }
      // Source-specific tier — iga.in.gov through the MyIGA API, under our own token and the client
      // identity the state's API documentation prescribes (adapters/igaAdapter.ts). Same placement and
      // the same null-means-fall-through contract as the congress.gov tier above.
      try {
        const t = await igaAdapter(url);
        // No length gate: the adapter returns null for the JavaScript shell, and a small chamber's
        // roll-call render can be shorter than MIN_REAL_PAGE_CHARS.
        if (t && t.trim()) return t;
      } catch {
        /* fall through to the generic ladder */
      }

      // Source-specific tier — a California vote, read from the Legislature's PUBINFO download kept on this machine
      // (adapters/caPubinfo.ts). It asks the cited host (leginfo, robots-disallowed) for nothing, so it comes before the
      // robots gate; when the copy is not here it answers null and the gate below decides as for any page.
      if (isLocalStateRollCallUrl(url)) {
        try {
          const t = await stateRollCallAdapter(url);
          if (t && t.trim()) return t;
        } catch {
          /* fall through to the robots gate */
        }
      }

      if (await barsClaude(url)) throw new ClaudeBarredError(url);

      // Tier 0 — respect robots.txt. If EmpoweredVoteBot is disallowed we do NOT
      // fetch the live site: go straight to the archived snapshot, and if there
      // is none, surface a distinct robots_disallowed outcome (not url_broken).
      if (!(await allowed(url))) {
        try {
          const t = await wayback(url);
          if (t) return t; // an archive.org copy is fair game even when the live site says no
        } catch {
          /* fall through to the distinct signal */
        }
        throw new RobotsDisallowedError(url);
      }

      // Source-specific tier — a Massachusetts House roll-call PDF, read into the party-free render
      // its vote lines verify against (maRollCallEvidence.ts). Null falls through to the plain tier.
      try {
        const t = await maRollCallAdapter(url);
        if (t && t.trim()) return t;
      } catch {
        /* fall through to the generic ladder */
      }

      // Source-specific tier — a legislature's own roll-call page (Utah's svotes.jsp so far), read from its
      // markup into the party-free render its vote lines verify against (stateRollCallEvidence.ts). Null
      // falls through to the plain tier.
      try {
        const t = await stateRollCallAdapter(url);
        if (t && t.trim()) return t;
      } catch {
        /* fall through to the generic ladder */
      }

      const candidates: string[] = [];

      // An archived copy: the archive holds no copy of its own copies, so tier 3 could only send it three more
      // requests. When it answers 429, those extra requests also keep the limit in force: 25 of 42 rows of one
      // batch read as broken links (fossil-fuels, 2026-12-27). Wait and ask again instead, then name the 429.
      if (isArchivedCopyUrl(url)) {
        if (archiveClosed) throw new Error('archived copy not read: web.archive.org refuses us (HTTP 429), not asked again for ' + url);
        const waits = [...(deps.archiveRetryWaitsMs ?? [])];
        for (;;) {
          try {
            return await httpFetch(url);
          } catch (e) {
            if (e instanceof ClaudeBarredError) throw e;
            const wait = (e as Error).message === 'HTTP 429' ? waits.shift() : undefined;
            if (wait === undefined && (e as Error).message === 'HTTP 429') archiveClosed = true;
            if (wait === undefined) throw new Error('archived copy not read: ' + (e as Error).message + ' for ' + url, { cause: e });
            await (deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms))))(wait);
          }
        }
      }

      // Tier 1 — plain HTTP
      const host = new URL(url).host;
      const liveWaits = rateLimited.has(host) ? [] : [...(deps.liveRetryWaitsMs ?? [])];
      for (;;) {
        try {
          const t = await httpFetch(url);
          if (looksLikeRealPage(t)) return t;
          if (t) candidates.push(t);
        } catch (e) {
          if (e instanceof ClaudeBarredError) throw e;
          if ((e as Error).message === 'HTTP 429') {
            const wait = liveWaits.shift();
            if (wait !== undefined) {
              await (deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms))))(wait);
              continue;
            }
            rateLimited.add(host);
          }
          /* fall through */
        }
        break;
      }

      // Tier 3 — Wayback snapshot (the headless-browser rung that once sat
      // between tier 1 and tier 3 was removed; see the module header + decision 0003).
      try {
        const t = await wayback(url);
        if (t && looksLikeRealPage(t)) return t;
        if (t) candidates.push(t);
      } catch {
        /* fall through */
      }

      // Best-effort: longest thing we found (the snippet may still be in it),
      // else signal a hard failure → url_broken.
      if (candidates.length) return candidates.sort((a, b) => b.length - a.length)[0];
      throw new Error('all fetch tiers failed for ' + url);
    },

    // Retained for API compatibility; there is no browser to close.
    async close() {},
  };
}

/**
 * One-shot ladder fetch (opens + closes its own session). For single-URL callers: the server's discovery service, which asks
 * robots.txt for EmpoweredVoteBot only, as before 2026-12-27. Claude's names were added for the research tools.
 */
export async function fetchForVerification(url: string): Promise<string> {
  const session = createVerificationFetchSession({ barsClaude: async () => false });
  try {
    return await session.fetch(url);
  } finally {
    await session.close();
  }
}

/**
 * Decode an HTML response body by its declared charset: the Content-Type header's `charset`, else a
 * `<meta charset>` / `<meta http-equiv=Content-Type>` in the first 4 KB, else UTF-8. `res.text()`
 * always decodes UTF-8, and azleg.gov serves windows-1252 Word HTML with no header charset — every §,
 * dash and curly quote became U+FFFD (1,769 in AZ SB 1828's chaptered text). An unknown label falls
 * back to UTF-8 rather than throwing.
 */
export async function decodeHtmlBody(res: Response): Promise<string> {
  return decodeHtmlBytes(new Uint8Array(await res.arrayBuffer()), res.headers.get('content-type') ?? '');
}

/** A Wayback `id_` capture is the original bytes, so an archived PDF is still a PDF: extract it. */
async function archivedBodyToText(res: Response, url: string): Promise<string> {
  const buf = new Uint8Array(await res.arrayBuffer());
  if (isPdfResponse(res.headers.get('content-type') ?? '', buf)) return await extractPdfText(buf);
  return htmlToArticleOrText(decodeHtmlBytes(buf, res.headers.get('content-type') ?? ''), url);
}

export function decodeHtmlBytes(buf: Uint8Array, contentType: string): string {
  const fromHeader = /charset\s*=\s*["']?([A-Za-z0-9._:-]+)/i.exec(contentType)?.[1];
  const head = new TextDecoder('latin1').decode(buf.subarray(0, 4096));
  const fromMeta = /<meta[^>]*charset\s*=\s*["']?([A-Za-z0-9._:-]+)/i.exec(head)?.[1];
  const label = (fromHeader ?? fromMeta ?? 'utf-8').toLowerCase();
  // 🔴 iconv-lite, NOT TextDecoder. `new TextDecoder('windows-1252')` is only as correct as the
  // ICU the Node build happens to carry, and it is NOT correct everywhere. Measured on Windows
  // Node v24.13.0 / ICU 77.1, 2026-12-05: byte 0x96 decodes to U+0096, a C1 control character,
  // where the WHATWG Encoding Standard says U+2013 EN DASH. windows-1252 was silently being
  // treated as latin1.
  //
  // That is not a test problem. Real pages served as windows-1252 are what this fetcher reads,
  // and the damage lands inside citations: a statute cited as `15–711` becomes `15<control>711`,
  // which then fails to match, fails to dedupe, and reads as a page that does not say what it
  // plainly says. It was invisible only because CI's Node decodes it correctly, so the same code
  // was right on one machine and wrong on another.
  //
  // iconv-lite is already a declared dependency and decodes per the standard on every platform.
  // (whatwg-encoding is also correct, but it is only here transitively via cheerio.)
  if (!iconv.encodingExists(label)) return iconv.decode(Buffer.from(buf), 'utf-8');
  return iconv.decode(Buffer.from(buf), label);
}
