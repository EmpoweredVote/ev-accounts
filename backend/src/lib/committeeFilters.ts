/**
 * A row in essentials.legislative_committees can be the whole legislative body itself — a city's
 * council, a county's board of supervisors — imported as if it were one of its members' committees
 * (CA_0442). Listing it under Committees only repeats the office the person holds, so every read of
 * committee memberships skips it. Officer roles on the full body (president, chair) are served by
 * /leadership instead, from legislative_leadership_roles.
 *
 * Use with the committee table aliased `c`.
 */
export const NOT_FULL_BODY_SQL = 'c.is_full_body IS NOT TRUE';
