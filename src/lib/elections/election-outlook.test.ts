import assert from "node:assert/strict";
import test from "node:test";

import { nextElections, votesInWords, whenInWords } from "@/lib/country/elections";
import { nextVotes } from "./next-votes";
import { buildElectionsPageModel } from "./page-model";
import { countryRows, outlookOf, SLUGS } from "./__fixtures__/audited-places";

const TODAY = "2026-12-25";
const next = (slug: string, today = TODAY) => {
  const day = nextElections(outlookOf(slug, today).ahead);
  return day.length === 0 ? null : [whenInWords(day[0]), votesInWords(day), day[0].state];
};

test("where the pages once disagreed, one rule says when a country votes next", () => {
  // Its lower chamber was elected in June 2026, and its president by the parliament in 2024 for six years.
  assert.deepEqual(next("ethiopia"), ["Est. 2030", "Presidential election (indirect)", "estimate"]);
  // A date somebody expects comes first, even for an upper chamber that voters do not elect themselves.
  assert.deepEqual(next("netherlands"), ["May 2027", "Senate election (indirect)", "expected"]);
  // Two chambers with terms of their own: the earlier one is meant, whichever it is.
  assert.deepEqual(next("tunisia")?.[0], "December 2027");
  assert.deepEqual(next("lesotho")?.[0], "October 2027");
  assert.deepEqual(next("uruguay"), ["October 28, 2029", "Presidential, House of Representatives and Senate elections", "expected"]);
  assert.deepEqual(next("india"), ["July 2027", "Presidential election (indirect)", "expected"]);
  // Every member of its council is appointed, so a term that ends is no election.
  assert.equal(next("saudi-arabia"), null);
});

test("an upper chamber's estimate never stands for the country, and a term that has run out is no year to come", () => {
  const audited = (slug: string, today: string) => outlookOf(slug, today, { withFactbook: false });
  const ethiopia = audited("ethiopia", TODAY);
  assert.deepEqual(nextElections(ethiopia.ahead).map(({ date }) => date), ["2031"]);
  assert.deepEqual(ethiopia.termOver, []);
  const morocco = (today: string) => {
    const { ahead, termOver } = audited("morocco", today);
    return [nextElections(ahead).map(({ date }) => date), termOver.map(({ date }) => date)];
  };
  assert.deepEqual(morocco("2026-09-08")[0], ["2026"]);
  assert.deepEqual(morocco("2026-09-09")[1], ["2026"]);
  assert.deepEqual(morocco("2027-01-01")[1], ["2026"]);
});

test("a president with a term and no next date is counted as a chamber is, and only where the source knows who came of the vote", () => {
  const counted = SLUGS.flatMap((slug) => outlookOf(slug, TODAY).ahead.filter(({ office, state }) => office === "executive" && state === "estimate").map(({ date, how }) => `${slug} ${date} ${how ?? "by the voters"}`));
  assert.deepEqual(counted, ["barbados 2029 indirect", "ethiopia 2030 indirect", "guinea 2032 by the voters", "iran 2028 by the voters", "ireland 2032 by the voters", "nepal 2028 indirect", "togo 2031 indirect"]);
  // The day set aside in Nepal was the parliament's. The vote for the president comes before the next one for the House.
  assert.deepEqual(next("nepal"), ["Est. 2028", "Presidential election (indirect)", "estimate"]);
  // "TBD" is the source's own word on it, and Mali's president took the post in another way.
  assert.ok(["chad", "mali", "venezuela"].every((slug) => !outlookOf(slug, TODAY).ahead.some(({ office }) => office === "executive")));
});

test("home, the calendar, and the country page name the same next vote for every place", () => {
  const outlooks = new Map(SLUGS.map((slug) => [slug, outlookOf(slug, TODAY)]));
  const home = nextVotes(SLUGS.map((slug) => ({ id: slug, name: slug })), outlooks, TODAY).next;
  const { countries, upcoming } = buildElectionsPageModel([], { outlooks: [...outlooks.values()], today: TODAY });
  for (const [slug, { ahead }] of outlooks) {
    const day = nextElections(ahead);
    const said = day.length === 0 ? undefined : `${whenInWords(day[0])}: ${votesInWords(day)}`;
    const first = upcoming.find(({ country }) => countries[country].slug === slug);
    assert.equal(first && `${first.when}: ${first.votes}`, said, slug);
    const brief = home.get(slug);
    assert.equal(brief && `${brief.when}: ${brief.votes}`.toLowerCase(), said?.toLowerCase(), slug);
  }
});

test("rows of the audit reach the outlook of their own country", () => {
  assert.ok(countryRows("uruguay").length > 0);
  assert.ok(outlookOf("uruguay", TODAY).held.length > 0);
});
