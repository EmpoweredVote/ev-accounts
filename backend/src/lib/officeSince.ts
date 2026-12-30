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
 * State legislators: a seat in `office_terms` is a district on TODAY'S map, so service before a redistricting is
 * deliberately not stored there (CA_0296, CC_0177). `essentials.legislative_service` holds it, per chamber. For a
 * state house or senate seat the answer is therefore the start of the unbroken run in that CHAMBER, whatever the
 * district number was, when that run began more than MAX_GAP_DAYS before the run in `office_terms` (inside that
 * margin the two describe the same arrival and `office_terms` is the better dated).
 * - Only rows checked against the state's own record count (SERVICE_CHECKED). Rows known from Open States
 *   alone are ignored until a migration checks them (AZ, CA and IN were checked by CA_0824).
 * - A service row with no start that ended before the stored date means earlier service on an unknown date: ''.
 *
 * ⚠ LIMIT: with no earlier row in either table, this can only return the current row's own start, and some
 * of those are a latest term whose earlier service nobody recorded. That is a data gap to source.
 *
 * Needs `och` (essentials.office_current_holder) in scope; yields one row per `och` row.
 */
export const MAX_GAP_DAYS = 60;

/** `legislative_service.source` says so when a row was checked against the legislature's own pages. */
export const SERVICE_CHECKED = 'checked against';

export const OFFICE_SINCE_JOIN_SQL = `
    LEFT JOIN LATERAL (
      SELECT CASE WHEN pick.use_service THEN svc.first_start ELSE run.term_start END AS term_start,
             CASE WHEN pick.use_service THEN svc.first_precision ELSE run.start_precision END AS start_precision
        FROM (SELECT 1) one
        LEFT JOIN LATERAL (
          SELECT r.term_start, r.start_precision
            FROM (
              SELECT ot.term_start, ot.start_precision,
                     lag(ot.term_end) OVER w AS prev_end,
                     row_number() OVER w AS rn
                FROM essentials.office_terms ot
               WHERE ot.office_id = och.office_id
                 AND ot.politician_id = och.politician_id
                 AND (ot.term_start IS NULL OR ot.term_start <= och.term_start)
              WINDOW w AS (ORDER BY ot.term_start NULLS FIRST)
            ) r
           WHERE r.rn = 1 OR r.term_start - r.prev_end > ${MAX_GAP_DAYS}
           ORDER BY r.term_start DESC NULLS LAST
           LIMIT 1
        ) run ON true
        LEFT JOIN LATERAL (
          -- The latest unbroken run of service in this seat's chamber. first_start is NULL when it opens on an
          -- unknown date; unknown_until is then the day that undated service ended.
          SELECT CASE WHEN bool_or(i.service_start IS NULL) THEN NULL ELSE min(i.service_start) END AS first_start,
                 (array_agg(i.start_precision ORDER BY i.service_start NULLS FIRST))[1] AS first_precision,
                 max(i.ends) FILTER (WHERE i.service_start IS NULL) AS unknown_until,
                 max(i.ends) AS run_end
            FROM (
              SELECT b.*, count(*) FILTER (WHERE b.prev_end IS NULL OR b.service_start - ${MAX_GAP_DAYS} > b.prev_end)
                            OVER (ORDER BY b.service_start NULLS FIRST, b.ends ROWS UNBOUNDED PRECEDING) AS island
                FROM (
                  SELECT ls.service_start, ls.start_precision, e.ends,
                         max(e.ends) OVER (ORDER BY ls.service_start NULLS FIRST, e.ends
                                           ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS prev_end
                    FROM essentials.offices so
                    JOIN essentials.districts sd ON sd.id = so.district_id
                    JOIN essentials.legislative_service ls
                      ON ls.politician_id = och.politician_id
                     AND ls.state_usps = upper(sd.state)
                     AND ls.chamber = CASE sd.district_type WHEN 'STATE_UPPER' THEN 'upper' WHEN 'STATE_LOWER' THEN 'lower' END
                   CROSS JOIN LATERAL (SELECT COALESCE(ls.service_end, 'infinity'::date) AS ends) e
                   WHERE so.id = och.office_id
                     AND so.title NOT ILIKE 'Candidate for%'
                     AND ls.source LIKE '%${SERVICE_CHECKED}%'
                     AND (ls.service_start IS NULL OR ls.service_start <= CURRENT_DATE)
                ) b
            ) i
           GROUP BY i.island
           ORDER BY i.island DESC
           LIMIT 1
        ) svc ON true
        CROSS JOIN LATERAL (
          SELECT COALESCE(
                   svc.run_end >= COALESCE(run.term_start, och.term_start, CURRENT_DATE) - ${MAX_GAP_DAYS}
                   AND CASE WHEN run.term_start IS NULL THEN true
                            WHEN svc.first_start IS NULL THEN svc.unknown_until < run.term_start
                            ELSE svc.first_start < run.term_start - ${MAX_GAP_DAYS} END,
                   false) AS use_service
        ) pick
    ) office_since ON true`;

export const OFFICE_SINCE_SELECT_SQL = `
           COALESCE(to_char(office_since.term_start, 'YYYY-MM-DD'), '') AS office_since,
           COALESCE(CASE WHEN office_since.term_start IS NOT NULL THEN office_since.start_precision END, '') AS office_since_precision`;
