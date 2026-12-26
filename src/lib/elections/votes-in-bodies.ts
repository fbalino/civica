/**
 * Votes that a parliament or a council cast, where no source on record says
 * so: the Factbook describes only today's rule for an office, and has no entry
 * for a chamber that is gone. A small list, checked one by one on December 25,
 * 2026 against the text that says who voted. A rule reads every other vote
 * (`howPresidentIsChosen`, `chambersOf`), so nothing belongs here that a line
 * of the Factbook already settles.
 */
interface VoteInBody {
  slug: string;
  office: "executive" | "upper";
  date: string;
  /** Who voted. */
  by: string;
  source: string;
}

export const VOTES_IN_BODIES: readonly VoteInBody[] = [
  { slug: "sri-lanka", office: "executive", date: "2022-07-20", by: "Parliament, for the rest of a term", source: "https://www.parliament.lk/en/home/parliament-news/view/2663" },
  { slug: "haiti", office: "executive", date: "2016-02-14", by: "the National Assembly, for a provisional president", source: "https://news.un.org/en/story/2016/02/522252" },
  { slug: "afghanistan", office: "upper", date: "2015-01-10", by: "the provincial councils (constitution of 2004, article 84)", source: "https://constitutions.unwomen.org/en/countries/asia/afghanistan" },
  { slug: "sudan", office: "upper", date: "2015-06-01", by: "the state legislatures (interim constitution of 2005, article 85)", source: "https://faolex.fao.org/docs/pdf/sud132848.pdf" },
  // The Factbook calls these members directly elected. The court that proclaimed the result counts 1,706 electors, all of them councilors.
  { slug: "togo", office: "upper", date: "2025-02-15", by: "regional and municipal councilors", source: "https://courconstitutionnelle.tg/senatoriales-du-15-fevrier-2025/" },
];

const KNOWN = new Set(VOTES_IN_BODIES.map(({ slug, office, date }) => `${slug} ${office} ${date}`));

export const isVoteInBody = (slug: string | undefined, office: string | null, date: string): boolean => KNOWN.has(`${slug} ${office} ${date}`);
