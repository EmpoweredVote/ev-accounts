// Pilot helper (not committed: _-prefixed path is git-ignored). Bill-first lookup for Indiana.
// Usage: npx tsx data/stance-research/2026-11-28-in-legislature-pilot/_tools/in-bill.ts <year> <BILLNO> [<year> <BILLNO> ...]
// Prints, for each bill: LegiScan bill URL, title, description, sponsors (names only), and for each
// roll call the tally and how the pilot members voted, as the canonical LegiScan line the verifier checks.
import 'dotenv/config';
import { legiscanQuery } from '../../../../src/lib/legiscan/client.js';
import { pool } from '../../../../src/lib/db.js';

const KEY = process.env.LEGISCAN_API_KEY ?? '';
const WATCH = (process.env.WATCH ?? 'Bray,Yoder,GiaQuinta').split(',').map((s) => s.toLowerCase());
const q = (op: string, p: Record<string, string> = {}) => legiscanQuery(KEY, op, p);

const sessions: any[] = (await q('getSessionList', { state: 'IN' })).sessions;
const masterCache = new Map<number, any>();
async function findBill(year: number, billNo: string, special: boolean) {
  const cands = sessions.filter((s) => s.year_start === year && (special ? s.special === 1 : s.special === 0));
  for (const s of cands) {
    if (!masterCache.has(s.session_id)) masterCache.set(s.session_id, (await q('getMasterList', { id: String(s.session_id) })).masterlist);
    const ml = masterCache.get(s.session_id);
    for (const k of Object.keys(ml)) if (ml[k]?.number === billNo) return { session: s, bill_id: ml[k].bill_id };
  }
  return null;
}

const args = process.argv.slice(2);
for (let i = 0; i < args.length; i += 2) {
  const year = Number(args[i]);
  let billNo = args[i + 1];
  const special = billNo.endsWith('ss');
  if (special) billNo = billNo.slice(0, -2);
  const hit = await findBill(year, billNo, special);
  if (!hit) { console.log(`\n=== ${year} ${billNo}: NOT FOUND`); continue; }
  const bill = (await q('getBill', { id: String(hit.bill_id) })).bill;
  console.log(`\n=== ${hit.session.session_name} ${bill.bill_number} — ${bill.title}`);
  console.log(`url: ${bill.url}`);
  console.log(`desc: ${bill.description}`);
  console.log(`sponsors: ${bill.sponsors.map((s: any) => `${s.name}(${['s', 'primary', 'co', 'joint'][s.sponsor_type_id] ?? s.sponsor_type_id})`).join(', ')}`);
  for (const v of bill.votes) {
    const rc = (await q('getRollCall', { id: String(v.roll_call_id) })).roll_call;
    const people = new Map<number, any>();
    const watched = rc.votes.filter((x: any) => true);
    const lines: string[] = [];
    for (const x of watched) {
      if (!people.has(x.people_id)) {
        // name lookup only for watched surnames: use getPerson sparingly
      }
    }
    console.log(`  rc ${rc.roll_call_id} ${rc.chamber} ${rc.date} "${rc.desc}" yea=${rc.yea} nay=${rc.nay} nv=${rc.nv} absent=${rc.absent}  https://legiscan.com/IN/rollcall/${bill.bill_number}/id/${rc.roll_call_id}`);
    (globalThis as any).__rcs ??= [];
    (globalThis as any).__rcs.push({ rc, bill, session: hit.session });
  }
}

// Resolve watched members by session people list (one query per session).
const peopleBySession = new Map<number, any[]>();
for (const { rc, bill, session } of (globalThis as any).__rcs ?? []) {
  if (!peopleBySession.has(session.session_id)) peopleBySession.set(session.session_id, (await q('getSessionPeople', { id: String(session.session_id) })).sessionpeople.people);
  const ppl = peopleBySession.get(session.session_id)!;
  for (const x of rc.votes) {
    const p = ppl.find((pp: any) => pp.people_id === x.people_id);
    if (!p || !WATCH.includes(String(p.last_name).toLowerCase())) continue;
    const ch = { H: 'House', S: 'Senate' }[rc.chamber as 'H' | 'S'] ?? rc.chamber;
    console.log(`LegiScan IN ${session.session_name} ${bill.bill_number}, roll call ${rc.roll_call_id} (${ch}, ${rc.date}, "${rc.desc}"): ${p.name} voted ${x.vote_text}.   [tally ${rc.yea}-${rc.nay}]`);
  }
}
await pool.end();
