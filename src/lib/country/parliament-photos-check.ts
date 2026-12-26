import { createHash } from "node:crypto";

import { photoPath, type ParliamentPhoto } from "./parliament-photos";

/** Public domain, CC0, CC BY and CC BY-SA; never a licence that forbids commercial use or changes. */
const OPEN_LICENCE = /^(?:Public domain|CC0|CC BY(?:-SA)? [1-4]\.\d(?: [a-z]{2})?)$/;

/** Every way the records and the files can be wrong, in words. */
export function checkPhotographs(
  photos: readonly ParliamentPhoto[],
  { slugs, read, served }: {
    /** The places the site knows. */
    slugs: ReadonlySet<string>;
    /** A served file by its public path, or null where there is none. */
    read: (path: string) => Uint8Array | null;
    /** The public paths of every file in the folder of photographs. */
    served: readonly string[];
  },
): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  const listed = new Set<string>();
  for (const photo of photos) {
    const wrong = (what: string) => problems.push(`${photo.slug}: ${what}`);
    if (seen.has(photo.slug)) wrong("is listed twice");
    seen.add(photo.slug);
    if (!slugs.has(photo.slug)) wrong("is not a place the site knows");
    for (const key of ["building", "city", "alt", "file", "author"] as const) if (!photo[key]?.trim()) wrong(`has no ${key}`);
    if (!photo.page?.startsWith("https://commons.wikimedia.org/wiki/File:")) wrong("has no page on Wikimedia Commons");
    if (!photo.licence) wrong("has no licence");
    else if (!OPEN_LICENCE.test(photo.licence)) wrong(`has a licence the site may not use: ${photo.licence}`);
    if (photo.licence !== "Public domain" && !photo.licenceUrl?.startsWith("https://creativecommons.org/")) wrong("has no link to its licence");
    for (const file of [photo.served.large, photo.served.small]) {
      const path = photoPath(photo, file);
      listed.add(path);
      const bytes = read(path);
      if (!bytes) wrong(`${path} is missing`);
      else if (createHash("sha256").update(bytes).digest("hex") !== file.sha256) wrong(`${path} is not the file on record`);
    }
  }
  for (const path of served) if (!listed.has(path)) problems.push(`${path} is served without a record`);
  return problems;
}
