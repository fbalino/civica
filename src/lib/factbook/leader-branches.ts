import { postPlace } from "@/lib/country/post-order";
import { humanizeSectionLabel } from "@/lib/data/humanize-label";

export interface OfficeStint {
  officeName: string;
  officeType: string;
  partyName: string | null;
  partyColor: string | null;
  startDate: string | null;
  endDate: string | null;
  isCurrent: boolean;
}

export interface PersonMedia {
  photoUrl: string | null;
  dateOfBirth: string | null;
  photoLicense: string | null;
  photoCredit: string | null;
}

export interface PersonGroup {
  personName: string;
  isCurrent: boolean;
  stints: OfficeStint[];
  media: PersonMedia;
}

export const OFFICE_RANK: Record<string, number> = {
  head_of_state: postPlace("head_of_state"),
  head_of_government: postPlace("head_of_government"),
  deputy_head: 2,
  cabinet: 3,
  legislative_leader: 4,
  judicial_leader: 5,
  judicial: 5,
  central_bank: 6,
  official: 7,
};

/**
 * Branch accent hues, keyed to the canonical government-type and editorial tokens.
 */
export function accentForOffice(officeType: string): string {
  switch (officeType) {
    case "head_of_state":
    case "head_of_government":
    case "deputy_head":
    case "cabinet":
      return "var(--form-pres)";
    case "legislative_leader":
      return "var(--form-parl)";
    case "judicial":
    case "judicial_leader":
      return "var(--form-other)";
    case "central_bank":
      return "var(--form-mon)";
    case "official":
      return "var(--ink-3)";
    default:
      return "var(--ink-1)";
  }
}

export const BRANCH_LABELS: Record<string, string> = {
  deputy_head: "Deputy executive",
  cabinet: "Cabinet",
  legislative_leader: "Legislature",
  judicial_leader: "Judiciary",
  judicial: "Judiciary",
  central_bank: "Central bank",
  official: "Senior officials",
};

export const LEADER_BRANCH_ORDER = [
  "deputy_head",
  "cabinet",
  "legislative_leader",
  "judicial_leader",
  "judicial",
  "central_bank",
  "official",
] as const;

export function buildOtherOfficeBranches(groups: PersonGroup[]): {
  type: string;
  label: string;
  rows: { name: string; stint: OfficeStint; media: PersonMedia }[];
}[] {
  const otherWithName = groups
    .flatMap((g) =>
      g.stints
        .filter(
          (s) =>
            s.isCurrent &&
            s.officeType !== "head_of_state" &&
            s.officeType !== "head_of_government",
        )
        .map((s) => ({ name: g.personName, stint: s, media: g.media })),
    )
    .sort((a, b) => {
      const ra = OFFICE_RANK[a.stint.officeType] ?? 99;
      const rb = OFFICE_RANK[b.stint.officeType] ?? 99;
      if (ra !== rb) return ra - rb;
      return a.name.localeCompare(b.name);
    });

  const branches: {
    type: string;
    label: string;
    rows: { name: string; stint: OfficeStint; media: PersonMedia }[];
  }[] = [];
  for (const type of LEADER_BRANCH_ORDER) {
    const inType = otherWithName.filter((o) => o.stint.officeType === type);
    if (inType.length === 0) continue;
    const label = BRANCH_LABELS[type] ?? humanizeSectionLabel(type);
    // Merge judicial + judicial_leader under one "Judiciary" branch.
    const existing = branches.find((b) => b.label === label);
    if (existing) existing.rows.push(...inType);
    else branches.push({ type, label, rows: inType });
  }
  return branches;
}
