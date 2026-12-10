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
import { demotionReason } from './subject.js';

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

/**
 * Commons' `Artist` field is HTML — `<a href="...">treegrow</a>` — so two files by one
 * person compare as different strings until the markup is taken off.
 */
export function normaliseAuthor(author: string | null | undefined): string {
  if (!author) return '';
  return author
    .replace(/<[^>]*>/g, ' ')
    .replace(/&[a-z]+;|&#\d+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * A key that collapses re-uploads of ONE photograph.
 *
 * District of Columbia's top twenty held the same frame four times, as `03728-HDR`,
 * `-Edit`, `-Edit-Edit` and `-Edit-Edit-Edit-Edit`, each with its own Flickr id.
 *
 * 🔴 A BARE TRAILING NUMBER IS NEVER STRIPPED. Only a PARENTHESISED one. `Interstate 5`
 * and `Interstate 80` are different roads; `Loop 202 and US 60 Interchange (3)` and `(7)`
 * are two frames of one junction.
 */
export function titleKey(title: string): string {
  let t = title.replace(/^File:/i, '').replace(/\.[a-z0-9]{2,5}$/i, '');
  let before = '';
  while (before !== t) {
    before = t;
    t = t
      .replace(/\s*\(\d{5,}\)\s*$/, '')
      .replace(/\s*\(\d{1,3}\)\s*$/, '')
      .replace(/(?:[-_ ]?Edit)+\s*$/i, '')
      .replace(/\s*\((?:cropped|stitched|reconstructed)\)\s*$/i, '');
  }
  return t.replace(/[^a-z0-9]+/gi, ' ').trim().toLowerCase();
}

/**
 * The page the operator sees: rank order, spread across the county, and across the people
 * who took the photographs.
 *
 * 🔴🔴 ONE PHOTOGRAPHER CAN OWN A COUNTY. Jefferson County, Colorado had ten of its top
 * twenty as classic cars, all by one uploader documenting the Golden Super Cruise. The
 * distance rule could not help: car shows happen at different venues, so every one of them
 * counted as "spread out".
 *
 * 🔴🔴 AND A STRICT RULE WOULD HAVE GUTTED THE COUNTRYSIDE. Measured across all 253 stored
 * pools before this was written:
 *
 *   Indiana      median pool 25 files, median 5 distinct photographers
 *   Nebraska     median pool 21 files, median 4 distinct photographers
 *   88 of 253 counties (34.8%) hold FEWER THAN FIVE photographers in the whole pool
 *   52 of 253 (20.6%) already had all five options from ONE person
 *
 *   against: Maricopa 482 photographers, Cook 737, District of Columbia 308.
 *
 * So uniqueness is a PREFERENCE THAT RELAXES, never a gate. The passes run in order and
 * stop as soon as the page is full, so a metropolitan county never gets past pass 1 and a
 * county with one photographer falls through to the last pass and still gets five options.
 *
 * 🔴 IT STILL NEVER SHIPS A SHORT PAGE, for the reason selectSpread gives: a thin page
 * reads to the operator as "this county has little", which would be a lie told by a
 * selection rule rather than a fact about the county.
 */
/**
 * How many of a page's options one photographer may hold.
 *
 * 🔴🔴 THIS WAS 1, AND 1 WAS WRONG. A cap of one is not "variety", it is variety bought at any
 * price: it takes EVERY option by an unused photographer before it will take a SECOND option
 * from one already on the page, however much better that second option is. Measured on live
 * pages within an hour of shipping it, twice:
 *
 *   Polk County, FL   `Davenport Hist Dist City Hall pano01` was dropped, and the page led
 *                     instead with `Haines City Police FL - dodge Charger`. Both panoramas
 *                     were by the same photographer; the cap kept one and threw the other out
 *                     in favour of a police car by somebody new.
 *   South Central CT  `Totoket Mountain RWA Vista Trail View West` was dropped the same way.
 *
 * So the cap is TWO, and the walk is in rank order: a photographer cannot own a page, and the
 * second-best photograph in the county is no longer beaten by the fourth-best.
 *
 * ⚠ THIS DOES NOT WEAKEN THE CAR-SHOW FIX, which was never the cap's job. Jefferson County's
 * ten cars are held back by Tier B DEMOTION (subject.ts) — they sort behind everything that is
 * not an event, so the page fills with landscapes first and reaches a car only if nothing else
 * is left. The cap handles ordinary repetition; demotion handles the series.
 */
export const MAX_PER_AUTHOR = 2;

/**
 * 🔴🔴 `avoid` IS WHAT THE OPERATOR HAS ALREADY TURNED DOWN, AND IGNORING IT MADE PAGE TWO
 * REPEAT PAGE ONE.
 *
 * Measured by LOOKING AT THE FRAMES, 2026-12-09, on the first real second page ever built —
 * Polk County, Florida. Page one offered `Legoland Florida 14`, which the operator rejected.
 * Page two offered `Dragon's Den`: a food stall inside the same theme park, a few hundred
 * metres away. Nothing stopped it. Every diversity rule here — distance, photographer,
 * near-duplicate title — compares a candidate only against the OTHER FOUR ON ITS OWN PAGE.
 * Across pages they were blind, so "find five more that are different" quietly meant
 * "different from each other", not different from what was refused.
 *
 * So the rejected files are seeded into all three rules: their photographers count against
 * the cap, their title keys are taken, and a new option must be `sep` away from them as well
 * as from its page-mates.
 *
 * 🟢 AND IT CANNOT STARVE A COUNTY, because the relax ladder below is unchanged. A county
 * whose photographs all sit in one town falls through to pass 2; one with a single
 * photographer falls through to pass 3; and pass 4 still fills from rank order. `avoid` makes
 * the FIRST pass stricter, never the last one.
 */
export function selectDiverse(
  ranked: CandidateFile[],
  n: number = PAGE_SIZE,
  avoid: CandidateFile[] = [],
): CandidateFile[] {
  if (ranked.length <= n) return [...ranked];
  // ⚠ The separation is scaled to where the county's photographs ACTUALLY LIE, so the
  // rejected ones belong in that measurement too — they are part of the same corpus.
  const sep = spreadKmFor([...ranked, ...avoid]);
  const picked: CandidateFile[] = [];
  const authors = new Map<string, number>();
  const keys = new Set<string>();
  for (const a of avoid) {
    const who = normaliseAuthor(a.author);
    authors.set(who, (authors.get(who) ?? 0) + 1);
    keys.add(titleKey(a.title));
  }
  const avoidPlaced = avoid.filter(placed);

  const take = (f: CandidateFile) => {
    picked.push(f);
    const a = normaliseAuthor(f.author);
    authors.set(a, (authors.get(a) ?? 0) + 1);
    keys.add(titleKey(f.title));
  };
  const farEnough = (f: CandidateFile) =>
    !placed(f) ? false : picked.filter(placed).every((p) => haversineKm(f, p) >= sep)
      && avoidPlaced.every((p) => haversineKm(f, p) >= sep);
  const fresh = (f: CandidateFile) => !keys.has(titleKey(f.title));
  const underCap = (f: CandidateFile) => (authors.get(normaliseAuthor(f.author)) ?? 0) < MAX_PER_AUTHOR;
  const unpicked = () => ranked.filter((f) => !picked.includes(f));

  // Pass 1 — under the photographer's cap, a different photograph, somewhere else in the county.
  for (const f of unpicked()) {
    if (picked.length >= n) break;
    if (underCap(f) && fresh(f) && farEnough(f)) take(f);
  }
  // Pass 2 — drop the distance rule first. A small county may have nowhere else to be.
  for (const f of unpicked()) {
    if (picked.length >= n) break;
    if (underCap(f) && fresh(f)) take(f);
  }
  // Pass 3 — drop the photographer rule. 88 counties cannot satisfy it at all.
  for (const f of unpicked()) {
    if (picked.length >= n) break;
    if (fresh(f) && farEnough(f)) take(f);
  }
  for (const f of unpicked()) {
    if (picked.length >= n) break;
    if (fresh(f)) take(f);
  }
  // Pass 4 — rank order, so the page is never short. Near-duplicates are only reached here.
  for (const f of unpicked()) {
    if (picked.length >= n) break;
    take(f);
  }

  const order = new Map(ranked.map((f, i) => [f.title, i]));
  return picked.sort((a, b) => (order.get(a.title) ?? 0) - (order.get(b.title) ?? 0));
}

export function rankCandidates(files: CandidateFile[]): CandidateFile[] {
  return [...files].sort((a, b) => {
    // 1. Can the operator reframe it at all?
    const adequate = Number(slack(b) >= MIN_SLACK) - Number(slack(a) >= MIN_SLACK);
    if (adequate !== 0) return adequate;
    // 1b. Among equally croppable options, anything whose own title says it is an event, a
    //     chain store or a building site goes behind everything else. It is NOT removed —
    //     see subject.ts, Tier B — so a county whose only photographs are shopfronts still
    //     gets a full page.
    //
    //     🔴 DELIBERATELY BELOW THE SLACK KEY, NOT ABOVE IT. Slack is about whether the
    //     operator can move the crop at all; an uncroppable landscape is not a better
    //     offer than a croppable high street. Demotion orders what is usable, it does not
    //     promote what is not.
    const demoted = Number(demotionReason(a.title) !== null) - Number(demotionReason(b.title) !== null);
    if (demoted !== 0) return demoted;
    // 2. Among those, the closest to the banner's own shape -- which puts an ordinary
    //    landscape above an ordinary portrait instead of below it.
    const d = shapeDistance(a) - shapeDistance(b);
    if (Math.abs(d) > 1e-9) return d;
    const size = Math.max(b.width, b.height) - Math.max(a.width, a.height);
    if (size !== 0) return size;
    return a.title.localeCompare(b.title);
  });
}
