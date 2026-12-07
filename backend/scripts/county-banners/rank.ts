/**
 * Stage 4 -- RANKING. Narrow to what the operator looks at first.
 *
 * 🔴 THIS IS THE COMPONENT THE NEBRASKA RUN MEASURED WRONG 47% OF THE TIME. Where the
 * operator had a real choice between two or more candidates, they took the top-ranked
 * option in 29 of 55 counties and moved to a lower one in 26. So this ranking is
 * written down, tested and reproducible rather than implicit -- it NARROWS, it does not
 * choose, and the operator overriding it is the normal case, not a failure.
 *
 * 🔴 RANK ONLY ON MEASURABLE PROPERTIES. Not on category name: a category name is not a
 * jurisdiction and it is not a judgement about quality either.
 *
 * Spec: docs/superpowers/specs/2026-11-19-county-banner-sourcing-design.md
 */
import type { CandidateFile } from './types.js';

/** How many options the operator sees at once. The rest stay retrievable. */
export const PAGE_SIZE = 5;

/** The shipped asset's aspect ratio: 1700 / 540. */
const ASSET_RATIO = 1700 / 540;

/**
 * Vertical slack: how much taller than the asset's crop this source is.
 *
 * 0 means the source is already at or wider than 3.148:1, so cutting a 1700x540 asset
 * from it uses the full height and the operator can move NEITHER crop lever. Slack is
 * what makes a candidate adjustable, so it ranks first.
 */
function slack(f: CandidateFile): number {
  if (f.width <= 0 || f.height <= 0) return 0;
  const neededHeight = f.width / ASSET_RATIO;
  return Math.max(0, (f.height - neededHeight) / f.height);
}

/**
 * Most adjustable first, then largest, then title.
 *
 * The title tiebreak makes this a total order: two runs over the same candidates give
 * the same page, so what the operator saw yesterday is what they see today.
 */
/**
 * Enough slack to move the levers meaningfully. Below this the operator can barely
 * reframe; ABOVE it, more slack is not better -- a 1700x5000 vertical strip has the
 * most slack of anything and makes a poor banner. Slack is a gate, not a score.
 */
export const MIN_SLACK = 0.12;

/** How far a source's shape is from the asset's own 3.148:1. */
function shapeDistance(f: CandidateFile): number {
  if (f.width <= 0 || f.height <= 0) return Number.POSITIVE_INFINITY;
  return Math.abs(Math.log((f.width / f.height) / ASSET_RATIO));
}

/**
 * 🔴🔴 RANK ALONE PUT FIVE PHOTOGRAPHS OF THE SAME CAR PARK IN FRONT OF THE OPERATOR.
 *
 * Measured on California 2026-12-06, on the two counties the operator sent back:
 *   Merced          all 5 options within 0.37 km of each other — Castle Air Museum.
 *                   449 of the county's 840 candidates sit within 1 km of option 0.
 *   San Bernardino  all 5 within 0.64 km — the Chino air museum and its boneyard.
 *                   This is the LARGEST COUNTY IN THE CONTIGUOUS US, and every option
 *                   came from one 640-metre patch of it.
 *
 * An air museum, a steam railway, a car show: any of them puts hundreds of large,
 * well-licensed, precisely geotagged photographs inside a few hundred metres, and
 * ranking on shape and size alone hands the whole page to whichever one a county has.
 * The operator is then choosing between five pictures of aeroplanes for a county banner.
 *
 * ⚠ THE CURE IS NOT A SUBJECT FILTER. geosearch.ts says it plainly — exclusion there is
 * by PUBLISHER, never by subject, because "a rule that guessed at subject matter would
 * throw away the civic photographs this lane exists to find". Rejecting aircraft would
 * be exactly that guess, and it would be wrong for the county whose airfield IS the
 * landmark. What is wrong here is not the subject, it is that one spot owns the page.
 *
 * So this selects on DISTANCE, which is measurable, and leaves subject matter alone.
 * Option 0 is still whatever ranked first — the museum shot keeps its place — and the
 * other four have to come from somewhere else in the county.
 *
 * With this, Merced's page becomes Castle Air Museum, Randall Fawcett House, UC Merced,
 * the Merced-Atwater night aerial and San Luis Reservoir; San Bernardino's becomes the
 * Chino aircraft, Joshua Tree, Gold Valley, Redlands from Panorama Point and Calico
 * Ghost Town. Those were already present at ranks 10 to 60 — nothing new was fetched.
 */
export const SPREAD_FRACTION = 0.05;
export const MIN_SPREAD_KM = 1;
export const MAX_SPREAD_KM = 25;

function haversineKm(a: CandidateFile, b: CandidateFile): number {
  const lat1 = a.lat as number, lon1 = a.lon as number;
  const lat2 = b.lat as number, lon2 = b.lon as number;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const m = Math.sin(dLat / 2) ** 2
    + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(m)));
}

const placed = (f: CandidateFile): boolean => typeof f.lat === 'number' && typeof f.lon === 'number';

/**
 * How far apart two options must be, scaled to the county.
 *
 * 🔴 A FIXED DISTANCE CANNOT WORK NATIONALLY. San Bernardino is 52,000 km²; San
 * Francisco is 121. A 20 km rule would be right for the first and would leave the second
 * unable to offer a second option at all. So the rule is a fraction of how far apart the
 * county's own candidates actually lie, floored and capped so neither extreme runs away.
 */
export function spreadKmFor(files: CandidateFile[]): number {
  const pts = files.filter(placed);
  if (pts.length < 2) return MIN_SPREAD_KM;
  const lats = pts.map((f) => f.lat as number);
  const lons = pts.map((f) => f.lon as number);
  const diag = haversineKm(
    { lat: Math.min(...lats), lon: Math.min(...lons) } as CandidateFile,
    { lat: Math.max(...lats), lon: Math.max(...lons) } as CandidateFile,
  );
  return Math.min(Math.max(diag * SPREAD_FRACTION, MIN_SPREAD_KM), MAX_SPREAD_KM);
}

/**
 * The page the operator sees: rank order, minus anything too close to a higher pick.
 *
 * 🔴 IT NARROWS, IT STILL DOES NOT CHOOSE, AND IT NEVER SHIPS A SHORT PAGE. If spreading
 * cannot fill `n` — a county whose photographs genuinely all sit in one town — the
 * remainder is filled from rank order rather than handing back four options. A thin page
 * would read to the operator as "this county has little", which would be a lie told by a
 * selection rule rather than a fact about the county.
 */
export function selectSpread(ranked: CandidateFile[], n: number = PAGE_SIZE): CandidateFile[] {
  if (ranked.length <= n) return [...ranked];
  const sep = spreadKmFor(ranked);
  const picked: CandidateFile[] = [];
  for (const f of ranked) {
    if (picked.length >= n) break;
    // A candidate with no coordinates cannot be tested for distance; it is not excluded
    // on that account, it simply waits for the fill below.
    if (!placed(f)) continue;
    if (picked.every((p) => haversineKm(f, p) >= sep)) picked.push(f);
  }
  if (picked.length < n) {
    const taken = new Set(picked.map((f) => f.title));
    for (const f of ranked) {
      if (picked.length >= n) break;
      if (!taken.has(f.title)) { picked.push(f); taken.add(f.title); }
    }
  }
  // Back into rank order, so the page still reads best-first.
  const order = new Map(ranked.map((f, i) => [f.title, i]));
  return picked.sort((a, b) => (order.get(a.title) ?? 0) - (order.get(b.title) ?? 0));
}

export function rankCandidates(files: CandidateFile[]): CandidateFile[] {
  return [...files].sort((a, b) => {
    // 1. Can the operator reframe it at all?
    const adequate = Number(slack(b) >= MIN_SLACK) - Number(slack(a) >= MIN_SLACK);
    if (adequate !== 0) return adequate;
    // 2. Among those, the closest to the banner's own shape -- which puts an ordinary
    //    landscape above an ordinary portrait instead of below it.
    const d = shapeDistance(a) - shapeDistance(b);
    if (Math.abs(d) > 1e-9) return d;
    const size = Math.max(b.width, b.height) - Math.max(a.width, a.height);
    if (size !== 0) return size;
    return a.title.localeCompare(b.title);
  });
}
