/**
 * The one coordinate system of the chart kit.
 *
 * Marks are placed in PLOT UNITS: 0 to 100 on both axes, x from the left and y
 * from the top, written to the page as percentages. A plot therefore stretches
 * to any width with one copy of its markup and no JavaScript, while strokes,
 * dots and text keep their pixel size.
 *
 * Anything that depends on pixel distance (dodging, label placement, tick
 * thinning) is worked out on the server for the NARROWEST plot a layout can
 * have. Wider plots only move marks further apart, so the answer stays valid.
 */

/** Two decimals, so server and browser serialize identical attributes. */
export function round2(value: number): number {
  const rounded = Math.round(value * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

/**
 * The three layouts, by the narrowest drawing each must work at, in pixels.
 * A plot picks its layout from its OWN width (`@container` in charts.css), so
 * a small panel in a wide figure still gets the narrow one.
 */
export const LAYOUT_WIDTH = { narrow: 270, wide: 480, roomy: 840 } as const;

/** Chart text sizes, in pixels. Nothing in a chart is set smaller. */
export const CHART_TEXT = { size: 12, line: 16 } as const;

/** Widths in em, a little over what the site's sans measures. Aligned figures are all as wide as a 0. */
const GLYPHS: readonly (readonly [RegExp, number])[] = [
  [/[ iIjl.,:;'’|!]/, 0.3],
  [/[tfr()[\]]/, 0.38],
  [/[acesvxyzk]/, 0.58],
  [/[%@—W]/, 1.02],
  [/[mMw]/, 0.92],
  [/[−+]/, 0.68],
  [/[CDGHNOQRU]/, 0.84],
  [/\p{Lu}/u, 0.75],
];
const OTHER_GLYPHS = 0.62;

/**
 * Upper estimate of a label's width without a browser. It errs wide, so a
 * label judged to fit does fit.
 */
export function estimateTextWidth(text: string, fontSize: number = CHART_TEXT.size): number {
  let em = 0;
  for (const glyph of text) em += GLYPHS.find(([kind]) => kind.test(glyph))?.[1] ?? OTHER_GLYPHS;
  return Math.ceil(em * fontSize);
}
