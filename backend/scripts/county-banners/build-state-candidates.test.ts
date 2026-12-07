import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createCanvas } from '@napi-rs/canvas';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildStateCandidates, STATE_FIPS, PIPELINE_VERSION } from './build-state-candidates.js';
import type { CandidateFile } from './types.js';
import type { QueryFn } from './locate.js';

let dir: string;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-state-')); });
afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }); });

const NE = Array.from({ length: 93 }, (_, i) => ({ geo_id: `31${String(i * 2 + 1).padStart(3, '0')}`, name: `County ${i}`, geom_null: false, geom_valid: true, geom_in_bounds: true }));
const good = (title: string): CandidateFile => ({
  title, url: 'u', width: 3000, height: 2000, licence: 'CC BY 4.0', author: 'A', date: null,
  sourceCategory: 'c', lat: 40.8, lon: -99.7,
});

function deps(over: Partial<Parameters<typeof buildStateCandidates>[2]> = {}) {
  const query: QueryFn = async (sql) => (/ST_Contains/i.test(sql) ? [] : NE);
  return {
    query,
    sweep: async () => [] as CandidateFile[],
    attach: async (f: CandidateFile[]) => f,
    assign: async () => ({ located: new Map<string, CandidateFile[]>(), unlocated: [], outside: [] }),
    ...over,
  };
}

describe('STATE_FIPS', () => {
  it('maps USPS to the FIPS the boundary table uses', () => { expect(STATE_FIPS.NE).toBe('31'); });
  it('covers all 50 states plus DC', () => { expect(Object.keys(STATE_FIPS).length).toBeGreaterThanOrEqual(51); });
});

/**
 * 🔴 WHY `only` EXISTS. Resume skips a county only when its row says `swept: true`, so the
 * tempting way to keep one expensive county out of a re-run is to hand-edit that flag —
 * which destroys the field separating "looked, found nothing" from "never looked".
 * `only` is the honest way to do the same thing.
 */
describe('buildStateCandidates — working on named counties only', () => {
  it('sweeps the named counties and leaves every other row untouched on disk', async () => {
    const swept: string[] = [];
    const d = deps({ sweep: async () => { swept.push('x'); return [] as CandidateFile[]; } });
    await buildStateCandidates('NE', dir, { ...d, only: ['31001', '31005'] });
    expect(swept).toHaveLength(2);
    expect(fs.existsSync(path.join(dir, '31001.json'))).toBe(true);
    expect(fs.existsSync(path.join(dir, '31005.json'))).toBe(true);
    expect(fs.existsSync(path.join(dir, '31003.json'))).toBe(false);
  });

  it('does not re-sweep, re-render or rewrite a county left out of the list', async () => {
    // First run writes 31003 with a known shape.
    await buildStateCandidates('NE', dir, { ...deps(), only: ['31003'] });
    const before = fs.readFileSync(path.join(dir, '31003.json'), 'utf8');
    // Second run names a different county; 31003 must come back byte-identical.
    await buildStateCandidates('NE', dir, { ...deps(), only: ['31001'] });
    expect(fs.readFileSync(path.join(dir, '31003.json'), 'utf8')).toBe(before);
  });

  it('still returns the whole state, so a summary is never silently about a slice', async () => {
    await buildStateCandidates('NE', dir, { ...deps(), only: ['31001'] });
    const rows = await buildStateCandidates('NE', dir, { ...deps(), only: ['31005'] });
    // 31001 and 31005 exist on disk and come back; the other 91 have no row yet.
    expect(rows.map((r) => r.geoid).sort()).toEqual(['31001', '31005']);
  });

  it('refuses a geoid the state does not have, rather than sweeping nothing and exiting clean', async () => {
    await expect(buildStateCandidates('NE', dir, { ...deps(), only: ['31001', '06037'] }))
      .rejects.toThrow(/06037/);
  });

  it('with no list, behaves exactly as before', async () => {
    const rows = await buildStateCandidates('NE', dir, { ...deps(), only: [] });
    expect(rows).toHaveLength(93);
  });
});

describe('buildStateCandidates', () => {
  it('emits a row for every county in the state, including those with no candidates', async () => {
    const rows = await buildStateCandidates('NE', dir, deps());
    expect(rows).toHaveLength(93);
    expect(rows.every((r) => r.swept)).toBe(true);
  });

  it('marks a county whose sweep threw as swept:false, distinct from zero candidates', async () => {
    // Review Focus 5: a crashed run must never read as genuine absence.
    let n = 0;
    const rows = await buildStateCandidates('NE', dir, deps({
      sweep: async () => { if (++n === 1) throw new Error('boom'); return []; },
    }));
    expect(rows[0].swept).toBe(false);
    expect(rows[0].candidates).toEqual([]);
    expect(rows[1].swept).toBe(true);
    expect(rows.filter((r) => !r.swept)).toHaveLength(1);
  });

  it('caps candidates at five per county and keeps the rest retrievable', async () => {
    const twelve = Array.from({ length: 12 }, (_, i) => good(`f${i}.jpg`));
    const rows = await buildStateCandidates('NE', dir, deps({
      sweep: async () => twelve,
      assign: async () => ({ located: new Map([[NE[0].geo_id, twelve]]), unlocated: [], outside: [] }),
    }));
    const r = rows.find((x) => x.geoid === NE[0].geo_id)!;
    expect(r.candidates).toHaveLength(5);
    const all = JSON.parse(fs.readFileSync(path.join(dir, `${NE[0].geo_id}.json`), 'utf8'));
    expect(all.allCandidates).toHaveLength(12);
  });

  it('carries the rejection counts onto the county row', async () => {
    const small = [{ ...good('tiny.jpg'), width: 100, height: 100 }];
    const rows = await buildStateCandidates('NE', dir, deps({
      sweep: async () => small,
      assign: async () => ({ located: new Map([[NE[0].geo_id, small]]), unlocated: [], outside: [] }),
    }));
    expect(rows.find((x) => x.geoid === NE[0].geo_id)!.rejected.too_small).toBe(1);
  });

  it('is resumable — a second run does not re-sweep a county already written', async () => {
    let sweeps = 0;
    const d = deps({ sweep: async () => { sweeps++; return []; } });
    await buildStateCandidates('NE', dir, d);
    const first = sweeps;
    await buildStateCandidates('NE', dir, d);
    expect(sweeps).toBe(first);
  });

  it('re-sweeps a county left swept:false by an earlier crashed run', async () => {
    let n = 0;
    const d = deps({ sweep: async () => { if (++n === 1) throw new Error('boom'); return []; } });
    await buildStateCandidates('NE', dir, d);
    const before = n;
    await buildStateCandidates('NE', dir, d);
    expect(n).toBe(before + 1);   // exactly the one that failed, not all 93
  });

  it('rejects an unknown state code rather than querying with undefined', async () => {
    await expect(buildStateCandidates('ZZ', dir, deps())).rejects.toThrow(/ZZ/);
  });
});

describe('buildStateCandidates — failures that would otherwise read as absence', () => {
  it('refuses swept:true when a category errored during the sweep', async () => {
    // A WAF challenge on ONE request made the client throw correctly, sweepCategories
    // skipped that category, and the county then claimed it had been swept and found
    // nothing. The throw was defended in the client and discarded by the caller.
    const rows = await buildStateCandidates('NE', dir, deps({
      sweep: async (_roots, opts) => { opts?.onError?.('Category:Blocked', new Error('challenge')); return []; },
    }));
    expect(rows[0].swept).toBe(false);
    expect(rows[0].categoryErrors).toBe(1);
  });

  it('counts a file that landed in a DIFFERENT county of the same state', async () => {
    const mine = [good('mine.jpg')];
    const theirs = [good('theirs.jpg')];
    const rows = await buildStateCandidates('NE', dir, deps({
      sweep: async () => [...mine, ...theirs],
      assign: async () => ({ located: new Map([[NE[0].geo_id, mine], [NE[1].geo_id, theirs]]), unlocated: [], outside: [] }),
    }));
    expect(rows.find((r) => r.geoid === NE[0].geo_id)!.otherCounty).toBe(1);
  });

  it('accounts for every swept file: located + other + unlocated + outside + rejected', async () => {
    const files = [good('a.jpg'), { ...good('b.jpg'), width: 100, height: 100 }, good('c.jpg')];
    const rows = await buildStateCandidates('NE', dir, deps({
      sweep: async () => files,
      assign: async () => ({ located: new Map([[NE[0].geo_id, [files[0], files[1]]], [NE[1].geo_id, [files[2]]]]), unlocated: [], outside: [] }),
    }));
    const r = rows.find((x) => x.geoid === NE[0].geo_id)!;
    const rejected = Object.values(r.rejected).reduce((a, b) => a + b, 0);
    expect(r.allCandidates.length + rejected + r.otherCounty + r.unlocated + r.outside).toBe(r.filesSwept);
  });

  it('records how many categories were found, so a wrong category title is visible', async () => {
    // Virginia's independent cities are named "Richmond city", so both roots miss and
    // the county reports zero candidates while looking perfectly swept.
    const rows = await buildStateCandidates('NE', dir, deps({
      sweep: async (_r, opts) => { opts?.onStats?.({ categories: 0, files: 0 }); return []; },
    }));
    expect(rows[0].categoriesFound).toBe(0);
  });

  it('treats a truncated county file as unswept instead of dying on it', async () => {
    const d = deps();
    await buildStateCandidates('NE', dir, d);
    fs.writeFileSync(path.join(dir, `${NE[0].geo_id}.json`), '{"geoid":"31001","swep');
    const rows = await buildStateCandidates('NE', dir, d);
    expect(rows).toHaveLength(93);
    expect(rows[0].swept).toBe(true);
  });

  it('renders the capped candidates, not all of them', async () => {
    const twelve = Array.from({ length: 12 }, (_, i) => good(`f${i}.jpg`));
    const rendered: string[] = [];
    await buildStateCandidates('NE', dir, deps({
      sweep: async () => twelve,
      assign: async () => ({ located: new Map([[NE[0].geo_id, twelve]]), unlocated: [], outside: [] }),
      render: async (f) => { rendered.push(f.title); },
    }));
    expect(rendered).toHaveLength(5);
  });
});

describe('the caption lane', () => {
  const unlocated = {
    title: 'File:Bombay Hook.jpg', url: 'https://upload.wikimedia.org/a.jpg',
    width: 3000, height: 1200, licence: 'cc0', author: 'Someone', date: null,
    sourceCategory: 'Category:Bombay Hook, Delaware', lat: null, lon: null,
    caption: 'The refuge at Bombay Hook, Delaware', creditUrl: 'https://www.flickr.com/photos/x',
  };

  const deps = (overrides = {}) => ({
    query: async (sql: string) => {
      if (sql.includes('G4110')) return [{ state_places: '0', places: [] }];
      return [{ geo_id: '10001', name: 'Kent County', geom_null: false, geom_valid: true, geom_in_bounds: true }];
    },
    sweep: async () => [unlocated],
    attach: async (f: unknown[]) => f,
    assign: async () => ({ located: new Map(), unlocated: [unlocated], outside: [] }),
    render: async () => ({}),
    fetchText: async () => 'Bombay Hook National Wildlife Refuge, Delaware.',
    ...overrides,
  });

  it('persists unlocatedFiles alongside the unlocated count', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-lane-'));
    const rows = await buildStateCandidates('DE', dir, deps() as never);
    expect(rows[0].unlocated).toBe(1);
    expect(rows[0].unlocatedFiles).toHaveLength(1);
    expect(rows[0].unlocatedFiles[0].title).toBe('File:Bombay Hook.jpg');
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('refuses a county FLAG or a locator MAP, however perfectly its caption names the county', async () => {
    // 🔴 These are the EASIEST files for this lane to admit, not the hardest: an SVG flag passes
    // size, licence and author, and its caption names the county better than any photograph does.
    // Both are real, measured on Nebraska 2026-12-05 before the screen was wired in.
    // ⚠ ONLY THE TITLE VARIES. The caption, category and credit URL stay exactly as the file
    // that this suite already proves IS promoted, so the screen is the only thing that can
    // reject these. An earlier version of this test also changed the caption, which made the
    // caption lane refuse them on leg 1 and the test passed with the screen removed.
    for (const title of [
      'File:Flag of Cherry.svg',
      'File:Map of Nebraska highlighting the Scottsbluff Micropolitan Statistical Area.svg',
      'File:ISS047-E-26819 - View of Earth.jpg',
      'File:STS122-E-9476 - View of Earth.jpg',
    ]) {
      const bad = { title };
      const file = { ...unlocated, title };
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-lane-'));
      const rows = await buildStateCandidates('DE', dir, deps({
        sweep: async () => [file],
        assign: async () => ({ located: new Map(), unlocated: [file], outside: [] }),
      }) as never);
      expect(rows[0].candidates, bad.title).toHaveLength(0);
      // It is still KEPT in the unplaced pool — screened out of the options, not erased.
      expect(rows[0].unlocatedFiles, bad.title).toHaveLength(1);
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('promotes a confirmed caption file into the options, marked located by caption', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-lane-'));
    const rows = await buildStateCandidates('DE', dir, deps() as never);
    const c = rows[0].candidates[0] as unknown as Record<string, unknown>;
    expect(c.locatedBy).toBe('caption');
    expect(c.captionText).toBe('The refuge at Bombay Hook, Delaware');
    expect(c.captionSourceUrl).toContain('commons.wikimedia.org/wiki/');
    expect(c.confirmingSourceUrl).toBe('https://www.flickr.com/photos/x');
    // 🔴 Delaware holds no place polygons, so the operator must be TOLD the caption could not
    // be checked against our own place list rather than being left to assume it was.
    expect(c.placeListAvailable).toBe(false);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('leaves a file out when the second source does not name the place', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-lane-'));
    const rows = await buildStateCandidates('DE', dir,
      deps({ fetchText: async () => 'A photograph of a barn.' }) as never);
    expect(rows[0].candidates).toHaveLength(0);
    expect(rows[0].unlocatedFiles).toHaveLength(1);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe('resume and the pipeline version (review I5)', () => {
  const county = { geo_id: '10001', name: 'Kent County', geom_null: false, geom_valid: true, geom_in_bounds: true };
  const deps = () => ({
    query: async (sql: string) => (sql.includes('G4110') ? [{ state_places: '0', places: [] }] : [county]),
    sweep: async () => [],
    attach: async (f: unknown[]) => f,
    assign: async () => ({ located: new Map(), unlocated: [], outside: [] }),
    render: async () => ({}),
    fetchText: async () => '',
  });

  it('stamps the pipeline version it was swept by', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-ver-'));
    const rows = await buildStateCandidates('DE', dir, deps() as never);
    expect(rows[0].pipelineVersion).toBe(PIPELINE_VERSION);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('re-sweeps a county swept by an OLDER pipeline, so a new lane can reach it', async () => {
    // 🔴 Nebraska's 20 empty counties are already on disk as swept:true with no unlocatedFiles.
    // Resuming on `swept` alone would mean the caption lane never runs for the state it was
    // built for — the lane would have no state left where it could fire. Review finding I5.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-ver-'));
    fs.writeFileSync(path.join(dir, '10001.json'), JSON.stringify({
      geoid: '10001', name: 'Kent County', swept: true, candidates: [], rejected: {},
      allCandidates: [], filesSwept: 9, categoriesFound: 1, categoryErrors: 0,
      otherCounty: 0, unlocated: 7, outside: 0,            // no unlocatedFiles, no version
    }));
    let swept = false;
    const d = { ...deps(), sweep: async () => { swept = true; return []; } };
    const rows = await buildStateCandidates('DE', dir, d as never);
    expect(swept).toBe(true);
    expect(rows[0].pipelineVersion).toBe(PIPELINE_VERSION);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('still skips a county already swept by THIS pipeline', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-ver-'));
    await buildStateCandidates('DE', dir, deps() as never);
    let swept = false;
    const d = { ...deps(), sweep: async () => { swept = true; return []; } };
    await buildStateCandidates('DE', dir, d as never);
    expect(swept).toBe(false);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

/**
 * 🔴🔴 THE RENDER PATH IS A CALLER OF THE RATE-LIMITED CLIENT, AND FOR A WHILE IT WAS NOT.
 *
 * #1871 taught `commonsApi` to obey a 429. The image download never went through it: it called
 * `fetchWithDeadline` raw, so a rate limit there lost the frame outright with no retry.
 * Measured 2026-12-07 re-rendering California: 120 originals requested back to back,
 * **85 LOST TO 429**. The operator is then asked to choose between photographs with no picture.
 *
 * ⚠ THIS TEST EXERCISES THE REAL `defaultRender`, not an injected one. A unit test of
 * `fetchResource` alone would stay green through exactly the regression this guards: a caller
 * quietly going back to a raw fetch.
 */
describe('buildStateCandidates — downloading a frame obeys a rate limit', () => {
  it('retries a 429 on the image itself and still writes the frame', async () => {
    const png = await createCanvas(4, 4).encode('png');
    let calls = 0;
    vi.stubGlobal('fetch', vi.fn(async () => {
      calls++;
      if (calls === 1) {
        return { status: 429, ok: false, headers: { get: () => '0' } } as unknown as Response;
      }
      return {
        status: 200, ok: true, headers: { get: () => null },
        arrayBuffer: async () => png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength),
      } as unknown as Response;
    }));
    try {
      const one = [{ ...good('f0.jpg'), url: 'https://upload.wikimedia.org/f0.jpg' }];
      await buildStateCandidates('NE', dir, deps({
        sweep: async () => one,
        assign: async () => ({ located: new Map([[NE[0].geo_id, one]]), unlocated: [], outside: [] }),
        only: [NE[0].geo_id],
      }));
      // Two calls for one frame: the 429, then the retry that succeeded.
      expect(calls).toBe(2);
      expect(fs.existsSync(path.join(dir, 'img', `${NE[0].geo_id}-0.jpg`))).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

/**
 * 🔴🔴 AND SO IS THE CAPTION LANE -- WHERE THE LOSS IS WORSE THAN A MISSING PICTURE.
 *
 * `confirmByCaption` catches whatever the page read throws and answers `located: false`, which
 * is ALSO its answer for a caption that genuinely does not name the county. So an unretried
 * 429 did not look like a rate limit downstream; it looked like a FINDING ABOUT THE PHOTOGRAPH,
 * and the candidate was dropped on the strength of it.
 */
describe('buildStateCandidates — the caption lane obeys a rate limit too', () => {
  it('retries a 429 on the confirming source instead of reading it as "not located"', async () => {
    const CONFIRM = 'https://example.org/confirm';
    const unlocated = [{
      ...good('f0.jpg'),
      url: 'https://upload.wikimedia.org/f0.jpg',
      caption: 'A view in County 0, Nebraska.',
      creditUrl: CONFIRM,
    }];
    let confirmCalls = 0;
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (String(url) !== CONFIRM) {
        // The frame download; irrelevant here and allowed to fail into its own catch.
        return { status: 404, ok: false, headers: { get: () => null } } as unknown as Response;
      }
      confirmCalls++;
      if (confirmCalls === 1) {
        return { status: 429, ok: false, headers: { get: () => '0' } } as unknown as Response;
      }
      return {
        status: 200, ok: true, headers: { get: () => null },
        text: async () => 'County 0 is in Nebraska.',
      } as unknown as Response;
    }));
    try {
      const rows = await buildStateCandidates('NE', dir, deps({
        sweep: async () => unlocated,
        assign: async () => ({ located: new Map(), unlocated, outside: [] }),
        only: [NE[0].geo_id],
      }));
      // Two calls for one page: the 429, then the retry that answered.
      expect(confirmCalls).toBe(2);
      // And the candidate survived, rather than being dropped as "the caption does not confirm".
      const r = rows.find((x) => x.geoid === NE[0].geo_id)!;
      expect(r.candidates.map((c) => c.title)).toEqual(['f0.jpg']);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
