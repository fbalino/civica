import type { Metadata } from "next";

import { GovernanceChangePage } from "@/components/governance-change/GovernanceChangePage";
import { DEFAULT_GOVERNANCE_CHANGE_SERIES } from "@/lib/governance-change/series";

// Served from the page cache; operations.refresh-pages rebuilds it nightly
// (APR-D179). The browser applies a `?start=&end=&view=` window.
export const revalidate = 2592000;

export const metadata: Metadata = {
  title: "Governance Change Explorer",
  description:
    "Compare declared source-native governance indicator changes across exact time windows, with endpoint sensitivity and honest no-ranking states.",
  alternates: {
    canonical: "https://civicaatlas.org/governance-change",
  },
};

export default function DefaultGovernanceChangePage() {
  return <GovernanceChangePage series={DEFAULT_GOVERNANCE_CHANGE_SERIES} />;
}
