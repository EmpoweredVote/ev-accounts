import { describe, expect, it } from 'vitest';
import { buildLisVotes, lisDate, parseLisHistory, parseLisMembers, parseLisVoteFile, splitLisText } from './vaLisFiles.js';

// Shapes copied from the files LIS publishes at lis.virginia.gov/data-files (lis.blob.core.windows.net/lisfiles/20251/...).
const MEMBERS = [
  '"MBR_HOU","MBR_MBRNO","MBR_NAME"',
  '"H","H0172","Luke E. Torian                "',
  '"H","H0352","Jonathan ""Jed"" Arnold         "',
  '"H","H0311","Alex Q. Askew                 "',
  '"S","S0055","Louise Lucas                  "',
].join('\r\n');
const VOTES = [
  '"H02V2512236","H0172","Y","H0352","Y","H0311","N"',
  '"2518374","H0172","Y","H0352","Y","H0311","X"',
  '"2510002","H0172","A","H0352","P"',
  '"SV564","S0055","Y"',
].join('\r\n');
const HISTORY = [
  'Bill_id,History_date,History_description,History_refid',
  '"HB1600","12/18/2024","H Referred to Committee on Appropriations","H02"',
  '"HB1600","2/2/2025","H Reported from Appropriations with amendment(s)  (2-Y 1-N)","H02V2512236"',
  // a block vote: one LIS vote filed on several bills the same day
  '"HB1549","2/4/2025","H Read third time and passed House (2-Y 0-N)","2518374"',
  '"HB1552","2/4/2025","H Read third time and passed House  Block Vote (2-Y 0-N)","2518374          "',
  '"HB1552","2/4/2025","H Read third time and passed House (2-Y 0-N)","2518374"',
  '"SB10","2/17/2025","S Constitutional reading dispensed (on 2nd reading) (1-Y 0-N)","SV564"',
  '"HB9","1/15/2025"," A Approved by Governor-Chapter 1 (effective 7/1/25)","CHAP0001"',
].join('\r\n');

describe('LIS data files (VA, new LIS)', () => {
  it('reads members, with doubled quotes and padding', () => {
    const m = parseLisMembers(MEMBERS);
    expect(m.get('H0352')).toEqual({ no: 'H0352', chamber: 'H', name: 'Jonathan "Jed" Arnold' });
    expect(m.size).toBe(4);
  });

  it('reads a vote row as member number / position pairs', () => {
    const v = parseLisVoteFile(VOTES);
    expect(v.get('H02V2512236')).toEqual([
      { no: 'H0172', position: 'Y' }, { no: 'H0352', position: 'Y' }, { no: 'H0311', position: 'N' },
    ]);
    expect(v.get('2510002')?.map((x) => x.position)).toEqual(['A', 'P']);
  });

  it('dates m/d/yyyy as ISO and splits the chamber prefix and tally off a history line', () => {
    expect(lisDate('2/4/2025')).toBe('2025-02-04');
    expect(lisDate('12/18/2024')).toBe('2024-12-18');
    expect(() => lisDate('2025-02-04')).toThrow();
    expect(splitLisText('H Reported from Appropriations with amendment(s)  (22-Y 0-N)')).toEqual({
      chamber: 'H', text: 'Reported from Appropriations with amendment(s) (22-Y 0-N)', tally: { y: 22, n: 0, a: null },
    });
    expect(splitLisText('H Read third time and passed House (64-Y 34-N 0-A)').tally).toEqual({ y: 64, n: 34, a: 0 });
    expect(splitLisText(' A Approved by Governor-Chapter 1').chamber).toBeNull();
  });

  it('reads history rows, trimming the padded refid', () => {
    const h = parseLisHistory(HISTORY);
    expect(h).toHaveLength(7);
    expect(h[3]).toMatchObject({ bill: 'HB1552', date: '2025-02-04', chamber: 'H', refid: '2518374' });
  });

  it('builds one LIS vote per vote id, bill and day, with names, counts and how often the history lists it', () => {
    const r = buildLisVotes({ history: HISTORY, votes: VOTES, members: MEMBERS });
    expect(r.refused).toEqual([]);
    const k = (x: { voteId: string; bill: string }) => `${x.voteId}|${x.bill}`;
    expect(r.votes.map(k)).toEqual(['H02V2512236|HB1600', '2518374|HB1549', '2518374|HB1552', 'SV564|SB10']);
    const cmte = r.votes[0];
    expect(cmte).toMatchObject({ date: '2025-02-02', chamber: 'H', listed: 1, counts: { Y: 2, N: 1, A: 0, P: 0, X: 0 }, tallyAgrees: true });
    expect(cmte.members.map((m) => `${m.name}:${m.position}`)).toEqual(['Luke E. Torian:Y', 'Jonathan "Jed" Arnold:Y', 'Alex Q. Askew:N']);
    // HB1552 lists the block vote twice that day (two wordings of one vote): one LIS vote, listed twice.
    expect(r.votes[2]).toMatchObject({ listed: 2, texts: ['Read third time and passed House Block Vote (2-Y 0-N)', 'Read third time and passed House (2-Y 0-N)'] });
    // 2510002 is in VOTE.CSV but no history row cites it
    expect(r.unreferenced).toEqual(['2510002']);
  });

  it('flags a vote whose file counts disagree with the tally printed in its history text', () => {
    const r = buildLisVotes({ history: HISTORY, votes: VOTES.replace('"H0311","N"', '"H0311","X"'), members: MEMBERS });
    expect(r.votes[0].tallyAgrees).toBe(false);
  });

  it('refuses a vote id cited on two days (it cannot be one vote) and a member number Members.csv does not name', () => {
    const twoDays = HISTORY + '\r\n"HB1600","2/3/2025","H Reported from Appropriations (2-Y 1-N)","H02V2512236"';
    const r1 = buildLisVotes({ history: twoDays, votes: VOTES, members: MEMBERS });
    expect(r1.refused).toEqual([{ voteId: 'H02V2512236', why: 'cited on 2 days: 2025-02-02, 2025-02-03' }]);
    expect(r1.votes.some((v) => v.voteId === 'H02V2512236')).toBe(false);
    const r2 = buildLisVotes({ history: HISTORY, votes: VOTES.replace('"S0055","Y"', '"S0999","Y"'), members: MEMBERS });
    expect(r2.refused).toEqual([{ voteId: 'SV564', why: 'member S0999 not in Members.csv' }]);
  });

  it('refuses an unknown position code rather than guessing what it means', () => {
    const r = buildLisVotes({ history: HISTORY, votes: VOTES.replace('"H0311","X"', '"H0311","Q"'), members: MEMBERS });
    expect(r.refused).toEqual([{ voteId: '2518374', why: 'position "Q" of H0311 is not Y, N, A, P or X' }]);
  });
});
