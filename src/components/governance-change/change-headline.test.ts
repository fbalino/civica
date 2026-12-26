import "@/components/charts/world/ignore-assets";
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { DEFAULT_GOVERNANCE_CHANGE_SERIES } from "@/lib/governance-change/series";
import { GovernanceChangeDefaultWindow } from "./GovernanceChangeExplorer";

test("the headline states the median of the changes with its sign", () => {
  // 31 countries whose changes run from -0.20 to +0.10, so the median is -0.05.
  const countries = Array.from({ length: 31 }, (_, index) => ({
    name: `Country ${index}`,
    slug: `country-${index}`,
    firstYear: 2014,
    values: [0.5, ...Array.from({ length: 9 }, () => null), 0.5 + (index - 20) / 100],
  }));
  const markup = renderToStaticMarkup(
    createElement(GovernanceChangeDefaultWindow, {
      series: DEFAULT_GOVERNANCE_CHANGE_SERIES,
      archive: { countries, isInverted: false, sourceLastSyncAt: null, upstreamReleases: [], methodVersions: [], artifactHashes: [] },
    }),
  );
  assert.match(markup, /The median change is −0\.050*</);
});
