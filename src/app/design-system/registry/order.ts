/** The pages of `/design-system`, in reading order: from the page inward, then the chart kit. */
export const GROUP_ORDER = [
  "pages",
  "site",
  "actions",
  "controls",
  "tables",
  "facts",
  "notes",
  "floating",
  "sources",
  "country",
  "almanac",
  "figures",
  "rows",
  "time",
  "distribution",
  "power",
  "world",
] as const;

export type GroupId = (typeof GROUP_ORDER)[number];
