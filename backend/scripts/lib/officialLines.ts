/** The matching half of scripts/stage5/official-lines.ts: which saved official line answers which vote. No I/O. */
import type { OfficialLine } from '../../src/lib/officialRecordEvidence.js';

export interface Need { url: string; official: string; act: string; instrument?: string }
export interface RollCall { legiscan: string; date: string; yea: number; nay: number }
export interface PersonLine { url: string; line: string; parsed: OfficialLine }

/** `tallies`: "<url>|<bill>|<chamber>|<date>" -> "yea-nay" of the saved record. `csv`: legiscan-evidence.csv as written. */
export function takeOfficialLines(needs: Record<string, Need[]>, map: Record<string, RollCall>, csv: string,
  linesOf: Map<string, PersonLine[]>, tallies: Map<string, string>) {
  const calls = new Map(Object.entries(map).map(([k, v]) => [v.legiscan, { chamber: k.split('|')[1], ...v }]));
  const have = new Set(csv.split('\n').slice(1).map((l) => /^"?([^",]+)"?,"?[^",]+"?,"?([^",]+)"?,/.exec(l)).filter(Boolean).map((m) => `${m![1]}|${m![2]}`));
  const added: { name: string; url: string; line: string }[] = [];
  let left = 0;
  const out: Record<string, Need[]> = {};
  for (const [name, vs] of Object.entries(needs)) {
    out[name] = vs.map((v) => {
      if (have.has(`${name}|${v.url}`)) return v;
      const call = calls.get(v.url);
      const m = /^[A-Z]{2}-([A-Z]+)-(\d+)-/.exec(v.instrument ?? '');
      const hits = !call || !m ? [] : (linesOf.get(name) ?? []).filter(({ url, parsed: p }) => p.act !== 'sponsor'
        && p.bill === `${m[1]}${m[2]}` && p.date === call.date
        && (call.chamber === 'S' ? p.chamber === 'Senate' : p.chamber === 'House' || p.chamber === 'Assembly')
        && tallies.get(`${url}|${p.bill}|${p.chamber}|${p.date}`) === `${call.yea}-${call.nay}`);
      if (hits.length !== 1) { left += 1; return v; }
      // The merge pairs a line with its vote by person and page, so one page can answer only one vote per person.
      if (added.some((a) => a.name === name && a.url === hits[0].url)) throw new Error(`${name}: two votes on one saved page, ${hits[0].url}`);
      added.push({ name, url: hits[0].url, line: hits[0].line });
      return { ...v, url: hits[0].url };
    });
  }
  return { needs: out, added, left };
}
