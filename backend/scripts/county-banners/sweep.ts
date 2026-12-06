/**
 * Stage 1 -- RECALL. Sweep Commons categories for county banner candidates.
 *
 * 🔴 SWEEP CATEGORIES AND THEIR SUBCATEGORIES, NOT KEYWORD SEARCH. Carried forward from
 * sweep-commons-banner-candidates.py, which learned it the hard way: the Bend banner's
 * source was missed by keyword search, by three relevant categories and by the Wikipedia
 * article images, and was found only by sweeping ~1,328 files. Recall matters more than
 * precision here, because precision is the NEXT stage's job and it is exact (a polygon).
 *
 * 🔴 A CATEGORY NAME IS NOT A JURISDICTION. Nothing this module returns is evidence of
 * where a photograph was taken. `sourceCategory` is kept for debugging only.
 *
 * Spec: docs/superpowers/specs/2026-11-19-county-banner-sourcing-design.md
 */
import { commonsApi } from './commonsClient.js';
import type { CandidateFile } from './types.js';

export type ApiFn = (params: Record<string, string | number>) => Promise<unknown>;

export interface SweepOptions {
  /** Levels of subcategory to descend. Commons buries good files one level down. */
  depth?: number;
  api?: ApiFn;
  onError?: (category: string, error: unknown) => void;
  /** Zero categories found is a different finding from zero files: the title missed. */
  onStats?: (stats: { categories: number; files: number }) => void;
}

interface CatMember { title: string }
interface ImageInfo { url?: string; width?: number; height?: number; extmetadata?: Record<string, { value?: string }> }
interface PageRow { title: string; imageinfo?: ImageInfo[] }

const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);

/** Category titles to sweep for one county. */
export function countyCategoryRoots(countyName: string, stateName: string, seatName: string | null): string[] {
  // `geofence_boundaries.name` already reads "Dawson County", so never append "County".
  const roots = [`Category:${countyName}, ${stateName}`, `Category:${countyName}`];
  // The subject rule admits the county seat (spec, "Subject rule"), so it is swept
  // directly as well as reached through the county's subcategories.
  if (seatName) roots.push(`Category:${seatName}, ${stateName}`);
  return roots;
}

/**
 * 🔴🔴 A PLACE INSIDE A COUNTY IS NOT RELIABLY A SUBCATEGORY OF IT, AND THE SHORTFALL IS SILENT.
 * `countyCategoryRoots` has always accepted a county seat, and build-state-candidates passed
 * null, on the reasoning that the seat is reached through the county category's subcategories.
 *
 * 🔴 MEASURED 2026-12-02 against Commons. Of Allen County, Indiana's seven incorporated places,
 * NOT ONE is a subcategory of Category:Allen County, Indiana:
 *     Category:Fort Wayne, Indiana      95 files   not a subcategory
 *     Category:New Haven, Indiana        6 files   not a subcategory
 *     Category:Huntertown, Indiana       6 files   not a subcategory
 *     ... and four more
 * The whole county sweep returned 128 files. Fort Wayne alone holds 95 nobody had looked at —
 * Indiana's second city, and the county came back with TWO usable candidates.
 *
 * ⚠ AND IT IS TRUE IN SOME COUNTIES AND FALSE IN OTHERS, which is worse than being wrong
 * everywhere: Pike's and Pulaski's places ARE subcategories, so the same run proves the
 * assumption both right and wrong and nothing says which county got which.
 *
 * ▶ Our own G4110 place polygons already answer "which places are in this county" — the caption
 * lane has used them since 2026-11-20. This asks them one stage earlier, for recall instead of
 * for confirmation. Geometry remains the arbiter of membership: a wider sweep cannot admit an
 * out-of-county photograph, it can only stop us missing an in-county one.
 */
export function placeCategoryRoots(places: string[], stateName: string): string[] {
  return [...new Set(places)].filter((p) => p.trim() !== '').map((p) => `Category:${p}, ${stateName}`);
}

async function subcategories(cat: string, depth: number, api: ApiFn, seen: Set<string>, onError?: SweepOptions['onError']): Promise<void> {
  if (seen.has(cat) || depth < 0) return;
  seen.add(cat);
  if (depth === 0) return;
  try {
    const d = (await api({ action: 'query', list: 'categorymembers', cmtitle: cat, cmtype: 'subcat', cmlimit: 500 })) as { query?: { categorymembers?: CatMember[] } };
    for (const m of d.query?.categorymembers ?? []) await subcategories(m.title, depth - 1, api, seen, onError);
  } catch (e) {
    onError?.(cat, e);
  }
}

/**
 * 🔴🔴 CONTINUE ON THE GENERATOR ONLY. MediaWiki's `continue` object MIXES the continuations of
 * every module in one query, and `prop=imageinfo` contributes its own — `iistart`, which asks for
 * the next OLD REVISION of a file that has been re-uploaded. Feeding that back returns the same
 * revision with the same token, for ever: one request per iteration, every one HTTP 200 in
 * milliseconds, nothing written, nothing logged, no deadline tripped.
 *
 * 🔴 MEASURED 2026-12-02, Category:Samuel J. Vining (reached from Randolph County, Indiana):
 *     page 1  1 file  continue={"iistart":"2012-12-12T03:53:59Z","continue":"||"}
 *     page 2  1 file  continue={"iistart":"2012-12-12T03:53:59Z","continue":"||"}   <- IDENTICAL
 * Randolph County never finished on any sweep of Indiana.
 *
 * ⚠ IT IS INDISTINGUISHABLE FROM A SLOW COUNTY FROM OUTSIDE, and the per-request deadline added
 * on 2026-12-01 cannot see it, because nothing here is slow — the loop is. ONE re-uploaded file
 * anywhere in a county's categories wedges that county, so this is national, not an Indiana quirk.
 *
 * ▶ No `gcmcontinue` means the CATEGORY is exhausted, whatever other modules still want.
 */
function generatorContinue(cont: Record<string, string> | undefined): Record<string, string> | null {
  const next = cont?.gcmcontinue;
  if (!next) return null;
  return { gcmcontinue: next, continue: cont?.continue ?? 'gcmcontinue||' };
}

/** Longest real Commons Artist value measured over Indiana's 289 shortlisted files: 280 chars. */
const ARTIST_MAX = 2000;

/**
 * 🔴 THE CAP WAS CUTTING THE MARKUP, AND THE NAME LIVES AFTER THE MARKUP. Commons' Artist field is
 * HTML, and this read `.slice(0, 120)` on it, so an anchor longer than 120 characters was severed
 * mid-tag and the person's name went with it.
 *
 * 🔴 MEASURED 2026-12-02 over Indiana's 289 shortlisted files: 67 hit the cap. 41 lost the credit
 * line ENTIRELY, and the other 26 produced a PARTIAL name that reads as a whole one —
 * "William Alden from Louisvi", "Warren LeMay from Cullowhe", "Ben Schumin from Montgomer".
 * The second half is the dangerous half: these are CC BY and CC BY-SA files, where the credit IS
 * the licence condition, and a truncated attribution looks exactly like a complete one.
 *
 * ⚠ AND THE DATABASE CHECK CANNOT SEE IT. county_banner_candidates_credited tests
 * `btrim(author) <> ''`, which a severed `<a href="...` passes — so the gate that exists to stop
 * an uncreditable banner is satisfied by the markup alone.
 *
 * Keep the value verbatim, because it is the evidence; and if it ever exceeds a bound seven times
 * the longest yet seen, degrade to the READABLE credit rather than to a broken tag. plainText caps
 * the TEXT, which can only shorten a name, never destroy it — the order this file already uses for
 * captions, three lines below.
 */
function artistField(v: string | undefined): string | null {
  const raw = str(v);
  if (!raw) return null;
  return raw.length <= ARTIST_MAX ? raw : plainText(raw);
}

async function filesIn(cat: string, api: ApiFn): Promise<CandidateFile[]> {
  const out: CandidateFile[] = [];
  let cont: Record<string, string> = {};
  for (;;) {
    const d = (await api({ action: 'query', generator: 'categorymembers', gcmtitle: cat, gcmtype: 'file', gcmlimit: 500, prop: 'imageinfo', iiprop: 'url|size|extmetadata', ...cont })) as
      { query?: { pages?: PageRow[] }; continue?: Record<string, string> };
    for (const p of d.query?.pages ?? []) {
      const ii = p.imageinfo?.[0];
      if (!ii) continue;
      const md = ii.extmetadata ?? {};
      out.push({
        title: p.title,
        url: ii.url ?? '',
        width: ii.width ?? 0,
        height: ii.height ?? 0,
        licence: str(md.LicenseShortName?.value),
        author: artistField(md.Artist?.value),
        date: str(md.DateTimeOriginal?.value)?.slice(0, 40) ?? null,
        sourceCategory: cat,
        lat: null,
        lon: null,
        // Already in the response -- iiprop asks for all of extmetadata -- and simply never
        // read until the caption lane needed them. ImageDescription is HTML; ObjectName is the
        // plainer title and is preferred when the description strips to nothing.
        caption: plainText(md.ImageDescription?.value) ?? plainText(md.ObjectName?.value),
        creditUrl: firstUrl(md.Credit?.value),
      });
    }
    const next = generatorContinue(d.continue);
    if (!next) return out;
    cont = next;
  }
}

/** Commons metadata fields are HTML. A caption a person cannot read is not a caption. */
function plainText(v: string | undefined): string | null {
  if (!v) return null;
  const s = v
    .replace(/<[^>]*>/g, ' ')
    .replace(/<[^>]*$/, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
  return s ? s.slice(0, 400) : null;
}

/** The first http(s) URL inside a Source field, which is usually HTML carrying an anchor. */
function firstUrl(v: string | undefined): string | null {
  if (!v) return null;
  const m = /https?:\/\/[^\s"'<>]+/.exec(v);
  return m ? m[0] : null;
}

/** Every distinct file in `roots` and their subcategories, first category wins. */
export async function sweepCategories(roots: string[], opts: SweepOptions = {}): Promise<CandidateFile[]> {
  const api = opts.api ?? commonsApi;
  const depth = opts.depth ?? 1;
  const cats = new Set<string>();
  for (const r of roots) await subcategories(r, depth, api, cats, opts.onError);

  opts.onStats?.({ categories: cats.size, files: 0 });

  const seenTitles = new Set<string>();
  const files: CandidateFile[] = [];
  // Roots first, so `sourceCategory` names the closest category a file was found in.
  for (const cat of [...roots.filter((r) => cats.has(r)), ...[...cats].filter((c) => !roots.includes(c))]) {
    let got: CandidateFile[];
    try {
      got = await filesIn(cat, api);
    } catch (e) {
      // 🔴 One bad category must not cost the rest of the county.
      opts.onError?.(cat, e);
      continue;
    }
    for (const f of got) {
      if (seenTitles.has(f.title)) continue;
      seenTitles.add(f.title);
      files.push(f);
    }
  }
  opts.onStats?.({ categories: cats.size, files: files.length });
  return files;
}
