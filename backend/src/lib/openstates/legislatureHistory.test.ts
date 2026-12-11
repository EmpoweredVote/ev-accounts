import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  acceptLabel, committeeNotFloor, nameOverridesStateSha256, parseSettled, planLegislatureSession, readSupplementAndLabels, sha256File,
  type HolderVote, type LabelRow, type LabelsFile, type LegislaturePlanInput, type Supplement,
} from './legislatureHistory.js';
import { writeLegislatureVotes } from './billHistoryWrite.js';

const label = (l: Partial<LabelRow> & { label: string; person_id: string | null }): LabelRow => ({
  chamber: 'H', person_name: l.person_id, kind: 'roster', seated: true, roster_agrees: true, override_key: `MA:190th:H:${l.label}`, votes: 1, shared_person: [], ...l,
});

/** Three members; the supplement holds two roll calls on H 1: #1 (the holder has it) and #2 (the holder lacks it). */
function input(over: Partial<LegislaturePlanInput> = {}): LegislaturePlanInput {
  const supplement: Supplement = {
    state: 'MA', session: '190th', source: 'test', fetched_at: '2026-12-05',
    bills: {
      'H 1': [
        { url: 'https://x/1.pdf', date: '2018-05-01', motion: 'm', question: 'On passage', chamber: 'H', yea: 2, nay: 1, absent: 0, passed: 1, groups: { Yea: ['Ames', 'Burr'], Nay: ['Cole'], 'Absent or not voting': [] } },
        { url: 'https://x/2.pdf', date: '2018-06-01', motion: 'm', question: 'On passage', chamber: 'H', yea: 1, nay: 2, absent: 0, passed: 0, groups: { Yea: ['Ames'], Nay: ['Burr', 'Cole'], 'Absent or not voting': [] } },
      ],
    },
  };
  const labels: LabelsFile = {
    state: 'MA', session: '190th', supplement_sha256: 'x', name_overrides_sha256: 'y', extract: 'e',
    labels: [label({ label: 'Ames', person_id: 'os-a' }), label({ label: 'Burr', person_id: 'os-b' }), label({ label: 'Cole', person_id: 'os-c' })],
  };
  const people = new Map([
    ['os-a', { trusted: ['pol-a'], untrusted: [] }], ['os-b', { trusted: ['pol-b'], untrusted: [] }], ['os-c', { trusted: ['pol-c'], untrusted: [] }],
  ]);
  const hv = (pid: string, position: string): HolderVote => ({ politicianId: pid, externalVoteId: 'legiscan-9', position, voteDate: '2018-05-01', yeaCount: 2, nayCount: 1, voteQuestion: 'House: passage', billNumber: 'H1', chamber: 'lower' });
  return {
    source: 'ma-legislature', supplement, labels, people,
    holderBills: [{ externalId: 'legiscan-77', number: 'H1', rowId: 'bill-row-1' }],
    holderVotes: [hv('pol-a', 'yea'), hv('pol-b', 'yea'), hv('pol-c', 'nay')],
    settled: [],
    ...over,
  };
}

describe('acceptLabel (accepted kinds, Chris 2026-12-05)', () => {
  it('accepts an override, a seated roster link and a seated dump link', () => {
    expect(acceptLabel(label({ label: 'Mr. Speaker', person_id: 'p', kind: 'override', seated: null }))).toEqual({ ok: true, how: 'override' });
    expect(acceptLabel(label({ label: 'A', person_id: 'p', kind: 'roster' }))).toEqual({ ok: true, how: 'roster' });
    expect(acceptLabel(label({ label: 'A', person_id: 'p', kind: 'dump_link' }))).toEqual({ ok: true, how: 'dump_link' });
  });
  it('refuses a roster link no membership seats in the chamber, and any label sharing its person', () => {
    expect(acceptLabel(label({ label: 'A', person_id: 'p', seated: false }))).toEqual({ ok: false, reason: 'not_seated' });
    expect(acceptLabel(label({ label: 'A', person_id: 'p', seated: null }))).toEqual({ ok: false, reason: 'not_seated' });
    expect(acceptLabel(label({ label: 'Moran', person_id: 'p', shared_person: ['Moran M.'] }))).toEqual({ ok: false, reason: 'shared_person' });
    expect(acceptLabel(label({ label: 'X', person_id: 'p', kind: 'override', shared_person: ['Y'] }))).toEqual({ ok: false, reason: 'shared_person' });
  });
  it('a bridge passes only when seated AND the roster agrees (Chris 2026-12-06); ms_rule and full_name never', () => {
    const bridge = label({ label: 'Acton, C.K.', person_id: 'p', kind: 'bridge' });
    expect(acceptLabel(bridge)).toEqual({ ok: true, how: 'bridge_roster_agree' });
    expect(acceptLabel(bridge, { strictKinds: true })).toEqual({ ok: false, reason: 'kind_bridge' });
    expect(acceptLabel({ ...bridge, roster_agrees: false })).toEqual({ ok: false, reason: 'kind_bridge' });
    expect(acceptLabel({ ...bridge, roster_agrees: null })).toEqual({ ok: false, reason: 'kind_bridge' });
    expect(acceptLabel({ ...bridge, seated: null })).toEqual({ ok: false, reason: 'kind_bridge' });
    expect(acceptLabel({ ...bridge, seated: false })).toEqual({ ok: false, reason: 'kind_bridge' });
    expect(acceptLabel(label({ label: 'A', person_id: 'p', kind: 'ms_rule' }))).toEqual({ ok: false, reason: 'kind_ms_rule' });
    expect(acceptLabel(label({ label: 'A', person_id: 'p', kind: 'full_name' }))).toEqual({ ok: false, reason: 'kind_full_name' });
    expect(acceptLabel(label({ label: 'A', person_id: null, kind: null }))).toEqual({ ok: false, reason: 'no_link' });
  });
});

describe('planLegislatureSession: pairing, gate and fill', () => {
  it('compares the roll call the holder has and fills only the one it lacks, on the holder bill', () => {
    const p = planLegislatureSession(input());
    expect(p.pairing.paired).toBe(1);
    expect(p.gate).toMatchObject({ ok: true, compared: 3, findings: [] });
    expect(p.fill.rollCalls).toBe(1);
    expect(p.fill.votes.map((v) => [v.politicianId, v.position, v.externalVoteId, v.billRowId])).toEqual([
      ['pol-a', 'yea', 'ma-legislature:https://x/2.pdf', 'bill-row-1'],
      ['pol-b', 'nay', 'ma-legislature:https://x/2.pdf', 'bill-row-1'],
      ['pol-c', 'nay', 'ma-legislature:https://x/2.pdf', 'bill-row-1'],
    ]);
    expect(p.fill.votes[0]).toMatchObject({ result: 'failed', yeaCount: 1, nayCount: 2, voteDate: '2018-06-01' });
  });

  it('CONTROL: a member who votes differently stops the gate, and names that member', () => {
    const i = input();
    i.holderVotes[1] = { ...i.holderVotes[1], position: 'nay' };
    i.holderVotes[2] = { ...i.holderVotes[2], position: 'yea' }; // a swap: the tally is unchanged
    const p = planLegislatureSession(i);
    expect(p.gate.ok).toBe(false);
    expect(p.gate.findings.map((f) => [f.kind, f.politicianId, f.supplementValue, f.holderValue, f.status])).toEqual([
      ['member', 'pol-b', 'yea', 'nay', 'open'], ['member', 'pol-c', 'nay', 'yea', 'open'],
    ]);
  });

  it('a settled row whose official value is the supplement\'s lets the gate pass; the holder\'s value keeps it stopped', () => {
    const i = input();
    i.holderVotes[2] = { ...i.holderVotes[2], position: 'not_voting', yeaCount: 2, nayCount: 1 };
    const row = (official: string) => `state\tsession\troll_call\tpolitician_id\tkind\tsupplement_value\tholder_value\tofficial_value\tofficial_url\tread_on\tnote\n`
      + `MA\t190th\thttps://x/1.pdf\t00000000-0000-0000-0000-00000000000c\tmember\tnay\tdid_not_vote\t${official}\thttps://x/1.pdf\t2026-12-06\tread by hand\n`;
    const pc = '00000000-0000-0000-0000-00000000000c';
    i.people.set('os-c', { trusted: [pc], untrusted: [] });
    i.holderVotes[2] = { ...i.holderVotes[2], politicianId: pc };
    expect(planLegislatureSession(i).gate.ok).toBe(false);
    expect(planLegislatureSession({ ...i, settled: parseSettled(row('nay')) }).gate).toMatchObject({ ok: true, findings: [{ status: 'settled' }] });
    expect(planLegislatureSession({ ...i, settled: parseSettled(row('did_not_vote')) }).gate).toMatchObject({ ok: false, findings: [{ status: 'reader_wrong' }] });
  });

  it('a settled row the run does not use stops the gate (stale)', () => {
    const settled = parseSettled('state\tsession\troll_call\tpolitician_id\tkind\tsupplement_value\tholder_value\tofficial_value\tofficial_url\tread_on\tnote\n'
      + 'MA\t190th\thttps://x/9.pdf\t00000000-0000-0000-0000-00000000000c\tmember\tnay\tyea\tnay\thttps://x/9.pdf\t2026-12-06\t-\n');
    expect(planLegislatureSession(input({ settled })).gate).toMatchObject({ ok: false, settledUnused: [{ rollCall: 'https://x/9.pdf' }] });
  });

  it('a member the holder knows but lacks on a paired roll call is a presence finding; one it never names is only counted', () => {
    const i = input();
    i.holderVotes = i.holderVotes.filter((v) => v.politicianId !== 'pol-c');
    let p = planLegislatureSession(i);
    expect(p.gate).toMatchObject({ ok: true, uncheckablePresence: 1, compared: 2 });
    i.holderVotes.push({ ...i.holderVotes[0], externalVoteId: 'legiscan-10', politicianId: 'pol-c', voteDate: '2018-01-01', yeaCount: 9, nayCount: 9 });
    p = planLegislatureSession(i);
    expect(p.gate.findings.map((f) => [f.kind, f.politicianId, f.holderValue])).toEqual([['presence', 'pol-c', 'missing']]);
  });

  it('a pair found only by "totals differ" stops the gate', () => {
    const i = input();
    i.holderVotes = i.holderVotes.map((v) => ({ ...v, yeaCount: 3 }));
    expect(planLegislatureSession(i).gate.findings.map((f) => f.kind)).toEqual(['totals_differ']);
  });

  it('a pair-only roll call (AK: a motion to adjourn the holder files under a bill) pairs and is compared, and is never filled', () => {
    const i = input();
    // Paired: the holder's legiscan-9 is that roll call; it clears the near check for the fill #2 beside it.
    i.supplement.bills['H 1'][0].pairOnly = true;
    let p = planLegislatureSession(i);
    expect(p.pairing.paired).toBe(1);
    expect(p.gate).toMatchObject({ ok: true, compared: 3 });
    expect(p.fill.rollCalls).toBe(1);
    // Unpaired: counted, not filled (without the flag it would be filled).
    const j = input();
    j.supplement.bills['H 1'][1].pairOnly = true;
    p = planLegislatureSession(j);
    expect(p.fill).toMatchObject({ rollCalls: 0, votes: [], pairOnlyUnpaired: 1 });
    expect(planLegislatureSession(input()).fill).toMatchObject({ rollCalls: 1, pairOnlyUnpaired: 0 });
  });

  it('AK: two roll calls with the same tally and members pair by their caption, not by id (CONTROL: MA keeps the id order)', () => {
    // Two party-line amendment votes, same tally and members; the holder holds the second one only.
    const twin = (state: string) => {
      const i = input();
      i.supplement.state = state;
      i.source = `${state.toLowerCase()}-legislature`;
      const [a] = i.supplement.bills['H 1'];
      i.supplement.bills['H 1'] = [
        { ...a, url: 'https://x/1', question: 'House: Second Reading Amendment No. 18' },
        { ...a, url: 'https://x/2', question: 'House: Second Reading Amendment No. 24?' },
      ];
      i.holderVotes = i.holderVotes.map((v) => ({ ...v, voteQuestion: 'House: Second Reading Amendment No. 24' }));
      return planLegislatureSession(i);
    };
    const ak = twin('AK');
    expect(ak.gate.ok).toBe(true);
    expect(ak.fill.listed.map((l) => l.rollCall)).toEqual(['ak-legislature:https://x/1']);
    expect(twin('MA').fill.listed.map((l) => l.rollCall)).toEqual(['ma-legislature:https://x/2']);
  });

  it('a fill near an unpaired holder roll call of the same bill and chamber stops the gate and is not filled', () => {
    const i = input();
    i.holderVotes.push(...['pol-a', 'pol-b', 'pol-c'].map((pid) => ({ ...i.holderVotes[0], politicianId: pid, externalVoteId: 'legiscan-11', voteDate: '2018-06-02', yeaCount: 9, nayCount: 0 })));
    const p = planLegislatureSession(i);
    expect(p.gate.findings.map((f) => [f.kind, f.holderRollCall])).toEqual([['near_unpaired_holder', 'legiscan-11']]);
    expect(p.fill.votes).toEqual([]);
  });

  it('CONTROL (SD double count): a holder copy with no chamber cannot pair, so it stops the gate instead of being filled again', () => {
    // Open States rows read back from the database carry the motion ("Do Pass"), so their chamber is unknown.
    const i = input();
    i.holderVotes = i.holderVotes.map((v) => ({ ...v, chamber: null, voteQuestion: 'Do Pass' }));
    const p = planLegislatureSession(i);
    expect(p.pairing.paired).toBe(0);
    expect(p.gate.findings.map((f) => [f.kind, f.rollCall, f.holderRollCall])).toEqual([['near_unpaired_holder', 'ma-legislature:https://x/1.pdf', 'legiscan-9']]);
    expect(p.gate.ok).toBe(false);
    expect(p.fill.votes.map((v) => v.externalVoteId)).not.toContain('ma-legislature:https://x/1.pdf');
  });

  it('a committee roll call with no chamber is not a copy of a floor vote: it does not stop the gate (SD joint committees)', () => {
    const i = input();
    i.holderVotes = i.holderVotes.map((v) => ({ ...v, chamber: null, voteQuestion: 'Committee: Do Pass', yeaCount: 5, nayCount: 0 }));
    const p = planLegislatureSession(i);
    expect(p.gate.findings).toEqual([]);
  });

  describe('a holder roll call with more voters than the chamber has seats is not a copy (TX 85th: LegiScan House questions name no chamber)', () => {
    // TX 85R is held by LegiScan, loaded House-only; its House questions ("Read 3rd time RV#735") carry no chamber word, so
    // every House roll call within 3 days of a Senate Journal vote on the same bill stopped the gate (92 of 2,539).
    const tx = (yea: number, nay: number) => {
      const i = input();
      i.supplement = { ...i.supplement, state: 'TX', bills: { 'H 1': i.supplement.bills['H 1'].map((rc) => ({ ...rc, chamber: 'S' })) } };
      i.source = 'tx-legislature';
      i.labels = { ...i.labels, labels: i.labels.labels.map((l) => ({ ...l, chamber: 'S' })) };
      i.holderVotes = ['pol-a', 'pol-b', 'pol-c'].map((pid) => ({ ...i.holderVotes[0], politicianId: pid, chamber: null, voteQuestion: 'Read 3rd time RV#735', voteDate: '2018-05-02', yeaCount: yea, nayCount: nay }));
      return planLegislatureSession(i);
    };
    it('TX: a 145-0 roll call of unknown chamber is not near a Senate vote (31 seats)', () => {
      expect(tx(145, 0).gate.findings).toEqual([]);
      expect(tx(16, 125).gate.findings).toEqual([]);
    });
    it('CONTROL: one that fits the Senate still stops the gate', () => {
      expect(tx(29, 2).gate.findings.map((f) => f.kind)).toContain('near_unpaired_holder');
      expect(tx(31, 0).gate.findings.map((f) => f.kind)).toContain('near_unpaired_holder');
    });
    it('CONTROL: a state with no seat count is unchanged (MA, 145-0 of unknown chamber still stops)', () => {
      const i = input();
      i.holderVotes = i.holderVotes.map((v) => ({ ...v, chamber: null, voteQuestion: 'Do Pass', voteDate: '2018-05-02', yeaCount: 145, nayCount: 0 }));
      expect(planLegislatureSession(i).gate.findings.map((f) => f.kind)).toContain('near_unpaired_holder');
    });
  });

  describe('a committee vote by size is not a copy of a floor vote (SD consent calendars, 2026-12-07)', () => {
    // SD Vote/68609: a Senate consent calendar, 31-0, passing 11 bills; Open States has no consent-calendar roll
    // call, only the bill's committee vote (5-0) a day earlier, which the size rule labels "Senate Committee: …".
    it('SD: a committee roll call by size, against a floor-sized record vote, is a different vote', () => {
      expect(committeeNotFloor('SD', 'Senate Committee: Do Pass', 31)).toBe(true);
      expect(committeeNotFloor('SD', 'Committee: Do Pass', 69)).toBe(true);
    });
    it('CONTROL: a state with no size rule never says so', () => {
      expect(committeeNotFloor('MA', 'Senate Committee: Do Pass', 31)).toBe(false);
    });
    it('CONTROL: SD never says so of a floor roll call, or of a committee-sized record vote', () => {
      expect(committeeNotFloor('SD', 'Senate: Do Pass', 31)).toBe(false);
      expect(committeeNotFloor('SD', 'Do Pass', 31)).toBe(false);
      expect(committeeNotFloor('SD', 'Senate Committee: Do Pass', 20)).toBe(false);
      expect(committeeNotFloor('SD', 'Committee of the Whole: Do Pass', 31)).toBe(false);
    });
    it('CA: an Assembly committee seats up to 40 by the rule, so only a bigger record vote is a different vote', () => {
      expect(committeeNotFloor('CA', 'House Committee: Do pass.', 41)).toBe(true);
      expect(committeeNotFloor('CA', 'House Committee: Do pass.', 32)).toBe(false);
      expect(committeeNotFloor('CA', 'Senate Committee: Do pass.', 32)).toBe(false);
    });
  });

  it('CONTROL: a label with no accepted link is skipped and counted, never loaded by name', () => {
    const i = input();
    i.labels.labels[1] = { ...i.labels.labels[1], kind: 'bridge', roster_agrees: false };
    const p = planLegislatureSession(i);
    expect(p.skipped).toEqual({ kind_bridge: 2 });
    expect(p.labels.refusedList).toMatchObject([{ label: 'Burr', reason: 'kind_bridge' }]);
    expect(p.fill.votes.map((v) => v.politicianId)).toEqual(['pol-a', 'pol-c']);
  });

  it('people: a name row, two politicians and no map row are each skipped by reason', () => {
    const i = input();
    i.people.set('os-a', { trusted: [], untrusted: ['pol-a'] });
    i.people.set('os-b', { trusted: ['pol-b', 'pol-x'], untrusted: [] });
    i.people.delete('os-c');
    expect(planLegislatureSession(i).skipped).toEqual({ name_only: 2, two_people: 2, not_held: 2 });
  });

  it('refuses a holder bill number it cannot tie to exactly one bill, and lists it', () => {
    const p = planLegislatureSession(input({ holderBills: [] }));
    expect(p.fill.votes).toEqual([]);
    expect(p.refusedBills).toEqual([{ bill: 'H 1', rollCalls: 1, why: 'the holder has no bill with this number' }]);
  });

  it('does not count our own earlier fill as the holder (a re-run plans the same fill)', () => {
    const first = planLegislatureSession(input());
    const again = input();
    again.holderVotes.push(...first.fill.votes.map((v) => ({ politicianId: v.politicianId, externalVoteId: v.externalVoteId, position: v.position, voteDate: v.voteDate, yeaCount: v.yeaCount, nayCount: v.nayCount, voteQuestion: v.voteQuestion, billNumber: 'H1', chamber: 'lower' as const })));
    expect(planLegislatureSession(again).fill.votes).toEqual(first.fill.votes);
  });

  it('CONTROL (SD double count, 2026-12-07): a grown supplement keeps the id an earlier fill stored for the same bill and roll call', () => {
    // First run: roll call 2 is listed under H 1 only, so its id has no "#bill". The supplement then grows: the same
    // roll call (a consent calendar) is listed under H 2 too, which would rename H 1's copy "…/2.pdf#H1" and load it twice.
    const first = planLegislatureSession(input());
    const grown = input({ holderBills: [{ externalId: 'legiscan-77', number: 'H1', rowId: 'bill-row-1' }, { externalId: 'legiscan-78', number: 'H2', rowId: 'bill-row-2' }] });
    grown.supplement.bills['H 2'] = [{ ...grown.supplement.bills['H 1'][1] }];
    grown.holderVotes.push(...first.fill.votes.map((v) => ({ politicianId: v.politicianId, externalVoteId: v.externalVoteId, position: v.position, voteDate: v.voteDate, yeaCount: v.yeaCount, nayCount: v.nayCount, voteQuestion: v.voteQuestion, billNumber: 'H1', chamber: 'lower' as const })));
    const ids = (bill: string) => [...new Set(planLegislatureSession(grown).fill.votes.filter((v) => v.billRowId === bill).map((v) => v.externalVoteId))];
    expect(ids('bill-row-1')).toEqual(['ma-legislature:https://x/2.pdf']);
    expect(ids('bill-row-2')).toEqual(['ma-legislature:https://x/2.pdf#H2']);
    // and with no earlier fill, both copies carry the bill
    const fresh = input({ holderBills: grown.holderBills });
    fresh.supplement.bills['H 2'] = [{ ...fresh.supplement.bills['H 1'][1] }];
    expect([...new Set(planLegislatureSession(fresh).fill.votes.map((v) => v.externalVoteId))].sort()).toEqual(['ma-legislature:https://x/2.pdf#H1', 'ma-legislature:https://x/2.pdf#H2']);
  });

  it('refuses a label the labels file does not hold, a tally the groups do not add up to, and a wrong source', () => {
    const i = input();
    i.supplement.bills['H 1'][0].groups.Yea.push('Dunn');
    i.supplement.bills['H 1'][0].yea = 3;
    expect(() => planLegislatureSession(i)).toThrow(/not in the labels file/);
    const j = input();
    j.supplement.bills['H 1'][0].yea = 5;
    expect(() => planLegislatureSession(j)).toThrow(/are not the tally/);
    expect(() => planLegislatureSession(input({ source: 'ut-legislature' }))).toThrow(/is not ma-legislature/);
  });
});

describe('readSupplementAndLabels', () => {
  it('refuses a labels file written for other supplement or override bytes', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leg-'));
    const sup = path.join(dir, '190th.json'), lab = path.join(dir, '190th.labels.json'), ovr = path.join(dir, 'name_overrides.json');
    fs.writeFileSync(sup, JSON.stringify(input().supplement));
    fs.writeFileSync(ovr, '{}');
    const good = { ...input().labels, supplement_sha256: sha256File(sup), name_overrides_sha256: sha256File(ovr) };
    fs.writeFileSync(lab, JSON.stringify(good));
    expect(readSupplementAndLabels(sup, lab, ovr).labels.labels).toHaveLength(3);
    fs.writeFileSync(ovr, '{"MA:190th:H:X": "ocd-person/1"}');
    expect(() => readSupplementAndLabels(sup, lab, ovr)).toThrow(/name_overrides.json bytes \(stale\)/);
    fs.writeFileSync(lab, JSON.stringify({ ...good, name_overrides_sha256: sha256File(ovr), supplement_sha256: 'other' }));
    expect(() => readSupplementAndLabels(sup, lab, ovr)).toThrow(/other supplement bytes \(stale\)/);
  });

  it('with a state fingerprint, goes stale only when that state\'s entries change', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leg-'));
    const sup = path.join(dir, '190th.json'), lab = path.join(dir, '190th.labels.json'), ovr = path.join(dir, 'name_overrides.json');
    fs.writeFileSync(sup, JSON.stringify(input().supplement));
    fs.writeFileSync(ovr, '{"MA:190th:H:X": "ocd-person/1"}');
    const state = input().labels.state;
    expect(state).toBe('MA');
    fs.writeFileSync(lab, JSON.stringify({ ...input().labels, supplement_sha256: sha256File(sup), name_overrides_sha256: sha256File(ovr),
      name_overrides_state_sha256: nameOverridesStateSha256(ovr, state) }));
    fs.writeFileSync(ovr, '{"MA:190th:H:X": "ocd-person/1", "MS:20171E:L:Barnett": "ocd-person/B", "_note": "x"}');
    expect(readSupplementAndLabels(sup, lab, ovr).labels.labels).toHaveLength(3);
    fs.writeFileSync(ovr, '{"MA:190th:H:X": "ocd-person/2"}');
    expect(() => readSupplementAndLabels(sup, lab, ovr)).toThrow(/MA entries of name_overrides\.json/);
  });
});

describe('nameOverridesStateSha256', () => {
  const file = (body: string) => {
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ovr-')), 'name_overrides.json');
    fs.writeFileSync(f, body);
    return f;
  };

  // Pinned from convert.py's own computation (python3: json.dumps(sorted pairs, separators=(",", ":"),
  // ensure_ascii=False), UTF-8, sha256), so the Python writer and this reader cannot drift apart unseen.
  it('matches the value convert.py computes, keys in any order, other states and notes left out', () => {
    expect(nameOverridesStateSha256(file('{"_note":"x","WA:2019-2020:H:Muñoz":"ocd-person/D","WA:2019-2020:H:Alpha":"ocd-person/A","OR:2019:H:Beta":"ocd-person/B"}'), 'WA'))
      .toBe('170c655803ce6db0f1379e11a65cc73e77b1ae3d3839155ffba64007b3185d48');
    expect(nameOverridesStateSha256(file('{"WA:2019-2020:H:Alpha": "ocd-person/A",\n "WA:2019-2020:H:Muñoz": "ocd-person/D"}'), 'WA'))
      .toBe('170c655803ce6db0f1379e11a65cc73e77b1ae3d3839155ffba64007b3185d48');
  });

  it('changes with any entry of the state, and not with a prefix that only looks alike', () => {
    const base = nameOverridesStateSha256(file('{"WA:1:H:A":"p1"}'), 'WA');
    expect(nameOverridesStateSha256(file('{"WA:1:H:A":"p2"}'), 'WA')).not.toBe(base);
    expect(nameOverridesStateSha256(file('{"WA:1:H:A":"p1","WA:1:person:p9":"p1"}'), 'WA')).not.toBe(base);
    expect(nameOverridesStateSha256(file('{"WA:1:H:A":"p1","WAX:1:H:A":"p3","wa:1:H:A":"p4"}'), 'WA')).toBe(base);
  });

  it('is null when there is no name_overrides.json', () => {
    expect(nameOverridesStateSha256('/nonexistent/name_overrides.json', 'WA')).toBeNull();
  });
});

describe('writeLegislatureVotes (ADR 0010 § 3: each importer changes only its own rows)', () => {
  const row = (pid: string, id = 'ut-legislature:https://le.utah.gov/x?voteid=1') => ({
    politicianId: pid, billId: 'b', externalVoteId: id, voteQuestion: 'q', position: 'yea', voteDate: '2025-10-06', result: 'passed', yeaCount: 1, nayCount: 0,
  });
  it('writes only its own source, guarded in DO UPDATE, sorted by politician', async () => {
    const calls: Array<{ sql: string; params: unknown[] }> = [];
    const n = await writeLegislatureVotes(async (sql, params) => { calls.push({ sql, params }); return { rows: [], rowCount: params.length / 10 }; }, 'ses', 'ut-legislature', [row('pol-b'), row('pol-a')]);
    expect(n).toBe(2);
    expect(calls[0].sql).toContain("WHERE essentials.legislative_votes.source = 'ut-legislature'");
    expect(calls[0].sql).toContain("'ut-legislature' FROM (VALUES");
    expect(calls[0].sql).not.toMatch(/legislative_(sessions|bills)\b(?! b)/);
    expect([calls[0].params[0], calls[0].params[10]]).toEqual(['pol-a', 'pol-b']);
  });
  it('throws when another source holds a row it would conflict with', async () => {
    await expect(writeLegislatureVotes(async () => ({ rows: [], rowCount: 0 }), 'ses', 'ut-legislature', [row('pol-a')])).rejects.toThrow(/another source/);
  });
  it('refuses a source that is not <st>-legislature, and an id of another source', async () => {
    const q = async () => ({ rows: [], rowCount: 1 });
    await expect(writeLegislatureVotes(q, 'ses', "x'; DROP", [row('pol-a')])).rejects.toThrow(/not <st>-legislature/);
    await expect(writeLegislatureVotes(q, 'ses', 'ut-legislature', [row('pol-a', 'legiscan-5')])).rejects.toThrow(/not a ut-legislature id/);
  });
});
