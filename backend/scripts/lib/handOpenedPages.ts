/**
 * Old source pages a person opened by hand in a browser and saved (ruling 2026-12-24, Chris Andrews, voting-rights
 * step 6). A blank may replace an old rung only after that rung's own sources were examined
 * (checkBlankExaminedFallback). Some of those pages sit on sites our programs do not visit. For BLANKS IN A DRAFT
 * SEASON ONLY, `verify-stance-research.ts --hand-opened <manifest>` accepts the saved copy as examined and never
 * requests the address. A rung, and the open season, keep the ordinary check.
 *
 * A saved copy is not machine verification: it verifies no passage, counts toward no threshold and is never published
 * as a source. The review row records the address, the date and the file's sha256 (`hand_opened`).
 *
 * Manifest: {"pages":[{"url","file","sha256","opened_on":"YYYY-MM-DD"}]}, `file` relative to the manifest's folder.
 * Each saved file starts with two lines, then a blank line, then the page as the browser showed it:
 *   Address: <the exact address opened>
 *   Opened: <YYYY-MM-DD>
 * Anything missing or not matching refuses the whole run. An address is compared as written: a page opened under one
 * address is not proof for another spelling of it.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { resolveHumanSavedPath } from './snapshotSources.js';
import { sha256Hex, type HandOpenedMark } from '../../src/lib/humanSavedCopy.js';
import { isChallengePage } from '../../src/lib/verificationFetch.js';

export class HandOpenedError extends Error {}

const isDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
  && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;

export function loadHandOpenedPages(
  manifestPath: string,
  today: string = new Date().toISOString().slice(0, 10),
  read: (p: string) => string = (p) => readFileSync(p, 'utf8'),
  exists: (p: string) => boolean = existsSync,
): Map<string, HandOpenedMark> {
  if (!exists(manifestPath)) throw new HandOpenedError(`--hand-opened file not found: ${manifestPath}`);
  let raw: unknown;
  try { raw = JSON.parse(read(manifestPath)); } catch (e) { throw new HandOpenedError(`${manifestPath} is not JSON: ${(e as Error).message}`); }
  const pages = (raw as { pages?: unknown } | null)?.pages;
  if (!Array.isArray(pages) || pages.length === 0) throw new HandOpenedError(`${manifestPath} lists no pages`);
  const out = new Map<string, HandOpenedMark>();
  const problems: string[] = [];
  pages.forEach((p: Record<string, unknown> | null, i) => {
    const url = p?.url, file = p?.file, on = p?.opened_on;
    const at = `pages[${i}] ${String(url)}`;
    if (typeof url !== 'string' || !/^https?:\/\/\S+$/.test(url)) { problems.push(`${at}: url is not a web address`); return; }
    if (out.has(url)) { problems.push(`${at}: listed twice`); return; }
    if (!isDay(on) || on > today) { problems.push(`${at}: opened_on ${String(on)} is not a past date (YYYY-MM-DD)`); return; }
    const path = typeof file === 'string' && file ? resolveHumanSavedPath(dirname(manifestPath), file) : null;
    if (path === null) { problems.push(`${at}: file ${String(file)} is missing or outside the manifest's folder`); return; }
    if (!exists(path)) { problems.push(`${at}: saved file ${String(file)} does not exist`); return; }
    const text = read(path);
    const sha256 = sha256Hex(text);
    if (p?.sha256 !== sha256) { problems.push(`${at}: saved file ${String(file)} is not the one listed (sha256 differs)`); return; }
    const m = /^Address: (\S+)\r?\nOpened: (\S+)\r?\n\r?\n([\s\S]*)$/.exec(text);
    if (!m) { problems.push(`${at}: saved file ${String(file)} does not start with its Address and Opened lines`); return; }
    if (m[1] !== url) { problems.push(`${at}: saved file ${String(file)} is of another address, ${m[1]}`); return; }
    if (m[2] !== on) { problems.push(`${at}: saved file ${String(file)} was opened on ${m[2]}, the manifest says ${on}`); return; }
    if (!m[3].trim() || isChallengePage(m[3])) { problems.push(`${at}: saved file ${String(file)} holds no page (empty, or a bot check)`); return; }
    out.set(url, { opened_on: on, sha256 });
  });
  if (problems.length) throw new HandOpenedError(`hand-opened pages refused:\n- ${problems.join('\n- ')}`);
  return out;
}

/** A page as a browser showed it: the text below the file's Address and Opened lines. */
export interface BrowserPage extends HandOpenedMark { text: string }

/**
 * Copies of pages whose words a script draws, so a plain request gets an empty shell (`topic-stage5-write.ts
 * --browser-pages`). Same manifest, same saved files and same refusals as `loadHandOpenedPages`, with the page's text.
 */
export function loadBrowserPages(
  manifestPath: string,
  today?: string,
  read: (p: string) => string = (p) => readFileSync(p, 'utf8'),
  exists: (p: string) => boolean = existsSync,
): Map<string, BrowserPage> {
  const marks = loadHandOpenedPages(manifestPath, today, read, exists);
  const { pages } = JSON.parse(read(manifestPath)) as { pages: { url: string; file: string }[] };
  return new Map(pages.map(({ url, file }) => {
    const text = read(resolveHumanSavedPath(dirname(manifestPath), file)!);
    return [url, { ...marks.get(url)!, text: text.replace(/^Address: .*\r?\nOpened: .*\r?\n\r?\n/, '') }];
  }));
}

/** Hand-opened addresses the batch itself would request: a row's cited source is fetched, so it cannot be on the list. */
export function handOpenedCited(hand: Map<string, HandOpenedMark>, cited: Iterable<string>): string[] {
  return [...new Set([...cited].map((u) => u.trim()))].filter((u) => hand.has(u));
}

/**
 * Which of an old rung's sources still load. A hand-opened one is not requested and not required again: it was
 * examined by hand, and comes back in `byHand` for the review row. Everything else is asked of `loads`, as before.
 */
export async function examineOldSources(
  sources: string[], hand: Map<string, HandOpenedMark>, loads: (url: string) => Promise<boolean>,
): Promise<{ live: Map<string, boolean>; byHand: ({ url: string } & HandOpenedMark)[] }> {
  const live = new Map<string, boolean>();
  const byHand: ({ url: string } & HandOpenedMark)[] = [];
  for (const u of new Set(sources)) {
    const mark = hand.get(u.trim());
    if (mark) { live.set(u, false); live.set(u.trim(), false); byHand.push({ url: u.trim(), ...mark }); continue; }
    live.set(u, await loads(u));
  }
  return { live, byHand };
}
