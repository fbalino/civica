import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";

import { isAtlasCorrectionSchemaReady } from "@/lib/corrections/schema-readiness";
import { db } from "@/lib/db";
import {
  atlasEntityChangeHistory,
  correctionLog,
} from "@/lib/db/schema";
import { formatPublicDate } from "@/lib/i18n/presentation";
import { Button } from "@/components/editorial/Button";
import { Tag } from "@/components/editorial/Tag";
import { Select, TextArea } from "@/components/editorial/Field";
import "@/app/styles/routes/corrections.css";
import { DefinitionRows } from "@/components/editorial/DefinitionRows";

export const metadata: Metadata = {
  title: "Atlas correction detail — Civica admin",
  robots: { index: false, follow: false },
};

const STATUSES = [
  "open",
  "in_review",
  "resolved_corrected",
  "resolved_no_change",
  "rejected",
] as const;

export default async function AtlasCorrectionDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!(await isAtlasCorrectionSchemaReady())) notFound();
  const { id } = await params;
  const [rows, linkedChanges] = await Promise.all([
    db
      .select()
      .from(correctionLog)
      .where(eq(correctionLog.id, id))
      .limit(1),
    db
      .select({
        id: atlasEntityChangeHistory.id,
        entityType: atlasEntityChangeHistory.entityType,
        releaseId: atlasEntityChangeHistory.releaseId,
        changeKind: atlasEntityChangeHistory.changeKind,
        recordedAt: atlasEntityChangeHistory.recordedAt,
      })
      .from(atlasEntityChangeHistory)
      .where(eq(atlasEntityChangeHistory.correctionLogId, id)),
  ]);
  const report = rows[0];
  if (!report || report.category !== "atlas_data_error") notFound();
  const redirect = `/admin/corrections/${report.id}`;

  return (
    <>
      <Link href="/admin/corrections" className="admin-back-link">
        ← All Atlas corrections
      </Link>

      <header className="admin-page-head">
        <h1 className="admin-title">{report.acknowledgmentCode}</h1>
        <p className="admin-subtitle">
          {report.entityType} · {report.entityId} · {report.fieldPath}
        </p>
        <p className="admin-meta">
          <Tag>{report.status}</Tag>
          <span className="admin-meta-sep">·</span>
          <span>
            Received{" "}
            {formatPublicDate(report.submittedAt, "dateTime")}
          </span>
        </p>
      </header>

      <section className="admin-section">
        <h2 className="admin-section-title">Exact report coordinates</h2>
        <div className="admin-card">
          <DefinitionRows
            rows={[
              { term: "Entity", value: <>{report.entityType} · {report.entityId}</> },
              { term: "Field", value: report.fieldPath },
              { term: "Affected release", value: report.affectedReleaseId },
              { term: "Displayed source", value: report.reportedSourceId },
              { term: "Source URL", value: <>{report.reportedSourceUrl ? (
                <a href={report.reportedSourceUrl}>
                  {report.reportedSourceUrl}
                </a>
              ) : (
                "—"
              )}</> },
              { term: "Published value", value: report.publishedValue },
              { term: "Proposed value", value: report.proposedValue ?? "Not supplied" },
              { term: "Supporting evidence", value: <>{report.evidenceUrl ? (
                <a href={report.evidenceUrl}>{report.evidenceUrl}</a>
              ) : (
                "Not supplied"
              )}</> },
            ]}
          />
        </div>
      </section>

      <section className="admin-section">
        <h2 className="admin-section-title">Report and submitter</h2>
        <div className="admin-card">
          <p className="admin-prose">{report.description}</p>
          <DefinitionRows
            rows={[
              { term: "Name", value: report.submitterName ?? "Not supplied" },
              { term: "Email", value: report.submitterEmail ?? "Not supplied" },
              { term: "Affiliation", value: report.submitterAffiliation ?? "Not supplied" },
              { term: "Public log", value: report.isPublic ? "Included" : "Withheld by request" },
              { term: "Notice", value: report.noticeVersion },
            ]}
          />
        </div>
      </section>

      <section className="admin-section">
        <h2 className="admin-section-title">Linked correction history</h2>
        <div className="admin-card">
          {linkedChanges.length ? (
            <ul>
              {linkedChanges.map((change) => (
                <li key={change.id}>
                  {change.changeKind} · {change.entityType} ·{" "}
                  {change.releaseId} ·{" "}
                  {formatPublicDate(change.recordedAt, "short")}
                </li>
              ))}
            </ul>
          ) : (
            <p className="admin-prose">
              No ATL-020 change event is linked. The report cannot be marked
              corrected until a versioned writer records one.
            </p>
          )}
        </div>
      </section>

      <section className="admin-section">
        <h2 className="admin-section-title">Triage</h2>
        <form
          method="post"
          action={`/api/admin/corrections/${report.id}`}
          className="admin-card"
        >
          <input type="hidden" name="redirect" value={redirect} />
          <Select label="Status"
              id="correction-status"
              name="status"
              defaultValue={report.status}
            >
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status.replaceAll("_", " ")}
                </option>
              ))}
            </Select>
          <TextArea label="Public disposition"
              id="correction-disposition"
              name="disposition"
              rows={5}
              defaultValue={report.disposition ?? ""}
            />
          <TextArea label="Internal notes"
              id="correction-notes"
              name="internalNotes"
              rows={5}
              defaultValue={report.internalNotes ?? ""}
            />
          <label className="corr-privacy-label">
            <input
              type="checkbox"
              name="redactSubmitter"
              value="1"
              className="corr-checkbox"
            />
            <span>
              Redact optional name, email, and affiliation after a privacy
              request while retaining the evidence report.
            </span>
          </label>
          <Button type="submit" size="sm">
            Record triage
          </Button>
        </form>
      </section>
    </>
  );
}
