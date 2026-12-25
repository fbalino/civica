"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { CountryFlag } from "@/components/CountryFlag";
import { useLandedSection } from "@/hooks/useLandedSection";
import type { JurisdictionStatusLabel } from "@/lib/jurisdictions/status-presentation";
import { comparePublicLabels } from "@/lib/i18n/presentation";
import { REGIME_CLASSES } from "@/lib/charts/palette";
import { ClassMark } from "./ClassMark";
import { filedUnder, LetterPicker } from "./LetterPicker";
import "./country-directory.css";

export interface CountryDirectoryEntry {
  id?: string | number;
  slug: string;
  name: string;
  iso2: string | null;
  continent?: string | null;
  status?: JurisdictionStatusLabel;
  /** The class a publisher gives it, shown as a mark instead of the flag. Null: the publisher gives none. */
  classed?: { label: string; color: string; round?: boolean } | null;
}

interface CountryDirectoryProps {
  countries: ReadonlyArray<CountryDirectoryEntry>;
  hrefPrefix: string;
  /** The list is the result of a search or a filter: a phone then shows all of it instead of one letter. */
  filtered?: boolean;
  /** Who gives the classes, for the key over the list: "V-Dem". Only with `classed` entries. */
  classedBy?: string;
  /** The year the classes are for, for the same key: "2022". */
  classedFor?: string;
}

/**
 * The unmarked default of the directory. UN member states are the baseline
 * case, so repeating their label 193 times is noise; every OTHER status
 * (observer state, dependency, associated state, disputed, special area)
 * stays visibly labeled per jurisdiction-status/v1, and the full sourced
 * status disclosure lives on each profile.
 */
const DEFAULT_STATUS_LABEL = "UN member state";

const anchorOf = (letter: string) => `country-letter-${letter}`;
const filingName = (name: string) => name.replace(/^The /, "");

/** The key lists the classes as their publisher does. */
const publisherOrder = (label: string) => REGIME_CLASSES.findIndex((each) => each.label === label);

/**
 * The A to Z of countries, for every page that browses them. The caller owns
 * filtering and where a name leads. On a wide page the letters lead down the
 * list; on a phone they show one letter at a time, so the list stays short.
 */
export function CountryDirectory({ countries, hrefPrefix, filtered = false, classedBy, classedFor }: CountryDirectoryProps) {
  const groups = useMemo(() => Map.groupBy([...countries].sort((a, b) => comparePublicLabels(filingName(a.name), filingName(b.name))), ({ name }) => filedUnder(name)), [countries]);
  const letters = useMemo(() => new Set(groups.keys()), [groups]);
  const [picked, setPicked] = useState("A");
  const letter = letters.has(picked) ? picked : ([...letters][0] ?? "A");
  const classes = new Map(countries.flatMap(({ classed }) => (classed ? [[classed.label, classed] as const] : [])));
  const browsing = !filtered && letters.size > 1;
  const landed = useLandedSection(useMemo(() => [...letters].map(anchorOf), [letters]));

  return (
    <div className="country-directory" data-one-letter={browsing ? "" : undefined}>
      {browsing ? (
        <>
          <div className="country-directory__letters" data-for="wide">
            <LetterPicker label="Countries by first letter" available={letters} hrefFor={(each) => `#${anchorOf(each)}`} current={[...letters].find((each) => anchorOf(each) === landed)} />
          </div>
          <div className="country-directory__letters" data-for="phone">
            <LetterPicker label="Countries by first letter" available={letters} value={letter} onChange={setPicked} />
          </div>
        </>
      ) : null}
      {classedBy && classes.size > 0 ? (
        <ul className="country-directory__key" aria-label={`Classes by ${classedBy}`}>
          {[...classes.values()].sort((a, b) => publisherOrder(a.label) - publisherOrder(b.label)).map(({ label, color, round }) => (
            <li key={label}><ClassMark color={color} round={round} /> {label}</li>
          ))}
          <li><ClassMark color={null} /> No {classedBy} class on record</li>
          {classedFor ? <li>Classes for {classedFor}</li> : null}
        </ul>
      ) : null}
      {[...groups].map(([each, entries]) => (
        <section
          key={each}
          id={browsing ? anchorOf(each) : undefined}
          className="country-directory__group"
          aria-label={`Countries starting with ${each}`}
          data-picked={each === letter ? "" : undefined}
        >
          <p className="country-directory__letter" aria-hidden="true">{each}</p>
          <ul className="country-directory__entries">
            {entries.map((country) => {
              const statusLabel = country.status && country.status.label !== DEFAULT_STATUS_LABEL ? country.status.label : null;
              return (
                <li key={country.id ?? country.slug}>
                  <Link href={`${hrefPrefix}/${encodeURIComponent(country.slug)}`} className="country-directory__item" data-apart={country.status && country.status.type !== "sovereign_state" ? "" : undefined} prefetch={false}>
                    {country.classed === undefined ? (
                      <CountryFlag className="country-directory__flag" iso2={country.iso2} size={20} decorative />
                    ) : (
                      <ClassMark color={country.classed?.color ?? null} round={country.classed?.round} />
                    )}
                    <span className="country-directory__name">
                      <span className="country-directory__label">{country.name}</span>
                      {country.classed ? <span className="sr-only">, {country.classed.label}</span> : null}
                      {statusLabel ? (
                        <span className="country-directory__status">
                          <span className="sr-only">, </span>
                          {statusLabel}
                        </span>
                      ) : null}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
