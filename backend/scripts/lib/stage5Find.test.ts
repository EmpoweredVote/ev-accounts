import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { importFindFile, lostRecords, nextBatch, noteOnlyQuotes, parseUnit, reporterWords } from './stage5Find.js';
import { findingId, upsertFindings } from './sourceStore.js';
import type { RosterRow } from './stage5Roster.js';

const id = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
const row = (n: number, over: Partial<RosterRow> = {}): RosterRow => ({
  politician_id: id(n), full_name: `Person ${n}`, office_id: `o${n}`, level: 'state', state: 'IN',
  scope: 'sitting', leaving: 'no', race_ids: [], ...over,
});
const prov = { fetched_by: 't', fetched_at: '2026-10-22T00:00:00Z', method: 'webfetch' as const };

let store: string;
beforeEach(() => { store = mkdtempSync(join(tmpdir(), 'stage5-find-')); });
afterEach(() => { rmSync(store, { recursive: true, force: true }); });

const searched = (n: number, topic = 'voting-rights', season = 3) => upsertFindings(store, {
  politician_id: id(n), findings: [],
  searches: [{ topic_key: topic, season, subjects: ['voter ID'], places: ['site'], found: 0, at: '2026-10-22T00:00:00Z', by: 't' }],
});
const prefilled = (n: number) => {
  const f = { kind: 'record' as const, url: 'https://x.example/b', date: '2011-04-12', date_precision: 'day' as const, instrument_id: 'IN-SB-483-2011',
    act: 'yea' as const, motion: 'final passage', note: 'n', subjects: ['voter ID at the polls'], topic_keys: ['voting-rights'], provenance: prov };
  upsertFindings(store, { politician_id: id(n), findings: [{ id: findingId(f), ...f }], searches: [] });
};

describe('nextBatch', () => {
  it('skips a person already searched for this topic and season, and keeps one searched for another', () => {
    searched(1);
    searched(2, 'abortion');
    searched(3, 'voting-rights', 2);
    const b = nextBatch([row(1), row(2), row(3)], store, 'voting-rights', 3, { level: 'state', state: 'IN' }, 10);
    expect(b.map((r) => r.politician_id)).toEqual([id(2), id(3)]);
  });

  it('counts only findings on this topic as on file', () => {
    const f = { kind: 'record' as const, url: 'https://x.example/b', date: '2011-04-12', date_precision: 'day' as const, instrument_id: 'IN-SB-483-2011',
      act: 'yea' as const, motion: 'final passage', note: 'n', subjects: ['abortion'], topic_keys: ['abortion'], provenance: prov };
    upsertFindings(store, { politician_id: id(2), findings: [{ id: findingId(f), ...f }], searches: [] });
    prefilled(3);
    const b = nextBatch([row(1), row(2), row(3)], store, 'voting-rights', 3, { level: 'state', state: 'IN' }, 10);
    expect(b.map((r) => r.politician_id)).toEqual([id(3), id(1), id(2)]);
  });

  it('puts people with pre-filled findings first', () => {
    prefilled(3);
    const b = nextBatch([row(1), row(2), row(3)], store, 'voting-rights', 3, { level: 'state', state: 'IN' }, 10);
    expect(b[0].politician_id).toBe(id(3));
  });

  it('leaves out officials who are leaving, and people outside the unit', () => {
    const b = nextBatch(
      [row(1, { leaving: 'yes' }), row(2, { state: 'NC' }), row(3, { level: 'federal' }), row(4)],
      store, 'voting-rights', 3, { level: 'state', state: 'IN' }, 10,
    );
    expect(b.map((r) => r.politician_id)).toEqual([id(4)]);
  });

  it('takes the federal unit across states, and stops at the batch size', () => {
    const b = nextBatch([row(1, { level: 'federal', state: 'IN' }), row(2, { level: 'federal', state: 'NC' }), row(3, { level: 'federal' })],
      store, 'voting-rights', 3, { level: 'federal' }, 2);
    expect(b).toHaveLength(2);
  });
});

describe('parseUnit', () => {
  it('reads federal, state:xx and local:xx', () => {
    expect(parseUnit('federal')).toEqual({ level: 'federal' });
    expect(parseUnit('state:in')).toEqual({ level: 'state', state: 'IN' });
    expect(parseUnit('local:nc')).toEqual({ level: 'local', state: 'NC' });
    expect(() => parseUnit('state')).toThrow(/unit/);
  });
});

describe('importFindFile', () => {
  const file = (over: Record<string, unknown> = {}) => ({
    politician_id: id(1),
    searched: { subjects: ['voter ID at the polls'], places: ['campaign site', 'On the Record'] },
    findings: [{
      kind: 'own-words', url: 'https://x.example/forum', date: '2026-09-01', date_precision: 'day',
      passage: 'Every voter should show ID.', note: 'Backs ID at the polls.', subjects: ['voter ID at the polls'],
    }],
    ...over,
  });

  it('writes one search entry and the findings with ids and provenance', () => {
    const pf = importFindFile(file(), 'voting-rights', 3, { by: 'collector-7', at: '2026-10-22T01:00:00Z' });
    expect(pf.searches).toEqual([expect.objectContaining({ topic_key: 'voting-rights', season: 3, found: 1, by: 'collector-7' })]);
    expect(pf.findings[0]).toMatchObject({ topic_keys: ['voting-rights'], provenance: { fetched_by: 'collector-7', method: 'webfetch' } });
    expect(pf.findings[0].id).toMatch(/^[0-9a-f]{64}$/);
  });

  it('still writes a search entry when nothing was found', () => {
    const pf = importFindFile(file({ findings: [] }), 'voting-rights', 3, { by: 'c', at: '2026-10-22T01:00:00Z' });
    expect(pf.findings).toEqual([]);
    expect(pf.searches[0].found).toBe(0);
  });

  it('refuses a finding with no subjects, naming the person', () => {
    const bad = file({ findings: [{ ...file().findings[0], subjects: [] }] });
    expect(() => importFindFile(bad, 'voting-rights', 3, { by: 'c', at: 'x' })).toThrow(new RegExp(id(1)));
  });

  it('files a status key as the status place the brief asks for, and still refuses any other extra key', () => {
    // South Dakota and Mississippi, 2026-11: six files refused for a root `status` key, each fixed by hand
    const pf = importFindFile(file({ status: 'lost the 2026-06-02 primary' }), 'voting-rights', 3, { by: 'c', at: '2026-10-22T01:00:00Z' });
    expect(pf.searches[0].places[0]).toBe('status: lost the 2026-06-02 primary');
    expect(pf.searches[0].places.length).toBe(file().searched.places.length + 1);
    // written with its own prefix, it is not doubled; when places already carry a status, the key adds nothing
    expect(importFindFile(file({ status: 'status: resigned 2026-08-31' }), 'voting-rights', 3, { by: 'c', at: '2026-10-22T01:00:00Z' }).searches[0].places[0]).toBe('status: resigned 2026-08-31');
    const has = file({ status: 'died 2026-06-08', searched: { ...file().searched, places: ['status: died 2026-06-08', ...file().searched.places] } });
    expect(importFindFile(has, 'voting-rights', 3, { by: 'c', at: '2026-10-22T01:00:00Z' }).searches[0].places.filter((p) => p.startsWith('status:'))).toHaveLength(1);
    // it is our own text: a party name in it is refused like any place
    expect(() => importFindFile(file({ status: 'lost the Republican primary' }), 'voting-rights', 3, { by: 'c', at: 'x' })).toThrow(/party/);
    expect(() => importFindFile(file({ value: 3 }), 'voting-rights', 3, { by: 'c', at: 'x' })).toThrow();
    expect(() => importFindFile(file({ status: '' }), 'voting-rights', 3, { by: 'c', at: 'x' })).toThrow();
    // Kansas, 2026-11-18: the key written inside `searched` is the same thing, and any other key there is still refused
    const inside = importFindFile(file({ searched: { ...file().searched, status: 'not a 2026 candidate' } }), 'voting-rights', 3, { by: 'c', at: '2026-10-22T01:00:00Z' });
    expect(inside.searches[0].places[0]).toBe('status: not a 2026 candidate');
    expect(JSON.stringify(inside.searches[0])).not.toMatch(/"status"/);
    expect(() => importFindFile(file({ searched: { ...file().searched, state: 'x' } }), 'voting-rights', 3, { by: 'c', at: 'x' })).toThrow();
    expect(() => importFindFile(file({ searched: { ...file().searched, status: 'lost the Democratic primary' } }), 'voting-rights', 3, { by: 'c', at: 'x' })).toThrow(/party/);
  });

  it('refuses a file whose id is not its file name, or not on the roster', () => {
    const onRoster = new Set([id(1)]);
    expect(() => importFindFile(file(), 'voting-rights', 3, { by: 'c', at: 'x' }, { fileId: id(2), onRoster })).toThrow(/file name/);
    expect(() => importFindFile(file({ politician_id: id(5) }), 'voting-rights', 3, { by: 'c', at: 'x' }, { fileId: id(5), onRoster })).toThrow(/roster/);
    expect(importFindFile(file(), 'voting-rights', 3, { by: 'c', at: 'x' }, { fileId: id(1), onRoster }).politician_id).toBe(id(1));
  });

  it('refuses a party name in our own words (notes, subjects, places), but not in a verbatim passage', () => {
    const inNote = file({ findings: [{ ...file().findings[0], note: 'A Republican statement on ID.' }] });
    expect(() => importFindFile(inNote, 'voting-rights', 3, { by: 'c', at: 'x' })).toThrow(/party/);
    const inPlaces = file({ searched: { subjects: ['voter ID'], places: ['Ballotpedia (Libertarian candidate)'] } });
    expect(() => importFindFile(inPlaces, 'voting-rights', 3, { by: 'c', at: 'x' })).toThrow(/party/);
    const inUrl = file({ searched: { subjects: ['voter ID'], places: ['blocked: https://x.example/news/files-lawsuit-against-gop-chairman'] } });
    expect(importFindFile(inUrl, 'voting-rights', 3, { by: 'c', at: 'x' }).searches).toHaveLength(1);
    const inPassage = file({ findings: [{ ...file().findings[0], passage: 'Democrats and Republicans should both back ID.' }] });
    expect(importFindFile(inPassage, 'voting-rights', 3, { by: 'c', at: 'x' }).findings).toHaveLength(1);
  });

  it('refuses a file that carries a rung or value (the searcher does not code)', () => {
    const bad = file({ findings: [{ ...file().findings[0], value: 4 }] });
    expect(() => importFindFile(bad, 'voting-rights', 3, { by: 'c', at: 'x' })).toThrow(/value/);
  });

  it('refuses a finding whose page is OnTheIssues or Wikipedia, also as an archived copy (finding aids, never sources)', () => {
    // 2020-election, 2026-12-23: such pages for three officials reached the store and had to be taken out before a write
    const on = (url: string) => file({ findings: [{ ...file().findings[0], url }] });
    for (const url of ['https://www.ontheissues.org/Governor/X.htm', 'https://en.wikipedia.org/wiki/X',
      'https://web.archive.org/web/2023/https://en.wikipedia.org/wiki/X']) {
      expect(() => importFindFile(on(url), 'voting-rights', 3, { by: 'c', at: 'x' }), url).toThrow(/finding aid/);
    }
    // a page that only mentions the name in its path is a normal page, and `places` may name the site as a lead
    expect(importFindFile(on('https://x.example/news/wikipedia.org-edits'), 'voting-rights', 3, { by: 'c', at: 'x' }).findings).toHaveLength(1);
    const lead = file({ searched: { subjects: ['voter ID'], places: ['lead only: https://www.ontheissues.org/X.htm'] } });
    expect(importFindFile(lead, 'voting-rights', 3, { by: 'c', at: 'x' }).findings).toHaveLength(1);
  });
});

describe('noteOnlyQuotes', () => {
  const f = (passage: string | undefined, note: string, kind: 'own-words' | 'record' = 'own-words') => ({ kind, passage, note });

  it('lists a quotation that stands in a note and in no passage of the person', () => {
    const deciding = 'the vote was honest and it is over';
    expect(noteOnlyQuotes([f('We should move on.', `Also said: "${deciding}".`)])).toEqual([deciding]);
    expect(noteOnlyQuotes([f('We should move on.', `Also said: \u201c${deciding}\u201d.`)])).toEqual([deciding]);
  });

  it('is silent when any passage holds the words, whatever the marks and spacing', () => {
    expect(noteOnlyQuotes([f('We should move on.', 'Also said: "the vote was honest, and it is over".'),
      f('I think the vote was honest and  it is over.', 'n')])).toEqual([]);
  });

  it('leaves out short phrases, titles on a record, and repeats', () => {
    expect(noteOnlyQuotes([f('p', 'Called it "a done deal".')])).toEqual([]);
    expect(noteOnlyQuotes([f(undefined, 'Titled "An act about the counting of ballots".', 'record')])).toEqual([]);
    expect(noteOnlyQuotes([f('p', '"the vote was honest and over"'), f('q', '"the vote was honest and over"')])).toHaveLength(1);
  });
});

describe('reporterWords', () => {
  const f = (passage: string | undefined, kind: 'own-words' | 'record' = 'own-words') => ({ kind, passage, note: 'n' });
  const long = 'The senator, who has represented the coastal district for a decade, said the plan had drawn wide anger. "We must act now."';

  it('lists a passage with a dozen words outside its quotation marks beside a said', () => {
    expect(reporterWords([f(long)])).toHaveLength(1);
    expect(reporterWords([f(long.replace(/"([^"]*)"/, '\u201c$1\u201d'))])).toHaveLength(1);
  });

  it('is silent on a short tag, on words with no quotation marks, on a first-person said, and on a record', () => {
    expect(reporterWords([f('"We must act now," the senator said. "It is late."')])).toEqual([]);
    expect(reporterWords([f('I said last year that this plan would fail the people of our coastal district, and it did.')])).toEqual([]);
    expect(reporterWords([f('As I said at the hearing last week in front of all of you, the "gun show loophole" is real and must close.')])).toEqual([]);
    expect(reporterWords([f(long, 'record')])).toEqual([]);
  });
});

describe('lostRecords', () => {
  const vote = (note: string, over: object = {}) => {
    const f = { kind: 'record' as const, url: 'https://x.example/journal.pdf', date: '2011-03-07', date_precision: 'day' as const,
      act: 'yea' as const, motion: 'House passed 3rd reading', note, subjects: ['x'], topic_keys: ['abortion'], provenance: prov, ...over };
    return { id: findingId(f), ...f };
  };
  it('names two bills of one day in one journal, in one file or against the store', () => {
    const [a, b] = [vote('UT House, HB171 of 2011: yea'), vote('UT House, H.B. 353 of 2011: yea')];
    expect(a.id).toBe(b.id);
    expect(lostRecords([a, b], [])).toHaveLength(1);
    expect(lostRecords([b], [a])).toHaveLength(1);
  });
  it('is silent when the motion names the bill, and when the same act is filed again for another topic', () => {
    const a = vote('UT House, HB171 of 2011: yea', { motion: 'HB171, House passed 3rd reading' });
    const b = vote('UT House, HB353 of 2011: yea', { motion: 'HB353, House passed 3rd reading' });
    expect(lostRecords([a, b], [])).toEqual([]);
    expect(lostRecords([a], [{ ...a, note: 'H.B. 171 (2011), another wording', topic_keys: ['gun-policy'] }])).toEqual([]);
  });
});
