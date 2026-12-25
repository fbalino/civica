import { PartyScatter, partyPositions, type PartyPosition } from "@/components/charts/distribution";
import { SourceDot } from "@/components/SourceDot";
import { sourcedPartyColor } from "@/lib/data/party-colors";
import { formatPublicNumber } from "@/lib/i18n/presentation";
import { browserPartyRows, type PartyBrowserModel } from "@/lib/parties/browser-model";

/** Drawn first: a country where this many parties can be placed. */
const ENOUGH = 4;

/** Every party V-Party has placed, once: one seated in two chambers has a row for each, and is one party. */
export function placedParties(model: PartyBrowserModel): PartyPosition[] {
  const parties = new Map<string, PartyPosition>();
  for (const row of browserPartyRows(model)) {
    if (!row.position) continue;
    const id = `${row.country.slug}|${row.partyName.toLowerCase()}`;
    const share = (row.seatShare ?? 0) * 100;
    if ((parties.get(id)?.share ?? -1) >= share) continue;
    parties.set(id, {
      id,
      name: row.partyName,
      country: { key: row.country.slug, name: row.country.name },
      share,
      color: sourcedPartyColor({ recordedColor: row.color, partyName: row.partyName, countryIso2: row.country.iso2 }) ?? undefined,
      position: { x: row.position.economicLR, y: row.position.antiPlural, codedYear: row.position.codedYear },
    });
  }
  return [...parties.values()];
}

const X = { title: "Economic position, −4 left to 4 right", label: "Economic, left to right", domain: [-4, 4], ticks: [-4, -2, 0, 2, 4], format: { digits: 2 } } as const;
const Y = { title: "Anti-pluralism, 0 to 1", label: "Anti-pluralism", domain: [0, 1], ticks: [0, 0.25, 0.5, 0.75, 1], format: { digits: 2 } } as const;

/** The country whose chamber the drawn parties fill most, so the first picture is nearly a whole parliament. */
export function bestCovered(parties: readonly PartyPosition[]): string {
  const { drawn } = partyPositions(parties, { scales: { x: X.domain, y: Y.domain } });
  const countries = [...Map.groupBy(drawn, ({ country }) => country.key)].map(([key, own]) => ({ key, own: own.length, share: own.reduce((sum, { share = 0 }) => sum + share, 0) }));
  const full = countries.filter(({ own }) => own >= ENOUGH);
  const [best] = (full.length > 0 ? full : countries).sort((a, b) => b.share - a.share || a.key.localeCompare(b.key, "en"));
  return best?.key ?? parties[0]?.country.key ?? "";
}

/** Where V-Party's experts placed the parties that hold seats now, a country at a time. */
export function PartyPositions({ model }: { model: PartyBrowserModel }) {
  const parties = placedParties(model);
  const unplaced = new Set(browserPartyRows(model).flatMap(({ position, country, partyName }) => (position ? [] : [`${country.slug}|${partyName.toLowerCase()}`]))).size;
  const source = model.sources.find(({ id }) => id === "vparty");
  return (
    <PartyScatter
      headingLevel={2}
      lead
      arrival="on-load"
      title="Where experts placed each country’s parties, 2010 to 2019"
      description={
        <>
          V-Party asks country experts about every party at each election. Across is economic policy, from left to right. Up is
          anti-pluralism: how little a party accepts opponents, minorities, and the limits on its power. The year each party was placed stands
          beside its name.
        </>
      }
      source={
        <>
          Source: <a href="https://www.v-dem.net/data/v-party-dataset/">V-Party, V-Dem Institute</a>, CC BY-SA.{" "}
          {source ? <SourceDot source={source.id} retrievedAt={source.retrievedAt} /> : null} Its last year is 2019. The positions cannot be
          downloaded here until Civica has verified the reuse terms: see the <a href="/licensing#rights-manifest">source-rights policy</a>.
        </>
      }
      notes={<p>{formatPublicNumber(unplaced)} more parties with seats have no position Civica can match to V-Party. They are in the table of seats below.</p>}
      parties={parties}
      x={X}
      y={Y}
      initialCountry={bestCovered(parties)}
    />
  );
}
