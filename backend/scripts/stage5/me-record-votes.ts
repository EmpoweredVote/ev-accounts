/**
 * me-record-votes — find a Maine floor vote that no dataset on disk holds in the Legislative Record of its day.
 *
 * Maine's roll calls before the 128th Legislature (December 2016) are in no LegiScan dataset we keep and no Open States
 * dump, and the House's own roll-call PDFs start with the 128th. The Legislative Record (lldc.mainelegislature.org, no
 * robots.txt) prints them all: one PDF per chamber per sitting day. legiscan-rollcalls.ts calls meRecordHits for a Maine
 * vote page that got no hit and falls before the 128th. It reads the chamber's listing of that Legislature, the day's
 * file (a day the listing holds no file of, or two, gives no hit), and every roll call the day prints, through the
 * verifier's own reader (stateRollCallEvidence.ts, readMaineRecord): a roll call is a hit only when the reader reads it as
 * a vote on this bill and its Yea and Nay counts are the page's. The hit is cited on the day's file with the roll call and
 * the bill after a #, as the verifier reads it.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { extractPdfItems } from '../../src/lib/pdfText.js';
import { explainMaineVote, maineRecordVoteUrl, pdfBodyFor } from '../../src/lib/stateRollCallEvidence.js';
import { EMPOWERED_VOTE_UA } from '../../src/lib/verificationFetch.js';
import { meRecordDirUrl, meRecordFiles } from './openstates/fetch-legislature-rollcalls.js';

/** The first Legislature whose roll calls a dataset on disk holds; earlier votes are looked up in the Record. */
export const ME_RECORD_BEFORE = 128;

/** The Legislature sitting on a day: the Nth sits from its swearing-in in early December of 2N+1760. */
export function meLegislatureOn(day: string): number {
  const y = Number(day.slice(0, 4));
  const n = Math.floor((y - 1760) / 2);
  return day >= `${2 * n + 1760}-12-01` ? n : n - 1;
}

export interface MeRecordPage { bill: string; chamber: 'H' | 'S'; date: string; yea: number; nay: number }
export interface MeRecordHit { session: string; roll_call_id: number; date: string; desc: string; yea: number; nay: number; bill_url: string; record: true; special: 0; state_link: string }

/**
 * The hits of one vote page in the day's Record body (the PDF's positioned runs, pdfBodyFor): each roll call the day
 * prints that the reader reads as a vote on this bill with the page's counts. Pure: no network.
 */
export function meRecordHitsInBody(body: string, file: string, pg: MeRecordPage): MeRecordHit[] {
  const ld = Number(/^LD(\d+)$/.exec(pg.bill)?.[1]);
  if (!ld) return [];
  const rolls = new Set<number>();
  for (const l of body.split('\n')) for (const m of l.matchAll(pg.chamber === 'H' ? /ROLL CALL NO\. ?(\d+)V?\b/g : /ROLL CALL \(#(\d+)\)/g)) rolls.add(Number(m[1]));
  const hits: MeRecordHit[] = [];
  for (const rc of [...rolls].sort((a, b) => a - b)) {
    const url = maineRecordVoteUrl(file, rc, ld);
    const v = explainMaineVote([body], url);
    if ('refused' in v || v.groups.Yea.length !== pg.yea || v.groups.Nay.length !== pg.nay) continue;
    hits.push({ session: v.session, roll_call_id: rc, date: v.date, desc: v.question, yea: pg.yea, nay: pg.nay, bill_url: '', record: true, special: 0, state_link: url });
  }
  return hits;
}

let last = 0;
async function get(url: string, cache: string): Promise<Buffer> {
  const file = path.join(cache, createHash('sha1').update(url).digest('hex').slice(0, 24));
  if (existsSync(file)) return readFileSync(file);
  const wait = last + 1_000 - Date.now(); // no Crawl-delay is stated: one request a second is ours
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  last = Date.now();
  const res = await fetch(url, { headers: { 'User-Agent': EMPOWERED_VOTE_UA } });
  if (res.status !== 200) throw new Error(`${url}: HTTP ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  mkdirSync(cache, { recursive: true });
  writeFileSync(file, bytes);
  return bytes;
}

/** The hits of one vote page, read from the Record of its day; [] when the listing holds no single file of that day. */
export async function meRecordHits(pg: MeRecordPage, cache: string): Promise<MeRecordHit[]> {
  const leg = meLegislatureOn(pg.date);
  if (leg >= ME_RECORD_BEFORE) return [];
  const chamber = pg.chamber === 'H' ? 'House' : 'Senate';
  const files = meRecordFiles((await get(meRecordDirUrl(String(leg), chamber), cache)).toString('utf8'), String(leg), chamber);
  const file = files.get(pg.date);
  if (!file) return [];
  const bytes = await get(file, cache);
  if (bytes.subarray(0, 5).toString() !== '%PDF-') throw new Error(`${file}: not a PDF`);
  return meRecordHitsInBody(pdfBodyFor(file + '#RC1-LD1', await extractPdfItems(new Uint8Array(bytes))), file, pg);
}
