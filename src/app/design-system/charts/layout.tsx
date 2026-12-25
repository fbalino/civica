import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Chart kit",
  description: "Working reference for the chart forms Civica Atlas uses, drawn from a fixed excerpt of public data.",
  robots: { index: false, follow: true },
};

export default function ChartGalleryLayout({ children }: { children: ReactNode }) {
  return children;
}
