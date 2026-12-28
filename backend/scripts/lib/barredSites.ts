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

/**
 * From when the store refuses a finding on such a site that no person saved (sourceStore.ts, link_copies.py). akleg.gov lets
 * everybody in but Claude, and until 2026-12-27 our tools asked robots.txt for their own name only: 334 findings of 61 people
 * came from it. They stay valid, and `source-store -- validate` counts them at every run (toolFetchedBacklog); a later one
 * needs a page a person saved. It is not in BARRED_SITES, because the fetch tools read its robots.txt themselves.
 */
export const REFUSED_FROM: Readonly<Record<string, string>> = {
  'ivoterguide.com': '2026-12-24T21:00:00.000Z',
  'akleg.gov': '2026-12-28T06:00:00.000Z',
};

/** The entry of REFUSED_FROM this address falls under. */
export function refusedSite(url: string): { host: string; from: string } | undefined {
  let h: string;
  try { h = new URL(url.trim()).hostname.toLowerCase(); } catch { return undefined; }
  const host = Object.keys(REFUSED_FROM).find((b) => h === b || h.endsWith(`.${b}`));
  return host ? { host, from: REFUSED_FROM[host] } : undefined;
}

/**
 * The same fetch, but a barred site is refused before any request. `code` makes the verifier report robots_disallowed.
 * `barsClaude` reads the site's own robots.txt (robotsBarsClaude): give it to a fetch that does not ask by itself.
 */
export function refusingBarred<T>(fetchFn: (url: string) => Promise<T>, barsClaude?: (url: string) => Promise<boolean>): (url: string) => Promise<T> {
  return async (url) => {
    if (isBarredSite(url) || (barsClaude && (await barsClaude(url)))) {
      throw Object.assign(new Error(`robots_disallowed: ${url} is on a site that bars our tools; not requested`), { code: 'robots_disallowed' });
    }
    return fetchFn(url);
  };
}
