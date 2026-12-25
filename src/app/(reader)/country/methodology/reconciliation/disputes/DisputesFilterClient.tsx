"use client";

import { useOptimistic, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { SegmentedControl } from "@/components/editorial/SegmentedControl";
import type {
  PublicDisputeRow,
  PublicAuditLogRow,
  DisputeFilterDistributions,
  DisputeFactGroup,
} from "@/lib/db/queries-data-disputes";
import {
  PUBLIC_DISPUTE_STATUS_BUCKETS,
  PUBLIC_DISPUTE_STATUS_LABELS,
  type PublicDisputeStatusBucket,
  type AgeBucket,
  type DisputeSortKey,
  SEVERITY_BUCKETS,
  SEVERITY_BUCKET_LABELS,
  formatSeverity,
  type SeverityBucket,
} from "@/lib/factbook/reconcile/dispute-vocabulary";
import { loadAuditLog } from "./actions";
import type { DisputeWords, SideWords } from "./word-types";
import {
  DISPUTES_PAGE_SIZE,
  publicDisputesSearch,
  type PublicDisputesPageQuery,
} from "./query";
import { formatPublicDate } from "@/lib/i18n/presentation";
import { Tag, type TagTone } from "@/components/editorial/Tag";
import { EmptyState } from "@/components/editorial/Notice";
import { Select, Filters } from "@/components/editorial/Field";
import { Button } from "@/components/editorial/Button";
import { DataTable } from "@/components/editorial/DataTable";
import { DefinitionRows } from "@/components/editorial/DefinitionRows";
import { Disclosure } from "@/components/editorial/Disclosure";
import { Pagination } from "@/components/editorial/Pagination";
import { Skeleton } from "@/components/editorial/Skeleton";

const KIND_LABELS: Record<string, string> = {
  material_error: "Material error",
  plausibility_envelope: "Envelope reject",
  group_a_override: "Group A override",
  group_c_override: "Group C override",
  rank_demoted: "Rank demoted",
  public_correction: "Public correction",
  other: "Other",
};

const STATUS_BUCKET_VARIANT: Record<
  PublicDisputeStatusBucket,
  TagTone
> = {
  open: "warning",
  resolved: "success",
  auto_resolved: "none",
};

const AGE_BUCKETS: AgeBucket[] = ["0-7d", "7-30d", "30-90d", "90d+"];
const FACT_GROUPS = ["A", "B", "C"] as const;
const SORT_LABELS: Record<DisputeSortKey, string> = {
  severity: "Severity",
  age: "Newest",
  oldest: "Oldest",
};

function formatDate(iso: string | null): string {
  if (!iso) return "Not recorded";
  return formatPublicDate(iso, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatDateTime(iso: string): string {
  return formatPublicDate(iso, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  });
}

interface Props {
  groups: DisputeFactGroup<PublicDisputeRow>[];
  distributions: DisputeFilterDistributions;
  totalAll: number;
  totalMatching: number;
  totalGroups: number;
  query: PublicDisputesPageQuery;
  /** By dispute id: the fact, and each side in words. */
  words: Readonly<Record<string, DisputeWords>>;
  factNames: Readonly<Record<string, string>>;
}

export function DisputesFilterClient({
  groups,
  distributions,
  totalAll,
  totalMatching,
  totalGroups,
  query,
  words,
  factNames,
}: Props) {
  const pathname = usePathname();
  const router = useRouter();
  // The controls hold what was just chosen while the server fetches its rows.
  const [chosen, setChosen] = useOptimistic(query);
  const statusBucket = chosen.status ?? "all";
  const kind = chosen.kind ?? "";
  const group = chosen.group ?? "";
  const factKey = chosen.factKey ?? "";
  const sourcePair = chosen.sourcePair ?? "";
  const severityBucket = chosen.severity ?? "";
  const ageBucket = chosen.age ?? "";
  const sort = chosen.sort;
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [auditCache, setAuditCache] = useState<
    Record<string, PublicAuditLogRow[] | "loading">
  >({});
  const [, startTransition] = useTransition();

  function navigate(next: Partial<PublicDisputesPageQuery>) {
    const nextQuery: PublicDisputesPageQuery = {
      ...chosen,
      ...next,
      page: next.page ?? 1,
    };
    startTransition(() => {
      setChosen(nextQuery);
      router.push(`${pathname}${publicDisputesSearch(nextQuery)}`);
    });
  }

  const hasActiveFilter =
    statusBucket !== "all" ||
    Boolean(kind) ||
    Boolean(group) ||
    Boolean(factKey) ||
    Boolean(sourcePair) ||
    Boolean(severityBucket) ||
    Boolean(ageBucket);

  const resetAll = () => {
    navigate({
      status: undefined,
      kind: undefined,
      group: undefined,
      factKey: undefined,
      sourcePair: undefined,
      severity: undefined,
      age: undefined,
    });
  };
  const totalPages = Math.max(1, Math.ceil(totalGroups / DISPUTES_PAGE_SIZE));

  const handleExpand = (disputeId: string) => {
    if (expandedId === disputeId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(disputeId);
    if (!auditCache[disputeId]) {
      setAuditCache((prev) => ({ ...prev, [disputeId]: "loading" }));
      startTransition(async () => {
        const rows = await loadAuditLog(disputeId);
        setAuditCache((prev) => ({ ...prev, [disputeId]: rows }));
      });
    }
  };

  // Dropdown item sets.
  const sortItems = (["severity", "age", "oldest"] as DisputeSortKey[]).map(
    (s) => ({ value: s, label: SORT_LABELS[s] }),
  );
  const kindItems = [
    { value: "", label: "All kinds" },
    ...Object.entries(KIND_LABELS).map(([value, label]) => ({ value, label })),
  ];
  const groupItems = [
    { value: "", label: "Any group" },
    ...FACT_GROUPS.map((g) => ({ value: g, label: `Group ${g}` })),
  ];
  const severityItems = [
    { value: "", label: "Any severity" },
    ...SEVERITY_BUCKETS.map((b) => ({
      value: b,
      label: SEVERITY_BUCKET_LABELS[b],
    })),
  ];
  const ageItems = [
    { value: "", label: "Any age" },
    ...AGE_BUCKETS.map((b) => ({ value: b, label: b })),
  ];
  const factKeyItems = [
    { value: "", label: "Any fact" },
    ...distributions.factKeys.map((fk) => ({
      value: fk.value,
      label: `${factNames[fk.value] ?? fk.value} (${fk.count})`,
    })),
  ];
  const sourcePairItems = [
    { value: "", label: "Any source pair" },
    ...distributions.sourcePairs.map((sp) => ({
      value: sp.value,
      label: `${sp.label} (${sp.count})`,
    })),
  ];

  return (
    <>
      <div className="disputes-controls">
        <SegmentedControl<PublicDisputeStatusBucket | "all">
          ariaLabel="Filter by status"
          value={statusBucket}
          onChange={(v) => {
            navigate({ status: v === "all" ? undefined : v });
          }}
          options={[
            { value: "all", label: "All" },
            ...PUBLIC_DISPUTE_STATUS_BUCKETS.map((s) => ({
              value: s,
              label: PUBLIC_DISPUTE_STATUS_LABELS[s],
            })),
          ]}
        />

        <Filters label="Filter disputes">
          <Select label="Sort" value={sort} options={sortItems} onValueChange={(v) => {
              navigate({ sort: v as DisputeSortKey });
            }} />
          <Select label="Kind" value={kind} options={kindItems} onValueChange={(v) => {
              navigate({ kind: v || undefined });
            }} />
          <Select label="Fact" value={factKey} options={factKeyItems} onValueChange={(v) => {
              navigate({ factKey: v || undefined });
            }} />
          <Select label="Severity" value={severityBucket} options={severityItems} onValueChange={(v) => {
              navigate({ severity: (v as SeverityBucket) || undefined });
            }} />
          <Select label="Group" value={group} options={groupItems} onValueChange={(v) => {
              navigate({ group: v || undefined });
            }} />
          <Select label="Source pair" value={sourcePair} options={sourcePairItems} onValueChange={(v) => {
              navigate({ sourcePair: v || undefined });
            }} />
          <Select label="Age" value={ageBucket} options={ageItems} onValueChange={(v) => {
              navigate({ age: (v as AgeBucket) || undefined });
            }} />
          {hasActiveFilter ? (
            <Button variant="quiet" onClick={resetAll}>
              Reset filters
            </Button>
          ) : null}
        </Filters>
      </div>

      <p className="disputes-summary" role="status">
        {totalGroups} {totalGroups === 1 ? "fact" : "facts"} in conflict
        {totalMatching !== totalGroups ? `, ${totalMatching} source pairs` : ""}
        {hasActiveFilter ? ", filtered" : ""}. {totalAll} disputes on record.
      </p>

      {groups.length === 0 ? (
        totalAll === 0 ? (
          <EmptyState title="No disputes recorded yet.">
            <p>The resolver runs after each fact-sync; new disputes will appear here as upstream sources disagree.</p>
          </EmptyState>
        ) : (
          <EmptyState title="No disputes match the current filters.">
            <p>Try widening the filters above.</p>
          </EmptyState>
        )
      ) : (
        <div className="disputes-list">
          {groups.map((factGroup) => (
            <DisputeGroupCard
              key={factGroup.key}
              words={words}
              factGroup={factGroup}
              expandedId={expandedId}
              auditCache={auditCache}
              onToggleAudit={handleExpand}
            />
          ))}
        </div>
      )}

      <Pagination page={query.page} pageCount={totalPages} onPage={(page) => navigate({ page })} />
    </>
  );
}

/**
 * One fact, one row: what it is, what each side prints, and how it stands. It
 * opens to every pair of sources that disagreed about it, with the outcome, the
 * reviewer's note and the audit history.
 */
function DisputeGroupCard({
  factGroup,
  words,
  expandedId,
  auditCache,
  onToggleAudit,
}: {
  factGroup: DisputeFactGroup<PublicDisputeRow>;
  words: Props["words"];
  expandedId: string | null;
  auditCache: Record<string, PublicAuditLogRow[] | "loading">;
  onToggleAudit: (id: string) => void;
}) {
  const { lead, members } = factGroup;
  const { fact, a, b } = words[lead.id];
  return (
    <Disclosure
      id={`dispute-${lead.id}`}
      className="dispute"
      summary={
        <>
          <span className="dispute__fact">
            <b>{factGroup.country.name}</b>
            {fact}
          </span>
          <SideCell side={a} />
          <SideCell side={b} />
          <Tag tone={STATUS_BUCKET_VARIANT[lead.statusBucket]}>{PUBLIC_DISPUTE_STATUS_LABELS[lead.statusBucket]}</Tag>
        </>
      }
    >
      {members.map((dispute) => (
        <DisputeSubRow
          key={dispute.id}
          dispute={dispute}
          words={words[dispute.id]}
          expanded={expandedId === dispute.id}
          auditState={auditCache[dispute.id]}
          onToggle={() => onToggleAudit(dispute.id)}
        />
      ))}
    </Disclosure>
  );
}

const SideCell = ({ side }: { side: SideWords }) => (
  <span className="dispute__side">
    <b>{side.value}</b>
    {[side.publisher, side.when].filter(Boolean).join(", ")}
  </span>
);

function DisputeSubRow({
  dispute,
  words: { a, b },
  expanded,
  auditState,
  onToggle,
}: {
  dispute: PublicDisputeRow;
  words: DisputeWords;
  expanded: boolean;
  auditState: PublicAuditLogRow[] | "loading" | undefined;
  onToggle: () => void;
}) {
  const auditId = `audit-${dispute.id}`;
  return (
    <div className="dispute__pair">
      <DefinitionRows
        rows={[
          { term: "Between", value: `${a.publisher}, ${a.value}, and ${b.publisher}, ${b.value}` },
          {
            term: "Why it was raised",
            value: KIND_LABELS[dispute.disputeKind] ?? dispute.disputeKind,
            note: [
              dispute.severity.severity === null ? null : formatSeverity(dispute.severity),
              `Group ${dispute.factGroup}`,
              `created ${formatDate(dispute.createdAt)}`,
            ]
              .filter(Boolean)
              .join(", "),
          },
          ...(dispute.statusBucket === "open"
            ? []
            : [{ term: "Outcome", value: dispute.resolutionLabel ?? "Not recorded", note: dispute.resolvedAt ? formatDate(dispute.resolvedAt) : undefined }]),
          ...(dispute.reviewerNotes ? [{ term: "Reviewer note", value: dispute.reviewerNotes }] : []),
          ...(dispute.description ? [{ term: "The resolver’s record", value: dispute.description }] : []),
          ...(dispute.submitterName ? [{ term: "Submitted by", value: dispute.submitterName }] : []),
        ]}
      />
      <Button variant="quiet" size="sm" aria-expanded={expanded} aria-controls={auditId} onClick={onToggle}>
        {expanded ? "Hide audit history" : "Show audit history"}
      </Button>
      <div id={auditId}>
        {!expanded ? null : auditState === "loading" || auditState === undefined ? (
          <Skeleton label="Loading audit history" />
        ) : auditState.length === 0 ? (
          <EmptyState title="No audit entries on this dispute.">
            <p>The audit log starts on 5 May 2026. Earlier reviewer decisions are in the outcome above.</p>
          </EmptyState>
        ) : (
          <DataTable
            caption="Audit history"
            narrow="stack"
            rows={auditState}
            rowKey={(row) => row.id}
            columns={[
              { id: "when", label: "When", cell: (row) => formatDateTime(row.createdAt) },
              { id: "who", label: "Who", cell: (row) => row.actorLabel },
              { id: "action", label: "Action", cell: (row) => row.action.replaceAll("_", " ") },
              {
                id: "change",
                label: "Change",
                cell: (row) => (row.beforeStatus && row.afterStatus ? `${row.beforeStatus} → ${row.afterStatus}`.replaceAll("_", " ") : "None"),
              },
              { id: "notes", label: "Notes", cell: (row) => row.notes ?? "None" },
            ]}
          />
        )}
      </div>
    </div>
  );
}
