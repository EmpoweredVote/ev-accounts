/**
 * Merge the two lookups behind GET /api/essentials/representatives/me: the stored-jurisdiction
 * lookup (federal, state, whole-county and school seats) and the location lookup (city, ward and
 * X-layer county or judicial districts). The first list keeps its order; the second follows.
 *
 * A person who comes back from both is shown once (keyed on the politician id). A vacant seat has
 * no person, so it is keyed on its office: keying it on the null id made every vacant seat of the
 * second list collide with the first vacant seat of the first, and all of them disappeared.
 */
export function mergeMemberOfficials<T extends { id: string | null; office_id: string }>(
  first: T[],
  second: T[]
): T[] {
  const key = (r: T) => (r.id != null ? `person:${r.id}` : `vacant-office:${r.office_id}`);
  const seen = new Set(first.map(key));
  const out = [...first];
  for (const r of second) {
    const k = key(r);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(r);
  }
  return out;
}
