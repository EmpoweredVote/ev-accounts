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
  const qs = new URLSearchParams({ ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])), format: 'json', formatversion: '2' });
  let lastStatus = 0;
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let res: Response;
    try {
      res = await fetchWithDeadline(`${API}?${qs}`, { headers: { 'User-Agent': USER_AGENT } }, timeoutMs);
    } catch (e) {
      // A timed-out or refused attempt is RETRYABLE, exactly like a 5xx. Letting it throw
      // straight out would turn one bad connection into a failed county; hanging on it (the
      // behaviour before this) turned one bad connection into a failed STATE.
      lastError = e;
      lastStatus = 0;
      if (attempt < MAX_ATTEMPTS) { await sleep(backoffMs * attempt); continue; }
      break;
    }
    lastStatus = res.status;
    if (res.status >= 200 && res.status < 300) {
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
      if (err) throw new CommonsBlockedError(`Commons API error ${err.code ?? 'unknown'}: ${err.info ?? ''}`);
      return parsed;
    }
    if (attempt < MAX_ATTEMPTS) await sleep(backoffMs * attempt);
  }
  const why = lastError ? ` (last error: ${(lastError as Error).message})` : ` (last status ${lastStatus})`;
  throw new Error(`Commons failed after ${MAX_ATTEMPTS} attempts${why}`);
}
