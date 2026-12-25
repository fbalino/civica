import { comparePublicLabels } from "@/lib/i18n/presentation";

/*
 * What a list of members needs in the browser. The rosters and the directory
 * of places they are made from stay on the server, in `organizations.ts`.
 */

export interface OrgMember {
  /** Lower-case ISO alpha-3. */
  id: string;
  name: string;
  slug: string;
  region: string;
  joinYear: number | null;
  role: string | null;
  /** "withdrawn": the membership has formally ended. */
  status: "current" | "withdrawn";
  endYear: number | null;
}

export const NO_REGION = "Region not on record";

/** Current members by region, the largest region first. */
export function membersByRegion(members: readonly OrgMember[]): [region: string, members: OrgMember[]][] {
  return [...Map.groupBy(members, ({ region }) => region)].sort(([a, x], [b, y]) => y.length - x.length || comparePublicLabels(a, b));
}

/** "Founding member, since 1945". "Observer". Empty when the record has neither. */
export function membershipNote({ joinYear, role, status, endYear }: Pick<OrgMember, "joinYear" | "role" | "status" | "endYear">): string {
  const years = status === "withdrawn" ? `${joinYear ?? "Start not on record"}–${endYear ?? "end not on record"}` : joinYear ? `since ${joinYear}` : "";
  const words = role === "founding" ? "Founding member" : role === "permanent" ? "Permanent member" : role === "observer" ? "Observer" : "";
  const note = [status === "withdrawn" ? "Withdrawn" : words, years].filter(Boolean).join(", ");
  return note.charAt(0).toUpperCase() + note.slice(1);
}
