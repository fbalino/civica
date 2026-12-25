import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { bills, governmentBodies } from "@/lib/db/schema";
import { getBillsForJurisdiction } from "@/lib/db/queries-bills";
import { EventSteps } from "@/components/charts/time";
import { SourceDot, SourceDotLegend } from "@/components/SourceDot";
import { Button } from "@/components/editorial/Button";
import { Disclosure } from "@/components/editorial/Disclosure";
import { FigureSection } from "@/components/editorial/FigureSection";
import { summaryIsOf } from "@/lib/bills/summary-key";
import { billsFinding } from "@/lib/country/data-findings";
import { formatPublicDate, formatPublicNumber } from "@/lib/i18n/presentation";
import {
  BILLS_SOURCE_LABELS,
  BILLS_STAGE_LABELS,
  billsCoverageMessage,
  billsSupportedCoverageNote,
  isBillsSupportedSlug,
} from "@/lib/bills/coverage";
import { FactbookBillAskButton } from "./FactbookBillAskButton";
import { rethrowDatabaseFailure } from "@/lib/platform/cached-render";
import { EmptyState, Notice } from "@/components/editorial/Notice";

/**
 * The latest bills on record for the six countries whose parliaments Civica
 * follows, each with where it stands. A country outside that set, a set with
 * no rows and a failed read say three different things, and none of them is
 * "no legislation is being considered".
 *
 * Every bill names its parliament, whose record carries a SourceDot with this
 * country's latest bill from it. "Ask Civica" sends a question to the page's
 * assistant.
 */

const SOURCE_TAG = BILLS_SOURCE_LABELS;

const STAGE_LABELS = BILLS_STAGE_LABELS;

/** Bills on show before the reader asks for the rest. */
const OPEN = 3;
/** The last of the stages: the bill has become law. */
const ENACTED = STAGE_LABELS.length - 1;

export interface FactbookBillsProps {
  countrySlug: string;
  countryName: string;
  /** A route-level prefetch preserves an outage separately from no bill rows. */
  initialResult?: Awaited<ReturnType<typeof getBillsForJurisdiction>> | null;
}

export async function FactbookBills({
  countrySlug,
  countryName,
  initialResult,
}: FactbookBillsProps) {
  if (!isBillsSupportedSlug(countrySlug)) {
    return (
      <EmptyState title={`Civica does not follow bills in ${countryName} yet.`}>
        <p>
          {billsCoverageMessage(countryName)} The{" "}
          <a href="/methodology/source-coverage#bills">source coverage report</a>{" "}
          says how complete each of them is.
        </p>
      </EmptyState>
    );
  }

  let result: Awaited<ReturnType<typeof getBillsForJurisdiction>>;
  if (initialResult === null) {
    return (
      <Notice tone="warning">
          Bill records are temporarily unavailable. Civica is not treating this
          as evidence that no legislation is being considered in {countryName}.
        </Notice>
    );
  }
  if (initialResult !== undefined) {
    result = initialResult;
  } else {
    try {
      result = await getBillsForJurisdiction(countrySlug, 20);
    } catch (error) {
      // A failed read aborts the cached render (PLT-033).
      rethrowDatabaseFailure(error);
      return (
        <Notice tone="warning">
            Bill records are temporarily unavailable. Civica is not treating
            this as evidence that no legislation is being considered in
            {" "}{countryName}.
          </Notice>
      );
    }
  }
  if (!result) {
    return (
      <Notice tone="warning">
          Bill records are temporarily unavailable. Civica could not resolve
          the country record for this source-backed module.
        </Notice>
    );
  }
  if (result.rows.length === 0) {
    return (
      <Notice tone="warning">
          {billsSupportedCoverageNote()} No tracked bill records are currently
          available for {countryName}. This may reflect a sync or source-
          availability gap; it is not a claim that no legislation is being
          considered. See the{" "}
          <a href="/methodology/source-coverage#bills">
            source coverage report
          </a>{" "}
          for per-jurisdiction freshness and field completeness.
        </Notice>
    );
  }

  // APR-D179: each source's date is this country's own latest bill record
  // from that source, not the source-wide sync time, so the cached page
  // changes only when this country's bills change.
  const sourceIds = Array.from(new Set(result.rows.map((b) => b.sourceId)));
  const sourceMap = new Map<string, string | null>();
  if (sourceIds.length > 0) {
    try {
      const rows = await db
        .select({
          id: bills.sourceId,
          latest: sql<Date | null>`max(${bills.updatedAt})`.mapWith(
            bills.updatedAt,
          ),
        })
        .from(bills)
        .where(
          and(
            eq(bills.jurisdictionId, result.jurisdiction.id),
            inArray(bills.sourceId, sourceIds),
          ),
        )
        .groupBy(bills.sourceId);
      for (const r of rows) {
        sourceMap.set(r.id, r.latest ? r.latest.toISOString() : null);
      }
    } catch (error) {
      // A failed read aborts the cached render (PLT-033).
      rethrowDatabaseFailure(error);
      /* best-effort */
    }
  }

  // Chamber — `bodyId` is a FK into `government_bodies`, populated by the
  // DE/FR/BR/CA sync adapters (not by US/UK; see the ATL-013 evidence doc
  // for why that half of the coverage set can't publish a chamber yet).
  // Best-effort: a lookup failure just omits the chip, never hides bills.
  const bodyIds = Array.from(
    new Set(
      result.rows.map((b) => b.bodyId).filter((id): id is string => !!id),
    ),
  );
  const bodyMap = new Map<
    string,
    { name: string; chamberType: string | null }
  >();
  if (bodyIds.length > 0) {
    try {
      const bodyRows = await db
        .select({
          id: governmentBodies.id,
          name: governmentBodies.name,
          chamberType: governmentBodies.chamberType,
        })
        .from(governmentBodies)
        .where(inArray(governmentBodies.id, bodyIds));
      for (const r of bodyRows) {
        bodyMap.set(r.id, { name: r.name, chamberType: r.chamberType });
      }
    } catch (error) {
      // A failed read aborts the cached render (PLT-033).
      rethrowDatabaseFailure(error);
      /* best-effort */
    }
  }

  // Pagination — this component always shows the latest `limit` (20) rows;
  // without a visible total, a reader can't tell a 20-bill jurisdiction
  // from a 4,000-bill jurisdiction truncated to 20. Best-effort count.
  let totalCount: number | null = null;
  try {
    const countRows = await db
      .select({ count: sql<number>`count(*)` })
      .from(bills)
      .where(eq(bills.jurisdictionId, result.jurisdiction.id));
    totalCount = countRows[0] ? Number(countRows[0].count) : null;
  } catch (error) {
    // A failed read aborts the cached render (PLT-033).
    rethrowDatabaseFailure(error);
    /* best-effort */
  }

  const legendScope = `bills-${countrySlug}`;

  type Bill = (typeof result.rows)[number];
  const row = (b: Bill) => {
    const title = b.longTitle ? `${b.title}: ${b.longTitle}` : b.title;
    const chamber = b.bodyId ? bodyMap.get(b.bodyId) : undefined;
    const publisher = SOURCE_TAG[b.sourceId] ?? b.sourceId;
    // "Bundestag" and "German Bundestag, lower house" are one house said twice.
    const house = !chamber ? publisher : chamber.name.includes(publisher) ? chamber.name : `${publisher}, ${chamber.name}${chamber.chamberType ? ` (${chamber.chamberType} house)` : ""}`;
    const votes = b.voteYes != null && b.voteNo != null ? { yes: b.voteYes, no: b.voteNo, abstained: b.voteAbstain ?? 0 } : null;
    return (
      <article key={b.id} className="bill">
        <div>
          <h4>{title}</h4>
          {b.summary && summaryIsOf(b) ? <p>{b.summary}</p> : null}
          <p className="bill__record">
            <span>{house} <SourceDot source={b.sourceId} retrievedAt={sourceMap.get(b.sourceId) ?? null} legendScope={legendScope} /></span>
            {b.introducedDate ? <span>Introduced {formatPublicDate(b.introducedDate, "short")}</span> : null}
            {b.lastActionDate ? <span>Last action {formatPublicDate(b.lastActionDate, "short")}</span> : null}
            {b.sponsorName ? <span>Sponsor: {b.sponsorName}</span> : null}
          </p>
        </div>
        <div>
          <EventSteps steps={STAGE_LABELS} current={b.stage} label={`Progress of ${b.title}`} />
          {b.rawStatus ? <p className="bill__record">In the parliament&rsquo;s own words: {b.rawStatus}</p> : null}
          {votes ? <p className="bill__record">Vote: {votes.yes} for, {votes.no} against, {votes.abstained} abstained</p> : null}
          <p className="bill__links">
            {b.url ? <Button href={b.url} variant="text" size="sm" target="_blank" rel="noopener noreferrer" aria-label={`Official text of ${b.title}`}>Official text</Button> : null}
            <FactbookBillAskButton title={title} countryName={countryName} />
          </p>
        </div>
      </article>
    );
  };

  return (
    <FigureSection
      wide
      title={billsFinding(result.rows.map(({ stage }) => stage), ENACTED)}
      notes={
        <>
          <p>
            The {result.rows.length} bills with the latest recorded action
            {totalCount != null && totalCount > result.rows.length ? `, of ${formatPublicNumber(totalCount)} on record` : ""}. Civica files every
            parliament&rsquo;s own status under the same five stages.
          </p>
          {result.rows.some((b) => b.summary && summaryIsOf(b)) ? <p>The sentence under a title was written by an AI model from the title alone. The official text decides.</p> : null}
          <p>
            The <a href="/methodology/source-coverage#bills">source coverage report</a> says how complete this record is, and which other parliaments Civica follows.
          </p>
        </>
      }
    >
      {/* Every bill's dot repeats its source's disclosure; describe each
          distinct disclosure once and let the dots reference it. */}
      <SourceDotLegend
        scope={legendScope}
        dots={result.rows.map((b) => ({
          source: b.sourceId,
          retrievedAt: sourceMap.get(b.sourceId) ?? null,
        }))}
      />
      <div>
        {result.rows.slice(0, OPEN).map(row)}
        {result.rows.length > OPEN ? (
          <Disclosure summary={`The ${result.rows.length - OPEN} bills before these`}>
            {result.rows.slice(OPEN).map(row)}
          </Disclosure>
        ) : null}
      </div>
    </FigureSection>
  );
}
