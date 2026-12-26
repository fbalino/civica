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
// nightly rebuild) and is then served from the page cache.
export async function generateStaticParams(): Promise<{ series: string }[]> {
  return [];
}

type Props = { params: Promise<{ series: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const series = governanceChangeSeries((await params).series);
  if (!series) return { title: "Measure not found" };
  return {
    title: `${series.shortLabel}: change over time`,
    description: `How each country’s ${series.label} figure changed between two years.`,
    alternates: { canonical: absoluteUrl(governanceChangePath(series)) },
  };
}

export default async function SeriesGovernanceChangePage({ params }: Props) {
  const series = governanceChangeSeries((await params).series);
  if (!series) notFound();
  return <GovernanceChangePage series={series} />;
}
