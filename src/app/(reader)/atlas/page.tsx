import { AtlasMap } from "@/components/atlas/AtlasMap";
import { Notice } from "@/components/editorial/Notice";
import { PageHeader } from "@/components/PageHeader";
import {
  emptyAtlasLayerData,
  loadAtlasCountries,
  loadAtlasLayerData,
} from "@/lib/atlas/load-atlas-data";
import { withOg } from "@/lib/og";
import { readOrCredentialFreeFallback } from "@/lib/platform/cached-render";
import "@/app/styles/routes/atlas.css";

export const revalidate = 2592000;

export async function generateMetadata() {
  return {
    title: "World Atlas — Interactive Government Map",
    description:
      "An interactive map of the world's sovereign states. Choose a part of the world, read a country, and open its profile with source-linked governance data.",
    alternates: { canonical: "https://civicaatlas.org/atlas" },
    openGraph: withOg({
      title: "World Atlas — Interactive Government Map · Civica Atlas",
      description:
        "An interactive map of the world's sovereign states. Open any profile for governance data and sources.",
      url: "https://civicaatlas.org/atlas",
    }),
  };
}

// The same cached page for every reader: `?layer=` is read in the browser, so
// a request never bypasses the cache.
export default async function AtlasMapPage() {
  const [countries, layerData] = await Promise.all([
    readOrCredentialFreeFallback(loadAtlasCountries, () => []),
    readOrCredentialFreeFallback(loadAtlasLayerData, emptyAtlasLayerData),
  ]);

  return (
    <div className="atlas-page">
      <PageHeader
        title="World map"
        description="Every sovereign state by the class a publisher gives it. Choose the publisher, a part of the world, and a country."
      />
      <div className="page">
        {countries.length === 0 ? (
          <Notice tone="warning">
            No country records are available for the map right now. This is a gap
            in Civica&apos;s data, not a claim that no countries exist.
          </Notice>
        ) : (
          <AtlasMap countries={countries} layerData={layerData} />
        )}
      </div>
    </div>
  );
}
