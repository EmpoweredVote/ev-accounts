/**
 * stateTableVotes.ts — pair a census-reviewed state roll call with one roll call in essentials.legislative_votes.
 *
 * The state counterpart of federalTableVotes.ts. The source store keeps a state roll call under its instrument
 * (`WA-ESHB-1426-2021`, date, totals); the table keeps one row per member per roll call, under a session of the
 * state's jurisdiction (`washington`), from LegiScan (`HB1426`) or Open States (`HB 1426`). The store id carries no
 * session (its year is not always the session's first year), so the vote date pins the session: a table roll call
 * fits when it is the same state, the same bill, the same date and its totals are within one. The store id may carry
 * a version prefix the table does not (`ESHB` = engrossed substitute HB, `2SSB`), so the table's bill type must be
 * the store type with only version letters (E, S) and digits in front. When no roll call fits, or more than one
 * does, the answer says so; it never picks. Pure: no database, no network.
 */
import type { Vote } from './sourceStore.js';
import type { MatchResult, TableRollCall } from './federalTableVotes.js';

export type StateBill = { state: string; type: string; number: string };

/** `WA-ESHB-1426-2021` -> { state: 'WA', type: 'ESHB', number: '1426' }. Null for a federal id or any other shape. */
export function stateInstrumentBill(instrumentId: string): StateBill | null {
  const m = /^([A-Z]{2})-([A-Z0-9]*[A-Z])-0*(\d+)-(\d{4})$/.exec(instrumentId);
  if (!m || m[1] === 'US') return null;
  return { state: m[1], type: m[2], number: m[3] };
}

/** A table bill number (`HB 1426`, `HB1426`, `SB 05078`) as type and number; null when it has another shape. */
export function tableBillNumber(number: string): { type: string; number: string } | null {
  const m = /^([A-Z]+)\s*0*(\d+)$/.exec(number.trim().toUpperCase());
  return m ? { type: m[1], number: m[2] } : null;
}

/** True when the table bill is the store bill: same number, and the store type is the table type after version marks. */
export function billFits(store: Pick<StateBill, 'type' | 'number'>, tableNumber: string): boolean {
  const t = tableBillNumber(tableNumber);
  if (!t || t.number !== store.number || !store.type.endsWith(t.type)) return false;
  return /^[ES0-9]*$/.test(store.type.slice(0, store.type.length - t.type.length));
}

/** The one table roll call of this state that is this store vote, or why there is not one. Totals may differ by one. */
export function matchStateRollCall(
  vote: Pick<Vote, 'date' | 'yes' | 'no'>,
  bill: StateBill,
  jurisdiction: string,
  rolls: TableRollCall[],
): MatchResult {
  const fits = rolls.filter(
    (r) =>
      r.jurisdiction === jurisdiction &&
      billFits(bill, r.bill_number) &&
      r.date === vote.date &&
      Math.abs(vote.yes - r.yes) <= 1 &&
      Math.abs(vote.no - r.no) <= 1,
  );
  if (fits.length === 1) return { kind: 'one', roll: fits[0] };
  if (fits.length === 0) return { kind: 'none' };
  return { kind: 'many', candidates: fits.map((r) => r.external_vote_id) };
}
