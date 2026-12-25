/** What a reader sees for a Factbook heading or field. Anything not listed keeps the Factbook's own words. */

const ENTRY_LABELS: Readonly<Record<string, string>> = {
  "area - comparative": "Size compared",
  "geography - note": "Geography note",
  "people - note": "People note",
  "government - note": "Government note",
  "communications - note": "Communications note",
  "transportation - note": "Transport note",
  "military - note": "Military note",
  "major lakes (area sq km)": "Major lakes",
  "major rivers (by length in km)": "Major rivers",
  "major watersheds (area sq km)": "Major watersheds",
  "major urban areas - population": "Largest cities",
  "life expectancy at birth": "Life expectancy",
  "total fertility rate": "Children per woman",
  "mother's mean age at first birth": "Mother’s age at first birth",
  "physicians density": "Physician density",
  "alcohol consumption per capita": "Alcohol per person",
  "obesity - adult prevalence rate": "Adult obesity",
  "children under the age of 5 years underweight": "Underweight children under 5",
  "currently married women (ages 15-49)": "Married women, ages 15 to 49",
  "drinking water source": "Drinking water",
  "sanitation facility access": "Sanitation",
  "school life expectancy (primary to tertiary education)": "Years of schooling expected",
  "real gdp (purchasing power parity)": "GDP, purchasing power parity",
  "gdp (official exchange rate)": "GDP, official exchange rate",
  "real gdp per capita": "GDP per person",
  "real gdp growth rate": "Growth of real GDP",
  "gdp - composition, by sector of origin": "GDP by sector",
  "gdp - composition, by end use": "GDP by use",
  "inflation rate (consumer prices)": "Inflation",
  "youth unemployment rate (ages 15-24)": "Unemployment, ages 15 to 24",
  "gini index coefficient - distribution of family income": "Gini index of family income",
  "household income or consumption by percentage share": "Share of income",
  "average household expenditures": "Household spending",
  "reserves of foreign exchange and gold": "Foreign exchange and gold reserves",
  "debt - external": "External debt",
  "exports - partners": "Exports go to",
  "exports - commodities": "Main exports",
  "imports - partners": "Imports come from",
  "imports - commodities": "Main imports",
  "electricity generation sources": "What makes the electricity",
  "energy consumption per capita": "Energy use per person",
  "telephones - fixed lines": "Fixed telephone lines",
  "telephones - mobile cellular": "Mobile phones",
  "broadband - fixed subscriptions": "Fixed broadband",
  "particulate matter emissions": "Fine particles in the air",
  "international organization participation": "Member of",
  "international law organization participation": "International courts",
  "legislative branch - lower chamber": "Lower chamber",
  "legislative branch - upper chamber": "Upper chamber",
  "civil aircraft registration country code prefix": "Aircraft registration prefix",
  "military and security service personnel strengths": "Personnel",
  "military equipment inventories and acquisitions": "Equipment",
  "military service age and obligation": "Service age and obligation",
  "military deployments": "Deployments",
  "refugees and internally displaced persons": "Refugees and displaced people",
};

const FIELD_LABELS: Readonly<Record<string, string>> = {
  idps: "Internally displaced people",
  fax: "Fax",
  "electrification - total population": "Everyone",
  "electrification - urban areas": "Cities",
  "electrification - rural areas": "Countryside",
  "salt water lake(s)": "Salt water",
  "fresh water lake(s)": "Fresh water",
  "major-language sample(s)": "Samples",
  "health expenditure (as % of gdp)": "Share of GDP",
  "health expenditure (as % of national budget)": "Share of national budget",
  "education expenditure (% gdp)": "Share of GDP",
  "education expenditure (% national budget)": "Share of national budget",
  "total dependency ratio": "Total",
  "youth dependency ratio": "Youth",
  "elderly dependency ratio": "Elderly",
  "total petroleum production": "Production",
  "refined petroleum consumption": "Consumption, refined",
  "percent of population": "Share of people",
  "total ports": "Total",
  "subscriptions per 100 inhabitants": "Per 100 people",
  "total subscriptions": "Subscriptions",
};

const tidy = (raw: string) => {
  const text = raw
    .trim()
    .replace(/\(s\)/g, "s")
    .replace(/'/g, "’")
    .replace(/(\d)-(?=\d)/g, "$1–")
    .replace(/ - /g, ", ")
    .replace(/_/g, " ");
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
};

export const entryLabel = (raw: string) => ENTRY_LABELS[raw.trim().toLowerCase()] ?? tidy(raw);

/** A field inside a row. "agricultural land: arable land" gives its last part. */
export function fieldLabel(raw: string): string {
  const own = raw.split(": ").at(-1) ?? raw;
  return FIELD_LABELS[own.trim().toLowerCase()] ?? tidy(own);
}
