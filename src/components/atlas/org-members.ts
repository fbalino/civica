import { comparePublicLabels } from "@/lib/i18n/presentation";
import { capital } from "@/lib/text/case";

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

/** What the list draws of a member. Two hundred of them cross to the browser, so nothing else goes with them. */
export interface ListedMember extends Pick<OrgMember, "name" | "slug" | "region"> {
  /** Left out where the record says no more than that it is a member. */
  note?: string;
}

export function listedMember(member: OrgMember): ListedMember {
  const { name, slug, region } = member;
  const note = membershipNote(member);
  return { name, slug, region, ...(note ? { note } : {}) };
}

export const NO_REGION = "Region not on record";

/** Current members by region, the largest region first. */
export function membersByRegion<Member extends Pick<OrgMember, "region">>(members: readonly Member[]): [region: string, members: Member[]][] {
  return [...Map.groupBy(members, ({ region }) => region)].sort(([a, x], [b, y]) => y.length - x.length || comparePublicLabels(a, b));
}

/** "Founding member, since 1945". "Observer". Empty when the record has neither. */
export function membershipNote({ joinYear, role, status, endYear }: Pick<OrgMember, "joinYear" | "role" | "status" | "endYear">): string {
  const years = status === "withdrawn" ? `${joinYear ?? "Start not on record"}–${endYear ?? "end not on record"}` : joinYear ? `since ${joinYear}` : "";
  const words = role === "founding" ? "Founding member" : role === "permanent" ? "Permanent member" : role === "observer" ? "Observer" : "";
  const note = [status === "withdrawn" ? "Withdrawn" : words, years].filter(Boolean).join(", ");
  return capital(note);
}
