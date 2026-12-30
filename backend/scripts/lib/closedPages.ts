/**
 * Old source pages that nobody opened because their site refuses automated readers, and whose BILL TEXT was read
 * instead from the shared store (ruling 2026-12-24, Chris Andrews, abortion step 10: "do not open them; read the text
 * of the bills they cite through `npm run bill-text`, and record plainly that the old page was not opened").
 *
 * A batch folder may hold closed-pages.json: {"ruling":"<who, when>","pages":[{"url","bill","file","sha256"}]}, `file`
 * (the bill text read) relative to the folder. For BLANKS IN A DRAFT SEASON ONLY, verify-stance-research.ts then does not
 * look for such a page, live or archived. It is no pass: the page counts as not examined and not loadable, so the blank
 * still waits for an approval that names it. A listed page whose site does allow us is requested as always.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolveHumanSavedPath } from './snapshotSources.js';
import { sha256Hex } from '../../src/lib/humanSavedCopy.js';

export class ClosedPagesError extends Error {}
export interface ClosedPage { bill: string; sha256: string }

export function loadClosedPages(
  dir: string, read: (p: string) => string = (p) => readFileSync(p, 'utf8'), exists: (p: string) => boolean = existsSync,
): Map<string, ClosedPage> {
  const out = new Map<string, ClosedPage>();
  const manifest = join(dir, 'closed-pages.json');
  if (!exists(manifest)) return out;
  let raw: { ruling?: unknown; pages?: unknown } | null;
  try { raw = JSON.parse(read(manifest)); } catch (e) { throw new ClosedPagesError(`${manifest} is not JSON: ${(e as Error).message}`); }
  if (typeof raw?.ruling !== 'string' || !raw.ruling.trim()) throw new ClosedPagesError(`${manifest} names no ruling`);
  if (!Array.isArray(raw.pages) || raw.pages.length === 0) throw new ClosedPagesError(`${manifest} lists no pages`);
  const problems: string[] = [];
  (raw.pages as (Record<string, unknown> | null)[]).forEach((p, i) => {
    const at = `pages[${i}] ${String(p?.url)}`;
    if (typeof p?.url !== 'string' || !/^https?:\/\/\S+$/.test(p.url)) { problems.push(`${at}: url is not a web address`); return; }
    const m = typeof p.bill === 'string' ? /^[A-Z]{2}-[A-Z]+-(\d+)-\d{4}(-S\d+)?$/.exec(p.bill) : null;
    if (!m) { problems.push(`${at}: bill ${String(p.bill)} is not a bill id`); return; }
    if (!new RegExp(`(?<!\\d)0*${m[1]}(?!\\d)`).test(p.url)) { problems.push(`${at}: the address does not hold the number of ${String(p.bill)}`); return; }
    const path = typeof p.file === 'string' && p.file ? resolveHumanSavedPath(dir, p.file) : null;
    if (path === null || !exists(path)) { problems.push(`${at}: bill text ${String(p.file)} is missing or outside the folder`); return; }
    const text = read(path);
    if (sha256Hex(text) !== p.sha256) { problems.push(`${at}: bill text ${String(p.file)} is not the one listed (sha256 differs)`); return; }
    if (!text.startsWith(`# ${String(p.bill)} |`)) { problems.push(`${at}: ${String(p.file)} is not the store's text of ${String(p.bill)}`); return; }
    out.set(p.url, { bill: p.bill as string, sha256: p.sha256 as string });
  });
  if (problems.length) throw new ClosedPagesError(`closed pages refused:\n- ${problems.join('\n- ')}`);
  return out;
}

/** Leave the page alone? Only when it is listed AND its site refuses us today. */
export async function isClosedPage(url: string, closed: Map<string, ClosedPage>, robotsAllows: (u: string) => Promise<boolean>): Promise<boolean> {
  return closed.has(url.trim()) && !(await robotsAllows(url.trim()));
}
