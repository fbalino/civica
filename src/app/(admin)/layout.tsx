import { redirect } from "next/navigation";
import Link from "next/link";
import { getAdminSession } from "@/lib/admin/session";
import { getAdminCounts } from "@/lib/admin/counts";
import { Button } from "@/components/editorial/Button";
import { AdminNav } from "./AdminNav";
import "@/app/styles/routes/admin.css";

export const revalidate = 0;

/**
 * Admin shell.
 *
 * One frame for every `(admin)/*` route: a bar, the queues with what waits in
 * each, and the work. The layout is a server component — it runs the session gate and fetches the nav
 * counts; the nav itself is a thin client component (active-link highlighting).
 *
 * Auth is unchanged: if there's no valid admin session the layout redirects to
 * /admin/sign-in (which lives OUTSIDE this route group, so it never triggers
 * this redirect on itself). The session semantics live in
 * `src/lib/admin/session.ts` and are deliberately untouched.
 *
 * All styling is in `.admin-*` classes (admin.css); this file composes them.
 */
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getAdminSession();
  if (!session) redirect("/admin/sign-in");

  const counts = await getAdminCounts();

  return (
    <div className="admin-shell">
      <div className="admin-masthead">
        <Link href="/admin/pulse-review">Civica admin</Link>

        <div className="admin-masthead-right">
          <span>Signed in as {session.reviewerId}</span>
          <form action="/api/admin/sign-out" method="post">
            <Button type="submit" variant="secondary" size="sm">
              Sign out
            </Button>
          </form>
        </div>
      </div>

      <div className="admin-shell-grid">
        <AdminNav counts={counts} />
        <div className="admin-content">{children}</div>
      </div>
    </div>
  );
}
