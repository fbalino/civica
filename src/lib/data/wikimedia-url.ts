/**
 * Address of a picture on Wikimedia Commons, by its file name. It goes through
 * the FilePath redirector, which survives changes to where Commons keeps its
 * files. Stands apart from the galleries in `country-photos.ts` so that code
 * in the browser can use it without the catalogue of every country.
 */
export function wikimediaUrl(file: string, width = 1200): string {
  const safe = encodeURIComponent(file).replace(/'/g, "%27");
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${safe}?width=${width}`;
}
