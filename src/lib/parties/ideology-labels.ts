/**
 * Words for a party's economic position.
 *
 * Maps a V-Party `v2pariglef` point estimate (roughly -4 far-left to +4
 * far-right, centred on 0) onto a label. It reads the continuous estimate that
 * is drawn, so the words and the chart agree. A position has no colour.
 */

// Thresholds on the continuous economic left–right estimate. Symmetric around
// 0 so "centre" is a genuine midpoint band.
const FAR = 2.5;
const MODERATE = 0.75;

export function ideologyLabelForEconLR(econLR: number): string {
  if (econLR <= -FAR) return "Far-left";
  if (econLR <= -MODERATE) return "Left";
  if (econLR < MODERATE) return "Centre";
  if (econLR < FAR) return "Right";
  return "Far-right";
}
