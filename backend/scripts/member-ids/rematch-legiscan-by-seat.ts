/**
 * rematch-legiscan-by-seat.ts — re-check every name-made LegiScan link by SEAT (task ID-3, ADR 0009). Read-only.
 *
 *   npx tsx scripts/member-ids/rematch-legiscan-by-seat.ts --ds <LegiScan dataset root> \
 *       --os <Open States extracts dir, e.g. …/openstates/extracts/2026-11> --out <file.tsv> \
 *       [--states CA,KS] [--all-methods] [--plant <legiscan id>=<politician uuid>]
 *
 * WHY. The LegiScan importer linked LegiScan people to our politicians by name (4,093 rows on 2026-12-03). A name
 * is not identity: five California senators' ids sat on Assembly members (fixed 2026-11-20). This tool gives each
 * name-made row a verdict from evidence that is not the name.
 *
 * TWO METHODS, chosen per state by what is on disk (no LegiScan query is ever made):
 *   seat   LegiScan people files (`<ds>/<ST>-<session>/…/people/*.json`, real sessions only: ids < 900000; the
 *          900001+ folders are convert.py's Open States copies with made-up people ids). Each record has the
 *          person's chamber and district. CONFIRMED when one of the person's LegiScan seats equals a seat our
 *          politician holds or held (office_terms, legislative_service); CONFLICTS when none does.
 *   bills  For states with no LegiScan people file on disk: the bills our politician is credited with through
 *          LegiScan (primary sponsor or cosponsor) are looked up in the Open States extract, which names each
 *          bill's sponsors by Open States person id. CONFIRMED when the Open States person whose bills overlap
 *          most with those (Jaccard) is the politician's own Open States id, which was matched by seat
 *          (memberIdSync). CONFLICTS when another person overlaps clearly and the politician's own id barely.
 *          Primary sponsors are compared first; every sponsor only when that gives no verdict. (legiscanSeatCheck.ts)
 * Anything else is CANNOT TELL, with the reason.
 *
 * CONTROLS. --plant <id>=<uuid> moves one link to another politician IN MEMORY before the check; the row must then
 * come out "conflicts". The count of rows examined is printed per state.
 *
 * Output: one TSV row per LegiScan map row examined. Exit 0 done; 1 error.
 */
import { existsSync, globSync, readFileSync, writeFileSync } from 'node:fs';
import { missingExtract } from '../lib/openStatesExtract.js';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { flag, flags, hasFlag, loadBackendEnv } from '../lib/cliEnv.js';
import { sessionFolders } from '../../src/lib/legiscan/sessionDoor.js';
import {
  billKey, billsVerdict, parseLegiscanSeat, sponsorTotals, parseOurSeat, seatsAgree, seatText, type Chamber, type Seat,
} from '../../src/lib/legiscanSeatCheck.js';

loadBackendEnv(resolve(dirname(fileURLToPath(import.meta.url)), '..', '..'));

/** pid: the politician the row names. creditPid: the politician whose bills, votes and sponsorships came in through
 * this id (the same person, except for a --plant, which moves the claim but not the records). */
interface MapRow { id: string; pid: string; creditPid: string; idValue: string; method: string; source: string; fullName: string; state: string | null }
interface LsRecord { year: number; session: string; role: string; district: string; name: string; seat: Seat | null }
interface OurSeat { seat: Seat | null; text: string; from: string }
export interface Verdict { verdict: 'confirmed' | 'conflicts' | 'cannot tell'; method: 'seat' | 'bills' | 'seat+bills' | '-'; detail: string; legiscan: string; ours: string }

/** Every real LegiScan people record on disk for one state: id → records, newest session first. */
function readPeople(ds: string, st: string): { people: Map<number, LsRecord[]>; sessions: string[] } {
  const people = new Map<number, LsRecord[]>();
  const sessions: string[] = [];
  for (const dir of sessionFolders(st, ds)) {
    const sid = Number(basename(dir).split('-').pop());
    if (!Number.isInteger(sid) || sid >= 900000) continue; // convert.py copies: made-up people ids
    const metaPath = join(dir, '.legiscan.json');
    const meta = existsSync(metaPath) ? JSON.parse(readFileSync(metaPath, 'utf8')) : {};
    const files = globSync(join(dir, '*', '*', 'people', '*.json'));
    if (!files.length) continue;
    const year = Number(meta.year_end ?? meta.year_start ?? (files[0].match(/\/(\d{4})(?:-\d{4})?_/)?.[1] ?? 0));
    sessions.push(`${sid}(${year})`);
    for (const f of files) {
      const p = JSON.parse(readFileSync(f, 'utf8')).person;
      const rec: LsRecord = { year, session: String(sid), role: p.role, district: p.district ?? '', name: p.name, seat: parseLegiscanSeat(p.role ?? '', p.district ?? '') };
      people.set(p.people_id, [...(people.get(p.people_id) ?? []), rec]);
    }
  }
  for (const recs of people.values()) recs.sort((a, b) => b.year - a.year || Number(b.session) - Number(a.session));
  return { people, sessions };
}

export function seatVerdict(recs: LsRecord[] | undefined, ours: OurSeat[]): Verdict {
  const oursText = ours.map((o) => `${o.text} (${o.from})`).join('; ') || '(none)';
  if (!recs?.length) return { verdict: 'cannot tell', method: 'seat', detail: 'no LegiScan people file on disk names this id', legiscan: '', ours: oursText };
  const newest = recs[0];
  const lsText = `${newest.name}: ${newest.role} ${newest.district || '(no district)'} in ${newest.session}`;
  const seated = recs.filter((r) => r.seat);
  if (!seated.length) return { verdict: 'cannot tell', method: 'seat', detail: 'LegiScan records carry no legislative seat', legiscan: lsText, ours: oursText };
  if (!ours.length) return { verdict: 'cannot tell', method: 'seat', detail: 'we hold no legislative seat for this politician', legiscan: lsText, ours: oursText };
  let unknown = false;
  for (const r of seated) {
    for (const o of ours) {
      const a = seatsAgree(r.seat, o.seat);
      if (a === 'agree') {
        const which = r === newest ? 'newest LegiScan session' : `older LegiScan session ${r.session}`;
        return { verdict: 'confirmed', method: 'seat', detail: `${seatText(r.seat)} = ${o.text} (${o.from}); ${which}`, legiscan: lsText, ours: oursText };
      }
      if (a === 'unknown') unknown = true;
    }
  }
  if (unknown) return { verdict: 'cannot tell', method: 'seat', detail: 'a seat could not be read on one side', legiscan: lsText, ours: oursText };
  const lsChambers = new Set(seated.map((r) => r.seat!.chamber));
  const ourChambers = new Set(ours.map((o) => o.seat?.chamber).filter(Boolean) as Chamber[]);
  const sameChamber = [...lsChambers].some((c) => ourChambers.has(c));
  return {
    verdict: 'conflicts', method: 'seat',
    detail: `${sameChamber ? 'same chamber, other district' : 'other chamber'}: LegiScan ${[...new Set(seated.map((r) => seatText(r.seat)))].join(' / ')}`,
    legiscan: lsText, ours: oursText,
  };
}

/** Open States extract → "<billKey>|<year>" → sponsor person ids: every sponsor, and primary sponsors only. */
function readOpenStatesSponsors(dir: string): { all: Map<string, Set<string>>; primary: Map<string, Set<string>> } {
  const tsv = (f: string) => {
    const [head, ...lines] = readFileSync(join(dir, f), 'utf8').split('\n').filter(Boolean);
    const cols = head.split('\t');
    return lines.map((l) => { const v = l.split('\t'); return Object.fromEntries(cols.map((c, i) => [c, v[i] === '\\N' ? '' : v[i]])); });
  };
  const sessYear = new Map(tsv('legislativesession.tsv').map((s) => [s.id, Number((s.start_date || s.identifier).slice(0, 4))]));
  const bills = new Map<string, string>();
  for (const b of tsv('bill.tsv')) {
    const y = Number((b.first_action_date || '').slice(0, 4)) || sessYear.get(b.legislative_session_id) || 0;
    bills.set(b.id, `${billKey(b.identifier)}|${y}`);
  }
  const all = new Map<string, Set<string>>();
  const primary = new Map<string, Set<string>>();
  const add = (m: Map<string, Set<string>>, k: string, p: string) => (m.get(k) ?? m.set(k, new Set()).get(k)!).add(p);
  for (const s of tsv('billsponsorship.tsv')) {
    if (!s.person_id) continue;
    const k = bills.get(s.bill_id);
    if (!k) continue;
    add(all, k, s.person_id);
    if (s.primary === 't') add(primary, k, s.person_id);
  }
  return { all, primary };
}

async function main(): Promise<number> {
  const argv = process.argv;
  const ds = flag(argv, '--ds');
  const osDir = flag(argv, '--os');
  const out = flag(argv, '--out');
  const only = flag(argv, '--states')?.toUpperCase().split(',');
  const allMethods = hasFlag(argv, '--all-methods');
  const plants = flags(argv, '--plant').map((p) => { const [id, to] = p.split('='); return { id, to }; });
  if (!ds || !osDir || !out) throw new Error('usage: --ds <root> --os <extracts dir> --out <tsv> [--states ..] [--all-methods] [--plant id=uuid]');

  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  const c = await pool.connect();
  try {
    await c.query('BEGIN READ ONLY');
    const { rows: mr } = await c.query(
      `SELECT m.id::text, m.politician_id::text AS pid, m.id_value, m.match_method, coalesce(m.source,'') AS source, p.full_name,
              (SELECT min(upper(d.state)) FROM essentials.office_terms ot JOIN essentials.offices o ON o.id = ot.office_id
                 JOIN essentials.districts d ON d.id = o.district_id
                WHERE ot.politician_id = m.politician_id AND d.district_type IN ('STATE_UPPER','STATE_LOWER','STATE_EXEC')) AS st
         FROM essentials.legislative_politician_id_map m JOIN essentials.politicians p ON p.id = m.politician_id
        WHERE m.id_type = 'legiscan' ${allMethods ? '' : `AND m.match_method = 'name'`}`);
    const { rows: al } = await c.query(
      `SELECT politician_id::text AS pid, id_value FROM essentials.legislative_politician_id_map WHERE id_type = 'legiscan'`);
    const allLegiscanIds = al.map((r) => ({ pid: r.pid as string, idValue: r.id_value as string }));
    const rows: MapRow[] = mr.map((r) => ({ id: r.id, pid: r.pid, creditPid: r.pid, idValue: r.id_value, method: r.match_method, source: r.source, fullName: r.full_name, state: r.st }));

    for (const { id, to } of plants) {
      const r = rows.find((x) => x.idValue === id);
      if (!r) throw new Error(`--plant: legiscan id ${id} is not among the rows examined`);
      const { rows: [p] } = await c.query(`SELECT full_name FROM essentials.politicians WHERE id = $1`, [to]);
      if (!p) throw new Error(`--plant: politician ${to} does not exist`);
      console.log(`PLANTED (in memory only): legiscan ${id} moved from ${r.fullName} to ${p.full_name}`);
      r.pid = to; r.fullName = `${p.full_name} [PLANTED]`;
    }
    const pids = [...new Set(rows.flatMap((r) => [r.pid, r.creditPid]))];

    const { rows: sr } = await c.query(
      `SELECT ot.politician_id::text AS pid, CASE d.district_type WHEN 'STATE_UPPER' THEN 'upper' ELSE 'lower' END AS ch,
              coalesce(d.label,'') AS label, coalesce(substring(d.ocd_id from '[^:]+$'),'') AS tail,
              CASE WHEN ot.term_end IS NULL OR ot.term_end >= current_date THEN 'current term' ELSE 'past term' END AS src
         FROM essentials.office_terms ot JOIN essentials.offices o ON o.id = ot.office_id JOIN essentials.districts d ON d.id = o.district_id
        WHERE ot.politician_id = ANY($1::uuid[]) AND d.district_type IN ('STATE_UPPER','STATE_LOWER')
       UNION
       SELECT ls.politician_id::text, ls.chamber, coalesce(ls.district_label,''), '', 'legislative_service'
         FROM essentials.legislative_service ls WHERE ls.politician_id = ANY($1::uuid[]) AND ls.chamber IN ('upper','lower')`, [pids]);
    const seats = new Map<string, OurSeat[]>();
    for (const r of sr) {
      // Massachusetts ocd tails are a running count, not the district: never fall back to them there.
      const s = parseOurSeat(r.ch, r.label, r.label ? '' : r.tail);
      const text = `${r.ch} ${r.label || r.tail}`;
      const list = seats.get(r.pid) ?? [];
      if (!list.some((x) => x.text === text && x.from === r.src)) list.push({ seat: s, text, from: r.src });
      seats.set(r.pid, list);
    }

    const { rows: or } = await c.query(
      `SELECT politician_id::text AS pid, id_value FROM essentials.legislative_politician_id_map
        WHERE id_type = 'openstates' AND match_method IN ('seat','id_crosswalk','manual') AND politician_id = ANY($1::uuid[])`, [pids]);
    const ocd = new Map<string, Set<string>>();
    for (const r of or) (ocd.get(r.pid) ?? ocd.set(r.pid, new Set()).get(r.pid)!).add(r.id_value);

    const byState = new Map<string, MapRow[]>();
    for (const r of rows) {
      const st = r.state ?? '??';
      if (only && !only.includes(st)) continue;
      byState.set(st, [...(byState.get(st) ?? []), r]);
    }

    const oursOf = (pid: string) => (seats.get(pid) ?? []).map((o) => `${o.text} (${o.from})`).join('; ') || '(none)';
    // Bills are credited to a POLITICIAN, not to an id: with two LegiScan ids on one person (Kansas senator Mike
    // Thompson holds 21512 and, almost surely, the House member's 24862) the bills of both ids are mixed and the
    // stronger one would confirm the other. The seat method reads each id's own people record and has no such gap.
    const idsPerPolitician = new Map<string, number>();
    for (const r of allLegiscanIds) idsPerPolitician.set(r.pid, (idsPerPolitician.get(r.pid) ?? 0) + 1);

    const billsVerdicts = async (list: MapRow[], osPath: string): Promise<Map<string, Verdict>> => {
      const os = readOpenStatesSponsors(osPath);
      const { rows: br } = await c.query(
        `SELECT x.pid, b.number, extract(year FROM b.introduced_at)::int AS y, 'p' AS kind
           FROM (SELECT unnest($1::uuid[]) AS pid) x
           JOIN essentials.legislative_bills b ON b.sponsor_id = x.pid AND b.source = 'legiscan'
         UNION
         SELECT x.pid, b.number, extract(year FROM b.introduced_at)::int, 'c'
           FROM (SELECT unnest($1::uuid[]) AS pid) x
           JOIN essentials.legislative_bill_cosponsors bc ON bc.politician_id = x.pid
           JOIN essentials.legislative_bills b ON b.id = bc.bill_id AND b.source = 'legiscan'`, [list.map((r) => r.creditPid)]);
      const allBills = new Map<string, Set<string>>();
      const primBills = new Map<string, Set<string>>();
      const add = (m: Map<string, Set<string>>, k: string, v: string) => (m.get(k) ?? m.set(k, new Set()).get(k)!).add(v);
      for (const b of br) {
        if (!b.y) continue;
        add(allBills, b.pid, `${billKey(b.number)}|${b.y}`);
        if (b.kind === 'p') add(primBills, b.pid, `${billKey(b.number)}|${b.y}`);
      }
      // Open States bills are counted only over the years our LegiScan bills cover (and the year after, for bills
      // filed in December), so a long career in Open States does not dilute the overlap.
      const years = new Set<number>();
      for (const b of br) if (b.y) { years.add(b.y); years.add(b.y + 1); }
      const totalsAll = sponsorTotals(os.all, years);
      const totalsPrim = sponsorTotals(os.primary, years);
      const out = new Map<string, Verdict>();
      for (const row of list) {
        const held = idsPerPolitician.get(row.creditPid) ?? 0;
        if (held > 1) {
          out.set(row.id, { verdict: 'cannot tell', method: 'bills', detail: `politician holds ${held} LegiScan ids; bills cannot tell which came through which`, legiscan: '', ours: oursOf(row.pid) });
          continue;
        }
        const own = ocd.get(row.pid) ?? new Set<string>();
        // Primary sponsors first: a bill has few, so they tell people apart even where a whole caucus cosponsors.
        // Every sponsor only when the primary test gives no verdict.
        const prim = billsVerdict(primBills.get(row.creditPid) ?? [], os.primary, totalsPrim, own);
        const bv = prim.verdict !== 'unknown' ? prim : billsVerdict(allBills.get(row.creditPid) ?? [], os.all, totalsAll, own);
        out.set(row.id, {
          verdict: bv.verdict === 'unknown' ? 'cannot tell' : bv.verdict, method: 'bills',
          detail: `${bv === prim ? 'primary sponsors' : 'all sponsors'}: ${bv.reason}${bv === prim ? '' : ` [primary sponsors: ${prim.reason}]`}`,
          legiscan: `${bv.total} LegiScan-credited bills, ${bv.found} found in Open States`, ours: oursOf(row.pid),
        });
      }
      return out;
    };

    const results: { row: MapRow; st: string; v: Verdict }[] = [];
    console.log('state  method  examined  confirmed  conflicts  cannot-tell  (sources)');
    for (const st of [...byState.keys()].sort()) {
      const list = byState.get(st)!;
      const { people, sessions } = st === '??' ? { people: new Map(), sessions: [] } : readPeople(ds, st);
      let method = '-';
      let note = '';
      const osPath = join(osDir, st.toLowerCase());
      const away = st === '??' ? null : missingExtract(osPath);
      if (away) throw new Error(away); // never fall back to a weaker method because a folder is in storage
      const haveOs = st !== '??' && existsSync(join(osPath, 'billsponsorship.tsv'));
      if (sessions.length) {
        method = 'seat'; note = `LegiScan sessions ${sessions.sort().join(' ')}`;
        const seatV = new Map(list.map((row) => [row.id, seatVerdict(people.get(Number(row.idValue)), seats.get(row.pid) ?? [])]));
        // A seat that does not confirm is checked again through bills where Open States data exists: a member who
        // moved chamber or whose district was redrawn has a LegiScan seat we hold no record of (WA, 2026-12-05).
        const recheck = haveOs ? list.filter((row) => seatV.get(row.id)!.verdict !== 'confirmed') : [];
        const billV = recheck.length ? await billsVerdicts(recheck, osPath) : new Map<string, Verdict>();
        if (recheck.length) note += `; ${recheck.length} rechecked by bills`;
        for (const row of list) {
          const sv = seatV.get(row.id)!;
          const bv = billV.get(row.id);
          let v = sv;
          if (bv?.verdict === 'confirmed') v = { ...bv, method: 'seat+bills', detail: `bills: ${bv.detail}; seat: ${sv.verdict}, ${sv.detail}`, legiscan: sv.legiscan };
          else if (bv) v = { ...sv, detail: `${sv.detail}; bills: ${bv.verdict}, ${bv.detail}` };
          results.push({ row, st, v });
        }
      } else if (haveOs) {
        method = 'bills'; note = `Open States ${osPath}`;
        const billV = await billsVerdicts(list, osPath);
        for (const row of list) results.push({ row, st, v: billV.get(row.id)! });
      } else {
        note = 'no LegiScan people file and no Open States extract on disk';
        for (const row of list) results.push({ row, st, v: { verdict: 'cannot tell', method: '-', detail: note, legiscan: '', ours: '' } });
      }
      const mine = results.filter((r) => r.st === st);
      const n = (v: string) => mine.filter((r) => r.v.verdict === v).length;
      console.log(`${st.padEnd(5)}  ${method.padEnd(6)}  ${String(mine.length).padStart(8)}  ${String(n('confirmed')).padStart(9)}  ${String(n('conflicts')).padStart(9)}  ${String(n('cannot tell')).padStart(11)}  (${note})`);
    }
    await c.query('ROLLBACK');

    const n = (v: string) => results.filter((r) => r.v.verdict === v).length;
    console.log(`TOTAL  examined ${results.length}: confirmed ${n('confirmed')}, conflicts ${n('conflicts')}, cannot tell ${n('cannot tell')}`);
    const esc = (s: string) => s.replace(/[\t\n]/g, ' ');
    writeFileSync(out, ['map_row_id\tstate\tlegiscan_id\tpolitician_id\tfull_name\tmatch_method\tverdict\tmethod\tdetail\tlegiscan\tours',
      ...results.map(({ row, st, v }) => [row.id, st, row.idValue, row.pid, row.fullName, row.method, v.verdict, v.method, v.detail, v.legiscan, v.ours].map(esc).join('\t'))].join('\n') + '\n');
    console.log(`wrote ${out}`);
    return 0;
  } finally {
    c.release();
    await pool.end();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then((code) => process.exit(code), (e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
}
