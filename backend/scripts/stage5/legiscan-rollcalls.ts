/**
 * legiscan-rollcalls — map official roll-call pages to LegiScan roll calls by state, bill, chamber and counts.
 *
 *   npx tsx --env-file=.env scripts/stage5/legiscan-rollcalls.ts <ST> <vote-pages.json> <out.json>
 *
 * vote-pages.json: [{ url, bill: "SB0010", year: 2025, chamber: "H"|"S", yea, nay }] (yea < 0 matches any count).
 * A hit on a bill converted from Open States data also carries `openstates: true` and the roll call's own page.
 * Prints one line per page with every candidate LegiScan roll call; pick by date and motion, and check the
 * person-level votes later with the cross-check (STAGE5 step 7.7). Every LegiScan call counts against the cap.
 * A Maine vote before the 128th Legislature that no dataset holds is looked up in the Legislative Record of its day
 * (me-record-votes.ts); such a hit carries `record: true` and the Record's address as `state_link`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { pool } from '../../src/lib/db.js';
import { legiscanQuery } from '../../src/lib/legiscan/client.js';
import { sessionsForYear } from './lib.js';
import { meLegislatureOn, meRecordHits, ME_RECORD_BEFORE } from './me-record-votes.js';
import path from 'node:path';

const [st, inp, outp] = process.argv.slice(2);
const key = process.env.LEGISCAN_API_KEY;
if (!st || !inp || !outp || !key) {
  console.error('usage: legiscan-rollcalls.ts <ST> <vote-pages.json> <out.json>   (needs LEGISCAN_API_KEY)');
  process.exit(2);
}
const pages: any[] = JSON.parse(readFileSync(inp, 'utf8'));
// A lower chamber named the Assembly is 'A' in LegiScan and 'H' in a vote read from the legislature's own page (Nevada AB 416, 2025).
const lower = (c: string) => (c === 'A' ? 'H' : c);
const memo = new Map<string, any>();
const q = async (op: string, p: Record<string, string>) => {
  const k = op + JSON.stringify(p);
  if (!memo.has(k)) memo.set(k, await legiscanQuery(key, op, p));
  return memo.get(k);
};
// No page to look up: ask nothing (2026-12-23, an empty plan cost one live call on a day when none was allowed).
const sessions: any[] = pages.length ? (await q('getSessionList', { state: st })).sessions : [];
const out: any[] = [];
for (const pg of pages) {
  const cands = sessionsForYear(sessions, pg.year);
  const hits: any[] = [];
  for (const s of cands) {
    const list = (await q('getMasterListRaw', { id: String(s.session_id) })).masterlist ?? {};
    for (const [k, b] of Object.entries<any>(list)) {
      if (k === 'session' || b?.number !== pg.bill) continue;
      const bill = (await q('getBill', { id: String(b.bill_id) })).bill;
      for (const v of bill.votes ?? []) {
        if (lower(v.chamber) === lower(pg.chamber) && (pg.yea < 0 || (Number(v.yea) === pg.yea && Number(v.nay) === pg.nay))) {
          // A bill converted from Open States data (scripts/stage5/openstates/) has no legiscan.com page: its roll call
          // is cited on the legislature's own page, `state_link` (state_legiscan.py pairs).
          hits.push({ session: s.session_name, roll_call_id: v.roll_call_id, date: v.date, desc: v.desc, yea: v.yea, nay: v.nay, bill_url: bill.url,
            ...(bill._openstates ? { openstates: true, bill_number: bill.bill_number, special: Number(bill.session?.special ?? 0), state_link: v.state_link ?? '' } : {}) });
        }
      }
    }
  }
  if (st === 'ME' && !hits.length && pg.date && meLegislatureOn(pg.date) < ME_RECORD_BEFORE) {
    hits.push(...await meRecordHits(pg, path.join(path.dirname(outp), 'me-record')));
  }
  out.push({ ...pg, hits });
  console.log(pg.url.slice(-14), pg.bill, hits.map((h) => `${h.roll_call_id} ${h.date} ${h.desc} ${h.yea}-${h.nay} [${h.session}]`).join(' | ') || 'NONE');
}
writeFileSync(outp, JSON.stringify(out, null, 1));
await pool.end();
