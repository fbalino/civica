import type { DesignCatalogue } from "@/lib/design/catalogue";
import catalogue from "./catalogue.generated.json";

/** The names and properties of every part, read from the source by `npm run generate:design-system`. */
export const CATALOGUE: DesignCatalogue = catalogue as DesignCatalogue;
