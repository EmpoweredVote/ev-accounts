/**
 * The pipeline, end to end, for one state.
 *
 * Writes one JSON file per county as that county completes, so a crash costs one county
 * rather than a state, and a second run resumes rather than re-sweeping.
 *
 * 🔴 `swept` IS THE FIELD THAT KEEPS THIS HONEST. A county that was never looked at and
 * a county with no photographs are different findings, and they produce an identical
 * empty candidate list. Only `swept` separates them. A run that crashes leaves
 * `swept: false` behind, and the next run picks exactly those up again -- which is why
 * 20 empty Nebraska counties could be trusted as genuinely empty rather than skipped.
 *
 * 🔴 AND `swept` IS ONLY HONEST IF PARTIAL FAILURES REACH IT. `sweepCategories` keeps
 * going past a category that errors, which is right -- one bad category must not cost
 * the county -- but a caller that discards those errors publishes "I looked and there
 * was nothing" after a WAF challenge ate half the sweep. So errors are collected and a
 * county that had any is NOT marked swept.
 *
 * Spec: docs/superpowers/specs/2026-11-19-county-banner-sourcing-design.md
 */
import fs from 'node:fs';
import path from 'node:path';
import type { CandidateFile, CountyCandidates } from './types.js';
import { listCounties, listPlacesInCounty, countyBoundingBox, attachCoordinates, assignToCounties, type QueryFn, type AssignResult, type CountyBox } from './locate.js';
// ⚠ `isPlacePhotograph` now screens TWO lanes, so its home in geosearch.ts reads narrower than
// it is. It is a question about the KIND of file, not about where the file came from.
import { geosearchCounty, isPlacePhotograph, type GeosearchOptions } from './geosearch.js';
import { confirmByCaption, type PlaceNames, type CaptionResult } from './caption.js';
import { sweepCategories, countyCategoryRoots, placeCategoryRoots, type SweepOptions } from './sweep.js';
import { filterCandidates } from './filter.js';
import { rankCandidates, selectSpread, PAGE_SIZE } from './rank.js';
import { renderSourceFrame } from './render.js';
import { fetchResource } from './commonsClient.js';

/** USPS -> the 2-digit FIPS `geofence_boundaries.state` actually holds. */
export const STATE_FIPS: Record<string, string> = {
  AL: '01', AK: '02', AZ: '04', AR: '05', CA: '06', CO: '08', CT: '09', DE: '10', DC: '11',
  FL: '12', GA: '13', HI: '15', ID: '16', IL: '17', IN: '18', IA: '19', KS: '20', KY: '21',
  LA: '22', ME: '23', MD: '24', MA: '25', MI: '26', MN: '27', MS: '28', MO: '29', MT: '30',
  NE: '31', NV: '32', NH: '33', NJ: '34', NM: '35', NY: '36', NC: '37', ND: '38', OH: '39',
  OK: '40', OR: '41', PA: '42', RI: '44', SC: '45', SD: '46', TN: '47', TX: '48', UT: '49',
  VT: '50', VA: '51', WA: '53', WV: '54', WI: '55', WY: '56', PR: '72',
};

/** The state's full name, for Commons category titles. */
const STATE_NAME: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado',
  CT: 'Connecticut', DE: 'Delaware', DC: 'Washington, D.C.', FL: 'Florida', GA: 'Georgia',
  HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas',
  KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts',
  MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana',
  NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico',
  NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma',
  OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina',
  SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont',
  VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
  PR: 'Puerto Rico',
};

/**
 * What this pipeline knows how to produce. BUMP IT whenever a change means an already-swept
 * county holds less than a fresh sweep would give.
 *
 * 🔴 WITHOUT THIS, RESUME SILENTLY DISABLES EVERY NEW STAGE. Resume used to skip any county
 * with `swept: true`, so Nebraska's 93 counties — already on disk from the 2026-11-19 run,
 * with no `unlocatedFiles` because that field did not exist — would never have been re-swept,
 * and the caption lane would have had no state left where it could fire. The lane was built
 * for exactly those 20 empty Nebraska counties. Found in review (I5).
 *
 *   1  the original pipeline (plan 1): geometry lane only, unlocated files counted and dropped
 *   2  plan 2: unlocated files KEPT, caption lane, captions and credit URLs captured
 */
export const PIPELINE_VERSION = 2;

export interface BuildDeps {
  query: QueryFn;
  sweep?: (roots: string[], opts?: SweepOptions) => Promise<CandidateFile[]>;
  attach?: (files: CandidateFile[]) => Promise<CandidateFile[]>;
  assign?: (files: CandidateFile[], stateFips: string, query: QueryFn) => Promise<AssignResult>;
  /** Download and write the review frame. Injected in tests; defaults to a real fetch. */
  render?: (file: CandidateFile, outPath: string) => Promise<unknown>;
  /** Ask Commons what is geotagged inside the county's box. Injected in tests. */
  geosearch?: (box: CountyBox, opts?: GeosearchOptions) => Promise<CandidateFile[]>;
  /** Read a confirming page's text for the caption lane. Injected in tests. */
  fetchText?: (url: string) => Promise<string>;
  /**
   * Work on these geoids only; every other county in the state is left exactly as it is.
   *
   * 🔴 THIS EXISTS SO NOBODY IS EVER TEMPTED TO FAKE `swept`. Resume skips a county only
   * when its row says `swept: true`, so the obvious way to keep an expensive county out of
   * a re-run is to hand-edit that flag — which destroys the one field that separates "we
   * looked and found nothing" from "we never looked". Los Angeles on 2026-12-06 was the
   * case in point: already banner'd and not worth 42,045 files of re-sweeping, but its
   * sweep genuinely never completed, so saying otherwise would have been a lie in the data.
   *
   * An unlisted county is not written, not re-rendered, and not returned.
   */
  only?: string[];
}

/** What is written to disk: the operator's page plus the accounting behind it. */
export interface CountyFile extends CountyCandidates {
  allCandidates: CandidateFile[];
  /**
   * The files the polygon test could not place, KEPT rather than counted and dropped.
   * Measured on Delaware: 151 of 231 swept files (65%) have no coordinates at all, so a
   * pipeline that discards them is discarding most of the corpus and reporting the county as
   * empty. These are what the caption lane reads.
   */
  unlocatedFiles: CandidateFile[];
  /** The PIPELINE_VERSION that produced this row. Absent means version 1. */
  pipelineVersion: number;
  /** Files the sweep returned at all -- the denominator every other count sums to. */
  filesSwept: number;
  /** Zero categories is a DIFFERENT finding from zero files: the title probably missed. */
  categoriesFound: number;
  /** Categories that errored. Any at all means `swept` stays false. */
  categoryErrors: number;
  /** Located inside this state but in another county. Not ours, but not lost either. */
  otherCounty: number;
  unlocated: number;
  outside: number;
  /**
   * 🔴 WHICH RECALL LANES PRODUCED THIS ROW. The lanes were added at different times and
   * PIPELINE_VERSION was deliberately NOT bumped when the coordinate lane landed (2026-12-02),
   * because re-sweeping a county can push a photograph the operator already chose off its
   * shortlist. So Indiana holds counties swept by one lane beside counties swept by three, and
   * without this field nothing in the data says which — a county with two candidates would read
   * as a county with little to offer rather than as a county nobody has finished searching.
   */
  lanes: string[];
  /** Bounding-box cells the coordinate lane asked Commons about. 0 means it did not run. */
  geosearchCells: number;
  /** Place photographs the coordinate lane returned, after survey and orbital imagery. */
  geosearchKept: number;
}

/** 'Category:Bombay Hook, Delaware' -> 'Bombay Hook'. Recall only, never evidence on its own. */
function leafOf(category: string): string {
  return category.replace(/^Category:/, '').split(',')[0].trim();
}

/**
 * Read a page as text, for CONFIRMING a place name we already hold. Never for sourcing one.
 *
 * 🔴 THROUGH `fetchResource`, NOT A RAW FETCH. A 429 here used to be unretried, and the loss
 * was silent in the worst way: `confirmByCaption` would report "not located", which is also
 * its answer for a caption that genuinely does not name the county. A rate limit would have
 * read downstream as a finding about the photograph.
 */
async function fetchText(url: string): Promise<string> {
  const res = await fetchResource(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.text()).slice(0, 200_000);
}

/** Fetch the file and write its full, uncropped review frame. */
async function defaultRender(file: CandidateFile, outPath: string): Promise<unknown> {
  // 🔴 THE LIKELIEST HANG OF THE THREE: this downloads a full-size Commons original, often
  // tens of megabytes, and before the deadline was added a single stalled connection here
  // wedged the entire state sweep with no error, no log line and no exit.
  // A LONGER deadline than the API calls get — a 40MB original over a slow hop is legitimate
  // work, and killing it too eagerly would throw away candidates rather than hangs.
  // 🔴 AND THROUGH `fetchResource`: a raw fetch here lost 85 of 120 frames to 429s on
  // 2026-12-07. An option with no frame is one the operator is asked to judge unseen.
  const res = await fetchResource(file.url, { timeoutMs: 90_000 });
  if (!res.ok) throw new Error(`fetch ${file.title}: HTTP ${res.status}`);
  return renderSourceFrame(Buffer.from(await res.arrayBuffer()), outPath);
}

/** Read a county's previous row, treating an unreadable file as never swept. */
function readPrevious(file: string): CountyFile | null {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as CountyFile;
  } catch {
    // A crash mid-write leaves truncated JSON. Dying here would wedge the whole state
    // behind a file nobody can find without reading a stack trace.
    return null;
  }
}

/** Write via a temp file and rename, so a crash cannot leave half a row behind. */
function writeAtomic(file: string, row: CountyFile): void {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(row, null, 1));
  fs.renameSync(tmp, file);
}

export async function buildStateCandidates(stateUsps: string, outDir: string, deps: BuildDeps): Promise<CountyFile[]> {
  const usps = stateUsps.toUpperCase();
  const stateFips = STATE_FIPS[usps];
  if (!stateFips) throw new Error(`Unknown state code '${stateUsps}'. Known: ${Object.keys(STATE_FIPS).join(', ')}`);
  const stateName = STATE_NAME[usps];

  const sweep = deps.sweep ?? sweepCategories;
  const attach = deps.attach ?? ((f: CandidateFile[]) => attachCoordinates(f));
  const assign = deps.assign ?? assignToCounties;
  const render = deps.render ?? defaultRender;
  const geosearch = deps.geosearch ?? geosearchCounty;

  const imgDir = path.join(outDir, 'img');
  fs.mkdirSync(imgDir, { recursive: true });
  const counties = await listCounties(stateFips, deps.query);
  const rows: CountyFile[] = [];

  // A caller that names counties must name ones this state actually has; a typo'd geoid
  // would otherwise sweep nothing at all and exit 0, looking like a completed run.
  const only = deps.only && deps.only.length > 0 ? new Set(deps.only) : null;
  if (only) {
    const known = new Set(counties.map((c) => c.geoid));
    const unknown = [...only].filter((g) => !known.has(g));
    if (unknown.length > 0) {
      throw new Error(`--only names ${unknown.length} geoid(s) not in ${usps}: ${unknown.join(', ')}`);
    }
  }

  for (const county of counties) {
    if (only && !only.has(county.geoid)) {
      // Not asked for: return the row as it stands, untouched, so the caller's summary
      // still describes the whole state rather than only the slice that was worked on.
      const prev = readPrevious(path.join(outDir, `${county.geoid}.json`));
      if (prev) rows.push(prev);
      continue;
    }
    const file = path.join(outDir, `${county.geoid}.json`);
    // Resume: a county already swept is left alone. One left swept:false by a crashed
    // run is NOT -- that is the whole reason the flag exists.
    if (fs.existsSync(file)) {
      const prev = readPrevious(file);
      // Swept is not enough: a county swept by an OLDER pipeline holds less than a fresh sweep
      // would give it, and skipping it would disable every stage added since.
      if (prev?.swept && (prev.pipelineVersion ?? 1) >= PIPELINE_VERSION) { rows.push(prev); continue; }
    }

    const row: CountyFile = {
      geoid: county.geoid, name: county.name, swept: false, candidates: [], rejected: {},
      allCandidates: [], unlocatedFiles: [], pipelineVersion: PIPELINE_VERSION,
      filesSwept: 0, categoriesFound: 0, categoryErrors: 0,
      otherCounty: 0, unlocated: 0, outside: 0,
      lanes: [], geosearchCells: 0, geosearchKept: 0,
    };

    // 🔴 A STALL MUST NAME ITSELF. This loop used to print nothing per county, and the CLI
    // prints only a summary after every county is done — so a sweep that stopped mid-state was
    // indistinguishable from one doing slow work, for as long as you cared to wait. Measured on
    // Indiana 2026-12-01: 38 minutes of silence, twice, with the process healthy, a live
    // connection to Wikimedia and ~5% CPU. Three separate hypotheses were argued from that
    // silence and two were wrong, because there was nothing to read.
    // ⚠ Timing EACH PHASE, not just the county: "Newton took 28 minutes" does not say which of
    // the category walk, the geometry join, the caption lane or the image download took them.
    const t0 = Date.now();
    const since = () => `${((Date.now() - t0) / 1000).toFixed(1)}s`;
    const phase = (msg: string) => process.stderr.write(`  · ${county.geoid} ${since()} ${msg}\n`);
    process.stderr.write(`→ ${county.geoid} ${county.name}\n`);

    try {
      const errored: string[] = [];
      // The county's own places are swept as roots in their own right, because they are not
      // reliably subcategories of the county -- see placeCategoryRoots. `seatName` stays null:
      // the seat is one of these places, so naming it separately would add nothing.
      const { places: sweepPlaces } = await listPlacesInCounty(stateFips, county.geoid, deps.query);
      const roots = [...countyCategoryRoots(county.name, stateName, null), ...placeCategoryRoots(sweepPlaces, stateName)];
      phase(`walking ${roots.length} category root(s), ${sweepPlaces.length} of them places`);
      const swept = await sweep(roots, {
        onError: (cat, e) => {
          errored.push(cat);
          process.stderr.write(`  ! ${county.geoid} ${cat}: ${(e as Error).message}\n`);
        },
        onStats: (s) => { row.categoriesFound = s.categories; },
      });
      row.lanes = ['category', ...(sweepPlaces.length ? ['places'] : [])];

      // Stage 1b: ask Commons by COORDINATE. A photograph nobody filed under the county is
      // invisible to the category walk however good it is -- see geosearch.ts for the measurement.
      // Geometry still arbitrates: these files go through assignToCounties like any others.
      const box = await countyBoundingBox(stateFips, county.geoid, deps.query);
      let geo: CandidateFile[] = [];
      if (box) {
        phase('coordinate search');
        geo = await geosearch(box, {
          onError: (cell, e) => {
            errored.push(`geosearch ${cell}`);
            process.stderr.write(`  ! ${county.geoid} geosearch ${cell}: ${(e as Error).message}
`);
          },
          onStats: (s) => { row.geosearchCells = s.cells; row.geosearchKept = s.kept; },
        });
        row.lanes.push('geosearch');
      }
      // 🔴 A county with no box was NOT searched by coordinate, and `lanes` says so rather than
      // leaving the row indistinguishable from one the lane found nothing in.
      const seenTitles = new Set(swept.map((f) => f.title));
      for (const f of geo) if (!seenTitles.has(f.title)) { seenTitles.add(f.title); swept.push(f); }

      row.filesSwept = swept.length;
      row.categoryErrors = errored.length;

      phase(`swept ${swept.length} file(s) in ${row.categoriesFound} categor(ies); attaching coordinates`);
      const withCoords = await attach(swept);
      phase('assigning to counties by geometry');
      const placed = await assign(withCoords, stateFips, deps.query);
      const mine = placed.located.get(county.geoid) ?? [];
      // Located in the state but in some other county. Counted, so the accounting
      // closes and so a run can tell "not here" from "lost".
      let elsewhere = 0;
      for (const [geoid, list] of placed.located) if (geoid !== county.geoid) elsewhere += list.length;
      row.otherCounty = elsewhere;

      const { kept, rejected } = filterCandidates(mine);
      const ranked = rankCandidates(kept);
      row.allCandidates = ranked;
      // 🔴 NOT `ranked.slice(0, PAGE_SIZE)`. That handed whole pages to a single air museum;
      // see the measurement in rank.ts. `allCandidates` above keeps the pure rank order.
      row.candidates = selectSpread(ranked, PAGE_SIZE);
      row.rejected = rejected;
      row.unlocated = placed.unlocated.length;
      row.outside = placed.outside.length;
      row.unlocatedFiles = placed.unlocated;

      // --- the caption lane ------------------------------------------------------------
      // 🔴 RUN ONLY WHEN THE GEOMETRY LANE LEFT ROOM. Coordinates are the stronger claim and
      // the two are never summed; the caption lane fills the remaining option slots, it does
      // not compete for them.
      phase(`geometry gave ${row.candidates.length} of ${PAGE_SIZE}; ${placed.unlocated.length} unlocated file(s)`);
      if (row.candidates.length < PAGE_SIZE && placed.unlocated.length > 0) {
        const { places, placeListAvailable } =
          await listPlacesInCounty(stateFips, county.geoid, deps.query);
        // 🔴 SCREEN THE KIND OF FILE FIRST. `filterCandidates` tests size, licence and author —
        // it does not ask whether the thing is a photograph of a place, and the caption lane
        // never asked either. A county FLAG or a locator MAP passes every one of those tests and
        // carries a caption that names the county perfectly, so it is the EASIEST thing for this
        // lane to admit rather than the hardest. Measured on Nebraska 2026-12-05, before this
        // line existed: `Flag of Cherry.svg` (31031) and `Map of Nebraska highlighting the
        // Scottsbluff Micropolitan Statistical Area.svg` (31157) both qualified.
        // The geometry lane has been screened since it was written (geosearch.ts); this lane was
        // reading the same corpus without it.
        const { kept: captionEligible } = filterCandidates(
          placed.unlocated.filter((f) => isPlacePhotograph(f.title)),
        );
        for (const f of rankCandidates(captionEligible)) {
          if (row.candidates.length >= PAGE_SIZE) break;
          const names: PlaceNames = {
            county: county.name, state: stateName, stateUsps: usps,
            places, placeListAvailable,
            categoryLeaf: leafOf(f.sourceCategory),
          };
          const r: CaptionResult = await confirmByCaption(f, names, { fetchText: deps.fetchText ?? fetchText });
          if (!r.located) continue;
          row.candidates.push({
            ...f,
            locatedBy: 'caption',
            captionText: r.captionText ?? null,
            captionSourceUrl: r.captionSourceUrl ?? null,
            confirmingSourceUrl: r.confirmingSourceUrl ?? null,
            placeListAvailable: r.placeListAvailable ?? null,
          } as CandidateFile);
        }
      }

      // Render only what the operator will actually see.
      phase(`rendering ${row.candidates.length} frame(s)`);
      for (let i = 0; i < row.candidates.length; i++) {
        const out = path.join(imgDir, `${county.geoid}-${i}.jpg`);
        try {
          await render(row.candidates[i], out);
        } catch (e) {
          process.stderr.write(`  ! ${county.geoid} render ${row.candidates[i].title}: ${(e as Error).message}\n`);
        }
      }

      // 🔴 A county whose sweep lost a category has NOT been swept. Saying otherwise
      // publishes "nothing here" over a hole in the search.
      row.swept = errored.length === 0;
    } catch (e) {
      // swept stays false. The row is still written, so the next run finds it and
      // retries exactly this county rather than the whole state.
      row.categoryErrors = Math.max(1, row.categoryErrors);
      process.stderr.write(`  ! ${county.geoid} ${county.name}: ${(e as Error).message}\n`);
    }

    writeAtomic(file, row);
    rows.push(row);
  }
  return rows;
}
