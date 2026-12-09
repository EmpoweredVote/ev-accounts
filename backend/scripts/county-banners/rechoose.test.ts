import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { choose, rechooseCounty, pruneSupersededCandidates, FRESH_FILE_MS } from './rechoose.js';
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
 * 🔴🔴 GATES ON THE DELETE STATEMENT'S TEXT. This is the only statement in the programme that
 * removes a row from production, and a result-shaped test cannot see a WHERE clause that
 * quietly lost a guard.
 */
describe('pruneSupersededCandidates', () => {
  const src = () => fs.readFileSync(new URL('./rechoose.ts', import.meta.url), 'utf8');
  const sql = () => /const PRUNE_SQL = `([^`]*)`/.exec(src())?.[1] ?? '';

  it('is scoped to one county and one explicit keep list', () => {
    expect(sql()).toContain('c.geoid = $1');
    expect(sql()).toContain('c.commons_title <> ALL($2::text[])');
  });

  it('refuses a decided county inside the statement, not only in the caller', () => {
    expect(sql()).toContain("r.status NOT IN ('keep', 'exhausted')");
  });

  it('never deletes the row a decision points at', () => {
    expect(sql()).toContain('c.commons_title <> r.chosen_title');
  });

  it('returns what it removed, so a silent delete is impossible', () => {
    expect(sql()).toContain('RETURNING c.commons_title');
  });

  it('does nothing at all when the keep list is empty, which would mean the whole county', async () => {
    let called = false;
    const query = (async () => { called = true; return []; }) as unknown as Parameters<typeof pruneSupersededCandidates>[0];
    expect(await pruneSupersededCandidates(query, '08005', [])).toEqual([]);
    expect(called).toBe(false);
  });
});
