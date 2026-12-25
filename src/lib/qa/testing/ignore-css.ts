/**
 * Components import their own stylesheets, and Node has no loader for CSS.
 * Import this first in a test that renders one:
 *
 *   import "@/lib/qa/testing/ignore-css";
 */
import { registerHooks } from "node:module";

registerHooks({
  load: (url, context, nextLoad) =>
    url.endsWith(".css")
      ? { format: "module", source: "", shortCircuit: true }
      : nextLoad(url, context),
});
