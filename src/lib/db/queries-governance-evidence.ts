import { and, asc, eq } from "drizzle-orm";
import { db } from "./index";
import { getJurisdictionRow } from "./queries-jurisdictions";
import { readerNameColumn } from "./reader-name";
import { ciResearchPanelRows, jurisdictions, sources } from "./schema";
import { GOVERNANCE_EVIDENCE_AVAILABLE_SERIES_TYPES, GOVERNANCE_EVIDENCE_INDICATORS, GOVERNANCE_EVIDENCE_RELEASE_ID, GOVERNANCE_EVIDENCE_SERIES, GOVERNANCE_EVIDENCE_YEAR, governanceEvidenceMeta, governanceEvidenceRights, type GovernanceEvidenceRow } from "@/lib/ci/governance-evidence";
import { readerName } from "@/lib/jurisdictions/reader-names";
import { normalizeCiSeriesType, type CiSeriesType } from "@/lib/ci/series-provenance";

export async function getGovernanceEvidenceCountries() {
  return db.select({ slug: jurisdictions.slug, name: readerNameColumn, iso2: jurisdictions.iso2, iso3: jurisdictions.iso3, capital: jurisdictions.capital, continent: jurisdictions.continent })
    .from(jurisdictions)
    .where(eq(jurisdictions.type, "sovereign_state"))
    .orderBy(asc(readerNameColumn));
}

export async function getGovernanceEvidence(
  slug: string,
  requestedSeriesType: CiSeriesType = GOVERNANCE_EVIDENCE_SERIES.seriesType,
) {
  if (!GOVERNANCE_EVIDENCE_AVAILABLE_SERIES_TYPES.includes(requestedSeriesType)) return null;
  const row = await getJurisdictionRow(slug);
  if (!row || row.type !== "sovereign_state") return null;
  const country = { id: row.id, slug: row.slug, name: readerName(row.slug, row.name), iso2: row.iso2, iso3: row.iso3 };
  const raw = await db.select({ sourceId: ciResearchPanelRows.sourceId, sourceOwner: ciResearchPanelRows.sourceOwner, indicatorId: ciResearchPanelRows.indicatorId, value: ciResearchPanelRows.value, valueStatus: ciResearchPanelRows.availabilityStatus, missingReason: ciResearchPanelRows.missingReason, nativeUnit: ciResearchPanelRows.nativeUnit, nativeMin: ciResearchPanelRows.nativeMin, nativeMax: ciResearchPanelRows.nativeMax, uncertaintyLower: ciResearchPanelRows.uncertaintyLower, uncertaintyUpper: ciResearchPanelRows.uncertaintyUpper, uncertaintyStatus: ciResearchPanelRows.uncertaintyStatus, sourceVintage: ciResearchPanelRows.sourceVintage, seriesType: ciResearchPanelRows.seriesType, artifactHash: ciResearchPanelRows.artifactHash, lastSyncAt: sources.lastSyncAt })
    .from(ciResearchPanelRows).leftJoin(sources, eq(ciResearchPanelRows.sourceId, sources.id))
    .where(and(eq(ciResearchPanelRows.releaseId, GOVERNANCE_EVIDENCE_RELEASE_ID), eq(ciResearchPanelRows.jurisdictionId, country.id), eq(ciResearchPanelRows.periodYear, GOVERNANCE_EVIDENCE_YEAR)))
    .orderBy(asc(ciResearchPanelRows.sourceId), asc(ciResearchPanelRows.indicatorId));
  const rows = raw.flatMap((row): GovernanceEvidenceRow[] => {
    const meta = governanceEvidenceMeta(row.sourceId, row.indicatorId);
    if (!meta) return [];
    const rights = governanceEvidenceRights(row.sourceId);
    const seriesType = normalizeCiSeriesType(row.seriesType);
    if (seriesType !== requestedSeriesType) return [];
    return [{ ...row, seriesType, label: meta.label, construct: meta.construct, direction: meta.direction, sourceUrl: meta.sourceUrl, lastSyncAt: row.lastSyncAt?.toISOString() ?? null, ...rights }];
  });
  const order = new Map<string, number>(GOVERNANCE_EVIDENCE_INDICATORS.map((row, index) => [row.identity, index]));
  rows.sort((a, b) => (order.get(`${a.sourceId}:${a.indicatorId}`) ?? 99) - (order.get(`${b.sourceId}:${b.indicatorId}`) ?? 99));
  return {
    country,
    year: GOVERNANCE_EVIDENCE_YEAR,
    releaseId: GOVERNANCE_EVIDENCE_RELEASE_ID,
    series: GOVERNANCE_EVIDENCE_SERIES,
    availableSeriesTypes: GOVERNANCE_EVIDENCE_AVAILABLE_SERIES_TYPES,
    rows,
  };
}
