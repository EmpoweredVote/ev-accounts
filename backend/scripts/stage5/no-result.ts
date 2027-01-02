/**
 * no-result: who on TODAY's roster has no result on a topic, and is there a reason on file for each of them? Run it before a
 * topic closes (STAGE5 step 7). check-explained.ts starts from the people WITH a result or a code file, so it cannot see these.
 *
 *   npx tsx --env-file=.env scripts/stage5/no-result.ts --topic <key> [--reasons <tsv>] [--tracker <s3-tracker>/searched/<key>.json] [--out <tsv>] [--pages <tsv>]
 *
 * Fossil fuels, 2026-12-27: the notes said "about 470 people have no result"; the tracker page said 913. The 470 was one
 * step's own list. Ten officials who stay in office were on no list; judged, eight got a result and a ninth soon after.
 *
 *   leaving    somebody else won the seat in the last 120 days, and this person won no seat: not written (ruling 2026-11-04).
 *              Not a person appointed after the election because the winner gave the seat up: they stay, so they need a result.
 *              (A Washington state representative was hidden on every topic for a day, 2026-12-31)
 *   reason     the reasons file has a line for the person: <politician_id> TAB <reason>. One line each; "a page we could not
 *              read" names the page. An office the topic is not asked of (courts, education boards) is a reason too
 *              A reason that says "leaving" in any wording counts only for a person whom our records do not show staying
 *   searched   the store records a search of their own words for this topic and season, and no reason is on file
 *   unsearched no search, no reason
 *   inactive   won a general election in the last 120 days, but the winner row names a record that is switched off, so no roster
 *              holds the person. Look for their second, active record: give THAT a result, then a reason line under the id printed
 *              here. (J.D. Ford, U.S. House, had none on six topics: the roster's gaps file named the row, nobody read it. 2026-12-30)
 *              The reason line silences this warning, not the fault: the seat shows no member from the day the term starts.
 * --tracker writes everybody without a result who was searched, for the tracker page ("searched, result not written yet").
 * It WRITES that file, and refuses one that is not such a list. It keeps the people the file already names who still have no result: older searches are not all in the store.
 * --pages writes every address that a reason names, with everyone who waits for it: the start of the list of pages to open with a
 * person (STAGE5 section 9). Healthcare closed twice with a list of one site while the reasons of 274 people named 194 closed pages (2026-12-31).
 * Reads the database and the store. Exit 0: everybody is leaving or has a reason. Exit 1: the others are named. Exit 2: nothing checked.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export type Group = 'leaving' | 'reason' | 'searched' | 'unsearched';
export type Search = { topic_key?: string; season?: number; subjects?: string[] };

/** A search of the person's own words. A look at roll calls or sponsor lists alone is not one. */
export function ownWordsSearch(searches: Search[], topic: string, season: number): boolean {
  return searches.some((s) => s.topic_key === topic && s.season === season
    && !(s.subjects?.length && s.subjects.every((x) => x === 'roll calls' || x === 'sponsor lists')));
}

/** Seats somebody else took: as many winners on file as the race has seats, and none of them is the person. */
export function seatLost(id: string, officeId: string | null, winners: { office_id: string; politician_id: string | null; seats: number }[], won: Set<string>, stay = new Set<string>()): boolean {
  if (won.has(id) || !officeId || stay.has(`${id} ${officeId}`)) return false;
  const here = winners.filter((w) => w.office_id === officeId);
  return here.length > 0 && here.length >= Math.max(1, ...here.map((w) => w.seats));
}

export type Term = { office_id: string; politician_id: string; after_election: boolean; term_end: string | null; successor: boolean };
/** Who keeps a seat that somebody else won: their term starts after that election, also when it has not begun yet, with no end date and no later term on file. */
export function stayers(terms: Term[]): Set<string> {
  return new Set(terms.filter((t) => t.after_election && !t.term_end && !t.successor).map((t) => `${t.politician_id} ${t.office_id}`));
}

/**
 * Does the reason say, in any wording, that the person is leaving or lost the seat? Broad on purpose: the records decide, not the
 * words. The first version knew three openings, and "leaves office; ..." hid three people who stay (same-sex-marriage, 2026-12-31).
 */
export function saysGone(reason: string): boolean {
  const said = reason.replace(/https?:\/\/\S+/g, '').replace(/^left out of the search:/i, '');
  return /\bleav(e|es|ing)\b|\bleft (or leaving )?((the|their|his|her) )?(office|seat|house|senate)\b|\b(lost|outgoing|departing)\b|\bseat (was )?won\b|\bretir(es|ed|ing)\b|\bresign(s|ed|ing)\b|\bterm ends?\b|\bdid not run\b|\bnot on (the|a) .*(ballot|ticket)\b/i.test(said);
}

export function groupOf(p: { lost: boolean; reason: string | undefined; searched: boolean; stays?: boolean }): Group {
  if (p.reason && !(p.stays && saysGone(p.reason))) return 'reason';
  if (p.lost) return 'leaving';
  return p.searched ? 'searched' : 'unsearched';
}

/** Winners whose record is switched off, without a result or a reason under that id: the roster cannot hold them. */
export function inactiveWinners<W extends { politician_id: string | null; is_active?: boolean | null }>(winners: W[], have: Set<string>, reasons: Map<string, string>): W[] {
  const seen = new Set<string>();
  return winners.filter((w) => {
    const id = w.politician_id;
    if (!id || w.is_active !== false || have.has(id) || reasons.has(id) || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/** Who the tracker page may call searched: today's searched people, and those its file already names who still have no result. */
export function trackerIds(left: { politician_id: string; searched: boolean }[], before: string[]): string[] {
  const kept = new Set(before);
  return left.filter((r) => r.searched || kept.has(r.politician_id)).map((r) => r.politician_id).sort();
}

/** The ids in a searched/<key>.json file. Any other file is refused: --tracker once replaced the hand-kept progress.json (2027-01-01). */
export function trackerFileIds(text: string, file: string): string[] {
  const d = JSON.parse(text) as { ids?: unknown } | null;
  const other = d && typeof d === 'object' ? Object.keys(d).filter((k) => !['_readme', 'asOf', 'ids'].includes(k)) : [];
  if (!d || !Array.isArray(d.ids) || other.length) throw new Error(`${file} is not a list of searched people, so it is not overwritten. --tracker takes <s3-tracker>/searched/<key>.json`);
  return d.ids as string[];
}

export function parseReasons(text: string): Map<string, string> {
  const m = new Map<string, string>();
  text.split('\n').forEach((l, i) => {
    if (!l.trim() || l.startsWith('politician_id')) return;
    const [id, ...rest] = l.split('\t');
    const why = rest.join(' ').trim();
    if (!/^[0-9a-f-]{36}$/.test(id) || !why) throw new Error(`reasons line ${i + 1}: needs a politician_id, a tab and a reason`);
    m.set(id, why);
  });
  return m;
}

/** address -> everyone whose reason names it, the address most people wait for first. */
export function waitingPages(reasons: Iterable<[string, string]>): [string, string[]][] {
  const m = new Map<string, string[]>();
  for (const [id, why] of reasons) {
    const urls = (why.match(/https?:\/\/[^\s"<>]+/g) ?? []).map((u) => u.replace(/[.,;]+$/, ''));
    for (const url of new Set(urls)) m.set(url, [...(m.get(url) ?? []), id]);
  }
  return [...m].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), known = ['--topic', '--reasons', '--tracker', '--out', '--pages'];
  const val = (k: string) => { const i = args.indexOf(k); return i < 0 ? undefined : args[i + 1]; };
  const bad = args.filter((a, i) => (i % 2 ? a.startsWith('--') : !known.includes(a)));
  const topic = val('--topic');
  if (bad.length || args.length % 2 || !topic) { console.error(`no-result.ts --topic <key> [--reasons <tsv>] [--tracker <json>] [--out <tsv>] [--pages <tsv>]${bad.length ? `; not understood: ${bad.join(' ')}` : ''}`); process.exit(2); }
  const { topicId, draftSeasonId } = await import('./batch-db.js');
  const { pool } = await import('../../src/lib/db.js');
  const { loadRoster, TERM_AHEAD_DAYS } = await import('../lib/stage5Roster.js');
  const { storePaths } = await import('../lib/sourceStore.js');
  const reasons = val('--reasons') ? parseReasons(readFileSync(val('--reasons')!, 'utf8')) : new Map<string, string>();
  const seasonId = await draftSeasonId(), tid = await topicId(topic);
  const season = Number(/\d+/.exec((await pool.query('select name from inform.seasons where id = $1', [seasonId])).rows[0]?.name ?? '')?.[0]);
  const roster = await loadRoster((s: string, p?: unknown[]) => pool.query(s, p as never), topic, () => {});
  const have = new Set((await pool.query('select politician_id::text p from inform.topic_research_outcomes where topic_id = $1 and season_id = $2', [tid, seasonId])).rows.map((r) => r.p as string));
  const winners = (await pool.query(`select r.office_id::text office_id, rc.politician_id::text politician_id, coalesce(r.seats, 1)::int seats,
           p.is_active, p.full_name, r.position_name
      from essentials.race_candidates rc join essentials.races r on r.id = rc.race_id join essentials.elections e on e.id = r.election_id
      left join essentials.politicians p on p.id = rc.politician_id
     where rc.result = 'won' and e.election_type <> 'primary' and e.election_date <= current_date and e.election_date >= current_date - 120`)).rows;
  const terms = (await pool.query(`select ot.office_id::text office_id, ot.politician_id::text politician_id, ot.term_end::text term_end,
           ot.term_start > (select max(e.election_date) from essentials.races r join essentials.elections e on e.id = r.election_id
              join essentials.race_candidates rc on rc.race_id = r.id and rc.result = 'won'
             where r.office_id = ot.office_id and e.election_type <> 'primary' and e.election_date <= current_date) after_election,
           exists (select 1 from essentials.office_terms x where x.office_id = ot.office_id and x.politician_id is distinct from ot.politician_id and x.term_start > ot.term_start) successor
      from essentials.office_terms ot
     where ot.office_id = any($1::uuid[]) and ot.politician_id is not null and (ot.term_start is null or ot.term_start <= current_date + $2::int) and (ot.term_end is null or ot.term_end >= current_date)`,
    [[...new Set(winners.map((w) => w.office_id).filter(Boolean))], TERM_AHEAD_DAYS])).rows as Term[];
  await pool.end();
  if (!roster.length || !have.size || !season) { console.error(`${topic}: roster ${roster.length}, results ${have.size}, season ${season}: nothing was checked`); process.exit(2); }
  const won = new Set<string>(winners.filter((w) => w.politician_id).map((w) => w.politician_id));
  const stay = stayers(terms);
  const store = storePaths(join(fileURLToPath(new URL('../../', import.meta.url)), 'data', 'source-store'));
  const left = roster.filter((r) => !have.has(r.politician_id)).map((r) => {
    const f = store.findings(r.politician_id);
    const searched = existsSync(f) && ownWordsSearch(JSON.parse(readFileSync(f, 'utf8')).searches ?? [], topic, season);
    const lost = r.leaving === 'yes' || seatLost(r.politician_id, r.office_id, winners, won, stay);
    return { ...r, searched, lost, group: groupOf({ lost, reason: reasons.get(r.politician_id), searched, stays: stay.has(`${r.politician_id} ${r.office_id}`) }) };
  });
  const n = (g: Group) => left.filter((r) => r.group === g).length;
  console.log(`${topic}: ${roster.length} on today's roster, ${left.length} without a result: ${n('leaving')} leaving, ${n('reason')} with a reason on file, ${n('searched')} searched without a reason, ${n('unsearched')} neither`);
  if (val('--tracker')) {
    const file = val('--tracker')!, before = existsSync(file) ? trackerFileIds(readFileSync(file, 'utf8'), file) : [];
    const ids = trackerIds(left, before);
    console.log(`tracker: ${ids.length} searched without a result (${left.filter((r) => r.searched).length} from the store, the rest already in the file)`);
    writeFileSync(file, JSON.stringify({ _readme: "Officials a finished search batch covered, from the source store. Only these may be called 'searched' on the page; anyone else without a result is 'no result yet'.", asOf: new Date().toISOString().slice(0, 10), ids }));
  }
  const here = left.filter((r) => r.group === 'reason').map((r) => [r.politician_id, reasons.get(r.politician_id)!] as [string, string]);
  const unbacked = left.filter((r) => r.group === 'reason' && !r.lost && saysGone(reasons.get(r.politician_id)!));
  if (unbacked.length) console.log(`LEAVING BY THE REASON ALONE: ${unbacked.length} people. No race result on file shows it, so look each up on an official page before the topic closes${val('--out') ? ': "reason only" in the last column of --out' : ' (--out <tsv> marks them)'}`);
  if (val('--out')) writeFileSync(val('--out')!, ['group\tpolitician_id\tname\toffice\tstate\tlevel\tsearched\tleaving_shown_by', ...left.map((r) => [r.group, r.politician_id, r.full_name, r.office ?? '', r.state ?? '', r.level, r.searched, r.lost ? 'records' : unbacked.includes(r) ? 'reason only' : ''].join('\t'))].join('\n') + '\n');
  const pages = waitingPages(here);
  if (pages.length) console.log(`PAGES NOBODY READ: ${new Set(pages.flatMap(([, ids]) => ids)).size} of these people wait for ${pages.length} addresses. ${val('--pages') ? `Written to ${val('--pages')}` : '--pages <tsv> writes them'}: they belong on the list of pages to open with a person (STAGE5 section 9)`);
  if (val('--pages')) writeFileSync(val('--pages')!, pages.map(([url, ids]) => `${url}\t${ids.join(' ')}\n`).join(''));
  const open = left.filter((r) => r.group === 'searched' || r.group === 'unsearched');
  for (const r of open.slice(0, 40)) console.log(`  NO REASON  ${r.politician_id}  ${r.full_name} (${r.state ?? 'US'}, ${r.office ?? ''}) ${r.group}`);
  if (open.length > 40) console.log(`  and ${open.length - 40} more: --out <tsv> writes them all`);
  const off = inactiveWinners(winners, have, reasons);
  for (const w of off) console.log(`  WINNER ON AN INACTIVE RECORD  ${w.politician_id}  ${w.full_name} (${w.position_name}): look for the active record of the same person. The app hides this one, so the seat stays empty when the term starts: get the records merged`);
  console.log(open.length || off.length ? 'NOT DONE: give each of them a result or a reason' : 'OK: everybody without a result is leaving or has a reason');
  process.exit(open.length || off.length ? 1 : 0);
}
