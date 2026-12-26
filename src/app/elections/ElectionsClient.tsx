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
import { InfoNote } from "@/components/sources/InfoNote";
import type { ElectionsPageModel, PastElection } from "@/lib/elections/page-model";
import { formatPublicNumber } from "@/lib/i18n/presentation";
import { regionOf, REGIONS } from "@/lib/jurisdictions/regions";
import { capital } from "@/lib/text/case";
import { plural } from "@/lib/text/plural";
import { ElectionSourceDot, SOURCE_SCOPE, VoteRows } from "@/components/elections/VoteRows";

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
/** "43 elections and 1 appointment". */
function tally(rows: readonly PastElection[], noun: string): string {
  const votes = rows.filter(isVote).length;
  const appointments = rows.length - votes;
  return [...(votes > 0 || appointments === 0 ? [plural(votes, noun)] : []), ...(appointments > 0 ? [plural(appointments, "appointment")] : [])].join(" and ");
}
const hasSeats = ({ contests = [] }: PastElection) => contests.some(({ results }) => results?.length);

/**
 * The reader's own way into the record: one country, or the past votes by
 * year. What needs no choice, the calendar and the notes, is drawn on the
 * server and passed in.
 */
export default function ElectionsClient({
  elections,
  countriesWithCompiledResults,
  next,
  record,
}: {
  /** Null when the election records could not be read. */
  elections: ElectionsPageModel | null;
  /** Slugs that have at least one qualified election row with compiled results. */
  countriesWithCompiledResults: readonly string[];
  next?: ReactNode;
  record?: ReactNode;
}) {
  const compiledResults = useMemo(() => new Set(countriesWithCompiledResults), [countriesWithCompiledResults]);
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
        title="Elections"
        description={
          <>
            When each country votes next, and the results of its last elections.
          </>
        }
      >
        <CountrySearchCombobox fieldRef={search} placeholder="Find a country&hellip;" ariaLabel="Find a country's elections" onSelect={setCountry} />
      </PageHeader>
      <SectionNav
        items={[
          { id: "next", label: "Upcoming" },
          { id: "terms", label: "Year only" },
          { id: "past", label: "Past elections" },
          { id: "record", label: "About the data" },
        ].filter(({ id }) => elections !== null || id === "record")}
      />
      <div className="page politics">
        {elections ? (
          <>
            <SourceDotLegend scope={SOURCE_SCOPE} dots={elections.sources} />
            <p className="sr-only" role="status">
              {country ? `Elections in ${country.name} are shown above the calendar.` : null}
            </p>
            {country ? <CountryVotes country={country} hasCompiledResults={compiledResults.has(country.slug)} elections={elections} onClear={close} /> : null}
            {next}
            <PastVotes elections={elections} />
          </>
        ) : (
          <Notice tone="warning">
            <p>Election data is temporarily unavailable. This does not mean that there were no elections.</p>
          </Notice>
        )}
        {record}
      </div>
    </>
  );
}

/** Everything Civica has for the country a reader asked for. */
function CountryVotes({ country, hasCompiledResults, elections, onClear }: { country: CountrySearchOption; hasCompiledResults: boolean; elections: ElectionsPageModel; onClear: () => void }) {
  const { countries, sources, upcoming, datePassed, termOver, unsettled, past } = elections;
  const mine = <Row extends { country: number }>(rows: readonly Row[]) => rows.filter((row) => countries[row.country].slug === country.slug);
  const votes = mine(past);
  const next = [
    ...mine(datePassed),
    ...mine(termOver).map((row) => ({ ...row, remark: "estimated from the length of the term, which has ended; there is no newer election in Civica’s data" })),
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
        <EmptyState title={`No election data for ${country.name}`}>
          <p>That does not mean the country holds no elections.</p>
        </EmptyState>
      ) : (
        <>
          <Note>
            {votes.some(isVote) ? `${plural(votes.filter(isVote).length, "past election")}, ${hasCompiledResults ? "with" : "without"} seats by party` : "No past elections in Civica’s data"}
            {next.length === 0 ? ". There is no date or estimate for the next one." : "."}
            {open ? ` ${open.text}` : null}
          </Note>
          {next.length > 0 ? (
            <ul className="next-rows">
              {next.map(({ id, votes: what, when, remark, partly, source }) => (
                <li key={id} data-source-dot-group>
                  <b>{capital(when)}</b>
                  <span>
                    {what} <ElectionSourceDot source={source === null ? null : sources[source]} />
                  </span>
                  <span>{capital(partly ? `${remark}; ${partly}` : remark)}</span>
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

/** Every past election, folded by year. The newest year stands open. */
function PastVotes({ elections: { countries, sources, past } }: { elections: ElectionsPageModel }) {
  const [region, setRegion] = useState(ALL);
  const [type, setType] = useState(ALL);
  const [withSeats, setWithSeats] = useState(false);
  const shown = useMemo(
    () =>
      past.filter((row) => {
        const { continent } = countries[row.country];
        if (region !== ALL && regionOf(continent) !== region) return false;
        return (type === ALL || row.type === type) && (!withSeats || hasSeats(row));
      }),
    [countries, past, region, type, withSeats],
  );
  // Newest first, so each year is one run of rows.
  const years = useMemo(() => [...Map.groupBy(shown, ({ date }) => date?.slice(0, 4) ?? "Year unknown")], [shown]);
  const filtered = region !== ALL || type !== ALL || withSeats;
  const seated = past.filter(hasSeats).length;

  return (
    <section id="past" className="politics-section">
      <SectionHeader
        title={
          <>
            Past elections{" "}
            <InfoNote label="About past elections">
              <p>For presidents, this list gives the day and the turnout; the country’s page gives the result where the CIA World Factbook has one.</p>
            </InfoNote>
          </>
        }
        dek={`${plural(past.filter(isVote).length, "election")}, newest first; ${formatPublicNumber(seated)} show the seats each party won.`}
      />
      <Filters label="Filter past elections">
        <Select label="Region" value={region} options={[{ value: ALL, label: "All regions" }, ...REGIONS.map((name) => ({ value: name, label: name }))]} onValueChange={setRegion} />
        <SegmentedControl ariaLabel="What was elected" value={type} options={TYPES} onChange={setType} />
        <Checkbox label="Only with seats by party" checked={withSeats} onChange={(event) => setWithSeats(event.target.checked)} />
      </Filters>
      <p className="politics-count" role="status">
        {tally(shown, "past election")}{shown.every(isVote) ? null : " of a chamber"}
      </p>
      {years.length === 0 ? <EmptyState title={past.length === 0 ? "No past elections in Civica’s data." : "No past election matches these filters."} /> : null}
      <div key={`${region} ${type} ${withSeats}`} className="politics-years">
        {years.map(([year, rows], i) => {
          const seats = rows.filter(hasSeats).length;
          return (
            <Disclosure
              key={year}
              open={i === 0 || (filtered && shown.length <= OPEN_UP_TO)}
              summary={<span className="politics-year">{year}</span>}
              meta={`${tally(rows, "election")}${seats > 0 ? `, ${formatPublicNumber(seats)} with seats` : ""}`}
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
