import { describe, it, expect, vi } from 'vitest';
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildCensus, readTrust, runCensus } from './census.js';
import { fixture } from './fixture.js';
import { REQUIRED_HASHES } from './trust.js';
import { parseCodebook } from './codebook.js';
import type { InventoryFile, InventoryItem } from './schema.js';
import type { Confirmations } from './confirm.js';
import type { RosterFile } from './roster.js';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const CODEBOOK_PATH = join(dirname(fileURLToPath(import.meta.url)), '../../../docs/codebook/local-inventory-tagging.md');
const CODEBOOK = parseCodebook(readFileSync(CODEBOOK_PATH, 'utf8'));
const src = { source_url: 'u', store_path: 'p' };
/** Everyone the census fixtures name, seated throughout. */
const rosterFor = (scope = 'place:1800001', name = 'Testville'): RosterFile => ({
  city: { name, state: 'IN', scope },
  members: [
    ...['Ann Alpha', 'Bob Beta', 'Cy Gamma', 'Di Delta', 'Ed Epsilon'].map((n, i) => ({ name: n, seat: `D${i + 1}`, from: '2020-01-01', to: null, ...src })),
    ...Array.from({ length: 12 }, (_, i) => ({ name: `Member Number${i}`, seat: `AL${i}`, from: '2020-01-01', to: null, ...src })),
  ],
});


const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

/**
 * Writes a city folder whose trust.json satisfies the full check: every required file exists and is
 * hashed, and all eight gates pass. `full` is the content of full.json.
 */
const TOPICS_DIR = mkdtempSync(join(tmpdir(), 'census-topics-'));
const TOPICS_FILE = join(TOPICS_DIR, 'topics.json');
writeFileSync(TOPICS_FILE, '["residential-zoning"]');

function completeTrust(d: string, full: string, opts: { trusted?: boolean; failGate?: string; extraHashes?: Record<string, string>; topicsSha?: string | null; roster?: string; codebookVersion?: string } = {}): void {
  const hashes: Record<string, string> = {};
  for (const rel of REQUIRED_HASHES) {
    const body = rel === 'full.json' ? full : rel === 'roster.json' ? (opts.roster ?? JSON.stringify(rosterFor())) : `content of ${rel}`;
    mkdirSync(join(d, rel, '..'), { recursive: true });
    writeFileSync(join(d, rel), body);
    hashes[rel] = sha256(body);
  }
  const gates = ['G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8'].map((g) => ({ gate: g, pass: g !== opts.failGate, examined: 1, mark: '', detail: '', date: '2026-11-24' }));
  writeFileSync(join(d, 'trust.json'), JSON.stringify({ trusted: opts.trusted ?? true, gates, hashes: { ...hashes, ...opts.extraHashes }, codebook_version: opts.codebookVersion ?? CODEBOOK.version, blindness: [1, 2].map((pass) => ({ pass, transcript: '/t.jsonl', transcript_sha256: 'x', tool_calls: 3, forbid: [], verdict: 'PASS', detail: '' })), ...(opts.topicsSha === null ? {} : { topics_sha256: opts.topicsSha ?? sha256('["residential-zoning"]') }) }));
}

const TRUSTED = { trusted: true, stale: [] as string[] };

/** A strict-looking on-topic record; each test changes one thing. */
function rec(id: string, o: Partial<InventoryItem> = {}): InventoryItem {
  const base = fixture().items[0];
  return {
    ...base,
    id,
    status: 'record',
    item_kind: 'policy',
    deciding_quote: 'q',
    text_store_path: 'p',
    own_item: { confirmed: true, source: 's' },
    members: [
      { name: 'Ann Alpha', vote: 'yes' },
      { name: 'Bob Beta', vote: 'no' },
      { name: 'Cy Gamma', vote: 'absent' },
    ],
    ...o,
  };
}
function city(items: InventoryItem[], name = 'Testville', scope = 'place:1800001'): InventoryFile {
  return { ...fixture(), city: { name, state: 'IN', scope }, items };
}
const entry = (full: InventoryFile, extra: Partial<{ conf: Confirmations | null; trust: { trusted: boolean; stale: string[]; problems?: string[] }; deep: InventoryFile | null; roster: RosterFile | null }> = {}) => ({
  dir: '/x/' + full.city.name, full, deep: null, conf: null, trust: TRUSTED, roster: rosterFor(full.city.scope, full.city.name), ...extra,
});
const T = 'residential-zoning';

/** Five confirmed project items, all voted by the same two members: a pattern if the city is read. */
const fiveProjects = (prefix: string) => Array.from({ length: 5 }, (_, i) => rec(`${prefix}${i}`, { item_kind: 'project' }));

describe('buildCensus refusals', () => {
  it('refuses an untrusted city, with the reason, and adds no rows', () => {
    const r = buildCensus({ topic: T, cities: [entry(city(fiveProjects('u')), { trust: { trusted: false, stale: [] } })], duties: {} });
    expect(r.refused).toHaveLength(1);
    expect(r.refused[0].city).toBe('Testville');
    expect(r.refused[0].reason).toMatch(/not trusted/);
    expect(r.gates).toEqual([]);
    expect(r.records).toEqual([]);
    expect(r.patterns).toEqual([]);
  });
  it('refuses a city whose gates failed, naming the problem', () => {
    const r = buildCensus({ topic: T, cities: [entry(city(fiveProjects('g')), { trust: { trusted: false, stale: [], problems: ['gate G4 did not pass'] } })], duties: {} });
    expect(r.refused[0].reason).toMatch(/not trusted.*gate G4 did not pass/);
  });
  it('refuses a stale city and names the stale files', () => {
    const r = buildCensus({ topic: T, cities: [entry(city(fiveProjects('s')), { trust: { trusted: true, stale: ['full.json'] } })], duties: {} });
    expect(r.refused[0].reason).toMatch(/stale.*full\.json/);
    expect(r.gates).toEqual([]);
    expect(r.patterns).toEqual([]);
  });
  it('a trusted city beside a refused one still contributes', () => {
    const r = buildCensus({
      topic: T,
      cities: [entry(city(fiveProjects('t'))), entry(city(fiveProjects('u'), 'Otherburg', 'place:1800002'), { trust: { trusted: false, stale: [] } })],
      duties: {},
    });
    expect(r.refused.map((x) => x.city)).toEqual(['Otherburg']);
    expect(r.gates.map((g) => g.instrument_id)).toEqual(['t0', 't1', 't2', 't3', 't4']);
    expect(r.patterns.map((p) => p.city)).toEqual(['Testville', 'Testville']);
  });
});

describe('buildCensus gates and records', () => {
  it('writes a gate row with the ruled columns, and a record per yes/no member', () => {
    const r = buildCensus({ topic: T, cities: [entry(city([rec('a')]))], duties: {} });
    expect(r.gates).toEqual([
      {
        instrument_id: 'a', vote_date: '2026-06-10', body: 'Common Council', motion: 'To amend the zoning code', kind: 'action-item',
        yes: 1, no: 1, absent: 1, body_size: 3, own_motion: true, higher_law_duty: false, multi_subject: false,
        gate: '', note: 'single-subject not yet judged',
      },
    ]);
    expect(r.records).toEqual([
      { item_id: 'a', scope: 'place:1800001', date: '2026-06-10', member: 'Ann Alpha', seat: 'D1', vote: 'yes', under_10pct_no: false },
      { item_id: 'a', scope: 'place:1800001', date: '2026-06-10', member: 'Bob Beta', seat: 'D2', vote: 'no', under_10pct_no: false },
    ]);
  });
  it('a worked-out vote with no confirmation is gated unconfirmed-roll-call and is not a record', () => {
    const it = rec('d', { members: [{ name: 'Ann Alpha', vote: 'yes', derived: true }, { name: 'Bob Beta', vote: 'no' }], tally: '1-1' });
    const r = buildCensus({ topic: T, cities: [entry(city([it]))], duties: {} });
    expect(r.gates[0].gate).toBe('unconfirmed-roll-call');
    expect(r.records).toEqual([]);
  });
  it('a confirmation that differs withdraws the whole city: refused, naming the item and the mismatch, no rows', () => {
    const it = rec('m', { members: [{ name: 'Ann Alpha', vote: 'yes', derived: true }, { name: 'Bob Beta', vote: 'no' }], tally: '1-1' });
    const conf: Confirmations = {
      confirmations: [{ item_id: 'm', minutes_url: 'u', store_path: 's', quote: 'q', date: '2026-06-10', members: [{ name: 'Ann Alpha', vote: 'no' }, { name: 'Bob Beta', vote: 'no' }] }],
    };
    const r = buildCensus({ topic: T, cities: [entry(city([it, rec('other')]), { conf })], duties: {} });
    expect(r.refused).toHaveLength(1);
    expect(r.refused[0].reason).toMatch(/confirmation mismatch.*m: Ann Alpha is yes in the inventory but no in the confirmed minutes/);
    expect(r.gates).toEqual([]);
    expect(r.records).toEqual([]);
  });
  it('abstain, recused and absent members yield no record', () => {
    const it = rec('v', { members: [
      { name: 'Ann Alpha', vote: 'yes' }, { name: 'Bob Beta', vote: 'no' }, { name: 'Cy Gamma', vote: 'absent' },
      { name: 'Di Delta', vote: 'abstain' }, { name: 'Ed Epsilon', vote: 'recused' },
    ] });
    const r = buildCensus({ topic: T, cities: [entry(city([it]))], duties: {} });
    expect(r.records.map((x) => x.member)).toEqual(['Ann Alpha', 'Bob Beta']);
    expect(r.gates[0]).toMatchObject({ yes: 1, no: 1, absent: 1, body_size: 5 });
  });
  it("an item gated only because it is not the council's own says so; a non-named record says it is no record", () => {
    const r = buildCensus({ topic: T, cities: [entry(city([rec('x', { own_item: undefined }), rec('y', { record_type: 'ACTION_ITEM_TALLY' })]))], duties: {} });
    expect(r.gates[0].note).toContain("not confirmed as the council's own item");
    const y = r.gates.find((g) => g.instrument_id === 'y')!;
    expect(y.note).toContain('no named roll call — not a record');
    expect(r.records).toEqual([]);
  });
  it('the same item, once the minutes confirm it, is a record', () => {
    const it = rec('d', { members: [{ name: 'Ann Alpha', vote: 'yes', derived: true }, { name: 'Bob Beta', vote: 'no' }], tally: '1-1' });
    const conf: Confirmations = {
      confirmations: [{ item_id: 'd', minutes_url: 'u', store_path: 's', quote: 'q', date: '2026-06-10', members: [{ name: 'Ann Alpha', vote: 'yes' }, { name: 'Bob Beta', vote: 'no' }] }],
    };
    const r = buildCensus({ topic: T, cities: [entry(city([it]), { conf })], duties: {} });
    expect(r.gates[0].gate).toBe('');
    expect(r.records).toHaveLength(2);
  });
  it('a 12-member council voting 12-0 on its own item is not gated (LR1)', () => {
    const members = Array.from({ length: 12 }, (_, i) => ({ name: `Member Number${i}`, vote: 'yes' as const }));
    const r = buildCensus({ topic: T, cities: [entry(city([rec('big', { members, split: false, tally: '12-0' })]))], duties: {} });
    expect(r.gates[0].gate).toBe('');
    expect(r.records).toHaveLength(12);
    // The LR1 hold pending Chris Cantrell's confirmation: under 10% No among Yes+No is flagged on every row.
    expect(r.records.every((x) => x.under_10pct_no === true)).toBe(true);
  });
  it('a higher-law duty gates the item and yields no record', () => {
    const r = buildCensus({ topic: T, cities: [entry(city([rec('a')]))], duties: { a: true } });
    expect(r.gates[0].higher_law_duty).toBe(true);
    expect(r.gates[0].gate).toBe('higher-law-duty');
    expect(r.records).toEqual([]);
  });
  it('a consent item is gated consent', () => {
    const r = buildCensus({ topic: T, cities: [entry(city([rec('c', { record_type: 'CONSENT' })]))], duties: {} });
    expect(r.gates[0].kind).toBe('consent');
    expect(r.gates[0].gate).toBe('consent');
    expect(r.records).toEqual([]);
  });
  it('an item the council did not confirm as its own is gated', () => {
    const r = buildCensus({ topic: T, cities: [entry(city([rec('x', { own_item: undefined })]))], duties: {} });
    expect(r.gates[0].own_motion).toBe(false);
    expect(r.gates[0].gate).toBe('consent');
  });
  it('a project record yields a gate row but no records; step and statement carry their notes', () => {
    const r = buildCensus({
      topic: T,
      cities: [entry(city([rec('p', { item_kind: 'project' }), rec('s', { item_kind: 'step' }), rec('t', { item_kind: 'statement' })]))],
      duties: {},
    });
    expect(r.gates.map((g) => g.instrument_id)).toEqual(['p', 's', 't']);
    expect(r.gates.find((g) => g.instrument_id === 's')!.note).toBe('step — never a record');
    expect(r.gates.find((g) => g.instrument_id === 't')!.note).toBe('statement — sponsors only (LR5)');
    expect(r.records).toEqual([]);
  });
  it('leads and other topics get no gate row', () => {
    const r = buildCensus({
      topic: T,
      cities: [entry(city([rec('lead', { status: 'lead', item_kind: undefined }), rec('other', { topic_key: 'taxes' }), rec('mine')]))],
      duties: {},
    });
    expect(r.gates.map((g) => g.instrument_id)).toEqual(['mine']);
  });
  it('an item present in the full and deep files is listed once', () => {
    const r = buildCensus({ topic: T, cities: [entry(city([rec('a')]), { deep: { ...city([rec('a')]), pass: 'deep' } })], duties: {} });
    expect(r.gates).toHaveLength(1);
  });
});

describe('buildCensus patterns', () => {
  const projects = (n: number, o: (i: number) => Partial<InventoryItem> = () => ({})) =>
    Array.from({ length: n }, (_, i) => rec(`pr${i}`, { item_kind: 'project', ...o(i) }));
  it('keeps a five-vote pattern and leaves out a provisional one', () => {
    const ok = buildCensus({ topic: T, cities: [entry(city(projects(5)))], duties: {} });
    expect(ok.patterns.map((p) => [p.member, p.cast])).toEqual([['Ann Alpha', 5], ['Bob Beta', 5]]);
    expect(ok.patterns[0]).toMatchObject({ scope: 'place:1800001', seat: 'D1', provisional: false });
    const worked = (i: number) => ({ members: [{ name: 'Ann Alpha', vote: 'yes' as const, derived: i === 0 }, { name: 'Bob Beta', vote: 'no' as const }], tally: '1-1' });
    const prov = buildCensus({ topic: T, cities: [entry(city(projects(5, worked)))], duties: {} });
    // The item is unconfirmed as a whole, so every member's vote on it is provisional.
    expect(prov.patterns).toEqual([]);
    // Control: the same five items with a confirmation for the worked-out one are a pattern again.
    const conf: Confirmations = { confirmations: [{ item_id: 'pr0', minutes_url: 'u', store_path: 's', quote: 'q', date: '2026-06-10', members: [{ name: 'Ann Alpha', vote: 'yes' }, { name: 'Bob Beta', vote: 'no' }] }] };
    expect(buildCensus({ topic: T, cities: [entry(city(projects(5, worked)), { conf })], duties: {} }).patterns).toHaveLength(2);
  });
  it('drops a gated (higher-law duty) item from a pattern, taking it under the minimum', () => {
    const r = buildCensus({ topic: T, cities: [entry(city(projects(5)))], duties: { pr0: true } });
    expect(r.patterns).toEqual([]);
  });
  it('"A. Smith" and "B. Smith" seated together are two people in the census, not one pattern of 12', () => {
    const roster: RosterFile = { city: { name: 'Testville', state: 'IN', scope: 'place:1800001' }, members: [
      { name: 'Ann Smith', seat: 'D1', from: '2020-01-01', to: null, ...src },
      { name: 'Bob Smith', seat: 'D2', from: '2020-01-01', to: null, ...src },
    ] };
    const items = projects(6, () => ({ members: [{ name: 'A. Smith', vote: 'yes' as const }, { name: 'B. Smith', vote: 'no' as const }], tally: '1-1' }));
    const r = buildCensus({ topic: T, cities: [entry(city(items), { roster })], duties: {} });
    expect(r.patterns.map((p) => [p.member, p.seat, p.yes, p.no, p.cast])).toEqual([['Ann Smith', 'D1', 6, 0, 6], ['Bob Smith', 'D2', 0, 6, 6]]);
  });
  it('a same-surname succession printed "Smith" gives no merged pattern', () => {
    const roster: RosterFile = { city: { name: 'Testville', state: 'IN', scope: 'place:1800001' }, members: [
      { name: 'Pat Smith', seat: 'D5', from: '2020-01-01', to: '2026-03-31', ...src },
      { name: 'Lee Smith', seat: 'D5', from: '2026-04-01', to: null, ...src },
      { name: 'Bob Beta', seat: 'D2', from: '2020-01-01', to: null, ...src },
    ] };
    const dates = ['2026-01-10', '2026-02-10', '2026-03-10', '2026-04-10', '2026-05-10', '2026-06-10'];
    const items = projects(6, (i) => ({ date: dates[i], members: [{ name: 'Smith', vote: 'yes' as const }, { name: 'Bob Beta', vote: 'no' as const }], tally: '1-1' }));
    const r = buildCensus({ topic: T, cities: [entry(city(items), { roster })], duties: {} });
    expect(r.patterns.map((p) => p.member)).toEqual(['Bob Beta']);
  });
  it('a city with no roster, or a voter the roster cannot resolve, is refused', () => {
    expect(buildCensus({ topic: T, cities: [entry(city([rec('a')]), { roster: null })], duties: {} }).refused[0].reason).toMatch(/roster/);
    const r = buildCensus({ topic: T, cities: [entry(city([rec('a', { members: [{ name: 'Nobody Atall', vote: 'yes' }] })]))], duties: {} });
    expect(r.refused[0].reason).toMatch(/Nobody Atall/);
    expect(r.records).toEqual([]);
  });
  it('other topics do not appear in patterns', () => {
    const r = buildCensus({ topic: 'taxes', cities: [entry(city(projects(5)))], duties: {} });
    expect(r.patterns).toEqual([]);
  });
});

describe('readTrust (delegates to checkTrust)', () => {
  const dir = () => mkdtempSync(join(tmpdir(), 'census-trust-'));
  it('a missing trust.json is untrusted and stale', () => {
    expect(readTrust(dir(), TOPICS_FILE, CODEBOOK)).toEqual({ trusted: false, stale: ['trust.json'], problems: [] });
  });
  it('a complete passing trust file is trusted and fresh; a changed or missing file is stale', () => {
    const d = dir();
    completeTrust(d, 'one', { extraHashes: { 'gone.json': sha256('x') } });
    expect(readTrust(d, TOPICS_FILE, CODEBOOK)).toEqual({ trusted: true, stale: ['gone.json'], problems: [] });
    writeFileSync(join(d, 'full.json'), 'two');
    expect(readTrust(d, TOPICS_FILE, CODEBOOK).stale).toEqual(['full.json', 'gone.json']);
  });
  it('reads a trusted:false file as untrusted', () => {
    const d = dir();
    completeTrust(d, 'one', { trusted: false });
    expect(readTrust(d, TOPICS_FILE, CODEBOOK)).toEqual({ trusted: false, stale: [], problems: [] });
  });
  it('trusted with empty hashes is untrusted: the required files are not hashed', () => {
    const d = dir();
    writeFileSync(join(d, 'full.json'), 'one');
    writeFileSync(join(d, 'trust.json'), JSON.stringify({ trusted: true, hashes: {} }));
    const r = readTrust(d, TOPICS_FILE, CODEBOOK);
    expect(r.trusted).toBe(false);
    expect(r.stale).toContain('full.json (not hashed)');
  });
  it('a failed or missing gate makes it untrusted and is named in problems', () => {
    const d = dir();
    completeTrust(d, 'one', { failGate: 'G4' });
    const r = readTrust(d, TOPICS_FILE, CODEBOOK);
    expect(r.trusted).toBe(false);
    expect(r.problems).toEqual(['gate G4 did not pass']);
  });
  it('an existing deep.json that is not hashed is stale; an absent one is not required', () => {
    const d = dir();
    completeTrust(d, 'one');
    expect(readTrust(d, TOPICS_FILE, CODEBOOK).stale).toEqual([]);
    writeFileSync(join(d, 'deep.json'), 'deep');
    expect(readTrust(d, TOPICS_FILE, CODEBOOK).stale).toEqual(['deep.json (not hashed)']);
  });
  it('confirmations.json is never hashed: adding or changing it keeps the city fresh', () => {
    const d = dir();
    completeTrust(d, JSON.stringify(city([rec('a')])));
    writeFileSync(join(d, 'confirmations.json'), '{"confirmations":[]}');
    expect(readTrust(d, TOPICS_FILE, CODEBOOK)).toEqual({ trusted: true, stale: [], problems: [] });
    writeFileSync(join(d, 'confirmations.json'), '{"confirmations":[],"x":1}');
    expect(readTrust(d, TOPICS_FILE, CODEBOOK)).toEqual({ trusted: true, stale: [], problems: [] });
  });
  it('a hashes key that is absolute or climbs out of the folder is stale and never read', () => {
    const d = dir();
    completeTrust(d, 'one', { extraHashes: { '../x.json': 'a', '/etc/hosts': 'b' } });
    expect(readTrust(d, TOPICS_FILE, CODEBOOK).stale).toEqual(['../x.json (outside the city folder)', '/etc/hosts (outside the city folder)']);
  });
  it('a codebook of another major version refuses the city', () => {
    const d = dir();
    completeTrust(d, 'one', { codebookVersion: '0.9' });
    expect(readTrust(d, TOPICS_FILE, CODEBOOK).problems).toEqual([`trust.json was written under codebook 0.9; the codebook is now ${CODEBOOK.version} (a new major version: re-tag and re-run G8)`]);
  });
  it('a malformed trust.json is an input error', () => {
    const d = dir();
    writeFileSync(join(d, 'trust.json'), '{nope');
    expect(() => readTrust(d, TOPICS_FILE, CODEBOOK)).toThrow(/trust\.json/);
  });
});

describe('runCensus (CLI)', () => {
  function cityDir(root: string, name: string, trusted: boolean, items: InventoryItem[]): string {
    const d = join(root, name);
    mkdirSync(d);
    const body = JSON.stringify(city(items, name, name === 'a' ? 'place:1800001' : 'place:1800002'));
    writeFileSync(join(d, 'full.json'), body);
    completeTrust(d, body, { trusted });
    return d;
  }
  it('writes the three tsv files with headers and exits 0 when a city is trusted', () => {
    const root = mkdtempSync(join(tmpdir(), 'census-cli-'));
    const a = cityDir(root, 'a', true, [rec('a')]);
    const b = cityDir(root, 'b', false, [rec('b')]);
    writeFileSync(join(root, 'duties.json'), '{}');
    const out = join(root, 'out');
    mkdirSync(out);
    const code = runCensus(['--topic', T, '--city', a, '--city', b, '--duties', join(root, 'duties.json'), '--topics', TOPICS_FILE, '--codebook', CODEBOOK_PATH, '--out', out]);
    expect(code).toBe(0);
    const gates = readFileSync(join(out, 'gates.tsv'), 'utf8').trim().split('\n');
    expect(gates[0]).toBe('instrument_id\tvote_date\tbody\tmotion\tkind\tyes\tno\tabsent\tbody_size\town_motion\thigher_law_duty\tmulti_subject\tgate\tnote');
    expect(gates).toHaveLength(2);
    expect(readFileSync(join(out, 'records.tsv'), 'utf8').trim().split('\n')).toHaveLength(3);
    expect(existsSync(join(out, 'patterns.tsv'))).toBe(true);
  });
  it('a missing or malformed duties file, a missing out dir and a malformed trust.json each print one ERROR line and exit 2', () => {
    const root = mkdtempSync(join(tmpdir(), 'census-cli-'));
    const a = cityDir(root, 'a', true, [rec('a')]);
    const out = join(root, 'out');
    mkdirSync(out);
    writeFileSync(join(root, 'duties.json'), '{}');
    writeFileSync(join(root, 'bad.json'), '{nope');
    const lines: string[] = [];
    const spy = vi.spyOn(console, 'error').mockImplementation((m: unknown) => { lines.push(String(m)); });
    try {
      expect(runCensus(['--topic', T, '--city', a, '--duties', join(root, 'none.json'), '--topics', TOPICS_FILE, '--codebook', CODEBOOK_PATH, '--out', out])).toBe(2);
      expect(runCensus(['--topic', T, '--city', a, '--duties', join(root, 'bad.json'), '--topics', TOPICS_FILE, '--codebook', CODEBOOK_PATH, '--out', out])).toBe(2);
      expect(runCensus(['--topic', T, '--city', a, '--duties', join(root, 'duties.json'), '--topics', TOPICS_FILE, '--codebook', CODEBOOK_PATH, '--out', join(root, 'nodir')])).toBe(2);
      writeFileSync(join(a, 'trust.json'), '{nope');
      expect(runCensus(['--topic', T, '--city', a, '--duties', join(root, 'duties.json'), '--topics', TOPICS_FILE, '--codebook', CODEBOOK_PATH, '--out', out])).toBe(2);
    } finally {
      spy.mockRestore();
    }
    expect(lines).toHaveLength(4);
    for (const l of lines) expect(l).toMatch(/^ERROR: .+/);
  });
  it('an unhashed city is refused through the CLI too', () => {
    const root = mkdtempSync(join(tmpdir(), 'census-cli-'));
    const a = cityDir(root, 'a', true, [rec('a')]);
    writeFileSync(join(a, 'trust.json'), JSON.stringify({ trusted: true, hashes: {} }));
    writeFileSync(join(root, 'duties.json'), '{}');
    expect(runCensus(['--topic', T, '--city', a, '--duties', join(root, 'duties.json'), '--topics', TOPICS_FILE, '--codebook', CODEBOOK_PATH, '--out', root])).toBe(1);
  });
  it('a changed topic list, or none recorded, refuses the city naming the topic list', () => {
    const d = mkdtempSync(join(tmpdir(), 'census-trust-'));
    completeTrust(d, 'one');
    expect(readTrust(d, TOPICS_FILE, CODEBOOK).problems).toEqual([]);
    const other = join(TOPICS_DIR, 'other.json');
    writeFileSync(other, '["taxes"]');
    expect(readTrust(d, other, CODEBOOK).problems).toEqual(['the topic list changed since it was trusted']);
    completeTrust(d, 'one', { topicsSha: null });
    expect(readTrust(d, TOPICS_FILE, CODEBOOK).problems).toEqual(['trust.json does not record the topic list it was judged against']);
    const r = buildCensus({ topic: T, cities: [entry(city(fiveProjects('t')), { trust: readTrust(d, TOPICS_FILE, CODEBOOK) })], duties: {} });
    expect(r.refused[0].reason).toMatch(/not trusted.*topic list/);
  });
  it.each([['null'], ['[]'], ['{}'], ['{"trusted":true}'], ['7']])('trust.json %s refuses that city only; a trusted city still counts', (body) => {
    const root = mkdtempSync(join(tmpdir(), 'census-cli-'));
    const a = cityDir(root, 'a', true, [rec('a')]);
    const b = cityDir(root, 'b', true, [rec('b')]);
    writeFileSync(join(a, 'trust.json'), body);
    writeFileSync(join(root, 'duties.json'), '{}');
    const out = join(root, 'out');
    mkdirSync(out);
    const lines: string[] = [];
    const spy = vi.spyOn(console, 'log').mockImplementation((m: unknown) => { lines.push(String(m)); });
    try {
      expect(runCensus(['--topic', T, '--city', a, '--city', b, '--duties', join(root, 'duties.json'), '--topics', TOPICS_FILE, '--codebook', CODEBOOK_PATH, '--out', out])).toBe(0);
    } finally {
      spy.mockRestore();
    }
    expect(lines.some((l) => l.startsWith('REFUSED') && /not trusted/.test(l))).toBe(true);
    expect(readFileSync(join(out, 'records.tsv'), 'utf8').trim().split('\n').length).toBeGreaterThan(1);
  });
  it('exits 1 when every city is refused, and 2 on bad usage', () => {
    const root = mkdtempSync(join(tmpdir(), 'census-cli-'));
    const b = cityDir(root, 'b', false, [rec('b')]);
    writeFileSync(join(root, 'duties.json'), '{}');
    expect(runCensus(['--topic', T, '--city', b, '--duties', join(root, 'duties.json'), '--topics', TOPICS_FILE, '--codebook', CODEBOOK_PATH, '--out', root])).toBe(1);
    expect(runCensus(['--topic', T])).toBe(2);
    const a = cityDir(root, 'a', true, [rec('a')]);
    expect(runCensus(['--topic', T, '--city', a, '--duties', join(root, 'duties.json'), '--out', root])).toBe(2);
    expect(runCensus(['--topic', T, '--city', a, '--duties', join(root, 'duties.json'), '--topics', TOPICS_FILE, '--out', root])).toBe(2); // no --codebook
  });
  it('a --topic that is not in the topics file exits 2 and writes nothing', () => {
    const root = mkdtempSync(join(tmpdir(), 'census-cli-'));
    const a = cityDir(root, 'a', true, [rec('a')]);
    writeFileSync(join(root, 'duties.json'), '{}');
    const out = join(root, 'out');
    mkdirSync(out);
    const lines: string[] = [];
    const spy = vi.spyOn(console, 'error').mockImplementation((m: unknown) => { lines.push(String(m)); });
    try {
      expect(runCensus(['--topic', 'housnig', '--city', a, '--duties', join(root, 'duties.json'), '--topics', TOPICS_FILE, '--codebook', CODEBOOK_PATH, '--out', out])).toBe(2);
    } finally {
      spy.mockRestore();
    }
    expect(lines.join(' ')).toMatch(/housnig.*not in/);
    expect(existsSync(join(out, 'gates.tsv'))).toBe(false);
  });
  it('records.tsv carries scope, roster name, seat and the under-10%-No flag; patterns.tsv carries scope and seat', () => {
    const root = mkdtempSync(join(tmpdir(), 'census-cli-'));
    const a = cityDir(root, 'a', true, [rec('a')]);
    writeFileSync(join(root, 'duties.json'), '{}');
    const out = join(root, 'out');
    mkdirSync(out);
    expect(runCensus(['--topic', T, '--city', a, '--duties', join(root, 'duties.json'), '--topics', TOPICS_FILE, '--codebook', CODEBOOK_PATH, '--out', out])).toBe(0);
    const rec0 = readFileSync(join(out, 'records.tsv'), 'utf8').trim().split('\n');
    expect(rec0[0]).toBe('item_id\tscope\tdate\tmember\tseat\tvote\tunder_10pct_no');
    expect(rec0[1]).toBe('a\tplace:1800001\t2026-06-10\tAnn Alpha\tD1\tyes\tfalse');
    expect(readFileSync(join(out, 'patterns.tsv'), 'utf8').split('\n')[0]).toBe('scope\ttopic_key\tmember\tseat\tyes\tno\tcast');
  });
});
