/**
 * MS 2026 (LegiScan 2249): the 54 `member` rows of backend/data/bill-history/legiscan-corrections.tsv that CA_0663 applied to the
 * stored rows. No 2249 dataset is on disk, so this builds one from the rows themselves (each listed member votes LegiScan's value,
 * beside one member the file does not name) and checks that the planner writes the official value for every row, and that the
 * file and CA_0663's header say the same thing (roll call, member, old -> new).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { normalizeVoteCast } from './helpers.js';
import { openDiskDataset, parseCorrections, planDiskSession, type Correction } from './diskHistory.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const CORRECTIONS = path.resolve(here, '../../../data/bill-history/legiscan-corrections.tsv');
const CA_0663 = path.resolve(here, '../../../migrations/CA_0663_ms_2026_member_votes_from_vote_sheets.sql');
const CA_0701 = path.resolve(here, '../../../migrations/CA_0701_ms_2026_legiscan_tallies_from_vote_sheets.sql');
const HASH = 'fedcba9876543210fedcba9876543210';
const BYSTANDER = 999_999;
let root: string | undefined;
afterEach(() => { if (root) fs.rmSync(root, { recursive: true, force: true }); root = undefined; });

function ms2249(): Correction[] {
  return parseCorrections(fs.readFileSync(CORRECTIONS, 'utf8')).filter((c) => c.sessionId === 2249 && c.kind === 'member');
}

/** A 2249 dataset folder holding one roll call per corrected roll call, each member voting what LegiScan said. */
function dataset(rows: Correction[]): string {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-ms2249-'));
  const dir = path.join(root, 'MS-2249');
  const ses = path.join(dir, 'MS', '2026-2026_Regular_Session');
  for (const d of ['bill', 'vote', 'people']) fs.mkdirSync(path.join(ses, d), { recursive: true });
  fs.writeFileSync(path.join(dir, '.legiscan.json'), JSON.stringify({ session_id: 2249, state: 'MS', dataset_hash: HASH }));
  fs.writeFileSync(path.join(ses, 'hash.md5'), HASH);
  const people = new Set([...rows.map((r) => r.peopleId!), BYSTANDER]);
  for (const id of people) {
    fs.writeFileSync(path.join(ses, 'people', `${id}.json`), JSON.stringify({ person: { people_id: id, name: `p${id}`, committee_id: 0 } }));
  }
  const byRc = new Map<number, Correction[]>();
  for (const r of rows) byRc.set(r.rollCallId, [...(byRc.get(r.rollCallId) ?? []), r]);
  const byBill = new Map<string, number[]>();
  for (const [rc, rs] of byRc) byBill.set(rs[0].billNumber, [...(byBill.get(rs[0].billNumber) ?? []), rc]);
  let billId = 1;
  for (const [num, rcs] of byBill) {
    const id = billId++;
    fs.writeFileSync(path.join(ses, 'bill', `${num}.json`), JSON.stringify({ bill: { bill_id: id, bill_number: num, title: num, votes: rcs.map((r) => ({ roll_call_id: r })) } }));
    for (const rc of rcs) {
      const votes = [...byRc.get(rc)!.map((r) => ({ people_id: r.peopleId, vote_text: r.legiscanVote })), { people_id: BYSTANDER, vote_text: 'Yea' }];
      fs.writeFileSync(path.join(ses, 'vote', `${rc}.json`), JSON.stringify({ roll_call: { roll_call_id: rc, bill_id: id, date: '2026-02-01', chamber: 'H', desc: `rc ${rc}`, yea: 1, nay: 0, passed: 1, votes } }));
    }
  }
  return root;
}

function plan(rows: Correction[], corrections: Correction[]) {
  const bridge = new Map([...rows.map((r) => [r.peopleId!, `pol-${r.peopleId}`] as const), [BYSTANDER, 'pol-bystander'] as const]);
  const entry = { session_id: 2249, year_start: 2026, year_end: 2026, special: 0, dataset_hash: HASH, access_key: 'k' };
  return planDiskSession({ state: 'MS', dataset: openDiskDataset(dataset(rows), 'MS', 2249), entry, bridge, corrections });
}

describe('MS 2026 (LegiScan 2249) corrections: the 54 CA_0663 votes', () => {
  it('holds 54 member rows, one per roll call and member, all on the vote sheets', () => {
    const rows = ms2249();
    expect(rows).toHaveLength(54);
    expect(rows.every((r) => r.kind === 'member')).toBe(true);
    expect(new Set(rows.map((r) => `${r.rollCallId}|${r.peopleId}`)).size).toBe(54);
    expect(rows.every((r) => /^https:\/\/billstatus\.ls\.state\.ms\.us\/2026\/pdf\/votes\/(house|senate)\/\d+\.pdf$/.test(r.url))).toBe(true);
  });

  it("says what CA_0663's header says: same roll call, bill, date and member, LegiScan's value -> the sheet's", () => {
    const head = fs.readFileSync(CA_0663, 'utf8').split('\n')
      .map((l) => l.match(/^--\s+[0-9a-f-]{36}\s+(.+?)\s+legiscan-(\d+)\s+(\S+)\s+(\d{4}-\d\d-\d\d)\s+(\S+)\s+->\s+(\S+)\s+sheet\s+(\S+)/))
      .filter((m): m is RegExpMatchArray => !!m)
      .map((m) => [m[2], m[3], m[4], m[1], m[5], m[6]].join('|'));
    expect(head).toHaveLength(54);
    const file = fs.readFileSync(CORRECTIONS, 'utf8').split('\n').filter((l) => l.startsWith('member\t2249\t')).map((l) => {
      const f = l.split('\t');
      return [f[2], f[3], f[4], f[6], normalizeVoteCast(f[7]), normalizeVoteCast(f[8])].join('|');
    });
    expect(file.sort()).toEqual(head.sort());
  });

  it("plans the sheet's value for every listed member and leaves the others alone", () => {
    const rows = ms2249();
    const p = plan(rows, rows);
    expect(p.corrected).toMatchObject({ membersApplied: 54, membersNotHeld: 0 });
    const got = new Map(p.votes.map((v) => [`${v.externalVoteId}|${v.politicianId}`, v.position]));
    for (const r of rows) expect(got.get(`legiscan-${r.rollCallId}|pol-${r.peopleId}`)).toBe(normalizeVoteCast(r.officialVote));
    expect(p.votes.filter((v) => v.politicianId === 'pol-bystander').every((v) => v.position === 'yea')).toBe(true);
  });

  it("control: without the file the planner writes LegiScan's value on all 54", () => {
    const rows = ms2249();
    const p = plan(rows, []);
    const got = new Map(p.votes.map((v) => [`${v.externalVoteId}|${v.politicianId}`, v.position]));
    const wrong = rows.filter((r) => got.get(`legiscan-${r.rollCallId}|pol-${r.peopleId}`) !== normalizeVoteCast(r.officialVote));
    expect(wrong).toHaveLength(54);
  });

  it('control: a dataset that disagrees with a row makes the planner throw (stale), never write', () => {
    const rows = ms2249();
    const tampered = rows.map((r, i) => (i === 0 ? { ...r, legiscanVote: r.legiscanVote === 'Yea' ? 'Nay' : 'Yea' } : r));
    expect(() => plan(tampered, rows)).toThrow(/stale/);
  });
});

describe('MS 2026 (LegiScan 2249) corrections: the 50 CA_0701 tallies', () => {
  const tallies = () => parseCorrections(fs.readFileSync(CORRECTIONS, 'utf8')).filter((c) => c.sessionId === 2249 && c.kind === 'tally');

  it("holds 50 tally rows, one per roll call, and says what CA_0701's header and VALUES say (roll call, bill, date, the sheet's totals)", () => {
    const rows = tallies();
    expect(rows).toHaveLength(50);
    expect(new Set(rows.map((r) => r.rollCallId)).size).toBe(50);
    expect(rows.every((r) => /^https:\/\/billstatus\.ls\.state\.ms\.us\/2026\/pdf\/votes\/(house|senate)\/\d+\.pdf$/.test(r.url))).toBe(true);
    const sql = fs.readFileSync(CA_0701, 'utf8');
    const head = sql.split('\n')
      .map((l) => l.match(/^--\s+legiscan-(\d+)\s+(\S+)\s+(\d{4}-\d\d-\d\d)\s+(House|Senate)\s+(\d+)-(\d+)\s+->\s+(\d+)-(\d+)\s+\((\d+) rows\)\s+(house|senate)\/(\d+)\.pdf/))
      .filter((m): m is RegExpMatchArray => !!m);
    expect(head).toHaveLength(50);
    const values = [...sql.matchAll(/\('legiscan-(\d+)', (\d+), (\d+), (\d+), (\d+), (\d+)\)/g)];
    expect(values).toHaveLength(50);
    const fromHead = head.map((m) => [m[1], m[2], m[3], m[7], m[8], `${m[10]}/${m[11]}`].join('|')).sort();
    const fromValues = values.map((v) => [v[1], v[5], v[6]].join('|')).sort();
    const fromFile = rows.map((r) => [r.rollCallId, r.billNumber, r.date, r.officialYea, r.officialNay, r.url.split('/votes/')[1].replace('.pdf', '')].join('|')).sort();
    expect(fromFile).toEqual(fromHead);
    expect(rows.map((r) => [r.rollCallId, r.officialYea, r.officialNay].join('|')).sort()).toEqual(fromValues);
    // header old -> new = VALUES old -> new, and every listed roll call changes
    const hv = new Map(head.map((m) => [m[1], [m[5], m[6], m[7], m[8], m[9]].join('|')]));
    for (const v of values) expect(hv.get(v[1])).toBe([v[3], v[4], v[5], v[6], v[2]].join('|'));
    expect(head.every((m) => m[5] !== m[7] || m[6] !== m[8])).toBe(true);
  });
});
