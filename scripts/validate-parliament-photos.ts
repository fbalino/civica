/**
 * Every photograph of a parliament names its author, licence and source, uses a
 * licence the site may use, and is served as the file on record. Offline.
 *
 *   npm run validate:parliament-photos
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { PARLIAMENT_PHOTOS } from "../src/lib/country/parliament-photos";
import { checkPhotographs } from "../src/lib/country/parliament-photos-check";
import directory from "../src/lib/jurisdictions/directory.generated.json";

const root = join(process.cwd(), "public");
const problems = checkPhotographs(PARLIAMENT_PHOTOS, {
  slugs: new Set(directory.rows.map(({ slug }) => slug)),
  read: (path) => (existsSync(join(root, path)) ? readFileSync(join(root, path)) : null),
  served: readdirSync(join(root, "parliament")).map((name) => `/parliament/${name}`),
});

if (problems.length > 0) {
  console.error(`FAILED — ${problems.length} photograph problem(s):\n${problems.map((problem) => `  ${problem}`).join("\n")}`);
  process.exit(1);
}
console.log(`Parliament photographs valid: ${PARLIAMENT_PHOTOS.length}, each credited, openly licensed and unchanged.`);
