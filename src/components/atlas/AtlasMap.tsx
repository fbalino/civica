import Link from "next/link";

import { incomeLayer, regimeLayer, WorldMap, type MapCountry, type MapLayer } from "@/components/charts/world";
import { SourceMark } from "@/components/sources/SourceMark";
import { SourceNotes } from "@/components/sources/SourceNotes";
import { atlasLayerEdition, regimeYear, regimeYearWords } from "@/lib/atlas/layer-edition";
import { ATLAS_LAYER_KEYS, ATLAS_LAYER_MISSINGNESS, type AtlasLayerKey } from "@/lib/atlas/map-layers";
import type { AtlasCountry, AtlasLayerData } from "@/lib/atlas/types";
import { RegimeMeanings } from "@/components/country/RegimeMeanings";
import { REGIME_CLASSES } from "@/lib/charts";
import { MISSING_CLASSES_NOTE } from "@/lib/country/regime-definitions";
import { createSourceNotes } from "@/lib/provenance/source-notes";

const UN_MEMBER = "UN member state";
const NOT_ON_RECORD = "No data";
const recorded = (value: string | null) => (value && value !== "—" ? value : NOT_ON_RECORD);

/** The reading of one country beside the map. Its own page names the source of each fact. */
const factsOf = ({ status, gov, capital, pop }: AtlasCountry) => [
  ...(status.label === UN_MEMBER ? [] : [{ label: "Status", value: status.label }]),
  { label: "Government", value: recorded(gov) },
  { label: "Capital", value: recorded(capital) },
  { label: "Population", value: recorded(pop) },
];

/**
 * The world map with everything Civica lays over it: one publisher's classes at
 * a time, the counts of each, one country's reading, and the same as a table.
 */
export function AtlasMap({ countries, layerData: { values, sources } }: { countries: readonly AtlasCountry[]; layerData: AtlasLayerData }) {
  const notes = createSourceNotes({
    publishers: {
      vdem: { source: "vdem", name: "V-Dem, Regimes of the World", edition: atlasLayerEdition(sources.regime), retrievedAt: sources.regime.lastSyncedAt, url: sources.regime.sourceUrl ?? undefined },
      income: { source: "world_bank", name: "World Bank, income groups", edition: atlasLayerEdition(sources.income), retrievedAt: sources.income.lastSyncedAt, url: "https://datahelpdesk.worldbank.org/knowledgebase/articles/906519" },
    },
    calculations: { classes: "Civica counted the sovereign states in each class." },
  });
  const [regime, income, counted] = [notes.cite("vdem"), notes.cite("income"), notes.cite("classes")];

  const byCode = (read: (each: AtlasLayerData["values"][string]) => string | null) => Object.fromEntries(countries.map(({ id }) => [id.toUpperCase(), values[id] ? read(values[id]) : null]));
  const regimes = byCode(({ regimeType }) => regimeType);
  const incomes = byCode(({ incomeGroup }) => incomeGroup);
  const democratic = new Set<string>(REGIME_CLASSES.filter(({ key }) => /democracy$/i.test(key)).map(({ key }) => key));
  const democracies = Object.values(regimes).filter((value) => value !== null && democratic.has(value)).length;
  const highIncome = Object.values(incomes).filter((value) => value === "High income").length;
  const [year, fiscal] = [regimeYear(sources.regime), /FY(\d{4})$/.exec(sources.income.upstreamVintageLabel ?? "")?.[1]];
  const asked = "Select a country to read it, or a class to see it alone.";

  const shown: MapCountry[] = countries.map((country) => ({
    iso3: country.id.toUpperCase(),
    name: country.name,
    href: `/country/${country.slug}`,
    facts: factsOf(country),
  }));

  const layers: Record<AtlasLayerKey, MapLayer> = {
    regime: regimeLayer({
      values: regimes,
      source: <SourceMark notes={regime} />,
      finding: {
        title: `${democracies} of ${countries.length} states ${year ? `were democracies around ${year}, by` : "are democracies in"} V-Dem’s classes`,
        about: <>Each class is for {regimeYearWords(sources.regime)}.<SourceMark notes={[...regime, ...counted]} /> {asked}</>,
      },
    }),
    income: incomeLayer({
      values: incomes,
      source: <SourceMark notes={income} />,
      finding: {
        title: `${highIncome} of ${countries.length} states are high income in the World Bank’s groups`,
        about: <>{fiscal ? `Groups for fiscal year ${fiscal}` : atlasLayerEdition(sources.income)}.<SourceMark notes={[...income, ...counted]} /> {asked}</>,
      },
    }),
  };
  const [first, ...others] = ATLAS_LAYER_KEYS.map((key) => layers[key]);

  return (
    <>
      {/* PROVENANCE_COVERAGE: atlas.choropleth-layer */}
      {/* PROVENANCE_COVERAGE: atlas.hover-card */}
      <WorldMap
        id="atlas-map"
        headingLevel={2}
        title="Sovereign states by class"
        description={asked}
        arrival="on-load"
        countries={shown}
        scopeLabel="Sovereign states"
        layerParam="layer"
        compareAt="/compare?c="
        layers={[first, ...others]}
        notes={
          <p>
            The map shows sovereign states only. Territories and disputed areas are in the{" "}
            <Link href="/country">country list</Link>, each with its status. {ATLAS_LAYER_MISSINGNESS.regime} {ATLAS_LAYER_MISSINGNESS.income}
          </p>
        }
        about={
          <>
            <RegimeMeanings />
            <p>
              {MISSING_CLASSES_NOTE} Government, capital and population come from each country&rsquo;s page, which names their sources.
            </p>
          </>
        }
        source={<><a href="/downloads/civica-atlas-2026-07-11.json.gz">Download the atlas data (JSON, compressed)</a>.</>}
      />
      <section className="atlas-sources" aria-labelledby="atlas-sources">
        <h2 id="atlas-sources">Sources</h2>
        <SourceNotes notes={notes.list()} />
      </section>
    </>
  );
}
