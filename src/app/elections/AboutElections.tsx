import { Button } from "@/components/editorial/Button";
import { Disclosure } from "@/components/editorial/Disclosure";
import { SectionHeader } from "@/components/editorial/SectionHeader";
import { DATE_PASSED_LABEL } from "@/lib/elections/date-status";
import type { ElectionCoverage } from "@/lib/elections/page-model";
import { formatPublicDate } from "@/lib/i18n/presentation";

/** What the record holds, leaves out, and may be used for. */
export function AboutElections({ coverage }: { coverage: ElectionCoverage }) {
  return (
    <section id="record" className="politics-section">
      <SectionHeader title="About this record" />
      <Disclosure summary="What is here, and what is left out">
        <div className="prose-measure">
          {/* PUBLIC_CLAIM: elections.qualified-corpus */}
          <p>
            Civica checked the {coverage.baselineRows}-row baseline row by row on {formatPublicDate(coverage.asOf, "long")}. It holds{" "}
            {coverage.qualifiedEvents} elections: {coverage.legislativeJurisdictions} countries and areas have a legislative record and{" "}
            {coverage.presidentialJurisdictions} a presidential one. For most legislatures only the latest election is here.
          </p>
          <p>
            {coverage.quarantinedRows} rows are held back because their source, place, date, or status could not be settled, or because they
            repeat another row. The {coverage.projectionGroups} estimated years for parliaments, and the ones for presidents, come from the length of a term and
            are never counted as elections. A vote dated on a day the CIA World Factbook contradicts, with no result or turnout to support
            it, is left out. Kosovo and Taiwan are the {coverage.limitedRecognitionJurisdictions} places here that are not counted as sovereign states.
          </p>
        </div>
      </Disclosure>
      <Disclosure summary="How dates are given">
        <div className="prose-measure">
          <p>
            A date is the calendar day in the source, with no hour or time zone. When a day passes before Civica has a result, the vote is
            listed as &ldquo;{DATE_PASSED_LABEL}&rdquo;, because nobody here has checked whether it took place.
          </p>
        </div>
      </Disclosure>
      <Disclosure summary="How seats are shown">
        <div className="prose-measure">
          <p>
            A bar shows seats, never votes. Its full width is the sum of the seats IPU Parline gives by party, added up by Civica, which can be
            fewer than the chamber has. Turnout is International IDEA&rsquo;s share of registered voters, and it counts general elections. IPU Parline
            also dates the renewal of upper chambers that are appointed or chosen by other bodies; those have no turnout of their own here.
          </p>
        </div>
      </Disclosure>
      <Disclosure summary="Sources, licences, and downloads">
        <div className="prose-measure">
          <p>
            Legislative dates and seats: <a href="https://data.ipu.org/">IPU Parline</a>, CC BY-NC-SA 4.0. Presidential dates:{" "}
            <a href="https://www.wikidata.org/">Wikidata</a>, CC0. {coverage.turnoutRows} turnout records:{" "}
            <a href="https://www.idea.int/data-tools/data/voter-turnout-database">International IDEA</a>, CC BY-NC-SA 4.0.
          </p>
          <p>
            Civica&rsquo;s review of the reuse terms is {coverage.ipuRightsReview} for IPU and {coverage.ideaRightsReview} for IDEA. Until it is
            done, their rows and fields stay out of the download, which names what it leaves out.
          </p>
          <p className="button-row">
            <Button href="/api/v1/elections?format=csv" variant="secondary" size="sm">
              Download CSV
            </Button>
            <Button href="/api/v1/elections?format=json" variant="secondary" size="sm">
              Download JSON
            </Button>
          </p>
        </div>
      </Disclosure>
    </section>
  );
}
