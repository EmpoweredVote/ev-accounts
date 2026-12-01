// Which item headings read from city documents become bill rows. Pure: no database, no network.
//
// A heading makes a row only for an item this run needs (it has a roll call or a sponsor finding) and that no stored
// or feed bill already holds, in either year form. A heading without a clean title never makes a row: the item is
// returned in `noTitle` so the caller can raise an exception for a person.
import type { ItemHeading } from './onboard/headings.js';
import { normaliseItemNumber } from './sponsorships.js';
import { sameItem, storedForm } from './itemNumber.js';

export interface HeadingSeen { heading: ItemHeading; meetingDate: string; documentUrl: string }
export interface RecordBill { itemNumber: string /* stored form */; title: string; meetingDate: string; documentUrl: string; line: string }
export interface NoTitle { itemNumber: string; meetingDate: string; documentUrl: string }

/** Later meeting first; on the same date, the later document URL (string order), so every run picks the same one. */
const later = (a: HeadingSeen, b: HeadingSeen): boolean =>
  a.meetingDate !== b.meetingDate ? a.meetingDate > b.meetingDate : a.documentUrl > b.documentUrl;

const byNumber = (a: { itemNumber: string }, b: { itemNumber: string }): number =>
  a.itemNumber < b.itemNumber ? -1 : a.itemNumber > b.itemNumber ? 1 : 0;

export function pickRecordBills(
  seen: HeadingSeen[],
  needed: Iterable<string>,
  known: Iterable<string>,
): { bills: RecordBill[]; noTitle: NoTitle[] } {
  const knownList = [...known];
  // One entry per item, whichever year form it was named in.
  const items = new Map<string, string>();
  for (const n of needed) {
    const key = normaliseItemNumber(n);
    if (!items.has(key) && !knownList.some((k) => sameItem(k, n))) items.set(key, n);
  }

  const bills: RecordBill[] = [];
  const noTitle: NoTitle[] = [];
  for (const n of items.values()) {
    let titled: HeadingSeen | null = null;
    let any: HeadingSeen | null = null;
    for (const s of seen) {
      if (!sameItem(s.heading.itemNumber, n)) continue;
      if (!any || later(s, any)) any = s;
      if (s.heading.title && (!titled || later(s, titled))) titled = s;
    }
    const itemNumber = storedForm(n);
    // A number without a two- or four-digit year is a misread: never a row, and reported for a person.
    if (!/^(?:Ord|Res|App Ord) (?:\d{2}|\d{4})-\d+$/.test(n)) {
      if (any) noTitle.push({ itemNumber, meetingDate: any.meetingDate, documentUrl: any.documentUrl });
      continue;
    }
    if (titled) {
      bills.push({
        itemNumber,
        title: titled.heading.title as string,
        meetingDate: titled.meetingDate,
        documentUrl: titled.documentUrl,
        line: titled.heading.line,
      });
    } else if (any) {
      noTitle.push({ itemNumber, meetingDate: any.meetingDate, documentUrl: any.documentUrl });
    }
  }
  return { bills: bills.sort(byNumber), noTitle: noTitle.sort(byNumber) };
}
