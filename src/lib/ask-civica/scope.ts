/*
 * What the browser and the route both have to know about Ask Civica. The
 * evidence, the prompt, and the model stay on the server, in `contract.ts`.
 */
import type { AskCivicaFactKey } from "./contract";

/** The longest question the route takes. */
export const ASK_CIVICA_QUESTION_MAX = 4_000;

/** The route has begun to answer, so it can no longer send an error: it ends the answer with this. */
export const ASK_CIVICA_INTERRUPTED = "\n\n_(Chat is temporarily unavailable. Please try again shortly.)_";

/**
 * Everything an answer may rest on, in a reader's words. One entry for each
 * fact the route hands to the model, or this does not compile: the page must
 * not promise an answer that the evidence cannot give.
 */
export const ASK_CIVICA_SCOPE: Readonly<Record<AskCivicaFactKey, string>> = {
  capital: "capital",
  population_total: "population",
  official_languages: "official languages",
  currency_code: "currency",
  gdp_ppp_usd_billions: "GDP",
  gdp_real_growth_rate: "economic growth",
  inflation_rate: "inflation",
  unemployment_rate_pct: "unemployment",
};
