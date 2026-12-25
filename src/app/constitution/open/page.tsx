import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";
import { constitutionReaderPath, parseCountrySlugs } from "@/lib/constitution/slugs";

export const metadata: Metadata = { robots: { index: false } };

/**
 * Resolves an earlier `/constitution?c=<country>&c=<peer>&topic=<key>` address
 * to the reader page of its first country. The redirect table sends every
 * `?c=` request here, because it cannot read a repeated parameter. A
 * `loading.tsx` above this page would turn the 308 into a streamed 200.
 */
export default async function OpenConstitutionPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { c, topic } = await searchParams;
  permanentRedirect(
    constitutionReaderPath(parseCountrySlugs(c), {
      topic: typeof topic === "string" ? topic : undefined,
    }),
  );
}
