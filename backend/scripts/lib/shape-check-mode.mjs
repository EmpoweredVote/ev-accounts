/**
 * Whether check-address-reachability.mjs must test every polygon with ST_IsValid on this run.
 *
 * ST_IsValid loads the whole outline of every boundary (~0.55 GB stored, measured 2026-12-29), and the check runs on
 * every master push while boundaries change a few days a month. A push therefore runs `--shapes auto`: the full test only
 * when essentials.geofence_version (CA_0369; bumped by statement triggers on every insert, update, delete or truncate,
 * whatever the layer) moved in the last SHAPE_WINDOW_HOURS. The daily scheduled run passes no flag and always tests
 * every shape. The window is three daily runs long, so one missed run leaves no gap.
 *
 * Anything unknown (no stamp, no permission, a date that does not parse, a stamp in the future) means the FULL test.
 */
export const SHAPE_WINDOW_HOURS = 72;

export function parseShapesArg(argv) {
  const i = argv.indexOf('--shapes');
  if (i === -1) return 'full';
  const v = argv[i + 1];
  if (v !== 'full' && v !== 'auto') throw new Error(`--shapes takes full or auto, got ${v ?? '(nothing)'}`);
  return v;
}

/** @returns {{ full: boolean, why: string }} */
export function decideShapeMode({ requested, update = false, bumpedAt = null, error = null, now = new Date() }) {
  if (update) return { full: true, why: '--update-baseline always tests every shape' };
  if (requested !== 'auto') return { full: true, why: 'every shape requested' };
  if (error) return { full: true, why: `the boundary version stamp could not be read (${error})` };
  const t = bumpedAt === null || bumpedAt === undefined ? NaN : new Date(bumpedAt).getTime();
  if (!Number.isFinite(t)) return { full: true, why: 'the boundary version stamp is missing' };
  const hours = (now.getTime() - t) / 3_600_000;
  if (hours < 0) return { full: true, why: 'the boundary version stamp is in the future' };
  const at = new Date(t).toISOString();
  return hours <= SHAPE_WINDOW_HOURS
    ? { full: true, why: `boundaries changed at ${at}, inside the last ${SHAPE_WINDOW_HOURS} h` }
    : { full: false, why: `no boundary has changed since ${at}; the daily run tests every shape` };
}
