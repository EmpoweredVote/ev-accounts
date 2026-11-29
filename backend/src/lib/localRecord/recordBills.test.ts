import { describe, expect, it } from 'vitest';
import { pickRecordBills, type HeadingSeen } from './recordBills.js';

const seen = (
  itemNumber: string,
  title: string | null,
  meetingDate: string,
  documentUrl = `https://x/${meetingDate}.pdf`,
): HeadingSeen => ({
  heading: { itemNumber, title, form: 'margin', line: `${itemNumber} - ${title ?? ''}` },
  meetingDate,
  documentUrl,
});

describe('pickRecordBills', () => {
  it('makes a row for a needed item with a titled heading', () => {
    const r = pickRecordBills(
      [seen('Ord 2021-05', 'To Amend Title 8', '2021-03-03', 'https://x/a.pdf')],
      ['Ord 21-05'],
      [],
    );
    expect(r.noTitle).toEqual([]);
    expect(r.bills).toEqual([
      {
        itemNumber: 'Ord 21-05',
        title: 'To Amend Title 8',
        meetingDate: '2021-03-03',
        documentUrl: 'https://x/a.pdf',
        line: 'Ord 2021-05 - To Amend Title 8',
      },
    ]);
  });

  it('skips an item the feed lists in the other year form', () => {
    const r = pickRecordBills([seen('Ord 2021-05', 'To Amend Title 8', '2021-03-03')], ['Ord 2021-05'], ['Ord 21-05']);
    expect(r).toEqual({ bills: [], noTitle: [] });
  });

  it('skips headings nobody needs', () => {
    const r = pickRecordBills(
      [seen('Ord 2025-41', 'A', '2025-10-01'), seen('Res 2025-09', 'B', '2025-10-01')],
      ['Res 2025-09'],
      [],
    );
    expect(r.bills.map((b) => b.itemNumber)).toEqual(['Res 2025-09']);
    expect(r.noTitle).toEqual([]);
  });

  it('latest meeting wins', () => {
    const dated = [seen('Ord 2025-41', 'Earlier title', '2025-10-01'), seen('Ord 2025-41', 'Later title', '2025-11-05')];
    expect(pickRecordBills(dated, ['Ord 2025-41'], []).bills.map((b) => b.title)).toEqual(['Later title']);
    expect(pickRecordBills([...dated].reverse(), ['Ord 2025-41'], []).bills.map((b) => b.title)).toEqual(['Later title']);
    // Same meeting date: the later document URL wins, in any input order.
    const sameDay = [
      ...dated,
      seen('Ord 2025-41', 'Same day, earlier url', '2025-12-03', 'https://x/a.pdf'),
      seen('Ord 2025-41', 'Same day, later url', '2025-12-03', 'https://x/b.pdf'),
    ];
    const one = pickRecordBills(sameDay, ['Ord 2025-41'], []);
    const two = pickRecordBills([...sameDay].reverse(), ['Ord 2025-41'], []);
    expect(one.bills.map((b) => b.title)).toEqual(['Same day, later url']);
    expect(two).toEqual(one);
  });

  it('a later untitled heading does not beat an earlier titled one', () => {
    const r = pickRecordBills(
      [seen('Ord 2025-41', 'Titled', '2025-10-01'), seen('Ord 2025-41', null, '2025-11-05')],
      ['Ord 2025-41'],
      [],
    );
    expect(r.bills.map((b) => b.title)).toEqual(['Titled']);
    expect(r.noTitle).toEqual([]);
  });

  it('no title gives noTitle, not a row', () => {
    const r = pickRecordBills(
      [
        seen('Ord 2022-07', null, '2022-04-06', 'https://x/a.pdf'),
        seen('Ord 22-07', null, '2022-05-04', 'https://x/b.pdf'),
      ],
      ['Ord 2022-07', 'Ord 22-07'],
      [],
    );
    expect(r.bills).toEqual([]);
    expect(r.noTitle).toEqual([{ itemNumber: 'Ord 22-07', meetingDate: '2022-05-04', documentUrl: 'https://x/b.pdf' }]);
  });

  it('a needed item with no heading at all gives nothing', () => {
    expect(pickRecordBills([], ['Ord 2025-41'], [])).toEqual({ bills: [], noTitle: [] });
  });

  it('sorts the output by stored item number', () => {
    const r = pickRecordBills(
      [seen('Res 2025-09', 'B', '2025-10-01'), seen('Ord 2025-41', 'A', '2025-10-01'), seen('Ord 2021-05', 'C', '2021-03-03')],
      ['Res 2025-09', 'Ord 2025-41', 'Ord 2021-05'],
      [],
    );
    expect(r.bills.map((b) => b.itemNumber)).toEqual(['Ord 2025-41', 'Ord 21-05', 'Res 2025-09']);
  });

  it('makes no row for a number with a three-digit year, and reports it', () => {
    const r = pickRecordBills([seen('Ord 202-41', 'To Amend Title 8', '2025-03-03')], ['Ord 202-41'], []);
    expect(r.bills).toEqual([]);
    expect(r.noTitle.map((x) => x.itemNumber)).toEqual(['Ord 202-41']);
  });
});
