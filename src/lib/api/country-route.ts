import { getJurisdictionBySlug } from "@/lib/db/queries-jurisdictions";
import { enforceRequestRateLimit } from "@/lib/api/rate-limit-request";
import {
  getRequestRateLimitPolicy,
  type DurableRateLimitPolicyId,
} from "@/lib/api/rate-limit-runtime-policy";
import { parsePathContract } from "@/lib/api/request-contract";
import { apiProblem, withSafeJsonErrors } from "@/lib/api/problem-response";

export type ResolvedJurisdiction = NonNullable<
  Awaited<ReturnType<typeof getJurisdictionBySlug>>
>;

/**
 * Shared boundary for `/api/countries/[slug]/*` GET routes: wraps safe JSON
 * errors, enforces the durable rate limit, parses `jurisdiction-slug-params/v1`,
 * and optionally resolves the jurisdiction (returning 404 when absent).
 */
export function withCountryApiRoute(
  operation: string,
  req: Request,
  params: Promise<{ slug: string }>,
  handler: (ctx: {
    slug: string;
    jurisdiction: ResolvedJurisdiction;
  }) => Promise<Response>,
  options?: { policyId?: DurableRateLimitPolicyId; resolveJurisdiction?: true },
): Promise<Response>;
export function withCountryApiRoute(
  operation: string,
  req: Request,
  params: Promise<{ slug: string }>,
  handler: (ctx: { slug: string }) => Promise<Response>,
  options: { policyId?: DurableRateLimitPolicyId; resolveJurisdiction: false },
): Promise<Response>;
export function withCountryApiRoute(
  operation: string,
  req: Request,
  params: Promise<{ slug: string }>,
  handler: (ctx: {
    slug: string;
    jurisdiction: ResolvedJurisdiction;
  }) => Promise<Response>,
  options?: {
    policyId?: DurableRateLimitPolicyId;
    resolveJurisdiction?: boolean;
  },
): Promise<Response> {
  const policyId = options?.policyId ?? "public-dynamic-read";
  const resolveJurisdiction = options?.resolveJurisdiction ?? true;
  return withSafeJsonErrors(operation, async () => {
    const limited = await enforceRequestRateLimit(
      req,
      getRequestRateLimitPolicy(policyId),
    );
    if (limited) return limited;

    const path = await parsePathContract(params, "jurisdiction-slug-params/v1");
    if (!path.ok) return path.response;
    const { slug } = path.data;

    if (!resolveJurisdiction) {
      return (handler as (ctx: { slug: string }) => Promise<Response>)({
        slug,
      });
    }

    const jurisdiction = await getJurisdictionBySlug(slug);
    if (!jurisdiction) return apiProblem("NOT_FOUND");
    return handler({ slug, jurisdiction });
  });
}
