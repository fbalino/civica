"use client";

import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { DEFAULT_MAX_SLUGS, parseCountrySlugs } from "@/lib/constitution/slugs";

/**
 * The compared constitutions named by the address: the country being read
 * (the path) first, then each indexed `?c=` peer. Call it under `<Suspense>`,
 * so the cached page still carries everything outside the comparison.
 */
export function useComparedCountries(
  primarySlug: string,
  indexedSlugs: readonly string[],
): string[] {
  const params = useSearchParams();
  return useMemo(
    () =>
      parseCountrySlugs(
        [
          primarySlug,
          ...params.getAll("c").filter((slug) => indexedSlugs.includes(slug)),
        ],
        DEFAULT_MAX_SLUGS,
      ),
    [params, primarySlug, indexedSlugs],
  );
}
