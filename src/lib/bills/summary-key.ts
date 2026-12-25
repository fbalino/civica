/** Letters of a title that the cache of summaries keeps. Two longer titles that begin alike share one entry. */
export const SUMMARY_TITLE_LETTERS = 120;

/**
 * Whether a stored summary is certain to be about this title. Titles of
 * treaties begin with the same hundred letters, so a longer one may have been
 * given the sentence written for another bill, and is shown without any.
 */
export const summaryIsOf = ({ title, longTitle }: { title: string; longTitle: string | null }): boolean => (longTitle ?? title).length <= SUMMARY_TITLE_LETTERS;
