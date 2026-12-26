import { ChartFigure, type FigureText } from "@/components/charts";
import { comparePublicLabels } from "@/lib/i18n/presentation";
import { assignColors, formatChartValue, linearScale, partySlotsBeside, type ValueFormat } from "@/lib/charts";
import { figureNotes, tickFormat } from "./figure";
import { EARLIEST_CODED_YEAR, exclusionText, partyPositions, type CodedParty, type PartyPosition } from "./party-positions";
import { RADIUS, radiusOf } from "./name-layers";
import { PartyPlane, type PlacedParty } from "./PartyPlane";

export interface PartyAxis {
  /** The variable, with its ends in words: "Economic position, −4 left to 4 right". */
  title: string;
  /** Short name for the readout and the table. */
  label: string;
  /** The full published range. It is never cropped to a country. */
  domain: readonly [number, number];
  ticks: readonly number[];
  format?: ValueFormat;
}

export interface PartyScatterProps extends FigureText {
  /** The title must hold for every country, because readers can change it. `findingOf` speaks for one. */
  parties: readonly PartyPosition[];
  x: PartyAxis;
  y: PartyAxis;
  /** Country shown first, by key. Readers can pick another. */
  initialCountry: string;
  earliestYear?: number;
  /** What the drawn parties of one country show. It stands over the drawing and changes with the country. */
  findingOf?(country: string, parties: readonly CodedParty[]): string | undefined;
}

/**
 * Coded party positions, read one country at a time. The chosen country's
 * parties have their colors and are named with the year they were coded; every
 * other party stays pale, for context. Parties that cannot be placed honestly are left out
 * and listed.
 *
 * Everything is worked out and formatted here, on the server; only the plane,
 * whose country readers can change, runs in the browser.
 */
export function PartyScatter({ parties, x: xAxis, y: yAxis, initialCountry, earliestYear = EARLIEST_CODED_YEAR, findingOf, notes, about, ...text }: PartyScatterProps) {
  const { drawn, excluded } = partyPositions(parties, { earliest: earliestYear, scales: { x: xAxis.domain, y: yAxis.domain } });
  const drawnIn = Map.groupBy(drawn, ({ country }) => country.key);
  const countries = [...new Map(parties.map(({ country: { key, name } }) => [key, name]))]
    .map(([key, name]) => ({
      key,
      name,
      finding: drawnIn.has(key) ? findingOf?.(name, drawnIn.get(key) as CodedParty[]) : undefined,
      leftOut: excluded.filter(({ party }) => party.country.key === key).map((entry) => `${entry.party.name}: ${exclusionText(entry)}`).join("; "),
    }))
    .sort((a, b) => comparePublicLabels(a.name, b.name));
  const x = linearScale({ ...xAxis, format: tickFormat(xAxis.format) });
  const y = linearScale({ ...yAxis, format: tickFormat(yAxis.format), axis: "y" });
  const sized = drawn.every(({ share }) => share !== undefined);
  const colors = new Map(
    countries.flatMap(({ key }) => {
      const own = drawn.filter(({ country }) => country.key === key).sort((a, b) => (b.share ?? 0) - (a.share ?? 0));
      const slots = assignColors(own.filter(({ color }) => !color).map(({ id }) => id), { slots: partySlotsBeside(own.map(({ color }) => color)) });
      return own.map(({ id, color }) => [id, color ?? slots.colorOf(id)] as const);
    }),
  );
  const placed: PlacedParty[] = drawn.map(({ id, name, country, position, share }) => ({
    id,
    color: colors.get(id) as string,
    r: radiusOf(sized ? share : undefined, RADIUS.chosen),
    name,
    country: country.key,
    x: x(position.x),
    y: y(position.y),
    values: [formatChartValue(position.x, xAxis.format), formatChartValue(position.y, yAxis.format), String(position.codedYear)],
  }));
  const alphabetical = [...drawn].sort((a, b) => comparePublicLabels(a.country.name, b.country.name) || comparePublicLabels(a.name, b.name));
  const byId = new Map(placed.map((party) => [party.id, party]));
  return (
    <ChartFigure
      {...text}
      ownStage
      notes={figureNotes(
        notes,
        excluded.length > 0 &&
          `${excluded.length} of ${drawn.length + excluded.length} parties ${excluded.length === 1 ? "is" : "are"} left out: parties last rated before ${earliestYear}, rows that cover several parties, positions outside the published scale, and parties with no rating. The table gives the reason for each.`,
      )}
      about={figureNotes(
        about,
        sized && "The area of a dot is the party’s share of the seats; the year beside its name is when it was rated.",
      )}
      table={{
        columns: [{ label: "Party" }, { label: "Country" }, { label: xAxis.label, numeric: true }, { label: yAxis.label, numeric: true }, { label: "Rated in", numeric: true }, { label: "In the chart" }],
        rows: [
          ...alphabetical.map(({ id, name, country }) => ({ id, cells: [name, country.name, ...(byId.get(id) as PlacedParty).values, "Yes"] })),
          ...excluded.map((entry) => ({
            id: entry.party.id,
            cells: [entry.party.name, entry.party.country.name, "", "", entry.party.position?.codedYear ?? "", `No, ${exclusionText(entry)}`],
          })),
        ],
      }}
    >
      <PartyPlane
        label={text.title}
        parties={placed}
        countries={countries}
        initialCountry={initialCountry}
        x={{ ticks: x.ticks, title: xAxis.title, label: xAxis.label }}
        y={{ ticks: y.ticks, title: yAxis.title, label: yAxis.label }}
        onLoad={text.arrival === "on-load"}
      />
    </ChartFigure>
  );
}
