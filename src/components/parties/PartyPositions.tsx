import { PartyScatter, partyPositions } from "@/components/charts/distribution";
import { SourceDot } from "@/components/SourceDot";
import { sourcedPartyColor } from "@/lib/data/party-colors";
import type { BrowserParty } from "@/lib/db/queries-parties";
import { partiesWithRecord, PARTY_SCALES } from "@/lib/parties/positions";

/** Drawn first: a country where this many parties can be placed. */
const ENOUGH = 4;

const X = { title: "Economic position, −4 left to 4 right", label: "Economic, left to right", domain: PARTY_SCALES.x, ticks: [-4, -2, 0, 2, 4], format: { digits: 2 } } as const;
const Y = { title: "Anti-pluralism, 0 to 1", label: "Anti-pluralism", domain: PARTY_SCALES.y, ticks: [0, 0.25, 0.5, 0.75, 1], format: { digits: 2 } } as const;

type Drawn = ReturnType<typeof partyPositions>["drawn"];

/** The country whose chamber the drawn parties fill most, so the first picture is nearly a whole parliament. */
export function bestCovered(drawn: Drawn): string {
  const countries = [...Map.groupBy(drawn, ({ country }) => country.key)].map(([key, own]) => ({ key, own: own.length, share: own.reduce((sum, { share = 0 }) => sum + share, 0) }));
  const full = countries.filter(({ own }) => own >= ENOUGH);
  const [best] = (full.length > 0 ? full : countries).sort((a, b) => b.share - a.share || a.key.localeCompare(b.key, "en"));
  return best?.key ?? "";
}

/** What holds for the countries together: how many have parties on either side of the middle. */
function spread(drawn: Drawn): string {
  const several = [...Map.groupBy(drawn, ({ country }) => country.key).values()].filter((own) => own.length > 1);
  const both = several.filter((own) => own.some(({ position }) => position.x < 0) && own.some(({ position }) => position.x > 0));
  return several.length === 0
    ? "Where experts placed the parties with seats"
    : `In ${both.length} of ${several.length} countries, experts placed parties on both sides of the economic midpoint`;
}

const number = (value: number) => value.toFixed(2).replace("-", "−");

/** One country in a sentence: who stands at each end, on the economy and on anti-pluralism. */
export function countryFinding(country: string, parties: Drawn): string {
  const byEconomy = [...parties].sort((a, b) => a.position.x - b.position.x);
  const [left, right] = [byEconomy[0], byEconomy[byEconomy.length - 1]];
  const most = parties.reduce((highest, party) => (party.position.y > highest.position.y ? party : highest));
  if (parties.length === 1) return `${country}: experts rated one party, ${left.name}, at ${number(left.position.x)} on the economy and ${number(left.position.y)} on anti-pluralism.`;
  if (left.position.x === right.position.x) return `${country}: all ${parties.length} rated parties stand at ${number(left.position.x)} on the economy. ${most.name} has the highest anti-pluralism, ${number(most.position.y)}.`;
  return `${country}: of ${parties.length} rated parties, ${left.name} stands furthest left on the economy, at ${number(left.position.x)}, and ${right.name} furthest right, at ${number(right.position.x)}. ${most.name} has the highest anti-pluralism, ${number(most.position.y)}.`;
}

/** Where V-Party's experts placed the parties that hold seats now, a country at a time. */
export function PartyPositions({ parties }: { parties: readonly BrowserParty[] }) {
  const { positions } = partiesWithRecord(parties, ({ color, partyName, country }) => sourcedPartyColor({ recordedColor: color, partyName, countryIso2: country.iso2 }) ?? undefined);
  const { drawn } = partyPositions(positions, { scales: PARTY_SCALES });
  const source = parties.find(({ position }) => position)?.position?.source;
  return (
    <PartyScatter
      headingLevel={2}
      lead
      arrival="on-load"
      title={spread(drawn)}
      description={
        <p>
          Economic policy (left to right) against anti-pluralism, rated by V-Party&rsquo;s experts.
        </p>
      }
      source={
        <>
          Source: <a href="https://www.v-dem.net/data/v-party-dataset/">V-Party, V-Dem Institute</a>, CC BY-SA.{" "}
          {source ? <SourceDot source={source.id} retrievedAt={source.retrievedAt} /> : null}
        </>
      }
      notes={<p>V-Party&rsquo;s data ends in 2019.</p>}
      about={
        <>
          <p>
            Anti-pluralism measures how little a party accepts opponents, minorities and limits on its power. A party that sits in two chambers is one dot, with its share of the lower one.
          </p>
          <p>
            V-Party&rsquo;s data cannot be downloaded here until Civica has verified the reuse terms: see the <a href="/licensing#rights-manifest">source-rights policy</a>.
          </p>
        </>
      }
      parties={positions}
      x={X}
      y={Y}
      initialCountry={bestCovered(drawn)}
      findingOf={countryFinding}
    />
  );
}
