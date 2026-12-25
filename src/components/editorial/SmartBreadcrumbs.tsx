"use client";

import { usePathname } from "next/navigation";

import { Breadcrumbs } from "./Breadcrumbs";

const ROUTE_LABELS: Record<string, string> = {
  "api-docs": "API docs",
  approach: "How we approach data",
  backtest: "Backtest report",
  "civica-index": "Civica Index",
  factbook: "Factbook",
  methodology: "Methodology",
  "pca-appendix": "PCA appendix",
  "peer-grouping": "Peer grouping",
  pulse: "Pulse methodology",
  reconciliation: "Reconciliation",
  disputes: "Disputes",
};

function labelForSegment(segment: string): string {
  const knownLabel = ROUTE_LABELS[segment];
  if (knownLabel) return knownLabel;

  return segment
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/** Breadcrumbs derived from the URL, for pages whose path is their trail. */
export function SmartBreadcrumbs() {
  const pathname = usePathname();
  const segments = pathname.split("/").filter(Boolean);

  if (segments.length === 0) return null;

  return (
    <Breadcrumbs
      items={segments.map((segment, index) => ({
        label: labelForSegment(segment),
        href: index < segments.length - 1 ? `/${segments.slice(0, index + 1).join("/")}` : undefined,
      }))}
    />
  );
}
