/**
 * "Since …" on a profile: when the person first took the office they hold now.
 *
 * Ruling (Chris Andrews, 2026-12-28): not the start of the newest term. `office_terms` holds one
 * row per term, so a re-elected person's current row starts at the re-election. This walks back
 * through the same person's earlier rows for the same office to where the unbroken run began.
 *
 * - An earlier row with no `term_start` means they served before on a date we do not know. The
 *   answer is then '' (say nothing), never the re-election date.
 * - A gap of more than MAX_GAP_DAYS between terms is a real break, so the run restarts after it.
 *   Smaller gaps are the days between one term's end and the next swearing-in.
 * - `term_start` stays what it was, the start of the current term. Ballot logic reads that one.
 *
 * ⚠ LIMIT: with no earlier row stored, this can only return the current row's own start, and some
 * of those are a latest term whose earlier service nobody recorded. That is a data gap to source.
 *
 * Needs `och` (essentials.office_current_holder) in scope; yields one row per `och` row.
 */
export const MAX_GAP_DAYS = 60;

export const OFFICE_SINCE_JOIN_SQL = `
    LEFT JOIN LATERAL (
      SELECT run.term_start, run.start_precision
        FROM (
          SELECT ot.term_start, ot.start_precision,
                 lag(ot.term_end) OVER w AS prev_end,
                 row_number() OVER w AS rn
            FROM essentials.office_terms ot
           WHERE ot.office_id = och.office_id
             AND ot.politician_id = och.politician_id
             AND (ot.term_start IS NULL OR ot.term_start <= och.term_start)
          WINDOW w AS (ORDER BY ot.term_start NULLS FIRST)
        ) run
       WHERE run.rn = 1 OR run.term_start - run.prev_end > ${MAX_GAP_DAYS}
       ORDER BY run.term_start DESC NULLS LAST
       LIMIT 1
    ) office_since ON true`;

export const OFFICE_SINCE_SELECT_SQL = `
           COALESCE(to_char(office_since.term_start, 'YYYY-MM-DD'), '') AS office_since,
           COALESCE(CASE WHEN office_since.term_start IS NOT NULL THEN office_since.start_precision END, '') AS office_since_precision`;
