import Link from "next/link";
import type { ReactNode } from "react";
import { DataValueState } from "@/components/DataValueState";
import { SourceDot } from "@/components/SourceDot";
import { readerReleaseLabel } from "@/lib/indicators/release-label";
import { DataTable } from "@/components/editorial/DataTable";
import { formatNativeEvidenceValue, formatUncertaintyStatus, type GovernanceEvidenceRow } from "@/lib/ci/governance-evidence";

/** `marks`: the numbered note of each source, by its id, on a page that lists its sources at the foot. */
export function GovernanceEvidenceTable({ countryName, rows, marks }: { countryName: string; rows: GovernanceEvidenceRow[]; marks?: Readonly<Record<string, ReactNode>> }) {
  return (
    <DataTable
      caption={`Source-native governance evidence for ${countryName}`}
      captionHidden
      narrow="stack"
      rows={rows}
      rowKey={(row) => `${row.sourceId}:${row.indicatorId}`}
      columns={[
        { id: "source-and-measure", label: "Source and measure", cell: (row) => (<><strong>{row.label}</strong><br /><span>{row.sourceOwner} {marks?.[row.sourceId] ?? <SourceDot source={row.sourceId} retrievedAt={row.lastSyncAt} />}</span><br /><small>{row.construct}</small></>) },
        { id: "native-observation", label: "Native observation", cell: (row) => (<DataValueState status={row.valueStatus === "observed" ? "observed" : "missing"} reason={row.valueStatus === "observed" ? null : `${row.sourceOwner} has no figure for ${countryName} in this release.`}>{row.value === null ? null : <><strong>{formatNativeEvidenceValue(row.value, row.nativeMin, row.nativeMax)}</strong><br /><small>{row.nativeUnit}<br />{row.direction}</small></>}</DataValueState>) },
        { id: "publisher-uncertainty", label: "Publisher uncertainty", cell: (row) => (row.uncertaintyLower !== null && row.uncertaintyUpper !== null ? <><strong>{formatNativeEvidenceValue(row.uncertaintyLower, row.nativeMin, row.nativeMax)}–{formatNativeEvidenceValue(row.uncertaintyUpper, row.nativeMin, row.nativeMax)}</strong><br /><small>{formatUncertaintyStatus(row.uncertaintyStatus)}</small></> : <><strong>Not published</strong><br /><small>{formatUncertaintyStatus(row.uncertaintyStatus)}</small></>) },
        { id: "series-vintage-and-access", label: "Series, vintage, and access", cell: (row) => (<><strong>{readerReleaseLabel(row.sourceVintage)}</strong><br /><small>{row.seriesType === "harmonized_backcast" ? "Harmonized backcast" : "As-published release"}</small><br /><Link href={row.sourceUrl}>Publisher file</Link><br /><small>{row.exportPermission === "allowed" ? "Civica export allowed with attribution" : "Download from publisher; Civica bulk export blocked"}</small></>) },
      ]}
    />
  );
}
