// Discriminated union of factbook fields.
//
// A "leaf" is a key that resolves to a renderable string value.
// A "group" is a key whose value is a nested object — its children
// are rendered as a subsection (heading + nested rows), NOT as a row
// with an empty value above its indented children.
import { decodeHtmlEntities } from "@/lib/text/html-entities";
import { normalizeGeographicNames } from "./geographic-name-normalization";

export type FactbookField =
  | { kind: "leaf"; label: string; value: string }
  | { kind: "group"; label: string; children: FactbookField[] };

// Single leaf-text extraction seam. Every renderable factbook leaf —
// plain strings, the `{ text: "..." }` leaf shape, and array elements —
// flows through here, at every nesting depth and on every render path
// (`/factbook/[slug]` and `/countries/[slug]`). HTML character references
// ("Yamand&uacute;") are decoded here, then display-time geographic-name
// normalization is applied, so the depth-3 "Major watersheds" gulf reference
// is covered without threading a flag through the walker. Both are for DISPLAY
// only; the stored CIA JSONB is left verbatim. See
// `geographic-name-normalization.ts` for the naming rationale.
function displayText(raw: string): string {
  return normalizeGeographicNames(decodeHtmlEntities(raw));
}

function extractText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return displayText(v);
  if (typeof v === "number") return v.toLocaleString();
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "object" && "text" in (v as Record<string, unknown>)) {
    return displayText(String((v as Record<string, unknown>).text));
  }
  if (Array.isArray(v)) return v.map(extractText).filter(Boolean).join(", ");
  return "";
}

export function jsonbToFields(data: unknown, maxDepth = 3): FactbookField[] {
  if (!data || typeof data !== "object" || maxDepth <= 0) return [];

  const entries = Object.entries(data as Record<string, unknown>);
  const fields: FactbookField[] = [];

  for (const [key, value] of entries) {
    if (value === null || value === undefined) continue;

    const directText = extractText(value);

    if (directText) {
      fields.push({ kind: "leaf", label: key, value: directText });
      continue;
    }

    if (typeof value === "object" && !Array.isArray(value)) {
      const children = jsonbToFields(value, maxDepth - 1);
      if (children.length > 0) {
        fields.push({ kind: "group", label: key, children });
      }
      continue;
    }

    if (Array.isArray(value)) {
      const items = value.map(extractText).filter(Boolean);
      if (items.length > 0) {
        fields.push({ kind: "leaf", label: key, value: items.join(", ") });
      }
    }
  }

  return fields;
}

/**
 * Reading order per section, by CIA key. The stored JSONB cannot supply it:
 * Postgres returns object keys sorted by length. Government leads with how the
 * country is governed; the other sections follow the CIA's published order.
 * Keys not listed keep their stored order after the listed ones.
 */
const SECTION_ORDER: Readonly<Record<string, readonly string[]>> = {
  government: [
    "Government type",
    "Legal system",
    "Suffrage",
    "Political parties",
    "Independence",
    "Administrative divisions",
    "Dependent areas",
    "National holiday",
    "International organization participation",
    "International law organization participation",
    "Constitution",
    "Executive branch",
    "Legislative branch",
    "Legislative branch - lower chamber",
    "Legislative branch - upper chamber",
    "Judicial branch",
    "Capital",
    "Country name",
    "Citizenship",
    "Diplomatic representation in the US",
    "Diplomatic representation from the US",
  ],
  geography: [
    "Location",
    "Geographic coordinates",
    "Map references",
    "Area - comparative",
    "Coastline",
    "Climate",
    "Terrain",
    "Natural resources",
    "Irrigated land",
    "Natural hazards",
    "Population distribution",
    "Area",
    "Land boundaries",
    "Maritime claims",
    "Elevation",
    "Land use",
  ],
  people_and_society: [
    "Ethnic groups",
    "Religions",
    "Population distribution",
    "Population growth rate",
    "Birth rate",
    "Death rate",
    "Net migration rate",
    "Population",
    "Nationality",
    "Languages",
    "Age structure",
    "Dependency ratios",
    "Median age",
    "Urbanization",
    "Sex ratio",
    "Life expectancy at birth",
    "Infant mortality rate",
  ],
  economy: [
    "Economic overview",
    "GDP (official exchange rate)",
    "Agricultural products",
    "Industries",
    "Labor force",
    "Real GDP (purchasing power parity)",
    "Real GDP growth rate",
    "Real GDP per capita",
    "Inflation rate (consumer prices)",
    "Unemployment rate",
    "Budget",
    "Public debt",
    "Current account balance",
    "Exports",
    "Imports",
  ],
};

export const KEY_FACTS_LABEL = "Key facts";

const orderKey = (label: string) =>
  label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * Fields of one Factbook section, ready to render. A single fact that follows
 * a group would read as part of that group ("Suffrage" under "Capital"), so
 * single facts are gathered under their own "Key facts" heading first and the
 * groups come after it.
 */
export function factbookSectionFields(
  sectionKey: string,
  data: unknown,
): FactbookField[] {
  const order = (SECTION_ORDER[sectionKey] ?? []).map(orderKey);
  const rank = (field: FactbookField) => {
    const index = order.indexOf(orderKey(field.label));
    return index === -1 ? order.length : index;
  };
  const fields = jsonbToFields(data).sort((a, b) => rank(a) - rank(b));
  const facts = fields.filter((field) => field.kind === "leaf");
  const groups = fields.filter((field) => field.kind === "group");
  if (facts.length === 0 || groups.length === 0) return fields;
  return [
    { kind: "group", label: KEY_FACTS_LABEL, children: facts },
    ...groups,
  ];
}
