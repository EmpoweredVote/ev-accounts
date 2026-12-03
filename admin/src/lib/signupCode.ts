/**
 * Invite code in the address (D5, D38): `/signup?code=ABCD-2345`.
 *
 * The code is a secret, so it must not stay in the address bar where page analytics would record it.
 * `takeCodeFromAddress` reads it, then immediately rewrites the address WITHOUT it (other parameters such as
 * `redirect` are kept), and remembers it in memory only. It runs from main.tsx before anything renders, so it is
 * gone before React and the router read the address. Never browser storage.
 */
let captured: string | null = null;

const CODE_PARAM = 'code';

/** Pure: split a search string into the code and the search string without it. */
export function splitCode(search: string): { code: string | null; rest: string } {
  const params = new URLSearchParams(search);
  const code = params.get(CODE_PARAM);
  params.delete(CODE_PARAM);
  const rest = params.toString();
  return { code: code && code.trim() ? code.trim() : null, rest: rest ? `?${rest}` : '' };
}

/**
 * Reads and removes the code from the current address. Two forms are accepted:
 *   `/signup#code=ABCD-2345`  (the form invite links use: a browser never sends the part after # to any server,
 *                              so the code stays out of host, CDN and proxy request logs; Phase 6 finding)
 *   `/signup?code=ABCD-2345`  (older links: the code WAS sent to the server in the request, so it is the weaker form)
 * Safe to call more than once.
 */
export function takeCodeFromAddress(): string | null {
  if (typeof window === 'undefined') return captured;
  const { pathname, search, hash } = window.location;
  // Only the sign-up pages carry an invite code. `?code=` on /login is the WorkOS sign-in callback: leave it alone.
  if (pathname !== '/signup' && !pathname.startsWith('/signup/')) return captured;
  const fromQuery = splitCode(search);
  const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  const hashCode = hashParams.get(CODE_PARAM);
  const hadQuery = new URLSearchParams(search).has(CODE_PARAM);
  const hadHash = hashParams.has(CODE_PARAM);
  if (hadQuery || hadHash) {
    hashParams.delete(CODE_PARAM);
    const restHash = hashParams.toString();
    window.history.replaceState(window.history.state, '', `${pathname}${fromQuery.rest}${restHash ? `#${restHash}` : ''}`);
  }
  const code = (hashCode && hashCode.trim()) || fromQuery.code;
  if (code) captured = code;
  return captured;
}

/** The code taken from the address, if any (kept in memory for the sign-up screens). */
export function peekCapturedCode(): string | null {
  return captured;
}

/** Used once the screens have taken it, so it is not reused by a later visit in the same page life. */
export function clearCapturedCode(): void {
  captured = null;
}

/** Normalise what a person types: capitals, no stray characters, hyphen after four. "abcd2345" -> "ABCD-2345". */
export function formatCodeInput(raw: string): string {
  const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  return clean.length > 4 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean;
}
