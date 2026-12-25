import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/editorial/Button";
import { Notice } from "@/components/editorial/Notice";
import { TextField } from "@/components/editorial/Field";
import "@/app/styles/routes/forms.css";

export const revalidate = 0;

export const metadata: Metadata = {
  title: "Independent coding sign in — Civica",
  robots: { index: false, follow: false },
};

interface PageProps {
  searchParams: Promise<{ error?: string }>;
}

export default async function PulseCodingSignInPage({ searchParams }: PageProps) {
  const { error } = await searchParams;
  return (
    // Not a <main>: the root layout already provides the page's single main
    // landmark (src/app/layout.tsx), so this sign-in page is a <div> — same
    // pattern as the owner sign-in page (src/app/admin/sign-in/page.tsx).
    <>
      <PageHeader
        title="Independent coding"
        description={
          <>
            Enter the private access code issued for your pseudonymous coder or
            adjudicator role. This workspace never exposes production labels,
            model votes, owner decisions, or another coder&apos;s submission.
          </>
        }
      />
      <div className="editorial-page form-page">
        <section className="form-page__main" aria-label="Your credentials">
        {/* EXP-034: tabIndex + autoFocus move focus to the error banner on
            load (server-rendered POST-and-reload form, so the native
            `autofocus` HTML attribute does the work, not JS) — same pattern
            as src/app/admin/sign-in/page.tsx. */}
        {error ? (
          <div role="alert" id="coding-signin-error" tabIndex={-1} autoFocus>
            <Notice tone="danger">
              The access code is invalid, expired, or revoked.
            </Notice>
          </div>
        ) : null}
        <form action="/api/pulse-coding/session" method="post" className="form">
          <TextField label="Access code"
              id="access-code"
              name="accessCode"
              type="password"
              autoComplete="one-time-code"
              required
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "coding-signin-error" : undefined}
            />
          <Button type="submit" arrow>
            Enter workspace
          </Button>
        </form>
        <p>
          Site administrators can use the separate <Link href="/admin/sign-in">owner sign-in</Link>.
        </p>
        </section>
      </div>
    </>
  );
}
