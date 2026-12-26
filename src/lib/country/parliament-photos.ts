/**
 * Real photographs of the buildings parliaments sit in, each by a named author
 * under its own licence, taken from Wikimedia Commons. They are not the
 * editorial illustrations: nothing here is made by AI, and nothing is
 * retouched or recolored. The files are served from `public/parliament`, only
 * resized and, where `cropped` says so, cropped. `npm run validate:parliament-photos`
 * checks the records and the files.
 */
import records from "./parliament-photos.json";

interface ServedFile {
  width: number;
  height: number;
  sha256: string;
}

export interface ParliamentPhoto {
  slug: string;
  building: string;
  city: string;
  /** Who sits there, where that is not the whole legislature. */
  chamber?: string;
  /** What a reader has to know that the building's name does not say. */
  note?: string;
  /** What is seen. */
  alt: string;
  file: string;
  page: string;
  author: string;
  licence: string;
  /** Absent only for a picture in the public domain. */
  licenceUrl?: string;
  original: { width: number; height: number };
  /** Cut from the shape of the original, not only made smaller. */
  cropped: boolean;
  served: { large: ServedFile; small: ServedFile };
}

export const PARLIAMENT_PHOTOS: readonly ParliamentPhoto[] = records;

const bySlug = new Map(PARLIAMENT_PHOTOS.map((photo) => [photo.slug, photo]));

export const parliamentPhoto = (slug: string): ParliamentPhoto | null => bySlug.get(slug) ?? null;

export const photoPath = ({ slug }: ParliamentPhoto, { width }: ServedFile) => `/parliament/${slug}-${width}.webp`;
