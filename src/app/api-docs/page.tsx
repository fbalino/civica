import { formatPublicDate } from "@/lib/i18n/presentation";
import type { Metadata } from "next";
import Link from "next/link";
import { DataTable } from "@/components/editorial/DataTable";
import { DefinitionRows } from "@/components/editorial/DefinitionRows";
import { Disclosure } from "@/components/editorial/Disclosure";
import { MethodologyLayout } from "@/components/editorial/MethodologyLayout";
import type { ReaderSidebarItem } from "@/components/editorial/ReaderSidebar";
import { withOg } from "@/lib/og";
import {
  getRouteContract,
  type RouteContract,
  type RouteParam,
} from "@/lib/api/contract/registry";
import {
  renderExample,
  renderCountryExportCsvExample,
  type ExampleId,
} from "@/lib/api/contract/examples";
import { ATLAS_CASE_STUDY_REPORT } from "@/lib/atlas/case-studies-runtime";
import "@/app/styles/routes/api-docs.css";
import { Button } from "@/components/editorial/Button";
import { Tag } from "@/components/editorial/Tag";
import { Notice, Note } from "@/components/editorial/Notice";

// Served from the page cache, which operations.refresh-pages rebuilds. The 30
// days are a safety net; "Page caching" in AGENTS.md has the rule.
export const revalidate = 2592000;

export const metadata: Metadata = {
  title: "Public API — Sovereign-State Governance Data",
  // PUBLIC_CLAIM: api.coverage-and-products
  description:
    "Documentation for the Civica public REST API: sovereign-state government structure, country metadata, source provenance, and political-system classifications.",
  alternates: { canonical: "https://civicaatlas.org/api-docs" },
  openGraph: withOg({
    title: "Public API — Sovereign-State Governance Data · Civica Atlas",
    description:
      "Documentation for the Civica public REST API. Access sovereign-state government structure and governance data.",
    url: "https://civicaatlas.org/api-docs",
  }),
};

const BASE_URL = "https://civicaatlas.org/api/v1";

const SECTIONS: ReaderSidebarItem[] = [
  { id: "overview", label: "Overview" },
  { id: "conditions", label: "Conditions release", group: "Atlas endpoints" },
  { id: "atlas-query", label: "Frozen Atlas query" },
  { id: "countries", label: "List countries" },
  { id: "country-detail", label: "Country detail" },
  { id: "elections", label: "Election research export" },
  { id: "government-types", label: "Government types (deprecated)" },
  { id: "peer-groupings", label: "Peer groupings" },
  { id: "index-rankings", label: "Index rankings", group: "Index endpoints" },
  { id: "index-country", label: "Index country" },
  { id: "index-history", label: "Index country history" },
  { id: "index-by-government-type", label: "Index by government type" },
  { id: "index-compare", label: "Index compare" },
  { id: "index-methodology", label: "Index methodology version" },
  { id: "pulse-methodology", label: "Pulse runtime method", group: "Pulse endpoints" },
  { id: "pulse-cluster-coverage", label: "Pulse cluster coverage" },
  { id: "pulse-source-coverage", label: "Pulse source coverage" },
  { id: "pulse-dimensions", label: "Pulse dimensions" },
  { id: "pulse-events", label: "Pulse country events" },
  { id: "pulse-changelog-v2", label: "Pulse changelog" },
  { id: "usage-examples", label: "Usage examples", group: "Using it" },
  { id: "bulk-data", label: "Bulk data" },
  { id: "country-export", label: "Country research export" },
  { id: "data-sources", label: "Data sources" },
  { id: "widget-embed", label: "Retired widget embed" },
];

const LABELS = new Map(SECTIONS.map(({ id, label }) => [id, label]));

type HttpMethod = "GET" | "POST" | "PUT" | "DELETE" | "PATCH";

function CodeBlock({ children }: { children: string }) {
  return (
    <pre className="api-code-block" tabIndex={0}>
      {children}
    </pre>
  );
}

/** Every endpoint's parameter table renders from `RouteContract.params`
 *  (contract/registry.ts) rather than a hand-typed array, so a param a
 *  handler actually reads can't silently go undocumented — see
 *  scripts/validate-api-docs.ts's param-drift check. */
function toDocParams(params: RouteParam[]) {
  return params.map((p) => ({
    name: p.name,
    type: p.type,
    description: p.description,
  }));
}

function DeprecationNote({ route }: { route: RouteContract }) {
  if (!route.deprecation || route.deprecation.wholeRoute) return null;
  const entry = route.deprecation.meta.deprecations[0];
  const conditional =
    route.deprecation.appliesWhen === "taxonomy-structural-regime";
  return (
    <Notice tone="warning">
      <strong>{entry.identifier}</strong> ({entry.kind}) is deprecated,
      sunsetting {formatPublicDate(route.deprecation.sunsetIso, "long")}. Replaced by{" "}
      {entry.replacedBy.join(", ")} — see{" "}
      <a href={route.deprecation.successor}>
        {route.deprecation.successor}
      </a>
      .{" "}
      {conditional ? (
        <>
          Requests using <code>taxonomy=structural</code> or{" "}
          <code>taxonomy=regime</code> carry <code>Deprecation</code>/
          <code>Sunset</code>/<code>Link</code> headers. Successful JSON
          responses also include a <code>meta.deprecations</code> block with the
          same information.
        </>
      ) : (
        <>
          Every response from this endpoint carries <code>Deprecation</code>/
          <code>Sunset</code>/<code>Link</code> headers. Successful JSON
          responses also include a <code>meta.deprecations</code> block with the
          same information.
        </>
      )}
    </Notice>
  );
}

function EndpointSection({
  id,
  routeId,
  method,
  path,
  description,
  parameters,
  exampleResponse,
  deprecatedBanner,
}: {
  id: string;
  routeId: string;
  method: HttpMethod;
  path: string;
  description: string;
  parameters?: { name: string; type: string; description: string }[];
  exampleResponse: string;
  deprecatedBanner?: boolean;
}) {
  const route = getRouteContract(routeId);
  const lines = exampleResponse.split("\n").length;
  return (
    <Disclosure
      className="api-endpoint"
      summary={
        <>
          <h4 id={id}>{LABELS.get(id) ?? path}</h4>
          <code>
            {method} {path}
          </code>
          {deprecatedBanner ? <Tag tone="warning">Deprecated</Tag> : null}
        </>
      }
    >
      <p>{description}</p>

      {deprecatedBanner && route.deprecation && (
        <Notice tone="warning">
          This entire endpoint is deprecated, sunsetting{" "}
          {formatPublicDate(route.deprecation.sunsetIso, "long")}. Use{" "}
          <a href={route.deprecation.successor}>
            {route.deprecation.successor}
          </a>{" "}
          instead. Every response carries <code>Deprecation</code>/
          <code>Sunset</code>/<code>Link</code> headers.
        </Notice>
      )}
      <DeprecationNote route={route} />

      {parameters && parameters.length > 0 && (
        <DataTable
          caption="Parameters"
          narrow="stack"
          rows={parameters}
          rowKey={({ name }) => name}
          columns={[
            { id: "name", label: "Name", cell: ({ name }) => <code>{name}</code> },
            { id: "type", label: "Type", cell: ({ type }) => type },
            { id: "description", label: "What it does", cell: (param) => param.description },
          ]}
        />
      )}

      <Disclosure look="line" summary="Example response" meta={`${lines} lines of JSON`}>
        <CodeBlock>{exampleResponse}</CodeBlock>
      </Disclosure>
    </Disclosure>
  );
}

function docExample(exampleId: ExampleId): string {
  return renderExample(exampleId);
}

export default function ApiDocsPage() {
  const conditionsRoute = getRouteContract("conditions");
  const atlasQueryRoute = getRouteContract("atlas-query");
  const countriesRoute = getRouteContract("countries");
  const countryDetailRoute = getRouteContract("country-detail");
  const electionsRoute = getRouteContract("elections");
  const governmentTypesRoute = getRouteContract("government-types");
  const peerGroupingsRoute = getRouteContract("peer-groupings");
  const indexRankingsRoute = getRouteContract("index-rankings");
  const indexCountryRoute = getRouteContract("index-country");
  const indexHistoryRoute = getRouteContract("index-history");
  const indexByGovernmentTypeRoute = getRouteContract(
    "index-by-government-type",
  );
  const indexCompareRoute = getRouteContract("index-compare");
  const indexMethodologyRoute = getRouteContract("index-methodology");
  const pulseMethodologyRoute = getRouteContract("pulse-methodology");
  const pulseClusterCoverageRoute = getRouteContract("pulse-cluster-coverage");
  const pulseSourceCoverageRoute = getRouteContract("pulse-source-coverage");
  const pulseDimensionsRoute = getRouteContract("pulse-dimensions");
  const pulseEventsRoute = getRouteContract("pulse-events");
  const pulseChangelogRoute = getRouteContract("pulse-changelog-v2");
  const countryExportRoute = getRouteContract("country-export");

  return (
    <MethodologyLayout
      header={{
        title: "Public API",
        breadcrumbs: [{ label: "API docs" }],
        description: (
          <>
            The Civica API provides read-only JSON access to country profiles, elections, Conditions, archived Index
            research, and experimental Pulse records across sovereign states and tracked jurisdictions (filterable by
            status). No authentication is required.
          </>
        ),
      }}
      items={SECTIONS}
    >
      <section id="overview" className="editorial-section">
        <h2>Overview</h2>
        <p>
          All <code>/api/v1/*</code> responses are JSON. A frozen, rights-filtered Atlas
          reference package and a per-country research export (JSON/CSV) are
          available below; both include only facts whose selected source carries
          verified public-export terms.
        </p>
        <DefinitionRows
          rows={[
            {
              term: "Base URL",
              value: (
                <code>{BASE_URL}</code>
              ),
            },
            {
              term: "Rate Limits",
              value: (
                <>
              Every <code>/api/v1/*</code> GET uses a shared, PostgreSQL-backed
              counter and allows {countriesRoute.rateLimit?.max} requests per{" "}
              {(countriesRoute.rateLimit?.windowMs ?? 0) / 1000} seconds for
              each validated client identity across application instances. The
              per-country <code>/api/countries/:slug/export</code> GET uses the
              same distributed, fail-closed policy at{" "}
              {countryExportRoute.rateLimit?.max} requests per{" "}
              {(countryExportRoute.rateLimit?.windowMs ?? 0) / 1000} seconds.
              Exceeding either limit returns{" "}
              {countriesRoute.rateLimit?.exceededStatus} with a{" "}
              <code>Retry-After</code> header. If the shared counter is
              unavailable, the request fails closed with{" "}
              {countriesRoute.rateLimit?.storeUnavailableStatus}.{" "}
              <code>OPTIONS</code> requests do not consume either counter.
            </>
              ),
            },
            {
              term: "CORS",
              value: (
                <>
              Every <code>/api/v1/*</code> endpoint supports cross-origin
              requests (<code>Access-Control-Allow-Origin: *</code>). The bulk{" "}
              <code>/api/countries/:slug/export</code> endpoint does not send
              CORS headers, so a cross-origin browser fetch to it is blocked;
              same-origin and server-side requests are unaffected.
            </>
              ),
            },
            {
              term: "API Status",
              value: (
                <a href="https://statuspage.incident.io/civica-atlas" target="_blank" rel="noopener noreferrer">
                    Check current API status on our status page
                  </a>
              ),
            },
            {
              term: "Value availability",
              value: (
                <>
              Country-detail facts include a matching <code>valueStatus</code>{" "}
              entry. Its closed states are <code>observed</code>,{" "}
              <code>missing</code>, <code>unknown</code>,{" "}
              <code>not_applicable</code>, <code>not_observed</code>,{" "}
              <code>disputed</code>, and <code>withheld</code>. A zero remains
              an observed number; null never stands in for zero. Non-observed
              states include a reason.
            </>
              ),
            },
          ]}
        />
      </section>

      <section id="endpoints" className="editorial-section">
        <h2>Endpoints</h2>
        <p>
          Each one opens to its parameters and an example response. Values and totals in the examples are illustrative;
          live responses may differ. The shape is generated from, and validated against, the same schema the route
          itself is contract-tested against — see <code>npm run validate:api-docs</code>.
        </p>

        <h3>Atlas and countries</h3>

        <EndpointSection
          id="conditions"
          routeId="conditions"
          method="GET"
          path={conditionsRoute.pathTemplate}
          description={conditionsRoute.summary}
          parameters={toDocParams(conditionsRoute.params)}
          exampleResponse={docExample("conditions")}
        />

        <EndpointSection
          id="atlas-query"
          routeId="atlas-query"
          method="GET"
          path={atlasQueryRoute.pathTemplate}
          description={atlasQueryRoute.summary}
          parameters={toDocParams(atlasQueryRoute.params)}
          exampleResponse={docExample("atlasQuery")}
        />

        <EndpointSection
          id="countries"
          routeId="countries"
          method="GET"
          path={countriesRoute.pathTemplate}
          description={countriesRoute.summary}
          parameters={toDocParams(countriesRoute.params)}
          exampleResponse={docExample("countries")}
        />

        <EndpointSection
          id="country-detail"
          routeId="country-detail"
          method="GET"
          path={countryDetailRoute.pathTemplate}
          description={countryDetailRoute.summary}
          parameters={toDocParams(countryDetailRoute.params)}
          exampleResponse={docExample("countryDetail")}
        />

        <EndpointSection
          id="elections"
          routeId="elections"
          method="GET"
          path={electionsRoute.pathTemplate}
          description={electionsRoute.summary}
          parameters={toDocParams(electionsRoute.params)}
          exampleResponse={docExample("elections")}
        />

        <EndpointSection
          id="government-types"
          routeId="government-types"
          method="GET"
          path={governmentTypesRoute.pathTemplate}
          description={governmentTypesRoute.summary}
          parameters={toDocParams(governmentTypesRoute.params)}
          exampleResponse={docExample("governmentTypes")}
          deprecatedBanner
        />

        <EndpointSection
          id="peer-groupings"
          routeId="peer-groupings"
          method="GET"
          path={peerGroupingsRoute.pathTemplate}
          description={`${peerGroupingsRoute.summary} See https://civicaatlas.org/civica-index/methodology/peer-grouping for the methodology.`}
          parameters={toDocParams(peerGroupingsRoute.params)}
          exampleResponse={docExample("peerGroupings")}
        />

        <h3>Civica Index research</h3>
        <EndpointSection
          id="index-rankings"
          routeId="index-rankings"
          method="GET"
          path={indexRankingsRoute.pathTemplate}
          description={indexRankingsRoute.summary}
          parameters={toDocParams(indexRankingsRoute.params)}
          exampleResponse={docExample("indexRankings")}
        />

        <EndpointSection
          id="index-country"
          routeId="index-country"
          method="GET"
          path={indexCountryRoute.pathTemplate}
          description={indexCountryRoute.summary}
          parameters={toDocParams(indexCountryRoute.params)}
          exampleResponse={docExample("indexCountry")}
        />

        <EndpointSection
          id="index-history"
          routeId="index-history"
          method="GET"
          path={indexHistoryRoute.pathTemplate}
          description={indexHistoryRoute.summary}
          parameters={toDocParams(indexHistoryRoute.params)}
          exampleResponse={docExample("indexHistory")}
        />

        <EndpointSection
          id="index-by-government-type"
          routeId="index-by-government-type"
          method="GET"
          path={indexByGovernmentTypeRoute.pathTemplate}
          description={indexByGovernmentTypeRoute.summary}
          parameters={toDocParams(indexByGovernmentTypeRoute.params)}
          exampleResponse={docExample("indexByGovernmentType")}
        />

        <EndpointSection
          id="index-compare"
          routeId="index-compare"
          method="GET"
          path={indexCompareRoute.pathTemplate}
          description={indexCompareRoute.summary}
          parameters={toDocParams(indexCompareRoute.params)}
          exampleResponse={docExample("indexCompare")}
        />

        <EndpointSection
          id="index-methodology"
          routeId="index-methodology"
          method="GET"
          path={indexMethodologyRoute.pathTemplate}
          description={indexMethodologyRoute.summary}
          parameters={toDocParams(indexMethodologyRoute.params)}
          exampleResponse={docExample("indexMethodology")}
        />

        <h3>Civica Pulse, experimental</h3>
        <EndpointSection
          id="pulse-methodology"
          routeId="pulse-methodology"
          method="GET"
          path={pulseMethodologyRoute.pathTemplate}
          description={pulseMethodologyRoute.summary}
          parameters={toDocParams(pulseMethodologyRoute.params)}
          exampleResponse={docExample("pulseMethodology")}
        />

        <EndpointSection
          id="pulse-cluster-coverage"
          routeId="pulse-cluster-coverage"
          method="GET"
          path={pulseClusterCoverageRoute.pathTemplate}
          description={pulseClusterCoverageRoute.summary}
          parameters={toDocParams(pulseClusterCoverageRoute.params)}
          exampleResponse={docExample("pulseClusterCoverage")}
        />

        <EndpointSection
          id="pulse-source-coverage"
          routeId="pulse-source-coverage"
          method="GET"
          path={pulseSourceCoverageRoute.pathTemplate}
          description={pulseSourceCoverageRoute.summary}
          parameters={toDocParams(pulseSourceCoverageRoute.params)}
          exampleResponse={docExample("pulseSourceCoverage")}
        />

        <EndpointSection
          id="pulse-dimensions"
          routeId="pulse-dimensions"
          method="GET"
          path={pulseDimensionsRoute.pathTemplate}
          description={pulseDimensionsRoute.summary}
          parameters={toDocParams(pulseDimensionsRoute.params)}
          exampleResponse={docExample("pulseDimensions")}
        />

        <EndpointSection
          id="pulse-events"
          routeId="pulse-events"
          method="GET"
          path={pulseEventsRoute.pathTemplate}
          description={pulseEventsRoute.summary}
          parameters={toDocParams(pulseEventsRoute.params)}
          exampleResponse={docExample("pulseEvents")}
        />

        <EndpointSection
          id="pulse-changelog-v2"
          routeId="pulse-changelog-v2"
          method="GET"
          path={pulseChangelogRoute.pathTemplate}
          description={pulseChangelogRoute.summary}
          parameters={toDocParams(pulseChangelogRoute.params)}
          exampleResponse={docExample("pulseChangelog")}
        />
      </section>

      <section id="usage-examples" className="editorial-section">
        <h2>Usage Examples</h2>

        <h3>curl</h3>
        <CodeBlock>{`curl "${BASE_URL}/countries?continent=Europe&limit=10"
curl "${BASE_URL}/countries/us"
curl "${BASE_URL}/peer-groupings"            # peer-lens metadata
curl "${BASE_URL}/atlas/query?jurisdiction=FRA&fact_key=population&fields=fact_key,fact_value_numeric,fact_unit,source_id,observation_reference_year"`}</CodeBlock>

        <h3>JavaScript (fetch)</h3>
        <CodeBlock>{`const params = new URLSearchParams({
  table: "facts",
  jurisdiction: "FRA,DEU",
  fact_key: "population",
  fields: "jurisdiction_id,fact_value_numeric,fact_unit,source_id,observation_reference_year",
});
const res = await fetch(\`${BASE_URL}/atlas/query?\${params}\`);
const { data, rights, exclusions } = await res.json();
console.log(data, rights.sources, exclusions);`}</CodeBlock>

        <h3>Python (requests)</h3>
        <CodeBlock>{`import requests

resp = requests.get("${BASE_URL}/atlas/query", params={
    "table": "facts",
    "fact_key": "world_bank_region,world_bank_income_group",
    "status": "sovereign_state",
    "fields": "jurisdiction_id,fact_key,fact_value,source_id,observation_reference_year",
    "limit": 1000,
})
resp.raise_for_status()
for row in resp.json()["data"]:
    print(row["jurisdiction_id"], row["fact_key"], row["fact_value"])`}</CodeBlock>
      </section>

      <section id="bulk-data" className="editorial-section">
        {/* PUBLIC_CLAIM: export.atlas-release */}
        <h2>Bulk Data</h2>

        <p>
          The frozen <code>atlas-2026-07-11</code> package provides stable
          jurisdiction records and canonical facts from the immutable Q1
          snapshot, limited to CIA Factbook, Wikidata, and World Bank. Every
          fact carries its vintage label, cutoff, content hash, method, and an
          embedded source-rights row. Index, Pulse, alternates, restricted
          sources, images, constitution text, and raw publisher payloads are
          excluded.
        </p>

        <h3>Bounded frozen-release queries</h3>
        <p>
          <code>/api/v1/atlas/query</code> selects only from the checked
          release&apos;s <code>jurisdictions</code>, <code>facts</code>, and{" "}
          <code>sources</code> tables. JSON responses carry selected-column
          definitions, join and ordering rules, release hashes, source-rights
          rows where applicable, a rights-scope note, pagination, and
          machine-readable exclusion reasons. CSV uses the same filtered page
          and exposes release/schema/rights/total metadata in response headers.
          Unknown fields, filters that do not apply to the selected table, and
          out-of-range pagination fail before the artifact is read.
        </p>

        <Note>
          The query route is a projection of one immutable release, not a live
          database browser. Use the release and semantic hash in every saved
          analysis, follow <code>meta.nextOffset</code> until{" "}
          <code>meta.hasMore</code> is false, and inspect{" "}
          <code>exclusions</code> before interpreting noncoverage.
        </Note>

        <h3>
          Published case-study recipes
        </h3>
        <p>
          The{" "}
          <Link href="/methodology/case-studies">
            reproducible Atlas case studies
          </Link>{" "}
          run these exact API paths. Their checked artifact embeds every
          selected input row and rebuilds each published table byte-for-byte.
        </p>
        <Disclosure summary="The exact queries" meta={`${ATLAS_CASE_STUDY_REPORT.cases.flatMap(({ recipes }) => recipes).length} recipes`}>
        {ATLAS_CASE_STUDY_REPORT.cases.flatMap((study) =>
          study.recipes.map((recipe) => (
            <div key={`${study.id}-${recipe.id}`}>
              <p>
                <Link href={`/methodology/case-studies#${study.id}`}>
                  {study.title}
                </Link>
                {" — "}
                {recipe.label}
              </p>
              <CodeBlock>{`curl "${BASE_URL.replace("/api/v1", "")}${recipe.path}"`}</CodeBlock>
            </div>
          )),
        )}
        </Disclosure>

        <p>
          <Button
            href="/downloads/civica-atlas-2026-07-11.json.gz"
            download
          >
            Download Atlas JSON (gzip) →
          </Button>
        </p>

        <p>
          Schema <code>civica-atlas-export/v3</code> · release date{" "}
          <code>2026-07-11</code> · SHA-256{" "}
          <code>
            60556198b2ee3805f93558db47b1e5620c4f8f5cf372d6f83ebb6265fdcfa9fc
          </code>
          . The package contains its codebook, join keys, deterministic
          ordering, table counts, and source-specific terms. Its{" "}
          <a href="/downloads/civica-atlas-2026-07-11.manifest.json">
            release bill of materials
          </a>{" "}
          records file hashes and sizes, source vintages and semantic hashes,
          schema contracts, the export source commit, and tool versions.
        </p>

        <p>
          Per-country JSON and CSV downloads contain one resolver-selected
          canonical observation for each exported fact key. Alternate
          measurements, projections, and rejected rows are separate records.
        </p>

        <h3>
          Longitudinal indicator observations
        </h3>
        <p>
          <code>/api/countries/:slug/indicator-history?format=json|csv</code>{" "}
          returns source-native country-year observations with units, captured
          release lineage, value states, source terms, and a withheld-series
          manifest. Add <code>&amp;indicator=rl.est</code> to request one
          indicator. Observation rows are emitted only when the checked
          source-rights record permits public export; visible series with
          pending terms keep their values out of the download.
        </p>

        <Note>
          Every observation carries its source URL, license, dates, value type,
          lifecycle status, method, selection trace, and dispute state. Rows
          without verified public-export terms are omitted. If the selected
          canonical source is restricted, the fact is withheld instead of
          assigning a different source as canonical.
        </Note>

        <EndpointSection
          id="country-export"
          routeId="country-export"
          method="GET"
          path={countryExportRoute.pathTemplate}
          description={countryExportRoute.summary}
          parameters={toDocParams(countryExportRoute.params)}
          exampleResponse={docExample("countryExport")}
        />

        <h3>CSV header and sample row</h3>
        <CodeBlock>{renderCountryExportCsvExample()}</CodeBlock>

        <p>
          JSON and CSV use the same observation rows. The CSV{" "}
          <code>record_class</code> column distinguishes canonical, alternate,
          projection, and rejected evidence.
        </p>
      </section>

      <section id="data-sources" className="editorial-section">
        <h2>Data Sources & Licensing</h2>
        <p>
          API data is sourced from the CIA World Factbook (public domain,
          archived January 2026), Wikidata (CC0), IPU Parline, and the
          Constitute Project, among others. Public-domain and CC0 sources are
          generally reusable; IPU Parline and Constitute Project data is subject
          to their respective non-commercial licenses. Free, no-account API
          access is not itself a reuse license — see{" "}
          <Link href="/licensing#reuse">Licensing</Link> for the current,
          source-by-source posture before redistributing API data.
        </p>
      </section>

      <section id="widget-embed" className="editorial-section">
        <h2>Retired Widget Embed</h2>
        <p>
          The legacy <code>/embed/:slug</code> widget is retired. Every request,
          including requests with <code>include=ci</code> or{" "}
          <code>include=cp</code>, returns <code>410 Gone</code> and is never
          cached. Existing iframes show a short retirement notice with a link to
          the <Link href="/governance-evidence">Governance Evidence</Link>{" "}
          successor. Civica does not provide a replacement scalar Pulse score,
          rank, or live score widget. Named experimental Pulse deltas remain
          available by country from{" "}
          <code>/api/v1/pulse/:country_slug/dimensions</code>.
        </p>
      </section>
    </MethodologyLayout>
  );
}
