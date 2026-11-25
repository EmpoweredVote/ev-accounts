/**
 * confirm.ts — vote confirmations, and the local vote rule as far as an inventory can tell.
 *
 * A vote worked out from a closing tally (a member marked `derived`) is confirmed only when the official
 * minutes were read and the named roll call agrees. The confirmation lives in <city>/confirmations.json,
 * never in the inventory file (spec: "Worked-out Yes votes"). Pure: no network, no filesystem.
 */
import { z } from 'zod';
import { normName } from './roster.js';
import type { InventoryItem } from './schema.js';

const DateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD');

export const ConfirmationsSchema = z.object({
  confirmations: z.array(
    z.object({
      item_id: z.string().min(1),
      minutes_url: z.string().min(1),
      store_path: z.string().min(1),
      date: DateSchema,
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
 * An item with no derived member is confirmed. One with a derived member is confirmed only when a row
 * exists and its names and votes (by normName) equal the item's. No row: not confirmed, nothing to report.
 * A row that differs: not confirmed, and `mismatch` says how (a G1-class fault for the caller to raise).
 */
export function confirmedVotes(item: InventoryItem, conf: Confirmations | null): { confirmed: boolean; mismatch: string[] } {
  if (!item.members.some((m) => m.derived === true)) return { confirmed: true, mismatch: [] };
  const row = conf?.confirmations.find((c) => c.item_id === item.id);
  if (!row) return { confirmed: false, mismatch: [] };
  const read = (ms: { name: string; vote: string }[]) => new Map(ms.map((m) => [normName(m.name), m.vote]));
  const mine = read(item.members);
  const theirs = read(row.members);
  const mismatch: string[] = [];
  for (const [n, v] of mine) {
    if (!theirs.has(n)) mismatch.push(`${item.id}: "${n}" is in the inventory (${v}) but not in the confirmed minutes`);
    else if (theirs.get(n) !== v) mismatch.push(`${item.id}: "${n}" is ${v} in the inventory but ${theirs.get(n)} in the confirmed minutes`);
  }
  for (const [n, v] of theirs) {
    if (!mine.has(n)) mismatch.push(`${item.id}: "${n}" is in the confirmed minutes (${v}) but not in the inventory`);
  }
  return { confirmed: mismatch.length === 0, mismatch };
}

/**
 * LR1 and LR4 as far as the inventory can tell: a read record of the council's own, a named roll call,
 * on a topic, never a consent item (a consent item is a lead, and is not ACTION_ITEM_NAMED).
 * Whether the city holds a lever is judged at Stage 0, not here.
 */
export function countsUnderLocalRule(it: InventoryItem): boolean {
  return it.status === 'record' && it.record_type === 'ACTION_ITEM_NAMED' && it.own_item?.confirmed === true && it.topic_key !== 'none';
}
