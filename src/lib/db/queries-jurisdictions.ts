import { cache } from "react";
import { asc, desc, eq, inArray, sql } from "drizzle-orm";
import {
  buildJurisdictionStatusPresentation,
  jurisdictionStatusLabel,
} from "@/lib/jurisdictions/status-presentation";
import { buildGovernmentClassificationMap } from "./government-taxonomy";
import { db } from "./index";
import { readerName } from "@/lib/jurisdictions/reader-names";
import { readerNameColumn } from "./reader-name";
import { jurisdictions } from "./schema";

type JurisdictionRow = typeof jurisdictions.$inferSelect;

/** Stored rows with their public status and government classification. */
async function withReaderFields(rows: JurisdictionRow[]) {
  const classificationMap = await buildGovernmentClassificationMap(rows);
  return rows.map((row) => ({
    ...row,
    name: readerName(row.slug, row.name),
    jurisdictionStatus: buildJurisdictionStatusPresentation(row),
    governmentClassification: classificationMap.get(row.id) ?? null,
  }));
}

const cachedJurisdictionById = cache(() => new Map<string, JurisdictionRow>());

/**
 * The stored row behind a country slug, under the name readers know the place
 * by, or null for an unknown slug. Cached for one page render, so the layout,
 * the tab, and each section share a read.
 */
export const getJurisdictionRow = cache(
  async (slug: string): Promise<JurisdictionRow | null> => {
    const [row] = await db
      .select()
      .from(jurisdictions)
      .where(eq(jurisdictions.slug, slug))
      .limit(1);
    if (!row) return null;
    const named = { ...row, name: readerName(row.slug, row.name) };
    cachedJurisdictionById().set(named.id, named);
    return named;
  },
);

/**
 * The stored row behind a jurisdiction id. Reuses a row already loaded by slug
 * in the same render, so single-country queries do not re-read `jurisdictions`.
 */
export const getJurisdictionById = cache(
  async (id: string): Promise<JurisdictionRow | null> => {
    const known = cachedJurisdictionById().get(id);
    if (known) return known;
    const [row] = await db
      .select()
      .from(jurisdictions)
      .where(eq(jurisdictions.id, id))
      .limit(1);
    if (!row) return null;
    const named = { ...row, name: readerName(row.slug, row.name) };
    cachedJurisdictionById().set(named.id, named);
    return named;
  },
);

/** One country's identity with its reader fields, cached per page render. */
export const getJurisdictionBySlug = cache(async (slug: string) => {
  const row = await getJurisdictionRow(slug);
  if (!row) return null;
  const [jurisdiction] = await withReaderFields([row]);
  return jurisdiction;
});

export async function getAllJurisdictions() {
  return withReaderFields(
    await db
      .select()
      .from(jurisdictions)
      .where(
        sql`${jurisdictions.type} = 'sovereign_state' AND LOWER(${jurisdictions.name}) <> 'none'`,
      )
      .orderBy(
        sql`${jurisdictions.population} DESC NULLS LAST`,
        asc(jurisdictions.name),
      ),
  );
}

export async function getJurisdictionsBySlugs(slugs: readonly string[]) {
  if (slugs.length === 0) return [];
  return withReaderFields(
    await db
      .select()
      .from(jurisdictions)
      .where(inArray(jurisdictions.slug, [...slugs])),
  );
}

const inReferenceCatalog = sql`LOWER(${jurisdictions.name}) <> 'none'`;

/**
 * The complete sourced 253-row Atlas identity catalog as list rows. Unlike
 * the sovereign-state universe of `getAllJurisdictions()`, this includes
 * associated states, dependencies/territories, disputed or
 * limited-recognition entries, and aggregate/special areas. Each row carries
 * its canonical status label; the full status disclosure belongs to the
 * country page.
 */
export async function getReferenceJurisdictionList() {
  const rows = await db
    .select({
      id: jurisdictions.id,
      slug: jurisdictions.slug,
      name: jurisdictions.name,
      iso2: jurisdictions.iso2,
      iso3: jurisdictions.iso3,
      capital: jurisdictions.capital,
      continent: jurisdictions.continent,
      type: jurisdictions.type,
      statusSourceIds: jurisdictions.statusSourceIds,
      statusReviewedAt: jurisdictions.statusReviewedAt,
      statusNote: jurisdictions.statusNote,
      administeringJurisdictionIso3:
        jurisdictions.administeringJurisdictionIso3,
      statusDisputed: jurisdictions.statusDisputed,
      createdAt: jurisdictions.createdAt,
      updatedAt: jurisdictions.updatedAt,
    })
    .from(jurisdictions)
    .where(inReferenceCatalog)
    .orderBy(asc(jurisdictions.name));
  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    name: readerName(row.slug, row.name),
    iso2: row.iso2,
    iso3: row.iso3,
    capital: row.capital,
    continent: row.continent,
    status: jurisdictionStatusLabel(row),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }));
}

/** Number of entries in the reference catalog. */
export async function countReferenceJurisdictions(): Promise<number> {
  return db.$count(jurisdictions, inReferenceCatalog);
}

export async function getRelatedCountries(
  jurisdictionId: string,
  continent: string | null,
  limit = 6,
) {
  if (!continent) return [];
  return db
    .select({
      slug: jurisdictions.slug,
      name: readerNameColumn,
      iso2: jurisdictions.iso2,
      capital: jurisdictions.capital,
      population: jurisdictions.population,
    })
    .from(jurisdictions)
    .where(
      sql`${jurisdictions.continent} = ${continent} AND ${jurisdictions.id} != ${jurisdictionId} AND ${jurisdictions.type} = 'sovereign_state'`,
    )
    .orderBy(desc(jurisdictions.population))
    .limit(limit);
}
