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
    title: "World map",
    description:
      "Every sovereign state on one map, by V-Dem's regime classes or the World Bank's income groups. Read a country on the map or in the table, and open its page.",
    alternates: { canonical: "https://civicaatlas.org/atlas" },
    openGraph: withOg({
      title: "World map · Civica Atlas",
      description:
        "Every sovereign state on one map, by V-Dem's regime classes or the World Bank's income groups.",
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
