import {
  emptyAtlasLayerData,
  loadAtlasData,
  loadAtlasLayerData,
} from "@/lib/atlas/load-atlas-data";
import { readOrCredentialFreeFallback } from "@/lib/platform/cached-render";
import type { Country } from "@/components/atlas/data";
import { AtlasStandaloneClient } from "@/components/atlas/AtlasStandaloneClient";
import { withOg } from "@/lib/og";
import "@/app/styles/routes/atlas.css";

export const revalidate = 2592000;

export async function generateMetadata() {
  return {
    title: "World Atlas — Interactive Government Map",
    description:
      "An interactive map of map-eligible sovereign-state entries. Pan, zoom, and open a profile with source-linked governance data.",
    alternates: { canonical: "https://civicaatlas.org/atlas" },
    openGraph: withOg({
      title: "World Atlas — Interactive Government Map · Civica Atlas",
      description:
        "An interactive map of map-eligible sovereign-state entries. Open any mapped profile for governance data and sources.",
      url: "https://civicaatlas.org/atlas",
    }),
  };
}

// Standalone /atlas: page-cached choropleth world map directly inside the root
// layout; URL ?layer= is synced client-side so requests never bypass the cache.
export default async function AtlasMapPage() {
  const [{ countries: dbCountries }, layerData] = await Promise.all([
    readOrCredentialFreeFallback(
      () => loadAtlasData({ mode: "map" }),
      () => ({ countries: [], chambers: {} }),
    ),
    readOrCredentialFreeFallback(
      () => loadAtlasLayerData(),
      () => emptyAtlasLayerData(),
    ),
  ]);
  const countries: Country[] = dbCountries.map((c) => ({
    id: c.id,
    slug: c.slug,
    iso2: c.iso2,
    name: c.name,
    leader: c.leader,
    gov: c.gov,
    govDetail: c.govDetail,
    region: c.region,
    pop: c.pop,
    gdp: c.gdp,
    capital: c.capital,
    jurisdictionStatus: c.jurisdictionStatus,
  }));

  return (
    <AtlasStandaloneClient
      countries={countries}
      layerData={layerData.values}
      layerSources={layerData.sources}
    />
  );
}
