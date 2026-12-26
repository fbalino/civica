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
       * Set where color and gray stand in one arc: the arc is then shown from
       * end to end, so that no crop can hide the gray and make a party look
       * larger than the record has it.
       */
      whole?: true;
    }
  | { kind: "outline"; iso3: string }
  | null;

/** The seats of a band, whole where it has to be. */
export function seatArt(blocs: readonly BandBloc[]): BandArt {
  const mixed = blocs.some(({ color }) => color) && blocs.some(({ color }) => !color);
  return { kind: "seats", blocs, ...(mixed ? { whole: true } : null) };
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
  return seatArt(blocs);
}
