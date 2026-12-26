import leaderRelease from "../../../data/leaders-directory-release.v1.json";
import type { CountryValue } from "@/components/charts/distribution/summary";
import type { BandArt } from "@/components/charts/power/band";
import type { YearValue } from "@/components/charts/time/years";
import type { Contest } from "@/components/charts/world";
import type { FactSourcePanel } from "@/lib/api/contract/fact-source-panel";
import { loadAtlasLayerData } from "@/lib/atlas/load-atlas-data";
import type { AtlasLayerData } from "@/lib/atlas/types";
import { getAllPosts } from "@/lib/blog";
import { GOVERNANCE_EVIDENCE_YEAR } from "@/lib/ci/governance-evidence";
import { isUnconfirmed, remarkOn, votesInWords, votingDays } from "@/lib/country/elections";
import { headerArt, type HeaderNote } from "@/lib/country/header-art";
import { getAllChamberCompositions } from "@/lib/db/queries-chamber-composition";
import { getIndexedConstitutionCountries } from "@/lib/db/queries-constitution-index";
import { getElectionOutlooks } from "@/lib/db/queries-election-outlook";
import { getQualifiedElections } from "@/lib/db/queries-elections";
import { getFactbookGovernmentTexts } from "@/lib/db/queries-factbook-government";
import { getGovernanceEvidenceWorld } from "@/lib/db/queries-governance-evidence-world";
import { getLegislativeBodies } from "@/lib/db/queries-government-bodies";
import { getIndicatorHistoryForCountry } from "@/lib/db/queries-indicators";
import { getAllJurisdictions } from "@/lib/db/queries-jurisdictions";
import { getRankingsMatrix } from "@/lib/db/queries-rankings";
import { nextVotes, type NextVote, type YearVote } from "@/lib/elections/next-votes";
import { getHeadsLists } from "@/lib/factbook/heads-lists";
import { getCanonicalFactsForJurisdictions } from "@/lib/factbook/reconcile/api";
import { buildFactSourcePanel } from "@/lib/factbook/reconcile/fact-panel-model";
import { EVIDENCE_MEASURES, type EvidenceMeasureId, type EvidenceValue } from "@/lib/governance-evidence/measures";
import { getWorldLeadersDirectory } from "@/lib/leaders/query";
import { seatSourceOf, toLegislatureChamber } from "@/lib/legislatures/chamber-view";
import { capital } from "@/lib/text/case";
import { EXAMPLE_CANDIDATE_SLUGS, EXAMPLE_FACT_KEY, pickDisagreementExample } from "./example-rule";
import { newInOffice, officeRecords, type NewInOffice } from "./officeholders";

/** Countries loaded for CountryBand previews across the homepage. */
const FEATURED_SLUGS = ["germany", "japan", "brazil", "france", "united-kingdom"] as const;
/** Two countries compared over time in "Compare countries". */
const COMPARE_LINE_SLUGS = ["brazil", "south-korea"] as const;
/** First year drawn in the compact two-country comparison preview. */
const COMPARE_SINCE_YEAR = 1980;
/** Country shown in the black header of "Look up a country". */
const LOOKUP_BAND_SLUG = "japan" as const;
/** Country shown in full at the top of "What is on a country page". */
const ANATOMY_MAIN_SLUG = "germany" as const;
/** Three small country headers shown beneath "What is on a country page". */
const ANATOMY_OTHER_SLUGS = ["brazil", "france", "united-kingdom"] as const;
/** Three governance measures shown on their own scales in "Check the evidence". */
const EVIDENCE_PREVIEW_IDS: readonly EvidenceMeasureId[] = [
  "vdem:v2x_libdem",
  "worldbank_wgi:rl.est",
  "transparency_intl:score",
];
/** Composite constitution text without a single enactment year (excluded just as on /constitution). */
const COMPOSITE_CONSTITUTION = "united-kingdom";
/** Three consecutive months shown in the compact election-calendar preview. */
const CALENDAR_PREVIEW_MONTHS = 3;

export interface HomeState {
  id: string;
  slug: string;
  iso3: string;
  name: string;
  /** V-Dem's class, as published. */
  regime: string | null;
  income: string | null;
}

export interface CountryBandPreview {
  slug: string;
  name: string;
  art: BandArt;
  note: HeaderNote | null;
  seatSource: { id: string; retrievedAt: string | null } | null;
}

export interface CompareLinesPreview {
  countries: [Pick<HomeState, "slug" | "name">, Pick<HomeState, "slug" | "name">];
  years: [number, number];
  values: Record<string, YearValue[]>;
}

export interface CalendarPreview {
  from: string;
  to: string;
  contests: Contest[];
}

export interface EvidencePreviewRow {
  id: EvidenceMeasureId;
  value: number;
  interval?: { low: number; high: number };
}

export interface EvidencePreview {
  country: { slug: string; name: string };
  year: number;
  rows: EvidencePreviewRow[];
}

export interface RankingPreview {
  values: CountryValue[];
  populationCount: number;
  sourceId: string | null;
  retrievedAt: string | null;
}

export interface RecordPreview {
  slug: string;
  title: string;
  date: string;
}

export interface HomeData {
  states: HomeState[];
  layers: AtlasLayerData["sources"];
  /** Real multi-source comparison chosen by `pickDisagreementExample`. */
  example: { country: HomeState; panel: FactSourcePanel } | null;
  /** Real CountryBand preview for "Look up a country". */
  lookupBand: CountryBandPreview | null;
  /** Two countries' Liberal Democracy trajectories side by side for "Compare countries". */
  compareLines: CompareLinesPreview | null;
  /** Three-month election calendar preview for "Elections and leaders". */
  calendarPreview: CalendarPreview | null;
  /** Indexed constitutions by enactment year for the Constitutions dot cloud. */
  constitutionDots: { total: number; dated: CountryValue[] };
  /** Sovereign states' life expectancy for the Rankings & Conditions dot cloud. */
  rankingDots: RankingPreview;
  /** Three publishers' governance estimates for one country in "Check the evidence". */
  evidencePreview: EvidencePreview | null;
  /** Featured country band + three other country headers for "What is on a country page". */
  anatomyMain: CountryBandPreview | null;
  anatomyOthers: CountryBandPreview[];
  newInOffice: (NewInOffice & { regime: string | null })[];
  /** The day the officeholder records were read. */
  leadersReadAt: string;
  votes: { dated: NextVote<HomeState>[]; yearOnly: YearVote<HomeState>[]; until: number };
  wikidataElectionsReadAt: string | null;
  /** The day the records that say how long a term is were read. */
  termsReadAt: string | null;
  /** Latest published essays from The Record. */
  recordPosts: RecordPreview[];
}

/** Shifts a "YYYY-MM" month string by `count` months. */
function monthsLater(month: string, count: number): string {
  return new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + count)).toISOString().slice(0, 7);
}

/** Everything the home page shows, from the live records. `today` is "2026-12-25". */
export async function loadHome(today: string): Promise<HomeData> {
  const [
    jurisdictions,
    layerData,
    leaderRows,
    elections,
    factbookTexts,
    headsLists,
    indexedConstitutions,
    rankingsRows,
    evidenceWorld,
    compareHistA,
    compareHistB,
  ] = await Promise.all([
    getAllJurisdictions(),
    loadAtlasLayerData(),
    // The same switch as /leaders: a roster held back there is not shown here.
    leaderRelease.publicationStatus === "ready" ? getWorldLeadersDirectory() : [],
    getQualifiedElections(),
    getFactbookGovernmentTexts(),
    getHeadsLists(),
    getIndexedConstitutionCountries(),
    getRankingsMatrix().catch(() => []),
    getGovernanceEvidenceWorld().catch((): Record<string, EvidenceValue[]> => ({})),
    getIndicatorHistoryForCountry(COMPARE_LINE_SLUGS[0]).catch(() => []),
    getIndicatorHistoryForCountry(COMPARE_LINE_SLUGS[1]).catch(() => []),
  ]);

  const states = jurisdictions.flatMap(({ id, slug, iso3, name }): HomeState[] => {
    if (!iso3) return [];
    const values = layerData.values[iso3.toLowerCase()];
    return [{ id, slug, iso3, name, regime: values?.regimeType ?? null, income: values?.incomeGroup ?? null }];
  });
  const byId = new Map(states.map((state) => [state.id, state]));
  const bySlug = new Map(states.map((state) => [state.slug, state]));

  const outlooks = await getElectionOutlooks({ rows: elections, today });
  const votes = nextVotes(states, outlooks, today);
  const leaders = officeRecords(leaderRows, factbookTexts, today, headsLists);
  const until = Number(today.slice(0, 4)) + 1;

  const candidateCountries = EXAMPLE_CANDIDATE_SLUGS.flatMap((slug) => bySlug.get(slug) ?? []);
  const featuredCountries = FEATURED_SLUGS.flatMap((slug) => bySlug.get(slug) ?? []);

  const [batchFacts, compositions, bodiesBySlug] = await Promise.all([
    getCanonicalFactsForJurisdictions(
      candidateCountries.map(({ id }) => id),
      [EXAMPLE_FACT_KEY],
    ),
    getAllChamberCompositions({ ids: featuredCountries.map(({ id }) => id), elections, outlooks }),
    Promise.all(
      featuredCountries.map(async (country) => [country.slug, await getLegislativeBodies(country.id)] as const),
    ).then((entries) => new Map(entries)),
  ]);

  // 1. Worked disagreement example chosen by written rule.
  const exampleCandidates = EXAMPLE_CANDIDATE_SLUGS.flatMap((slug) => {
    const country = bySlug.get(slug);
    const output = country ? batchFacts[country.id]?.[EXAMPLE_FACT_KEY] : undefined;
    const panel = output?.canonical ? buildFactSourcePanel(EXAMPLE_FACT_KEY, output) : null;
    return country && panel ? [{ country, panel }] : [];
  });
  const example = pickDisagreementExample(exampleCandidates);

  // 2. Real CountryBand previews for Lookup and Country-page showcase.
  const bandBySlug = new Map<string, CountryBandPreview>();
  for (const country of featuredCountries) {
    const bodies = bodiesBySlug.get(country.slug) ?? [];
    const body = bodies.find(({ chamberType }) => chamberType === "lower") ?? (bodies.length === 1 ? bodies[0] : undefined);
    const lower = body ? toLegislatureChamber(body, compositions.get(body.id), "lower") : null;
    const seatSource = lower ? seatSourceOf(lower) : null;
    const legislature = lower ? { lower, upper: null } : null;
    const built = headerArt({ legislature, factbook: [], iso3: country.iso3 });
    bandBySlug.set(country.slug, {
      slug: country.slug,
      name: country.name,
      art: built.art,
      note: built.note,
      seatSource: seatSource ? { id: seatSource.id, retrievedAt: seatSource.retrievedAt } : null,
    });
  }

  const lookupBand = bandBySlug.get(LOOKUP_BAND_SLUG) ?? null;
  const anatomyMain = bandBySlug.get(ANATOMY_MAIN_SLUG) ?? null;
  const anatomyOthers = ANATOMY_OTHER_SLUGS.flatMap((slug) => bandBySlug.get(slug) ?? []);

  // 3. Two-country Liberal Democracy history for "Compare countries".
  const [lineCountryA, lineCountryB] = COMPARE_LINE_SLUGS.map((slug) => bySlug.get(slug));
  const seriesOf = (history: Awaited<ReturnType<typeof getIndicatorHistoryForCountry>>) =>
    history.find(({ sourceId, indicator }) => sourceId === "vdem" && indicator === "v2x_libdem")?.points.filter(({ year }) => year >= COMPARE_SINCE_YEAR) ?? [];
  const pointsA = seriesOf(compareHistA);
  const pointsB = seriesOf(compareHistB);
  const allCompareYears = [...pointsA, ...pointsB].map(({ year }) => year);
  const compareLines: CompareLinesPreview | null =
    lineCountryA && lineCountryB && pointsA.length > 1 && pointsB.length > 1
      ? {
          countries: [
            { slug: lineCountryA.slug, name: lineCountryA.name },
            { slug: lineCountryB.slug, name: lineCountryB.name },
          ],
          years: [Math.min(...allCompareYears), Math.max(...allCompareYears)],
          values: {
            [lineCountryA.slug]: pointsA.map(({ year, value }) => ({ year, value })),
            [lineCountryB.slug]: pointsB.map(({ year, value }) => ({ year, value })),
          },
        }
      : null;

  // 4. Compact 3-month ElectionCalendar preview starting from the first upcoming month with settled votes.
  const settledContests: Contest[] = states.flatMap((country) =>
    votingDays(outlooks.get(country.id)?.ahead ?? []).flatMap((day): Contest[] => {
      const [first] = day;
      if (first.date.length <= 4 || first.state === "estimate" || isUnconfirmed(first, today)) return [];
      const basis = capital(remarkOn(first) ?? "On record");
      return [
        {
          id: `${country.slug}-${first.date}`,
          country: country.name,
          contest: votesInWords(day),
          branch: day.some(({ office }) => office === "executive") ? "executive" : "legislative",
          date: first.date,
          basis,
          tentative: first.state !== "dated",
        },
      ];
    }),
  );
  settledContests.sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const firstMonth = settledContests[0] ? String(settledContests[0].date).slice(0, 7) : null;
  const calendarPreview: CalendarPreview | null = firstMonth
    ? (() => {
        const to = monthsLater(firstMonth, CALENDAR_PREVIEW_MONTHS);
        const inWindow = settledContests.filter(({ date }) => {
          const ym = String(date).slice(0, 7);
          return ym >= firstMonth && ym < to;
        });
        return inWindow.length > 0 ? { from: firstMonth, to, contests: inWindow } : null;
      })()
    : null;

  // 5. Indexed constitutions by enactment year (same rule as /constitution).
  const constitutionDots = {
    total: indexedConstitutions.length,
    dated: indexedConstitutions.flatMap(({ slug, name, year }): CountryValue[] =>
      year === null || slug === COMPOSITE_CONSTITUTION ? [] : [{ key: slug, name, value: year }],
    ),
  };

  // 6. Rankings & living conditions dot cloud (life expectancy at birth, years).
  const lifeRows = rankingsRows.flatMap(({ slug, name, metrics }) => {
    const cell = metrics.life_expectancy;
    return cell ? [{ key: slug, name, value: cell.value, source: cell.source, retrievedAt: cell.retrievedAt }] : [];
  });
  const rankingDots: RankingPreview = {
    values: lifeRows.map(({ key, name, value }) => ({ key, name, value })),
    populationCount: Math.max(states.length, lifeRows.length),
    sourceId: lifeRows[0]?.source ?? null,
    retrievedAt: lifeRows[0]?.retrievedAt ?? null,
  };

  // 7. Governance evidence preview: 3 publishers on their own scales for one widely known state.
  let evidencePreview: EvidencePreview | null = null;
  for (const slug of ["india", "mexico", "brazil", "germany", "italy"]) {
    const country = bySlug.get(slug);
    if (!country) continue;
    const rows = EVIDENCE_PREVIEW_IDS.flatMap((id): EvidencePreviewRow[] => {
      const found = (evidenceWorld[id] ?? []).find(({ key }) => key === slug);
      return found ? [{ id, value: found.value, ...(found.interval ? { interval: found.interval } : null) }] : [];
    });
    if (rows.length === EVIDENCE_PREVIEW_IDS.length && EVIDENCE_MEASURES.length > 0) {
      evidencePreview = { country: { slug: country.slug, name: country.name }, year: GOVERNANCE_EVIDENCE_YEAR, rows };
      break;
    }
  }

  const recordPosts = getAllPosts()
    .slice(0, 3)
    .map(({ slug, title, date }) => ({ slug, title, date }));

  return {
    states,
    layers: layerData.sources,
    example,
    lookupBand,
    compareLines,
    calendarPreview,
    constitutionDots,
    rankingDots,
    evidencePreview,
    anatomyMain,
    anatomyOthers,
    newInOffice: newInOffice(leaders, { today, count: 6 }).map((entry) => ({
      ...entry,
      regime: byId.get(entry.country.id)?.regime ?? null,
    })),
    leadersReadAt: leaderRows.map(({ sourceRetrievedAt }) => sourceRetrievedAt).sort().at(-1)?.slice(0, 10) ?? today,
    votes: {
      dated: votes.dated.filter(({ year }) => year <= until),
      yearOnly: votes.yearOnly.filter(({ year }) => year === until),
      until,
    },
    wikidataElectionsReadAt: elections.find(({ audit }) => audit.evidence.sourceId === "wikidata")?.audit.evidence.retrievedAt ?? null,
    termsReadAt: elections.find(({ audit }) => audit.temporalClass === "projection_due")?.audit.evidence.retrievedAt ?? null,
    recordPosts,
  };
}
