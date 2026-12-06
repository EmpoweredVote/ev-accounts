import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { meLegislatureOn, meRecordHitsInBody } from './me-record-votes.js';

const FILE = 'https://lldc.mainelegislature.org/Open/LegRec/127/House/LegRec_2015-06-04_HD_pH0622-0638.pdf';
const body = readFileSync(path.join(__dirname, '../../src/lib/__fixtures__/stateRollCall/me-record-127-house-2015-06-04.txt'), 'utf8').replace(/\n$/, '');
const pg = { bill: 'LD652', chamber: 'H' as const, date: '2015-06-04', yea: 87, nay: 60 };

describe('me-record-votes', () => {
  it('names the Legislature sitting on a day: each is sworn in early in December of an even year', () => {
    expect(['2014-11-30', '2014-12-03', '2015-06-04', '2016-11-30', '2016-12-07', '2026-12-01'].map(meLegislatureOn)).toEqual([126, 127, 127, 127, 128, 133]);
  });

  it('finds LD 652 roll call 152 in the Record of 2015-06-04 and cites it on the day\'s file', () => {
    expect(meRecordHitsInBody(body, FILE, pg)).toEqual([{
      session: '127th Legislature, First Regular Session', roll_call_id: 152, date: '2015-06-04',
      desc: 'Concur with the Senate: Passed to be Engrossed as Amended', yea: 87, nay: 60, bill_url: '', record: true, special: 0,
      state_link: `${FILE}#RC152-LD652`,
    }]);
  });

  it('gives no hit when the tally, the bill or the chamber does not match', () => {
    expect(meRecordHitsInBody(body, FILE, { ...pg, yea: 86 })).toEqual([]);
    expect(meRecordHitsInBody(body, FILE, { ...pg, nay: 61 })).toEqual([]);
    expect(meRecordHitsInBody(body, FILE, { ...pg, bill: 'LD653' })).toEqual([]);
    expect(meRecordHitsInBody(body, FILE, { ...pg, chamber: 'S' })).toEqual([]);
  });
});
