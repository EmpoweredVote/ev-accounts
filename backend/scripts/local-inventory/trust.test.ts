import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { BODY_TEXT, strictFixture } from './fixture.js';
import type { InventoryFile, InventoryItem } from './schema.js';
import { drawHidden, drawPass2Records, drawSecondReader, pickHandReadMeetings, preregHash, type Draw, type Prereg } from './sample.js';
import { BLINDNESS_NOTE, checkTrust, gather, localDate, main, writeTrust, type GateResult } from './trust.js';
import { checkBlindness } from './blindness.js';
import { parseCodebook } from './codebook.js';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const CODEBOOK_PATH = join(dirname(fileURLToPath(import.meta.url)), '../../../docs/codebook/local-inventory-tagging.md');
const CODEBOOK = parseCodebook(readFileSync(CODEBOOK_PATH, 'utf8'));
const TOPICS = ['residential-zoning'];
const DATE = '2026-11-24';
const LIMIT = 'Two names swapped on a vote that is not a known vote are caught only by the hand-read meetings.';

let dir: string;
/** Transcripts live outside the city folder, as a real session's do. */
let tdir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'local-trust-'));
  tdir = mkdtempSync(join(tmpdir(), 'local-trust-transcripts-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
  rmSync(tdir, { recursive: true, force: true });
});

type Call = { name: string; input: Record<string, unknown> };
/** Write a reader's transcript as JSONL tool calls; returns its absolute path. */
const transcriptOf = (name: string, calls: Call[]): string => {
  const p = join(tdir, name);
  writeFileSync(p, calls.map((c, i) => JSON.stringify({ cwd: tdir, message: { role: 'assistant', content: [{ type: 'tool_use', id: `t${i}`, name: c.name, input: c.input }] } })).join('\n') + '\n');
  return p;
};
/** An honest reader's transcript: reads its worklist (and, in pass 2, the texts it names), writes its output. */
const honest = (n: 1 | 2, extra: Call[] = []): string => {
  const rows = JSON.parse(readFileSync(join(dir, `draw/pass${n}-worklist.json`), 'utf8')) as { text_store_path?: string }[];
  return transcriptOf(`pass${n}.jsonl`, [
    { name: 'Read', input: { file_path: join(dir, `draw/pass${n}-worklist.json`) } },
    ...rows.filter((r) => r.text_store_path).map((r) => ({ name: 'Read', input: { file_path: join(dir, 'store-staging', r.text_store_path!) } })),
    ...extra,
    { name: 'Write', input: { file_path: join(dir, `second-reader/pass${n}.json`), content: '{}' } },
  ]);
};
/** Override one pass's transcript for the next run (null: the honest one). */
let transcriptFor: { 1?: string; 2?: string } = {};
const blind = () => ([1, 2] as const).map((n) => checkBlindness(dir, n, transcriptFor[n] ?? honest(n)));
const tr = () => ['--transcript-pass1', honest(1), '--transcript-pass2', honest(2)];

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

/** The minutes file of the test city, and the roll-call line it prints for an item (a quote of it). */
const MINUTES = 'local-inventory/store/testville/minutes.pdf';
/** The saved calendar page of the test city: three meetings, each printed in another common form. */
const CALENDAR_PAGE = '<table>\n<tr><td>Wednesday, June 10, 2026</td><td>Regular meeting</td></tr>\n<tr><td>7/8/2026</td><td>Regular meeting</td></tr>\n<tr><td>Aug 12, 2026</td><td>Regular meeting (cancelled)</td></tr>\n</table>\n';
const rollCall = (it: InventoryItem): string => `Roll call on ${it.item_no}: ${it.members.map((m) => `${m.name.split(' ').pop()} ${m.vote}`).join(', ')}.`;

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
  const { file, roster, store } = strictFixture();
  for (const [rel, text] of Object.entries(store)) put(`store-staging/${rel}`, text);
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
  b.text_store_path = 'local-inventory/store/testville/2026-07-08-ord-26-02.txt';
  b.deciding_quote = 'The Council adopts Ordinance 26-02.';
  put(`store-staging/${b.text_store_path}`, 'ORDINANCE 26-02\nThe Council adopts Ordinance 26-02.\n' + BODY_TEXT);
  for (const n of [n1, n2]) {
    n.text_store_path = `local-inventory/store/testville/${n.item_no}.txt`;
    n.deciding_quote = `Resolution ${n.item_no} approves a routine matter.`;
    put(`store-staging/${n.text_store_path}`, `RESOLUTION\nResolution ${n.item_no} approves a routine matter.\n${BODY_TEXT}`);
  }
  file.items = [a, b, lead, n1, n2];
  put('full.json', file);
  put('roster.json', roster);
  const known = (it: InventoryItem) => ({ item_id: it.id, source: 'minutes read by hand', source_url: 'https://example.gov/minutes', store_path: MINUTES, quote: rollCall(it), members: it.members.map((m) => ({ name: m.name, vote: m.vote })) });
  put('known-votes.json', { votes: [known(a), known(b)] });

  const prereg: Prereg = {
    city_scope: 'place:1800001',
    codebook_version: CODEBOOK.version,
    seed: 'test-seed',
    quotas: { on_topic: 40, none_own_vote: 40, consent: 20, pass2_records: 60 },
    hidden_sample: 30,
    marks: { none_kept: 0.95, same_topic: 0.9, same_kind: 0.9, hidden_max_on_topic: 1, small_stratum: 20, pattern_min: 5 },
    hand_read: 'one seeded, plus the meeting with the most No votes (ties: earliest)',
    excluded_ids: [...CODEBOOK.workedIds],
  };
  const text = JSON.stringify(prereg, null, 2);
  put('prereg.json', text);
  const sha = preregHash(text);
  put('prereg.sha256', sha + '\n');
  const draw: Draw = { prereg_sha256: sha, second_reader: drawSecondReader(file, null, prereg), pass2_records: drawPass2Records(file, null, prereg), hidden: drawHidden(file, prereg), hand_read: pickHandReadMeetings(file, prereg) };
  put('draw/draw.json', draw);
  put('store-staging/local-inventory/store/testville/hidden.txt', `To amend the zoning code\n${BODY_TEXT}`);
  put(`store-staging/${MINUTES}`, `MINUTES of the regular meeting\nPresent: Ann Alpha, Bob Beta.\n${file.items.filter((it) => it.members.length > 0).map(rollCall).join('\n')}\n${BODY_TEXT}`);
  put('store-staging/local-inventory/store/testville/roster.html', 'City Council members\nAnn Alpha, District 1, sworn in 2020\nBob Beta, District 2, sworn in 2020\n');
  put('store-staging/local-inventory/store/testville/calendar.html', CALENDAR_PAGE);
  put('hidden.json', { results: draw.hidden.map((id) => ({ item_id: id, store_path: 'local-inventory/store/testville/hidden.txt', on_topic: false, topic_key: 'none' })) });

  const tags = (topic: (it: InventoryItem) => string) =>
    Object.fromEntries(file.items.map((it) => [it.id, { subject: 's', topic_key: topic(it), ...(it.item_kind ? { item_kind: it.item_kind } : {}) }]));
  put('second-reader/pass1.json', tags((it) => it.topic_key));
  put('second-reader/pass2.json', tags((it) => it.topic_key));
  put('second-reader/agreement.md', '# agreement\n');
  // The worklists the two readers were handed (sample.ts writes these in a real run).
  put('draw/pass1-worklist.json', file.items.map((it) => ({ id: it.id, date: it.date, title: it.title, summary: '' })));
  put('draw/pass2-worklist.json', file.items.filter((it) => it.text_store_path).map((it) => ({ id: it.id, date: it.date, title: it.title, text_store_path: it.text_store_path })));
  transcriptFor = {};

  // Each hand-read meeting lists every own-vote item the file holds for that date.
  const ownVotes = (date: string) => file.items.filter((it) => it.date === date && it.record_type !== 'CONSENT' && it.record_type !== 'OTHER');
  const meetings = [
    { date: draw.hand_read.most_no, pick: 'most_no' },
    { date: draw.hand_read.seeded, pick: 'seeded' },
  ];
  put('hand-read.json', {
    meetings: meetings.map((m) => ({ date: m.date, pick: m.pick, minutes_url: 'https://example.gov/minutes', store_path: 'local-inventory/store/testville/minutes.pdf', minuted_items: ownVotes(m.date).map((it) => ({ label: it.item_no, item_id: it.id, vote_matches: true, quote: rollCall(it) })) })),
  });
  put('calendar.json', {
    source_url: 'https://example.gov/calendar',
    store_path: 'local-inventory/store/testville/calendar.html',
    meetings: [
      { date: '2026-06-10', printed: 'Wednesday, June 10, 2026', in_file: true },
      { date: '2026-07-08', printed: '7/8/2026', in_file: true },
      { date: '2026-08-12', printed: 'Aug 12, 2026', in_file: false, gap_reason: 'meeting cancelled for lack of a quorum' },
    ],
  });
  return { full: file };
}

const run = () => gather(dir, TOPICS, DATE, CODEBOOK, { blindness: blind() });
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
    // A real disagreement in a small stratum passes once the owner has ruled it AND it is recorded.
    put('second-reader/resolved.json', [{ id, ruling: 'first-reader-stands', ruled_by: 'the owner', date: DATE }]);
    expect(failed(run())).toEqual(['G8']);
    expect(run()[7].detail).toMatch(/disagreements\.md is required/);
    put('second-reader/disagreements.md', `# Disagreements\n\n### ${id}\n\nFirst reader none, second reader residential-zoning. Ruled: first reader stands.\n`);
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
  it('a gate that examined nothing fails with "examined nothing"', () => {
    buildCity();
    edit<InventoryFile>('full.json', (f) => f.items.forEach((it) => { it.topic_key = 'none'; delete it.item_kind; }));
    const g6 = run()[5];
    expect(g6.pass).toBe(false);
    expect(g6.examined).toBe(0);
    expect(g6.detail).toBe('examined nothing');
  });
  it('hidden.json with different ids fails G7 naming the mismatch', () => {
    buildCity();
    edit<{ results: { item_id: string }[] }>('hidden.json', (h) => { h.results[0].item_id = 'place:1800001:2026-01-01:Nope'; });
    const rs = run();
    expect(failed(rs)).toEqual(['G7']);
    expect(rs[6].detail).toContain('hidden.json ids differ from the drawn hidden sample');
  });
  it('prereg.sha256 not matching prereg.json fails G7 and G8 with the pre-registration detail', () => {
    buildCity();
    put('prereg.sha256', 'a'.repeat(64));
    const rs = run();
    expect(failed(rs)).toEqual(['G7', 'G8']);
    expect(rs[6].detail).toContain('prereg.sha256 does not match');
    expect(rs[7].detail).toContain('prereg.sha256 does not match');
  });
  it('G7: on_topic disagreeing with topic_key, or an empty store_path, fails', () => {
    buildCity();
    edit<{ results: { topic_key: string }[] }>('hidden.json', (h) => { h.results[0].topic_key = 'residential-zoning'; });
    let rs = run();
    expect(failed(rs)).toEqual(['G7']);
    expect(rs[6].detail).toMatch(/on_topic false disagrees with topic_key/);
    buildCity();
    edit<{ results: { store_path: string }[] }>('hidden.json', (h) => { h.results[0].store_path = ''; });
    rs = run();
    expect(failed(rs)).toEqual(['G7']);
    expect(rs[6].detail).toMatch(/store_path is empty/);
  });
  it('G4 alone fails when no tally can be planted, naming the reason (real input: no plain Y-N tally)', () => {
    buildCity();
    edit<InventoryFile>('full.json', (f) => f.items.forEach((it) => { if (it.tally) it.tally = `${it.tally.replace('-', ' to ')} on a voice count`; }));
    const rs = run();
    expect(failed(rs)).toEqual(['G4']);
    expect(rs[3].detail).toMatch(/a fault could not be planted: no item with a plain tally/);
  });
  it('G8: a drawn id swapped for another valid item fails G8 with the draw detail', () => {
    const { full } = buildCity();
    edit<Draw>('draw/draw.json', (d) => { d.second_reader.on_topic[0] = full.items[2].id; });
    const rs = run();
    expect(failed(rs)).toEqual(['G8']);
    expect(rs[7].detail).toContain('draw.json does not match the pre-registered draw');
  });
  it('G7 and G5 fail on their own parts of a tampered draw', () => {
    const { full } = buildCity();
    edit<Draw>('draw/draw.json', (d) => { d.hidden = [full.items[0].id]; });
    expect(failed(run())).toEqual(['G7', 'G8']);
    buildCity();
    edit<Draw>('draw/draw.json', (d) => { d.hand_read = { seeded: '2026-01-01', most_no: '2026-01-02' }; });
    const rs = run();
    expect(failed(rs)).toEqual(['G5', 'G8']);
    expect(rs[4].detail).toContain('does not match the pre-registered draw');
  });
});

describe('G5 requires something actually read', () => {
  type Hand = { meetings: { date: string; pick: string; minuted_items: { label: string; item_id: string | null; vote_matches: boolean }[] }[] };
  const cases: [string, (h: Hand) => void, RegExp][] = [
    ['a pick with empty minuted_items', (h) => { h.meetings[0].minuted_items = []; }, /hand-read.*no minuted items/],
    ['a duplicate pick', (h) => { h.meetings[1].pick = h.meetings[0].pick; }, /hand-read.*meetings claim the .* pick; need exactly one/],
    ['a wrong pick date', (h) => { h.meetings[0].date = '2026-01-01'; }, /hand-read.*pre-registered pick/],
    ['an item_id not in full.json', (h) => { h.meetings[0].minuted_items[0].item_id = 'nope'; }, /hand-read.*item_id nope is not in full\.json/],
    ['vote_matches false', (h) => { h.meetings[0].minuted_items[0].vote_matches = false; }, /hand-read.*the vote does not match/],
  ];
  for (const [name, mutate, re] of cases) {
    it(name, () => {
      buildCity();
      edit<Hand>('hand-read.json', mutate);
      const g5 = run()[4];
      expect(g5.pass).toBe(false);
      expect(g5.detail).toMatch(re);
    });
  }
  it('an item from another date', () => {
    const { full } = buildCity();
    edit<Hand>('hand-read.json', (h) => { h.meetings[0].minuted_items[0].item_id = full.items.find((i) => i.date !== h.meetings[0].date)!.id; });
    const g5 = run()[4];
    expect(g5.pass).toBe(false);
    expect(g5.detail).toMatch(/hand-read.*is dated .*not the meeting date/);
  });
  it('an empty calendar', () => {
    buildCity();
    edit<{ meetings: unknown[] }>('calendar.json', (c) => { c.meetings = []; });
    const g5 = run()[4];
    expect(g5.pass).toBe(false);
    expect(g5.detail).toMatch(/calendar.*no meetings listed/);
  });
});

const tp = () => {
  put('topics.json', TOPICS);
  return join(dir, 'topics.json');
};
const topicsSha = () => createHash('sha256').update(JSON.stringify(TOPICS, null, 2)).digest('hex');

describe('writeTrust and checkTrust', () => {
  const meta = { codebook_version: CODEBOOK.version, rulings: ['L1'], date: DATE, get topics_sha256() { return topicsSha(); }, get blindness() { return blind(); } };

  it('writes trusted:true, the hashes census reads, the limit sentence, and TRUST.md', () => {
    buildCity();
    const t = writeTrust(dir, run(), meta);
    expect(t.trusted).toBe(true);
    const json = read<{ trusted: boolean; hashes: Record<string, string>; limits: string[]; gates: GateResult[]; codebook_version: string; rulings: string[]; written_at: string }>('trust.json');
    expect(json.trusted).toBe(true);
    expect(json.limits).toContain(LIMIT);
    expect(json.gates).toHaveLength(8);
    expect(json.codebook_version).toBe(CODEBOOK.version);
    expect(json.written_at).toBe(DATE);
    for (const k of ['full.json', 'roster.json', 'prereg.json', 'prereg.sha256', 'draw/draw.json', 'hand-read.json', 'hidden.json', 'calendar.json', 'known-votes.json', 'second-reader/pass1.json']) {
      expect(json.hashes[k]).toMatch(/^[0-9a-f]{64}$/);
    }
    expect(json.hashes['deep.json']).toBeUndefined();
    expect(Object.keys(json.hashes)).not.toContain('confirmations.json');
    const md = readFileSync(join(dir, 'TRUST.md'), 'utf8');
    expect(md).toContain('G8');
    expect(md).toContain(LIMIT);
    // Each count on its own, never a sum.
    expect(md).toMatch(/\| G8 \|[^\n]*none_kept \d+ of \d+; same_topic \d+ of \d+; same_kind \d+ of \d+/);
    expect(md).toMatch(/\| G5 \|[^\n]*calendar meetings 3; minuted items 4/);
    // Every saved text a verdict rests on is hashed.
    expect(json.hashes['store-staging/local-inventory/store/testville/2026-06-10-ord-26-01.txt']).toMatch(/^[0-9a-f]{64}$/);
    expect(json.hashes['store-staging/local-inventory/store/testville/hidden.txt']).toMatch(/^[0-9a-f]{64}$/);
    // Blindness is recorded per pass, not read from a typed file; TRUST.md says --check trusts the record.
    const bl = read<{ blindness: { pass: number; verdict: string; tool_calls: number; transcript_sha256: string; forbid: string[] }[] }>('trust.json').blindness;
    expect(bl.map((b) => [b.pass, b.verdict])).toEqual([[1, 'PASS'], [2, 'PASS']]);
    for (const b of bl) {
      expect(b.tool_calls).toBeGreaterThan(0);
      expect(b.transcript_sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(b.forbid).toContain(join(dir, 'full.json'));
    }
    expect(md).toContain(BLINDNESS_NOTE);
    expect(Object.keys(json.hashes).some((k) => k.includes('blindness'))).toBe(false);
    expect(checkTrust(dir, tp(), CODEBOOK)).toEqual({ trusted: true, stale: [], problems: [] });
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
    expect(checkTrust(dir, tp(), CODEBOOK).stale).toEqual(['full.json']);
  });

  it('lists a deleted file as stale and does not throw', () => {
    buildCity();
    writeTrust(dir, run(), meta);
    rmSync(join(dir, 'roster.json'));
    expect(checkTrust(dir, tp(), CODEBOOK).stale).toEqual(['roster.json']);
  });

  it('is not made stale by a later confirmations.json', () => {
    buildCity();
    writeTrust(dir, run(), meta);
    put('confirmations.json', { votes: [] });
    expect(checkTrust(dir, tp(), CODEBOOK).stale).toEqual([]);
  });

  it('lists files that exist but were never hashed (deep.json, resolved.json); confirmations.json stays fresh', () => {
    buildCity();
    writeTrust(dir, run(), meta);
    put('confirmations.json', { votes: [] });
    put('confirmations.json', { votes: [{ x: 1 }] });
    expect(checkTrust(dir, tp(), CODEBOOK).stale).toEqual([]);
    put('deep.json', { anything: true });
    expect(checkTrust(dir, tp(), CODEBOOK).stale).toEqual(['deep.json (not hashed)']);
    put('second-reader/resolved.json', []);
    expect(checkTrust(dir, tp(), CODEBOOK).stale).toEqual(['deep.json (not hashed)', 'second-reader/resolved.json (not hashed)']);
  });

  it('is not trusted when required hashes are missing, even if trusted:true', () => {
    put('trust.json', { trusted: true, hashes: {} });
    const r = checkTrust(dir, tp(), CODEBOOK);
    expect(r.trusted).toBe(false);
    expect(r.stale).toContain('roster.json (not hashed)');
  });

  it('is not trusted when a gate is missing or failed, naming it in problems', () => {
    buildCity();
    writeTrust(dir, run(), meta);
    edit<{ gates: GateResult[] }>('trust.json', (t) => { t.gates = t.gates.filter((g) => g.gate !== 'G3'); });
    let r = checkTrust(dir, tp(), CODEBOOK);
    expect(r.trusted).toBe(false);
    expect(r.problems).toEqual(['gate G3 is missing from trust.json']);
    writeTrust(dir, run(), meta);
    edit<{ gates: GateResult[] }>('trust.json', (t) => { t.gates[5].pass = false; });
    r = checkTrust(dir, tp(), CODEBOOK);
    expect(r.trusted).toBe(false);
    expect(r.problems).toEqual(['gate G6 did not pass']);
  });

  it('records topics_sha256; a changed topic list is a problem and makes the city untrusted', () => {
    buildCity();
    const t = tp();
    writeTrust(dir, run(), meta);
    expect(read<{ topics_sha256: string }>('trust.json').topics_sha256).toBe(topicsSha());
    expect(checkTrust(dir, t, CODEBOOK)).toEqual({ trusted: true, stale: [], problems: [] });
    put('topics.json', [...TOPICS, 'taxes']);
    const r = checkTrust(dir, t, CODEBOOK);
    expect(r.problems).toEqual(['the topic list changed since it was trusted']);
    expect(r.trusted).toBe(false);
  });

  it('a codebook of another major version is a problem; a minor bump is not', () => {
    buildCity();
    writeTrust(dir, run(), meta);
    expect(checkTrust(dir, tp(), { ...CODEBOOK, version: '1.1' }).problems).toEqual([]);
    const r = checkTrust(dir, tp(), { ...CODEBOOK, version: '2.0' });
    expect(r.problems).toEqual([`trust.json was written under codebook ${CODEBOOK.version}; the codebook is now 2.0 (a new major version: re-tag and re-run G8)`]);
    expect(r.trusted).toBe(false);
  });

  it('a confirmation that disagrees with the inventory is a problem: the trust is withdrawn', () => {
    const { full } = buildCity();
    // Make one vote worked out (the tally closes), then trust, then add a disagreeing confirmation.
    edit<InventoryFile>('full.json', (f) => { f.items[0].members[0].derived = true; });
    writeTrust(dir, run(), meta);
    expect(checkTrust(dir, tp(), CODEBOOK).problems).toEqual([]);
    put('confirmations.json', { confirmations: [{ item_id: full.items[0].id, minutes_url: 'u', store_path: MINUTES, quote: rollCall(full.items[0]), date: full.items[0].date, members: [{ name: 'Ann Alpha', vote: 'no' }, { name: 'Bob Beta', vote: 'no' }] }] });
    const r = checkTrust(dir, tp(), CODEBOOK);
    expect(r.stale).toEqual([]);
    expect(r.trusted).toBe(false);
    expect(r.problems.join(' ')).toMatch(/confirmation mismatch.*Ann Alpha is yes in the inventory but no in the confirmed minutes/);
  });

  it('an edited saved text is stale', () => {
    buildCity();
    writeTrust(dir, run(), meta);
    put('store-staging/local-inventory/store/testville/hidden.txt', 'changed');
    expect(checkTrust(dir, tp(), CODEBOOK).stale).toEqual(['store-staging/local-inventory/store/testville/hidden.txt']);
  });

  it.each([['null', 'trust.json is not an object'], ['[]', 'trust.json is not an object'], ['7', 'trust.json is not an object'], ['{}', 'trust.json has no hashes object'], ['{"trusted":true}', 'trust.json has no hashes object']])(
    'trust.json %s is untrusted with a named problem and never throws',
    (body, problem) => {
      put('trust.json', body);
      const r = checkTrust(dir, tp(), CODEBOOK);
      expect(r.trusted).toBe(false);
      expect(r.problems).toContain(problem);
    },
  );
  it('a trust.json with no gates list is a problem, not a throw', () => {
    put('trust.json', { trusted: true, hashes: {} });
    expect(checkTrust(dir, tp(), CODEBOOK).problems).toContain('trust.json has no gates list');
  });

  it('reports a city with no trust.json as untrusted', () => {
    expect(checkTrust(dir, tp(), CODEBOOK)).toEqual({ trusted: false, stale: ['trust.json'], problems: [] });
  });
});

describe('main', () => {
  const quiet = () => {};
  const topicsPath = tp;
  const cb = ['--codebook', CODEBOOK_PATH];
  it('write exits 0 when trusted, then --check exits 0', () => {
    buildCity();
    expect(main(['write', '--city', dir, '--topics', topicsPath(), ...cb, ...tr(), '--date', DATE], quiet)).toBe(0);
    expect(main(['--check', '--city', dir, '--topics', topicsPath(), ...cb], quiet)).toBe(0);
  });
  it('write exits 1 when not trusted but still writes trust.json; --check then exits 1', () => {
    buildCity();
    edit<InventoryFile>('full.json', (f) => { f.items[2].notes = ''; });
    expect(main(['write', '--city', dir, '--topics', topicsPath(), ...cb, ...tr(), '--date', DATE], quiet)).toBe(1);
    expect(read<{ trusted: boolean }>('trust.json').trusted).toBe(false);
    expect(main(['--check', '--city', dir, '--topics', topicsPath(), ...cb], quiet)).toBe(1);
  });
  it('--check prints each stale file and exits 1', () => {
    buildCity();
    main(['write', '--city', dir, '--topics', topicsPath(), ...cb, ...tr(), '--date', DATE], quiet);
    edit<InventoryFile>('full.json', (f) => { f.collector = 'x'; });
    const lines: string[] = [];
    expect(main(['--check', '--city', dir, '--topics', topicsPath(), ...cb], (s) => lines.push(s))).toBe(1);
    expect(lines.join('\n')).toContain('full.json');
  });
  it('--check --topics exits 1 when the topic list changed', () => {
    buildCity();
    const tp = topicsPath();
    void tp;
    main(['write', '--city', dir, '--topics', tp, ...cb, ...tr(), '--date', DATE], quiet);
    expect(main(['--check', '--city', dir, '--topics', tp, ...cb], quiet)).toBe(0);
    put('topics.json', ['other']);
    const lines: string[] = [];
    expect(main(['--check', '--city', dir, '--topics', tp, ...cb], (x) => lines.push(x))).toBe(1);
    expect(lines).toContain('PROBLEM the topic list changed since it was trusted');
    expect(lines[lines.length - 1]).toMatch(/^NOT TRUSTED/);
  });
  // Fix wave 3, minor 5: --rulings and --date are checked, never recorded as typed.
  it('write exits 2 on a ruling that is not LR1-LR9, naming --rulings, and writes nothing', () => {
    buildCity();
    const lines: string[] = [];
    expect(main(['write', '--city', dir, '--topics', topicsPath(), ...cb, ...tr(), '--rulings', 'LR1,LR99,banana'], (x) => lines.push(x))).toBe(2);
    expect(lines.join('\n')).toMatch(/--rulings: LR99, banana/);
    expect(existsSync(join(dir, 'trust.json'))).toBe(false);
  });
  it('write exits 2 on a --date that is not a real YYYY-MM-DD, naming --date', () => {
    buildCity();
    for (const bad of ['not-a-date', '2026-02-30', '2026-13-01']) {
      const lines: string[] = [];
      expect(main(['write', '--city', dir, '--topics', topicsPath(), ...cb, ...tr(), '--date', bad], (x) => lines.push(x)), bad).toBe(2);
      expect(lines.join('\n')).toMatch(new RegExp(`--date ${bad}: not a real date`));
    }
    expect(main(['write', '--city', dir, '--topics', topicsPath(), ...cb, ...tr(), '--rulings', 'LR1,LR9', '--date', '2026-02-28'], quiet)).toBe(0);
  });
  it('exits 2 on bad usage', () => {
    const lines: string[] = [];
    expect(main([], (x) => lines.push(x))).toBe(2);
    expect(main(['write', '--city', dir], (x) => lines.push(x))).toBe(2);
    expect(main(['--check'], (x) => lines.push(x))).toBe(2);
    // --check needs --topics and --codebook; write needs --codebook (not --codebook-version).
    expect(main(['--check', '--city', dir, ...cb], (x) => lines.push(x))).toBe(2);
    expect(main(['--check', '--city', dir, '--topics', join(dir, 'topics.json')], (x) => lines.push(x))).toBe(2);
    expect(main(['write', '--city', dir, '--topics', join(dir, 'topics.json'), '--codebook-version', '1.0'], (x) => lines.push(x))).toBe(2);
    // write needs both transcripts: the blindness check is run here, never read from a typed file.
    expect(main(['write', '--city', dir, '--topics', join(dir, 'topics.json'), ...cb, '--transcript-pass1', '/x.jsonl'], (x) => lines.push(x))).toBe(2);
    expect(lines).toHaveLength(7);
    expect(lines.every((l) => l.startsWith('usage:'))).toBe(true);
  });
});

describe('fix wave: each defect the whole-branch review found is caught', () => {
  it('prereg.sha256 exactly as `shasum -a 256` writes it passes G7 and G8', () => {
    buildCity();
    put('prereg.sha256', execFileSync('shasum', ['-a', '256', join(dir, 'prereg.json')], { encoding: 'utf8' }));
    expect(readFileSync(join(dir, 'prereg.sha256'), 'utf8')).toMatch(/^[0-9a-f]{64} {2}\//);
    expect(failed(run())).toEqual([]);
  });
  it('G1: a record whose saved text does not exist, with a made-up quote, fails (and G4, whose clean file fails)', () => {
    buildCity();
    edit<InventoryFile>('full.json', (f) => { f.items[0].text_store_path = 'items/does-not-exist.txt'; f.items[0].deciding_quote = 'made up'; });
    const rs = run();
    expect(failed(rs)).toEqual(['G1', 'G4']);
    expect(rs[0].detail).toMatch(/does-not-exist.*missing/);
  });
  it('G1: a deciding quote not in the saved text fails', () => {
    buildCity();
    edit<InventoryFile>('full.json', (f) => { f.items[0].deciding_quote = 'made up'; });
    expect(run()[0].detail).toMatch(/deciding_quote is not in the saved text/);
  });
  it('G1: a text path that escapes the store root fails', () => {
    buildCity();
    put('outside.txt', 'The Council approves Ordinance 26-01 by a vote of 1-1 with the Mayor breaking the tie.');
    edit<InventoryFile>('full.json', (f) => { f.items[0].text_store_path = '../outside.txt'; });
    expect(run()[0].detail).toMatch(/escapes the store root/);
  });
  it('G1: an off-roster name on a TALLY item fails', () => {
    buildCity();
    edit<InventoryFile>('full.json', (f) => { f.items[3].record_type = 'ACTION_ITEM_TALLY'; f.items[3].members.push({ name: 'Nobody Atall', vote: 'yes' }); f.items[3].tally = null; });
    expect(run()[0].detail).toMatch(/Nobody Atall/);
  });
  it('G1: a deep copy whose votes differ from the full copy fails', () => {
    const { full } = buildCity();
    const deep = structuredClone(full);
    deep.pass = 'deep';
    deep.items = [deep.items[0]];
    deep.items[0].members[1].vote = 'yes';
    deep.items[0].tally = '2-0';
    deep.items[0].split = false;
    put('deep.json', deep);
    expect(run()[0].detail).toMatch(/members or votes differ/);
  });
  it('G3: the same known vote listed twice is one known vote', () => {
    buildCity();
    edit<{ votes: unknown[] }>('known-votes.json', (k) => { k.votes = [k.votes[0], k.votes[0]]; });
    const rs = run();
    expect(failed(rs)).toContain('G3');
    expect(rs[2].examined).toBe(1);
  });
  it('G4 runs on the deep file too: a deep file with no plain tally fails G4', () => {
    const { full } = buildCity();
    const deep = structuredClone(full);
    deep.pass = 'deep';
    deep.items = [deep.items[0]];
    deep.items[0].tally = 'carried on a roll call';
    put('deep.json', deep);
    const rs = run();
    expect(rs[3].pass).toBe(false);
    expect(rs[3].detail).toMatch(/deep\.json.*no item with a plain tally/);
  });
  it('G5(a): a meeting date full.json holds that the calendar does not list fails', () => {
    buildCity();
    edit<{ meetings: { date: string }[] }>('calendar.json', (c) => { c.meetings = c.meetings.filter((m) => m.date !== '2026-07-08'); });
    const g5 = run()[4];
    expect(g5.pass).toBe(false);
    expect(g5.detail).toMatch(/2026-07-08.*not on calendar\.json/);
  });
  it('G5(a): a calendar date outside the window fails', () => {
    buildCity();
    edit<{ meetings: { date: string; printed: string; in_file: boolean; gap_reason?: string }[] }>('calendar.json', (c) => { c.meetings.push({ date: '2024-01-10', printed: 'January 10, 2024', in_file: false, gap_reason: 'old' }); });
    expect(run()[4].detail).toMatch(/2024-01-10.*outside the window/);
  });
  it('G5(b): a hand-read meeting must list every own-vote item the file holds that day', () => {
    buildCity();
    edit<{ meetings: { minuted_items: unknown[] }[] }>('hand-read.json', (h) => { h.meetings[0].minuted_items = h.meetings[0].minuted_items.slice(0, 1); });
    const g5 = run()[4];
    expect(g5.pass).toBe(false);
    expect(g5.detail).toMatch(/is in full\.json for that meeting but not in the minuted items/);
  });
  it('G6: "text not read:" with no reason does not count', () => {
    buildCity();
    edit<InventoryFile>('full.json', (f) => { f.items[2].notes = 'text not read:  '; });
    expect(failed(run())).toEqual(['G6']);
  });
  it('G6 (Gap 2b): an on-topic lead with "own item not confirmed: <reason>" is resolved', () => {
    buildCity();
    edit<InventoryFile>('full.json', (f) => { f.items[2].notes = 'own item not confirmed: the agenda for 2026-07-08 is not posted'; f.items[2].text_read = true; });
    const rs = run();
    expect(failed(rs)).toEqual([]);
  });
  it('G6 (Gap 2b): "own item not confirmed:" with no reason does not count', () => {
    buildCity();
    edit<InventoryFile>('full.json', (f) => { f.items[2].notes = 'own item not confirmed:  '; });
    const rs = run();
    expect(failed(rs)).toEqual(['G6']);
    expect(rs[5].detail).toMatch(/own item not confirmed: <reason>/);
  });
  it('G1 and G6 (Gap 2a): an on-topic OTHER item can be a record with a saved text, a quote and item_kind step, and no own_item', () => {
    buildCity();
    const path = 'local-inventory/store/testville/2026-07-08-first-reading.txt';
    put(`store-staging/${path}`, `ORDINANCE 26-09 (first reading)\nSection 1. The zoning code is amended to allow accessory dwelling units.\n${BODY_TEXT}`);
    edit<InventoryFile>('full.json', (f) => {
      const it = f.items[2];
      Object.assign(it, {
        id: 'place:1800001:2026-07-08:Ord 26-09', item_no: 'Ord 26-09', title: 'First reading of Ordinance 26-09', instrument: 'ordinance',
        record_type: 'OTHER', members: [], tally: null, split: null, status: 'record', text_read: true, item_kind: 'step',
        deciding_quote: 'The zoning code is amended to allow accessory dwelling units.', text_store_path: path, notes: 'first reading, no vote',
      });
      delete it.own_item;
    });
    const rs = run();
    expect(rs.find((r) => r.gate === 'G1')!.pass).toBe(true);
    expect(rs.find((r) => r.gate === 'G6')!.pass).toBe(true);
    // Control: the strict rules do read this record (an on-topic record with no item_kind fails G1).
    edit<InventoryFile>('full.json', (f) => { delete f.items[2].item_kind; });
    const g1 = run().find((r) => r.gate === 'G1')!;
    expect(g1.pass).toBe(false);
    expect(g1.detail).toMatch(/Ord 26-09: an on-topic record needs an item_kind/);
  });
  it('G7: a hidden store_path whose file does not exist fails', () => {
    buildCity();
    edit<{ results: { store_path: string }[] }>('hidden.json', (h) => { h.results[0].store_path = 'nope.txt'; });
    const rs = run();
    expect(failed(rs)).toEqual(['G7']);
    expect(rs[6].detail).toMatch(/nope\.txt.*missing/);
  });
  it('G7 and G8: an empty excluded_ids (worked cases could be drawn) fails', () => {
    buildCity();
    const text = JSON.stringify({ ...read<Prereg>('prereg.json'), excluded_ids: [] }, null, 2);
    put('prereg.json', text);
    put('prereg.sha256', preregHash(text));
    edit<Draw>('draw/draw.json', (d) => { d.prereg_sha256 = preregHash(text); });
    const rs = run();
    expect(failed(rs)).toEqual(['G7', 'G8']);
    expect(rs[6].detail).toMatch(/excluded_ids is missing 40 worked-case id/);
  });
  it('G7 and G8: a prereg codebook version that differs from the codebook fails', () => {
    buildCity();
    const text = JSON.stringify({ ...read<Prereg>('prereg.json'), codebook_version: '9.9' }, null, 2);
    put('prereg.json', text);
    put('prereg.sha256', preregHash(text));
    edit<Draw>('draw/draw.json', (d) => { d.prereg_sha256 = preregHash(text); });
    const rs = run();
    expect(failed(rs)).toEqual(['G7', 'G8']);
    expect(rs[7].detail).toMatch(/codebook_version 9\.9.*codebook is 1\.7/);
  });
  // Fix wave 2, fault 5: blindness is run from the transcripts; a typed PASS line is no longer an input.
  const blindCases: [string, () => string | 'none', RegExp][] = [
    ['missing (no transcript given)', () => 'none', /no transcript was checked/],
    ['NO EVIDENCE (no tool calls)', () => { const p = join(tdir, 'empty.jsonl'); writeFileSync(p, '{"message":{"content":"hi"}}\n'); return p; }, /NO_EVIDENCE/],
    ['a forbidden read (full.json)', () => honest(2, [{ name: 'Read', input: { file_path: join(dir, 'full.json') } }]), /FAIL.*full\.json/],
    ['some other session (no worklist read, no output write)', () => transcriptOf('other.jsonl', [{ name: 'Read', input: { file_path: '/elsewhere/notes.md' } }]), /some other session/],
  ];
  for (const [name, make, detail] of blindCases) {
    it(`G8: a pass-2 transcript that is ${name} fails G8`, () => {
      buildCity();
      const t = make();
      const rs = t === 'none' ? gather(dir, TOPICS, DATE, CODEBOOK, { blindness: blind().filter((b) => b.pass !== 2) }) : (transcriptFor = { 2: t }, run());
      expect(failed(rs)).toEqual(['G8']);
      expect(rs[7].detail).toMatch(/blindness pass 2/);
      expect(rs[7].detail).toMatch(detail);
    });
  }
  it('G8: a typed blindness-pass file is not an input: writing a PASS line changes nothing', () => {
    buildCity();
    put('second-reader/blindness-pass2.txt', 'PASS (21 tool calls scanned, 0 lines skipped)\n');
    transcriptFor = { 2: transcriptOf('other.jsonl', [{ name: 'Read', input: { file_path: '/elsewhere/notes.md' } }]) };
    expect(failed(run())).toEqual(['G8']);
  });
  it('--check: a trust.json with no blindness record, or a failed one, is a problem', () => {
    buildCity();
    put('topics.json', TOPICS);
    const m = { codebook_version: CODEBOOK.version, rulings: [], date: DATE, topics_sha256: createHash('sha256').update(readFileSync(join(dir, 'topics.json'))).digest('hex') };
    writeTrust(dir, run(), m);
    expect(checkTrust(dir, join(dir, 'topics.json'), CODEBOOK).problems).toEqual(['trust.json does not record the blindness check for pass 1', 'trust.json does not record the blindness check for pass 2']);
    writeTrust(dir, run(), { ...m, blindness: blind() });
    expect(checkTrust(dir, join(dir, 'topics.json'), CODEBOOK)).toEqual({ trusted: true, stale: [], problems: [] });
  });
  it('G8: resolved.json alone (no disagreements.md, no ruler) never passes', () => {
    const { full } = buildCity();
    const id = full.items[3].id;
    edit<Record<string, { topic_key: string }>>('second-reader/pass1.json', (p) => { p[id].topic_key = 'residential-zoning'; });
    put('second-reader/resolved.json', [{ id, ruling: 'first-reader-stands', ruled_by: '', date: DATE }]);
    put('second-reader/disagreements.md', `- ${id}\n`);
    const rs = run();
    expect(failed(rs)).toEqual(['G8']);
    expect(rs[7].detail).toMatch(/ruled_by is empty/);
  });
  it('G8: pass-2 rows marked TEXT NOT READ are missing, never agreement', () => {
    const { full } = buildCity();
    edit<Record<string, { subject: string }>>('second-reader/pass2.json', (p) => { for (const it of full.items) if (p[it.id]) p[it.id].subject = 'TEXT NOT READ: file empty'; });
    const rs = run();
    expect(failed(rs)).toEqual(['G8']);
    expect(rs[7].detail).toMatch(/TEXT NOT READ/);
  });
  it('G8: a hidden item missing from pass 2 fails', () => {
    const { full } = buildCity();
    edit<Record<string, unknown>>('second-reader/pass2.json', (p) => { delete p[full.items[3].id]; });
    const rs = run();
    expect(failed(rs)).toEqual(['G8']);
    expect(rs[7].detail).toMatch(/did not read .*hidden/);
  });
  it('localDate gives the local calendar date, not the UTC one', () => {
    const late = new Date(2026, 10, 24, 23, 30);
    expect(localDate(late)).toBe('2026-11-24');
  });
});

describe('fix wave 2: every saved text a verdict rests on is checked by its real path', () => {
  const meta2 = { codebook_version: CODEBOOK.version, rulings: [], date: DATE, topics_sha256: '', get blindness() { return blind(); } };
  it('G5: a hand-read store_path whose file is missing fails G5, naming it', () => {
    buildCity();
    rmSync(join(dir, 'store-staging/local-inventory/store/testville/minutes.pdf'));
    const rs = run();
    // The known votes rest on the same minutes (fix wave 3), so G3 fails too, and G4, whose clean file includes G3.
    expect(failed(rs)).toEqual(['G3', 'G4', 'G5']);
    expect(rs[4].detail).toMatch(/hand-read\.json.*minutes\.pdf.*missing/);
  });
  it('G5: a calendar store_path that is a symlink leaving the store fails G5', () => {
    buildCity();
    put('outside.html', '<table>a calendar kept outside the store</table>');
    const p = join(dir, 'store-staging/local-inventory/store/testville/calendar.html');
    rmSync(p);
    symlinkSync(join(dir, 'outside.html'), p);
    const rs = run();
    expect(failed(rs)).toEqual(['G5']);
    expect(rs[4].detail).toMatch(/calendar\.json.*leaves the store/);
  });
  it('G7: a hidden store_path that is a symlink leaving the store fails G7', () => {
    buildCity();
    put('outside.txt', 'hidden text kept outside the store');
    const p = join(dir, 'store-staging/local-inventory/store/testville/hidden.txt');
    rmSync(p);
    symlinkSync(join(dir, 'outside.txt'), p);
    expect(failed(run())).toEqual(['G7']);
  });
  it('the hand-read minutes and the calendar page are hashed in trust.json', () => {
    buildCity();
    const t = writeTrust(dir, run(), meta2);
    expect(t.hashes['store-staging/local-inventory/store/testville/minutes.pdf']).toMatch(/^[0-9a-f]{64}$/);
    expect(t.hashes['store-staging/local-inventory/store/testville/calendar.html']).toMatch(/^[0-9a-f]{64}$/);
  });
  it('--check: a confirmation whose store_path is missing is a problem', () => {
    const { full } = buildCity();
    put('topics.json', TOPICS);
    writeTrust(dir, run(), { ...meta2, topics_sha256: createHash('sha256').update(readFileSync(join(dir, 'topics.json'))).digest('hex') });
    const row = { item_id: full.items[0].id, minutes_url: 'u', date: full.items[0].date, members: full.items[0].members.map((m) => ({ name: m.name, vote: m.vote })) };
    put('confirmations.json', { confirmations: [{ ...row, quote: rollCall(full.items[0]), store_path: 'local-inventory/store/testville/minutes.pdf' }] });
    expect(checkTrust(dir, join(dir, 'topics.json'), CODEBOOK).problems).toEqual([]);
    put('confirmations.json', { confirmations: [{ ...row, quote: rollCall(full.items[0]), store_path: 'no-such-minutes.pdf' }] });
    const r = checkTrust(dir, join(dir, 'topics.json'), CODEBOOK);
    expect(r.trusted).toBe(false);
    expect(r.problems.join(' ')).toMatch(/confirmations\.json .*no-such-minutes\.pdf.*missing/);
  });
  it('--check: an attendance-closure row needs its attendance lines in the saved minutes (ruling Q1)', () => {
    const { full } = buildCity();
    put('topics.json', TOPICS);
    edit<InventoryFile>('full.json', (f) => { f.items[0].members[0].derived = true; });
    writeTrust(dir, run(), { ...meta2, topics_sha256: createHash('sha256').update(readFileSync(join(dir, 'topics.json'))).digest('hex') });
    const it0 = full.items[0];
    const row = {
      item_id: it0.id, minutes_url: 'u', date: it0.date, store_path: MINUTES, quote: rollCall(it0),
      basis: 'attendance-closure', tally: { yes: 1, no: 1, abstain: 0 },
      members: [{ name: 'Ann Alpha', vote: 'yes' }, { name: 'Bob Beta', vote: 'no' }],
    };
    put('confirmations.json', { confirmations: [{ ...row, attendance: { quote: 'Present: Ann Alpha, Bob Beta.', present: ['Ann Alpha', 'Bob Beta'], absent: [] } }] });
    expect(checkTrust(dir, join(dir, 'topics.json'), CODEBOOK).problems).toEqual([]);
    put('confirmations.json', { confirmations: [{ ...row, attendance: { quote: 'Present: Ann Alpha, Bob Beta, Cy Gamma.', present: ['Ann Alpha', 'Bob Beta'], absent: [] } }] });
    const r = checkTrust(dir, join(dir, 'topics.json'), CODEBOOK);
    expect(r.trusted).toBe(false);
    expect(r.problems.join(' ')).toMatch(/confirmations\.json .*attendance.*quote/);
    put('confirmations.json', { confirmations: [{ ...row, attendance: { quote: 'Present: Ann Alpha, Bob Beta.', present: ['Ann Alpha', 'Bob Beta'], absent: [] }, left_room: [{ name: 'Bob Beta', store_path: 'no-such-ordinance.txt', quote: 'Beta out of the room' }] }] });
    expect(checkTrust(dir, join(dir, 'topics.json'), CODEBOOK).problems.join(' ')).toMatch(/left_room.*no-such-ordinance\.txt.*missing/);
  });
  it('G1: a deep record with another id reusing a full record\'s file and quote fails', () => {
    const { full } = buildCity();
    const deep = structuredClone(full);
    deep.pass = 'deep';
    deep.items = [{ ...structuredClone(full.items[0]), id: 'place:1800001:2026-06-10:Ord 26-99', item_no: 'Ord 26-99' }];
    put('deep.json', deep);
    expect(run()[0].detail).toMatch(/backs 2 records/);
  });
});

describe('fix wave 2: a hidden on-topic call is settled by a recorded owner ruling', () => {
  it('G8 blocks until hidden-rulings.json rules it, and the rulings file is hashed', () => {
    buildCity();
    const id = read<{ results: { item_id: string }[] }>('hidden.json').results[0].item_id;
    edit<Record<string, { topic_key: string }>>('second-reader/pass2.json', (p) => { p[id].topic_key = 'residential-zoning'; });
    put('second-reader/disagreements.md', `# Disagreements\n\n### ${id}\n\nPass 2 put it on residential-zoning; the owner ruled it off topic.\n`);
    // The runner alone cannot settle it, neither in resolved.json nor by flipping hidden.json.
    put('second-reader/resolved.json', [{ id, ruling: 'first-reader-stands', ruled_by: 'the owner', date: DATE }]);
    expect(run()[7].detail).toMatch(/hidden-rulings\.json/);
    rmSync(join(dir, 'second-reader/resolved.json'));
    put('second-reader/hidden-rulings.json', [{ id, ruling: 'not-on-topic', ruled_by: '', date: DATE }]);
    expect(run()[7].detail).toMatch(/ruled_by is empty/);
    put('second-reader/hidden-rulings.json', [{ id, ruling: 'not-on-topic', ruled_by: 'the owner', date: DATE }]);
    expect(failed(run())).toEqual([]);
    const t = writeTrust(dir, run(), { codebook_version: CODEBOOK.version, rulings: [], date: DATE, blindness: blind() });
    expect(t.hashes['second-reader/hidden-rulings.json']).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('fix wave 3: the two copies of an item are one item', () => {
  const deepOf = (full: InventoryFile, change: (it: InventoryItem) => void) => {
    const deep = structuredClone(full);
    deep.pass = 'deep';
    deep.items = [deep.items[0]];
    change(deep.items[0]);
    put('deep.json', deep);
  };
  it('G1: a deep copy whose item_kind differs fails, naming the field', () => {
    const { full } = buildCity();
    deepOf(full, (it) => { it.item_kind = 'project'; });
    expect(run()[0].detail).toMatch(/differ in item_kind/);
  });
  it('G1: a deep copy whose date differs fails, naming the field', () => {
    const { full } = buildCity();
    deepOf(full, (it) => { it.date = '2026-06-11'; });
    expect(run()[0].detail).toMatch(/differ in date/);
  });
  it('G6 reads every copy: an on-topic lead whose full copy has no "text not read:" reason fails, though the deep copy has one', () => {
    const { full } = buildCity();
    const deep = structuredClone(full);
    deep.pass = 'deep';
    deep.items = [structuredClone(full.items[2])];
    put('deep.json', deep);
    edit<InventoryFile>('full.json', (f) => { f.items[2].notes = ''; });
    const g6 = run()[5];
    expect(g6.pass).toBe(false);
    expect(g6.detail).toMatch(/text not read/);
  });
});

describe('fix wave 3: a saved text that confirms something must say it', () => {
  const tp = () => {
    put('topics.json', TOPICS);
    return join(dir, 'topics.json');
  };
  const trustNow = () => writeTrust(dir, run(), { codebook_version: CODEBOOK.version, rulings: [], date: DATE, topics_sha256: createHash('sha256').update(readFileSync(tp())).digest('hex'), blindness: blind() });
  it('G7: hidden texts that are only their titles fail', () => {
    buildCity();
    put('store-staging/local-inventory/store/testville/hidden.txt', 'To amend the zoning code\n');
    const rs = run();
    expect(failed(rs)).toEqual(['G7']);
    expect(rs[6].detail).toMatch(/hidden\.json .*characters beyond the title/);
  });
  it('G5: hand-read minutes that hold one word fail', () => {
    buildCity();
    put(`store-staging/${MINUTES}`, 'minutes');
    expect(run()[4].detail).toMatch(/hand-read\.json .*quote is not in the saved text/);
  });
  it('G5: a minuted item whose quote is not in the minutes fails', () => {
    buildCity();
    edit<{ meetings: { minuted_items: { quote: string }[] }[] }>('hand-read.json', (h) => { h.meetings[0].minuted_items[0].quote = 'The motion failed 1-4.'; });
    expect(run()[4].detail).toMatch(/hand-read\.json .*quote is not in the saved text/);
  });
  it('G5: minutes padded past the minimum that miss a voter\'s surname fail, naming it', () => {
    buildCity();
    const text = readFileSync(join(dir, 'store-staging', MINUTES), 'utf8').replace(/Beta/g, 'Gamma');
    put(`store-staging/${MINUTES}`, text);
    edit<{ meetings: { minuted_items: { quote: string }[] }[] }>('hand-read.json', (h) => h.meetings.forEach((m) => m.minuted_items.forEach((mi) => { mi.quote = mi.quote.replace(/Beta/g, 'Gamma'); })));
    expect(run()[4].detail).toMatch(/surname.*"Beta"/);
  });
  it('G5: a minuted item with no quote fails', () => {
    buildCity();
    edit<{ meetings: { minuted_items: { quote?: string }[] }[] }>('hand-read.json', (h) => { delete h.meetings[0].minuted_items[0].quote; });
    expect(run()[4].detail).toMatch(/quote/);
  });
  it('--check: a confirmation over a one-word minutes file, or one whose quote is not in it, is a problem', () => {
    const { full } = buildCity();
    trustNow();
    put('store-staging/local-inventory/store/testville/one-word.txt', 'minutes');
    const row = { item_id: full.items[0].id, minutes_url: 'u', date: full.items[0].date, members: full.items[0].members.map((m) => ({ name: m.name, vote: m.vote })) };
    put('confirmations.json', { confirmations: [{ ...row, quote: 'minutes', store_path: 'local-inventory/store/testville/one-word.txt' }] });
    expect(checkTrust(dir, tp(), CODEBOOK).problems.join(' ')).toMatch(/confirmations\.json .*characters beyond/);
    put('confirmations.json', { confirmations: [{ ...row, quote: 'Roll call on Ord 26-01: the motion failed 1-4.', store_path: MINUTES }] });
    expect(checkTrust(dir, tp(), CODEBOOK).problems.join(' ')).toMatch(/confirmations\.json .*quote is not in the saved text/);
    put('confirmations.json', { confirmations: [{ ...row, quote: rollCall(full.items[0]), store_path: MINUTES }] });
    expect(checkTrust(dir, tp(), CODEBOOK).problems).toEqual([]);
  });
  it('G3: a known vote over a one-word file fails; its saved text is hashed', () => {
    buildCity();
    put('store-staging/local-inventory/store/testville/one-word.txt', 'minutes');
    edit<{ votes: { store_path: string; quote: string }[] }>('known-votes.json', (k) => { k.votes[0].store_path = 'local-inventory/store/testville/one-word.txt'; k.votes[0].quote = 'minutes'; });
    const rs = run();
    expect(rs[2].pass).toBe(false);
    expect(rs[2].detail).toMatch(/known vote .*characters beyond/);
  });
  it('G3: a known vote with no store_path or quote fails', () => {
    buildCity();
    edit<{ votes: { store_path?: string; quote?: string }[] }>('known-votes.json', (k) => { delete k.votes[0].quote; });
    expect(run()[2].pass).toBe(false);
  });
  it('G2: a roster source that was never saved, climbs out, or is absolute fails', () => {
    for (const bad of ['jurisdictions/never-saved.txt', '../../../../etc/hosts', '/etc/hosts']) {
      buildCity();
      edit<{ members: { store_path: string }[] }>('roster.json', (r) => r.members.forEach((m) => { m.store_path = bad; }));
      const rs = run();
      expect(rs[1].pass, bad).toBe(false);
      expect(rs[1].detail).toMatch(/store_path/);
    }
  });
  it('G2: a roster source that does not hold the surname of a member it is cited for fails, naming both', () => {
    buildCity();
    put('store-staging/local-inventory/store/testville/roster.html', 'City Council members\nAnn Alpha, District 1\n');
    const rs = run();
    expect(failed(rs)).toEqual(['G2']);
    expect(rs[1].detail).toMatch(/Bob Beta.*"Beta"/);
  });
  it('a roster source is hashed: edited or deleted after trust it is STALE', () => {
    buildCity();
    const t = trustNow();
    const rel = 'store-staging/local-inventory/store/testville/roster.html';
    expect(t.hashes[rel]).toMatch(/^[0-9a-f]{64}$/);
    put(rel, readFileSync(join(dir, rel), 'utf8') + 'Bob Beta resigned 2026-01-31\n');
    expect(checkTrust(dir, tp(), CODEBOOK).stale).toContain(rel);
    rmSync(join(dir, rel));
    expect(checkTrust(dir, tp(), CODEBOOK).stale).toContain(rel);
  });
});

describe('fix wave 3: G4 on a small deep file', () => {
  it('a deep file whose only roll call is its split known vote passes G4, and TRUST.md says which gate caught each fault', () => {
    const { full } = buildCity();
    const deep = structuredClone(full);
    deep.pass = 'deep';
    deep.items = [deep.items[0]];
    put('deep.json', deep);
    const rs = run();
    expect(rs[3].pass, rs[3].detail).toBe(true);
    expect(rs[3].counts?.['deep.json off-roster']).toBe('caught by G1 roster check + G3 known comparison (planted on a known vote: any gate counts)');
    expect(rs[3].counts?.['full.json tally']).toBe('caught by G1 tally check');
    // The swap is never relaxed, so it carries no "any gate counts" note.
    expect(rs[3].counts?.['deep.json swap-known']).toBe('caught by G3 known comparison');
    expect(rs[3].counts?.['full.json swap-known']).toBe('caught by G3 known comparison');
    writeTrust(dir, rs, { codebook_version: CODEBOOK.version, rulings: [], date: DATE, blindness: blind() });
    expect(readFileSync(join(dir, 'TRUST.md'), 'utf8')).toMatch(/deep\.json off-roster caught by G1 roster check \+ G3 known comparison/);
  });
  it('a deep file with no roll call: G4 is not applicable on it, and the full file carries the gate', () => {
    const { full } = buildCity();
    const deep = structuredClone(full);
    deep.pass = 'deep';
    deep.items = [structuredClone(full.items[2])];
    put('deep.json', deep);
    const rs = run();
    expect(rs[3].pass, rs[3].detail).toBe(true);
    expect(rs[3].counts?.['deep.json']).toBe('G4 not applicable on deep: no roll call');
  });
});

describe('fix wave 3: the pre-registration is tied to this city and to the codebook exactly', () => {
  /** Rewrite prereg.json with one change, re-hash it and re-point the draw at it (the draws themselves kept). */
  const repreg = (change: (p: Prereg) => void) => {
    const p = read<Prereg>('prereg.json');
    change(p);
    const text = JSON.stringify(p, null, 2);
    put('prereg.json', text);
    put('prereg.sha256', preregHash(text) + '\n');
    edit<Draw>('draw/draw.json', (d) => { d.prereg_sha256 = preregHash(text); });
  };
  it('a prereg for another city\'s scope fails G7 and G8, naming both scopes', () => {
    buildCity();
    repreg((p) => { p.city_scope = 'place:1234567'; });
    const rs = run();
    expect(rs[6].pass).toBe(false);
    expect(rs[7].pass).toBe(false);
    expect(rs[6].detail).toMatch(/city_scope place:1234567.*place:1800001/);
  });
  it('excluded_ids padded with an id that is not a worked case fails, naming it', () => {
    const { full } = buildCity();
    repreg((p) => { p.excluded_ids = [...p.excluded_ids, full.items[3].id]; });
    const rs = run();
    expect(rs[6].pass).toBe(false);
    expect(rs[6].detail).toMatch(/excluded_ids holds 1 id\(s\) that are not worked cases.*Res 26-10/);
  });
});

describe('fix wave 7: pass 2 reads its own draw of 60 on-topic records (owner decision 2026-11-25)', () => {
  it('G8 prints the pass-2 draw and counts same_topic over it', () => {
    buildCity();
    const g8 = run()[7];
    expect(g8.pass).toBe(true);
    // The test city holds 2 on-topic records, under the quota of 60, so pass 2 reads both.
    expect(g8.counts?.['pass 2 on-topic records drawn']).toBe('2 (quota 60; all of them when fewer)');
    expect(g8.counts?.same_topic).toBe('2 of 2');
  });
  it('a draw.json whose pass2_records differ from the re-derived draw fails G8, naming the part', () => {
    buildCity();
    edit<Draw>('draw/draw.json', (d) => { d.pass2_records = d.pass2_records.slice(1); });
    const g8 = run()[7];
    expect(g8.pass).toBe(false);
    expect(g8.detail).toContain('draw.json does not match the pre-registered draw (pass2_records)');
  });
  it('an old-shape prereg (no quotas.pass2_records) fails with a message naming the quota, not a crash', () => {
    buildCity();
    const p = read<Prereg>('prereg.json') as unknown as { quotas: Record<string, number> };
    delete p.quotas.pass2_records;
    const text = JSON.stringify(p, null, 2);
    put('prereg.json', text);
    put('prereg.sha256', preregHash(text) + '\n');
    edit<Draw>('draw/draw.json', (d) => { d.prereg_sha256 = preregHash(text); });
    const rs = run();
    expect(rs[7].pass).toBe(false);
    expect(rs[7].detail).toMatch(/prereg\.json: quotas\.pass2_records is missing.*pre-register again/);
    expect(rs.filter((r) => r.detail.startsWith('unexpected'))).toEqual([]);
  });
  it('an old-shape draw.json (no pass2_records) fails with a message naming it, not a crash', () => {
    buildCity();
    edit<Record<string, unknown>>('draw/draw.json', (d) => { delete d.pass2_records; });
    const rs = run();
    expect(rs[7].pass).toBe(false);
    expect(rs[7].detail).toMatch(/draw\.json: pass2_records is missing.*draw again/);
    expect(rs.filter((r) => r.detail.startsWith('unexpected'))).toEqual([]);
  });
});

describe('fix wave 3, minor 5: an owner ruling carries a name and a real date', () => {
  it('a resolved.json or hidden-rulings.json entry dated 2026-02-30, or signed with blanks, fails G8 naming the field', () => {
    buildCity();
    const id = read<{ results: { item_id: string }[] }>('hidden.json').results[0].item_id;
    edit<Record<string, { topic_key: string }>>('second-reader/pass2.json', (p) => { p[id].topic_key = 'residential-zoning'; });
    put('second-reader/disagreements.md', `# Disagreements\n\n### ${id}\n\nRuled off topic.\n`);
    put('second-reader/hidden-rulings.json', [{ id, ruling: 'not-on-topic', ruled_by: 'the owner', date: '2026-02-30' }]);
    expect(run()[7].detail).toMatch(/date .*not a real YYYY-MM-DD/);
    put('second-reader/hidden-rulings.json', [{ id, ruling: 'not-on-topic', ruled_by: '   ', date: DATE }]);
    expect(run()[7].detail).toMatch(/ruled_by is empty/);
  });
});

describe('fix wave 4, Important 1: a hidden item\'s saved text is that item\'s text', () => {
  type Hidden = { results: { item_id: string; store_path: string }[] };
  /** Give each hidden item its own title and its own saved text holding that title (the honest city). */
  const ownTexts = (): Hidden['results'] => {
    const ids = read<Hidden>('hidden.json').results.map((r) => r.item_id);
    edit<InventoryFile>('full.json', (f) => f.items.forEach((it) => { const i = ids.indexOf(it.id); if (i >= 0) it.title = `Hidden matter number ${i + 1}`; }));
    edit<Hidden>('hidden.json', (h) => h.results.forEach((r, i) => {
      r.store_path = `local-inventory/store/testville/hidden-${i + 1}.txt`;
      put(`store-staging/${r.store_path}`, `Hidden matter number ${i + 1}\n${BODY_TEXT}`);
    }));
    return read<Hidden>('hidden.json').results;
  };
  it('control: each hidden item on its own text passes', () => {
    buildCity();
    ownTexts();
    expect(failed(run())).toEqual([]);
  });
  it('a store_path copied from the row above fails G7, naming both ids', () => {
    buildCity();
    const rows = ownTexts();
    edit<Hidden>('hidden.json', (h) => { h.results[1].store_path = h.results[0].store_path; });
    const rs = run();
    expect(failed(rs)).toEqual(['G7']);
    expect(rs[6].detail).toContain(`backs 2 items (${rows[0].item_id}, ${rows[1].item_id})`);
    expect(rs[6].detail).toContain(`does not hold the title of ${rows[1].item_id}`);
  });
  it('one path for every hidden item fails G7', () => {
    buildCity();
    const rows = ownTexts();
    edit<Hidden>('hidden.json', (h) => h.results.forEach((r) => { r.store_path = rows[0].store_path; }));
    const rs = run();
    expect(failed(rs)).toEqual(['G7']);
    expect(rs[6].detail).toMatch(/one file may back several items only when it holds each one's title/);
  });
  it('a hidden item pointed at another record\'s saved text fails G7, naming both ids', () => {
    const { full } = buildCity();
    const rows = ownTexts();
    const other = full.items.find((it) => it.status === 'record' && !rows.some((r) => r.item_id === it.id))!;
    edit<Hidden>('hidden.json', (h) => { h.results[0].store_path = other.text_store_path!; });
    const rs = run();
    expect(failed(rs)).toEqual(['G7']);
    expect(rs[6].detail).toContain(other.id);
    expect(rs[6].detail).toContain(rows[0].item_id);
  });
  it('a file that holds every sharing item\'s title may back them all', () => {
    buildCity();
    const rows = ownTexts();
    put(`store-staging/${rows[0].store_path}`, `Hidden matter number 1\nHidden matter number 2\n${BODY_TEXT}`);
    edit<Hidden>('hidden.json', (h) => { h.results[1].store_path = h.results[0].store_path; });
    expect(failed(run())).toEqual([]);
  });
});

describe('fix wave 4, Important 2: G5(a) reads the saved calendar page', () => {
  const CAL = 'store-staging/local-inventory/store/testville/calendar.html';
  type Cal = { meetings: { date: string; printed: string }[]; not_meetings?: { date: string; reason: string }[] };
  it('a row left out of calendar.json fails G5, naming the date the page prints', () => {
    buildCity();
    edit<Cal>('calendar.json', (c) => { c.meetings = c.meetings.filter((m) => m.date !== '2026-08-12'); });
    const rs = run();
    expect(failed(rs)).toEqual(['G5']);
    expect(rs[4].detail).toMatch(/page prints 2026-08-12, which is neither a calendar\.json meeting nor listed under not_meetings/);
  });
  it('a meeting missing from both full.json and calendar.json, but printed on the page, fails G5', () => {
    buildCity();
    put(CAL, CALENDAR_PAGE.replace('</table>', '<tr><td>September 9, 2026</td><td>Special meeting</td></tr>\n</table>'));
    const rs = run();
    expect(failed(rs)).toEqual(['G5']);
    expect(rs[4].detail).toMatch(/page prints 2026-09-09/);
  });
  it('a one-word page fails G5: no row is found, and the page reader found no dates', () => {
    buildCity();
    put(CAL, 'calendar');
    const rs = run();
    expect(failed(rs)).toEqual(['G5']);
    expect(rs[4].detail).toMatch(/printed "Wednesday, June 10, 2026" is not in the saved calendar page/);
    expect(rs[4].counts?.['calendar page dates read']).toBe('0');
    expect(rs[4].counts?.['calendar meetings read on their page']).toBe('0 of 3');
    put(CAL, 'calendar');
    edit<Cal>('calendar.json', (c) => { c.meetings = []; });
    expect(run()[4].detail).toMatch(/no meetings listed/);
  });
  it('a cancelled meeting the page prints, listed under not_meetings with its reason, passes', () => {
    buildCity();
    put(CAL, CALENDAR_PAGE.replace('</table>', '<tr><td>September 9, 2026</td><td>Special meeting CANCELLED</td></tr>\n</table>'));
    edit<Cal>('calendar.json', (c) => { c.not_meetings = [{ date: '2026-09-09', reason: 'special meeting cancelled before notice' }]; });
    expect(failed(run())).toEqual([]);
  });
  it('a row without `printed` fails G5 naming the field', () => {
    buildCity();
    edit<Cal>('calendar.json', (c) => { delete (c.meetings[0] as { printed?: string }).printed; });
    const rs = run();
    expect(failed(rs)).toEqual(['G5']);
    expect(rs[4].detail).toMatch(/calendar\.json: meetings\.0\.printed/);
  });
  it('TRUST.md prints how many dates the page reader found', () => {
    buildCity();
    const rs = run();
    expect(rs[4].counts?.['calendar page dates read']).toBe('3');
    writeTrust(dir, rs, { codebook_version: CODEBOOK.version, rulings: [], date: DATE, blindness: blind() });
    expect(readFileSync(join(dir, 'TRUST.md'), 'utf8')).toMatch(/\| G5 \|[^\n]*calendar page dates read 3/);
  });
});

describe('fix wave 5: every meeting read on its page, and more than one page', () => {
  const CAL = 'store-staging/local-inventory/store/testville/calendar.html';
  const NOTICE = 'store-staging/local-inventory/store/testville/special-2026-08-12.html';
  type Cal = { store_path?: string; pages?: { id: string; store_path: string; label: string }[]; meetings: { date: string; printed: string; page?: string; year_from?: string }[] };
  /** The August 12 meeting moved off the regular calendar onto its own saved notice. */
  const twoPages = () => {
    buildCity();
    put(CAL, CALENDAR_PAGE.replace('<tr><td>Aug 12, 2026</td><td>Regular meeting (cancelled)</td></tr>\n', ''));
    put(NOTICE, '<p>NOTICE: the regular meeting of Aug 12, 2026 is cancelled for lack of a quorum.</p>');
    edit<Cal>('calendar.json', (c) => {
      delete c.store_path;
      c.pages = [
        { id: 'regular', store_path: 'local-inventory/store/testville/calendar.html', label: 'regular meeting calendar' },
        { id: 'notice-0812', store_path: 'local-inventory/store/testville/special-2026-08-12.html', label: 'cancellation notice' },
      ];
      c.meetings.forEach((m) => { m.page = m.date === '2026-08-12' ? 'notice-0812' : 'regular'; });
    });
  };
  it('a meeting off the regular calendar fails with one page, and passes once its notice is saved as a second page', () => {
    buildCity();
    put(CAL, CALENDAR_PAGE.replace('<tr><td>Aug 12, 2026</td><td>Regular meeting (cancelled)</td></tr>\n', ''));
    expect(run()[4].detail).toMatch(/2026-08-12: printed "Aug 12, 2026" is not in the saved calendar page/);
    twoPages();
    const rs = run();
    expect(failed(rs)).toEqual([]);
    expect(rs[4].counts?.['calendar pages saved']).toBe('2');
    const t = writeTrust(dir, rs, { codebook_version: CODEBOOK.version, rulings: [], date: DATE, blindness: blind() });
    expect(t.hashes[CAL]).toMatch(/^[0-9a-f]{64}$/);
    expect(t.hashes[NOTICE]).toMatch(/^[0-9a-f]{64}$/);
  });
  it('a second page with an extra in-window date not in calendar.json fails G5, naming the date and the page', () => {
    twoPages();
    put(NOTICE, '<p>NOTICE: the regular meeting of Aug 12, 2026 is cancelled. A special meeting is set for August 19, 2026.</p>');
    const rs = run();
    expect(failed(rs)).toEqual(['G5']);
    expect(rs[4].detail).toMatch(/saved page notice-0812 prints 2026-08-19, which is neither/);
  });
  it('a page whose saved file is missing fails G5, naming the page', () => {
    twoPages();
    rmSync(join(dir, NOTICE));
    const rs = run();
    expect(failed(rs)).toEqual(['G5']);
    expect(rs[4].detail).toMatch(/calendar\.json page notice-0812 store_path local-inventory\/store\/testville\/special-2026-08-12\.html: /);
  });
  it('an unreadable printed date fails G5 naming the row, and TRUST.md prints meetings read and dates read', () => {
    buildCity();
    put(CAL, CALENDAR_PAGE.replace('Wednesday, June 10, 2026', 'Wednesday, June 10'));
    edit<Cal>('calendar.json', (c) => { c.meetings[0].printed = 'Wednesday, June 10'; });
    const rs = run();
    expect(failed(rs)).toEqual(['G5']);
    expect(rs[4].detail).toMatch(/2026-06-10: printed "Wednesday, June 10" is not in a form the page reader reads/);
    expect(rs[4].counts?.['calendar meetings read on their page']).toBe('2 of 3');
    buildCity();
    const ok = run();
    writeTrust(dir, ok, { codebook_version: CODEBOOK.version, rulings: [], date: DATE, blindness: blind() });
    expect(readFileSync(join(dir, 'TRUST.md'), 'utf8')).toMatch(/\| G5 \|[^\n]*calendar meetings read on their page 3 of 3[^\n]*calendar page dates read 3/);
  });
});

describe('fix wave 4, minors 2 and 4: dates that must agree', () => {
  it('G1: an item whose date differs from the date in its id fails, naming both', () => {
    buildCity();
    edit<InventoryFile>('full.json', (f) => { f.items[3].date = '2026-07-08'; });
    const rs = run();
    expect(rs[0].pass).toBe(false);
    expect(rs[0].detail).toMatch(/Res 26-10: date 2026-07-08 is not the date in its id \(2026-06-10\)/);
  });
  it('--check: a confirmation whose date is not the item\'s date is a problem', () => {
    const { full } = buildCity();
    const t = writeTrust(dir, run(), { codebook_version: CODEBOOK.version, rulings: [], date: DATE, topics_sha256: createHash('sha256').update(readFileSync(tp())).digest('hex'), blindness: blind() });
    expect(t.trusted).toBe(true);
    const it0 = full.items[0];
    const row = { item_id: it0.id, minutes_url: 'u', store_path: MINUTES, quote: rollCall(it0), members: it0.members.map((m) => ({ name: m.name, vote: m.vote })) };
    put('confirmations.json', { confirmations: [{ ...row, date: it0.date }] });
    expect(checkTrust(dir, tp(), CODEBOOK).problems).toEqual([]);
    put('confirmations.json', { confirmations: [{ ...row, date: '2026-07-08' }] });
    expect(checkTrust(dir, tp(), CODEBOOK).problems.join(' ')).toMatch(/date 2026-07-08 is not the item's date 2026-06-10/);
  });
});
