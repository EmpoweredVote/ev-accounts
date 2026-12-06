/**
 * Stage 1b -- RECALL BY COORDINATE. Ask Commons what is geotagged inside the county.
 *
 * 🔴🔴 THE CATEGORY SWEEP CANNOT SEE A PHOTOGRAPH NOBODY FILED. Stage 1 walks categories, so a
 * correctly geotagged photograph of a county that sits in no county category is invisible to it,
 * however good it is. Measured 2026-12-02 against Commons, counted against our own G4020 polygon
 * and with the survey imagery below removed:
 *
 *     Allen County   shortlist 5   ->   542 real photographs inside the county, never swept
 *     Pulaski County shortlist 5   ->    65
 *     Pike County    shortlist 2   ->    23   (its geometry lane had found NOTHING at all)
 *
 * Francesville's Carnegie Library, the Busch Building, a Patoka bridge: ordinary civic subjects,
 * missed because nobody filed them under the county.
 *
 * 🔴 GEOMETRY IS STILL THE ARBITER. A bounding box is not a county -- Pike's box holds 115 hits
 * and its polygon holds 99 -- so these files go through assignToCounties like any others. This
 * module widens RECALL and makes no claim about membership.
 *
 * Spec: docs/superpowers/specs/2026-11-19-county-banner-sourcing-design.md
 */
import { commonsApi } from './commonsClient.js';
import type { ApiFn } from './sweep.js';
import type { CandidateFile } from './types.js';
import type { CountyBox } from './locate.js';

/**
 * 🔴🔴 TWO PUBLISHERS DOMINATE EVERY COORDINATE SEARCH AND NEITHER IS A PHOTOGRAPH OF A PLACE.
 *
 * USDA NAIP aerial orthophoto tiles -- `M 3808745 se 16 060 20200607.tif`, ten thousand pixels
 * square -- are pictures of the ground from an aeroplane. They pass every size, licence and
 * author test this pipeline has, and they are 146 of Allen County's 733 hits.
 *
 * ISS photographs of Earth -- `ISS047-E-26819 - View of Earth.jpg` -- are taken from ORBIT and
 * geotagged at the point below the spacecraft. 🔴 They therefore answer for EVERY county on the
 * continent: the same photograph is "in" Pike County, Indiana and in a county in Kansas. Pike's
 * first fourteen hits were aerial tiles and ISS frames, and without this they would have been
 * reported as 99 new candidates for a county that had none.
 *
 * ⚠ This is an exclusion by PUBLISHER, which is narrow on purpose. It is not a quality filter:
 * ranking and the operator's own eye do that, and a rule that guessed at subject matter here
 * would throw away the civic photographs this lane exists to find.
 */
const AERIAL_SURVEY_TILE = /^File:M \d{6,8} /i;
/**
 * NASA astronaut photography of Earth, matched by its MISSION-FRAME numbering.
 *
 * 🔴🔴 ISS IS NOT THE ONLY PROGRAMME, AND THIS PATTERN USED TO KNOW ONLY ABOUT ISS. The reasoning
 * above is right and the example above is real, but the pattern was written to that ONE example.
 * Shuttle (`STS122-E-9476 - View of Earth.jpg`) and Skylab (`SL2-13-220 - View of Earth.jpg`)
 * frames are the same photograph, from the same place, with the same NASA title and the same
 * nadir geotag — and they sailed straight through.
 *
 * Measured on Nebraska, 2026-12-05: 12 frames sitting in 11 counties' shortlists, FIVE of them at
 * option 0, and the ONLY option in Arthur and Logan. Those two counties were one click away from
 * a banner showing the Great Plains from orbit. In Nuckolls it outranked the photograph the
 * operator had already chosen.
 *
 * ⚠ EVERY BRANCH REQUIRES DIGITS after the programme letters, so `ISS Museum exhibit,
 * Indianapolis.jpg` is still a place photograph. There is a test, and it is the point of the test.
 */
const ORBITAL_PHOTOGRAPH = /^File:(?:ISS|STS|SL|AS)\d+-(?:E-)?\d+(?:-\d+)?/i;
/**
 * NASA's own title for these frames, as a second net.
 *
 * The list above names the programmes we have MET. This catches the next one — Artemis, or a
 * mission nobody here has thought of — on the day it first appears, without waiting for another
 * county to be reviewed with the Earth as its banner. Still an exclusion by publisher: this is
 * NASA's caption convention, not a guess at subject matter.
 */
const VIEW_OF_EARTH = / - View of Earth\.\w+$/i;
/** Not photographs: vector art, documents, and the multi-hundred-megabyte survey rasters. */
const NOT_A_PHOTOGRAPH = /\.(svg|pdf|tif|tiff|xcf|djvu)$/i;

export function isPlacePhotograph(title: string): boolean {
  return !AERIAL_SURVEY_TILE.test(title) && !ORBITAL_PHOTOGRAPH.test(title)
    && !VIEW_OF_EARTH.test(title) && !NOT_A_PHOTOGRAPH.test(title);
}

/**
 * Commons refuses a county-sized bounding box with `toobig`, so the box is tiled. 0.08 degrees is
 * about 9 km, measured to be accepted everywhere in Indiana; a county takes 24-35 cells.
 */
export const CELL_DEGREES = 0.08;

export function tiles(box: CountyBox, cell = CELL_DEGREES): string[] {
  const out: string[] = [];
  // Guard against a degenerate or inverted box producing an unbounded loop.
  if (!(box.north > box.south) || !(box.east > box.west) || cell <= 0) return out;
  for (let lat = box.south; lat < box.north; lat += cell) {
    for (let lon = box.west; lon < box.east; lon += cell) {
      out.push([Math.min(lat + cell, box.north), lon, lat, Math.min(lon + cell, box.east)].join('|'));
    }
  }
  return out;
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);

export interface GeosearchOptions {
  api?: ApiFn;
  onError?: (cell: string, error: unknown) => void;
  onStats?: (s: { cells: number; hits: number; kept: number }) => void;
}

interface GeoPage {
  title: string;
  imageinfo?: Array<{ url?: string; width?: number; height?: number; extmetadata?: Record<string, { value?: string }> }>;
  coordinates?: Array<{ lat?: number; lon?: number }>;
}

/** Every geotagged file in the county's box that is a photograph of a place. */
export async function geosearchCounty(box: CountyBox, opts: GeosearchOptions = {}): Promise<CandidateFile[]> {
  const api = opts.api ?? commonsApi;
  const seen = new Map<string, CandidateFile>();
  const cells = tiles(box);
  let hits = 0;

  for (const bbox of cells) {
    let d: { query?: { pages?: GeoPage[] } };
    try {
      d = (await api({
        action: 'query', generator: 'geosearch', ggsbbox: bbox, ggslimit: 500, ggsnamespace: 6,
        prop: 'imageinfo|coordinates', iiprop: 'url|size|extmetadata', colimit: 500,
      })) as { query?: { pages?: GeoPage[] } };
    } catch (e) {
      // 🔴 One refused cell must not cost the county, exactly as one bad category does not.
      opts.onError?.(bbox, e);
      continue;
    }
    for (const p of d.query?.pages ?? []) {
      hits++;
      if (seen.has(p.title) || !isPlacePhotograph(p.title)) continue;
      const ii = p.imageinfo?.[0];
      if (!ii) continue;
      const md = ii.extmetadata ?? {};
      const c = p.coordinates?.[0];
      seen.set(p.title, {
        title: p.title,
        url: ii.url ?? '',
        width: ii.width ?? 0,
        height: ii.height ?? 0,
        licence: str(md.LicenseShortName?.value),
        author: str(md.Artist?.value),
        date: str(md.DateTimeOriginal?.value)?.slice(0, 40) ?? null,
        sourceCategory: 'geosearch',
        // The coordinate Commons searched on. attachCoordinates fills any that are missing.
        lat: typeof c?.lat === 'number' ? c.lat : null,
        lon: typeof c?.lon === 'number' ? c.lon : null,
        caption: null,
        creditUrl: null,
      });
    }
  }
  opts.onStats?.({ cells: cells.length, hits, kept: seen.size });
  return [...seen.values()];
}
