"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { SegmentedControl } from "@/components/editorial/SegmentedControl";
import type {
  PublicDisputeRow,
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
  type SeverityBucket,
} from "@/lib/factbook/reconcile/dispute-vocabulary";
import { loadAuditLog } from "./actions";
import { fetchAuditEntry, shouldLoadAudit, type AuditCacheEntry } from "./audit-state";
import { actionWords, changeWords, FACT_GROUPS, KINDS, noteWords, outcomeWords, pairToShow } from "./outcomes";
import type { DisputeWords, SideWords } from "./word-types";
import {
  DISPUTES_PAGE_SIZE,
  publicDisputesSearch,
  type PublicDisputesPageQuery,
} from "./query";
import { formatPublicDate } from "@/lib/i18n/presentation";
import { Tag, type TagTone } from "@/components/editorial/Tag";
import { EmptyState, Notice } from "@/components/editorial/Notice";
import { Select, Filters } from "@/components/editorial/Field";
import { Button } from "@/components/editorial/Button";
import { DataTable } from "@/components/editorial/DataTable";
import { DefinitionRows } from "@/components/editorial/DefinitionRows";
import { Disclosure } from "@/components/editorial/Disclosure";
import { Pagination } from "@/components/editorial/Pagination";
import { Skeleton } from "@/components/editorial/Skeleton";

const STATUS_BUCKET_VARIANT: Record<
  PublicDisputeStatusBucket,
  TagTone
> = {
  open: "warning",
  resolved: "success",
  auto_resolved: "none",
};

const AGE_BUCKETS: AgeBucket[] = ["0-7d", "7-30d", "30-90d", "90d+"];
const SORT_LABELS: Record<DisputeSortKey, string> = {
  severity: "Severity",
  age: "Newest",
  oldest: "Oldest",
};

function formatDate(iso: string | null): string {
  if (!iso) return "Not recorded";
  return formatPublicDate(iso, "long");
}

function formatDateTime(iso: string): string {
  return formatPublicDate(iso, "dateTime");
}

interface Props {
  groups: DisputeFactGroup<PublicDisputeRow>[];
  distributions: DisputeFilterDistributions;
  totalAll: number;
  totalMatching: number;
  totalGroups: number;
  query: PublicDisputesPageQuery;
  /** By dispute id: the fact, each side, and why it was raised, in words. */
  words: Readonly<Record<string, DisputeWords>>;
  /** By group key: the figure the site shows now. */
  shown: Readonly<Record<string, SideWords | null>>;
  factNames: Readonly<Record<string, string>>;
  /** By the filter's value: the two publishers. */
  pairNames: Readonly<Record<string, string>>;
}

export function DisputesFilterClient({
  groups,
  distributions,
  totalAll,
  totalMatching,
  totalGroups,
  query,
  words,
  shown,
  factNames,
  pairNames,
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
  const [auditCache, setAuditCache] = useState<Record<string, AuditCacheEntry>>({});
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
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

  const loadDisputeAudit = (disputeId: string) => {
    startTransition(async () => {
      await fetchAuditEntry(
        disputeId,
        loadAuditLog,
        (state) => setAuditCache((prev) => ({ ...prev, [disputeId]: state })),
        () => mountedRef.current,
      );
    });
  };

  const handleExpand = (disputeId: string) => {
    if (expandedId === disputeId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(disputeId);
    if (shouldLoadAudit(auditCache[disputeId])) {
      loadDisputeAudit(disputeId);
    }
  };

  // Dropdown item sets.
  const sortItems = (["severity", "age", "oldest"] as DisputeSortKey[]).map(
    (s) => ({ value: s, label: SORT_LABELS[s] }),
  );
  const kindItems = [
    { value: "", label: "All kinds" },
    ...Object.entries(KINDS).map(([value, label]) => ({ value, label })),
  ];
  const groupItems = [
    { value: "", label: "Any group" },
    ...Object.entries(FACT_GROUPS).map(([value, label]) => ({ value, label })),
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
      label: `${pairNames[sp.value] ?? "Two publishers"} (${sp.count})`,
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
            <p>New ones appear here when two publishers differ by more than the limit set for a fact.</p>
          </EmptyState>
        ) : (
          <EmptyState title="No disputes match the current filters.">
            <p>Try widening the filters above.</p>
          </EmptyState>
        )
      ) : (
        <div className="disputes-list">
          <p className="disputes-head" aria-hidden="true">
            <span>Fact</span>
            <span>The two records, as they are now</span>
            <span>Civica shows</span>
            <span>How it stands</span>
          </p>
          {groups.map((factGroup) => (
            <DisputeGroupCard
              key={factGroup.key}
              words={words}
              shown={shown[factGroup.key] ?? null}
              factGroup={factGroup}
              expandedId={expandedId}
              auditCache={auditCache}
              onToggleAudit={handleExpand}
              onRetryAudit={loadDisputeAudit}
            />
          ))}
        </div>
      )}

      <Pagination page={query.page} pageCount={totalPages} onPage={(page) => navigate({ page })} />
    </>
  );
}

/**
 * One fact, one row: what it is, the two records that disagree, the figure the
 * site shows, and how the dispute stands. It opens to every pair of sources
 * that disagreed about it, with the outcome, the reviewer's note and the audit
 * history.
 */
function DisputeGroupCard({
  factGroup,
  words,
  shown,
  expandedId,
  auditCache,
  onToggleAudit,
  onRetryAudit,
}: {
  factGroup: DisputeFactGroup<PublicDisputeRow>;
  words: Props["words"];
  shown: SideWords | null;
  expandedId: string | null;
  auditCache: Record<string, AuditCacheEntry>;
  onToggleAudit: (id: string) => void;
  onRetryAudit: (id: string) => void;
}) {
  const { members } = factGroup;
  const pair = pairToShow(members);
  const { fact, a, b } = words[pair.id];
  const facts = [
    // The list is ordered by the widest gap of each fact, so that is the one its row states.
    members.length > 1 && limitWords(factGroup.lead) ? `${limitWords(factGroup.lead)}, at the widest` : limitWords(pair),
    members.length > 1 ? `${members.length} pairs of sources` : null,
    factGroup.hasReviewerNotes ? "Reviewer’s note" : null,
  ].filter(Boolean);
  return (
    <Disclosure
      id={`dispute-${factGroup.lead.id}`}
      className="dispute"
      summary={
        <>
          <span className="dispute__fact">
            <b>{factGroup.country.name}</b>
            {fact}
          </span>
          <SideCell side={a} />
          <SideCell side={b} />
          <span className="dispute__side dispute__shown">
            <span className="dispute__label">Civica shows</span>
            <b>{shown?.value ?? "No value"}</b>
            {shown ? [shown.publisher, shown.when].filter(Boolean).join(", ") : null}
          </span>
          <span className="dispute__state">
            <Tag tone={STATUS_BUCKET_VARIANT[pair.statusBucket]}>{PUBLIC_DISPUTE_STATUS_LABELS[pair.statusBucket]}</Tag>
            {facts.map((text) => (
              <span key={text}>{text}</span>
            ))}
          </span>
        </>
      }
    >
      {[pair, ...members.filter((member) => member !== pair)].map((dispute) => (
        <DisputeSubRow
          key={dispute.id}
          dispute={dispute}
          words={words[dispute.id]}
          expanded={expandedId === dispute.id}
          auditState={auditCache[dispute.id]}
          onToggle={() => onToggleAudit(dispute.id)}
          onRetry={() => onRetryAudit(dispute.id)}
        />
      ))}
    </Disclosure>
  );
}

const limitWords = ({ severity: { severity } }: PublicDisputeRow) => (severity === null ? null : `${severity.toFixed(2)} times the limit`);

const SideCell = ({ side }: { side: SideWords }) => (
  <span className="dispute__side">
    <b>{side.value}</b>
    {[side.publisher, side.when].filter(Boolean).join(", ")}
  </span>
);

/** "World Bank, 36,282 for 2025, the figure Civica shows" */
const sideInLine = ({ publisher, value, when, shown }: SideWords) =>
  `${publisher}, ${value}${when === null ? "" : /^\d/.test(when) ? ` for ${when}` : `, ${when}`}${shown ? ", the figure Civica shows" : ""}`;

function DisputeSubRow({
  dispute,
  words,
  expanded,
  auditState,
  onToggle,
  onRetry,
}: {
  dispute: PublicDisputeRow;
  words: DisputeWords;
  expanded: boolean;
  auditState: AuditCacheEntry | undefined;
  onToggle: () => void;
  onRetry: () => void;
}) {
  const auditId = `audit-${dispute.id}`;
  const limit = limitWords(dispute);
  return (
    <div className="dispute__pair">
      <DefinitionRows
        rows={[
          {
            term: "The two records now",
            value: (
              <>
                {sideInLine(words.a)}
                <br />
                {sideInLine(words.b)}
              </>
            ),
            note: limit ? `The gap is ${limit} set for this fact.` : undefined,
          },
          {
            term: "When it was raised",
            value: words.raised ?? KINDS[dispute.disputeKind] ?? KINDS.other,
            note: [formatDate(dispute.createdAt), words.raised ? (KINDS[dispute.disputeKind] ?? KINDS.other) : null, FACT_GROUPS[dispute.factGroup]].filter(Boolean).join(". "),
          },
          ...(dispute.statusBucket === "open"
            ? [{ term: "Outcome", value: "Open. A reviewer has not decided yet." }]
            : [{ term: "Outcome", value: outcomeWords(dispute.status, words), note: dispute.resolvedAt ? formatDate(dispute.resolvedAt) : undefined }]),
          ...(dispute.reviewerNotes ? [{ term: "Reviewer’s note", value: dispute.reviewerNotes }] : []),
          ...(dispute.submitterName ? [{ term: "Submitted by", value: dispute.submitterName }] : []),
        ]}
      />
      <Button variant="quiet" size="sm" aria-expanded={expanded} aria-controls={auditId} onClick={onToggle}>
        {expanded ? "Hide audit history" : "Show audit history"}
      </Button>
      <div id={auditId}>
        {!expanded ? null : auditState === "loading" || auditState === undefined ? (
          <Skeleton label="Loading audit history" />
        ) : auditState === "error" ? (
          <Notice tone="warning" live="alert" title="Could not load audit history.">
            <p>Check your connection and try again.</p>
            <Button variant="secondary" size="sm" onClick={onRetry}>
              Retry
            </Button>
          </Notice>
        ) : auditState.length === 0 ? (
          <EmptyState title="No audit entries on this dispute.">
            <p>The audit log starts on May 5, 2026. Earlier reviewer decisions are in the outcome above.</p>
          </EmptyState>
        ) : (
          <DataTable
            caption="Audit history"
            narrow="stack"
            rows={auditState}
            rowKey={(row) => row.id}
            columns={[
              { id: "when", label: "When", cell: (row) => formatDateTime(row.createdAt) },
              { id: "who", label: "Who", cell: (row) => (row.isSystemActor ? "Automatic check" : row.actorLabel) },
              { id: "action", label: "Action", cell: (row) => actionWords(row.action) },
              { id: "change", label: "Change", cell: (row) => changeWords(row.beforeStatus, row.afterStatus, words) },
              { id: "notes", label: "Notes", cell: (row) => noteWords(row.notes) },
            ]}
          />
        )}
      </div>
    </div>
  );
}
