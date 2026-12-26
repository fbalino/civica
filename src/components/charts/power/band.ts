/** What stands behind a country's name: one chamber's seats, or the country's outline. */
import { drawnBlocs, readChamber, seatColors, type Chamber } from "./chamber";

/** Seats in drawing order. One without a color is drawn gray: vacant, unknown, or not shown. */
export interface BandBloc {
  seats: number;
  color?: string;
}

export type BandArt =
  | {
      kind: "seats";
      blocs: readonly BandBloc[];
      /**
       * Set where the arc is shown from end to end: much of a colored arc is
       * gray, and no crop may hide the gray and make a party look larger than
       * the record has it; or the seats are so few that a crop would leave
       * most of them out.
       */
      whole?: true;
    }
  | { kind: "outline"; iso3: string }
  | null;

/** Gray in a colored arc from which the crop would mislead: a tenth of the seats. A few empty ones do not. */
const MUCH_GRAY = 0.1;
/** Seats few enough to be counted at a glance. */
const FEW = 12;

/** The seats of a band, whole where it has to be. `partial` says that a vote filled only a part. */
export function seatArt(blocs: readonly BandBloc[], partial = false): BandArt {
  const count = (list: readonly BandBloc[]) => list.reduce((sum, { seats }) => sum + seats, 0);
  const gray = count(blocs.filter(({ color }) => !color));
  const whole = count(blocs) <= FEW || (gray > 0 && gray < count(blocs) && (partial || gray >= count(blocs) * MUCH_GRAY));
  return { kind: "seats", blocs, ...(whole ? { whole: true } : null) };
}

/**
 * One chamber of those a page draws together, read exactly as its seat chart
 * reads it: the same blocs in the same order and colors. Where a vote filled
 * only a part, the rest of the chamber follows in gray.
 */
export function chamberArt(chambers: readonly Chamber[], id: string): BandArt {
  const chamber = chambers.find((each) => each.id === id);
  if (!chamber) return null;
  const reading = readChamber(chamber);
  const colorOf = seatColors(chambers);
  const blocs: BandBloc[] = drawnBlocs(reading).map((bloc) => ({ seats: bloc.seats, color: colorOf(bloc, reading) }));
  if (chamber.total > reading.total) blocs.push({ seats: chamber.total - reading.total });
  return seatArt(blocs, chamber.won?.covers === "part");
}
