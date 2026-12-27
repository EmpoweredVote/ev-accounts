/**
 * `verify-stance-research.ts --no-page-requests`: a run that asks no web page for anything, for a batch whose pages were
 * opened once by a person and may not be opened again. The verifier asks for every cited page itself, in a rehearsal
 * too, so on 2026-12-27 it asked again for pages that were to be left alone. The guard stands at the fetch calls, not on
 * the global fetch: some hosts are read through node:https (src/lib/adapters/hostTrust.ts).
 * A California vote read from the copy on this machine (isLocalStateRollCallUrl) asks nothing, so it still verifies.
 * Everything else stays unverified, and a rung then needs --rung-page-checked as before.
 */
import { isLocalStateRollCallUrl } from '../../src/lib/stateRollCallEvidence.js';

export interface PageRequests {
  /** The same fetch, but with the option on every address is refused before any request. */
  guard<T>(fetchFn: (url: string) => Promise<T>): (url: string) => Promise<T>;
  /** The addresses refused so far. */
  readonly refused: ReadonlySet<string>;
}

export function pageRequests(off: boolean): PageRequests {
  const refused = new Set<string>();
  return {
    refused,
    guard: (fetchFn) => async (url) => {
      if (off && !isLocalStateRollCallUrl(url)) {
        refused.add(url);
        throw new Error(`not requested (--no-page-requests): ${url}`);
      }
      return fetchFn(url);
    },
  };
}
