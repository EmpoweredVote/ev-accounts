/**
 * federal-swearing-in.mjs — when the 2026 federal winners take office.
 *
 * Piece 4, federal tier. One rule, 470 offices, 50 states, no per-state research:
 *
 *   U.S. Const. amend. XX, § 1 — "The terms of the President and the Vice President shall end at
 *   noon on the 20th day of January, and the terms of Senators and Representatives at noon on
 *   the 3d day of January, of the years in which such terms would have ended if this article had
 *   not been ratified; and the terms of their successors shall then begin."
 *
 * Read from https://constitution.congress.gov/constitution/amendment-20/ on 2026-11-04.
 *
 * 🔴🔴 THIS RULE DOES NOT BEND AROUND THE CALENDAR, AND EVERY OTHER RULE IN THIS PROGRAMME DOES.
 * 3 January 2027 is a SUNDAY. California's dates are "the second Friday in December", "the first
 * Monday after 1 January", "the next regular council meeting" — all of them weekday rules that
 * move. The reflex is to move this one to the 4th. It does not move: § 1 names a DAY OF THE
 * MONTH, and the term begins at noon on it whatever weekday that is.
 *
 * ⚠ A DIFFERENT EVENT DOES MOVE, AND IT IS THE ONE PEOPLE SEE ON TELEVISION. § 2 has Congress
 * assemble on 3 January "unless they shall by law appoint a different day", and Congress
 * routinely appoints another day when the 3rd falls on a weekend. Members take the oath when
 * their chamber convenes — AFTER their terms have already begun. That is the same
 * commencement-versus-oath split as Cal. Educ. Code §§ 5017 and 35143, and this column holds the
 * COMMENCEMENT, because that is what decides who holds the seat.
 */

/**
 * The date a federal term begins, following an election held in `electionYear`.
 *
 * No weekday arithmetic, deliberately. If this function ever grows a weekday adjustment, the
 * test that pins 2027-01-03 — a Sunday — is what should stop it.
 */
export function federalTermStart(electionYear, { special = false } = {}) {
  if (special) {
    // 🔴 A special election fills the rest of a term that has ALREADY begun, so § 1 does not
    // date it. Use federalSpecialTermStart with the oath date read from the Congressional Record.
    throw new Error(
      'federalTermStart: a special election (unexpired term) does not begin on 3 January; ' +
        'use federalSpecialTermStart with the sourced oath date',
    );
  }
  return `${electionYear + 1}-01-03`;
}

/**
 * The date a SPECIAL-election winner takes a federal seat: the day the oath is administered.
 *
 * A special election fills the rest of a term that began long ago, so amend. XX § 1 has nothing to
 * say about it. The winner takes the seat when the chamber receives the state's certificate of
 * election for the unexpired term and swears them in (Senate: the Vice President or presiding
 * officer administers the oath on the floor; the Daily Digest records "Swearing In of Senator …").
 * 2026 case: Ashley Moody (FL, unexpired term to 2029-01-03) and Kevin Hern (OK, unexpired term to
 * 2027-01-03), both sworn 2026-11-30, Congressional Record S5854–55 (CA_0621, CA_0622).
 *
 * There is no formula here on purpose: the date is a fact that only the Record publishes, and it
 * does not exist until the oath happens (Ohio, Brown, was unsworn on 2026-12-08). So this refuses
 * rather than guess, and above all it never falls back to 3 January.
 *
 * Where the same winner also won the regular six-year term on the same ballot (Oklahoma 2026), the
 * seat is still taken at the oath; the six-year term follows on 3 January with no break.
 *
 * @param {{electionDate: string, oathDate: string|null|undefined, source?: string}} args
 * @returns {string} oathDate, validated
 */
export function federalSpecialTermStart({ electionDate, oathDate, source } = {}) {
  if (!oathDate) {
    throw new Error(
      'federalSpecialTermStart: no oath date — a special-election winner has not taken the seat until sworn in; leave the date unset',
    );
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(oathDate) || !/^\d{4}-\d{2}-\d{2}$/.test(electionDate ?? '')) {
    throw new Error('federalSpecialTermStart: dates must be YYYY-MM-DD');
  }
  if (!source || !String(source).trim()) {
    throw new Error('federalSpecialTermStart: an oath date needs its source (Congressional Record page or Daily Digest)');
  }
  if (oathDate <= electionDate) {
    throw new Error('federalSpecialTermStart: the oath must fall after the election day');
  }
  return oathDate;
}

export const US_FEDERAL_RULE = {
  id: 'us-const-amend-xx-1',
  label: 'United States Senators and Representatives',
  authority:
    'U.S. Const. amend. XX, § 1 — the terms of Senators and Representatives end at noon on the 3d day of January, and the terms of their successors then begin',
  source: 'https://constitution.congress.gov/constitution/amendment-20/ (read 2026-11-04)',
  compute: federalTermStart,
};

export const US_SENATE_SPECIAL_RULE = {
  id: 'us-senate-special-unexpired-term-oath',
  label: 'United States Senators elected to an unexpired term (special election)',
  authority:
    'Special election to an unexpired term: the winner takes the seat when the Senate receives the certificate of election for the unexpired term and administers the oath (certificate forms: Senate Manual, S. Doc. No. 118-1, Rule II, 3); amend. XX § 1 dates only regular terms',
  source: 'Congressional Record (https://www.govinfo.gov/app/collection/crec), the day of the oath',
  compute: federalSpecialTermStart,
};
