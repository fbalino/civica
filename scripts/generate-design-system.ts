/**
 * Writes src/app/design-system/catalogue.generated.json: the names of every
 * registered part and the properties each takes, read from the source.
 *
 *   npm run generate:design-system
 *
 * Offline. `npm run validate:design-system` fails while the file is out of date.
 */
import { writeFileSync } from "node:fs";

import { GROUP_ORDER } from "../src/app/design-system/registry/order";
import { buildCatalogue, CATALOGUE_FILE } from "../src/lib/design/catalogue";
import { readSource } from "./design-gate";

const catalogue = buildCatalogue(process.cwd(), readSource(), GROUP_ORDER);
writeFileSync(CATALOGUE_FILE, `${JSON.stringify(catalogue, null, 1)}\n`);
console.log(`${CATALOGUE_FILE}: ${catalogue.groups.length} groups, ${catalogue.groups.flatMap(({ parts }) => parts).length} parts.`);
