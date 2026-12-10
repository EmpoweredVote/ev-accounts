import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { choose, rechooseCounty, FRESH_FILE_MS } from './rechoose.js';
import type { CandidateFile } from './types.js';

const f = (title: string, author = 'A'): CandidateFile => ({
  title, url: 'https://example.invalid/x.jpg', width: 3000, height: 2000,
  licence: 'CC BY 4.0', author, date: null, sourceCategory: 'c', lat: null, lon: null,
});

let dir: string;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rechoose-')); });
afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }); });

function write(geoid: string, pool: CandidateFile[], candidates: CandidateFile[], ageMs = FRESH_FILE_MS * 2) {
  const file = path.join(dir, `${geoid}.json`);
  fs.writeFileSync(file, JSON.stringify({ geoid, allCandidates: pool, candidates }, null, 2));
  const t = new Date(Date.now() - ageMs);
  fs.utimesSync(file, t, t);
  return file;
}

describe('choose', () => {
  it('drops a drawing and demotes a car show, in one pass', () => {
    const pool = [
      f('File:Site Plan - Wall Street Gold Mill, Twentynine Palms, CA HAER.jpg'),
      f('File:1970 Chevrolet Chevelle, Golden Super Cruise 2026-10-03.jpg', 'Beall'),
      f('File:South Table Mountain.jpg', 'Hustvedt'),
    ];
    const { chosen, dropped } = choose(pool);
    expect(dropped).toBe(1);
    expect(chosen.map((c) => c.title)).toEqual([
      'File:South Table Mountain.jpg',
      'File:1970 Chevrolet Chevelle, Golden Super Cruise 2026-10-03.jpg',
    ]);
  });
});

describe('rechooseCounty', () => {
  /**
   * 🔴🔴 THE PROPERTY THAT MATTERS MOST. The batch runner is still sweeping while this runs,
   * and counties swept after the rules changed already hold the right shortlist. If those were
   * rewritten anyway, every one would re-fetch five full-size Commons originals for nothing —
   * and `url` here is unreachable, so a wrongly-attempted render FAILS THE TEST LOUDLY rather
   * than passing quietly.
   */
  it('does not touch a county whose shortlist is already current', async () => {
    const pool = [f('File:A.jpg', 'One'), f('File:B.jpg', 'Two'), f('File:C.jpg', 'Three')];
    const { chosen } = choose(pool);
    const file = write('11111', pool, chosen);
    const before = fs.readFileSync(file, 'utf8');
    const out = await rechooseCounty(dir, '11111', { decided: new Set(), all: false, dryRun: false });
    expect(out.changed).toBe(false);
    expect(fs.readFileSync(file, 'utf8')).toBe(before);
    expect(fs.existsSync(path.join(dir, 'img'))).toBe(false);
  });

  it('reports a change without writing anything when asked to dry-run', async () => {
    const pool = [f('File:Kmart Birmingham, AL.jpg', 'One'), f('File:Birmingham skyline.jpg', 'Two')];
    const file = write('22222', pool, [pool[0]]);
    const before = fs.readFileSync(file, 'utf8');
    const out = await rechooseCounty(dir, '22222', { decided: new Set(), all: false, dryRun: true });
    expect(out.changed).toBe(true);
    expect(out.after[0]).toBe('File:Birmingham skyline.jpg');
    expect(fs.readFileSync(file, 'utf8')).toBe(before);
  });

  /** ⚠ A decision is the operator's. Moving their chosen photograph off the page is damage. */
  it('leaves a decided county alone, and takes it with --all', async () => {
    const pool = [f('File:Kmart Birmingham, AL.jpg', 'One'), f('File:Birmingham skyline.jpg', 'Two')];
    write('33333', pool, [pool[0]]);
    const decided = new Set(['33333']);
    expect((await rechooseCounty(dir, '33333', { decided, all: false, dryRun: true })).skipped).toBe('decided');
    expect((await rechooseCounty(dir, '33333', { decided, all: true, dryRun: true })).skipped).toBeNull();
  });

  /** ⚠ The sweep may be mid-write on a file it has just touched. */
  it('skips a file written moments ago', async () => {
    const pool = [f('File:Kmart Birmingham, AL.jpg', 'One'), f('File:Birmingham skyline.jpg', 'Two')];
    write('44444', pool, [pool[0]], 1000);
    const out = await rechooseCounty(dir, '44444', { decided: new Set(), all: false, dryRun: true });
    expect(out.skipped).toBe('being-written');
  });

  it('treats an empty pool as nothing to do rather than as an empty page', async () => {
    write('55555', [], []);
    expect((await rechooseCounty(dir, '55555', { decided: new Set(), all: false, dryRun: true })).skipped).toBe('no-pool');
  });
});

/**
 * 🔴 A REGRESSION GATE ON THE QUERY'S TEXT, not on its result.
 *
 * The statement is what decides which counties this tool refuses to help, and a result-shaped
 * test cannot see a `<> 'pending'` that silently grew back. `needs_another_look` means the
 * operator asked for a different page; skipping it is the opposite of the tool's purpose.
 */
describe('which counties count as settled', () => {
  it('leaves a keep and an exhausted alone, and never excludes needs_another_look', async () => {
    const src = fs.readFileSync(new URL('./rechoose.ts', import.meta.url), 'utf8');
    const sql = /const DECIDED_SQL = `([^`]*)`/.exec(src)?.[1] ?? '';
    expect(sql).toContain("status IN ('keep', 'exhausted')");
    expect(sql).not.toContain("<> 'pending'");
    expect(sql).not.toContain('needs_another_look');
  });
});

/**
/**
 * 🔴🔴 THE DESIGN PROPERTY, NOT A STATEMENT'S TEXT. This file used to hold a PRUNE_SQL that
 * DELETEd a county's superseded options, gated by four assertions on that statement's text.
 * The statement is gone (CC_0607): archiving to ARCHIVED_RANK in import-state.ts does the
 * same job with UPDATE alone, loses no evidence, and carries the operator's own choice
 * forward instead of removing it.
 *
 * So the test that replaced those four asserts the property they were protecting — that
 * NOTHING in this programme removes a candidate row. A text gate on one statement cannot see
 * a DELETE added to a different file; this can.
 */
describe('no tool in this programme deletes a candidate row', () => {
  const dir = new URL('.', import.meta.url);
  const DELETE_SHAPE = /DELETE[\s]+FROM[\s]+essentials\.county_banner/i;

  it('has no DELETE against a county_banner table anywhere in these scripts', () => {
    const offenders: string[] = [];
    for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.ts') && !n.endsWith('.test.ts'))) {
      if (DELETE_SHAPE.test(fs.readFileSync(new URL(f, dir), 'utf8'))) offenders.push(f);
    }
    expect(offenders).toEqual([]);
  });

  /**
   * 🔴 A CONTROL, BECAUSE "NOTHING FOUND" IS WHAT A BROKEN SEARCH ALSO SAYS. The same pattern
   * must find the statement when it is there, and must NOT fire on prose about it — these
   * files discuss the DELETE at length and a looser pattern would flag every one of them.
   */
  it('finds the statement when it is planted, and ignores prose about it', () => {
    expect(DELETE_SHAPE.test('const X = `DELETE FROM essentials.county_banner_candidates WHERE geoid = $1`;')).toBe(true);
    expect(DELETE_SHAPE.test('// 🔴 we must never DELETE a candidate row from essentials')).toBe(false);
  });

  /** The scan must actually read files, or it passes by looking at nothing. */
  it('read every non-test source file in this directory', () => {
    const scanned = fs.readdirSync(dir).filter((n) => n.endsWith('.ts') && !n.endsWith('.test.ts'));
    expect(scanned.length).toBeGreaterThan(10);
    expect(scanned).toContain('rechoose.ts');
    expect(scanned).toContain('import-state.ts');
    expect(scanned).toContain('keep-looking.ts');
  });
});
