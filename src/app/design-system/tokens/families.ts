/** What each family of tokens is for, in the order /design-system/tokens shows them. */
export interface TokenFamily {
  title: string;
  use: string;
  match: RegExp;
}

export const COLOR_FAMILIES: readonly TokenFamily[] = [
  { title: "Surfaces", use: "The page, what lies on it, and what is set into it. Never a saturated field.", match: /^--(?:surface|scrim)/ },
  { title: "Ink", use: "1 to read, 2 to support, 3 for sources and captions. The on- colors are for dark surfaces.", match: /^--(?:ink|on-)/ },
  { title: "Lines", use: "Hair separates. Mid outlines a control. A section starts under a line of ink.", match: /^--rule/ },
  { title: "The chosen control", use: "The pressed button in a set, the primary action.", match: /^--accent/ },
  { title: "The one being read", use: "The country, party, or point a figure is about.", match: /^--here/ },
  { title: "Marks without identity", use: "Values, context, intervals, plain land, and nothing to show. Most charts need only these.", match: /^--(?:mark|interval|nodata|land)/ },
  { title: "Regimes of the World", use: "V-Dem's four classes, on world maps, their keys, and the small mark beside a country's name.", match: /^--class/ },
  { title: "Constitutional form", use: "Forms of government as the CIA Factbook words them. Names, in no order.", match: /^--form/ },
  { title: "Branches of government", use: "Voters, executive, legislature, courts.", match: /^--branch/ },
  { title: "Electoral systems", use: "The rule that turns votes into seats, on a map.", match: /^--system/ },
  { title: "Publishers", use: "Each keeps its color on every page. publisherColor() finds it.", match: /^--publisher/ },
  { title: "Series", use: "Compared countries and other named things, in this order only. A ninth joins “Other”.", match: /^--series/ },
  { title: "Parties", use: "Largest party first, when the record gives no color.", match: /^--party/ },
  { title: "Continents", use: "Six balanced hues for coloring countries by region; all six clear 3:1 on their own.", match: /^--region/ },
  { title: "Amounts", use: "Least to most, from green-teal through blue to deep violet. Every point along the ramp clears 3:1 against the page.", match: /^--seq/ },
  { title: "Around a reference", use: "Below and above zero, from clear orange through neutral slate to vivid violet. Neither side is the good one.", match: /^--(?:below|reference|above)/ },
  { title: "State", use: "Of a system, a form, or a source. Never of a country.", match: /^--(?:status|source)/ },
];

export const VALUE_FAMILIES = {
  sizes: { title: "Sizes", use: "", match: /^--text-/ },
  setting: { title: "How type is set", use: "Three weights, four leadings. Large type is set tighter, and nothing is set wider than normal.", match: /^--(?:font|weight|lead|track)/ },
  steps: { title: "Steps", use: "", match: /^--s-/ },
  grid: { title: "The page grid", use: "One page width, one margin, and the tracks inside it.", match: /^--(?:page|margin|width-text|width-note|rail|context|plate|bar|poster)/ },
  band: { title: "The country band", use: "The dark ground at the top of a country page, its size, and how the picture stands behind the name. The same in both themes.", match: /^--band-/ },
  lines: { title: "Lines and shape", use: "Corners are square and nothing casts a shadow. A line separates.", match: /^--(?:radius|hair|stroke)/ },
  motion: { title: "Times and curves", use: "", match: /^--(?:duration|ease)/ },
  layers: { title: "Layers", use: "", match: /^--z-/ },
} as const satisfies Record<string, TokenFamily>;
