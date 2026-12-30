import { describe, expect, it } from 'vitest';
import { NEEDS_STANDING_CHECK, SCRIPT_CODER, checkCode, type Stage5Code } from './stage5Code.js';
import type { CoderFinding } from './stage5CoderInputs.js';
import { billName, decideRecord, namedInRulings, officeWords, rulingsNameText, seededSample, sponsorGate, standingCheckDifferences, unitSections, wordsFor, type RuleBill, type RuleBillRow, type RuleInput } from './stage5RecordRule.js';
import type { PersonFindings } from './sourceStore.js';

let n = 0;
const vote = (bill: string, act: string, date: string, gate = 'none'): CoderFinding => ({
  id: `v${++n}`, kind: 'record', url: 'u', date, date_precision: 'day', instrument_id: bill, act: act as CoderFinding['act'], motion: 'Third Reading', gate,
  note: `XX House, Third Reading, ${date}: ${act} (tally 60–30); census gate: ${gate}.`,
});
const sponsor = (bill: string): CoderFinding => ({ id: `s${++n}`, kind: 'record', url: 'u', date: '2025', date_precision: 'year', instrument_id: bill, act: 'sponsor', note: `prime sponsor of ${bill} (list): t.` });
const table: Record<string, RuleBillRow> = {
  'XX-HB-2-2025': { rung: 2, deciding_words: 'shall not sell any assault weapon', why: 'Bans a type of firearm (rung 2).' },
  'XX-HB-3-2025': { rung: 3, deciding_words: 'a background check on every buyer', why: 'Checks every buyer.' },
  'XX-HB-33-2023': { rung: 3, deciding_words: 'a waiting period of ten days' },
  'XX-HB-4-2025': { rung: 4, deciding_words: 'may carry on public transit' },
  'XX-HB-44-2021': { rung: 4, deciding_words: 'may carry on public transit' },
  'XX-HB-5-2025': { rung: 5, deciding_words: 'no permit is required' },
  'XX-HB-9-2025': { rung: null, why: 'A dealer rule.' },
  'XX-HB-7-2025': { rung: null, why: 'As finally voted, a storage rule.', per_vote: { rungs: [3, null] } },
  'XX-HB-8-2025': { rung: 3, deciding_words: 'x', flag: 'Rung 3 or direction only?' },
  'US-HR-8-2021': { rung: 3, deciding_words: 'x' },
};
const bills: Record<string, RuleBill> = Object.fromEntries(Object.keys(table).map((k) => [k, { inStore: true, multi: false, tallies: [{ yes: 60, no: 30 }] }]));
const input = (findings: CoderFinding[], over: Partial<RuleInput> = {}): RuleInput => ({
  findings, plainIds: new Set(findings.map((f) => f.id)), table, bill: (id) => bills[id], sides: [[1, 2, 3], [4, 5]], billPrefix: 'XX-',
  office: 'State Representative', named: false, ...over,
});

const rungText = (r: number) => ({ 2: 'Ban a type of firearm or magazine.', 3: 'Add limits on buying a gun.', 4: 'Make carrying a gun easier.', 5: 'Repeal permit laws.' } as Record<number, string>)[r];
describe('decideRecord: what the script may decide', () => {
  it('seats at the furthest rung on one side', () => {
    const r = decideRecord(input([vote('XX-HB-3-2025', 'yea', '2025-03-01'), vote('XX-HB-2-2025', 'yea', '2025-04-01'), vote('XX-HB-4-2025', 'nay', '2025-05-01')]));
    expect(r.lanes).toEqual([]);
    expect(r.decision).toMatchObject({ outcome: 'seated', value: 2 });
    const hi = decideRecord(input([vote('XX-HB-4-2025', 'yea', '2025-03-01'), sponsor('XX-HB-5-2025')]));
    expect(hi.decision).toMatchObject({ outcome: 'seated', value: 5 });
  });
  it('quotes a bill text without the marks that show what it adds and strikes', () => {
    // Pennsylvania and Ohio (abortion, 2026-12-24): the reader text said "has not progressed beyond+} {+24 weeks".
    const marked = { ...table, 'XX-HB-3-2025': { ...table['XX-HB-3-2025'], deciding_words: 'has not progressed beyond+} {+24 weeks, [-or 20 weeks,-] after a scan' } };
    const r = decideRecord(input([vote('XX-HB-3-2025', 'yea', '2025-03-01')]));
    expect(wordsFor(r.decision!, marked, rungText)!.reasoning).toContain('The bill says "has not progressed beyond 24 weeks, after a scan".');
  });
  it('does not count a gated vote, a No, an abstention or a Yes on a no-rung bill', () => {
    const r = decideRecord(input([vote('XX-HB-2-2025', 'yea', '2025-04-01', 'near-unanimous'), vote('XX-HB-9-2025', 'yea', '2025-04-02'), vote('XX-HB-5-2025', 'abstain', '2025-04-03'), vote('XX-HB-3-2025', 'yea', '2025-03-01')]));
    expect(r.decision).toMatchObject({ outcome: 'seated', value: 3, gatedYes: 1 });
  });
  it('writes a No-votes-only blank when every counted No is on one side and nothing else counts', () => {
    const r = decideRecord(input([vote('XX-HB-4-2025', 'nay', '2025-05-01'), vote('XX-HB-5-2025', 'nay', '2025-05-02'), vote('XX-HB-2-2025', 'yea', '2025-04-01', 'multi-subject')]));
    expect(r.lanes).toEqual([]);
    expect(r.decision).toMatchObject({ outcome: 'doesnt-fit', naySide: 1 });
  });
});

describe('decideRecord: what it hands to Opus', () => {
  const lanes = (fs: CoderFinding[], over: Partial<RuleInput> = {}) => decideRecord(input(fs, over));
  it('Yes acts on both sides (the licence rule is a judgment)', () => {
    const r = lanes([sponsor('XX-HB-3-2025'), vote('XX-HB-4-2025', 'yea', '2021-05-01')]);
    expect(r.lanes).toEqual(['both-sides']);
    expect(r.decision).toBeUndefined();
  });
  it('a later No on a bill at the seat rung, but not an earlier one or one answered by a newer Yes', () => {
    expect(lanes([vote('XX-HB-44-2021', 'yea', '2021-05-01'), vote('XX-HB-4-2025', 'nay', '2025-05-01')]).lanes).toEqual(['later-no']);
    expect(lanes([vote('XX-HB-44-2021', 'nay', '2021-05-01'), vote('XX-HB-4-2025', 'yea', '2025-05-01')]).lanes).toEqual([]);
    expect(lanes([vote('XX-HB-3-2025', 'yea', '2025-03-01'), vote('XX-HB-4-2025', 'nay', '2025-05-01')]).lanes).toEqual([]);
  });
  it('votes that do not count, and nothing else, make a script blank (ruling 2026-11-18)', () => {
    // a gated Yes only: a blank, class gate, citing the vote
    const g = decideRecord(input([vote('XX-HB-2-2025', 'yea', '2025-04-01', 'near-unanimous')]));
    expect(g.lanes).toEqual([]);
    expect(g.decision).toMatchObject({ outcome: 'doesnt-fit' });
    expect(g.decision!.uncounted!.map((a) => a.bill)).toEqual(['XX-HB-2-2025']);
    const wg = wordsFor(g.decision!, table, rungText)!;
    expect(wg).toMatchObject({ blank_class: 'gate' });
    expect(wg.finding_ids).toHaveLength(1);
    expect(wg.reasoning).toContain('HB 2 (2025) is a near-unanimous or multi-subject bill, where a vote is not counted');
    expect(wg.tags).toBeUndefined();
    // a Yes on a no-rung bill (and a gated one beside it): class wording, with the table's reason
    const w = decideRecord(input([vote('XX-HB-9-2025', 'yea', '2025-04-02'), vote('XX-HB-2-2025', 'nay', '2025-04-01', 'multi-subject')]));
    expect(w.lanes).toEqual([]);
    const ww = wordsFor(w.decision!, table, rungText)!;
    expect(ww).toMatchObject({ blank_class: 'wording' });
    expect(ww.reasoning).toContain('the bill table gives HB 9 (2025) no position on the ladder');
    expect(ww.reasoning).toContain('On HB 9 (2025): A dealer rule.');
    expect(ww.open_note).toContain('None of these votes supports a position');
    // No votes on both sides still go to Opus; so does a record with no Yes or No vote at all
    expect(lanes([vote('XX-HB-4-2025', 'nay', '2025-05-01'), vote('XX-HB-3-2025', 'nay', '2025-05-02')]).lanes).toEqual(['blank-not-plain']);
    expect(lanes([vote('XX-HB-5-2025', 'abstain', '2025-04-03')]).lanes).toEqual(['blank-not-plain']);
    expect(lanes([vote('XX-HB-4-2025', 'nay', '2025-05-01'), vote('XX-HB-3-2025', 'nay', '2025-05-02'), vote('XX-HB-9-2025', 'yea', '2025-04-02')]).lanes).toEqual(['blank-not-plain']);
    // a counted No on one side is still the No-votes-only blank, and a counted Yes still seats
    expect(wordsFor(decideRecord(input([vote('XX-HB-4-2025', 'nay', '2025-05-01'), vote('XX-HB-9-2025', 'yea', '2025-04-02')])).decision!, table, rungText)!.blank_class).toBe('nay-only');
    expect(decideRecord(input([vote('XX-HB-3-2025', 'yea', '2025-03-01'), vote('XX-HB-9-2025', 'yea', '2025-04-02')])).decision).toMatchObject({ outcome: 'seated', value: 3 });
    // any other lane still wins
    expect(lanes([vote('XX-HB-9-2025', 'yea', '2025-04-02')], { named: true }).lanes).toEqual(['named-in-rulings']);
  });
  it('a sponsorship that supports no rung does not stop a plain blank (ruling 2026-11-16)', () => {
    // No votes on one side, plus a sponsorship of a no-rung bill: still a No-votes-only blank, and the sponsorship is said
    const r = decideRecord(input([sponsor('XX-HB-9-2025'), vote('XX-HB-4-2025', 'nay', '2025-05-01')]));
    expect(r.lanes).toEqual([]);
    expect(r.decision).toMatchObject({ outcome: 'doesnt-fit', naySide: 1 });
    expect(r.decision!.sponsored!.map((a) => a.bill)).toEqual(['XX-HB-9-2025']);
    const w = wordsFor(r.decision!, table, rungText)!;
    expect(w.blank_class).toBe('nay-only');
    expect(w.reasoning).toContain('Also sponsored HB 9 (2025): the bill table gives HB 9 (2025) no position on the ladder.');
    // sponsorships only: a blank of its own kind, citing the sponsorships, with the table's reason
    const only = decideRecord(input([sponsor('XX-HB-9-2025')]));
    expect(only.lanes).toEqual([]);
    expect(only.decision).toMatchObject({ outcome: 'doesnt-fit', sponsorOnly: true });
    const wo = wordsFor(only.decision!, table, rungText)!;
    expect(wo).toMatchObject({ blank_class: 'wording' });
    expect(wo.tags).toBeUndefined();
    expect(wo.finding_ids).toHaveLength(1);
    expect(wo.reasoning).toContain('Sponsored HB 9 (2025)');
    expect(wo.reasoning).toContain('On HB 9 (2025): A dealer rule.');
    expect(wo.open_note).toContain('None of these supports a position');
    // a sponsorship of a rung bill that is gated (near-unanimous) is said as gated
    const gatedBills = { ...bills, 'XX-HB-2-2025': { inStore: true, multi: false, tallies: [{ yes: 90, no: 1 }] } };
    const g = decideRecord(input([sponsor('XX-HB-2-2025')], { bill: (id) => gatedBills[id] }));
    expect(g.decision).toMatchObject({ outcome: 'doesnt-fit', sponsorOnly: true });
    expect(wordsFor(g.decision!, table, rungText)!.reasoning).toContain('HB 2 (2025) is a near-unanimous or multi-subject bill');
    // a usable sponsorship still seats; No votes on both sides beside a sponsorship still go to Opus
    expect(decideRecord(input([sponsor('XX-HB-5-2025'), sponsor('XX-HB-9-2025')])).decision).toMatchObject({ outcome: 'seated', value: 5 });
    expect(lanes([sponsor('XX-HB-9-2025'), vote('XX-HB-4-2025', 'nay', '2025-05-01'), vote('XX-HB-3-2025', 'nay', '2025-05-02')]).lanes).toEqual(['sponsor-no-rung']);
    // any other lane still wins
    expect(lanes([sponsor('XX-HB-9-2025')], { named: true }).lanes).toEqual(['named-in-rulings']);
  });
  it('a person the rulings name, a seat outside the legislature, a bill of another legislature', () => {
    const fs = [vote('XX-HB-2-2025', 'yea', '2025-04-01')];
    expect(lanes(fs, { named: true }).lanes).toEqual(['named-in-rulings']);
    expect(lanes(fs, { office: 'State Auditor' }).lanes).toEqual(['other-office']);
    expect(lanes(fs, { office: '' }).lanes).toEqual(['other-office']);
    expect(lanes([...fs, vote('US-HR-8-2021', 'yea', '2021-03-11')]).lanes).toEqual(['other-jurisdiction']);
  });
  it('a bill missing from the table or the store, and a bill with an open flag', () => {
    expect(lanes([vote('XX-HB-2-2025', 'yea', '2025-04-01'), vote('XX-HB-99-2025', 'nay', '2025-04-02')]).lanes).toEqual(['missing-bill']);
    expect(lanes([vote('XX-HB-2-2025', 'yea', '2025-04-01')], { bill: () => undefined }).lanes).toContain('missing-bill');
    expect(lanes([vote('XX-HB-2-2025', 'yea', '2025-04-01'), vote('XX-HB-8-2025', 'abstain', '2025-04-02')]).lanes).toEqual(['flagged-bill']);
  });
  it('a record whose note says more than the plain facts, or an act it does not read', () => {
    const fs = [vote('XX-HB-2-2025', 'yea', '2025-04-01'), vote('XX-HB-3-2025', 'yea', '2025-03-01')];
    expect(lanes(fs, { plainIds: new Set([fs[0].id]) }).lanes).toEqual(['note-says-more']);
    expect(lanes([fs[0], { ...vote('XX-HB-3-2025', 'yea', '2025-03-02'), act: 'other' as CoderFinding['act'] }]).lanes).toEqual(['note-says-more']);
  });
  it('a per-vote note only when one of its rungs would change the result', () => {
    // rung 3 or none beside a type ban: the seat is 2 either way, so the script decides
    expect(lanes([vote('XX-HB-2-2025', 'yea', '2025-04-01'), vote('XX-HB-7-2025', 'yea', '2025-03-01')]).lanes).toEqual([]);
    // alone, the same vote decides between a seat at 3 and a blank: Opus
    expect(lanes([vote('XX-HB-7-2025', 'yea', '2025-03-01'), vote('XX-HB-4-2025', 'nay', '2025-05-01')]).lanes).toEqual(['per-vote-note']);
    // beside a carry easing it could make the record two-sided: Opus
    expect(lanes([vote('XX-HB-4-2025', 'yea', '2025-04-01'), vote('XX-HB-7-2025', 'yea', '2025-03-01')]).lanes).toEqual(['per-vote-note']);
  });
  it('reads a vote at its own rung when the bill table gives one rung per vote (runner, 2026-11-19)', () => {
    // Kansas 2026-11-18: one bill, a House vote on a text with no rung and a Senate vote on the rung 4 text. With the
    // votes listed, the script reads each person's vote exactly; replay: 5 people released, 5 agree with Opus.
    const sen = (bill: string, act: string, date: string, tally = '25–15'): CoderFinding => ({ ...vote(bill, act, date), note: `XX Senate, Final Action, ${date}: ${act} (tally ${tally}); census gate: none.` });
    const row: RuleBillRow = { rung: 4, deciding_words: 'may carry on public transit', per_vote: { rungs: [4, null], votes: [
      { date: '2018-02-02', chamber: 'House', tally: '60-30', rung: null }, { date: '2018-03-15', chamber: 'Senate', rung: 4 }] } };
    const t = { ...table, 'XX-HB-6-2017': row };
    const run = (fs: CoderFinding[]) => decideRecord(input(fs, { table: t, bill: () => ({ inStore: true, multi: false, tallies: [{ yes: 60, no: 30 }] }) }));
    // the House member's Yes carries no rung: with a No on a carry bill it is a No-votes-only blank, by script
    const house = run([vote('XX-HB-6-2017', 'yea', '2018-02-02'), vote('XX-HB-5-2025', 'nay', '2025-05-01')]);
    expect(house.lanes).toEqual([]); expect(house.decision).toMatchObject({ outcome: 'doesnt-fit', naySide: 1 });
    // the senator's Yes is rung 4: a seat, by script
    const senate = run([sen('XX-HB-6-2017', 'yea', '2018-03-15')]);
    expect(senate.lanes).toEqual([]); expect(senate.decision).toMatchObject({ outcome: 'seated', value: 4 });
    // the control: the same two people with no `votes` list go to Opus, as before
    const bare = { ...t, 'XX-HB-6-2017': { ...row, per_vote: { rungs: [4, null] } } };
    expect(decideRecord(input([sen('XX-HB-6-2017', 'yea', '2018-03-15')], { table: bare, bill: () => ({ inStore: true, multi: false, tallies: [{ yes: 60, no: 30 }] }) })).lanes).toEqual(['per-vote-note']);
    // a vote that fits no entry (another date), a tally that does not fit, and a sponsorship are not read exactly
    expect(run([sen('XX-HB-6-2017', 'yea', '2018-03-16')]).lanes).toEqual(['per-vote-note']);
    expect(run([{ ...vote('XX-HB-6-2017', 'yea', '2018-02-02'), note: 'XX House, Third Reading, 2018-02-02: yea (tally 61–29); census gate: none.' }, vote('XX-HB-5-2025', 'nay', '2025-05-01')]).lanes).toEqual(['per-vote-note']);
    expect(run([sponsor('XX-HB-6-2017')]).lanes).toEqual(['per-vote-note']);
    // two entries one vote fits (same day, same chamber, no tally to tell them apart): not read exactly
    const twin = { ...t, 'XX-HB-6-2017': { ...row, per_vote: { rungs: [4, null], votes: [{ date: '2018-03-15', chamber: 'Senate' as const, rung: 4 }, { date: '2018-03-15', chamber: 'Senate' as const, rung: null }] } } };
    expect(decideRecord(input([sen('XX-HB-6-2017', 'yea', '2018-03-15')], { table: twin, bill: () => ({ inStore: true, multi: false, tallies: [{ yes: 60, no: 30 }] }) })).lanes).toEqual(['per-vote-note']);
    // both chambers vote on one day, on different texts (Kansas HB 2278, 2017-06-01): the chamber tells them apart
    const sameDay = { ...t, 'XX-HB-6-2017': { ...row, per_vote: { rungs: [4, null], votes: [{ date: '2018-03-15', chamber: 'House' as const, rung: null }, { date: '2018-03-15', chamber: 'Senate' as const, rung: 4 }] } } };
    const sd = decideRecord(input([sen('XX-HB-6-2017', 'yea', '2018-03-15')], { table: sameDay, bill: () => ({ inStore: true, multi: false, tallies: [{ yes: 60, no: 30 }] }) }));
    expect(sd.lanes).toEqual([]); expect(sd.decision).toMatchObject({ outcome: 'seated', value: 4 });
    // a vote read at a rung that is not the row's needs its own deciding words: Opus
    const other = { ...t, 'XX-HB-6-2017': { ...row, per_vote: { rungs: [4, 5], votes: [{ date: '2018-03-15', chamber: 'Senate' as const, rung: 5 }] } } };
    expect(decideRecord(input([sen('XX-HB-6-2017', 'yea', '2018-03-15')], { table: other, bill: () => ({ inStore: true, multi: false, tallies: [{ yes: 60, no: 30 }] }) })).lanes).toEqual(['per-vote-note']);
  });
  it('a later Yes at an unproved rung on the other side holds the seat for a reader', () => {
    // Abortion, Tennessee (2026-12-24): a 2017 Yes (a ban after viability) seated one member at rung 2, although that member
    // voted in 2019 for a heartbeat ban whose text as voted was not proved (`rung: null`). The blind reader left a blank.
    const row: RuleBillRow = { rung: 4, deciding_words: 'may carry on public transit', per_vote: { rungs: [4, null], votes: [{ date: '2019-03-07', chamber: 'House', rung: null }] } };
    const t = { ...table, 'XX-HB-6-2017': row, 'XX-HB-8-2017': { rung: 2, deciding_words: 'a permit is needed' } };
    const run = (fs: CoderFinding[]) => decideRecord(input(fs, { table: t, bill: () => ({ inStore: true, multi: false, tallies: [{ yes: 60, no: 30 }] }) }));
    expect(run([vote('XX-HB-8-2017', 'yea', '2017-05-03'), vote('XX-HB-6-2017', 'yea', '2019-03-07')]).lanes).toEqual(['per-vote-note']);
    // controls: a No on that bill, and a seat on the bill's own side, are still the script's
    expect(run([vote('XX-HB-8-2017', 'yea', '2017-05-03'), vote('XX-HB-6-2017', 'nay', '2019-03-07')]).lanes).toEqual([]);
    expect(run([vote('XX-HB-5-2025', 'yea', '2025-05-01'), vote('XX-HB-6-2017', 'yea', '2019-03-07')]).decision).toMatchObject({ outcome: 'seated' });
  });
  it('a blank with No votes on both sides of the ladder', () => {
    expect(lanes([vote('XX-HB-3-2025', 'nay', '2025-04-01'), vote('XX-HB-4-2025', 'nay', '2025-04-02')]).lanes).toEqual(['blank-not-plain']);
    // until 2026-11-18 a lone gated Yes, or a lone No on a no-rung bill, came here too; the script now writes that blank
    expect(lanes([vote('XX-HB-9-2025', 'nay', '2025-04-01')]).decision).toMatchObject({ outcome: 'doesnt-fit' });
  });
});

describe('sponsorGate', () => {
  it('gates a sponsorship only when every floor vote is near-unanimous, or the bill is multi-subject', () => {
    expect(sponsorGate({ inStore: true, multi: false, tallies: [{ yes: 99, no: 0 }, { yes: 39, no: 0 }] })).toBe('near-unanimous');
    expect(sponsorGate({ inStore: true, multi: false, tallies: [{ yes: 99, no: 0 }, { yes: 29, no: 10 }] })).toBe('none');
    expect(sponsorGate({ inStore: true, multi: false, tallies: [] })).toBe('none');
    expect(sponsorGate({ inStore: true, multi: true, tallies: [] })).toBe('multi-subject');
  });
  it('keeps a gated sponsorship from making a record two-sided', () => {
    const gated = { ...bills, 'XX-HB-4-2025': { inStore: true, multi: false, tallies: [{ yes: 38, no: 0 }] } };
    const r = decideRecord(input([vote('XX-HB-2-2025', 'yea', '2025-04-01'), sponsor('XX-HB-4-2025')], { bill: (id) => gated[id] }));
    expect(r.decision).toMatchObject({ outcome: 'seated', value: 2, gatedYes: 1 });
  });
});

describe('wordsFor', () => {
  it('quotes the deciding words, names bills as voters would, and cites the deciding act', () => {
    const fs = [vote('XX-HB-2-2025', 'yea', '2025-04-01'), vote('XX-HB-3-2025', 'yea', '2025-03-01')];
    const w = wordsFor(decideRecord(input(fs)).decision!, table, rungText)!;
    expect(w.reasoning).toContain('Voted Yes on HB 2 (2025) on 2025-04-01 (60–30). The bill says "shall not sell any assault weapon".');
    expect(w.reasoning).toContain('"Ban a type of firearm or magazine"');
    expect(w.reasoning).toContain('HB 3 (2025)');
    expect(w.reasoning).not.toMatch(/XX-HB/);
    expect(w.finding_ids).toEqual([fs[0].id]);
    expect(wordsFor(decideRecord(input(fs)).decision!, table, rungText, false)!.reasoning).not.toContain('Bans a type of firearm (rung 2).');
  });
  it('writes a placement in plain words, with none of our working words (library books, 2026-12-23)', () => {
    const gatedBills = { ...bills, 'XX-HB-33-2023': { inStore: true, multi: true, tallies: [{ yes: 60, no: 30 }] } };
    const fs = [vote('XX-HB-2-2025', 'yea', '2025-04-01'), vote('XX-HB-3-2025', 'yea', '2025-03-01'), vote('XX-HB-4-2025', 'nay', '2025-05-01'), sponsor('XX-HB-33-2023')];
    const d = decideRecord(input(fs, { bill: (id) => gatedBills[id] })).decision!;
    expect(d).toMatchObject({ outcome: 'seated', gatedYes: 1 }); expect(d.nays).toHaveLength(1); expect(d.sameSide).toHaveLength(1);
    const text = wordsFor(d, table, rungText)!.reasoning;
    expect(officeWords(text)).toBeNull();
    expect(text).toContain('That matches "Ban a type of firearm or magazine".');
    expect(text).not.toContain('(rung 2)');
    expect(wordsFor(decideRecord(input([vote('XX-HB-3-2025', 'yea', '2025-03-01')])).decision!, table, rungText)!.reasoning).toContain('Checks every buyer.');
  });
  it('says "Co-sponsored" for a co-sponsor, and "Sponsored" for a lead sponsor or a list that names no lead', () => {
    const text = (note: string) => wordsFor(decideRecord(input([{ ...sponsor('XX-HB-2-2025'), note }])).decision!, table, rungText)!.reasoning;
    expect(text('co sponsor of XX-HB-2-2025 (list): t.')).toMatch(/^Co-sponsored HB 2/);
    expect(text('prime sponsor of XX-HB-2-2025 (list): t.')).toMatch(/^Sponsored HB 2/);
    expect(text('co sponsor of XX-HB-2-2025 (list; it does not name a lead sponsor): t.')).toMatch(/^Sponsored HB 2/);
  });
  it('officeWords reads our words, not a quotation or an ordinary use', () => {
    expect(officeWords('Rung 1 holds even though a review is required.')).toBe('Rung');
    expect(officeWords('It is the furthest counted act in the record.')).toBe('counted act');
    expect(officeWords('The bill says "a ladder with one rung".')).toBeNull();
    expect(officeWords('The votes were counted by hand.')).toBeNull();
  });
  it('writes the blank from the rung text, with the class and side a coder gives', () => {
    const w = wordsFor(decideRecord(input([vote('XX-HB-4-2025', 'nay', '2025-05-01')])).decision!, table, rungText)!;
    expect(w).toMatchObject({ blank_class: 'nay-only', tags: ['direction-only'], shows_side: true });
    expect(w.open_note).toContain('Voted No on HB 4 (2025)');
  });
  it('gives nothing when the deciding bill cannot be named or has no deciding words', () => {
    const odd = { ...table, 'XX-HB-16-SP1-2020': { rung: 5, deciding_words: 'x y' }, 'XX-HB-33-2023': { rung: 3 } };
    const b = (id: string) => bills[id] ?? { inStore: true, multi: false, tallies: [] };
    expect(wordsFor(decideRecord(input([vote('XX-HB-16-SP1-2020', 'yea', '2020-09-01')], { table: odd, bill: b })).decision!, odd, rungText)).toBeUndefined();
    expect(wordsFor(decideRecord(input([vote('XX-HB-33-2023', 'yea', '2023-09-01')], { table: odd, bill: b })).decision!, odd, rungText)).toBeUndefined();
    expect(billName('XX-HB-16-SP1-2020')).toBeUndefined();
    expect(billName('CO-SB25-003-2025')).toBe('SB 3 (2025)');
    // A special session is named, or HB 7 of the regular session reads as the same bill. No number: S1 only says
    // "special", and Texas's HB 7 is of the second special session (2026-12-24).
    expect(billName('TX-HB-7-S1-2025')).toBe('HB 7 (2025, special session)');
    expect(billName('TX-HB-7-HSUB-2025')).toBeUndefined();
  });
});

describe('billName — federal ids as Congress prints them (2026-12-02)', () => {
  // The first federal record-script run wrote "HR 1674" and "HJRES 44". The stance gate read neither as a bill
  // (273 record-no-instrument in gun-policy federal-06-finish) and the ingest check read "HJRES 44" as a bare
  // "HJRES". A state id keeps its spelling.
  it.each([
    ['US-HR-1674-2025', 'H.R. 1674 (2025)'],
    ['US-S-65-2025', 'S. 65 (2025)'],
    // Two House bills were stored with the dots of "H.R." as dashes; 19 people went to Opus for them (abortion, 2026-12-23).
    ['US-H-R-26-2023', 'H.R. 26 (2023)'],
    ['US-HJRES-44-2023', 'H.J.Res. 44 (2023)'],
    ['US-SJRES-20-2023', 'S.J.Res. 20 (2023)'],
    ['CA-AB-1127-2025', 'AB 1127 (2025)'],
  ])('%s -> %s', (id, want) => expect(billName(id)).toBe(want));
});

describe('the standing check', () => {
  const s = (o: string, v?: number) => ({ outcome: o, value: v });
  const scripts: Record<string, ReturnType<typeof s>> = { a: s('seated', 5), b: s('seated', 2), c: s('doesnt-fit') };
  it('passes only when every check person has a blind Opus code with the same outcome and rung', () => {
    const opus: Record<string, { outcome: string; value?: number; coded_by?: string }> = { a: s('seated', 5), b: s('seated', 2), c: s('doesnt-fit') };
    expect(standingCheckDifferences(['a', 'b', 'c'], (p) => scripts[p], (p) => opus[p])).toEqual([]);
    expect(standingCheckDifferences(['a', 'b'], (p) => scripts[p], (p) => ({ ...opus, b: s('seated', 3) })[p])).toEqual(['b: script seated 2 | Opus seated 3']);
    expect(standingCheckDifferences(['c'], (p) => scripts[p], () => s('seated', 3))).toHaveLength(1);
    expect(standingCheckDifferences(['a'], (p) => scripts[p], () => undefined)).toEqual(['a: no Opus code yet']);
    expect(standingCheckDifferences(['a'], (p) => scripts[p], () => ({ ...s('seated', 5), coded_by: SCRIPT_CODER }))[0]).toContain('not a blind Opus code');
  });
  it('draws the same sample for the same seed, half from the preferred seats', () => {
    const ids = Array.from({ length: 40 }, (_, i) => `p${i}`);
    const prefer = new Set(ids.slice(0, 20));
    const a = seededSample(ids, 10, 'xx-rec', prefer);
    expect(a).toEqual(seededSample([...ids].reverse(), 10, 'xx-rec', prefer));
    expect(a).toHaveLength(10);
    expect(a.filter((p) => prefer.has(p)).length).toBeGreaterThanOrEqual(5);
    expect(seededSample(ids, 10, 'other', prefer)).not.toEqual(a);
    expect(seededSample(ids.slice(0, 3), 10, 'x')).toHaveLength(3);
  });
  it('checkCode refuses a script-made code until it carries the check, and never a coder\'s', () => {
    const pid = '11111111-1111-4111-8111-111111111111';
    const pf: PersonFindings = { politician_id: pid, searches: [], findings: [{ id: 'f'.repeat(64), kind: 'record', url: 'u', date: '2025-04-01', date_precision: 'day', instrument_id: 'XX-HB-2-2025', act: 'yea', note: 'n', subjects: [], topic_keys: ['t'], provenance: { fetched_by: 'x', fetched_at: '2026-11-01T00:00:00Z', method: 'api' } }] } as PersonFindings;
    const code = { politician_id: pid, topic_key: 't', season: 3, season_id: 's', revision_id: 'r', outcome: 'seated', value: 2, reasoning: 'x', tags: [], finding_ids: ['f'.repeat(64)], evidence_basis: 'record', codebook: '0.6', coded_by: SCRIPT_CODER, coded_at: 'now' } as Stage5Code;
    expect(checkCode(code, pf)).toEqual([NEEDS_STANDING_CHECK]);
    expect(checkCode({ ...code, script_check: 'standing check passed 2026-11-13: 10 of 10' }, pf)).toEqual([]);
    expect(checkCode({ ...code, coded_by: 'stage5-coder' }, pf)).toEqual([]);
  });
});

describe('rulings helpers', () => {
  const md = '## Standing {all}\n- Ann Able is an example.\n## California notes {state:ca}\n- Both-sides: James C. Ramos voted Yes.\n## Missouri notes {state:mo}\n- Young people.\n## Two {state:in, ca}\n- Valencia.\n';
  it('reads only the unit\'s own sections', () => {
    const ca = unitSections(md, 'state:ca');
    expect(ca).toContain('Ramos');
    expect(ca).toContain('Valencia');
    expect(ca).not.toContain('Ann Able');
    expect(ca).not.toContain('Young people');
  });
  it('finds a person by full name or whole surname', () => {
    const ca = unitSections(md, 'state:ca');
    expect(namedInRulings('James C. Ramos', ca)).toBe(true);
    expect(namedInRulings('Avelino Valencia', ca)).toBe(true);
    expect(namedInRulings('Ana Ram', ca)).toBe(false);
    expect(namedInRulings('Bob Both', ca)).toBe(false);
  });
  it('a namesake\'s name does not name the person (Ohio 2026-11-16)', () => {
    const j = '- J: two-sided: Cecil Thomas (XX-HB-2-2025) and Joseph A. Miller, III (XX-HB-3-2025).';
    const thomases = ['Cecil Thomas', 'Jim Thomas', 'David Thomas'];
    expect(namedInRulings('Cecil Thomas', j, thomases)).toBe(true);
    expect(namedInRulings('Jim Thomas', j, thomases)).toBe(false);
    expect(namedInRulings('Jim Thomas', j)).toBe(true);                       // no roster to tell them apart: held, as before
    expect(namedInRulings('Kevin D. Miller', j, ['Joseph A. Miller, III', 'Kevin D. Miller'])).toBe(false);
    expect(namedInRulings('Joseph A. Miller, III', j, ['Joseph A. Miller, III', 'Kevin D. Miller'])).toBe(true);
    // a bare surname, or a surname after any other word, names everyone who carries it
    expect(namedInRulings('Jim Thomas', '- K: Thomas voted on the earlier text.', thomases)).toBe(true);
    expect(namedInRulings('Jim Thomas', `${j}\n- K: Rep. Thomas of the 9th.`, thomases)).toBe(true);
  });
  it('drops a bill ruling\'s People list once the bill table carries the ruling, and nothing else', () => {
    const t: Record<string, RuleBillRow> = { 'XX-HB-2-2025': { rung: 2 }, 'XX-HB-3-2025': { rung: 3 }, 'XX-HB-9-2025': { rung: 4, flag: 'ask the runner' } };
    const text = (line: string) => rulingsNameText(line, t, 'XX-');
    // every bill named is in the table and answered: the list goes
    const settled = '- Q1: XX-HB-2-2025 and XX-HB-3-2025 are rung 3. People: Ann Able, Bob Both.';
    expect(namedInRulings('Ann Able', text(settled))).toBe(false);
    expect(text(settled)).toContain('XX-HB-2-2025');
    // a person named in the ruling itself stays named
    const about = '- Two-sided: Ann Able (XX-HB-2-2025) keeps a rung 2 sponsorship. People: Bob Both.';
    expect(namedInRulings('Ann Able', text(about))).toBe(true);
    expect(namedInRulings('Bob Both', text(about))).toBe(false);
    // Utah, 2026-11-15: a stop-1 answer names the sponsor in a bracket, or in a "Sponsors:" sentence. Those go too.
    const ut = '- Q1: a ban is rung 3: XX-HB-2-2025 (sponsor Ann Able) and XX-HB-3-2025 (sponsors Bob Both, Cy Coe). Sponsors: Dee J. Dow, Eve Eck.';
    for (const n of ['Ann Able', 'Bob Both', 'Cy Coe', 'Dee J. Dow', 'Eve Eck']) expect(namedInRulings(n, text(ut))).toBe(false);
    expect(text(ut)).toContain('XX-HB-3-2025');
    // …but not beside a flagged bill, not when the bracket holds the bill, and not when the name is the subject
    expect(namedInRulings('Ann Able', text('- Q3: XX-HB-9-2025 (sponsor Ann Able) is rung 4.'))).toBe(true);
    expect(namedInRulings('Ann Able', text('- Q7: Ann Able voted on the earlier text of XX-HB-2-2025 (rung 3 then).'))).toBe(true);
    expect(namedInRulings('Ann Able', text('- Stubs: the stub bills stay unread (Ann Able).'))).toBe(true);
    expect(namedInRulings('Ann Able', text('- Q8: the earlier text counts as rung 3 (Ann Able on XX-HB-2-2025).'))).toBe(true);
    // a bill the table lacks, a bill still flagged, and a list with no bill before it: the list stays
    expect(namedInRulings('Ann Able', text('- Q2: XX-HB-2-2025 and XX-HB-77-2025 are rung 3. People: Ann Able.'))).toBe(true);
    expect(namedInRulings('Ann Able', text('- Q3: XX-HB-9-2025 is rung 4. People: Ann Able.'))).toBe(true);
    expect(namedInRulings('Ann Able', text('- Q4: read these records with care. People: Ann Able.'))).toBe(true);
    // another state's bill, cited as the precedent, is not this table's to hold
    expect(namedInRulings('Ann Able', text('- Q5: XX-HB-3-2025 is rung 3, as YY-HB-8-2024. People: Ann Able.'))).toBe(false);
    expect(namedInRulings('Ann Able', text('- Q6: as YY-HB-8-2024, such bills are rung 3. People: Ann Able.'))).toBe(true);
    // each line is judged on its own
    expect(namedInRulings('Ann Able', text(`${settled}\n- Q4: read these records with care. People: Ann Able.`))).toBe(true);
  });
});
