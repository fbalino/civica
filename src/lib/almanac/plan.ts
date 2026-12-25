/**
 * Which subject and theme a Factbook heading goes under. Names are the
 * Factbook's own, in lower case, and are the same for every place. A heading
 * nobody planned for lands in the last theme of its subject.
 */

/** A figure to open the subject with: a heading, and the field to take when it has several. */
export interface LeadPlan {
  entry: string;
  field?: string;
  /** When the heading's own name does not say what the figure is. */
  title?: string;
}

export interface SubjectPlan {
  /** Its id on the page. Links to the old page's sections use the same ones. */
  id: string;
  /** The stored section it reads. */
  section: string;
  title: string;
  themes: readonly { title: string; entries: readonly RegExp[] }[];
  lead: readonly LeadPlan[];
  /** Set large, above the themes, when they can be drawn. */
  features: readonly string[];
  /** Themes that are mostly long text open on request. Only where the page tells the same story above. */
  folds?: boolean;
}

const of = (entry: string, field?: string, title?: string): LeadPlan => ({ entry, field, title });

export const ALMANAC_PLAN: readonly SubjectPlan[] = [
  { id: "overview", section: "introduction", title: "Background", themes: [], lead: [], features: [] },
  {
    id: "geography",
    section: "geography",
    title: "Geography",
    lead: [of("area", "total"), of("elevation", "highest point", "Highest point"), of("coastline"), of("land boundaries", "total")],
    features: ["land use"],
    themes: [
      { title: "Where it is", entries: [/^location/, /^geographic/, /^area/, /^map ref/, /^coastline/, /^land boundaries/, /^maritime/] },
      { title: "Land and climate", entries: [/^terrain/, /^climate/, /^elevation/, /^land use/, /^natural/, /^irrigated/, /^geography/, /^environment/] },
      { title: "Lakes, rivers and groundwater", entries: [/lakes/, /rivers/, /watersheds/, /aquifers/, /water/] },
    ],
  },
  {
    id: "people",
    section: "people_and_society",
    title: "People and society",
    lead: [of("population", "total"), of("life expectancy at birth", "total population"), of("median age", "total"), of("total fertility rate")],
    features: ["age structure", "religions", "ethnic groups"],
    themes: [
      { title: "How many people", entries: [/^population$/, /^population growth/, /^birth/, /^death/, /^net migration/, /fertility/, /reproduction/, /first birth/, /^demographic/, /^people/] },
      { title: "Where they live", entries: [/^urbanization/, /^major urban/, /^population distribution/] },
      { title: "Age and sex", entries: [/^age/, /^median/, /^sex/, /^dependency/] },
      { title: "Language, religion and origin", entries: [/^nationality/, /^languages/, /^religions/, /^ethnic/] },
      { title: "Education", entries: [/^literacy/, /^school/, /^education/] },
      { title: "Health", entries: [/^life/, /^infant/, /^maternal/, /physician/, /^hospital/, /health/, /^drinking/, /^sanitation/, /^obesity/, /^alcohol/, /^tobacco/, /^child/, /^currently/, /^contraceptive/, /^hiv/, /diseases/] },
    ],
  },
  {
    id: "government",
    section: "government",
    title: "Government",
    lead: [of("government type"), of("capital", "name", "Capital"), of("independence"), of("suffrage")],
    features: [],
    folds: true,
    themes: [
      { title: "The state", entries: [/^country name/, /^government/, /^depend/, /^capital/, /^independence/, /^administrative/, /^citizenship/, /^suffrage/, /^union/, /^member/, /^political structure/] },
      { title: "Constitution and courts", entries: [/^constitution/, /^legal/, /^judicial/, /^international law/] },
      { title: "Executive", entries: [/^executive/] },
      { title: "Legislature and parties", entries: [/^legislative/, /^political/] },
      { title: "Symbols and heritage", entries: [/^flag/, /^national/] },
      { title: "Abroad", entries: [/^international org/, /^diplomatic/] },
    ],
  },
  {
    id: "economy",
    section: "economy",
    title: "Economy",
    lead: [of("real gdp per capita"), of("real gdp growth rate"), of("inflation rate (consumer prices)"), of("unemployment rate")],
    features: ["gdp - composition, by sector of origin", "exports - partners"],
    themes: [
      { title: "Output", entries: [/^econom/, /gdp/, /^gross/] },
      { title: "Work and households", entries: [/^inflation/, /unemployment/, /^labor/, /poverty/, /^gini/, /^distribution/, /^household/, /^average/, /^remittances/] },
      { title: "Public money", entries: [/^budget/, /^public debt/, /^taxes/, /^fiscal/] },
      { title: "Trade and payments", entries: [/^exports/, /^imports/, /^current account/, /^reserves/, /^debt/, /^exchange/, /^stock/] },
      { title: "What it makes", entries: [/^agricultur/, /^industr/] },
    ],
  },
  {
    id: "energy",
    section: "energy",
    title: "Energy",
    lead: [of("electricity access", "electrification - total population", "Access to electricity"), of("energy consumption per capita"), of("electricity", "installed generating capacity", "Generating capacity")],
    features: ["electricity generation sources"],
    themes: [{ title: "Supply and use", entries: [/^electricity/, /^nuclear/, /petroleum|crude/, /^natural gas/, /^coal/, /./] }],
  },
  {
    id: "communications",
    section: "communications",
    title: "Communications",
    lead: [
      of("internet users", "percent of population", "People using the internet"),
      of("telephones - mobile cellular", "subscriptions per 100 inhabitants", "Mobile phones per 100 people"),
      of("broadband - fixed subscriptions", "subscriptions per 100 inhabitants", "Fixed broadband lines per 100 people"),
      of("telephones - fixed lines", "subscriptions per 100 inhabitants", "Fixed phone lines per 100 people"),
    ],
    features: [],
    themes: [{ title: "Phones, internet and media", entries: [/^internet/, /^telephones/, /^broadband/, /./] }],
  },
  {
    id: "transport",
    section: "transportation",
    title: "Transport",
    lead: [of("airports"), of("railways", "total"), of("merchant marine", "total", "Merchant ships"), of("ports", "total ports")],
    features: [],
    themes: [{ title: "By air, land and water", entries: [/^airports/, /^heliports/, /^civil/, /^railways/, /^roadways/, /./] }],
  },
  {
    id: "environment",
    section: "environment",
    title: "Environment",
    lead: [of("particulate matter emissions"), of("waste and recycling", "percent of municipal solid waste recycled", "City waste recycled"), of("total renewable water resources")],
    features: ["carbon dioxide emissions", "total water withdrawal"],
    themes: [
      { title: "Air, water and waste", entries: [/^carbon/, /^methane/, /^particulate/, /water/, /^waste/, /^climate/, /^land use/, /^urbanization/] },
      { title: "Problems and protection", entries: [/./] },
    ],
  },
  {
    id: "military",
    section: "military_and_security",
    title: "Military and security",
    lead: [of("military expenditures")],
    features: [],
    themes: [{ title: "Forces", entries: [/^military expenditures/, /forces/, /personnel/, /service age/, /^military deploy/, /equipment/, /./] }],
  },
  { id: "terrorism", section: "terrorism", title: "Terrorism", themes: [], lead: [], features: [] },
  { id: "space", section: "space", title: "Space", themes: [], lead: [], features: [] },
  {
    id: "transnational",
    section: "transnational_issues",
    title: "Transnational issues",
    lead: [],
    features: [],
    themes: [
      { title: "People on the move", entries: [/^refugees/, /^trafficking/] },
      { title: "Crime and disputes", entries: [/./] },
    ],
  },
];

/**
 * The Factbook prints some headings under two subjects. The first subject in
 * the plan keeps them, except these.
 */
export const HOME_SUBJECT: Readonly<Record<string, string>> = { "population distribution": "people" };
