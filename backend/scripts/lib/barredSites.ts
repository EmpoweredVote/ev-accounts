/**
 * Sites whose robots.txt names Claude. No fetch tool, script or unattended session opens them, live or as an archive copy.
 * Their words come only from a page saved by a person, or by a session with the runner present (`hand-saved`; ruling
 * stage5.guide-questionnaires, 2026-12-24 and 2026-12-26). Our fetch steps ask robots.txt for the
 * EmpoweredVoteBot name, which such a site may allow, so the check has to stand before them. scripts/stage5/_barred.py
 * holds the same list for the Python steps (barredSites.test.ts compares the two).
 */
export const BARRED_SITES = ['ivoterguide.com'];

export function isBarredSite(url: string): boolean {
  try {
    const h = new URL(url.trim()).hostname.toLowerCase();
    return BARRED_SITES.some((b) => h === b || h.endsWith(`.${b}`));
  } catch { return false; }
}

/** The same fetch, but a barred site is refused before any request. `code` makes the verifier report robots_disallowed. */
export function refusingBarred<T>(fetchFn: (url: string) => Promise<T>): (url: string) => Promise<T> {
  return async (url) => {
    if (isBarredSite(url)) {
      throw Object.assign(new Error(`robots_disallowed: ${url} is on a site that bars our tools; not requested`), { code: 'robots_disallowed' });
    }
    return fetchFn(url);
  };
}
