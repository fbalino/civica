import Link from "next/link";

import { incomeLayer, regimeLayer, WorldMap, type MapCountry, type MapLayer } from "@/components/charts/world";
import { SourceMark } from "@/components/sources/SourceMark";
import { SourceNotes } from "@/components/sources/SourceNotes";
import { atlasLayerEdition } from "@/lib/atlas/layer-edition";
import { ATLAS_LAYER_KEYS, ATLAS_LAYER_MISSINGNESS, type AtlasLayerKey } from "@/lib/atlas/map-layers";
import type { AtlasCountry, AtlasLayerData } from "@/lib/atlas/types";
import { REGIME_CLASSES } from "@/lib/charts";
import { createSourceNotes } from "@/lib/provenance/source-notes";

const UN_MEMBER = "UN member state";
const NOT_ON_RECORD = "Not on record";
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
  const inClasses = (kind: RegExp) => {
    const keys = new Set<string>(REGIME_CLASSES.filter(({ key }) => kind.test(key)).map(({ key }) => key));
    return Object.values(regimes).filter((value) => value !== null && keys.has(value)).length;
  };
  const [democracies, autocracies] = [inClasses(/democracy$/i), inClasses(/autocracy$/i)];

  const shown: MapCountry[] = countries.map((country) => ({
    iso3: country.id.toUpperCase(),
    name: country.name,
    href: `/country/${country.slug}`,
    facts: factsOf(country),
    actions: [
      { href: `/country/${country.slug}`, label: `Open ${country.name}` },
      { href: `/compare?c=${country.slug}`, label: "Compare" },
    ],
  }));

  const layers: Record<AtlasLayerKey, MapLayer> = {
    regime: regimeLayer({ values: regimes, source: <>{atlasLayerEdition(sources.regime)}.<SourceMark notes={regime} /></> }),
    income: incomeLayer({ values: byCode(({ incomeGroup }) => incomeGroup), source: <>{atlasLayerEdition(sources.income)}.<SourceMark notes={income} /></> }),
  };
  const [first, ...others] = ATLAS_LAYER_KEYS.map((key) => layers[key]);

  return (
    <>
      {/* PROVENANCE_COVERAGE: atlas.choropleth-layer */}
      {/* PROVENANCE_COVERAGE: atlas.hover-card */}
      <WorldMap
        id="atlas-map"
        headingLevel={2}
        title={`V-Dem counts ${democracies} democracies and ${autocracies} autocracies among ${countries.length} sovereign states`}
        description={<>Select a country to read it, or a class to see it alone.<SourceMark notes={[...regime, ...counted]} /></>}
        arrival="on-load"
        countries={shown}
        scopeLabel="Sovereign states"
        layerParam="layer"
        layers={[first, ...others]}
        notes={
          <>
            <p>
              The map shows sovereign states only. Territories and areas of disputed status are in the{" "}
              <Link href="/country">full reference catalog</Link>, each with its status. Government, capital, and population are as on each
              country&rsquo;s own page, which names their sources.
            </p>
            <p>{ATLAS_LAYER_MISSINGNESS.regime} {ATLAS_LAYER_MISSINGNESS.income}</p>
          </>
        }
        source={<><a href="/downloads/civica-atlas-2026-07-11.json.gz">Download the permitted Atlas release (JSON, compressed)</a>.</>}
      />
      <section className="atlas-sources" aria-labelledby="atlas-sources">
        <h2 id="atlas-sources">Sources</h2>
        <SourceNotes notes={notes.list()} />
      </section>
    </>
  );
}
