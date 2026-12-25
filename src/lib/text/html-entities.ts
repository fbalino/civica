import NAMED_ENTITIES from "./html-entities.json";

const CODE_POINTS: Readonly<Record<string, number>> = NAMED_ENTITIES;

function fromCodePoint(codePoint: number): string | null {
  const isScalar =
    codePoint > 0 &&
    codePoint <= 0x10ffff &&
    !(codePoint >= 0xd800 && codePoint <= 0xdfff);
  return isScalar ? String.fromCodePoint(codePoint) : null;
}

/**
 * Decode HTML character references for display. Covers the full HTML 4 name
 * table plus `&apos;`, decimal, and hexadecimal forms. Names are
 * case-sensitive (`&Iacute;` is "Í", `&iacute;` is "í"). A non-breaking space
 * becomes a plain space.
 *
 * One pass only, so text that was escaped twice is never decoded twice, and an
 * unknown reference stays exactly as the source wrote it.
 */
export function decodeHtmlEntities(value: string): string {
  if (!value.includes("&")) return value;
  return value
    .replace(
      /&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([A-Za-z][A-Za-z0-9]*));/g,
      (reference, decimal, hex, name) => {
        const codePoint = name
          ? Object.hasOwn(CODE_POINTS, name)
            ? CODE_POINTS[name]
            : 0
          : parseInt(decimal ?? hex, decimal ? 10 : 16);
        return fromCodePoint(codePoint) ?? reference;
      },
    )
    .replace(/\u00a0/g, " ");
}
