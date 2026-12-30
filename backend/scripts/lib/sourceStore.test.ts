import { mkdtempSync, mkdirSync, readFileSync, readdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DeadEndSchema, InstrumentSchema, JurisdictionSchema, PersonSourcesSchema, appendDeadEnd, barredSiteProblems, storePaths, toolFetchedBacklog, upsertInstrument, upsertPerson, validateStore,
  mergeStore, topicListHash,
  FindingSchema, PersonFindingsSchema, findingId, upsertFindings, mergeFindings, searchedFor, LawSchema,
  type Law,
  type Instrument, type Vote, type Finding, type PersonFindings,
} from './sourceStore.js';

const PID = '3f2b8c1e-5d4a-4e6b-9a7c-1b2d3e4f5a6b';
let root: string;
beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'source-store-')); });
afterEach(() => { rmSync(root, { recursive: true, force: true }); });

const prov = (at: string) => ({ fetched_by: 'tester', fetched_at: at, method: 'webfetch' as const });
const vote = (motion: string, yes = 5): Vote => ({
  date: '2021-04-01', body: 'Senate', motion, kind: 'roll-call', yes, no: 1, members: [],
});
const inst = (over: Partial<Instrument> = {}): Instrument => ({
  id: 'WA-ESSB-5044-2021', scope: 'state:wa', title: 'Police training', urls: ['https://example.org/a'],
  version: 'enrolled', single_subject: [], votes: [vote('final passage')], provenance: prov('2026-10-01T00:00:00Z'), ...over,
});

describe('schemas', () => {
  it('accepts method "unrecorded" and a vote note', () => {
    expect(InstrumentSchema.safeParse(inst({ provenance: { ...prov('2026-10-01T00:00:00Z'), method: 'unrecorded' } })).success).toBe(true);
    expect(InstrumentSchema.safeParse(inst({ provenance: { ...prov('2026-10-01T00:00:00Z'), method: 'guess' as never } })).success).toBe(false);
    expect(InstrumentSchema.safeParse(inst({ votes: [{ ...vote('m'), note: 'nay count not printed; inferred 0' }] })).success).toBe(true);
  });
  it('rejects an instrument without provenance', () => {
    const { provenance: _p, ...rest } = inst();
    expect(InstrumentSchema.safeParse(rest).success).toBe(false);
  });
  it('rejects a bad scope', () => {
    for (const s of ['WA', 'state:WA']) expect(InstrumentSchema.safeParse(inst({ scope: s })).success).toBe(false);
    for (const s of ['state:wa', 'county:53033', 'place:5363000', 'school:5103840', 'federal']) {
      expect(InstrumentSchema.safeParse(inst({ scope: s })).success).toBe(true);
    }
    for (const s of ['school:510384', 'school:51038400', 'school:va']) expect(InstrumentSchema.safeParse(inst({ scope: s })).success).toBe(false);
  });
  it('accepts recused as a member vote', () => {
    const vote = { date: '2026-01-01', body: 'b', motion: 'm', kind: 'action-item', yes: 4, no: 0,
      members: [{ name: 'A', vote: 'recused' }, { name: 'B', vote: 'yea' }] };
    expect(InstrumentSchema.safeParse(inst({ votes: [vote] as any })).success).toBe(true);
    expect(InstrumentSchema.safeParse(inst({ votes: [{ ...vote, members: [{ name: 'A', vote: 'present' }] }] as any })).success).toBe(false);
  });
  it('checks instrument id format', () => {
    expect(InstrumentSchema.safeParse(inst({ id: 'WA-ESSB-5044-2021' })).success).toBe(true);
    expect(InstrumentSchema.safeParse(inst({ id: '5044' })).success).toBe(false);
  });
});

describe('provenance and ids', () => {
  it('rejects a portal without provenance', () => {
    const portal = { name: 'p', url: 'https://x', status: 'works', checked_at: '2026-10-01' };
    const j = { scope: 'state:wa', portals: [portal], rosters: [], higher_law_duties: [] };
    expect(JurisdictionSchema.safeParse(j).success).toBe(false);
    expect(JurisdictionSchema.safeParse({ ...j, portals: [{ ...portal, provenance: prov('2026-10-01T00:00:00Z') }] }).success).toBe(true);
  });
  it('rejects a politician_id that is not a uuid', () => {
    expect(PersonSourcesSchema.safeParse({ politician_id: '../x', sources: [], terms: [] }).success).toBe(false);
    expect(PersonSourcesSchema.safeParse({ politician_id: PID, sources: [], terms: [] }).success).toBe(true);
  });
});

describe('paths', () => {
  it('maps scope to a directory', () => {
    const p = storePaths(root);
    expect(p.instrument('state:wa', 'WA-ESSB-5044-2021')).toBe(join(root, 'instruments', 'state-wa', 'WA-ESSB-5044-2021.json'));
    expect(p.instrument('federal', 'US-HR-1-2021')).toContain(join('instruments', 'federal'));
    expect(p.instrument('school:5103840', 'VA-VBCPS-0408-12-2025')).toBe(join(root, 'instruments', 'school-5103840', 'VA-VBCPS-0408-12-2025.json'));
    expect(p.jurisdiction('school:1800630')).toBe(join(root, 'jurisdictions', 'school-1800630.json'));
  });
});

describe('upsertInstrument', () => {
  it('creates then merges votes and keeps the newer provenance fields', () => {
    expect(upsertInstrument(root, inst())).toBe('created');
    const second = inst({
      title: 'Police training (revised)',
      votes: [vote('final passage', 99), vote('concur')],
      provenance: prov('2026-10-10T00:00:00Z'),
    });
    expect(upsertInstrument(root, second)).toBe('merged');
    const saved = JSON.parse(readFileSync(storePaths(root).instrument('state:wa', 'WA-ESSB-5044-2021'), 'utf8'));
    expect(saved.votes).toHaveLength(2);
    expect(saved.title).toBe('Police training (revised)');
    expect(saved.provenance.fetched_at).toBe('2026-10-10T00:00:00Z');
  });
  it('keeps every vote when a record prints one motion for several votes of a day', () => {
    const three = [vote('previous question', 19), { ...vote('previous question', 19), no: 11 }, { ...vote('previous question', 19), no: 9 }, { ...vote('previous question', 19), no: 9 }];
    upsertInstrument(root, inst({ votes: three }));
    const read = (): Vote[] => JSON.parse(readFileSync(storePaths(root).instrument('state:wa', 'WA-ESSB-5044-2021'), 'utf8')).votes;
    // the same list again, then one of them alone: nothing is lost and nothing is added
    upsertInstrument(root, inst({ votes: three, provenance: prov('2026-10-10T00:00:00Z') }));
    expect(read().map((v) => v.no)).toEqual([1, 11, 9, 9]);
    upsertInstrument(root, inst({ votes: [{ ...three[1], note: 'checked' }], provenance: prov('2026-10-11T00:00:00Z') }));
    expect(read().map((v) => v.no)).toEqual([1, 11, 9, 9]);
    expect(read()[1].note).toBe('checked');
    expect(read()[0].note).toBeUndefined();
  });
  it('keeps the existing value when the incoming object is older', () => {
    upsertInstrument(root, inst({ title: 'New' }));
    upsertInstrument(root, inst({ title: 'Stale', provenance: prov('2026-01-01T00:00:00Z') }));
    const saved = JSON.parse(readFileSync(storePaths(root).instrument('state:wa', 'WA-ESSB-5044-2021'), 'utf8'));
    expect(saved.title).toBe('New');
  });
  it('writes keys in schema order with a trailing newline', () => {
    upsertInstrument(root, inst());
    const text = readFileSync(storePaths(root).instrument('state:wa', 'WA-ESSB-5044-2021'), 'utf8');
    expect(text.endsWith('}\n')).toBe(true);
    expect(Object.keys(JSON.parse(text)).slice(0, 3)).toEqual(['id', 'scope', 'title']);
  });
});

describe('upsertPerson', () => {
  it('unions sources by url and terms by office+start', () => {
    const src = (url: string, at: string) => ({ url, kind: 'record' as const, topic_keys: [], useful: true, provenance: prov(at) });
    const term = { office: 'Senator', start: '2019', precision: 'year' as const, source: 's' };
    upsertPerson(root, { politician_id: PID, sources: [src('u1', '2026-01-01T00:00:00Z')], terms: [term] });
    expect(upsertPerson(root, {
      politician_id: PID, sources: [src('u1', '2026-02-01T00:00:00Z'), src('u2', '2026-02-01T00:00:00Z')], terms: [term],
    })).toBe('merged');
    const saved = JSON.parse(readFileSync(storePaths(root).person(PID), 'utf8'));
    expect(saved.sources).toHaveLength(2);
    expect(saved.sources[0].provenance.fetched_at).toBe('2026-02-01T00:00:00Z');
    expect(saved.terms).toHaveLength(1);
  });
});

describe('appendDeadEnd', () => {
  it('appends one JSON line per call', () => {
    const d = { at: '2026-10-20', query_or_url: 'https://x', result: 'blocked' as const, by: 'tester' };
    appendDeadEnd(root, d);
    appendDeadEnd(root, { ...d, result: 'nothing' });
    const lines = readFileSync(storePaths(root).deadEnds, 'utf8').trim().split('\n');
    expect(lines).toHaveLength(2);
    for (const l of lines) expect(DeadEndSchema.safeParse(JSON.parse(l)).success).toBe(true);
  });
  it('refuses an object stringified into query_or_url', () => {
    const d = { at: '2026-10-20', query_or_url: String({ target: 'x', reason: 'y' }), result: 'blocked' as const, by: 'tester' };
    expect(() => appendDeadEnd(root, d)).toThrow(/object Object/);
    expect(() => appendDeadEnd(root, { ...d, query_or_url: '' })).toThrow();
  });
});

describe('validateStore', () => {
  it('reports a dead end whose query_or_url is [object Object]', () => {
    mkdirSync(root, { recursive: true });
    writeFileSync(storePaths(root).deadEnds, JSON.stringify({ at: '2026-10-21', query_or_url: '[object Object]', result: 'blocked', by: 'tester' }) + '\n');
    const problems = validateStore(root);
    expect(problems).toHaveLength(1);
    expect(problems[0].file).toBe('dead-ends.jsonl:1');
    expect(problems[0].error).toMatch(/object Object/);
  });
  it('reports a dead end stored twice, ignoring the timestamp', () => {
    mkdirSync(root, { recursive: true });
    const d = { at: '2026-10-21T01:47:30Z', topic_key: 'voting-rights', query_or_url: 'legiscan.com (403)', result: 'blocked', by: 'tester' };
    writeFileSync(storePaths(root).deadEnds, [
      d,
      { ...d, query_or_url: 'congress.gov (403)' },
      { by: d.by, result: d.result, query_or_url: d.query_or_url, topic_key: d.topic_key, at: '2026-10-21T01:52:20Z' },
    ].map((x) => JSON.stringify(x)).join('\n') + '\n');
    const problems = validateStore(root);
    expect(problems).toHaveLength(1);
    expect(problems[0].file).toBe('dead-ends.jsonl:3');
    expect(problems[0].error).toMatch(/duplicate of line 1/);
  });
  it('refuses a new finding on a site that bars our tools, unless a person saved the page', () => {
    const put = (url: string, at: string, method: string) => {
      const f = { kind: 'own-words' as const, url, date: '2024', date_precision: 'year' as const, passage: 'No new limits.', note: 'n', subjects: ['guns'], topic_keys: ['gun-policy'], provenance: { ...prov(at), method } };
      rmSync(root, { recursive: true, force: true });
      upsertFindings(root, { politician_id: PID, findings: [{ id: findingId(f), ...f }], searches: [] } as unknown as PersonFindings);
      return validateStore(root);
    };
    const late = '2026-12-25T00:00:00.000Z';
    for (const host of ['ivoterguide.com', 'www.ivoterguide.com']) {
      const bad = put(`https://${host}/candidate/1/race/2/election/3`, late, 'webfetch');
      expect(bad).toHaveLength(1);
      expect(bad[0].error).toMatch(/bars our tools/);
    }
    expect(put('https://ivoterguide.com/candidate/1/race/2/election/3', late, 'hand-saved')).toEqual([]);
    expect(put('https://ivoterguide.com/candidate/1/race/2/election/3', '2026-11-05T00:00:00.000Z', 'webfetch')).toEqual([]);
    expect(put('https://notivoterguide.com/a', late, 'webfetch')).toEqual([]);
  });
  it('akleg.gov: a tool\'s finding from before the tools asked for Claude\'s names stays valid and is counted; a new one is refused', () => {
    const put = (at: string, method: string) => {
      const f = { kind: 'own-words' as const, url: 'https://www.akleg.gov/basis/Bill/Detail/31?Root=HB302', date: '2020', date_precision: 'year' as const, passage: 'No new limits.', note: 'n', subjects: ['guns'], topic_keys: ['gun-policy'], provenance: { ...prov(at), method } };
      rmSync(root, { recursive: true, force: true });
      upsertFindings(root, { politician_id: PID, findings: [{ id: findingId(f), ...f }], searches: [] } as unknown as PersonFindings);
      return [validateStore(root).length, toolFetchedBacklog(root).find((b) => b.host === 'akleg.gov')?.findings ?? 0];
    };
    expect(put('2026-12-27T18:22:00Z', 'curl')).toEqual([0, 1]);
    expect(put('2026-12-29T00:00:00Z', 'curl')).toEqual([1, 0]);
    expect(put('2026-12-29T00:00:00Z', 'hand-saved')).toEqual([0, 0]);
    expect(put('2026-12-29T00:00:00Z', 'api')).toEqual([0, 0]); // the data came from Open States; the address is only the citation
  });
  it('no finding in the repo store cites a site that bars our tools without a page a person saved', () => {
    const repo = join(__dirname, '..', '..', 'data', 'source-store');
    expect(readdirSync(join(repo, 'findings')).length).toBeGreaterThan(1000); // the check read something
    expect(barredSiteProblems(repo).map((p) => `${p.file}: ${p.error}`)).toEqual([]);
  }, 60_000);
  it('reports a new finding whose address holds a space, and leaves an older one alone', () => {
    const put = (url: string, at: string) => {
      const f = { kind: 'own-words' as const, url, date: '2024-01-02', date_precision: 'day' as const, passage: 'I support background checks.', note: 'n', subjects: ['guns'], topic_keys: ['gun-policy'], provenance: prov(at) };
      rmSync(root, { recursive: true, force: true });
      upsertFindings(root, { politician_id: PID, findings: [{ id: findingId(f), ...f }], searches: [] } as unknown as PersonFindings);
      return validateStore(root);
    };
    const bad = put('https://example.org/vote?id=1 (403 via curl)', '2026-12-25T00:00:00.000Z');
    expect(bad).toHaveLength(1);
    expect(bad[0].error).toMatch(/holds a space/);
    expect(put('https://example.org/vote?id=1', '2026-12-25T00:00:00.000Z')).toEqual([]);
    expect(put('https://example.org/vote?id=1 (403 via curl)', '2026-12-23T00:00:00.000Z')).toEqual([]);
  });
  it('is clean for an empty or missing store', () => {
    expect(validateStore(root)).toEqual([]);
    expect(validateStore(join(root, 'nope'))).toEqual([]);
  });
  it('reports file and reason', () => {
    upsertInstrument(root, inst());
    const bad = join(root, 'instruments', 'state-wa', 'WA-BAD-1-2020.json');
    mkdirSync(join(root, 'instruments', 'state-wa'), { recursive: true });
    writeFileSync(bad, JSON.stringify({ id: 'WA-BAD-1-2020' }));
    const problems = validateStore(root);
    expect(problems).toHaveLength(1);
    expect(problems[0].file).toContain('WA-BAD-1-2020.json');
    expect(problems[0].error.length).toBeGreaterThan(0);
  });
});

describe('sponsors', () => {
  it('keeps sponsors and unions them on merge', () => {
    upsertInstrument(root, inst({ sponsors: [{ name: 'A. Prime', role: 'prime', version: 'as filed' }] }));
    upsertInstrument(root, inst({
      sponsors: [{ name: 'B. Co', role: 'co' }, { name: 'A. Prime', role: 'prime', version: 'as filed', politician_id: PID }],
      provenance: prov('2026-10-10T00:00:00Z'),
    }));
    const saved = JSON.parse(readFileSync(storePaths(root).instrument('state:wa', 'WA-ESSB-5044-2021'), 'utf8'));
    expect(saved.sponsors).toEqual([
      { name: 'A. Prime', politician_id: PID, role: 'prime', version: 'as filed' },
      { name: 'B. Co', role: 'co' },
    ]);
  });
  it('rejects an unknown sponsor role, and an instrument without sponsors stays valid', () => {
    expect(InstrumentSchema.safeParse(inst({ sponsors: [{ name: 'x', role: 'friend' as 'co' }] })).success).toBe(false);
    upsertInstrument(root, inst());
    const saved = JSON.parse(readFileSync(storePaths(root).instrument('state:wa', 'WA-ESSB-5044-2021'), 'utf8'));
    expect('sponsors' in saved).toBe(false);
  });
});

describe('topicListHash', () => {
  it('is SHA-256 of the sorted, de-duplicated keys, one per line with a trailing newline', () => {
    const want = createHash('sha256').update('a-topic\nb-topic\n').digest('hex');
    expect(topicListHash(['b-topic', 'a-topic', 'b-topic'])).toBe(want);
  });
});

describe('mergeStore', () => {
  it('merges a staging store and does not repeat a dead end', () => {
    const staging = mkdtempSync(join(tmpdir(), 'source-store-staging-'));
    try {
      upsertInstrument(staging, inst({ votes: [vote('concur')], provenance: prov('2026-10-10T00:00:00Z') }));
      upsertInstrument(root, inst());
      const d = { at: '2026-10-20T00:00:00Z', scope: 'state:wa', query_or_url: 'https://x.example/portal', result: 'blocked' as const, by: 't' };
      appendDeadEnd(root, d);
      appendDeadEnd(staging, { ...d, at: '2026-10-21T00:00:00Z' });
      appendDeadEnd(staging, { ...d, query_or_url: 'https://y.example/other' });
      const n = mergeStore(staging, root);
      expect(n).toEqual({ instruments: 1, people: 0, jurisdictions: 0, findings: 0, laws: 0, deadEnds: 1 });
      const saved = JSON.parse(readFileSync(storePaths(root).instrument('state:wa', 'WA-ESSB-5044-2021'), 'utf8'));
      expect(saved.votes.map((v: Vote) => v.motion).sort()).toEqual(['concur', 'final passage']);
      expect(validateStore(root)).toEqual([]);
      expect(readFileSync(storePaths(root).deadEnds, 'utf8').trim().split('\n')).toHaveLength(2);
    } finally {
      rmSync(staging, { recursive: true, force: true });
    }
  });
});

// ---------- findings (Stage 5) ----------

const ownWords = (over: Partial<Finding> = {}): Omit<Finding, 'id'> => ({
  kind: 'own-words', url: 'https://example.org/forum', date: '2026-09-01', date_precision: 'day',
  passage: 'Every voter should show a photo ID at the polls.', note: 'Supports photo ID at the polls.',
  subjects: ['voter ID at the polls'], topic_keys: ['voting-rights'], provenance: prov('2026-10-22T00:00:00Z'), ...over,
});
const withId = (f: Omit<Finding, 'id'>): Finding => ({ id: findingId(f), ...f } as Finding);
const findings = (over: Partial<PersonFindings> = {}): PersonFindings => ({
  politician_id: PID, findings: [withId(ownWords())], searches: [], ...over,
});
const search = (season: number, topic = 'voting-rights') => ({
  topic_key: topic, season, subjects: ['voter ID'], places: ['campaign site'], found: 1, at: '2026-10-22T00:00:00Z', by: 'collector',
});

describe('findings', () => {
  it('needs the exact passage for own words', () => {
    const { passage: _p, ...rest } = ownWords();
    expect(FindingSchema.safeParse({ id: 'x', ...rest }).success).toBe(false);
  });
  it('needs the act for a record', () => {
    const rec = ownWords({ kind: 'record', passage: undefined, instrument_id: 'IN-SB-483-2011' });
    expect(FindingSchema.safeParse({ id: 'x', ...rec }).success).toBe(false);
    expect(FindingSchema.safeParse({ id: 'x', ...rec, act: 'yea' }).success).toBe(true);
  });
  it('needs at least one subject in plain words', () => {
    expect(FindingSchema.safeParse({ id: 'x', ...ownWords({ subjects: [] }) }).success).toBe(false);
  });
  it('gives the same id to the same passage whatever the note or provenance', () => {
    expect(findingId(ownWords())).toBe(findingId(ownWords({ note: 'other', provenance: prov('2026-11-01T00:00:00Z') })));
    expect(findingId(ownWords())).not.toBe(findingId(ownWords({ passage: 'Something else entirely.' })));
    expect(findingId(ownWords())).toMatch(/^[0-9a-f]{64}$/);
  });
  it('tells apart two votes on one bill on the same day by their motion', () => {
    const rec = (motion: string) => ownWords({ kind: 'record', passage: undefined, instrument_id: 'IN-SB-483-2011', act: 'yea', motion });
    expect(findingId(rec('amendment 3'))).not.toBe(findingId(rec('final passage')));
  });
  it('keeps both topics and both gates when one vote is pre-filled for two topics', () => {
    const rec = (topic: string, gate: string) => {
      const f = ownWords({ kind: 'record', passage: undefined, instrument_id: 'IN-SB-483-2011', act: 'yea', motion: 'final passage',
        topic_keys: [topic], subjects: [topic === 'voting-rights' ? 'voter ID at the polls' : 'election administration'], gate_by_topic: { [topic]: gate } });
      return withId(f);
    };
    upsertFindings(root, findings({ findings: [rec('voting-rights', 'none')] }));
    upsertFindings(root, findings({ findings: [rec('elections-admin', 'multi-subject')] }));
    const saved = PersonFindingsSchema.parse(JSON.parse(readFileSync(storePaths(root).findings(PID), 'utf8')));
    expect(saved.findings).toHaveLength(1);
    expect(saved.findings[0].topic_keys.sort()).toEqual(['elections-admin', 'voting-rights']);
    expect(saved.findings[0].subjects.sort()).toEqual(['election administration', 'voter ID at the polls']);
    expect(saved.findings[0].gate_by_topic).toEqual({ 'voting-rights': 'none', 'elections-admin': 'multi-subject' });
  });
  it('keeps the pointer to our saved copy when a newer copy of the finding has none', () => {
    const f = findings().findings[0];
    const saved_copy = { path: `saved-pages/${'a'.repeat(64)}`, sha256: 'a'.repeat(64) };
    const old = { ...f, provenance: { ...f.provenance, fetched_at: '2026-01-01T00:00:00Z', saved_copy } };
    const newer = { ...f, provenance: { ...f.provenance, fetched_at: '2026-02-01T00:00:00Z' } };
    for (const pair of [[old, newer], [newer, old]]) {
      const p = mergeFindings(findings({ findings: [pair[0]] }) as PersonFindings, findings({ findings: [pair[1]] }) as PersonFindings).findings[0].provenance;
      expect(p.saved_copy).toEqual(saved_copy);
      expect(p.fetched_at).toBe('2026-02-01T00:00:00Z');
    }
  });

  it('keeps a known date when a newer copy of the same words has none', () => {
    const f = withId(ownWords({ date: '2024-05', date_precision: 'month' }));
    const g = { ...f, date: '', date_precision: 'unknown', provenance: { ...f.provenance, fetched_at: '2030-01-01T00:00:00.000Z' } };
    for (const pair of [[f, g], [g, f]]) {
      const merged = mergeFindings(findings({ findings: [pair[0]] }) as PersonFindings, findings({ findings: [pair[1]] }) as PersonFindings);
      expect(merged.findings[0]).toMatchObject({ date: '2024-05', date_precision: 'month' });
    }
  });
  it('needs a motion (the act named) for a record with no instrument id', () => {
    const rec = ownWords({ kind: 'record', passage: undefined, act: 'yea', local_record: true });
    expect(FindingSchema.safeParse({ id: 'x', ...rec }).success).toBe(false);
    expect(FindingSchema.safeParse({ id: 'x', ...rec, motion: 'Ordinance 2024-7, clinic buffer zone' }).success).toBe(true);
  });
  it('stores a finding once when upserted twice', () => {
    expect(upsertFindings(root, findings())).toBe('created');
    expect(upsertFindings(root, findings())).toBe('merged');
    const saved = PersonFindingsSchema.parse(JSON.parse(readFileSync(storePaths(root).findings(PID), 'utf8')));
    expect(saved.findings).toHaveLength(1);
  });
  it('keeps one entry per search and knows what was searched', () => {
    upsertFindings(root, findings({ searches: [search(3)] }));
    upsertFindings(root, findings({ searches: [search(3)] }));
    const saved = PersonFindingsSchema.parse(JSON.parse(readFileSync(storePaths(root).findings(PID), 'utf8')));
    expect(saved.searches).toHaveLength(1);
    expect(searchedFor(saved, 'voting-rights', 3)).toBe(true);
    expect(searchedFor(saved, 'voting-rights', 4)).toBe(false);
    expect(searchedFor(saved, 'abortion', 3)).toBe(false);
  });
  it('does not count an identity check as a search', () => {
    // The census identity step logs records whose subjects are only "roll calls" / "sponsor lists": it matched the
    // person to votes and never looked for their own words. 186 voting-rights people held only such a record and no
    // outcome on 2026-12-03 (15 still in scope), and `next` never listed them again.
    const id = (subjects: string[]) => ({ ...search(3), subjects });
    const pf = (searches: ReturnType<typeof search>[]) => PersonFindingsSchema.parse({ politician_id: PID, findings: [], searches });
    expect(searchedFor(pf([id(['roll calls', 'sponsor lists'])]), 'voting-rights', 3)).toBe(false);
    expect(searchedFor(pf([id(['roll calls'])]), 'voting-rights', 3)).toBe(false);
    expect(searchedFor(pf([id(['sponsor lists'])]), 'voting-rights', 3)).toBe(false);
    // a real search beside it still counts, and one topic subject among identity ones makes it a search
    expect(searchedFor(pf([id(['roll calls']), search(3)]), 'voting-rights', 3)).toBe(true);
    expect(searchedFor(pf([id(['roll calls', 'voter ID at the polls'])]), 'voting-rights', 3)).toBe(true);
  });
  it('is checked by validateStore', () => {
    mkdirSync(join(root, 'findings'), { recursive: true });
    writeFileSync(storePaths(root).findings(PID), JSON.stringify({ politician_id: PID, findings: [{ id: 'x' }], searches: [] }));
    expect(validateStore(root).map((p) => p.file)).toEqual([join('findings', `${PID}.json`)]);
  });
  it('is carried by mergeStore', () => {
    const staging = mkdtempSync(join(tmpdir(), 'source-store-staging-'));
    try {
      upsertFindings(staging, findings({ searches: [search(3)] }));
      expect(mergeStore(staging, root).findings).toBe(1);
      expect(validateStore(root)).toEqual([]);
    } finally {
      rmSync(staging, { recursive: true, force: true });
    }
  });
});

// ---------- law (cited statute wording) ----------

const SHA_A = 'a'.repeat(64);
const SHA_B = 'b'.repeat(64);
const lawVersion = (over: Record<string, unknown> = {}, proof: Record<string, unknown> = {}, saved: object | null = { path: 'saved/law/a.html', sha256: SHA_A }) => ({
  as_of: '2020-06-01', covers_until: '2020-12-31', text: 'Section text.',
  proof: { kind: 'edition', from: '2019-12-31', detail: 'Editions 2019 and 2021 match.', url: 'https://www.flsenate.gov/Laws/Statutes/2019/790.33', ...proof },
  url: 'https://www.flsenate.gov/Laws/Statutes/2019/790.33',
  provenance: { ...prov('2026-12-15T00:00:00Z'), ...(saved ? { saved_copy: saved } : {}) },
  ...over,
});
const law = (over: Partial<Law> | Record<string, unknown> = {}) => ({
  citation_key: 'fl:790.33', scope: 'state:fl', citation: 's. 790.33, F.S.',
  versions: [lawVersion()], cited_by: ['FL-H-6009-2020'], ...over,
});
const writeLaw = (r: string, l: any) => {
  const f = storePaths(r).law(l.scope, l.citation_key);
  mkdirSync(join(f, '..'), { recursive: true });
  writeFileSync(f, JSON.stringify(l));
};

describe('findings set aside', () => {
  const f = (over: Partial<Finding> = {}): Finding => {
    const b = { kind: 'own-words' as const, url: 'https://guide.example/1', date: '2026', date_precision: 'year' as const, passage: 'No new limits.', note: 'n', subjects: ['guns'], topic_keys: ['gun-policy'], provenance: prov('2026-11-01T00:00:00Z'), ...over };
    return { id: findingId(b), ...b };
  };
  const file = () => JSON.parse(readFileSync(storePaths(root).findings(PID), 'utf8')) as PersonFindings;
  const put = (x: Partial<PersonFindings>) => upsertFindings(root, { politician_id: PID, findings: [], searches: [], ...x });
  const aside = (x: Finding) => ({ finding: x, reason: 'not proven', at: '2026-12-24T21:00:00Z' });

  it('takes the finding out of use and leaves the others', () => {
    const other = f({ passage: 'Something else.' });
    put({ findings: [f(), other] });
    put({ set_aside: [aside(f())] });
    expect(file().findings.map((x) => x.id)).toEqual([other.id]);
    expect(file().set_aside).toHaveLength(1);
  });
  it('is not brought back by an old copy, even one fetched later by a tool', () => {
    put({ set_aside: [aside(f())] });
    put({ findings: [f({ provenance: prov('2027-01-01T00:00:00Z') })] });
    expect(file().findings).toEqual([]);
  });
  it('comes back when a person saved the page', () => {
    put({ set_aside: [aside(f())] });
    put({ findings: [f({ provenance: { ...prov('2027-01-01T00:00:00Z'), method: 'hand-saved' } })] });
    expect(file().findings).toHaveLength(1);
    expect(file().set_aside).toBeUndefined();
  });
  it('validate refuses a finding that is in use and set aside at once', () => {
    put({ set_aside: [aside(f())] });
    expect(validateStore(root)).toEqual([]);
    writeFileSync(storePaths(root).findings(PID), JSON.stringify({ ...file(), findings: [f()] }));
    expect(validateStore(root).map((x) => x.error).join()).toContain('set aside and in use at once');
  });
});

describe('law', () => {
  it('law: a valid file validates', () => {
    expect(LawSchema.safeParse(law()).success).toBe(true);
    writeLaw(root, law());
    expect(storePaths(root).law('state:fl', 'fl:790.33')).toMatch(/law\/state-fl\/fl-790\.33\.json$/);
    expect(validateStore(root)).toEqual([]);
  });
  it('law: a version without saved_copy is refused', () => {
    const bad = law({ versions: [lawVersion({}, {}, null)] });
    expect(LawSchema.safeParse(bad).success).toBe(false);
    writeLaw(root, bad);
    const problems = validateStore(root);
    expect(problems).toHaveLength(1);
    expect(problems[0].file).toMatch(/fl-790\.33\.json$/);
    expect(problems[0].error).toMatch(/saved_copy/);
  });
  it('law: an unknown proof kind is refused', () => {
    expect(LawSchema.safeParse(law({ versions: [lawVersion({}, { kind: 'summary' })] })).success).toBe(false);
  });
  it('law: text cap is 12,100 for edition and history, 60,100 for an act', () => {
    const big = 'x'.repeat(40_000);
    expect(LawSchema.safeParse(law({ versions: [lawVersion({ text: big })] })).success).toBe(false);
    expect(LawSchema.safeParse(law({ versions: [lawVersion({ text: 'x'.repeat(12_100) })] })).success).toBe(true);
    const { from: _f, ...hist } = lawVersion().proof as any;
    expect(LawSchema.safeParse(law({ versions: [lawVersion({ text: big, covers_until: undefined }, { kind: 'history', from: undefined })] })).success).toBe(false);
    expect(LawSchema.safeParse(law({ versions: [lawVersion({ text: big, covers_until: undefined }, { kind: 'act', from: '2020-03-01' })] })).success).toBe(true);
    expect(LawSchema.safeParse(law({ versions: [lawVersion({ text: 'x'.repeat(60_101) }, { kind: 'act', from: '2020-03-01' })] })).success).toBe(false);
  });
  it('law: proof.from is required for edition and act, absent for history', () => {
    expect(LawSchema.safeParse(law({ versions: [lawVersion({}, { from: undefined })] })).success).toBe(false);
    expect(LawSchema.safeParse(law({ versions: [lawVersion({}, { kind: 'act', from: undefined })] })).success).toBe(false);
    expect(LawSchema.safeParse(law({ versions: [lawVersion({}, { kind: 'history', from: '2019-12-31' })] })).success).toBe(false);
    expect(LawSchema.safeParse(law({ versions: [lawVersion({}, { kind: 'history', from: undefined })] })).success).toBe(true);
    expect(LawSchema.safeParse(law({ versions: [lawVersion({}, { from: '2019' })] })).success).toBe(false);
  });
  it('law: merge unions versions by (url, saved_copy.sha256) and cited_by as a set', () => {
    const staging = mkdtempSync(join(tmpdir(), 'source-store-staging-'));
    const staging2 = mkdtempSync(join(tmpdir(), 'source-store-staging-'));
    try {
      const v2 = lawVersion({ as_of: '2022-01-01', url: 'https://www.flsenate.gov/Laws/Statutes/2021/790.33' }, {}, { path: 'saved/law/b.html', sha256: SHA_B });
      writeLaw(staging, law({ cited_by: ['FL-H-6009-2020', 'FL-S-1-2020'] }));
      writeLaw(staging2, law({ versions: [lawVersion(), v2], cited_by: ['FL-S-1-2020', 'FL-H-7-2021'] }));
      expect(mergeStore(staging, root).laws).toBe(1);
      expect(mergeStore(staging2, root).laws).toBe(1);
      const saved = JSON.parse(readFileSync(storePaths(root).law('state:fl', 'fl:790.33'), 'utf8'));
      expect(saved.versions).toHaveLength(2);
      expect(saved.cited_by).toHaveLength(3);
      expect(validateStore(root)).toEqual([]);
    } finally {
      rmSync(staging, { recursive: true, force: true });
      rmSync(staging2, { recursive: true, force: true });
    }
  });
});

describe('a link on bills of two states (2026-12-27: a Pennsylvania text on 15 Virginia and Texas bills)', () => {
  const pa = 'https://www.palegis.us/legislation/bills/text/PDF/2023/0/HB0113/PN0089';
  it('refuses both bills', () => {
    upsertInstrument(root, inst({ id: 'PA-HB-113-2023', scope: 'state:pa', urls: [pa] }));
    upsertInstrument(root, inst({ id: 'VA-SB-44-2016', scope: 'state:va', urls: ['https://example.org/va', pa] }));
    const p = validateStore(root);
    expect(p).toHaveLength(2);
    expect(p.every((x) => x.error.includes('another state'))).toBe(true);
  });
  it('leaves two bills of one state with one act alone', () => {
    upsertInstrument(root, inst({ id: 'TN-HB-1093-2025', scope: 'state:tn', urls: [pa] }));
    upsertInstrument(root, inst({ id: 'TN-SB-1075-2025', scope: 'state:tn', urls: [pa] }));
    expect(validateStore(root)).toEqual([]);
  });
});
