/**
 * stage5RungCheck.ts — before a write: does the rung in a code still agree with the bills it cites, and which pages carry it?
 *
 * 11 state senators were saved on rung 3 while two blind readers had already read the bill they sponsored as rung 2: the
 * coders had seen an excerpt without the part that decides, and nobody compared the two (gun-policy, 2026-12-23).
 * `rungProblem` compares a placement that rests on the record alone with the topic's bill tables, and each cited bill's
 * row with the newest reading on file. Three things stop a write:
 *   - no cited Yes act stands at the code's rung, and at least one stands at another rung (or none has a rung at all);
 *   - a cited Yes act on the same side goes further than the code (the furthest act decides; needs the profile's `sides`);
 *   - two readers agreed on another rung for a cited bill than its table row holds, and the row was not settled since.
 * A placement that also rests on the person's own words, or on a letter they signed, is not compared: those may place them further than the vote.
 * A bill in no table, and a vote the row reads apart (`per_vote`), prove nothing either way, so they never refuse.
 *
 * A ruling can make a difference right (a floor vote that places nobody). Write it down, one line each, in
 * `<stage5>/rung-check-ok.tsv`: `<bill id | politician id><TAB><the ruling or reason>`. A line with no reason is refused.
 *
 * `rungCarrier` names what carries the rung. The dry run (verify-stance-research.ts) holds a row when none of it verified,
 * even if another page did (border-security, 2026-12-23). A vote's address changes on the way to the batch (a bill page
 * becomes a LegiScan roll call), so a bill is matched by its number in the verified address or line, never by address.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Finding } from './sourceStore.js';
import { LOCAL_LEVER_TOPICS, ownOrdinance, signedLetter, type Stage5Code } from './stage5Code.js';
import { actForBill, parseSides, sideOf, type Sides } from './stage5LadderHealth.js';

export type RungRow = { rung: number | null; per_vote?: unknown; settled_at?: string };
export type Reading = { rung: number | null; at: string; file: string };
export type RungContext = { table: Map<string, RungRow>; readings: Map<string, Reading>; ok: Map<string, string>; sides: Sides | null };

const YES = new Set(['yea', 'sponsor', 'author', 'signed']);
const TABLE = /^bill-table-[a-z]{2}\.json$/;
/** Folders of a reader run that hold altered bills or copies: never a reading of the real bill. */
const NOT_LIVE = /canary|tamper|control|replay|copy|bak/i;

function findReadings(dir: string, depth: number, out: Map<string, Reading>): void {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (depth > 0 && !NOT_LIVE.test(e.name)) findReadings(p, depth - 1, out); continue; }
    if (e.name !== 'decisions.jsonl') continue;
    const at = statSync(p).mtime.toISOString();
    for (const line of readFileSync(p, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      const d = JSON.parse(line) as { bill?: string; g0?: { kind?: string; answers?: string[] } };
      const a = d.g0?.kind === 'agree' ? d.g0.answers?.[0] : undefined;
      const m = a === 'no-rung' ? null : /^rung (\d)$/.exec(a ?? '');
      if (!d.bill || m === undefined || (m === null && a !== 'no-rung')) continue;
      const prev = out.get(d.bill);
      if (!prev || prev.at < at) out.set(d.bill, { rung: m ? Number(m[1]) : null, at, file: p });
    }
  }
}

/** Everything the comparison reads from a topic's stage5 folder. A folder with no bill table gives an empty one: nothing to compare. */
export function loadRungContext(stage5: string): RungContext {
  const table = new Map<string, RungRow>();
  for (const f of readdirSync(stage5).filter((n) => TABLE.test(n))) {
    const t = JSON.parse(readFileSync(join(stage5, f), 'utf8')) as { bills: Record<string, RungRow> };
    for (const [b, r] of Object.entries(t.bills)) table.set(b, r);
  }
  const readings = new Map<string, Reading>();
  if (table.size) findReadings(stage5, 3, readings);
  const ok = new Map<string, string>();
  const okFile = join(stage5, 'rung-check-ok.tsv');
  if (existsSync(okFile)) {
    readFileSync(okFile, 'utf8').split('\n').forEach((line, i) => {
      if (!line.trim() || line.startsWith('#')) return;
      const [key, why] = line.split('\t').map((x) => x.trim());
      if (!why) throw new Error(`${okFile}:${i + 1}: write <bill id or politician id><TAB><the ruling or reason>`);
      ok.set(key, why);
    });
  }
  const profile = join(stage5, 'topic-profile.json');
  const sides = existsSync(profile) ? (JSON.parse(readFileSync(profile, 'utf8')) as { sides?: string | null }).sides : null;
  return { table, readings, ok, sides: sides ? parseSides(sides) : null };
}

/** The cited records that count for the bill, one per bill: Yes acts, not gated, not a local record. */
function yesBills(code: Stage5Code, cited: Finding[]): { bill: string; url: string }[] {
  return cited.filter((f) => f.kind === 'record' && f.instrument_id && !f.local_record
    && YES.has(actForBill(f as Parameters<typeof actForBill>[0]) ?? '')
    && (f.gate_by_topic?.[code.topic_key] ?? 'none') === 'none').map((f) => ({ bill: f.instrument_id!, url: f.url }));
}

/** The person's own words, or a letter they signed: no bill table can judge them. */
const said = (f: Finding) => f.kind === 'own-words' || signedLetter(f);

const word = (r: number | null) => (r === null ? 'no rung' : `rung ${r}`);

/** Why this placement must not be written yet, or null. */
export function rungProblem(code: Stage5Code, cited: Finding[], ctx: RungContext): string | null {
  if (code.outcome !== 'seated' || code.value === undefined || ctx.ok.has(code.politician_id)) return null;
  if (!cited.length || cited.some((f) => f.kind !== 'record' || said(f))) return null;
  const fix = 'code the person again, or name the ruling that allows it in rung-check-ok.tsv';
  const bills = [...new Set(yesBills(code, cited).map((b) => b.bill))].filter((b) => !ctx.ok.has(b));
  for (const b of bills) {
    const row = ctx.table.get(b); const read = ctx.readings.get(b);
    if (!row || row.per_vote || !read || read.rung === row.rung || (row.settled_at ?? '') > read.at) continue;
    return `${b} stands at ${word(row.rung)} in the bill table, but two readers read it as ${word(read.rung)} (${read.file}, ${read.at.slice(0, 10)}): settle the bill first, or name the reason in rung-check-ok.tsv`;
  }
  if (bills.some((b) => !ctx.table.has(b) || ctx.table.get(b)!.per_vote)) return null;
  const at = bills.map((b) => ({ b, rung: ctx.table.get(b)!.rung }));
  if (!at.length) return null;
  const list = at.map((x) => `${x.b} ${word(x.rung)}`).join(', ');
  // A half value stands between two rungs; either neighbour supports it.
  const near = (r: number | null) => r !== null && Math.abs(r - code.value!) < 1;
  if (!at.some((x) => near(x.rung))) return `the code says ${word(code.value)}, but no cited bill stands there (${list}): ${fix}`;
  const side = ctx.sides && Number.isInteger(code.value) ? sideOf(ctx.sides, code.value) : undefined;
  if (side === undefined) return null;
  const outer = (r: number) => (Math.min(...ctx.sides![side]) < Math.min(...ctx.sides![side === 0 ? 1 : 0]) ? r < code.value! : r > code.value!);
  const further = at.filter((x) => x.rung !== null && sideOf(ctx.sides!, x.rung) === side && outer(x.rung));
  return further.length ? `the code says ${word(code.value)}, but a cited bill on the same side goes further (${further.map((x) => `${x.b} ${word(x.rung)}`).join(', ')}): ${fix}` : null;
}

/** What carries a placement's rung: the cited bills that stand at it with their pages, and the pages with the person's own words or their Yes on their body's own ordinance (ruling local.lr1). */
export type RungCarrier = { bills: string[]; pages: string[] };

/**
 * What carries the rung, or null when that cannot be told, so nothing is held on a guess. With a bill at the rung the own words beside it are named too: either one proves the placement.
 */
export function rungCarrier(code: Stage5Code, cited: Finding[], ctx: RungContext): RungCarrier | null {
  if (code.outcome !== 'seated' || code.value === undefined) return null;
  const alone = cited.filter((f) => said(f) || (LOCAL_LEVER_TOPICS.has(code.topic_key) && ownOrdinance(f)));
  const yes = yesBills(code, cited);
  const at = yes.filter((b) => { const r = ctx.table.get(b.bill); return r && !r.per_vote && r.rung === code.value; });
  const bills = [...new Set(at.map((b) => b.bill))];
  const pages = [...new Set([...at.map((b) => b.url), ...alone.map((f) => f.url)])];
  if (!bills.length && yes.some((b) => { const r = ctx.table.get(b.bill); return !r || !!r.per_vote; })) {
    // The table cannot say which bill holds the rung. When nothing else is cited, one of these acts or words carries it.
    if (yes.length + alone.length < cited.length) return null;
    return { bills: [...new Set(yes.map((b) => b.bill))], pages: [...new Set(cited.map((f) => f.url))] };
  }
  return bills.length || pages.length ? { bills, pages } : null;
}

/** An address without its archive.org prefix, scheme, www, fragment and closing slash. */
const plainUrl = (u: string) => u.trim().replace(/^https?:\/\/web\.archive\.org\/web\/[^/]+\//i, '').replace(/^https?:\/\/(www\.)?/i, '').replace(/#.*$/, '').replace(/\/$/, '').toLowerCase();

/** Bill kinds as records and addresses write them: `US-HJRES-104-2025` is "H.J.Res. 104" and "house-joint-resolution/104". */
const LONG: Record<string, string> = {
  hr: 'house bill', s: 'senate bill', hb: 'house bill', sb: 'senate bill', hjres: 'house joint resolution', sjres: 'senate joint resolution',
  hres: 'house resolution', sres: 'senate resolution', hconres: 'house concurrent resolution', sconres: 'senate concurrent resolution',
};

/** Does this text (an address, or a line of evidence) name the bill `<ST>-<KIND>-<NUMBER>-…-<YEAR>`? The year is not compared; Colorado prints it before the number ("HB23-1242"). */
export function namesBill(text: string, billId: string): boolean {
  // `CO-SB25-003-2025` holds the year in the kind; `PR-P-del-S-693-2022` holds words before it.
  // An older id has no hyphen before the number: `UT-HB349-2017`.
  const m = /^[A-Za-z]+-(?:[A-Za-z]+-)*?([A-Za-z]+)(?:\d{2})?-0*(\d+)-/.exec(billId) ?? /^[A-Za-z]{2}-([A-Za-z]+)0*(\d+)-\d{4}$/.exec(billId);
  if (!m) return false;
  const kind = m[1].toLowerCase();
  // A state may drop or add the B (Ohio "HB 9" is "H. B. No. 9", Massachusetts "HB 5" is "H.5").
  const kinds = [kind, LONG[kind], /^[hs]b$/.test(kind) ? kind[0] : undefined, /^[hsa]$/.test(kind) ? `${kind}b` : undefined].filter((k): k is string => !!k);
  if (billId.startsWith('US-')) kinds.push(...({ hr: ['hb'], s: ['sb'], hjres: ['hjr'], sjres: ['sjr'], hres: ['hr'], sres: ['sr'] }[kind] ?? [])); // LegiScan's names
  const flat = decodeURIComponent(text.replace(/%(?![0-9a-f]{2})/gi, ' ')).toLowerCase();
  return kinds.some((k) => new RegExp(`(?<![a-z])${[...k.replace(/ /g, '')].join('[^a-z0-9]*')}[^a-z0-9]*(?:no[^a-z0-9]*|\\d{2,4}[-_ ])?0*${m[2]}(?![-_]?\\d)`).test(flat));
}

/** Did a source that carries the rung verify? A bill counts when a verified address or a verified line on it names the bill. */
export function rungProven(c: RungCarrier, verified: { url: string; lines: string[] }[]): boolean {
  const pages = new Set(c.pages.map(plainUrl));
  return verified.some((v) => pages.has(plainUrl(v.url)) || c.bills.some((b) => [v.url, ...v.lines].some((t) => namesBill(t, b))));
}
