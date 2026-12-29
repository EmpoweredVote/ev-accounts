/**
 * councilSites — the one place where our tools do not ask under the name EmpoweredVoteBot.
 *
 * Many city and county councils publish their files, votes and minutes on `<city>.legistar.com`, with a public data service
 * at `webapi.legistar.com`. Both answer 403 to EmpoweredVoteBot, also for robots.txt; under a browser name robots.txt is a
 * 404, so no rule there bars anybody (read 2026-12-29).
 *
 * Founder's decision (Chris Andrews, 2026-12-29): our tools may send a browser name to these hosts, for public council
 * records only. It covers no other host. `legistar1.com`, where some attachments live, bars every bot in its robots.txt: its
 * papers are opened by a person. A site that starts to bar us in robots.txt is obeyed here as everywhere (robotsAllows).
 * scripts/stage5/page_store.py holds the same rule (councilSites.test.ts compares the two).
 */
export const COUNCIL_SITE_UA = 'Mozilla/5.0';

/** `www` is the company's own site, not a council's. */
export function isCouncilRecordSite(url: string): boolean {
  try {
    const u = new URL(url);
    return /^https?:$/.test(u.protocol) && /^(?!www\.)[a-z0-9-]+\.legistar\.com$/.test(u.hostname);
  } catch { return false; }
}

const MAX_HOPS = 5;

/**
 * Fetch a council record page under the browser name. An address that leads off these hosts is not followed, so the name
 * never reaches another site.
 */
export async function fetchCouncilRecord(
  url: string,
  init: RequestInit,
  fetchImpl: (url: string, init?: RequestInit) => Promise<Response>,
): Promise<Response> {
  let at = url;
  for (let hop = 0; hop <= MAX_HOPS; hop++) {
    if (!isCouncilRecordSite(at)) throw new Error('not followed: ' + url + ' leads to another site (' + new URL(at).hostname + ')');
    const headers = new Headers(init.headers);
    headers.set('user-agent', COUNCIL_SITE_UA);
    const res = await fetchImpl(at, { ...init, headers, redirect: 'manual' });
    const next = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
    if (!next) return res;
    at = new URL(next, at).href;
  }
  throw new Error('too many redirects: ' + url);
}
