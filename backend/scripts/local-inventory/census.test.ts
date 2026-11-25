import { describe, it, expect, vi } from 'vitest';
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildCensus, readTrust, runCensus } from './census.js';
import { fixture } from './fixture.js';
import { REQUIRED_HASHES } from './trust.js';
import type { InventoryFile, InventoryItem } from './schema.js';
import type { Confirmations } from './confirm.js';


const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

/**
 * Writes a city folder whose trust.json satisfies the full check: every required file exists and is
 * hashed, and all eight gates pass. `full` is the content of full.json.
 */
const TOPICS_DIR = mkdtempSync(join(tmpdir(), 'census-topics-'));
const TOPICS_FILE = join(TOPICS_DIR, 'topics.json');
writeFileSync(TOPICS_FILE, '["residential-zoning"]');

function completeTrust(d: string, full: string, opts: { trusted?: boolean; failGate?: string; extraHashes?: Record<string, string>; topicsSha?: string | null } = {}): void {
  const hashes: Record<string, string> = {};
  for (const rel of REQUIRED_HASHES) {
    const body = rel === 'full.json' ? full : `content of ${rel}`;
    mkdirSync(join(d, rel, '..'), { recursive: true });
    writeFileSync(join(d, rel), body);
    hashes[rel] = sha256(body);
  }
  const gates = ['G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8'].map((g) => ({ gate: g, pass: g !== opts.failGate, examined: 1, mark: '', detail: '', date: '2026-11-24' }));
  writeFileSync(join(d, 'trust.json'), JSON.stringify({ trusted: opts.trusted ?? true, gates, hashes: { ...hashes, ...opts.extraHashes }, ...(opts.topicsSha === null ? {} : { topics_sha256: opts.topicsSha ?? sha256('["residential-zoning"]') }) }));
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
const entry = (full: InventoryFile, extra: Partial<{ conf: Confirmations | null; trust: { trusted: boolean; stale: string[]; problems?: string[] }; deep: InventoryFile | null }> = {}) => ({
  dir: '/x/' + full.city.name, full, deep: null, conf: null, trust: TRUSTED, ...extra,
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
      { item_id: 'a', city: 'Testville', date: '2026-06-10', member: 'Ann Alpha', vote: 'yes' },
      { item_id: 'a', city: 'Testville', date: '2026-06-10', member: 'Bob Beta', vote: 'no' },
    ]);
  });
  it('a worked-out vote with no confirmation is gated unconfirmed-roll-call and is not a record', () => {
    const it = rec('d', { members: [{ name: 'Ann Alpha', vote: 'yes', derived: true }, { name: 'Bob Beta', vote: 'no' }], tally: '1-1' });
    const r = buildCensus({ topic: T, cities: [entry(city([it]))], duties: {} });
    expect(r.gates[0].gate).toBe('unconfirmed-roll-call');
    expect(r.records).toEqual([]);
  });
  it('a confirmation that differs gates the item, adds no record, and puts the mismatch in the note', () => {
    const it = rec('m', { members: [{ name: 'Ann Alpha', vote: 'yes', derived: true }, { name: 'Bob Beta', vote: 'no' }], tally: '1-1' });
    const conf: Confirmations = {
      confirmations: [{ item_id: 'm', minutes_url: 'u', store_path: 's', date: '2026-06-10', members: [{ name: 'Ann Alpha', vote: 'no' }, { name: 'Bob Beta', vote: 'no' }] }],
    };
    const r = buildCensus({ topic: T, cities: [entry(city([it]), { conf })], duties: {} });
    expect(r.gates[0].gate).toBe('unconfirmed-roll-call');
    expect(r.gates[0].note).toMatch(/Ann Alpha|ann alpha/i);
    expect(r.gates[0].note).toMatch(/yes in the inventory but no in the confirmed minutes/);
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
      confirmations: [{ item_id: 'd', minutes_url: 'u', store_path: 's', date: '2026-06-10', members: [{ name: 'Ann Alpha', vote: 'yes' }, { name: 'Bob Beta', vote: 'no' }] }],
    };
    const r = buildCensus({ topic: T, cities: [entry(city([it]), { conf })], duties: {} });
    expect(r.gates[0].gate).toBe('');
    expect(r.records).toHaveLength(2);
  });
  it('a 12-member council voting 12-0 on its own item is not gated (LR1)', () => {
    const members = Array.from({ length: 12 }, (_, i) => ({ name: `Member ${i}`, vote: 'yes' as const }));
    const r = buildCensus({ topic: T, cities: [entry(city([rec('big', { members, split: false, tally: '12-0' })]))], duties: {} });
    expect(r.gates[0].gate).toBe('');
    expect(r.records).toHaveLength(12);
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
    const worked = (i: number) => ({ members: [{ name: 'Ann Alpha', vote: 'yes' as const, derived: i === 0 }, { name: 'Bob Beta', vote: 'no' as const }], tally: '1-1' });
    const prov = buildCensus({ topic: T, cities: [entry(city(projects(5, worked)))], duties: {} });
    // The item is unconfirmed as a whole, so every member's vote on it is provisional.
    expect(prov.patterns).toEqual([]);
    // Control: the same five items with a confirmation for the worked-out one are a pattern again.
    const conf: Confirmations = { confirmations: [{ item_id: 'pr0', minutes_url: 'u', store_path: 's', date: '2026-06-10', members: [{ name: 'Ann Alpha', vote: 'yes' }, { name: 'Bob Beta', vote: 'no' }] }] };
    expect(buildCensus({ topic: T, cities: [entry(city(projects(5, worked)), { conf })], duties: {} }).patterns).toHaveLength(2);
  });
  it('drops a gated (higher-law duty) item from a pattern, taking it under the minimum', () => {
    const r = buildCensus({ topic: T, cities: [entry(city(projects(5)))], duties: { pr0: true } });
    expect(r.patterns).toEqual([]);
  });
  it('other topics do not appear in patterns', () => {
    const r = buildCensus({ topic: 'taxes', cities: [entry(city(projects(5)))], duties: {} });
    expect(r.patterns).toEqual([]);
  });
});

describe('readTrust (delegates to checkTrust)', () => {
  const dir = () => mkdtempSync(join(tmpdir(), 'census-trust-'));
  it('a missing trust.json is untrusted and stale', () => {
    expect(readTrust(dir())).toEqual({ trusted: false, stale: ['trust.json'], problems: [] });
  });
  it('a complete passing trust file is trusted and fresh; a changed or missing file is stale', () => {
    const d = dir();
    completeTrust(d, 'one', { extraHashes: { 'gone.json': sha256('x') } });
    expect(readTrust(d, TOPICS_FILE)).toEqual({ trusted: true, stale: ['gone.json'], problems: [] });
    writeFileSync(join(d, 'full.json'), 'two');
    expect(readTrust(d, TOPICS_FILE).stale).toEqual(['full.json', 'gone.json']);
  });
  it('reads a trusted:false file as untrusted', () => {
    const d = dir();
    completeTrust(d, 'one', { trusted: false });
    expect(readTrust(d, TOPICS_FILE)).toEqual({ trusted: false, stale: [], problems: [] });
  });
  it('trusted with empty hashes is untrusted: the required files are not hashed', () => {
    const d = dir();
    writeFileSync(join(d, 'full.json'), 'one');
    writeFileSync(join(d, 'trust.json'), JSON.stringify({ trusted: true, hashes: {} }));
    const r = readTrust(d, TOPICS_FILE);
    expect(r.trusted).toBe(false);
    expect(r.stale).toContain('full.json (not hashed)');
  });
  it('a failed or missing gate makes it untrusted and is named in problems', () => {
    const d = dir();
    completeTrust(d, 'one', { failGate: 'G4' });
    const r = readTrust(d, TOPICS_FILE);
    expect(r.trusted).toBe(false);
    expect(r.problems).toEqual(['gate G4 did not pass']);
  });
  it('an existing deep.json that is not hashed is stale; an absent one is not required', () => {
    const d = dir();
    completeTrust(d, 'one');
    expect(readTrust(d, TOPICS_FILE).stale).toEqual([]);
    writeFileSync(join(d, 'deep.json'), 'deep');
    expect(readTrust(d, TOPICS_FILE).stale).toEqual(['deep.json (not hashed)']);
  });
  it('confirmations.json is never hashed: adding or changing it keeps the city fresh', () => {
    const d = dir();
    completeTrust(d, 'one');
    writeFileSync(join(d, 'confirmations.json'), '{"confirmations":[]}');
    expect(readTrust(d, TOPICS_FILE)).toEqual({ trusted: true, stale: [], problems: [] });
    writeFileSync(join(d, 'confirmations.json'), '{"confirmations":[],"x":1}');
    expect(readTrust(d, TOPICS_FILE)).toEqual({ trusted: true, stale: [], problems: [] });
  });
  it('a hashes key that is absolute or climbs out of the folder is stale and never read', () => {
    const d = dir();
    completeTrust(d, 'one', { extraHashes: { '../x.json': 'a', '/etc/hosts': 'b' } });
    expect(readTrust(d, TOPICS_FILE).stale).toEqual(['../x.json (outside the city folder)', '/etc/hosts (outside the city folder)']);
  });
  it('a malformed trust.json is an input error', () => {
    const d = dir();
    writeFileSync(join(d, 'trust.json'), '{nope');
    expect(() => readTrust(d, TOPICS_FILE)).toThrow(/trust\.json/);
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
    const code = runCensus(['--topic', T, '--city', a, '--city', b, '--duties', join(root, 'duties.json'), '--topics', TOPICS_FILE, '--out', out]);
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
      expect(runCensus(['--topic', T, '--city', a, '--duties', join(root, 'none.json'), '--topics', TOPICS_FILE, '--out', out])).toBe(2);
      expect(runCensus(['--topic', T, '--city', a, '--duties', join(root, 'bad.json'), '--topics', TOPICS_FILE, '--out', out])).toBe(2);
      expect(runCensus(['--topic', T, '--city', a, '--duties', join(root, 'duties.json'), '--topics', TOPICS_FILE, '--out', join(root, 'nodir')])).toBe(2);
      writeFileSync(join(a, 'trust.json'), '{nope');
      expect(runCensus(['--topic', T, '--city', a, '--duties', join(root, 'duties.json'), '--topics', TOPICS_FILE, '--out', out])).toBe(2);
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
    expect(runCensus(['--topic', T, '--city', a, '--duties', join(root, 'duties.json'), '--topics', TOPICS_FILE, '--out', root])).toBe(1);
  });
  it('a changed topic list, or none recorded, refuses the city naming the topic list', () => {
    const d = mkdtempSync(join(tmpdir(), 'census-trust-'));
    completeTrust(d, 'one');
    expect(readTrust(d, TOPICS_FILE).problems).toEqual([]);
    const other = join(TOPICS_DIR, 'other.json');
    writeFileSync(other, '["taxes"]');
    expect(readTrust(d, other).problems).toEqual(['the topic list changed since it was trusted']);
    completeTrust(d, 'one', { topicsSha: null });
    expect(readTrust(d, TOPICS_FILE).problems).toEqual(['trust.json does not record the topic list it was judged against']);
    const r = buildCensus({ topic: T, cities: [entry(city(fiveProjects('t')), { trust: readTrust(d, TOPICS_FILE) })], duties: {} });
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
      expect(runCensus(['--topic', T, '--city', a, '--city', b, '--duties', join(root, 'duties.json'), '--topics', TOPICS_FILE, '--out', out])).toBe(0);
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
    expect(runCensus(['--topic', T, '--city', b, '--duties', join(root, 'duties.json'), '--topics', TOPICS_FILE, '--out', root])).toBe(1);
    expect(runCensus(['--topic', T])).toBe(2);
    const a = cityDir(root, 'a', true, [rec('a')]);
    expect(runCensus(['--topic', T, '--city', a, '--duties', join(root, 'duties.json'), '--out', root])).toBe(2);
  });
});
