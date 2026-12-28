/**
 * Does every stored own-words passage cited to Ballotpedia stand in a completed Candidate Connection survey?
 *   npx tsx scripts/stage5/check-survey-passages.ts --topic <key> --pages <abs dir>[,<abs dir>…] [--ids <abs file>]
 * --pages: folders with saved page text, named <first 24 of sha256(url without #)>.txt or <sha1(url)>.txt.
 * --ids: only these politician ids, one a line.
 *
 * WHY. Ballotpedia may be cited only for a survey answer (RULINGS.md, 2026-11-02). The stance gate checks that for
 * seated rows, but a "fits no rung" row never passes the gate, and a script had put #Campaign_themes on every
 * Ballotpedia link. On 2026-12-24 that let in campaign-site text Ballotpedia only reprints. Run this after storing
 * findings and before the readers. The rule itself is lib/candidate-connection.mjs; this only applies it to the store.
 *
 * Reads files only: no network, no database. Exit 1 when a passage is not a survey answer; a passage whose page is
 * not on disk is listed as unchecked and never counted as good.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { passageInSurveySection, statesCompletedSurvey, withoutFragment } from '../lib/candidate-connection.mjs';

export type SurveyVerdict = 'survey' | 'not-survey' | 'unchecked';

/** `page` is the saved plain text of the whole page, or null when it is not on disk. */
export function surveyVerdict(page: string | null, passage: string): SurveyVerdict {
  if (page === null) return 'unchecked';
  // The whole page has no section bounds, so an answer counts only inside a survey the page says was completed.
  const text = page.replace(/\s+/g, ' ');
  return statesCompletedSurvey(text) && passageInSurveySection(text, passage) ? 'survey' : 'not-survey';
}

/** A page that prints only survey answers, for every candidate in one race (e.g. …_District_3B_candidate_surveys,_2022). */
export const isSurveyListPage = (url: string): boolean => isBallotpedia(url) && /_candidate_surveys,_\d{4}$/i.test(withoutFragment(url));

export const isBallotpedia = (url: string): boolean => {
  try { return /(^|\.)ballotpedia\.org$/i.test(new URL(url).hostname); } catch { return false; }
};

function main(): number {
  const flag = (n: string) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : undefined; };
  const topic = flag('--topic'); const dirs = flag('--pages')?.split(',');
  if (!topic || !dirs?.length) { console.error('Usage: check-survey-passages.ts --topic <key> --pages <dir>[,<dir>…] [--ids <file>]'); return 2; }
  for (const d of dirs) if (!existsSync(d)) { console.error(`no such folder: ${d}`); return 2; }
  const ids = flag('--ids') ? new Set(readFileSync(flag('--ids')!, 'utf8').split(/\s+/).filter(Boolean)) : null;
  const store = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'data', 'source-store', 'findings');
  const hash = (a: string, s: string) => createHash(a).update(s).digest('hex');
  const n: Record<SurveyVerdict, number> = { survey: 0, 'not-survey': 0, unchecked: 0 };
  for (const f of readdirSync(store)) {
    if (!f.endsWith('.json') || (ids && !ids.has(f.slice(0, -5)))) continue;
    const raw = readFileSync(path.join(store, f), 'utf8');
    if (!raw.includes('ballotpedia.org')) continue;
    const d = JSON.parse(raw) as { politician_id: string; findings: { id: string; kind: string; url: string; passage?: string; topic_keys: string[] }[] };
    for (const x of d.findings) {
      if (x.kind !== 'own-words' || !x.topic_keys.includes(topic) || !isBallotpedia(x.url)) continue;
      const u = withoutFragment(x.url);
      const file = dirs.flatMap((p) => [`${hash('sha256', u).slice(0, 24)}.txt`, `${hash('sha1', u)}.txt`].map((b) => path.join(p, b))).find((p) => existsSync(p));
      const v = isSurveyListPage(u) ? 'survey' : surveyVerdict(file ? readFileSync(file, 'utf8') : null, x.passage ?? '');
      n[v]++;
      if (v !== 'survey') console.log(`${v}\t${d.politician_id}\t${x.id.slice(0, 12)}\t${u}\t${(x.passage ?? '').slice(0, 100)}`);
    }
  }
  console.log(`${topic}: ${n.survey + n['not-survey'] + n.unchecked} Ballotpedia passages read: ${n.survey} survey answers, ${n['not-survey']} not, ${n.unchecked} unchecked (page not on disk)`);
  return n['not-survey'] ? 1 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) process.exitCode = main();
