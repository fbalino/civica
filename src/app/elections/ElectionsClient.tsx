"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";

import { CountrySearchCombobox, type CountrySearchOption } from "@/components/CountrySearchCombobox";
import { PageHeader } from "@/components/PageHeader";
import { SectionNav } from "@/components/SectionNav";
import { SourceDotLegend } from "@/components/SourceDot";
import { Button } from "@/components/editorial/Button";
import { Disclosure } from "@/components/editorial/Disclosure";
import { Checkbox, Filters, Select } from "@/components/editorial/Field";
import { EmptyState, Notice, Note } from "@/components/editorial/Notice";
import { SectionHeader } from "@/components/editorial/SectionHeader";
import { SegmentedControl } from "@/components/editorial/SegmentedControl";
import type { CountryElectionCoverage, ElectionsPageModel, PastElection } from "@/lib/elections/page-model";
import { formatPublicNumber } from "@/lib/i18n/presentation";
import { plural } from "@/lib/text/plural";
import { ElectionSourceDot, SOURCE_SCOPE, VoteRows } from "@/components/elections/VoteRows";

const REGIONS: Record<string, readonly string[]> = {
  Africa: ["Africa"],
  Americas: ["North America", "South America"],
  Asia: ["Asia"],
  Europe: ["Europe"],
  Oceania: ["Oceania"],
};
const ALL = "all";
const TYPES = [
  { value: ALL, label: "All" },
  { value: "legislative", label: "Legislature" },
  { value: "presidential", label: "President" },
];
/** Up to here a filtered list opens by itself: it is short enough to read. */
const OPEN_UP_TO = 40;

/** Votes of one year on show at first. The rest of the year unfolds under them. */
const FIRST = 12;

/** Members of some chambers are appointed. The day they were is in the list, and is no vote. */
const isVote = ({ appointed }: PastElection) => !appointed;
/** "43 votes and 1 appointment". */
function tally(rows: readonly PastElection[], noun: string): string {
  const votes = rows.filter(isVote).length;
  const appointments = rows.length - votes;
  return [...(votes > 0 || appointments === 0 ? [plural(votes, noun)] : []), ...(appointments > 0 ? [plural(appointments, "appointment")] : [])].join(" and ");
}
const hasSeats = ({ contests = [] }: PastElection) => contests.some(({ results }) => results?.length);

const NO_COVERAGE: CountryElectionCoverage = { historicalRecords: 0, sourceDatedFuture: 0, datePassed: 0, hasProjection: false, compiledResults: 0 };

/**
 * The reader's own way into the record: one country, or the past votes by
 * year. What needs no choice, the calendar and the notes, is drawn on the
 * server and passed in.
 */
export default function ElectionsClient({
  elections,
  countryCoverage,
  next,
  record,
}: {
  /** Null when the election records could not be read. */
  elections: ElectionsPageModel | null;
  /** Checked coverage by country slug; a missing slug has no records. */
  countryCoverage: Record<string, CountryElectionCoverage>;
  next?: ReactNode;
  record?: ReactNode;
}) {
  const [country, setCountry] = useState<CountrySearchOption | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const close = () => {
    setCountry(null);
    // The button that had the focus is gone; the next country is asked for here.
    search.current?.focus();
  };
  return (
    <>
      <PageHeader
        titleId="elections-hero-title"
        title="National elections, past and next"
        description={
          <>
            Who holds the seats after each country&rsquo;s last legislative vote, how many people voted, and when the next vote is due, with
            how sure that date is.
          </>
        }
      >
        <CountrySearchCombobox fieldRef={search} placeholder="Find a country&hellip;" ariaLabel="Find a country's elections" onSelect={setCountry} />
      </PageHeader>
      <SectionNav
        items={[
          { id: "next", label: "Next votes" },
          { id: "terms", label: "Terms ending" },
          { id: "past", label: "Past votes" },
          { id: "record", label: "About this record" },
        ].filter(({ id }) => elections !== null || id === "record")}
      />
      <div className="page politics">
        {elections ? (
          <>
            <SourceDotLegend scope={SOURCE_SCOPE} dots={elections.sources} />
            <p className="sr-only" role="status">
              {country ? `Elections in ${country.name} are shown above the calendar.` : null}
            </p>
            {country ? <CountryVotes country={country} coverage={countryCoverage[country.slug] ?? NO_COVERAGE} elections={elections} onClear={close} /> : null}
            {next}
            <PastVotes elections={elections} />
          </>
        ) : (
          <Notice tone="warning">
            <p>Election records are temporarily unavailable. This does not mean that no elections are on record.</p>
          </Notice>
        )}
        {record}
      </div>
    </>
  );
}

/** Everything on record for the country a reader asked for. */
function CountryVotes({ country, coverage, elections, onClear }: { country: CountrySearchOption; coverage: CountryElectionCoverage; elections: ElectionsPageModel; onClear: () => void }) {
  const { countries, sources, upcoming, datePassed, termOver, unsettled, past } = elections;
  const mine = <Row extends { country: number }>(rows: readonly Row[]) => rows.filter((row) => countries[row.country].slug === country.slug);
  const votes = mine(past);
  const next = [
    ...mine(datePassed),
    ...mine(termOver).map((row) => ({ ...row, remark: "counted from the length of the term, which has run out; no newer vote is on record" })),
    ...mine(upcoming),
  ];
  const [open] = mine(unsettled);
  const nothing = votes.length === 0 && next.length === 0 && !open;
  return (
    <section className="politics-section" aria-label={`Elections in ${country.name}`}>
      <div className="politics-section__head">
        <h2>{country.name}</h2>
        <Button variant="secondary" size="sm" onClick={onClear}>
          Close<span className="sr-only"> {country.name}</span>
        </Button>
      </div>
      {nothing ? (
        <EmptyState title={`No election in ${country.name} is on record.`}>
          <p>Civica holds nothing it can show for this country. That does not mean it holds no elections.</p>
        </EmptyState>
      ) : (
        <>
          <Note>
            {votes.some(isVote) ? `${plural(votes.filter(isVote).length, "past vote")} on record, ${coverage.compiledResults > 0 ? "with" : "without"} seats by party` : "No past vote on record"}
            {next.length === 0 ? ". No date or estimate for the next one." : "."}
            {open ? ` ${open.text}` : null}
          </Note>
          {next.length > 0 ? (
            <ul className="next-rows">
              {next.map(({ id, votes: what, when, remark, partly, source }) => (
                <li key={id} data-source-dot-group>
                  <b>{sentenceCase(when)}</b>
                  <span>
                    {what} <ElectionSourceDot source={source === null ? null : sources[source]} />
                  </span>
                  <span>{sentenceCase(partly ? `${remark}; ${partly}` : remark)}</span>
                </li>
              ))}
            </ul>
          ) : null}
          <VoteRows rows={votes} countries={countries} sources={sources} withYear />
        </>
      )}
    </section>
  );
}

const sentenceCase = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Every past vote, folded by year. The newest year stands open. */
function PastVotes({ elections: { countries, sources, past } }: { elections: ElectionsPageModel }) {
  const [region, setRegion] = useState(ALL);
  const [type, setType] = useState(ALL);
  const [withSeats, setWithSeats] = useState(false);
  const shown = useMemo(
    () =>
      past.filter((row) => {
        const { continent } = countries[row.country];
        if (region !== ALL && !(continent && REGIONS[region].includes(continent))) return false;
        return (type === ALL || row.type === type) && (!withSeats || hasSeats(row));
      }),
    [countries, past, region, type, withSeats],
  );
  // Newest first, so each year is one run of rows.
  const years = useMemo(() => [...Map.groupBy(shown, ({ date }) => date?.slice(0, 4) ?? "Year not on record")], [shown]);
  const filtered = region !== ALL || type !== ALL || withSeats;
  const seated = past.filter(hasSeats).length;

  return (
    <section id="past" className="politics-section">
      <SectionHeader
        title="Past votes"
        dek={`${plural(past.filter(isVote).length, "vote")}, newest first. ${formatPublicNumber(seated)} show the seats each party won; for presidents Civica has the day and the turnout, not yet the winner.`}
      />
      <Filters label="Filter past votes">
        <Select label="Region" value={region} options={[{ value: ALL, label: "All regions" }, ...Object.keys(REGIONS).map((name) => ({ value: name, label: name }))]} onValueChange={setRegion} />
        <SegmentedControl ariaLabel="What was elected" value={type} options={TYPES} onChange={setType} />
        <Checkbox label="Only with seats by party" checked={withSeats} onChange={(event) => setWithSeats(event.target.checked)} />
      </Filters>
      <p className="politics-count" role="status">
        {tally(shown, "past vote")}{shown.every(isVote) ? null : " of a chamber"}
      </p>
      {years.length === 0 ? <EmptyState title={past.length === 0 ? "No past vote is on record." : "No past vote matches these filters."} /> : null}
      <div key={`${region} ${type} ${withSeats}`} className="politics-years">
        {years.map(([year, rows], i) => {
          const seats = rows.filter(hasSeats).length;
          return (
            <Disclosure
              key={year}
              open={i === 0 || (filtered && shown.length <= OPEN_UP_TO)}
              summary={<span className="politics-year">{year}</span>}
              meta={`${tally(rows, "vote")}${seats > 0 ? `, ${formatPublicNumber(seats)} with seats` : ""}`}
            >
              <VoteRows rows={rows.slice(0, FIRST)} countries={countries} sources={sources} />
              {rows.length > FIRST ? (
                <Disclosure look="line" summary={`The other ${rows.length - FIRST} in ${year}`}>
                  <VoteRows rows={rows.slice(FIRST)} countries={countries} sources={sources} />
                </Disclosure>
              ) : null}
            </Disclosure>
          );
        })}
      </div>
    </section>
  );
}
