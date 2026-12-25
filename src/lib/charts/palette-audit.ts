/**
 * Reads the chart roles out of the stylesheets and measures them: test support
 * for palette.test.ts, never shipped to a page.
 *
 * The thresholds and the colour-vision model are those of the dataviz
 * validator whose reports are kept in palette-validation.json: distance is
 * OKLab x 100, colour blindness is Machado, Oliveira and Fernandes (2009) at
 * full severity.
 */
export type Theme = "light" | "dark";
type Triple = readonly [number, number, number];

const THEME_BLOCK = /(?:^|\n)\s*(:root|\[data-theme="dark"\])\s*\{([^}]*)\}/g;
const DECLARATION = /(--[\w-]+)\s*:\s*([^;]+);/g;
const OKLCH = /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+(-?[\d.]+)\s*\)$/;

/** Every custom property of one theme, from the token blocks of the given stylesheets. */
export function readTokens(stylesheets: readonly string[], theme: Theme): Map<string, string> {
  const tokens = new Map<string, string>();
  for (const block of ["light", "dark"] as const) {
    if (block === "dark" && theme === "light") continue;
    for (const css of stylesheets) {
      for (const [, selector, body] of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(THEME_BLOCK)) {
        if (selector.startsWith("[") !== (block === "dark")) continue;
        for (const [, name, value] of body.matchAll(DECLARATION)) tokens.set(name, value.trim());
      }
    }
  }
  return tokens;
}

/** A role's colour in linear sRGB, following var() references. */
export function readColor(tokens: ReadonlyMap<string, string>, name: string): Triple {
  const value = tokens.get(name);
  if (!value) throw new Error(`${name} is not defined`);
  const reference = /^var\((--[\w-]+)\)$/.exec(value);
  if (reference) return readColor(tokens, reference[1]);
  const match = OKLCH.exec(value);
  if (!match) throw new Error(`${name} is not a plain OKLCH colour: ${value}`);
  const hue = (Number(match[4]) * Math.PI) / 180;
  return fromOklab(Number(match[1]) / (match[2] ? 100 : 1), Number(match[3]) * Math.cos(hue), Number(match[3]) * Math.sin(hue));
}

function fromOklab(lightness: number, a: number, b: number): Triple {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** The same hue and chroma at a lightness inside the two given, as the relative colour in charts.css works it out. */
export function withLightness(color: Triple, low: number, high: number): Triple {
  const [l, a, b] = oklab(color);
  return fromOklab(Math.max(low, Math.min(high, l)), a, b);
}

const clamp = (channel: number) => Math.max(0, Math.min(1, channel));

export function inGamut(color: Triple): boolean {
  return color.every((channel) => channel >= -0.001 && channel <= 1.001);
}

export function toHex(color: Triple): string {
  return `#${color
    .map(clamp)
    .map((channel) => (channel <= 0.0031308 ? 12.92 * channel : 1.055 * channel ** (1 / 2.4) - 0.055))
    .map((channel) => Math.round(channel * 255).toString(16).padStart(2, "0"))
    .join("")}`;
}

/** WCAG 2 contrast ratio. */
export function contrast(a: Triple, b: Triple): number {
  const [light, dark] = [a, b]
    .map((color) => color.map(clamp))
    .map(([red, green, blue]) => 0.2126 * red + 0.7152 * green + 0.0722 * blue)
    .sort((p, q) => q - p);
  return (light + 0.05) / (dark + 0.05);
}

const VISION = {
  normal: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
} as const;

export function oklab(color: Triple, vision: keyof typeof VISION = "normal"): Triple {
  const base = color.map(clamp);
  const [red, green, blue] = VISION[vision].map((row) => clamp(row[0] * base[0] + row[1] * base[1] + row[2] * base[2]));
  const l = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
  const m = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
  const s = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function difference(a: Triple, b: Triple, vision: keyof typeof VISION = "normal"): number {
  const [p, q] = [oklab(a, vision), oklab(b, vision)];
  return 100 * Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

/** Separation as the worst-off reader sees it, with red- or green-blind vision. */
export function colorBlindDifference(a: Triple, b: Triple): number {
  return Math.min(difference(a, b, "protan"), difference(a, b, "deutan"));
}
