import { readFileSync } from "node:fs";
import path from "node:path";

import { readTokenModel, TOKEN_STYLESHEET } from "@/lib/design/token-model";

export interface CatalogueToken {
  name: string;
  light: string;
  dark: string;
}

/**
 * Every token, read from the stylesheet itself while the page is built, so the
 * catalogue lists what the site uses and nothing that it does not.
 */
export function tokenCatalogue(): CatalogueToken[] {
  const model = readTokenModel(readFileSync(path.join(process.cwd(), TOKEN_STYLESHEET), "utf8"));
  return [...model.light.keys()].map((name) => ({
    name,
    light: model.resolve(name, "light"),
    dark: model.resolve(name, "dark"),
  }));
}
