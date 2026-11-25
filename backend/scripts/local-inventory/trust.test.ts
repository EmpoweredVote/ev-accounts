import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { strictFixture } from './fixture.js';
import type { InventoryFile, InventoryItem } from './schema.js';
import { drawHidden, drawSecondReader, pickHandReadMeetings, preregHash, type Draw, type Prereg } from './sample.js';
import { checkTrust, gather, main, writeTrust, type GateResult } from './trust.js';

const TOPICS = ['residential-zoning'];
const DATE = '2026-11-24';
const LIMIT = 'Two names swapped on a vote that is not a known vote are caught only by the hand-read meetings.';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'local-trust-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const put = (rel: string, v: unknown) => {
  mkdirSync(dirname(join(dir, rel)), { recursive: true });
  writeFileSync(join(dir, rel), typeof v === 'string' ? v : JSON.stringify(v, null, 2));
};
const read = <T>(rel: string) => JSON.parse(readFileSync(join(dir, rel), 'utf8')) as T;
const edit = <T>(rel: string, fn: (v: T) => void) => {
  const v = read<T>(rel);
  fn(v);
  put(rel, v);
};

function named(base: InventoryItem, id: string, date: string, over: Partial<InventoryItem>): InventoryItem {
  return { ...base, id, date, item_no: id.split(':').pop()!, ...over };
}

/**
 * A complete passing city, built from strictFixture(): two meeting dates, one split and one unanimous
 * known vote, two on-topic records, two "no topic" own-vote records (the hidden sample), a lead with its
 * reason, and all second-reader files.
 * G8: the fixture is far below the 20-item stratum size, so G8 passes through the small-stratum path
 * with zero disagreements (agreement.ts treats that as ok). The large-stratum rate path is covered in
 * agreement.test.ts.
 */
function buildCity(): { full: InventoryFile } {
  const { file, roster } = strictFixture();
  const [a, lead] = file.items;
  lead.notes = 'text not read: the attachment is a scanned image';
  const both = [
    { name: 'Ann Alpha', vote: 'yes' as const },
    { name: 'Bob Beta', vote: 'yes' as const },
  ];
  const b = named(a, 'place:1800001:2026-07-08:Ord 26-02', '2026-07-08', { split: false, tally: '2-0', members: both });
  const none = { topic_key: 'none', status: 'record' as const, split: false, tally: '2-0', members: both, subject: 'routine matter', item_kind: undefined, own_item: undefined, sponsors: [] };
  const n1 = named(a, 'place:1800001:2026-06-10:Res 26-10', '2026-06-10', none);
  const n2 = named(a, 'place:1800001:2026-07-08:Res 26-11', '2026-07-08', none);
  for (const n of [n1, n2]) {
    delete n.item_kind;
    delete n.own_item;
  }
  file.items = [a, b, lead, n1, n2];
  put('full.json', file);
  put('roster.json', roster);
  const known = (it: InventoryItem) => ({ item_id: it.id, source: 'minutes read by hand', source_url: 'https://example.gov/minutes', members: it.members.map((m) => ({ name: m.name, vote: m.vote })) });
  put('known-votes.json', { votes: [known(a), known(b)] });

  const prereg: Prereg = {
    city_scope: 'place:1800001',
    codebook_version: 'v1',
    seed: 'test-seed',
    quotas: { on_topic: 40, none_own_vote: 40, consent: 20 },
    hidden_sample: 30,
    marks: { none_kept: 0.95, same_topic: 0.9, same_kind: 0.9, hidden_max_on_topic: 1, small_stratum: 20, pattern_min: 5 },
    hand_read: 'one seeded, plus the meeting with the most No votes (ties: earliest)',
    excluded_ids: [],
  };
  const text = JSON.stringify(prereg, null, 2);
  put('prereg.json', text);
  const sha = preregHash(text);
  put('prereg.sha256', sha + '\n');
  const draw: Draw = { prereg_sha256: sha, second_reader: drawSecondReader(file, null, prereg), hidden: drawHidden(file, prereg), hand_read: pickHandReadMeetings(file, prereg) };
  put('draw/draw.json', draw);
  put('hidden.json', { results: draw.hidden.map((id) => ({ item_id: id, store_path: 'local-inventory/store/testville/hidden.txt', on_topic: false, topic_key: 'none' })) });

  const tags = (topic: (it: InventoryItem) => string) =>
    Object.fromEntries(file.items.map((it) => [it.id, { subject: 's', topic_key: topic(it), ...(it.item_kind ? { item_kind: it.item_kind } : {}) }]));
  put('second-reader/pass1.json', tags((it) => it.topic_key));
  put('second-reader/pass2.json', tags((it) => it.topic_key));
  put('second-reader/agreement.md', '# agreement\n');

  const meetings = [
    { date: draw.hand_read.most_no, pick: 'most_no', id: a.id },
    { date: draw.hand_read.seeded, pick: 'seeded', id: b.id },
  ];
  put('hand-read.json', {
    meetings: meetings.map((m) => ({ date: m.date, pick: m.pick, minutes_url: 'https://example.gov/minutes', store_path: 'local-inventory/store/testville/minutes.pdf', minuted_items: [{ label: 'an item', item_id: m.id, vote_matches: true }] })),
  });
  put('calendar.json', {
    source_url: 'https://example.gov/calendar',
    store_path: 'local-inventory/store/testville/calendar.html',
    meetings: [
      { date: '2026-06-10', in_file: true },
      { date: '2026-07-08', in_file: true },
      { date: '2026-08-12', in_file: false, gap_reason: 'meeting cancelled for lack of a quorum' },
    ],
  });
  return { full: file };
}

const run = () => gather(dir, TOPICS, DATE);
const failed = (rs: GateResult[]) => rs.filter((r) => !r.pass).map((r) => r.gate);

describe('gather: a complete passing city', () => {
  it('passes all eight gates, each with a real count examined', () => {
    buildCity();
    const rs = run();
    expect(rs.map((r) => r.gate)).toEqual(['G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8']);
    expect(rs.filter((r) => !r.pass).map((r) => `${r.gate}: ${r.detail}`)).toEqual([]);
    for (const r of rs) {
      expect(r.examined).toBeGreaterThan(0);
      expect(r.date).toBe(DATE);
      expect(r.mark).not.toBe('');
    }
    expect(rs[4].detail).toContain('own-item confirmation checked in G1');
  });
});

describe('gather: one mutation per gate fails that gate alone', () => {
  // G4's clean-file check re-runs G1's strict rules and G3's known-vote comparison, so a G1 or G3
  // failure necessarily fails G4 as well; `also` names that consequence.
  const only = (gate: string, mutate: () => void, detail: RegExp, also: string[] = []) => {
    buildCity();
    mutate();
    const rs = run();
    expect(failed(rs)).toEqual([gate, ...also]);
    expect(rs.find((r) => r.gate === gate)!.detail).toMatch(detail);
  };
  it('G1: a strict rule broken', () => only('G1', () => edit<InventoryFile>('full.json', (f) => { f.items[0].deciding_quote = ''; }), /deciding_quote/, ['G4']));
  it('G2: a roster row loses its source', () => only('G2', () => edit<{ members: { source_url: string }[] }>('roster.json', (r) => { r.members[0].source_url = ''; }), /source_url/));
  it('G3: both known votes made unanimous (G4 also fails: its clean file includes the known comparison)', () => {
    buildCity();
    edit<{ votes: { members: { vote: string }[] }[] }>('known-votes.json', (k) => k.votes.forEach((v) => v.members.forEach((m) => { m.vote = 'yes'; })));
    const rs = run();
    expect(failed(rs)).toEqual(['G3', 'G4']);
  });
  it('G5: a minuted item loses its item_id', () => only('G5', () => edit<{ meetings: { minuted_items: { item_id: string | null }[] }[] }>('hand-read.json', (h) => { h.meetings[0].minuted_items[0].item_id = null; }), /hand-read/));
  it('G5: a calendar row with neither in_file nor a reason', () => only('G5', () => edit<{ meetings: { gap_reason?: string }[] }>('calendar.json', (c) => { delete c.meetings[2].gap_reason; }), /calendar/));
  it('G5: a calendar row whose in_file claim differs from the file', () => only('G5', () => edit<{ meetings: { in_file: boolean }[] }>('calendar.json', (c) => { c.meetings[0].in_file = false; }), /calendar/));
  it('G6: an on-topic lead with no "text not read:" note', () => only('G6', () => edit<InventoryFile>('full.json', (f) => { f.items[2].notes = ''; }), /text not read/));
  it('G7: two hidden items on a topic', () => only('G7', () => edit<{ results: { on_topic: boolean }[] }>('hidden.json', (h) => h.results.forEach((r) => { r.on_topic = true; })), /2 of 2|on a topic/));
  it('G8: a pass-1 tag changed so a none item is kept no longer', () => {
    const { full } = buildCity();
    const id = full.items[3].id;
    edit<Record<string, { topic_key: string }>>('second-reader/pass1.json', (p) => { p[id].topic_key = 'residential-zoning'; });
    const rs = run();
    expect(failed(rs)).toEqual(['G8']);
    expect(rs[7].detail).toContain('none_kept');
    // A real disagreement in a small stratum passes once the owner has ruled it.
    put('second-reader/resolved.json', [id]);
    expect(failed(run())).toEqual([]);
  });
});

describe('gather: input problems never throw', () => {
  it('a missing file fails the gates that need it, naming the file', () => {
    buildCity();
    rmSync(join(dir, 'hidden.json'));
    const rs = run();
    expect(failed(rs)).toEqual(['G7']);
    expect(rs[6].detail).toContain('hidden.json');
  });
  it('a malformed file fails without throwing', () => {
    buildCity();
    put('full.json', '{ not json');
    const rs = run();
    expect(rs).toHaveLength(8);
    expect(rs[0].pass).toBe(false);
    expect(rs[0].detail).toContain('full.json');
  });
  it('a draw from another pre-registration fails G7 and G8', () => {
    buildCity();
    edit<Draw>('draw/draw.json', (d) => { d.prereg_sha256 = 'f'.repeat(64); });
    const rs = run();
    expect(failed(rs)).toEqual(['G7', 'G8']);
    expect(rs[6].detail).toContain('does not belong to this pre-registration');
    expect(rs[7].detail).toContain('does not belong to this pre-registration');
  });
  it('a gate that examined nothing fails', () => {
    buildCity();
    put('hidden.json', { results: [] });
    edit<Draw>('draw/draw.json', (d) => { d.hidden = []; });
    const g7 = run()[6];
    expect(g7.pass).toBe(false);
  });
});

describe('writeTrust and checkTrust', () => {
  const meta = { codebook_version: 'v1', rulings: ['L1'], date: DATE };

  it('writes trusted:true, the hashes census reads, the limit sentence, and TRUST.md', () => {
    buildCity();
    const t = writeTrust(dir, run(), meta);
    expect(t.trusted).toBe(true);
    const json = read<{ trusted: boolean; hashes: Record<string, string>; limits: string[]; gates: GateResult[]; codebook_version: string; rulings: string[]; written_at: string }>('trust.json');
    expect(json.trusted).toBe(true);
    expect(json.limits).toContain(LIMIT);
    expect(json.gates).toHaveLength(8);
    expect(json.codebook_version).toBe('v1');
    expect(json.written_at).toBe(DATE);
    for (const k of ['full.json', 'roster.json', 'prereg.json', 'prereg.sha256', 'draw/draw.json', 'hand-read.json', 'hidden.json', 'calendar.json', 'known-votes.json', 'second-reader/pass1.json']) {
      expect(json.hashes[k]).toMatch(/^[0-9a-f]{64}$/);
    }
    expect(json.hashes['deep.json']).toBeUndefined();
    expect(Object.keys(json.hashes)).not.toContain('confirmations.json');
    const md = readFileSync(join(dir, 'TRUST.md'), 'utf8');
    expect(md).toContain('G8');
    expect(md).toContain(LIMIT);
    expect(checkTrust(dir)).toEqual({ trusted: true, stale: [] });
  });

  it('writes trusted:false when a gate fails, and still writes both files', () => {
    buildCity();
    edit<InventoryFile>('full.json', (f) => { f.items[2].notes = ''; });
    expect(writeTrust(dir, run(), meta).trusted).toBe(false);
    expect(read<{ trusted: boolean }>('trust.json').trusted).toBe(false);
    expect(existsSync(join(dir, 'TRUST.md'))).toBe(true);
  });

  it('refuses trusted:true unless all eight results are present and passing', () => {
    buildCity();
    expect(writeTrust(dir, run().slice(0, 7), meta).trusted).toBe(false);
  });

  it('lists an edited file as stale', () => {
    buildCity();
    writeTrust(dir, run(), meta);
    edit<InventoryFile>('full.json', (f) => { f.collector = 'someone else'; });
    expect(checkTrust(dir).stale).toEqual(['full.json']);
  });

  it('lists a deleted file as stale and does not throw', () => {
    buildCity();
    writeTrust(dir, run(), meta);
    rmSync(join(dir, 'roster.json'));
    expect(checkTrust(dir).stale).toEqual(['roster.json']);
  });

  it('is not made stale by a later confirmations.json', () => {
    buildCity();
    writeTrust(dir, run(), meta);
    put('confirmations.json', { votes: [] });
    expect(checkTrust(dir).stale).toEqual([]);
  });

  it('reports a city with no trust.json as untrusted', () => {
    expect(checkTrust(dir)).toEqual({ trusted: false, stale: ['trust.json'] });
  });
});

describe('main', () => {
  const quiet = () => {};
  const topicsPath = () => {
    put('topics.json', TOPICS);
    return join(dir, 'topics.json');
  };
  it('write exits 0 when trusted, then --check exits 0', () => {
    buildCity();
    expect(main(['write', '--city', dir, '--topics', topicsPath(), '--codebook-version', 'v1', '--date', DATE], quiet)).toBe(0);
    expect(main(['--check', '--city', dir], quiet)).toBe(0);
  });
  it('write exits 1 when not trusted but still writes trust.json; --check then exits 1', () => {
    buildCity();
    edit<InventoryFile>('full.json', (f) => { f.items[2].notes = ''; });
    expect(main(['write', '--city', dir, '--topics', topicsPath(), '--codebook-version', 'v1', '--date', DATE], quiet)).toBe(1);
    expect(read<{ trusted: boolean }>('trust.json').trusted).toBe(false);
    expect(main(['--check', '--city', dir], quiet)).toBe(1);
  });
  it('--check prints each stale file and exits 1', () => {
    buildCity();
    main(['write', '--city', dir, '--topics', topicsPath(), '--codebook-version', 'v1', '--date', DATE], quiet);
    edit<InventoryFile>('full.json', (f) => { f.collector = 'x'; });
    const lines: string[] = [];
    expect(main(['--check', '--city', dir], (s) => lines.push(s))).toBe(1);
    expect(lines.join('\n')).toContain('full.json');
  });
  it('exits 2 on bad usage', () => {
    expect(main([], quiet)).toBe(2);
    expect(main(['write', '--city', dir], quiet)).toBe(2);
  });
});
