import { StripDistribution } from "@/components/charts/distribution";
import { SourceDot } from "@/components/SourceDot";
import { medianFinding } from "@/lib/country/data-findings";
import type { EvidenceValue } from "@/lib/governance-evidence/measures";
import { inSentence } from "@/lib/text/place-in-sentence";
import directory from "@/lib/jurisdictions/directory.generated.json";

const SOVEREIGN_STATES = directory.rows.filter(({ statusType }) => statusType === "sovereign_state").length;

/** Measures whose publishers let a higher number mean more of what they name. */
const STRIPS = [
  { sourceId: "vdem", indicatorId: "v2x_libdem", label: "Liberal Democracy Index, V-Dem, 0 to 1", domain: [0, 1], format: { digits: 3 } },
  { sourceId: "worldbank_wgi", indicatorId: "va.est", label: "Voice and Accountability, World Bank, −2.5 to 2.5", domain: [-2.5, 2.5], format: { digits: 2 } },
  { sourceId: "worldbank_wgi", indicatorId: "rl.est", label: "Rule of Law, World Bank, −2.5 to 2.5", domain: [-2.5, 2.5], format: { digits: 2 } },
  { sourceId: "transparency_intl", indicatorId: "score", label: "Corruption Perceptions Index, Transparency International, 0 to 100", domain: [0, 100], format: undefined },
] as const;

/** Every state's figures by measure ("vdem:v2x_libdem"), as `getGovernanceEvidenceWorld` reads them. */
type World = Readonly<Record<string, readonly EvidenceValue[]>>;

/** How many of the scales have the country on them. */
export const scalesWith = (slug: string, world: World) =>
  STRIPS.filter(({ sourceId, indicatorId }) => world[`${sourceId}:${indicatorId}`]?.some(({ key }) => key === slug)).length;

/**
 * The country among every sovereign state, measure by measure on each
 * publisher's scale. It shows a place and prints no rank.
 */
export function AmongStates({ slug, countryName, year, world, retrieved }: {
  slug: string;
  countryName: string;
  year: number;
  world: World;
  retrieved: (sourceId: string) => string | null;
}) {
  const strips = STRIPS.map(({ sourceId, indicatorId, label, domain, format }) => ({
    id: `${sourceId}:${indicatorId}`,
    label,
    domain: [domain[0], domain[1]] as [number, number],
    format,
    values: (world[`${sourceId}:${indicatorId}`] ?? []).map(({ key, name, value }) => ({ key, name, value })),
  }));
  const finding = medianFinding(strips.map(({ values }) => ({ own: values.find(({ key }) => key === slug)?.value ?? null, values: values.map(({ value }) => value) })));
  return (
    <StripDistribution
      beside
      title={finding ?? `None of these measures covers ${inSentence(countryName)}`}
      description={
        <>
          <p>Each tick is one sovereign state in {year}. A higher number means more of what the publisher measures; on the last line it means less corruption is perceived.</p>
          <p>A small distance between two countries can be less than the publisher&rsquo;s own margin of error.</p>
        </>
      }
      selected={{ key: slug, name: countryName }}
      strips={strips}
      population={{ count: SOVEREIGN_STATES, name: "sovereign states" }}
      source={
        <>
          V-Dem <SourceDot source="vdem" retrievedAt={retrieved("vdem")} />, World Bank <SourceDot source="worldbank_wgi" retrievedAt={retrieved("worldbank_wgi")} />, Transparency
          International <SourceDot source="transparency_intl" retrievedAt={retrieved("transparency_intl")} />. Civica worked out the medians.
        </>
      }
    />
  );
}
