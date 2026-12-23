/**
 * bareSource.ts — keep a rewrite from replacing a precise citation with a bare site address.
 *
 * check-stance-sources.mjs fails a row whose every source is a site root (PRIMARY_SITE_NO_PATH). A finding in the
 * source store can carry a bare root, because its id is a hash that includes the url. So a row repaired by hand
 * (CA_0364 added the section anchor) went back to the bare root when a summary was written from the same finding
 * (2026-12-23), and master went red a second time for the same row.
 */

/** Mirrors the SQL predicate in check-stance-sources.mjs: scheme, host, nothing after it but slashes. */
export function isBareRoot(url: string): boolean {
  return /^https?:\/\/(www\.)?[a-z0-9.-]+$/i.test(url.replace(/^\/+|\/+$/g, ''));
}

const host = (url: string): string => url.replace(/^https?:\/\//i, '').replace(/^www\./i, '').split(/[/?#]/)[0].toLowerCase();

/**
 * `next`, with each bare root replaced by the row's own current source on the same host, when there is exactly one
 * precise one to choose. Order and length never change: the summary's [n] markers count on them.
 */
export function keepPreciseSources(next: string[], current: string[] | null): string[] {
  return next.map((u) => {
    if (!isBareRoot(u)) return u;
    const precise = [...new Set((current ?? []).filter((c) => !isBareRoot(c) && host(c) === host(u)))];
    return precise.length === 1 ? precise[0] : u;
  });
}

/** True when a write would leave the row with nothing but bare roots and it is not already in that state. */
export function wouldBecomeBare(next: string[], current: string[] | null): boolean {
  const allBare = (xs: string[]) => xs.length > 0 && xs.every(isBareRoot);
  return allBare(next) && !allBare(current ?? []);
}

/** Addresses a reader cannot open: a space means a working note, or a second address, is stuck to the link. */
export const brokenSources = (sources: string[]): string[] => sources.filter((u) => !/^https?:\/\/\S+$/.test(u));
