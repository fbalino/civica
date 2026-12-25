import {
  emptyAtlasLayerData,
  loadAtlasCountries,
  loadAtlasLayerData,
} from "@/lib/atlas/load-atlas-data";
import { readOrCredentialFreeFallback } from "@/lib/platform/cached-render";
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
  const [countries, layerData] = await Promise.all([
    readOrCredentialFreeFallback(loadAtlasCountries, () => []),
    readOrCredentialFreeFallback(loadAtlasLayerData, emptyAtlasLayerData),
  ]);

  return (
    <AtlasStandaloneClient
      countries={countries}
      layerData={layerData.values}
      layerSources={layerData.sources}
    />
  );
}
