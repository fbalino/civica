import { cookies, draftMode } from "next/headers";

const DRAFT_MODE_COOKIE = "__prerender_bypass";

/**
 * The secret that lets a request regenerate one cached page in place
 * (`page-refresh.ts`). Next.js creates it at build time and gives App Router
 * code no direct accessor; the Draft Mode cookie carries the same value, on
 * Vercel as well (its `bypassToken`). The Pages Router's `res.revalidate()`
 * would supply it, but adding a `pages` directory makes every navigation hook
 * in the app return a nullable type.
 *
 * Call only inside a route handler, and never log or return the value.
 */
export async function readPageRegenerationToken(): Promise<string> {
  const draft = await draftMode();
  draft.enable();
  const token = (await cookies()).get(DRAFT_MODE_COOKIE)?.value;
  // The caller must not leave with a cookie that bypasses the page cache.
  draft.disable();
  if (!token) throw new Error("Next.js issued no page regeneration token");
  return token;
}
