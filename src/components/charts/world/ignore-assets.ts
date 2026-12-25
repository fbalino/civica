/**
 * For tests. Import this FIRST in a test that renders a world chart: Node can
 * load neither its stylesheet nor its shapes.
 */
import "../ignore-css";

import { createRequire } from "node:module";

createRequire(import.meta.url).extensions[".svg"] = (module) => {
  module.exports = { src: "/world.svg" };
};
