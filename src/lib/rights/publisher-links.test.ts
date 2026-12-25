import assert from "node:assert/strict";
import test from "node:test";
import { SOURCE_RIGHTS } from "./manifest";
import { publisherLink } from "./publisher-links";

/** Addresses written for software: API hosts and paths, feeds, data files. */
const MACHINE_ADDRESS =
  /\/\/(api|sdmx|servicodados|rplumber|ghoapi|legis|search\.dip|fenixservices|www\.bdm)\b|\/(api|rest|sdmx|wds)(\/|$)|\/(feed|rss)\b|RSSFeed|\/json$|export\?|\.(csv|gz|json|xlsx|xml|zip)$/i;

test("the licensing page never sends a reader to a machine address", () => {
  const offenders = SOURCE_RIGHTS.map((record) => ({
    source: record.sourceId,
    href: publisherLink(record).href,
  })).filter(({ href }) => MACHINE_ADDRESS.test(href));
  assert.deepEqual(offenders, []);
});

test("only a verified record is labelled as the publisher's terms", () => {
  for (const record of SOURCE_RIGHTS) {
    assert.equal(
      publisherLink(record).label,
      record.reviewStatus === "verified" ? "Publisher terms" : "Publisher site",
      record.sourceId,
    );
  }
});
