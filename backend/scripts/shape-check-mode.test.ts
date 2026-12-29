import { describe, expect, it } from 'vitest';
import { SHAPE_WINDOW_HOURS, decideShapeMode, parseShapesArg } from './lib/shape-check-mode.mjs';

const now = new Date('2026-12-29T22:00:00Z');
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000);
const auto = (o: object) => decideShapeMode({ requested: 'auto', now, ...o });

describe('parseShapesArg', () => {
  it('defaults to the full test, and refuses a value it does not know', () => {
    expect(parseShapesArg([])).toBe('full');
    expect(parseShapesArg(['--shapes', 'auto'])).toBe('auto');
    expect(() => parseShapesArg(['--shapes', 'none'])).toThrow(/full or auto/);
    expect(() => parseShapesArg(['--shapes'])).toThrow(/full or auto/);
  });
});

describe('decideShapeMode', () => {
  it('skips the shapes only on auto, when the stamp is readable and older than the window', () => {
    expect(auto({ bumpedAt: hoursAgo(SHAPE_WINDOW_HOURS + 1) }).full).toBe(false);
    expect(decideShapeMode({ requested: 'full', bumpedAt: hoursAgo(9999), now }).full).toBe(true);
  });
  it('tests every shape when a boundary changed inside the window, the edge included', () => {
    expect(auto({ bumpedAt: hoursAgo(1) }).full).toBe(true);
    expect(auto({ bumpedAt: hoursAgo(SHAPE_WINDOW_HOURS) }).full).toBe(true);
  });
  it('tests every shape when the stamp is unknown', () => {
    expect(auto({ error: 'permission denied' }).full).toBe(true);
    expect(auto({ bumpedAt: null }).full).toBe(true);
    expect(auto({ bumpedAt: 'not a date' }).full).toBe(true);
    expect(auto({ bumpedAt: hoursAgo(-1) }).full).toBe(true);
  });
  it('never writes a baseline from a run that skipped the shapes', () => {
    expect(auto({ update: true, bumpedAt: hoursAgo(9999) }).full).toBe(true);
  });
});
