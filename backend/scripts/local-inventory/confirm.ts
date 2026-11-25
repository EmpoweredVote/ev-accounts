/**
 * confirm.ts — vote confirmations, and the local vote rule as far as an inventory can tell.
 *
 * A vote worked out from a closing tally (a member marked `derived`) is confirmed only when the official
 * minutes were read and the named roll call agrees. The confirmation lives in <city>/confirmations.json,
 * never in the inventory file (spec: "Worked-out Yes votes"). Pure: no network, no filesystem.
 */
import { z } from 'zod';
import { personKey, printedForm, resolveMember, type RosterFile } from './roster.js';
import type { InventoryItem } from './schema.js';

const DateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD');

export const ConfirmationsSchema = z.object({
  confirmations: z.array(
    z.object({
      item_id: z.string().min(1),
      minutes_url: z.string().min(1),
      store_path: z.string().min(1),
      date: DateSchema,
      /**
       * The verbatim line(s) of the saved minutes showing the result or roll call. The minutes must hold it, be more
       * than a caption, and hold every confirmed member's surname (checked by `local:trust --check`).
       */
      quote: z.string().min(1),
      /** The names and votes as the official minutes print them. */
      members: z.array(
        z.object({
          name: z.string().min(1),
          vote: z.enum(['yes', 'no', 'abstain', 'absent', 'recused']),
        }),
      ),
    }),
  ),
});

export type Confirmations = z.infer<typeof ConfirmationsSchema>;

/**
 * An item with no derived member and no row is confirmed. One with a derived member is confirmed only when a
 * row exists and its people and votes equal the item's. No row: not confirmed, nothing to report.
 * A row's `date` must be the item's date. Any row that exists is compared, derived member or not: minutes that contradict the feed are a fault
 * whether or not the vote was worked out. A row that differs: not confirmed, and `mismatch` says how (a
 * G1-class fault for the caller to raise).
 *
 * With a roster, both sides are turned into roster persons by resolveMember on the item's date (so "Pat
 * Smith" in the minutes confirms "Smith" in the feed), and a name that resolves to nobody is a mismatch.
 * Without one (the inventory table only), printed names are compared with every token kept (`printedForm`),
 * which can only fail closed.
 */
export function confirmedVotes(item: InventoryItem, conf: Confirmations | null, roster: RosterFile | null = null): { confirmed: boolean; mismatch: string[] } {
  const rows = conf?.confirmations.filter((c) => c.item_id === item.id) ?? [];
  const derived = item.members.some((m) => m.derived === true);
  if (rows.length === 0) return { confirmed: !derived, mismatch: [] };
  const mismatch: string[] = [];
  if (rows.length > 1) mismatch.push(`${rows.length} confirmation rows for ${item.id}`);
  const row = rows[0];
  // The minutes confirm the meeting the item was voted at: a row dated another day is the wrong minutes, or a slip.
  if (row.date !== item.date) mismatch.push(`${item.id}: the confirmation's date ${row.date} is not the item's date ${item.date}`);
  // A repeated person is reported, never collapsed: the later vote would hide the earlier.
  const read = (ms: { name: string; vote: string }[], where: string) => {
    const m = new Map<string, { label: string; vote: string }>();
    for (const x of ms) {
      let key: string;
      let label: string;
      if (roster) {
        const r = resolveMember(roster, x.name, item.date);
        if ('error' in r) {
          mismatch.push(`${item.id}: in ${where}, ${r.error}`);
          continue;
        }
        key = personKey(r.member);
        label = r.member.name;
      } else {
        key = printedForm(x.name);
        label = `"${key}"`;
      }
      if (m.has(key)) {
        mismatch.push(`${item.id}: duplicate name ${roster ? `"${label}"` : label} in ${where}`);
        continue;
      }
      m.set(key, { label, vote: x.vote });
    }
    return m;
  };
  const mine = read(item.members, 'the inventory');
  const theirs = read(row.members, 'the confirmed minutes');
  for (const [k, { label, vote: v }] of mine) {
    const t = theirs.get(k);
    if (!t) mismatch.push(`${item.id}: ${label} is in the inventory (${v}) but not in the confirmed minutes`);
    else if (t.vote !== v) mismatch.push(`${item.id}: ${label} is ${v} in the inventory but ${t.vote} in the confirmed minutes`);
  }
  for (const [k, { label, vote: v }] of theirs) {
    if (!mine.has(k)) mismatch.push(`${item.id}: ${label} is in the confirmed minutes (${v}) but not in the inventory`);
  }
  return { confirmed: mismatch.length === 0, mismatch };
}

/**
 * LR1 and LR4 as far as the inventory can tell: a record whose text was read, of the council's own, a named roll call,
 * on a topic, never a consent item (a consent item is a lead, and is not ACTION_ITEM_NAMED).
 * Whether the city holds a lever is judged at Stage 0, not here.
 */
export function countsUnderLocalRule(it: InventoryItem): boolean {
  return it.status === 'record' && it.text_read === true && it.record_type === 'ACTION_ITEM_NAMED' && it.own_item?.confirmed === true && it.topic_key !== 'none';
}
