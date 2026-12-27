/**
 * bareSource.ts — keep a rewrite from replacing a precise citation with a bare site address.
 *
 * check-stance-sources.mjs fails a row whose every source is a site root (PRIMARY_SITE_NO_PATH). A finding in the
 * source store can carry a bare root, because its id is a hash that includes the url. So a row repaired by hand
 * (CA_0364 added the section anchor) went back to the bare root when a summary was written from the same finding
 * (2026-12-23), and master went red a second time for the same row.
 *
 * The same loss happens to a Candidate Connection survey link (2026-12-27): the finding carries the plain Ballotpedia
 * page, the repaired row carries the page plus #Campaign_themes, and CI's BALLOTPEDIA_ONLY fails a seat on the plain one.
 */
import { CC_ANCHOR_PATTERN } from './candidate-connection.mjs';

/** Mirrors the SQL predicate in check-stance-sources.mjs: scheme, host, nothing after it but slashes. */
export function isBareRoot(url: string): boolean {
  return /^https?:\/\/(www\.)?[a-z0-9.-]+$/i.test(url.replace(/^\/+|\/+$/g, ''));
}

const host = (url: string): string => url.replace(/^https?:\/\//i, '').replace(/^www\./i, '').split(/[/?#]/)[0].toLowerCase();

const SURVEY_LINK = new RegExp(CC_ANCHOR_PATTERN, 'i');

/** Mirrors BALLOTPEDIA_ONLY in check-stance-sources.mjs: a Ballotpedia address that does not link the survey section. */
export const isPlainBallotpedia = (url: string): boolean => /ballotpedia/i.test(url) && !SURVEY_LINK.test(url);

/** True when CI would fail a seat on these sources. A blank (value 0) is outside that check. */
export const onlyPlainBallotpedia = (sources: string[]): boolean => sources.length > 0 && sources.every(isPlainBallotpedia);

/** The page itself: no scheme, www., fragment or closing slash. */
const page = (url: string): string => url.trim().replace(/#.*$/, '').replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/+$/, '').toLowerCase();

/**
 * `next`, with each bare root replaced by the row's own current source on the same host, when there is exactly one
 * precise one to choose, and each plain Ballotpedia page by the row's own survey link to that same page. Order and
 * length never change: the summary's [n] markers count on them.
 */
export function keepPreciseSources(next: string[], current: string[] | null): string[] {
  return next.map((u) => {
    if (isPlainBallotpedia(u)) return (current ?? []).find((c) => SURVEY_LINK.test(c) && page(c) === page(u)) ?? u;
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
