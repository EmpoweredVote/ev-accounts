/**
 * database-acts.ts — votes and sponsorships in the DATABASE, on any bill whose title holds the topic's words, of the people
 * coded "nothing found" (or, with --outcome, of the people who already have a result: a missed act can move them). The pre-fill and earlier_offices.py see only the bills of the source store and the bill tables.
 *
 *   npx tsx scripts/stage5/database-acts.ts --codes <stage5>/codes --words "<regex>" --out <tsv> [--outcome no-stance|seated|doesnt-fit|all] [--store <source-store dir>]
 *
 * Why: on abortion (step 37, 2026-12-27) people stood as "nothing found" with votes on abortion bills in our own database:
 * nobody had put those bills in the store. Titles only, so use wide words, and read the bill before it places anybody.
 * Each vote shows its motion: a vote on a motion about the bill is not a vote on the bill.
 * One row per person and bill. `on_file` names a stored act of that person on a bill of the same state and number, at most two
 * years apart; an act without a date is matched on state and number alone. Reads only; writes the TSV.
 * A sponsorship has no date in the database: read `session`, or a bill of the same number from another year is taken for this one.
 * Exit 0: nothing new; 1: acts not on file; 2: nothing could be examined.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { loadBackendEnv } from '../lib/cliEnv.js';
import type { Finding } from '../lib/sourceStore.js';
import { STORE, parseArgs, readPersonFindings } from './coder-io.js';

export interface DbBill { id: string; jurisdiction: string; number: string; title: string; session?: string }
export interface DbAct { politician_id: string; bill_id: string; act: string; date: string }
export interface ActRow { politician_id: string; bill: DbBill; acts: string[]; date: string; on_file: string[] }

/** 'H.B. 0481' and 'HB-481' are one bill. */
export const billKey = (n: string): string => n.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/([A-Z])0+(?=\d)/g, '$1');

/** A vote on a bill's page can be on a motion ("Challenge the Chair"): the row must show what was voted on. */
export const voteAct = (position: string, question: string | null): string => `vote ${position} [${(question ?? '').replace(/\s+/g, ' ').trim() || 'motion not stated'}]`;

/** The stored instrument ids start with the state's letters; the database holds its name ('idaho', 'federal'). */
export function sameBill(instrumentId: string, findingDate: string, bill: DbBill, date: string, code: string): boolean {
  const p = instrumentId.split('-');
  if (p.length < 4 || p[0] !== code || billKey(p.slice(1, -1).join('')) !== billKey(bill.number)) return false;
  return !date || Math.abs(Number(findingDate.slice(0, 4)) - Number(date.slice(0, 4))) <= 2;
}

export function actRows(acts: DbAct[], bills: DbBill[], codes: Map<string, string>, findingsOf: (id: string) => Pick<Finding, 'instrument_id' | 'date'>[]): ActRow[] {
  const byId = new Map(bills.map((b) => [b.id, b]));
  const rows = new Map<string, ActRow>();
  for (const a of acts) {
    const bill = byId.get(a.bill_id);
    if (!bill) continue;
    const k = `${a.politician_id} ${a.bill_id}`;
    const r = rows.get(k) ?? { politician_id: a.politician_id, bill, acts: [], date: '', on_file: [] };
    if (!r.acts.includes(a.act)) r.acts.push(a.act);
    if (a.date > r.date) r.date = a.date;
    rows.set(k, r);
  }
  for (const r of rows.values()) {
    const code = codes.get(r.bill.jurisdiction.toLowerCase()) ?? '';
    r.on_file = [...new Set(findingsOf(r.politician_id).filter((f) => f.instrument_id && sameBill(f.instrument_id, f.date, r.bill, r.date, code)).map((f) => f.instrument_id as string))];
  }
  return [...rows.values()].sort((x, y) => x.on_file.length - y.on_file.length || x.bill.jurisdiction.localeCompare(y.bill.jurisdiction) || x.bill.number.localeCompare(y.bill.number) || x.politician_id.localeCompare(y.politician_id));
}

const STATES = 'alabama AL,alaska AK,arizona AZ,arkansas AR,california CA,colorado CO,connecticut CT,delaware DE,florida FL,georgia GA,hawaii HI,idaho ID,illinois IL,indiana IN,iowa IA,kansas KS,kentucky KY,louisiana LA,maine ME,maryland MD,massachusetts MA,michigan MI,minnesota MN,mississippi MS,missouri MO,montana MT,nebraska NE,nevada NV,new hampshire NH,new jersey NJ,new mexico NM,new york NY,north carolina NC,north dakota ND,ohio OH,oklahoma OK,oregon OR,pennsylvania PA,rhode island RI,south carolina SC,south dakota SD,tennessee TN,texas TX,utah UT,vermont VT,virginia VA,washington WA,west virginia WV,wisconsin WI,wyoming WY,district of columbia DC,puerto rico PR,federal US';
export const STATE_CODES = new Map(STATES.split(',').map((s): [string, string] => [s.slice(0, -3), s.slice(-2)]));

/** The outcomes a code file can hold. 'all' is every one of them; a word that is none of them must stop the run, not match nobody. */
export const OUTCOMES = ['no-stance', 'seated', 'doesnt-fit'];
export function wantedOutcomes(flag: string | undefined): Set<string> | null {
  const asked = flag === 'all' ? OUTCOMES : (flag ?? 'no-stance').split(',');
  return asked.every((o) => OUTCOMES.includes(o)) ? new Set(asked) : null;
}

async function main(argv: string[]): Promise<number> {
  const { flags } = parseArgs(argv);
  const [codes, words, out] = ['codes', 'words', 'out'].map((k) => flags.get(k)?.[0]);
  const wanted = wantedOutcomes(flags.get('outcome')?.[0]);
  if (!wanted || !codes || !words || !out || !existsSync(codes)) { console.error('usage: database-acts.ts --codes <dir> --words "<regex>" --out <tsv> [--outcome no-stance|seated|doesnt-fit|all] [--store <dir>]'); return 2; }
  const store = flags.get('store')?.[0] ?? STORE;
  const people = readdirSync(codes).filter((f) => f.endsWith('.json') && wanted.has(JSON.parse(readFileSync(join(codes, f), 'utf8')).outcome)).map((f) => f.slice(0, -5));
  loadBackendEnv(resolve(dirname(fileURLToPath(import.meta.url)), '..', '..'));
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL, statement_timeout: 60_000 });
  await db.connect();
  try {
    const bills = (await db.query<DbBill>(`select b.id::text, b.jurisdiction, b.number, b.title, coalesce(s.name, '') as session
      from essentials.legislative_bills b left join essentials.legislative_sessions s on s.id = b.session_id where b.title ~* $1`, [words])).rows;
    // Only people with an outside id can have a vote here. The votes are read by person: that is the column their index leads with.
    const names = new Map((await db.query<{ id: string; n: string }>(`select p.id::text id, p.full_name n from essentials.politicians p
      where p.id = any($1::uuid[]) and exists (select 1 from essentials.legislative_politician_id_map m where m.politician_id = p.id)`, [people])).rows.map((r) => [r.id, r.n]));
    const legislators = [...names.keys()]; const ids = bills.map((b) => b.id); const acts: DbAct[] = [];
    for (let i = 0; i < legislators.length; i += 60) {
      acts.push(...(await db.query<DbAct & { question: string | null }>(`select politician_id::text, bill_id::text, position as act, vote_question as question, coalesce(to_char(vote_date, 'YYYY-MM-DD'), '') as date
        from essentials.legislative_votes where politician_id = any($1::uuid[]) and bill_id = any($2::uuid[])`, [legislators.slice(i, i + 60), ids])).rows.map(({ question, ...a }) => ({ ...a, act: voteAct(a.act, question) })));
    }
    acts.push(...(await db.query<DbAct>(`select politician_id::text, bill_id::text, 'cosponsor' as act, '' as date from essentials.legislative_bill_cosponsors
      where politician_id = any($1::uuid[]) and bill_id = any($2::uuid[])
      union select sponsor_id::text, id::text, 'sponsor', '' from essentials.legislative_bills where id = any($2::uuid[]) and sponsor_id = any($1::uuid[])`, [legislators, ids])).rows);
    const cache = new Map<string, Finding[]>();
    const rows = actRows(acts, bills, STATE_CODES, (id) => { if (!cache.has(id)) cache.set(id, readPersonFindings(store, id)?.findings ?? []); return cache.get(id)!; });
    const cell = (s: string): string => s.replace(/\s+/g, ' ');
    writeFileSync(out, ['politician_id\tname\tjurisdiction\tbill\tsession\tacts\tdate\ton_file\ttitle', ...rows.map((r) => [r.politician_id, names.get(r.politician_id) ?? '', r.bill.jurisdiction, r.bill.number, r.bill.session ?? '', r.acts.join(', '), r.date, r.on_file.join(' '), r.bill.title].map(cell).join('\t'))].join('\n') + '\n');
    const fresh = rows.filter((r) => !r.on_file.length);
    console.log(`${people.length} people (${[...wanted].join(', ')}), ${legislators.length} with an outside id; ${bills.length} bills by title; ${acts.length} acts -> ${rows.length} rows, ${fresh.length} not on file (${new Set(fresh.map((r) => r.politician_id)).size} people, ${new Set(fresh.map((r) => r.bill.id)).size} bills)`);
    if (!legislators.length || !bills.length) { console.error('NOTHING EXAMINED: check --codes and --words'); return 2; }
    return fresh.length ? 1 : 0;
  } finally { await db.end(); }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { console.error(e); process.exitCode = 2; });
