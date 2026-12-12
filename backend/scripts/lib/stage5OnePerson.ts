/**
 * One-person cases as a hold (spec 2026-12-11 section 6.4). A person with a row in `<stage5>/one-person-cases.tsv`
 * (written by scripts/stage5/one_person.py) is neither coded nor seated: record-script.ts plan and coder-inputs.ts take
 * them out of the list and name them, with their causes, in `<name>-held.tsv`. Their spoke stays blank.
 *
 * Release: only `one_person.py recode`, which refuses unless the group's ruling (`one-person.<topic>.<cause>`) is
 * `active`, appends the group's people to `<stage5>/one-person-released.tsv`. A person is held while any of their causes
 * is not released. The cases stay in the TSV after a release.
 *
 * Only SEAT causes hold (controller ruling 2026-12-11): SEAT_CAUSES. `summary-checkers-disagree` never holds a seat
 * (summary-write.ts already keeps that text unshown). Any other cause holds (fail closed), with a warning.
 * A release records how many case rows the cases file had when it was written (`rows`); it covers that person's cases of
 * that cause among those first rows, by position, never by date. A row added after it holds again (final review I2).
 * An old 4-column release file (released by date) is refused with its own message; none was written outside tests.
 * The same rule is in scripts/stage5/one_person.py (`held`), which run_recipe.py and write-batch.sh read for the write;
 * scripts/stage5/fixtures/one-person-holds/ is checked by both (onePersonHold.test.ts, check_tools.py).
 *
 * No cases file: no holds. A file whose header differs or whose row has the wrong number of columns: an error.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const CASES_FILE = 'one-person-cases.tsv';
export const RELEASED_FILE = 'one-person-released.tsv';
export const CASE_HEADER = 'date\tperson\tunit\tcause\tfindings\tside_a\tside_b\tfrom';
export const RELEASED_HEADER = 'date\tperson\tcause\truling\trows';
export const OLD_RELEASED_HEADER = 'date\tperson\tcause\truling';
export const SEAT_CAUSES = ['yes-both-sides-of-middle', 'fresh-vs-saved-code', 'coders-disagree'] as const;
export const NOT_SEAT_CAUSES = ['summary-checkers-disagree'] as const;

function rows(path: string, header: string): string[][] {
  if (!existsSync(path)) return [];
  const lines = readFileSync(path, 'utf8').split('\n');
  if (lines.every((l) => !l.trim())) return [];
  if (header === RELEASED_HEADER && lines[0].replace(/\r$/, '') === OLD_RELEASED_HEADER) {
    throw new Error(`${path}: an old release file (4 columns, released by date). Releases now count case rows: add a \`rows\` column (the number of rows in ${CASES_FILE} when each was released) or delete it and run one_person.py recode again; nothing held or coded`);
  }
  if (lines[0].replace(/\r$/, '') !== header) throw new Error(`${path}: header is not "${header.replace(/\t/g, '<tab>')}"; nothing held or coded`);
  const n = header.split('\t').length;
  const out: string[][] = [];
  lines.slice(1).forEach((l, i) => {
    if (!l.trim()) return;
    const v = l.replace(/\r$/, '').split('\t');
    if (v.length !== n) throw new Error(`${path} line ${i + 2}: ${v.length} columns, not ${n}; nothing held or coded`);
    out.push(v);
  });
  return out;
}

/**
 * person id -> the seat causes still holding them. A (person, cause) is held when it has a case row after the most rows
 * any of its releases covered (or no release). Not-seat causes never hold; an unknown cause holds and is reported
 * through `onWarn`.
 */
export function readHolds(casesPath: string, onWarn: (msg: string) => void = (m) => console.warn(m)): Map<string, string[]> {
  const relPath = join(dirname(casesPath), RELEASED_FILE);
  const upto = new Map<string, number>();
  for (const v of rows(relPath, RELEASED_HEADER)) {
    if (!/^\d+$/.test(v[4])) throw new Error(`${relPath}: rows "${v[4]}" is not a whole number; nothing held or coded`);
    const k = `${v[1]}\t${v[2]}`;
    upto.set(k, Math.max(upto.get(k) ?? 0, Number(v[4])));
  }
  const out = new Map<string, string[]>();
  const warned = new Set<string>();
  for (const [i, v] of rows(casesPath, CASE_HEADER).entries()) {
    const [person, cause] = [v[1], v[3]];
    if ((NOT_SEAT_CAUSES as readonly string[]).includes(cause)) continue;
    if (!(SEAT_CAUSES as readonly string[]).includes(cause) && !warned.has(cause)) {
      warned.add(cause);
      onWarn(`warning: one-person cause "${cause}" is not a known seat cause; its people are held (fail closed)`);
    }
    if (i + 1 <= (upto.get(`${person}\t${cause}`) ?? 0)) continue; // released: the row was in the file at its release
    const have = out.get(person) ?? [];
    if (!have.includes(cause)) out.set(person, [...have, cause]);
  }
  return out;
}

/** Split a list of ids into those to code and those held, keeping the list's order. */
export function splitHeld(ids: string[], holds: Map<string, string[]>): { kept: string[]; held: { pid: string; causes: string[] }[] } {
  const kept: string[] = []; const held: { pid: string; causes: string[] }[] = [];
  for (const pid of ids) {
    const c = holds.get(pid);
    if (c?.length) held.push({ pid, causes: c }); else kept.push(pid);
  }
  return { kept, held };
}

export const heldTsv = (held: { pid: string; causes: string[] }[]) =>
  ['politician_id\tcauses', ...held.map((h) => `${h.pid}\t${h.causes.join(',')}`)].join('\n') + '\n';
