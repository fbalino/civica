/** Rebuilds the world chart geometry: npx tsx src/components/charts/world/geometry/generate.ts */
import { writeFileSync } from "node:fs";

import { buildWorld, placesFile } from "./build";

const { svg, places, boxes, outside } = buildWorld();
writeFileSync(new URL("./world.svg", import.meta.url), svg);
writeFileSync(new URL("./places.json", import.meta.url), placesFile(places));
writeFileSync(new URL("./boxes.json", import.meta.url), placesFile(boxes));
writeFileSync(new URL("./outside.json", import.meta.url), placesFile(outside));
console.log(`${Object.keys(places).length} places, ${Math.round(svg.length / 1024)} KB of shapes`);
