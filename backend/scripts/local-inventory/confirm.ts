/**
 * confirm.ts — vote confirmations, and the local vote rule as far as an inventory can tell.
 *
 * A vote worked out from a closing tally (a member marked `derived`) is confirmed only when the official
 * minutes were read and the named roll call agrees. The confirmation lives in <city>/confirmations.json,
 * never in the inventory file (spec: "Worked-out Yes votes"). Pure: no network, no filesystem.
 */
import { z } from 'zod';
import { holdsWord, normName, personKey, printedForm, resolveMember, surnameAsPrinted, type RosterFile } from './roster.js';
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
      /**
       * How the votes were read off the minutes. `printed` (the default): the minutes print every name and vote.
       * `attendance-closure` (ruling Q1, Chris Andrews, 2026-12-06): the minutes print who attended, the tally and
       * the minority's names, but not the Yes names. The Yes members are then present minus the named minority
       * (and minus anyone another official record names as out of the room), and the row is refused unless that
       * closes exactly on the printed tally. See `closureProblems`.
       */
      basis: z.enum(['printed', 'attendance-closure']).optional(),
      /** attendance-closure: the minutes' attendance lines verbatim, and the names they show present and absent. */
      attendance: z.object({ quote: z.string().min(1), present: z.array(z.string().min(1)), absent: z.array(z.string().min(1)) }).optional(),
      /** attendance-closure: the tally as `quote` prints it. */
      tally: z.object({ yes: z.number().int().min(0), no: z.number().int().min(0), abstain: z.number().int().min(0) }).optional(),
      /** attendance-closure: members present at roll call but out of the room for this vote, each named by an official record. */
      left_room: z.array(z.object({ name: z.string().min(1), store_path: z.string().min(1), quote: z.string().min(1) })).optional(),
      /**
       * The names and votes as the official minutes give them. For `attendance-closure`, every member on the
       * attendance list, with the Yes votes those the closure leaves.
       */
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
  if (row.basis === 'attendance-closure') mismatch.push(...closureProblems(item.id, row));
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

type Row = Confirmations['confirmations'][number];

/**
 * An attendance-closure row must be fully determined by the minutes (ruling Q1, 2026-12-06): every member on the
 * attendance list has a vote in the row and no one else does; a Yes is shown present and not out of the room; a
 * No, abstention or recusal is named by the tally line; an absent member is shown absent, or present and named
 * out of the room by another official record; and the vote counts equal the printed tally. Names are compared
 * normalised (`normName`); a quote holds a name when it holds its printed surname as a word. Pure: the saved
 * texts themselves are checked by `local:trust --check`.
 */
export function closureProblems(id: string, row: Row): string[] {
  if (!row.attendance || !row.tally) return [`${id}: an attendance-closure row needs the printed tally and the attendance list`];
  const out: string[] = [];
  const { attendance, tally } = row;
  const key = (n: string) => normName(n);
  const present = new Set(attendance.present.map(key));
  const absent = new Set(attendance.absent.map(key));
  const left = new Set((row.left_room ?? []).map((l) => key(l.name)));
  for (const n of [...attendance.present, ...attendance.absent]) {
    if (!holdsWord(attendance.quote, surnameAsPrinted(n))) out.push(`${id}: the attendance quote does not hold ${n}`);
  }
  for (const n of attendance.present) if (absent.has(key(n))) out.push(`${id}: ${n} is shown both present and absent`);
  for (const l of row.left_room ?? []) if (!present.has(key(l.name))) out.push(`${id}: ${l.name} is named out of the room but the attendance list does not show them present`);
  const inRow = new Set(row.members.map((m) => key(m.name)));
  for (const n of [...attendance.present, ...attendance.absent]) if (!inRow.has(key(n))) out.push(`${id}: ${n} is on the attendance list but has no vote in the row`);
  const counts = { yes: 0, no: 0, abstain: 0 };
  for (const m of row.members) {
    const k = key(m.name);
    if (!present.has(k) && !absent.has(k)) { out.push(`${id}: ${m.name} has a vote in the row but is not on the attendance list`); continue; }
    if (m.vote === 'yes') {
      counts.yes += 1;
      if (!present.has(k)) out.push(`${id}: ${m.name} is yes but the attendance list does not show them present`);
      else if (left.has(k)) out.push(`${id}: ${m.name} is yes but is named out of the room`);
    } else if (m.vote === 'absent') {
      if (present.has(k) && !left.has(k)) out.push(`${id}: ${m.name} is absent but the attendance list shows them present, and no official record names them out of the room`);
    } else {
      if (m.vote === 'no') counts.no += 1;
      if (m.vote === 'abstain') counts.abstain += 1;
      if (!present.has(k)) out.push(`${id}: ${m.name} is ${m.vote} but the attendance list does not show them present`);
      if (!holdsWord(row.quote, surnameAsPrinted(m.name))) out.push(`${id}: ${m.name} is ${m.vote} but the tally line does not name them`);
    }
  }
  if (counts.yes !== tally.yes) out.push(`${id}: the closure gives ${counts.yes} yes but the minutes print Ayes: ${tally.yes}`);
  if (counts.no !== tally.no) out.push(`${id}: the row has ${counts.no} no but the minutes print Nays: ${tally.no}`);
  if (counts.abstain !== tally.abstain) out.push(`${id}: the row has ${counts.abstain} abstain but the minutes print Abstain: ${tally.abstain}`);
  return out;
}

/**
 * LR1 and LR4 as far as the inventory can tell: a record whose text was read, of the council's own, a named roll call,
 * on a topic, never a consent item (a consent item is a lead, and is not ACTION_ITEM_NAMED).
 * Whether the city holds a lever is judged at Stage 0, not here.
 */
export function countsUnderLocalRule(it: InventoryItem): boolean {
  return it.status === 'record' && it.text_read === true && it.record_type === 'ACTION_ITEM_NAMED' && it.own_item?.confirmed === true && it.topic_key !== 'none';
}
