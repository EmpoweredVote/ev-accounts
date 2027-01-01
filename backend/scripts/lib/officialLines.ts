/** The matching half of scripts/stage5/official-lines.ts: which saved official line answers which vote. No I/O. */
import type { OfficialLine, OfficialPerson } from '../../src/lib/officialRecordEvidence.js';
import { lastNameOf } from '../../src/lib/researchVerifier.js';

/** An instrument that is one part of a bill: a floor amendment, or one vetoed item of a budget (OH-HB-96-ITEM-27-2025). */
const PART = /-(?:AMDT|ITEM)-/;

/**
 * The person a line is built for, with the verifier's own surname rule and never the table's last_name: the table splits
 * "Gay Lynn Bennion" into "Gay" and "Lynn Bennion", so no line was offered for a vote the verifier passes (2026-12-27).
 */
export const officialPerson = (politicianId: string, fullName: string): OfficialPerson => ({ fullName, lastName: lastNameOf(fullName), politicianId });

/** `call`: the vote's key in rollcall-map.json, for a state that files every roll call of a bill under one address (Washington). */
export interface Need { url: string; official: string; act: string; instrument?: string; call?: string }
export interface RollCall { legiscan: string; date: string; yea: number; nay: number }
export interface PersonLine { url: string; line: string; parsed: OfficialLine }

/**
 * A sponsorship state_legiscan.py left on the legislature's own bill page (sponsor-own-page.json: name, page, bill id, act)
 * joins the needs when a saved sponsor list names that bill. South Dakota's bill page is a script shell and the bill text
 * prints only the lead sponsor (HB 1163 of 2023: 14 people held), so no other step can give such a person a line.
 */
export function withOwnPages(needs: Record<string, Need[]>, own: [string, string, string, string][], sponsored: Map<string, string>): Record<string, Need[]> {
  const listed = new Set(sponsored.values());
  const out = Object.fromEntries(Object.entries(needs).map(([n, vs]) => [n, [...vs]]));
  for (const [name, url, instrument, act] of own) {
    if (!listed.has(instrument)) continue;
    const mine = out[name] ??= [];
    if (!mine.some((v) => v.instrument === instrument && v.act === act)) mine.push({ url, official: url, act, instrument });
  }
  return out;
}

/** The bill as a saved record prints it: MI-HJR-6-2005 -> HJR6. Michigan names a joint resolution by letter: MI-HJRU-2004 -> HJRU. */
const billOf = (instrument: string): string | null => {
  const n = /^[A-Z]{2}-([A-Z]+)-(\d+)-/.exec(instrument);
  if (n) return `${n[1]}${n[2]}`;
  const l = /^[A-Z]{2}-([HS]JR)-?([A-Z]{1,2})-\d{4}$/.exec(instrument);
  return l && `${l[1]}${l[2]}`;
};

const VOTES = ['yea', 'nay', 'abstain'];

/**
 * `tallies`: "<url>|<bill>|<chamber>|<date>" -> "yea-nay" of the saved record. `csv`: legiscan-evidence.csv as written.
 * `sponsored`: "<url>|<bill>|<chamber>" -> the store's bill id, from the saved record. A sponsor list prints no date and a
 * bill number comes back every session, so a sponsorship is matched on that id and never on the number alone.
 * `signed`: "<name>|<the store's bill id>" -> a governor's line for signing that bill, already verified against their dated term.
 */
export function takeOfficialLines(needs: Record<string, Need[]>, map: Record<string, RollCall>, csv: string,
  linesOf: Map<string, PersonLine[]>, tallies: Map<string, string>, sponsored = new Map<string, string>(), voted = new Map<string, string>(),
  signed = new Map<string, { url: string; line: string }>()) {
  const calls = new Map(Object.entries(map).map(([k, v]) => [v.legiscan, { chamber: k.split('|')[1], ...v }]));
  // A name can hold a comma or quote marks ("Luther H. Cifers, III"), so a quoted field is read whole.
  const field = (q: string | undefined, bare: string | undefined) => q === undefined ? bare : q.replace(/""/g, '"');
  const have = new Set(csv.split('\n').slice(1)
    .map((l) => /^(?:"((?:[^"]|"")*)"|([^",]*)),(?:"[^"]*"|[^",]*),(?:"([^"]*)"|([^",]*)),/.exec(l)).filter((m) => m !== null)
    .map((m) => `${field(m[1], m[2])}|${field(m[3], m[4])}`));
  const added: { name: string; url: string; line: string }[] = [];
  let left = 0;
  const out: Record<string, Need[]> = {};
  for (const [name, vs] of Object.entries(needs)) {
    out[name] = vs.map((v) => {
      if (have.has(`${name}|${v.url}`)) return v;
      const mine = linesOf.get(name) ?? [];
      const one = v.call ? map[v.call] : undefined;
      const call = v.call ? one && { chamber: v.call.split('|')[1], ...one } : calls.get(v.url);
      const bill = billOf(v.instrument ?? '');
      const signature = v.act === 'signed' ? signed.get(`${name}|${v.instrument}`) : undefined;
      const hits: { url: string; line: string }[] = v.act === 'signed' ? (signature ? [signature] : []) : !bill ? [] : !VOTES.includes(v.act)
        ? mine.filter(({ url, parsed: p }) => p.act === 'sponsor' && sponsored.get(`${url}|${p.bill}|${p.chamber}`) === v.instrument)
        : !call ? [] : mine.filter(({ url, parsed: p }) => p.act !== 'sponsor'
          && p.bill === bill && p.date === call.date
          && (call.chamber === 'S' ? p.chamber === 'Senate' : p.chamber === 'House' || p.chamber === 'Assembly')
          && tallies.get(`${url}|${p.bill}|${p.chamber}|${p.date}`) === `${call.yea}-${call.nay}`
          // a saved vote on an amendment never stands for the vote on the bill
          && !PART.test(voted.get(`${url}|${p.bill}|${p.chamber}|${p.date}`) ?? ''));
      if (hits.length !== 1) { left += 1; return v; }
      // The merge pairs a line with its vote by person and page, so one page can answer only one vote per person.
      if (added.some((a) => a.name === name && a.url === hits[0].url)) throw new Error(`${name}: two votes on one saved page, ${hits[0].url}`);
      added.push({ name, url: hits[0].url, line: hits[0].line });
      return { ...v, url: hits[0].url };
    });
  }
  return { needs: out, added, left };
}

export type Unmapped = [name: string, page: string, instrument: string, why: string];

/**
 * A vote older than the LegiScan datasets on disk never becomes a need: state_legiscan.py leaves it in unmapped.json as
 * "yea: 0 LegiScan roll calls on 2019-03-27 with 28-7" (Idaho, 2026-12-24: 102 votes of 2019 to 2024). When the person's own
 * line on a saved page has that bill, day and tally, the vote joins the needs with that line. The side is not checked here:
 * legiscan_merge.py compares it with the finding and stops on a difference. A vote on a floor amendment waits there too, as
 * "nay: an amendment's roll call in the House on 2013-04-04 with 103-43" (Texas House budget amendments, 2026-12-30); it is
 * answered only by a record that names that amendment (or that vetoed item) as its `instrument` (`voted`: "<url>|<bill>|<chamber>|<date>" -> id). So does a final vote
 * when LegiScan's roll calls of that day and tally are all labelled as something else ("yea: 2 LegiScan roll calls on 2023-10-12
 * with 18-13, none on third reading in the Senate", Texas SB 1); any other tie stays unmapped. Run it after takeOfficialLines, with its `needs`.
 */
export function takeUnmapped(needs: Record<string, Need[]>, unmapped: Unmapped[], linesOf: Map<string, PersonLine[]>, tallies: Map<string, string>, voted = new Map<string, string>()) {
  const out = Object.fromEntries(Object.entries(needs).map(([n, vs]) => [n, [...vs]]));
  const added: { name: string; url: string; line: string }[] = [];
  const left = unmapped.filter(([name, official, instrument, why]) => {
    const amendment = PART.test(instrument);
    const w = amendment ? /^(yea|nay|abstain): (?:an amendment|a vetoed item)'s roll call in the (?<ch>House|Senate) on (\d{4}-\d{2}-\d{2}) with (\d+-\d+)$/.exec(why)
      : /^(yea|nay|abstain): (?<ch>)0 LegiScan roll calls on (\d{4}-\d{2}-\d{2}) with (\d+-\d+)$/.exec(why)
        ?? /^(yea|nay|abstain): (?=.* in the (?<ch>House|Senate)$)\d+ LegiScan roll calls on (\d{4}-\d{2}-\d{2}) with (\d+-\d+), none on third reading in the \w+$/.exec(why);
    const bill = billOf(instrument);
    const hits = !w || !bill ? [] : (linesOf.get(name) ?? []).filter(({ url, parsed: p }) => p.act !== 'sponsor' && p.bill === bill
      && p.date === w[3] && tallies.get(`${url}|${p.bill}|${p.chamber}|${p.date}`) === w[4]
      && (!w.groups!.ch || (p.chamber === 'Assembly' ? 'House' : p.chamber) === w.groups!.ch)
      && (amendment ? voted.get(`${url}|${p.bill}|${p.chamber}|${p.date}`) === instrument : !PART.test(voted.get(`${url}|${p.bill}|${p.chamber}|${p.date}`) ?? '')));
    if (hits.length !== 1) return true;
    const mine = out[name] ??= [];
    // The merge pairs a line with its vote by person and page, so one page can answer only one vote per person.
    if (mine.some((v) => v.url === hits[0].url)) throw new Error(`${name}: two votes on one saved page, ${hits[0].url}`);
    mine.push({ url: hits[0].url, official, act: w![1], instrument });
    added.push({ name, url: hits[0].url, line: hits[0].line });
    return false;
  });
  return { needs: out, added, left };
}

/**
 * Hosts of the saved records that a state batch's `official_host` leaves out. The recipe only asks for the votes cited on a
 * listed host, so with the journals' host missing the votes cited there get no line from LegiScan or from the saved pages, and
 * nothing fails (Arizona az-01, 2026-12-30: five people whose only evidence was such votes were sent back to research). `state_legiscan.py` matches a
 * host as a part of the address, so this does too. Other modes answer such votes from unmapped.json and need no listing.
 */
export function unlistedHosts(recordUrls: Iterable<string>, officialHost: string, votes: string): string[] {
  if (votes !== 'legiscan-plan') return [];
  const listed = officialHost.split(',').map((h) => h.trim()).filter(Boolean);
  const hosts = new Set([...recordUrls].map((u) => new URL(u).hostname));
  return [...hosts].filter((h) => !listed.some((l) => h.includes(l))).sort();
}
