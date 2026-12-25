/**
 * The mark in the header: three round tiles and three square ones, as on the
 * world map. It is drawn from the tokens, so it follows the theme.
 */
const TILES = [
  "var(--form-parl)",
  "var(--form-semi)",
  "var(--form-pres)",
  "var(--form-one)",
  "var(--form-abs)",
  "var(--form-mon)",
];

export function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 28 18" aria-hidden="true" focusable="false">
      {TILES.map((fill, i) => (
        <rect key={fill} x={(i % 3) * 10} y={i < 3 ? 0 : 10} width="8" height="8" rx={i < 3 ? 4 : 0} fill={fill} />
      ))}
    </svg>
  );
}
