/**
 * Wikimedia Commons API client for county banner sourcing.
 *
 * Spec: docs/superpowers/specs/2026-11-19-county-banner-sourcing-design.md
 */

/**
 * 🔴 A generic client name with NO personal contact details.
 *
 * Wikimedia 429s a fully anonymous User-Agent, so the client is named -- but naming a
 * PERSON here sends their address to every host this pipeline touches. 56 scripts in
 * this directory did exactly that until 2026-11-19. If a host ever demands a real
 * contact address, ask the operator which to use; do not read one out of the repo.
 */
export const USER_AGENT = 'EmpoweredVote-county-banners/1.0 (+https://empowered.vote)';

const API = 'https://commons.wikimedia.org/w/api.php';
const MAX_ATTEMPTS = 4;

/**
 * 🔴🔴 A 429 IS NOT AN ERROR, IT IS AN INSTRUCTION, AND THIS CLIENT USED TO IGNORE IT.
 *
 * Before 2026-12-06 every failure got the same treatment: 4 attempts, linear backoff
 * 2s/4s/6s — about twelve seconds of patience in total — and `Retry-After` was never read.
 * Twelve seconds is nothing to a rate limiter, so a county that tripped one was doomed:
 * four quick failures, a throw, and `build-state-candidates` wrote it out with zero
 * candidates and an untouched `rejected: {}`.
 *
 * 🔴 IT PICKED OFF EXACTLY THE BIGGEST COUNTIES, WHICH MADE IT LOOK LIKE SOMETHING ELSE.
 * Measured on California 2026-12-05/06: Alameda, Los Angeles, Orange, San Diego and Santa
 * Clara all came back empty, and all five are simply the counties that issue the most
 * requests — Los Angeles sweeps 42,045 files, which is 841 metadata calls at 50 titles
 * each on top of 609 category calls. The clean correlation with county size sent the first
 * investigation into the DB containment query (see locate.ts) instead of here. The run log
 * settled it: `Commons failed after 4 attempts (last status 429)`.
 *
 * Three things change that:
 *   1. `Retry-After` is obeyed when Wikimedia sends it — it knows the answer, we do not.
 *   2. A 429 gets its own, longer attempt budget and EXPONENTIAL backoff, not linear.
 *   3. The client paces itself, and a 429 makes it SLOW DOWN FOR THE REST OF THE RUN.
 *
 * (3) is the one that matters at scale. Without it the pipeline sprints back into the same
 * wall on the very next call, and the retry budget is spent on a limit still in force.
 */
const RATE_LIMIT_MAX_ATTEMPTS = 8;
/** Base for exponential 429 backoff: 5s, 10s, 20s, 40s, ... */
const RATE_LIMIT_BACKOFF_MS = 5_000;
/** No single wait longer than this, however much backoff or `Retry-After` asks for. */
const MAX_BACKOFF_MS = 120_000;
/** Floor gap between consecutive requests in normal running. */
const MIN_REQUEST_INTERVAL_MS = 120;
/** Ceiling the adaptive pace may climb to after repeated rate limiting. */
const MAX_REQUEST_INTERVAL_MS = 2_000;

/**
 * Adaptive pacing, shared by every caller in the process.
 *
 * The sweep is already serial — each lane awaits its calls — so what was missing was not
 * concurrency control but a MINIMUM GAP, and a memory of having been told off.
 * `pacingMs` doubles on a 429 and decays slowly on success, so one rate limit teaches the
 * whole run to go gently and a long clean stretch earns the speed back.
 */
let lastRequestAt = 0;
let pacingMs = MIN_REQUEST_INTERVAL_MS;
let cleanRunLength = 0;

/** Current pace, for logging and tests. */
export function currentPacingMs(): number { return pacingMs; }

/** Reset pacing state. Tests only — the sweep wants the memory to persist. */
export function resetPacing(): void {
  lastRequestAt = 0;
  pacingMs = MIN_REQUEST_INTERVAL_MS;
  cleanRunLength = 0;
}

/** Wait out the remaining gap since the previous request. */
async function pace(paceMs: number): Promise<void> {
  if (paceMs <= 0) return;
  const wait = lastRequestAt + paceMs - Date.now();
  if (wait > 0) await sleep(wait);
  lastRequestAt = Date.now();
}

function slowDown(): void {
  cleanRunLength = 0;
  pacingMs = Math.min(MAX_REQUEST_INTERVAL_MS, Math.max(pacingMs * 2, 250));
}

function speedUp(): void {
  // 🔴 EARN IT BACK SLOWLY. Dropping straight to the floor after one good response just
  // walks into the next 429; 20 clean calls is a few seconds of evidence, not a guess.
  if (pacingMs <= MIN_REQUEST_INTERVAL_MS) return;
  if (++cleanRunLength < 20) return;
  cleanRunLength = 0;
  pacingMs = Math.max(MIN_REQUEST_INTERVAL_MS, Math.round(pacingMs / 2));
}

/**
 * `Retry-After` in seconds or as an HTTP date, in milliseconds. Null when absent or junk.
 *
 * ⚠ Defensive about `headers` itself: the stubbed Responses in this directory's tests are
 * plain objects, and a client that assumed a real Headers would throw inside its own
 * retry path — turning a recoverable rate limit into a crash.
 */
export function retryAfterMs(res: { headers?: { get?(name: string): string | null } }): number | null {
  const raw = res.headers?.get?.('retry-after');
  if (!raw) return null;
  const secs = Number(raw.trim());
  if (Number.isFinite(secs) && secs >= 0) return Math.min(secs * 1000, MAX_BACKOFF_MS);
  const when = Date.parse(raw);
  if (Number.isNaN(when)) return null;
  return Math.min(Math.max(when - Date.now(), 0), MAX_BACKOFF_MS);
}

/**
 * How long to stay away after Wikimedia has rate-limited us.
 *
 * 🔴 ONE PLACE DECIDES THIS. Two would drift, and the drift would be invisible: the API
 * lane and the media lane would each look correct on its own while the run as a whole
 * obeyed two different rules about the same limiter.
 *
 * Wikimedia knows how long it wants us gone, so its `Retry-After` always wins; the
 * exponential guess is only for when it does not say.
 */
export function rateLimitWaitMs(
  res: { headers?: { get?(name: string): string | null } },
  attempt: number,
): number {
  return retryAfterMs(res)
    ?? Math.min(RATE_LIMIT_BACKOFF_MS * 2 ** (attempt - 1), MAX_BACKOFF_MS);
}

/** Commons answered, but with a challenge or a block page rather than data. */
export class CommonsBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CommonsBlockedError';
  }
}

export interface CommonsApiOptions {
  /** Base backoff; attempt N waits backoffMs * N. Tests pass 0. */
  backoffMs?: number;
  /** Per-attempt network timeout. Tests pass a small value. */
  timeoutMs?: number;
  /**
   * Minimum gap before this request. Defaults to the adaptive pace, and to 0 when
   * `backoffMs` is 0 — which is how every test in this directory says "do not wait".
   */
  paceMs?: number;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * 🔴🔴 EVERY FETCH IN THIS PIPELINE NEEDS A DEADLINE, AND NONE OF THEM HAD ONE.
 *
 * Node's fetch has NO default timeout. A single stalled TCP connection therefore wedges the
 * whole state sweep FOREVER: the process stays alive, the event loop stays busy, nothing is
 * written, nothing is logged, and the exit code never arrives. Measured on the Indiana sweep
 * 2026-12-01 — it completed 67 of 92 counties and then sat silent for 38 minutes, twice, with
 * the node process healthy. Commons itself was fine throughout (a hand probe with this same
 * User-Agent answered HTTP 200 in 0.18s).
 *
 * ⚠ IT LOOKS EXACTLY LIKE A SLOW COUNTY. Marion County legitimately sweeps 2,448 files, so
 * "no output for several minutes" is normal here and cannot be used to tell a hang from work.
 * That is why the deadline belongs on the request rather than in a watchdog outside it.
 *
 * ⚠ AND A RESUMABLE SCRIPT HIDES IT. Each re-run makes a little progress before hanging again,
 * so the pipeline looks merely slow rather than broken, and a 3,222-county national programme
 * would need a human to keep kicking it.
 */
export const DEFAULT_TIMEOUT_MS = 30_000;

/** A fetch that cannot hang. Rejects with a named, catchable error on deadline. */
export async function fetchWithDeadline(
  url: string,
  init: RequestInit = {},
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    const name = (e as { name?: string } | null)?.name;
    if (name === 'TimeoutError' || name === 'AbortError') {
      // Keep the original abort as `cause`: the message below names the symptom, and without
      // the cause a reader loses which of the two it was and the stack beneath it.
      throw new Error(`timed out after ${timeoutMs}ms: ${url.slice(0, 120)}`, { cause: e });
    }
    throw e;
  }
}

/**
 * One Commons API call, with backoff.
 *
 * 🔴 A WAF REJECTION CAN BE HTTP 200, so this never judges a response by `r.ok` alone.
 * A 200 whose body does not parse as JSON is a challenge page, and returning `{}` for it
 * would read downstream as "this category is empty" -- a wrong answer that looks like a
 * right one. It throws instead.
 */
export async function commonsApi(
  params: Record<string, string | number>,
  opts: CommonsApiOptions = {},
): Promise<unknown> {
  const backoffMs = opts.backoffMs ?? 2000;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const paceMs = opts.paceMs ?? (backoffMs === 0 ? 0 : pacingMs);
  const qs = new URLSearchParams({ ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])), format: 'json', formatversion: '2' });
  let lastStatus = 0;
  let lastError: unknown = null;
  let attempt = 0;
  // 🔴 THE BUDGET DEPENDS ON WHAT WENT WRONG. A rate limit is a wait, not a fault, and
  // deserves more patience than a refused connection; `limit` is therefore recomputed from
  // the last status rather than fixed at the top of the loop.
  for (;;) {
    attempt++;
    const limit = lastStatus === 429 ? RATE_LIMIT_MAX_ATTEMPTS : MAX_ATTEMPTS;
    if (attempt > limit) break;
    await pace(paceMs);
    let res: Response;
    try {
      res = await fetchWithDeadline(`${API}?${qs}`, { headers: { 'User-Agent': USER_AGENT } }, timeoutMs);
    } catch (e) {
      // A timed-out or refused attempt is RETRYABLE, exactly like a 5xx. Letting it throw
      // straight out would turn one bad connection into a failed county; hanging on it (the
      // behaviour before this) turned one bad connection into a failed STATE.
      lastError = e;
      lastStatus = 0;
      if (attempt < MAX_ATTEMPTS) { if (backoffMs) await sleep(backoffMs * attempt); continue; }
      break;
    }
    lastStatus = res.status;
    if (res.status === 429 || res.status === 503) {
      slowDown();
      const limitNow = res.status === 429 ? RATE_LIMIT_MAX_ATTEMPTS : MAX_ATTEMPTS;
      if (attempt >= limitNow) break;
      if (backoffMs) await sleep(rateLimitWaitMs(res, attempt));
      continue;
    }
    if (res.status >= 200 && res.status < 300) {
      speedUp();
      const body = await res.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(body);
      } catch {
        throw new CommonsBlockedError(`Commons answered ${res.status} with a non-JSON body (${body.slice(0, 80)})`);
      }
      // 🔴 MediaWiki answers 200 with {"error":{...}} for a rate limit, a bad parameter
      // or readapidenied. That parses, and the caller would read it as an empty result --
      // the same 'no files' misreading the challenge check exists to prevent.
      const err = (parsed as { error?: { code?: string; info?: string } }).error;
      if (err) {
        // `ratelimited` arrives as a 200 with an error body, so it never reaches the 429
        // branch above — but it means exactly the same thing and must slow us down too.
        if (err.code === 'ratelimited' || err.code === 'maxlag') slowDown();
        throw new CommonsBlockedError(`Commons API error ${err.code ?? 'unknown'}: ${err.info ?? ''}`);
      }
      return parsed;
    }
    if (attempt < MAX_ATTEMPTS && backoffMs) await sleep(backoffMs * attempt);
  }
  const why = lastError ? ` (last error: ${(lastError as Error).message})` : ` (last status ${lastStatus})`;
  throw new Error(`Commons failed after ${attempt - 1} attempts${why}`);
}

/**
 * Fetch something from Wikimedia that is NOT the API: a file's original, a description page.
 *
 * 🔴🔴 THE 429 FIX WAS API-ONLY, AND THE OTHER TWO LANES NEVER GOT IT. `commonsApi` learned
 * to read `Retry-After`, to back off exponentially and to pace the whole run. The two fetches
 * that do not go through it — the IMAGE DOWNLOAD that writes a review frame, and the caption
 * lane's page read — still called `fetchWithDeadline` raw. A rate limit there is not a wait,
 * it is an outright loss with no retry at all, and both losses are quiet:
 *
 *   - a lost frame leaves the option on the review page with no picture, so the operator is
 *     asked to choose between photographs they cannot see;
 *   - a lost page read makes `confirmByCaption` return "not located", which is the same answer
 *     it gives for a caption that genuinely does not name the county. A rate limit therefore
 *     reads downstream as a FINDING ABOUT THE PHOTOGRAPH.
 *
 * 🔴 MEASURED 2026-12-07, re-rendering California's re-spread pages: 120 originals requested
 * back to back, **85 lost to HTTP 429**. A normal sweep hides this, because it renders five
 * frames between long category walks and never bunches them; re-rendering does bunch them, and
 * so will any county whose page turns over completely.
 *
 * ⚠ IT SHARES THE RUN'S PACING WITH THE API, DELIBERATELY. A rate limit met while downloading
 * a file teaches the whole process to go gently, exactly as one met on an API call does. The
 * limiter is not obliged to tell us which of its buckets we emptied, and guessing wrong costs
 * a real sweep.
 *
 * Returns the response for any status it did not retry, INCLUDING a 404: what a missing file
 * means is the caller's to say, and swallowing it here would flatten "gone" into "rate
 * limited". It throws only when the retries are spent.
 */
export async function fetchResource(url: string, opts: CommonsApiOptions = {}): Promise<Response> {
  // 🔴 A URL WE CANNOT PARSE WILL NEVER SUCCEED, SO IT IS NOT WORTH A SINGLE RETRY. Unlike
  // `commonsApi`, which builds its own URL and can trust it, this one is handed whatever a
  // candidate row carries. Retrying such a row burned four attempts and twelve seconds of
  // backoff EACH, turning a data fault into a sweep that merely looked slow — the failure
  // mode this whole client exists to remove.
  try {
    new URL(url);
  } catch {
    throw new Error(`not a fetchable url: ${String(url).slice(0, 120)}`);
  }
  const backoffMs = opts.backoffMs ?? 2000;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const paceMs = opts.paceMs ?? (backoffMs === 0 ? 0 : pacingMs);
  let lastStatus = 0;
  let lastError: unknown = null;
  let attempt = 0;
  for (;;) {
    attempt++;
    // Same rule as `commonsApi`: the budget depends on what went wrong, so it is recomputed
    // from the last status rather than fixed before the first attempt.
    const limit = lastStatus === 429 ? RATE_LIMIT_MAX_ATTEMPTS : MAX_ATTEMPTS;
    if (attempt > limit) break;
    await pace(paceMs);
    let res: Response;
    try {
      res = await fetchWithDeadline(url, { headers: { 'User-Agent': USER_AGENT } }, timeoutMs);
    } catch (e) {
      lastError = e;
      lastStatus = 0;
      if (attempt < MAX_ATTEMPTS) { if (backoffMs) await sleep(backoffMs * attempt); continue; }
      break;
    }
    lastStatus = res.status;
    if (res.status === 429 || res.status === 503) {
      slowDown();
      const limitNow = res.status === 429 ? RATE_LIMIT_MAX_ATTEMPTS : MAX_ATTEMPTS;
      if (attempt >= limitNow) break;
      if (backoffMs) await sleep(rateLimitWaitMs(res, attempt));
      continue;
    }
    if (res.status >= 200 && res.status < 300) speedUp();
    return res;
  }
  const why = lastError ? ` (last error: ${(lastError as Error).message})` : ` (last status ${lastStatus})`;
  throw new Error(`Commons fetch failed after ${attempt - 1} attempts${why}: ${url.slice(0, 120)}`);
}
