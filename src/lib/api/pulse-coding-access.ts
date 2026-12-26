import { guardAdminMutationRequest } from "@/lib/api/admin-mutation-request-guard";
import { apiProblem } from "@/lib/api/problem-response";
import type { PulseCodingParticipantSession, PulseCodingSession } from "@/lib/pulse/v2/coding-session";

/**
 * Who may change something in the coding workspace: a participant, in the role
 * the action needs, from a page of this site. Nobody signed in is told so first;
 * a request another site started is refused whoever it carries.
 */
export function codingParticipantFor(
  session: PulseCodingSession | null,
  request: Request,
  role?: PulseCodingParticipantSession["role"],
): { ok: true; session: PulseCodingParticipantSession } | { ok: false; response: Response } {
  if (!session || session.kind !== "participant" || (role && session.role !== role)) {
    return { ok: false, response: apiProblem("UNAUTHORIZED") };
  }
  const guard = guardAdminMutationRequest(request);
  return guard.ok ? { ok: true, session } : { ok: false, response: guard.response };
}
