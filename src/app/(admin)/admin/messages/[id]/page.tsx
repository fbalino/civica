/**
 * Contact-message detail — read-only view + triage.
 *
 * Shows the full submission (sender, subject, message body, metadata) and the
 * status-transition and deletion controls. Each action POSTs to
 * `/api/admin/messages/[id]` (auth: admin session cookie). Page auth gating
 * happens in `(admin)/layout.tsx`.
 *
 * The message body itself is never edited. Permanent deletion supports the
 * privacy-request and minimization path.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { contactSubmissions } from "@/lib/db/schema";
import { formatPublicDate } from "@/lib/i18n/presentation";
import { Button } from "@/components/editorial/Button";
import { Tag, type TagTone } from "@/components/editorial/Tag";
import { DefinitionRows } from "@/components/editorial/DefinitionRows";

export const metadata: Metadata = {
  title: "Message detail — Civica admin",
  robots: { index: false, follow: false },
};

const STATUSES = ["new", "read", "archived"] as const;
type Status = (typeof STATUSES)[number];

const STATUS_LABELS: Record<Status, string> = {
  new: "New",
  read: "Read",
  archived: "Archived",
};

const STATUS_VARIANT: Record<Status, TagTone> = {
  new: "none",
  read: "success",
  archived: "none",
};

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function MessageDetailPage({ params }: PageProps) {
  const { id } = await params;
  const rows = await db
    .select()
    .from(contactSubmissions)
    .where(eq(contactSubmissions.id, id))
    .limit(1);
  const msg = rows[0];
  if (!msg) notFound();

  const msgStatus = (STATUSES as readonly string[]).includes(msg.status)
    ? (msg.status as Status)
    : "new";
  const redirectTo = `/admin/messages/${msg.id}`;
  const mailtoHref = `mailto:${msg.email}?subject=${encodeURIComponent(
    `Re: ${msg.subject}`
  )}`;

  return (
    <>
      <Link href="/admin/messages" className="admin-back-link">
        ← All messages
      </Link>

      <header className="admin-page-head">
        <h1 className="admin-title">{msg.subject}</h1>
        <p className="admin-subtitle">
          From {msg.name} · <a href={mailtoHref}>{msg.email}</a>
        </p>
        <p className="admin-meta">
          <Tag tone={STATUS_VARIANT[msgStatus]}>
            {STATUS_LABELS[msgStatus]}
          </Tag>
          <span className="admin-meta-sep">·</span>
          <span>Received {formatPublicDate(msg.createdAt, "dateTime")}</span>
        </p>
      </header>

      <section className="admin-section">
        <h2 className="admin-section-title">Sender</h2>
        <div className="admin-card">
          <DefinitionRows
            rows={[
              { term: "Name", value: msg.name },
              { term: "Email", value: <><a href={mailtoHref}>{msg.email}</a></> },
              { term: "Subject", value: msg.subject },
            ]}
          />
        </div>
      </section>

      <section className="admin-section">
        <h2 className="admin-section-title">Message</h2>
        <div className="admin-card">
          <p className="admin-prose">{msg.message}</p>
        </div>
      </section>

      <section className="admin-section">
        <h2 className="admin-section-title">Set status</h2>
        <p className="admin-section-intro">
          Mark this message read or archived. The current status is disabled.
          The message itself is never edited.
        </p>
        <div className="admin-actions">
          {STATUSES.map((s) => (
            <form
              key={s}
              method="post"
              action={`/api/admin/messages/${msg.id}`}
              className="admin-action-form"
            >
              <input type="hidden" name="status" value={s} />
              <input type="hidden" name="redirect" value={redirectTo} />
              <Button
                type="submit"
                variant={s === "archived" ? "secondary" : "quiet"}
                size="sm"
                disabled={msgStatus === s}
                aria-current={msgStatus === s ? "true" : undefined}
              >
                Mark {STATUS_LABELS[s].toLowerCase()}
              </Button>
            </form>
          ))}
          <Button href={mailtoHref} size="sm">
            Reply by email
          </Button>
        </div>
      </section>

      <section className="admin-section">
        <h2 className="admin-section-title">Delete message</h2>
        <p className="admin-section-intro">
          Permanently delete the message after its purpose and any related
          complaint or security need are resolved. This cannot be undone.
        </p>
        <form
          method="post"
          action={`/api/admin/messages/${msg.id}`}
          className="admin-action-form"
        >
          <input type="hidden" name="intent" value="delete" />
          <label>
            <input type="checkbox" name="confirm" value="delete" required />{" "}
            I understand this permanently deletes the message.
          </label>
          <Button type="submit" variant="secondary" size="sm">
            Delete permanently
          </Button>
        </form>
      </section>
    </>
  );
}
