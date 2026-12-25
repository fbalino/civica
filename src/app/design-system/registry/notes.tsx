import { DataValueState } from "@/components/DataValueState";
import { SourceDot } from "@/components/SourceDot";
import { Button } from "@/components/editorial/Button";
import { EmptyState, Note, Notice } from "@/components/editorial/Notice";
import { ScorePosition } from "@/components/editorial/ScorePosition";
import { Tag } from "@/components/editorial/Tag";
import { ValueOriginNote } from "@/components/provenance/ValueOriginNote";

import type { RegistryGroup } from "./types";

export const notes: RegistryGroup = {
  id: "notes",
  title: "Names, notes, and gaps",
  intro: "Short words about a thing, a page, or a value that is not there. None of them judges a country.",
  entries: [
    {
      name: "Tag",
      file: "src/components/editorial/Tag.tsx",
      purpose: "One or two words that name what something is.",
      rule: "A frame for a name: a version, a kind, “Beta”. A mark for the state of a system, a review, or a form. Never the state of a country, and never something to press.",
      examples: [
        { state: "A name", show: <Tag>Beta</Tag> },
        {
          state: "After a heading",
          show: (
            <h4>
              Civica Index <Tag>Beta</Tag>
            </h4>
          ),
        },
        {
          state: "success, warning, danger",
          show: (
            <div className="ds-row">
              <Tag tone="success">Resolved</Tag>
              <Tag tone="warning">Waiting for review</Tag>
              <Tag tone="danger">Rejected</Tag>
            </div>
          ),
        },
      ],
    },
    {
      name: "Notice",
      file: "src/components/editorial/Notice.tsx",
      purpose: "Something about the state of this page that changes how to read it.",
      rule: "A part that did not load, a form that was not sent, a count that is incomplete. If it is always true of the page, it is a Note. Give it live when it appears after something the reader did.",
      examples: [
        {
          state: "warning",
          wide: true,
          show: <Notice tone="warning">Source records are temporarily unavailable. This is an outage, not an empty result.</Notice>,
        },
        {
          state: "danger, with a title and an action",
          wide: true,
          show: (
            <Notice tone="danger" title="Your report was not sent.">
              <p>The connection was lost. Everything you wrote is still here.</p>
              <Button size="sm" variant="secondary">
                Try again
              </Button>
            </Notice>
          ),
        },
        { state: "success", wide: true, show: <Notice tone="success">Your report was received.</Notice> },
      ],
    },
    {
      name: "Note",
      file: "src/components/editorial/Notice.tsx",
      purpose: "An aside that belongs to what is above it.",
      rule: "A limit, a definition, or how something was counted. It has no colour and no box.",
      examples: [
        {
          state: "Default",
          wide: true,
          show: (
            <Note>
              Election dates have no time of day. Projections are shown by year.
            </Note>
          ),
        },
      ],
    },
    {
      name: "EmptyState",
      file: "src/components/editorial/Notice.tsx",
      purpose: "What stands where a list or a figure would be when there is none.",
      rule: "The title says what is missing. The words say why, and never turn a gap in Civica into a fact about the country. An outage is a Notice, not an EmptyState.",
      examples: [
        { state: "Title only", show: <EmptyState title="No past election is on record." /> },
        {
          state: "With the reason",
          show: (
            <EmptyState title="Civica holds no memberships for this country yet.">
              <p>This does not say that it has none.</p>
            </EmptyState>
          ),
        },
        {
          state: "With a way on",
          show: (
            <EmptyState
              title="No countries match these filters."
              action={
                <Button size="sm" variant="secondary">
                  Clear filters
                </Button>
              }
            />
          ),
        },
      ],
    },
    {
      name: "DataValueState",
      file: "src/components/DataValueState.tsx",
      purpose: "Stands in place of a value that is not there, and says which kind of absence it is.",
      rule: "Every missing value uses it: never a dash, a blank, or a zero. Absence takes the pale hatch of the charts. A disputed value is still shown.",
      examples: [
        { state: "observed: the value itself", show: <DataValueState status="observed">42</DataValueState> },
        { state: "missing", show: <DataValueState status="missing" reason="An invented reason, for this page" /> },
        { state: "unknown", show: <DataValueState status="unknown" reason="An invented reason, for this page" /> },
        { state: "not_applicable", show: <DataValueState status="not_applicable" reason="An invented reason, for this page" /> },
        { state: "not_observed", show: <DataValueState status="not_observed" reason="An invented reason, for this page" /> },
        { state: "withheld", show: <DataValueState status="withheld" reason="An invented reason, for this page" /> },
        {
          state: "disputed",
          show: (
            <DataValueState status="disputed" reason="Two sources disagree">
              3.4 million
            </DataValueState>
          ),
        },
      ],
    },
    {
      name: "ValueOriginNote",
      file: "src/components/provenance/ValueOriginNote.tsx",
      purpose: "Says that a value beside a publisher’s name is not the publisher’s own figure.",
      rule: "Required by publisher-attribution/v1 for every rank, share, sum, or rescale. The publisher’s own figure gets nothing.",
      examples: [
        {
          state: "A Civica calculation",
          show: (
            <span>
              92 / 100
              <ValueOriginNote origin={{ kind: "civica_calculation", transformationId: "conditions-hdi-fixed-bound/v2" }} />
            </span>
          ),
        },
        {
          state: "The publisher’s own figure",
          show: (
            <span>
              0.769
              <ValueOriginNote origin={{ kind: "publisher_published" }} />
            </span>
          ),
        },
      ],
    },
    {
      name: "ScorePosition",
      file: "src/components/editorial/ScorePosition.tsx",
      purpose: "Where a research-beta estimate falls on its scale, with its input-variation range.",
      rule: "Only for the Civica Index, always beside the word Beta. No grade, no colour that ranks.",
      examples: [
        {
          state: "compact, with a range",
          show: <ScorePosition value={71} lower={66} upper={76} label="Example Civica Index estimate" compact />,
        },
      ],
    },
    {
      name: "reader-states",
      file: "src/lib/atlas/surface-data-matrix.ts",
      purpose: "What a part of a page says when its records are loading, absent, broken, incomplete, old, or disputed.",
      rule: "Each state keeps its own reader meaning, and none looks like another. An outage never reads as an empty result, and a gap in Civica never reads as a fact about a country.",
      examples: [
        {
          state: "All seven, with the parts above",
          wide: true,
          show: (
            <ul className="ds-states" id="atlas-data-states">
              <li data-atlas-surface-state="loading" aria-busy="true">
                <Note>Loading current source records.</Note>
              </li>
              <li data-atlas-surface-state="empty">
                <EmptyState title="Civica holds no records of this yet.">
                  <p>This does not say that the institution or the activity does not exist.</p>
                </EmptyState>
              </li>
              <li data-atlas-surface-state="error">
                <Notice tone="warning">Source records are temporarily unavailable. This is an outage, not an empty result.</Notice>
              </li>
              <li data-atlas-surface-state="partial">
                <Notice tone="warning">Some source records are here. The one that is missing is named, not left out.</Notice>
              </li>
              <li data-atlas-surface-state="stale">
                <Note>
                  From a fixed edition <SourceDot source="cia_factbook" retrievedAt="2026-01-23" />
                </Note>
              </li>
              <li data-atlas-surface-state="disputed">
                <Notice tone="warning">
                  Reported value <DataValueState status="disputed" reason="Source records conflict." />
                </Notice>
              </li>
              <li data-atlas-surface-state="no-source">
                <Notice tone="warning">
                  Provenance <DataValueState status="unknown" reason="No usable source metadata is available." />
                </Notice>
              </li>
            </ul>
          ),
        },
      ],
    },
  ],
};
