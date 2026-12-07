/**
 * The five compass option colours, and the label colour each one needs.
 *
 * 🔴🔴 THESE CHIPS TAKE THEIR BACKGROUND FROM AN INLINE STYLE, SO THEY DO NOT FLIP WITH THE
 * THEME — and a `dark:` half on them is therefore always wrong. #1918 paired the labels
 * `text-gray-900 dark:text-white` across four sites, which in dark mode put WHITE on a fixed
 * pastel chip:
 *
 *     #e0a63a  2.17:1      #59B0C4  2.49:1      #9ca3af  2.54:1      #FF5740  3.14:1
 *
 * Four of the five, below the 4.5:1 a 12px bold label needs. Before that pass they carried a
 * bare `text-gray-950`, which was the right SHAPE; it was wrong only on option 1.
 *
 * 🔴 AND NO SINGLE LABEL COLOUR SERVES ALL FIVE. Option 1 (#2f6fb0) is a dark blue: black on
 * it reaches only 4.02:1 and gray-950 3.86:1, while WHITE on it is 5.22:1. The other four are
 * light enough that the opposite is true. So the label colour belongs to the chip, measured:
 *
 *     1  #2f6fb0  text-white      5.22:1       (gray-950 would be 3.86 — fails)
 *     2  #59B0C4  text-gray-950   8.08:1       (white would be 2.49 — fails)
 *     3  #9ca3af  text-gray-950   7.93:1       (white would be 2.54 — fails)
 *     4  #e0a63a  text-gray-950   9.29:1       (white would be 2.17 — fails)
 *     5  #FF5740  text-gray-950   6.41:1       (white would be 3.14 — fails)
 *
 * ▶ A palette that crosses the light/dark midpoint cannot have one label colour. Pick per
 *   swatch, and keep the pick beside the swatch so the two cannot drift apart.
 *
 * ⚠ The colours themselves are NOT contrast decisions and must not be tuned for one: they are
 * the compass ladder, and the same five appear in the stacked bars, the legend and the voter
 * app. Only the label moved.
 *
 * This file exists because ProposeRevisionPage and SeasonCompositionPage each held their own
 * copy of the array. A second copy is how four of these chips got paired and the fifth did not.
 */
export const OPT_COLORS = ['#2f6fb0', '#59B0C4', '#9ca3af', '#e0a63a', '#FF5740'];

/** The label colour for OPT_COLORS[i]. No `dark:` half: the chip underneath never flips. */
export const OPT_TEXT = ['text-white', 'text-gray-950', 'text-gray-950', 'text-gray-950', 'text-gray-950'];

/** The chip, dressed: `<span className={optChip(value)}>`. `value` is 1–5, as the ladder counts. */
export function optChipText(value: number): string {
  return OPT_TEXT[value - 1] ?? OPT_TEXT[0];
}
