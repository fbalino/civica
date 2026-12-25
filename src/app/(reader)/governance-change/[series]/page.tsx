import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { GovernanceChangePage } from "@/components/governance-change/GovernanceChangePage";
import {
  governanceChangePath,
  governanceChangeSeries,
} from "@/lib/governance-change/series";
import { absoluteUrl } from "@/lib/site";

// Served from the page cache; operations.refresh-pages rebuilds it nightly
// (APR-D179). The browser applies a `?start=&end=&view=` window.
export const revalidate = 2592000;

// No paths render at build time. Each one renders on its first visit (or the
// nightly warm-up) and is then served from the page cache.
export async function generateStaticParams(): Promise<{ series: string }[]> {
  return [];
}

type Props = { params: Promise<{ series: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const series = governanceChangeSeries((await params).series);
  if (!series) return { title: "Series Not Found" };
  return {
    title: `Governance Change — ${series.shortLabel}`,
    description: `Compare source-native changes in the ${series.label} across exact time windows, with endpoint sensitivity and honest no-ranking states.`,
    alternates: { canonical: absoluteUrl(governanceChangePath(series)) },
  };
}

export default async function SeriesGovernanceChangePage({ params }: Props) {
  const series = governanceChangeSeries((await params).series);
  if (!series) notFound();
  return <GovernanceChangePage series={series} />;
}
