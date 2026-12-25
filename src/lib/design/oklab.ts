/**
 * OKLCH helpers for the design-token gate and colour contracts. Colours are
 * `[lightness 0-1, chroma, hue in degrees]`, matching the CSS `oklch()` order.
 */
export type Oklch = readonly [lightness: number, chroma: number, hue: number];

const OKLCH_RE =
  /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)(?:deg)?\s*(?:\/\s*[\d.]+%?\s*)?\)$/i;

/** Parses a literal `oklch()` value; alpha is ignored. Null when not OKLCH. */
export function parseOklch(value: string): Oklch | null {
  const match = OKLCH_RE.exec(value.trim());
  if (!match) return null;
  const lightness = Number(match[1]) / (match[2] ? 100 : 1);
  return [lightness, Number(match[3]), Number(match[4])];
}

function toOklab([lightness, chroma, hue]: Oklch): [number, number, number] {
  const radians = (hue * Math.PI) / 180;
  return [lightness, chroma * Math.cos(radians), chroma * Math.sin(radians)];
}

/** Euclidean OKLab distance: a perceptual "how different do these look". */
export function oklabDistance(a: Oklch, b: Oklch): number {
  const [aL, aA, aB] = toOklab(a);
  const [bL, bA, bB] = toOklab(b);
  return Math.hypot(aL - bL, aA - bA, aB - bB);
}

function relativeLuminance(color: Oklch): number {
  const [L, a, b] = toOklab(color);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clamp = (channel: number) => Math.min(1, Math.max(0, channel));
  return (
    0.2126 * clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s) +
    0.7152 * clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s) +
    0.0722 * clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
  );
}

/** WCAG 2 contrast ratio between two opaque colours. */
export function contrastRatio(a: Oklch, b: Oklch): number {
  const [first, second] = [relativeLuminance(a), relativeLuminance(b)];
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}
