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

const NARROW_GLYPHS = /[iIjltf1.,:;'|!()[\] ]/;
const WIDE_GLYPHS = /[mwMW%@—]/;
const CAPITALS = /\p{Lu}/u;

/**
 * Upper estimate of a label's width without a browser. It errs wide, so a
 * label judged to fit does fit.
 */
export function estimateTextWidth(text: string, fontSize: number = CHART_TEXT.size): number {
  let em = 0;
  for (const glyph of text) {
    if (WIDE_GLYPHS.test(glyph)) em += 0.95;
    else if (NARROW_GLYPHS.test(glyph)) em += 0.36;
    else if (CAPITALS.test(glyph)) em += 0.74;
    else em += 0.61;
  }
  return Math.ceil(em * fontSize);
}
