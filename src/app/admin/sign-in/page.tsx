import { safeInternalPathOr } from "@/lib/admin/safe-redirect";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { getAdminSession } from "@/lib/admin/session";
import { isGoogleSignInConfigured } from "@/lib/admin/google-oauth";
import { Button } from "@/components/editorial/Button";
import { Notice } from "@/components/editorial/Notice";
import { TextField } from "@/components/editorial/Field";
import "@/app/styles/routes/forms.css";

export const revalidate = 0;

export const metadata: Metadata = {
  title: "Admin sign-in",
  robots: { index: false, follow: false },
};

interface PageProps {
  searchParams: Promise<{ error?: string; redirect?: string }>;
}

/**
 * Admin sign-in.
 *
 * The form POSTs a
 * username + password to /api/admin/session, which constant-time-verifies the
 * username against ADMIN_USERNAME and the password against the salted scrypt
 * hash in ADMIN_PASSWORD_HASH, then sets the HttpOnly session cookie. On a bad
 * credential that route redirects back here with ?error=1, surfaced via the
 * danger Notice.
 *
 * When Google sign-in is configured (GOOGLE_CLIENT_ID/SECRET +
 * ADMIN_GOOGLE_EMAIL all set), a second "Sign in with Google" option appears
 * below the form. It's an alternate door into the SAME single-owner admin
 * session, not a new account type — see src/lib/admin/google-oauth.ts.
 *
 * This page sits OUTSIDE the (admin) route group so it doesn't inherit the
 * admin shell (or its session redirect).
 */
export default async function AdminSignInPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const redirectAfter = safeInternalPathOr(
    params.redirect,
    "/admin/pulse-review",
  );
  const session = await getAdminSession();
  if (session) redirect(redirectAfter);

  const error = params.error === "1";
  const googleError = params.error === "google";
  const googleConfigured = isGoogleSignInConfigured();

  return (
    <>
      <PageHeader
        title="Sign in"
        description="Operator access to the review queues: Pulse events, data disputes, corrections, applications, and messages."
      />
      <div className="editorial-page form-page">
        <section className="form-page__main" aria-label="Your credentials">
        {/* EXP-034: tabIndex + autoFocus move focus to the error banner on
            load — this is a server-rendered POST-and-reload form, so the
            native `autofocus` HTML attribute (not JS) is what actually moves
            focus, giving keyboard/AT users an immediate landing point on the
            problem instead of leaving focus stranded at the top of the
            document. */}
        {error ? (
          <div role="alert" id="signin-error" tabIndex={-1} autoFocus>
            <Notice tone="danger">
              That username or password did not match. Check your credentials
              and try again.
            </Notice>
          </div>
        ) : null}

        {googleError ? (
          <div role="alert" id="signin-google-error" tabIndex={-1} autoFocus>
            <Notice tone="danger">
              That Google account isn&rsquo;t authorized for admin access.
            </Notice>
          </div>
        ) : null}

        <form
          action="/api/admin/session"
          method="post"
          className="form"
        >
          <input type="hidden" name="redirect" value={redirectAfter} />

          <TextField label="Username"
              id="username"
              type="text"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "signin-error" : undefined}
            />

          <TextField label="Password"
              id="password"
              type="password"
              name="password"
              autoComplete="current-password"
              required
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "signin-error" : undefined}
            />

          <Button type="submit" arrow>
            Sign in
          </Button>
        </form>

        {googleConfigured ? (
          <p className="form-page__alternative">
          <Button
              href={`/api/admin/google/start?redirect=${encodeURIComponent(redirectAfter)}`}
              variant="secondary"
            aria-describedby={googleError ? "signin-google-error" : undefined}
            >
              Sign in with Google
            </Button>
          </p>
        ) : null}
        </section>
      </div>
    </>
  );
}
