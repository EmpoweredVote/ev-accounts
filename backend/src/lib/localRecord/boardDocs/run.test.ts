// The BoardDocs run end to end over MCCSC fixtures (downloaded 2026-12-12), with the recording store, and one tamper
// control per gate. Every tamper changes one line of a real file, asserts the change is in the text it hands the
// reader, and asserts which gate fired, so a control cannot pass by firing the wrong gate.
//
// Tampers work on text lines: a file is rebuilt as one <p> per line (asHtml), which parses exactly as the original
// (first test), and then one line is changed.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { NameFile, TermSpan } from '../names.js';
import { recordingStore } from '../monroeCounty/recordingStore.js';
import { checkVote } from './check.js';
import { htmlLines } from './html.js';
import { parseBoardMinutes } from './minutes.js';
import { boardDocsWrites, encodeBundle, minutesUrl, runBoardDocs, type BoardDocsCityConfig, type BoardDocsDeps, type MeetingBundle } from './run.js';

const fx = (f: string) => readFileSync(new URL(`./__fixtures__/${f}`, import.meta.url), 'utf8');
const SITE = 'in/mccsc';
const CID = 'AAL89X1D4770';

// names.json as the stand-in run reads it: a member with no politicianId stands in as "standin-<key>".
const file = JSON.parse(readFileSync(new URL('../../../../data/local-record/mccsc-in/names.json', import.meta.url), 'utf8')) as {
  city: string;
  members: { key: string; politicianId: string | null; variants: string[]; termStart: string; termEnd: string | null }[];
};
const id = (k: string) => `standin-${k}`;
const names: NameFile = { city: file.city, members: file.members.map((m) => ({ politicianId: id(m.key), onboardId: null, variants: m.variants })) };
const terms: TermSpan[] = file.members.map((m) => ({ politicianId: id(m.key), start: m.termStart, end: m.termEnd }));

const MEETINGS: Record<string, string> = {
  '2025-03-25': 'DE9TD576D036', '2025-04-02': 'DF7PXQ66C7BC', '2026-01-06': 'DNKRDC6D78DE', '2026-03-24': 'DRNHXX4AB1C9',
  '2026-07-28': 'DVCL2X5482CB', '2026-10-27': 'DXRN5A5E3947', '2026-11-17': 'DZAQGU6948D8',
};
const byId = Object.fromEntries(Object.entries(MEETINGS).map(([d, i]) => [i, d]));

const asHtml = (lines: string[]) =>
  lines.map((l) => `<p>${l.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`).join('\n');
const linesOf = (date: string) => htmlLines(fx(`minutes-${date}.html`));

function deps(over: { minutes?: Record<string, string | null>; fail?: string } = {}): BoardDocsDeps {
  return {
    fetchMeetings: async () => fx('meetings.json'),
    fetchMinutes: async (_s, _c, mid) => {
      const d = byId[mid];
      if (over.fail === d) throw new Error('HTTP 500');
      if (over.minutes && d in over.minutes) return over.minutes[d];
      return d === '2026-11-17' ? null : fx(`minutes-${d}.html`);
    },
    fetchAgenda: async (_s, _c, mid) => fx(`agenda-${byId[mid]}.html`),
    names,
    terms,
  };
}

const CITY: BoardDocsCityConfig = {
  scope: file.city, slug: 'mccsc-in', site: SITE, committeeId: CID, fromDate: '2025-01-01', idPrefix: 'mccsc', holdFrom: '2027-01-01',
};
const NOW = new Date('2026-12-12T12:00:00Z');

function bundle(date: string, minutesHtml = fx(`minutes-${date}.html`)): MeetingBundle {
  return { kind: 'boarddocs-meeting', site: SITE, meetingId: MEETINGS[date], date, name: 'Regular Meeting', minutesHtml, agendaHtml: fx(`agenda-${date}.html`) };
}

describe('the rebuilt file the tampers use', () => {
  it('parses exactly as the original', () => {
    for (const d of ['2026-10-27', '2026-07-28', '2026-03-24']) {
      const a = parseBoardMinutes(fx(`minutes-${d}.html`));
      const b = parseBoardMinutes(asHtml(a.lines));
      expect(b, d).toEqual(a);
    }
  });
});

describe('runBoardDocs over the fixtures', () => {
  it('reads each meeting as hand-counted, and refuses what it must', async () => {
    const store = recordingStore();
    const r = await runBoardDocs(store, CITY, 'run-1', NOW, deps());
    const by = Object.fromEntries(r.meetings.map((m) => [m.date, m]));
    // The list holds 8 dated meetings plus an Executive Session (2026-12-08, not read) and an empty {}; 2026-12-15 is after NOW.
    expect(Object.keys(by).sort()).toEqual(Object.keys(MEETINGS).sort());

    // 2026-10-27: 8 votes x 7 members (hand count, minutes.test.ts).
    expect(by['2026-10-27']).toMatchObject({ status: 'read', rollCalls: 8, confirmed: 8, votes: 56, exceptions: [] });
    // 2026-07-28: 7 votes, 5 present + 2 printed absent = 7 rows each. Vote 3 prints "Members present: Erin Cooperman"
    // as a name; vote 7's abstainer differs from the agenda's (Jester in the minutes, Pirani in the agenda).
    expect(by['2026-07-28']).toMatchObject({ rollCalls: 7, confirmed: 5, votes: 35 });
    expect(by['2026-07-28'].exceptions.sort()).toEqual(['tally_mismatch (agenda_disagrees)', 'tally_mismatch (agenda_disagrees)', 'unknown_name'].sort());
    // 2026-03-24: 11 votes; the split part with no result line is refused; the prose vote is reported.
    expect(by['2026-03-24']).toMatchObject({ rollCalls: 11, confirmed: 10 });
    expect(by['2026-03-24'].exceptions.sort()).toEqual(['unparsed_roll_call (no_result)', 'unparsed_roll_call (unparsed)']);
    // 2025-03-25: 7 votes x 6 members (Shurr's seat empty); the agenda's item 6.05 vote is not in the minutes.
    expect(by['2025-03-25']).toMatchObject({ rollCalls: 7, confirmed: 7, votes: 42, exceptions: ['inventory_disagrees (agenda_vote_not_in_minutes)'] });
    // 2025-04-02 holds the minutes of 2025-04-10: nothing is read from it.
    expect(by['2025-04-02']).toMatchObject({ status: 'blocked', confirmed: 0, exceptions: ['unparsed_roll_call (other_date)'] });
    expect(by['2026-01-06']).toMatchObject({ status: 'read', rollCalls: 7, confirmed: 7 });
    expect(by['2026-11-17']).toMatchObject({ status: 'not_posted', exceptions: [] });

    // What is written for one vote: ids, the agenda title when the agenda block matches, the absent members.
    const w = store.rollCalls.get('mccsc-2026-07-28-DVCL2X5482CB-vote-04')!.rollCall;
    expect(w.bill).toMatchObject({ externalId: 'mccsc:DVCL2X5482CB:vote-04', number: '2026-07-28 item 6.02', year: '2026' });
    expect(w.tally).toEqual({ yes: 4, no: 0, abstain: 1 });
    expect(w.votes.map((v) => `${v.politicianId}:${v.position}`).sort()).toEqual([
      'standin-cooperman:present', 'standin-grimes:yea', 'standin-hennessey:yea', 'standin-iruoje:absent', 'standin-jester:yea',
      'standin-pirani:yea', 'standin-wyatt:absent',
    ]);
    // "Aja Jeser" resolves through its listed variant.
    expect(store.rollCalls.get('mccsc-2026-10-27-DXRN5A5E3947-vote-03')!.rollCall.votes.find((v) => v.nameAsPrinted === 'Aja Jeser')?.politicianId).toBe('standin-jester');
  });

  it('a second run over the same store writes nothing new, and its control re-read agrees', async () => {
    const store = recordingStore();
    await runBoardDocs(store, CITY, 'run-1', NOW, deps());
    const before = store.writes.length;
    const r2 = await runBoardDocs(store, CITY, 'run-2', NOW, deps());
    expect(r2.controlFailed).toBeNull();
    expect(r2.exceptions).toEqual({});
    expect(store.writes.slice(before).filter((w) => w.kind !== 'exception' || w.isNew)).toEqual([]);
  });

  it('holds meetings from holdFrom', async () => {
    const r = await runBoardDocs(recordingStore(), { ...CITY, holdFrom: '2026-10-01' }, 'run-1', NOW, deps());
    expect(r.meetings.find((m) => m.date === '2026-10-27')).toMatchObject({ status: 'held', confirmed: 0 });
  });

  it('records a failed download and goes on', async () => {
    const r = await runBoardDocs(recordingStore(), CITY, 'run-1', NOW, deps({ fail: '2026-10-27' }));
    expect(r.meetings.find((m) => m.date === '2026-10-27')).toMatchObject({ status: 'error', exceptions: ['unparsed_roll_call (download_failed)'] });
    expect(r.meetings.find((m) => m.date === '2026-01-06')?.confirmed).toBe(7);
  });
});

describe('tamper controls', () => {
  /** The 2026-10-27 file with one line replaced; asserts the old line is there and the new one went in. */
  function tampered(find: RegExp, replace: (line: string) => string | null, date = '2026-10-27') {
    const lines = linesOf(date);
    const i = lines.findIndex((l) => find.test(l));
    expect(i, `tamper target ${find}`).toBeGreaterThanOrEqual(0);
    const next = replace(lines[i]);
    const out = next === null ? [...lines.slice(0, i), ...lines.slice(i + 1)] : [...lines.slice(0, i), next, ...lines.slice(i + 1)];
    expect(out, 'the tamper changed the text').not.toEqual(lines);
    return asHtml(out);
  }
  const ctx = (date: string) => ({ date, names, terms });
  const causesOf = (html: string, vote: number, date = '2026-10-27') => {
    const m = parseBoardMinutes(html);
    const r = checkVote(m.groups[vote], m.present!, m.absent, ctx(date));
    return r.ok ? [] : r.problems.map((p) => p.cause);
  };
  const FIRST_YEA = /^Yea: Erin Cooperman, Ross Grimes/;

  it('base case: every vote of the untampered file passes every gate', () => {
    const html = asHtml(linesOf('2026-10-27'));
    for (let v = 0; v < 8; v++) expect(causesOf(html, v), `vote ${v + 1}`).toEqual([]);
  });

  it('a member missing from the present line -> member_count_mismatch', () => {
    const html = tampered(/^Members present:/, (l) => l.replace('Ross Grimes, ', ''));
    expect(causesOf(html, 0)).toEqual(['member_count_mismatch']);
  });

  it('a seated member neither voting nor printed absent -> roster_mismatch', () => {
    let html = tampered(/^Members present:/, (l) => l.replace('Ross Grimes, ', ''));
    const lines = htmlLines(html);
    const i = lines.findIndex((l) => FIRST_YEA.test(l));
    lines[i] = lines[i].replace('Ross Grimes, ', '');
    html = asHtml(lines);
    expect(causesOf(html, 0)).toEqual(['roster_mismatch']);
  });

  it('a printed name no variant matches -> unknown_name', () => {
    expect(causesOf(tampered(FIRST_YEA, (l) => l.replace('Ross Grimes', 'Ross Grimez')), 0)).toEqual(['unknown_name']);
  });

  it('a member printed twice -> duplicate_member', () => {
    expect(causesOf(tampered(FIRST_YEA, (l) => `${l}, Ross Grimes`), 0)).toEqual(['duplicate_member']);
  });

  it('a member not seated on the date -> not_seated (Jester before her oath, 2025-03-25)', () => {
    const html = tampered(/^Yea: /, (l) => `${l}, Aja Jester`, '2025-03-25');
    expect(causesOf(html, 0, '2025-03-25')).toEqual(['not_seated']);
  });

  it('no result line -> no_result', () => {
    expect(causesOf(tampered(/^Final Resolution: Motion Carries$/, () => null), 0)).toEqual(['no_result']);
  });

  it('"Carries" with no more Yeas than Nays -> outcome_conflict', () => {
    expect(causesOf(tampered(FIRST_YEA, (l) => l.replace(/^Yea:/, 'Nay:')), 0)).toEqual(['outcome_conflict']);
  });

  it('the minutes and the agenda disagree on a position -> agenda_disagrees, and the vote is not written', () => {
    // Donations (vote 2): Wyatt abstains in the minutes only; the agenda block 4.01 prints all 7 Yea.
    const lines = linesOf('2026-10-27');
    const i = lines.findIndex((l, k) => k > lines.findIndex((x) => /^Donations were approved/.test(x)) && /^Yea:/.test(l));
    lines.splice(i, 1, lines[i].replace(' and Dr. Erin Wyatt', ''), 'Abstain: Dr. Erin Wyatt');
    const r = boardDocsWrites(bundle('2026-10-27', asHtml(lines)), 'mccsc', names, terms);
    expect(r.problems.map((p) => `${p.at} ${p.cause}`)).toEqual(['vote 02 agenda_disagrees']);
    expect(r.writes.map((w) => w.externalVoteId)).not.toContain('mccsc-2026-10-27-DXRN5A5E3947-vote-02');
    expect(r.writes).toHaveLength(7);
  });

  it('the header prints another date -> the whole meeting is refused (other_date)', () => {
    const r = boardDocsWrites(bundle('2026-10-27', tampered(/October 27/, (l) => l.replace('October 27', 'October 28'))), 'mccsc', names, terms);
    expect(r.problems.map((p) => p.cause)).toEqual(['other_date']);
    expect(r.writes).toEqual([]);
  });

  it('two attendance lines that disagree -> the whole meeting is refused (no_attendance)', () => {
    const html = tampered(/^Members absent:/, (l) => l.replace('Tiana Iruoje and ', ''), '2026-07-28');
    const r = boardDocsWrites(bundle('2026-07-28', html), 'mccsc', names, terms);
    expect(r.problems.map((p) => p.cause)).toEqual(['no_attendance']);
    expect(r.writes).toEqual([]);
  });

  it('a stored vote the saved copy no longer gives -> the control fails and nothing is written', async () => {
    const store = recordingStore();
    await runBoardDocs(store, CITY, 'run-1', NOW, deps());
    for (const r of store.rollCalls.values()) r.rollCall.votes[0] = { ...r.rollCall.votes[0], position: 'nay' };
    const before = store.writes.length;
    const r2 = await runBoardDocs(store, CITY, 'run-2', NOW, deps());
    expect(r2.controlFailed?.subject).toMatch(/^control /);
    expect(store.writes.slice(before)).toEqual([]);
  });

  it('a known meeting whose minutes change -> file_changed, blocked, nothing written', async () => {
    const store = recordingStore();
    await runBoardDocs(store, CITY, 'run-1', NOW, deps());
    const changed = tampered(/^Donations were approved/, (l) => `${l} (corrected)`);
    const r2 = await runBoardDocs(store, CITY, 'run-2', NOW, deps({ minutes: { '2026-10-27': changed } }));
    expect(r2.meetings.find((m) => m.date === '2026-10-27')).toMatchObject({ status: 'blocked', exceptions: ['file_changed'] });
    expect(r2.rollCallsConfirmed).toBe(0);
  });
});

describe('the saved copy', () => {
  it('is keyed by the minutes request and round-trips', async () => {
    const store = recordingStore();
    await runBoardDocs(store, CITY, 'run-1', NOW, deps(), { only: ['2026-10-27'] });
    expect(store.documents.map((d) => d.url)).toEqual([minutesUrl(SITE, 'DXRN5A5E3947')]);
    expect(new TextDecoder().decode(store.documents[0].bytes)).toBe(new TextDecoder().decode(encodeBundle(bundle('2026-10-27'))));
  });
});
