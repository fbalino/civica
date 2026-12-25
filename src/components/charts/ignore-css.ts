/**
 * For tests. Node cannot load the stylesheet that the kit's entry imports, so
 * a test that renders anything built on `@/components/charts` imports this
 * file FIRST:
 *
 *   import "@/components/charts/ignore-css";
 */
import { createRequire } from "node:module";

createRequire(import.meta.url).extensions[".css"] = () => {};
