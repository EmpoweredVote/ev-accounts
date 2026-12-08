/**
 * candidacy-placeholder.mjs — the office_terms row that records a candidacy on a
 * "Candidate for …" placeholder office, with its end date set to election day.
 *
 * 🔴 THE DEFECT THIS EXISTS FOR. The 52 "Candidate for U.S. Senate — <State>" placeholder offices
 * (migration 196, later additions) got their terms from the one-time ADR 0002 backfill (migration
 * 1459), every one with term_end NULL. A candidacy has a known last day, but nothing recorded it, so
 * after the 2026-11-03 general election all 34 still-open placeholders kept reading as current
 * holdings: the politician profile showed "Candidate for U.S. Senate — X" as the person's office,
 * the FEC research queue kept the losers, and office_current_holder counted them as seated. CA_0216,
 * CA_0222 and CA_0615 closed them by hand, one sourced row at a time (task 83).
 *
 * So a new placeholder term carries term_end = the election day from the moment it is written, and
 * closes itself. A winner's real seat is a separate term on the real office; a loser simply stops.
 * If a race goes to a runoff, write the runoff date instead: it is the candidacy's last day.
 *
 * ⚠ This end date belongs ONLY on a candidacy placeholder. A real seat's term never ends on election
 * day (the 20th Amendment and every state rule start the successor later), so the helper refuses any
 * office whose title does not begin "Candidate for".
 *
 * ⚠ It does not invent a start. Without a filing date (CA_0222 used the FEC Form 2 receipt date) the
 * start stays NULL with precision 'unknown', as the occupancy rules require.
 *
 * Use it from a migration generator:
 *   import { candidacyPlaceholderTermSql } from './lib/candidacy-placeholder.mjs';
 *   sql += candidacyPlaceholderTermSql({ officeId, officeTitle, politicianId,
 *                                        electionDate: '2028-11-07', filedDate, source });
 */

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const PLACEHOLDER_TITLE_PREFIX = 'Candidate for';

function isRealIsoDate(s) {
  if (typeof s !== 'string' || !ISO_DATE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/**
 * The column values of a candidacy placeholder term.
 *
 * @param {object} p
 * @param {string} p.officeId      the placeholder office's id
 * @param {string} p.officeTitle   its title; must begin "Candidate for"
 * @param {string} p.politicianId  the candidate
 * @param {string} p.electionDate  YYYY-MM-DD: the election (or runoff) that ends the candidacy
 * @param {string} [p.filedDate]   YYYY-MM-DD: when the candidacy began (e.g. FEC Form 2 receipt)
 * @param {string} p.source        where the candidacy is recorded
 */
export function candidacyPlaceholderTerm({ officeId, officeTitle, politicianId, electionDate, filedDate, source }) {
  if (typeof officeTitle !== 'string' || !officeTitle.startsWith(PLACEHOLDER_TITLE_PREFIX)) {
    throw new Error(
      `candidacy placeholder: office "${officeTitle}" is not a "${PLACEHOLDER_TITLE_PREFIX} …" placeholder; ` +
        'a real seat must not get an election-day end date',
    );
  }
  if (!isRealIsoDate(electionDate)) {
    throw new Error(
      `candidacy placeholder: an election date (YYYY-MM-DD) is required, got "${electionDate}"; ` +
        'an open-ended candidacy keeps reading as a current holding after the election',
    );
  }
  if (filedDate != null && !isRealIsoDate(filedDate)) {
    throw new Error(`candidacy placeholder: filing date must be YYYY-MM-DD, got "${filedDate}"`);
  }
  if (filedDate != null && filedDate > electionDate) {
    throw new Error(`candidacy placeholder: filing date ${filedDate} is after the election ${electionDate}`);
  }
  if (typeof source !== 'string' || source.trim() === '') {
    throw new Error('candidacy placeholder: a source is required');
  }
  return {
    office_id: officeId,
    politician_id: politicianId,
    term_start: filedDate ?? null,
    start_precision: filedDate ? 'day' : 'unknown',
    term_end: electionDate,
    how_started: null,
    how_ended: null,
    source: `${source.trim()} | candidacy ends on election day ${electionDate}`,
  };
}

const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const dateOrNull = (d) => (d == null ? 'NULL' : `DATE ${q(d)}`);

/**
 * An idempotent INSERT for one candidacy placeholder term (no second term for the same person on the
 * same placeholder). Plain INSERT, not seat_officeholder(): that helper refuses a NULL term_start and
 * would close a predecessor, and a candidacy has neither.
 */
export function candidacyPlaceholderTermSql(params) {
  const t = candidacyPlaceholderTerm(params);
  for (const [name, v] of [['officeId', t.office_id], ['politicianId', t.politician_id]]) {
    if (typeof v !== 'string' || !UUID.test(v)) {
      throw new Error(`candidacy placeholder: ${name} must be a uuid, got "${v}"`);
    }
  }
  return (
    'INSERT INTO essentials.office_terms (office_id, politician_id, term_start, term_end, start_precision, source)\n' +
    `SELECT ${q(t.office_id)}::uuid, ${q(t.politician_id)}::uuid, ${dateOrNull(t.term_start)}, ${dateOrNull(t.term_end)}, ${q(t.start_precision)}, ${q(t.source)}\n` +
    ' WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms\n' +
    `                    WHERE office_id = ${q(t.office_id)}::uuid AND politician_id = ${q(t.politician_id)}::uuid);\n`
  );
}
