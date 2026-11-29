import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { NameFile } from '../../src/lib/localRecord/names.js';
import type { CityConfig } from '../../src/lib/localRecord/refresh.js';
import { externalVoteId } from '../../src/lib/localRecord/store.js';
import { runFirstLoad, type FirstLoadDeps } from './first-load.js';
import type { RecordBillsFile } from './record-bills-load.js';

const fx = (f: string) => new URL(`./__fixtures__/${f}`, import.meta.url);
const ofx = (f: string) => new URL(`../../src/lib/localRecord/onboard/__fixtures__/${f}`, import.meta.url);
const roster = JSON.parse(readFileSync(fx('inventory-roster.json'), 'utf8'));
const legislation = JSON.parse(readFileSync(ofx('legislation-2026.json'), 'utf8'));
const meetings = JSON.parse(readFileSync(ofx('meetings-2026.json'), 'utf8'));
const memoPdf = new Uint8Array(readFileSync(ofx('minutes/2026-10-07.pdf')));
const memoText = readFileSync(ofx('minutes/2026-10-07.txt'), 'utf8');

const SCOPE = 'place:1805860';
const DATE = '2026-10-07';
const NOW = new Date('2026-11-26T12:00:00Z');
const PEOPLE = [
  ['p-asare', 'Isak Nti Asare', 'Asare'], ['p-flaherty', 'Matt Flaherty', 'Flaherty'],
  ['p-piedmont-smith', 'Isabel Piedmont-Smith', 'Piedmont-Smith'], ['p-rollo', 'Dave Rollo', 'Rollo'],
  ['p-rosenbarger', 'Kate Rosenbarger', 'Rosenbarger'], ['p-ruff', 'Andy Ruff', 'Ruff'],
  ['p-stosberg', 'Hopi Stosberg', 'Stosberg'], ['p-daily', 'Courtney Daily', 'Daily'],
  ['p-zulich', 'Sydney Zulich', 'Zulich'],
];
const names: NameFile = {
  city: SCOPE,
  members: PEOPLE.map(([id, full, short]) => ({ politicianId: id, onboardId: null, variants: [full, short] })),
};
const city: CityConfig = {
  scope: SCOPE, slug: 'bloomington-in', reader: 'onboard', base: 'https://bloomington.in.gov', committeeId: 1,
  chamberSlug: 'bloomington-common-council', seatPositionName: 'City Legislature', trust: { file: 'TRUST.md', sha256: 'x', date: '2026-11-25' }, enabled: false,
};

// The packet of the meeting: two amendment forms for Ord 2026-28, which the feed below does not list.
const PKT_ID = 17999;
const PKT_URL = `https://bloomington.in.gov/onboard/meetingFiles/${PKT_ID}/download`;
const FORM = (am: string, who: string) =>
  ['AMENDMENT FORM', 'Ordinance #: 2026-28', `Amendment #: ${am}`, `Submitted by: Cm. ${who}`, 'Date: October 1, 2026'].join('\n');
const PACKET_TEXT = `${FORM('01', 'Piedmont-Smith')}\n\n\n${FORM('02', 'Zulich')}\n`;
const pkt = new Uint8Array([7, 7, 7]);

/**
 * The 2026 feed without Ord 2026-28 (only the memorandum's heading proves it), and with App Ord 2026-03 printed with
 * a status, as the city printed "23-23 (Vetoed)": the number fix's case.
 */
const feed = legislation
  .filter((l: any) => !(l.type === 'Ordinance' && l.number === '2026-28'))
  .map((l: any) => (l.type === 'Appropriation Ordinance' && l.number === '2026-03' ? { ...l, number: '2026-03 (Failed)' } : l));
const APP_FEED_ID = legislation.find((l: any) => l.type === 'Appropriation Ordinance' && l.number === '2026-03').id;
/** The date of App Ord 2026-03's Final action in the feed: its pending Final passage id is built from it. */
const APP_FINAL_DATE: string = legislation.find((l: any) => l.id === APP_FEED_ID).actions.find((a: any) => a.name === 'Final').date;
const PENDING_OLD = externalVoteId(SCOPE, APP_FINAL_DATE, 'App Ord 2026-03 (Failed)', 'Final passage');
const PENDING_NEW = externalVoteId(SCOPE, APP_FINAL_DATE, 'App Ord 2026-03', 'Final passage');

const memoWithPacket = () => {
  const m = JSON.parse(JSON.stringify(meetings[DATE]['18:30:00'][0]));
  m.files = { Memorandum: m.files.Memorandum, Packet: [{ id: PKT_ID, meeting_id: m.id, type: 'Packet', url: PKT_URL, updated: '2026-10-07 16:17:02', filename: 'Packet.pdf' }] };
  return m;
};

function setup(inv: { items: object[]; checks?: object[] } = { items: [] }) {
  const root = mkdtempSync(path.join(tmpdir(), 'record-bills-'));
  const inventory = path.join(root, 'inv');
  const out = path.join(root, 'out');
  mkdirSync(inventory, { recursive: true });
  writeFileSync(path.join(inventory, 'full.json'), JSON.stringify({ items: inv.items }));
  if (inv.checks) writeFileSync(path.join(inventory, 'owner-checks.json'), JSON.stringify({ checks: inv.checks }));
  writeFileSync(path.join(inventory, 'deep.json'), JSON.stringify({ items: [] }));
  writeFileSync(path.join(inventory, 'roster.json'), JSON.stringify(roster));
  return { inventory, out };
}

const uploads: string[] = [];
function deps(over: Partial<FirstLoadDeps> = {}): FirstLoadDeps {
  uploads.length = 0;
  return {
    fetchJson: async (url) => {
      if (!/year=2026/.test(url)) return /legislation/.test(url) ? [] : {};
      return /legislation/.test(url) ? feed : { [DATE]: { '18:30:00': [memoWithPacket()] } };
    },
    fetchBytes: async () => memoPdf,
    fetchPacket: async () => pkt,
    pdfText: async (b: Uint8Array) => (b === pkt ? PACKET_TEXT : memoText),
    loadCities: () => [city],
    loadNames: () => names,
    storage: { upload: async (p: string) => { uploads.push(p); } },
    ...over,
  };
}
const base = (s: { inventory: string; out: string }, extra: object = {}) =>
  ({ city: SCOPE, inventory: s.inventory, out: s.out, apply: false, now: NOW, recordBills: true, ...extra });
const fileOf = (out: string): RecordBillsFile => JSON.parse(readFileSync(path.join(out, 'record-bills.json'), 'utf8'));

interface Call { text: string; params: any[] }
/**
 * A fake database. `stored` = the rows are already there (a second apply, or the weekly job made them): the record
 * row exists with its title, every roll call is confirmed, every sponsor subject holds a row.
 */
/** A roll call row of the fake database, keyed by external_vote_id. */
interface FakeRollCall { state: 'pending_minutes' | 'confirmed'; billId: string; votes: number }
/** What the fake database answers for the exception resolve, whatever subjects it is given. */
const RESOLVED_ROWS = 2;
function fakeDb(log: Call[], opts: { stored?: boolean; rollCalls?: Map<string, FakeRollCall> } = {}) {
  const made = new Set<string>();
  const rc = opts.rollCalls ?? new Map<string, FakeRollCall>();
  return {
    async query(text: string, params: any[] = []) {
      log.push({ text, params });
      const res = (rows: any[], rowCount = rows.length) => ({ rows, rowCount });
      if (/INSERT INTO essentials\.legislative_bills/.test(text)) { made.add(params[1]); return res([{ id: 'rec1' }]); }
      if (/SELECT id, external_id FROM essentials\.legislative_bills/.test(text)) {
        const forms: string[] = params[1];
        if (forms.includes('Ord 2026-28')) {
          return opts.stored || made.has('onboard-record:Ord 2026-28') ? res([{ id: 'rec1', external_id: 'onboard-record:Ord 2026-28' }]) : res([]);
        }
        if (forms.includes('App Ord 2026-03')) return res([{ id: 'bill-app', external_id: `onboard-${APP_FEED_ID}` }]);
        return res([]);
      }
      if (/SELECT id FROM essentials\.legislative_bills WHERE external_id = \$1/.test(text)) {
        return res(params[0] === `onboard-${APP_FEED_ID}` ? [{ id: 'bill-app' }] : []);
      }
      if (/UPDATE essentials\.legislative_bills SET title/.test(text)) return res([], opts.stored ? 0 : 1);
      if (/UPDATE essentials\.legislative_bills SET number/.test(text)) return res([], opts.stored ? 0 : 1);
      // The roll call table.
      if (/FROM essentials\.legislative_roll_calls WHERE city_scope = \$1 AND external_vote_id = \$2 AND state = 'confirmed'/.test(text)) {
        return res(opts.stored || rc.get(params[1])?.state === 'confirmed' ? [{ one: 1 }] : []);
      }
      if (/SELECT id FROM essentials\.legislative_roll_calls WHERE city_scope = \$1 AND bill_id = \$2 AND external_vote_id = \$3 AND state = 'pending_minutes'/.test(text)) {
        const row = rc.get(params[2]);
        return res(row && row.billId === params[1] && row.state === 'pending_minutes' ? [{ id: params[2] }] : []);
      }
      if (/SELECT 1 FROM essentials\.legislative_roll_calls WHERE city_scope = \$1 AND external_vote_id = \$2 LIMIT 1/.test(text)) {
        return res(rc.has(params[1]) ? [{ one: 1 }] : []);
      }
      if (/UPDATE essentials\.legislative_roll_calls SET external_vote_id/.test(text)) {
        const row = rc.get(params[2]);
        if (!row || row.billId !== params[1] || row.state !== 'pending_minutes') return res([], 0);
        rc.delete(params[2]);
        rc.set(params[3], row);
        return res([], 1);
      }
      if (/DELETE FROM essentials\.legislative_roll_calls/.test(text)) {
        const row = rc.get(params[2]);
        if (!row || row.billId !== params[1] || row.state !== 'pending_minutes' || row.votes) return res([], 0);
        rc.delete(params[2]);
        return res([], 1);
      }
      if (/INSERT INTO essentials\.legislative_roll_calls/.test(text)) {
        rc.set(params[2], { state: 'confirmed', billId: params[1], votes: 0 });
        return res([{ id: params[2] }]);
      }
      if (/JOIN essentials\.legislative_bills/.test(text)) return res(opts.stored ? [{ one: 1 }] : []);
      if (/SELECT id, superseded_by/.test(text)) return res([]);
      if (/SELECT/.test(text) && /legislative_sponsorships|local_record_exceptions/.test(text)) return res([]);
      if (/UPDATE essentials\.local_record_exceptions/.test(text)) return res([], RESOLVED_ROWS);
      return res([{ id: 'row1' }]);
    },
    release() {},
  };
}
const isWrite = (c: Call, table: string) => new RegExp(`(INSERT INTO|UPDATE|DELETE FROM) essentials\\.${table}\\b`).test(c.text);

describe('--record-bills', () => {
  it('dry run lists bills, roll calls, sponsors and number fixes', async () => {
    const s = setup();
    const r = await runFirstLoad(base(s), deps());
    expect(r.refused).toBeUndefined();
    expect(r.summaryPath).toBe(path.join(s.out, 'record-bills-report.md'));
    const f = fileOf(s.out);
    expect(f.city).toBe(SCOPE);
    expect(f.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(f.numberFixes).toEqual([{
      externalId: `onboard-${APP_FEED_ID}`, from: 'App Ord 2026-03 (Failed)', to: 'App Ord 2026-03', pendingFrom: PENDING_OLD, pendingTo: PENDING_NEW,
    }]);
    expect(PENDING_OLD).toMatch(/-app-ord-2026-03-failed-final-passage$/);
    expect(f.bills).toHaveLength(1);
    expect(f.bills[0]).toMatchObject({
      itemNumber: 'Ord 2026-28', meetingDate: DATE, title: expect.stringMatching(/^An Ordinance to Fix the Salaries of Appointed Deputies/),
    });
    // Roll calls of the made bill and of the number-fixed item only.
    const items = [...new Set(f.rollCalls.map((x) => x.itemNumber))].sort();
    expect(items).toEqual(['App Ord 2026-03', 'Ord 2026-28']);
    const final = f.rollCalls.find((x) => x.itemNumber === 'Ord 2026-28' && x.question === 'Final passage')!;
    expect(final).toMatchObject({ date: DATE, source: 'reader', tally: { yes: 7, no: 0, abstain: 0 } });
    expect(final.votes.length).toBeGreaterThan(0);
    for (const v of final.votes) expect(Object.keys(v).sort()).toEqual(['nameAsPrinted', 'politicianId', 'position']);
    // Sponsors read from the packet's amendment forms, on the made bill.
    const subjects = f.sponsorships.map((x) => x.subject);
    expect(subjects).toEqual(expect.arrayContaining(['Ord 2026-28 / Amendment 01', 'Ord 2026-28 / Amendment 02']));
    expect(f.sponsorships.every((x) => x.itemNumber === 'Ord 2026-28' || x.itemNumber === 'App Ord 2026-03')).toBe(true);
    const report = readFileSync(r.summaryPath!, 'utf8');
    for (const h of ['## Number fixes', '## Bills', '## Roll calls', '## Sponsors', '## Items headed without a title', '## Counts']) expect(report).toContain(h);
    expect(report).toContain('App Ord 2026-03 (Failed) → App Ord 2026-03');
    expect(report).toContain(`Pending Final: ${PENDING_OLD} → ${PENDING_NEW}`);
    expect(report).toContain('Submitted by: Cm. Zulich');
    expect(report).toContain(PKT_URL);
    expect(report).not.toMatch(/\b(Democrat|Republican|party)\b/i);
    // The same cache gives the same file.
    const again = setup();
    await runFirstLoad(base(again), deps());
    expect(fileOf(again.out).hash).toBe(f.hash);
  });

  it('dry run opens no database', async () => {
    const s = setup();
    const d = deps({ storage: { upload: async () => { throw new Error('storage touched'); } } });
    expect(d.connect).toBeUndefined();
    const r = await runFirstLoad(base(s), d);
    expect(r.refused).toBeUndefined();
    expect(existsSync(path.join(s.out, 'record-bills.json'))).toBe(true);
    // None of the main dry run's files.
    expect(existsSync(path.join(s.out, 'spotcheck.json'))).toBe(false);
  });

  it('apply refuses without record-bills.json', async () => {
    const s = setup();
    const log: Call[] = [];
    let fetched = 0;
    const r = await runFirstLoad(base(s, { apply: true }), deps({
      connect: async () => fakeDb(log) as any, fetchBytes: async () => { fetched++; return memoPdf; },
    }));
    expect(r.refused?.join(' ')).toMatch(/record-bills\.json is missing/);
    expect(log).toEqual([]);
    expect(fetched).toBe(0);
  });

  it('apply refuses when the hash changed', async () => {
    const s = setup();
    await runFirstLoad(base(s), deps());
    const p = path.join(s.out, 'record-bills.json');
    const j = JSON.parse(readFileSync(p, 'utf8'));
    j.hash = '0'.repeat(64);
    writeFileSync(p, JSON.stringify(j));
    const log: Call[] = [];
    const r = await runFirstLoad(base(s, { apply: true }), deps({ connect: async () => fakeDb(log) as any }));
    expect(r.refused?.join(' ')).toMatch(/record-bills\.json changed since the dry run/);
    expect(log).toEqual([]);
    expect(uploads).toEqual([]);
  });

  it('apply writes only listed rows', async () => {
    const s = setup();
    await runFirstLoad(base(s), deps());
    const f = fileOf(s.out);
    const log: Call[] = [];
    const r = await runFirstLoad(base(s, { apply: true }), deps({ connect: async () => fakeDb(log) as any }));
    expect(r.refused).toBeUndefined();
    const sql = log.map((c) => c.text.trim());
    expect(sql[0]).toBe('BEGIN');
    expect(sql.at(-1)).toBe('COMMIT');
    // The number fix, exactly as listed, before anything else is written.
    const fix = log.findIndex((c) => /UPDATE essentials\.legislative_bills SET number/.test(c.text));
    expect(log[fix].params).toEqual(['App Ord 2026-03', `onboard-${APP_FEED_ID}`, SCOPE, 'App Ord 2026-03 (Failed)']);
    // No feed write: writeFeed's upsert and takeover never run.
    expect(log.some((c) => /INSERT INTO essentials\.legislative_bills AS b/.test(c.text) || /SET external_id = \$2/.test(c.text))).toBe(false);
    // One record row, for the listed bill.
    const billIns = log.filter((c) => /INSERT INTO essentials\.legislative_bills/.test(c.text));
    expect(billIns.map((c) => c.params[1])).toEqual(['onboard-record:Ord 2026-28']);
    expect(fix).toBeLessThan(log.indexOf(billIns[0]));
    // Roll calls: exactly the listed ones, the made bill's on its new row, the fixed item's on the feed row.
    const rcIns = log.filter((c) => /INSERT INTO essentials\.legislative_roll_calls/.test(c.text));
    const listed = f.rollCalls.map((x) => externalVoteId(SCOPE, x.date, x.itemNumber, x.question)).sort();
    expect(rcIns.map((c) => c.params[2]).sort()).toEqual(listed);
    for (const c of rcIns) expect(c.params[1]).toBe(String(c.params[2]).includes('ord-2026-28') && !String(c.params[2]).includes('app-ord') ? 'rec1' : 'bill-app');
    // Sponsorships: only listed subjects.
    const spIns = log.filter((c) => /INSERT INTO essentials\.legislative_sponsorships/.test(c.text));
    expect(spIns).toHaveLength(f.sponsorships.length);
    for (const c of spIns) expect(f.sponsorships.some((x) => x.politicianId === c.params[3] && (x.label ?? null) === c.params[2])).toBe(true);
    expect(r.recordBillsApplied).toMatchObject({
      numbersFixed: 1, billsMade: 1, rollCallsConfirmed: f.rollCalls.length, rollCallsSkippedStored: 0,
      sponsorshipsWritten: f.sponsorships.length, sponsorSubjectsSkippedStored: 0,
    });
    // The packet is saved as text, the memorandum as served.
    expect(uploads.some((u) => /\/packet\/[0-9a-f]{64}\.txt$/.test(u))).toBe(true);
  });

  it('second apply changes nothing', async () => {
    const s = setup();
    await runFirstLoad(base(s), deps());
    const log: Call[] = [];
    const r = await runFirstLoad(base(s, { apply: true }), deps({ connect: async () => fakeDb(log, { stored: true }) as any }));
    expect(r.refused).toBeUndefined();
    for (const t of ['legislative_roll_calls', 'legislative_votes', 'legislative_sponsorships']) {
      expect(log.filter((c) => isWrite(c, t)), t).toEqual([]);
    }
    expect(log.some((c) => /INSERT INTO essentials\.legislative_bills/.test(c.text))).toBe(false);
    expect(r.recordBillsApplied).toMatchObject({ numbersFixed: 0, billsMade: 0, billsRetitled: 0, rollCallsConfirmed: 0, sponsorshipsWritten: 0 });
    expect(r.recordBillsApplied?.rollCallsSkippedStored).toBeGreaterThan(0);
    expect(r.recordBillsApplied?.sponsorSubjectsSkippedStored).toBeGreaterThan(0);
    // Nothing was written, so no exception is resolved.
    const resolve = log.find((c) => /UPDATE essentials\.local_record_exceptions/.test(c.text));
    expect(resolve === undefined || !resolve.params[1].some((x: string) => / Final passage$| \/ Amendment/.test(x))).toBe(true);
  });

  it('resolves the unknown_item exceptions it fixed', async () => {
    const s = setup();
    await runFirstLoad(base(s), deps());
    const f = fileOf(s.out);
    const log: Call[] = [];
    const r = await runFirstLoad(base(s, { apply: true }), deps({ connect: async () => fakeDb(log) as any }));
    expect(r.refused).toBeUndefined();
    const resolve = log.filter((c) => /UPDATE essentials\.local_record_exceptions/.test(c.text));
    expect(resolve).toHaveLength(1);
    expect(resolve[0].text).toMatch(/status = 'resolved', resolved_by = 'record-bills', resolution = 'bill row made from city records'/);
    expect(resolve[0].text).toMatch(/cause = 'unknown_item' AND status = 'open'/);
    expect(resolve[0].params[0]).toBe(SCOPE);
    const subjects: string[] = resolve[0].params[1];
    expect(subjects).toContain(`${DATE} Ord 2026-28 Final passage`);
    expect(subjects).toContain(`${DATE} App Ord 2026-03 Final passage`);
    expect(subjects).toEqual(expect.arrayContaining(['Ord 2026-28 / Amendment 01', 'Ord 2026-28 / Amendment 02']));
    expect(subjects).toContain('Ord 2026-28 no title');
    // Every roll call subject resolved is one written; nothing else.
    const written = f.rollCalls.map((x) => `${x.date} ${x.itemNumber} ${x.question}`);
    for (const x of subjects.filter((y) => /^\d{4}-\d{2}-\d{2} /.test(y))) expect(written).toContain(x);
    // The count is the database's answer, not the number of subjects asked about.
    expect(subjects.length).not.toBe(RESOLVED_ROWS);
    expect(r.recordBillsApplied?.exceptionsResolved).toBe(RESOLVED_ROWS);
  });

  it('a bill that cannot be found at apply: the row is skipped and an unknown_item kept, never guessed', async () => {
    const s = setup();
    await runFirstLoad(base(s), deps());
    const log: Call[] = [];
    const db = fakeDb(log);
    const twoRows = {
      ...db,
      async query(text: string, params: any[] = []) {
        if (/SELECT id, external_id FROM essentials\.legislative_bills/.test(text) && params[1].includes('Ord 2026-28')) {
          log.push({ text, params });
          return { rows: [{ id: 'a', external_id: 'onboard-record:Ord 2026-28' }, { id: 'b', external_id: 'onboard-9' }], rowCount: 2 };
        }
        return db.query(text, params);
      },
    };
    const r = await runFirstLoad(base(s, { apply: true }), deps({ connect: async () => twoRows as any }));
    expect(r.refused).toBeUndefined();
    const rcIns = log.filter((c) => /INSERT INTO essentials\.legislative_roll_calls/.test(c.text));
    expect(rcIns.every((c) => String(c.params[2]).includes('app-ord'))).toBe(true);
    const ex = log.filter((c) => /INSERT INTO essentials\.local_record_exceptions/.test(c.text));
    const mine = ex.find((c) => c.params[2] === 'unknown_item' && c.params[3] === `${DATE} Ord 2026-28 Final passage`);
    expect(JSON.parse(mine?.params[4] ?? '{}')).toMatchObject({ reason: 'ambiguous_bill' });
    const resolve = log.find((c) => /UPDATE essentials\.local_record_exceptions/.test(c.text));
    expect(resolve?.params[1]).not.toContain(`${DATE} Ord 2026-28 Final passage`);
    expect(resolve?.params[1]).not.toContain('Ord 2026-28 no title');
  });
});

describe('--record-bills: an owner-checked roll call waiting on a bill', () => {
  /** The full feed without App Ord 2026-03: the memorandum heads it, but without a title. */
  const noApp = legislation.filter((l: any) => !(l.type === 'Appropriation Ordinance' && l.number === '2026-03'));
  const AGENDA = ['   A. Appropriation Ordinance 2026-03 - To Make Additional Appropriations', '', '7. Legislation for Second Readings'].join('\n');
  async function owner(packetText: string) {
    // The inventory row carries the votes the memorandum prints for App Ord 2026-03 (read with the item in the feed).
    const { readCity } = await import('./first-load.js');
    const full = await readCity(city, names, roster, NOW, deps());
    const rc = full.reader.find((r) => r.itemNumber === 'App Ord 2026-03' && r.question === 'Final passage')!;
    const SIDE: Record<string, string> = { yea: 'yes', nay: 'no', present: 'abstain', absent: 'absent' };
    const members = rc.votes!.map((v) => ({ name: PEOPLE.find((x) => x[0] === v.politicianId)![2], vote: SIDE[v.position] }));
    const id = `${SCOPE}:${DATE}:App Ord 2026-03`;
    const tally = `${rc.tally.yes}-${rc.tally.no}`;
    const s = setup({
      items: [{ id, date: DATE, item_no: 'App Ord 2026-03', tally, members }],
      checks: [{ inventoryId: id, date: DATE, item: 'App Ord 2026-03', tally, cause: 'unknown_item', ownerAnswer: 'yes', ownerNote: '', answeredAt: '2026-11-27T00:00:00.000Z', documents: [rc.documentUrl] }],
    });
    const d = (over: Partial<FirstLoadDeps> = {}) => deps({
      fetchJson: async (url) => {
        if (!/year=2026/.test(url)) return /legislation/.test(url) ? [] : {};
        return /legislation/.test(url) ? noApp : { [DATE]: { '18:30:00': [memoWithPacket()] } };
      },
      pdfText: async (b: Uint8Array) => (b === pkt ? packetText : memoText),
      ...over,
    });
    const r = await runFirstLoad(base(s), d());
    return { s, r, d };
  }

  it('an item headed only without a title: no bill, no row, listed under items headed without a title', async () => {
    const { s, r } = await owner(PACKET_TEXT);
    const f = fileOf(s.out);
    expect(f.bills).toEqual([]);
    expect(f.rollCalls).toEqual([]);
    const report = readFileSync(r.summaryPath!, 'utf8');
    expect(report).toMatch(/## Items headed without a title \(1\)[\s\S]*- App Ord 2026-03: https:/);
  });

  it('a reader roll call whose only titled heading is in a packet agenda: the bill is made and the roll call listed and written', async () => {
    const { s, r, d } = await owner(`${AGENDA}\n\n${PACKET_TEXT}`);
    const f = fileOf(s.out);
    expect(f.bills).toEqual([expect.objectContaining({ itemNumber: 'App Ord 2026-03', title: 'To Make Additional Appropriations', documentUrl: PKT_URL })]);
    // The packet heading proves the item to the reader too, so its roll call is the reader's; the owner's check is not needed.
    expect(f.rollCalls).toEqual([expect.objectContaining({ itemNumber: 'App Ord 2026-03', question: 'Final passage', source: 'reader' })]);
    expect(readFileSync(r.summaryPath!, 'utf8')).toMatch(/## Items headed without a title \(0\)/);
    const log: Call[] = [];
    const db = fakeDb(log);
    const made = new Set<string>();
    const withApp = {
      ...db,
      async query(text: string, params: any[] = []) {
        if (/INSERT INTO essentials\.legislative_bills/.test(text)) made.add(params[1]);
        if (/SELECT id, external_id FROM essentials\.legislative_bills/.test(text) && params[1].includes('App Ord 2026-03')) {
          log.push({ text, params });
          const rows = made.has('onboard-record:App Ord 2026-03') ? [{ id: 'rec-app', external_id: 'onboard-record:App Ord 2026-03' }] : [];
          return { rows, rowCount: rows.length };
        }
        return db.query(text, params);
      },
    };
    const applied = await runFirstLoad(base(s, { apply: true }), d({ connect: async () => withApp as any }));
    expect(applied.refused).toBeUndefined();
    const rc = log.filter((c) => /INSERT INTO essentials\.legislative_roll_calls/.test(c.text));
    expect(rc.map((c) => [c.params[1], c.params[2]])).toEqual([['rec-app', externalVoteId(SCOPE, DATE, 'App Ord 2026-03', 'Final passage')]]);
    const votes = log.find((c) => /INSERT INTO essentials\.legislative_votes/.test(c.text));
    expect(votes?.params[10]).toBe('onboard-minutes');
    const resolve = log.find((c) => /UPDATE essentials\.local_record_exceptions/.test(c.text));
    expect(resolve?.params[1]).toEqual(expect.arrayContaining([`${DATE} App Ord 2026-03 Final passage`, 'App Ord 2026-03 no title']));
  });
});

describe('--record-bills: the no title exception', () => {
  it('a repeat apply that writes nothing resolves no "<item> no title"', async () => {
    const s = setup();
    await runFirstLoad(base(s), deps());
    const log: Call[] = [];
    await runFirstLoad(base(s, { apply: true }), deps({ connect: async () => fakeDb(log, { stored: true }) as any }));
    const resolve = log.find((c) => /UPDATE essentials\.local_record_exceptions/.test(c.text));
    expect(resolve).toBeUndefined();
  });
});

describe('--record-bills: the stale pending Final of a number-fixed item', () => {
  const finals = (rc: Map<string, FakeRollCall>) => [...rc].filter(([id]) => /-app-ord-2026-03(-failed)?-final-passage$/.test(id));

  it('is re-keyed: one Final passage row remains, confirmed, under the new id; a repeat apply changes nothing', async () => {
    const s = setup();
    await runFirstLoad(base(s), deps());
    // The first load's writeFeed stored the pending Final under the old number.
    const table = new Map<string, FakeRollCall>([[PENDING_OLD, { state: 'pending_minutes', billId: 'bill-app', votes: 0 }]]);
    const log: Call[] = [];
    const r = await runFirstLoad(base(s, { apply: true }), deps({ connect: async () => fakeDb(log, { rollCalls: table }) as any }));
    expect(r.refused).toBeUndefined();
    expect(r.recordBillsApplied).toMatchObject({ pendingRekeyed: 1, pendingDeleted: 0 });
    // The re-key comes before the confirmed roll call is written onto it.
    const rekey = log.findIndex((c) => /UPDATE essentials\.legislative_roll_calls SET external_vote_id/.test(c.text));
    const confirm = log.findIndex((c) => /INSERT INTO essentials\.legislative_roll_calls/.test(c.text) && c.params[2] === PENDING_NEW);
    expect(rekey).toBeGreaterThan(-1);
    expect(rekey).toBeLessThan(confirm);
    // The fixture's final date is the memorandum's, so the new id is the confirmed roll call's own id.
    expect(PENDING_NEW).toBe(externalVoteId(SCOPE, DATE, 'App Ord 2026-03', 'Final passage'));
    expect(finals(table)).toEqual([[PENDING_NEW, { state: 'confirmed', billId: 'bill-app', votes: 0 }]]);
    const again: Call[] = [];
    const before = JSON.stringify([...table]);
    const r2 = await runFirstLoad(base(s, { apply: true }), deps({ connect: async () => fakeDb(again, { rollCalls: table }) as any }));
    expect(r2.recordBillsApplied).toMatchObject({ pendingRekeyed: 0, pendingDeleted: 0 });
    expect(again.filter((c) => isWrite(c, 'legislative_roll_calls') || isWrite(c, 'legislative_votes'))).toEqual([]);
    expect(JSON.stringify([...table])).toBe(before);
  });

  it('is deleted when the new id is already taken, but only with no vote rows', async () => {
    const s = setup();
    await runFirstLoad(base(s), deps());
    const table = new Map<string, FakeRollCall>([
      [PENDING_OLD, { state: 'pending_minutes', billId: 'bill-app', votes: 0 }],
      [PENDING_NEW, { state: 'pending_minutes', billId: 'bill-app', votes: 0 }],
    ]);
    const r = await runFirstLoad(base(s, { apply: true }), deps({ connect: async () => fakeDb([], { rollCalls: table }) as any }));
    expect(r.recordBillsApplied).toMatchObject({ pendingRekeyed: 0, pendingDeleted: 1 });
    expect(finals(table)).toEqual([[PENDING_NEW, { state: 'confirmed', billId: 'bill-app', votes: 0 }]]);
    const withVotes = new Map<string, FakeRollCall>([
      [PENDING_OLD, { state: 'pending_minutes', billId: 'bill-app', votes: 3 }],
      [PENDING_NEW, { state: 'pending_minutes', billId: 'bill-app', votes: 0 }],
    ]);
    const r2 = await runFirstLoad(base(s, { apply: true }), deps({ connect: async () => fakeDb([], { rollCalls: withVotes }) as any }));
    expect(r2.recordBillsApplied).toMatchObject({ pendingDeleted: 0 });
    expect(withVotes.has(PENDING_OLD)).toBe(true);
  });
});

describe('--record-bills: an owner-checked roll call, not the reader, proves the vote', () => {
  // An amendment roll call on App Ord 2026-03 (a number-fixed item) the memorandum does not print: only the owner's
  // check proves it. The member votes are the ones the memorandum prints for the item's Final passage.
  async function ownerAmendment() {
    const { readCity } = await import('./first-load.js');
    const full = await readCity(city, names, roster, NOW, deps());
    const rcFinal = full.reader.find((r) => r.itemNumber === 'App Ord 2026-03' && r.question === 'Final passage')!;
    const SIDE: Record<string, string> = { yea: 'yes', nay: 'no', present: 'abstain', absent: 'absent' };
    const members = rcFinal.votes!.map((v) => ({ name: PEOPLE.find((x) => x[0] === v.politicianId)![2], vote: SIDE[v.position] }));
    const id = `${SCOPE}:${DATE}:App Ord 2026-03 (amendment 1)`;
    const tally = `${rcFinal.tally.yes}-${rcFinal.tally.no}`;
    expect(full.reader.some((r) => r.itemNumber === 'App Ord 2026-03' && r.question === 'Amendment 01')).toBe(false);
    const s = setup({
      items: [{ id, date: DATE, item_no: 'App Ord 2026-03', tally, members }],
      checks: [{ inventoryId: id, date: DATE, item: 'App Ord 2026-03', tally, cause: 'inventory_disagrees', ownerAnswer: 'yes', ownerNote: '', answeredAt: '2026-11-27T00:00:00.000Z', documents: [rcFinal.documentUrl] }],
    });
    await runFirstLoad(base(s), deps());
    return { s, id };
  }
  const XID = externalVoteId(SCOPE, DATE, 'App Ord 2026-03', 'Amendment 01');

  it('is listed with source owner-check and written as owner-check', async () => {
    const { s } = await ownerAmendment();
    const f = fileOf(s.out);
    expect(f.rollCalls.filter((x) => x.source === 'owner-check')).toEqual([
      expect.objectContaining({ itemNumber: 'App Ord 2026-03', question: 'Amendment 01', date: DATE }),
    ]);
    const log: Call[] = [];
    const r = await runFirstLoad(base(s, { apply: true }), deps({ connect: async () => fakeDb(log) as any }));
    expect(r.refused).toBeUndefined();
    const ins = log.find((c) => /INSERT INTO essentials\.legislative_roll_calls/.test(c.text) && c.params[2] === XID);
    expect(ins?.params[1]).toBe('bill-app');
    const votes = log.find((c) => /INSERT INTO essentials\.legislative_votes/.test(c.text) && c.params[1] === XID);
    expect(votes?.params[10]).toBe('owner-check');
    const resolve = log.find((c) => /UPDATE essentials\.local_record_exceptions/.test(c.text));
    expect(resolve?.params[1]).toContain(`${DATE} App Ord 2026-03 Amendment 01`);
  });

  it('with no bill row at apply: nothing written, an unknown_item naming the inventory row', async () => {
    const { s, id } = await ownerAmendment();
    const log: Call[] = [];
    const db = fakeDb(log);
    const noBill = {
      ...db,
      async query(text: string, params: any[] = []) {
        if (/SELECT id, external_id FROM essentials\.legislative_bills/.test(text) && params[1].includes('App Ord 2026-03')) {
          log.push({ text, params });
          return { rows: [], rowCount: 0 };
        }
        return db.query(text, params);
      },
    };
    const r = await runFirstLoad(base(s, { apply: true }), deps({ connect: async () => noBill as any }));
    expect(r.refused).toBeUndefined();
    expect(log.some((c) => /INSERT INTO essentials\.legislative_roll_calls/.test(c.text) && c.params[2] === XID)).toBe(false);
    const ex = log.find((c) => /INSERT INTO essentials\.local_record_exceptions/.test(c.text)
      && c.params[2] === 'unknown_item' && c.params[3] === `${DATE} App Ord 2026-03 Amendment 01`);
    expect(JSON.parse(ex?.params[4] ?? '{}')).toMatchObject({ reason: 'no_bill', inventoryId: id });
  });
});
