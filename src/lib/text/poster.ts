/**
 * Sets a name as large as its column allows, on the server and without
 * measuring anything in the browser.
 *
 * The widths are Civica Grotesk's own, at the headline weight, in thousandths
 * of an em. Read them again from the font file when it changes.
 */
const HEADLINE_WIDTHS: Readonly<Record<string, number>> = {
  " ": 199, "&": 662, "'": 218, "(": 304, ")": 304, ",": 225, "-": 398, ".": 225,
  A: 668, B: 634, C: 670, D: 666, E: 567, F: 567, G: 687, H: 643, I: 234, J: 359, K: 611, L: 548, M: 825,
  N: 655, O: 698, P: 616, Q: 699, R: 613, S: 596, T: 592, U: 652, V: 648, W: 995, X: 615, Y: 615, Z: 590,
  a: 543, b: 584, c: 559, d: 584, e: 573, f: 333, g: 584, h: 573, i: 226, j: 226, k: 539, l: 234, m: 870,
  n: 573, o: 571, p: 584, q: 584, r: 366, s: 530, t: 333, u: 564, v: 541, w: 817, x: 521, y: 553, z: 496,
};

/** What stands before the ink of a capital, in the same units. */
const LEFT_BEARINGS: Readonly<Record<string, number>> = {
  A: 18, B: 51, C: 34, D: 51, E: 51, F: 51, G: 34, H: 51, I: 51, J: 21, K: 51, L: 51, M: 51,
  N: 51, O: 34, P: 51, Q: 34, R: 51, S: 35, T: 19, U: 52, V: 18, W: 18, X: 18, Y: 18, Z: 45,
};
/** A curve that only touches the line looks set in from it, so it goes a little past. */
const OVERSHOOT = 10;

/** The size-adjust of the face, and the tracking of poster type (tokens.css). */
const SIZE_ADJUST = 1.04;
const TRACKING = -0.055;
/** The band of a country page is about this many times wider than its tallest name block. */
const COLUMN_SHAPE = 2.6;

/** Width of a line at the headline weight, in em. Accents add no width. */
export function headlineEms(text: string): number {
  const letters = [...text.normalize("NFD").replace(/\p{M}/gu, "")];
  return letters.reduce((sum, letter) => sum + ((HEADLINE_WIDTHS[letter] ?? 600) / 1000) * SIZE_ADJUST + TRACKING, 0);
}

/** How far a line moves out, in em, for the ink of its first letter to stand on the margin. */
export function posterEdge(line: string): number {
  const first = line.normalize("NFD")[0].toUpperCase();
  return Math.round((((LEFT_BEARINGS[first] ?? 0) + ("CGOQS".includes(first) ? OVERSHOOT : 0)) / 1000) * SIZE_ADJUST * 1000) / 1000;
}

/** Every way to break words into that many lines, keeping their order. */
function breaks(words: readonly string[], lines: number): string[][] {
  if (lines === 1) return [[words.join(" ")]];
  return words.slice(0, words.length - lines + 1).flatMap((_, i) =>
    breaks(words.slice(i + 1), lines - 1).map((rest) => [words.slice(0, i + 1).join(" "), ...rest]),
  );
}

interface PosterLines {
  lines: string[];
  /** Width of the longest line, in em. */
  ems: number;
}

/** The line breaks that let a name be set largest, in at most four lines. */
export function posterLines(name: string): PosterLines {
  const words = name.trim().split(/\s+/);
  const options = Array.from({ length: Math.min(4, words.length) }, (_, i) => breaks(words, i + 1)).flat();
  const sized = options.map((lines) => {
    const ems = Math.max(...lines.map(headlineEms));
    return { lines, ems, size: Math.min(COLUMN_SHAPE / ems, 1 / lines.length) };
  });
  const best = sized.reduce((a, b) => (b.size > a.size + 1e-9 ? b : a));
  return { lines: best.lines, ems: Math.round(best.ems * 100) / 100 };
}
