import assert from "node:assert/strict";
import test from "node:test";

import {
  accentForOffice,
  BRANCH_LABELS,
  buildOtherOfficeBranches,
  OFFICE_RANK,
} from "@/lib/factbook/leader-branches";

test("CD-04: central_bank and official offices are ranked, labeled, tokenized, and included in branches", () => {
  assert.equal(OFFICE_RANK.central_bank, 6);
  assert.equal(OFFICE_RANK.official, 7);
  assert.equal(BRANCH_LABELS.central_bank, "Central bank");
  assert.equal(BRANCH_LABELS.official, "Senior officials");
  assert.equal(accentForOffice("central_bank"), "var(--gov-mon)");
  assert.equal(accentForOffice("official"), "var(--color-text-muted)");

  const branches = buildOtherOfficeBranches([
    {
      personName: "Ada Lovelace",
      isCurrent: true,
      media: {
        photoUrl: null,
        dateOfBirth: null,
        photoLicense: null,
        photoCredit: null,
      },
      stints: [
        {
          officeName: "Governor, Central Bank",
          officeType: "central_bank",
          partyName: null,
          partyColor: null,
          startDate: null,
          endDate: null,
          isCurrent: true,
        },
      ],
    },
    {
      personName: "Alan Turing",
      isCurrent: true,
      media: {
        photoUrl: null,
        dateOfBirth: null,
        photoLicense: null,
        photoCredit: null,
      },
      stints: [
        {
          officeName: "Chief Scientific Adviser",
          officeType: "official",
          partyName: null,
          partyColor: null,
          startDate: null,
          endDate: null,
          isCurrent: true,
        },
      ],
    },
  ]);

  assert.deepEqual(
    branches.map((b) => ({ type: b.type, label: b.label, names: b.rows.map((r) => r.name) })),
    [
      { type: "central_bank", label: "Central bank", names: ["Ada Lovelace"] },
      { type: "official", label: "Senior officials", names: ["Alan Turing"] },
    ],
  );
});
