import { Fragment, type ReactNode } from "react";

import { AgeBars, AmountBars, PartsBar, YearRun, type InlinePart, type ItemAttributes } from "@/components/charts/inline";
import { TableScroll } from "@/components/editorial/TableScroll";
import { asSet, dated, shortAmount, splitFigure, together, yearText } from "@/lib/almanac/amount";
import { LONG_TEXT, type LeadFigure } from "@/lib/almanac/build";
import { fieldLabel } from "@/lib/almanac/labels";
import type { Leaf } from "@/lib/almanac/read";
import type { AccessRow, AgesRow, AmountsRow, CompositionRow, PairRow, Part, Row, SeriesRow, SetRow, TableRow } from "@/lib/almanac/rows";
import { CHART_CATEGORICAL } from "@/lib/charts";
import { publisherColor } from "@/lib/charts/palette";
import { lowerFirst } from "@/lib/text/case";
import { factbookBasis, PrintedByFactbook, reconciledValue, type ReconciledFacts } from "./AlmanacFigure";
import { LongText, Unfold } from "./Unfold";

const FACTBOOK_COLOR = publisherColor("CIA");

/** The anchor of one value. A search finds every element that has it. */
const place = ({ id }: Leaf): ItemAttributes => ({ id, "data-fact": "" });
/** The same, for a value that has a name of its own inside its row. */
const namedPlace = (leaf: Leaf): ItemAttributes => ({ ...place(leaf), "data-item": "" });

const Year = ({ children }: { children: string }) => (children ? <span className="almanac-year"> {children}</span> : null);

const isLong = ({ text }: Leaf) => text.length > LONG_TEXT || text.split("\n").length > 2;

/** One value as the Factbook prints it, or as Civica reconciles it with the Factbook's own beneath. */
function Value({ leaf, name, facts, year = true, beneath }: {
  leaf: Leaf;
  name: string;
  facts: ReconciledFacts;
  year?: boolean;
  /** Instead of the Factbook's own figure, when that is printed again close by. */
  beneath?: ReactNode;
}) {
  const reconciled = reconciledValue(leaf, name, facts);
  if (reconciled?.byAnother) {
    return (
      <>
        {reconciled.figure} <span className="almanac-year">{reconciled.by}</span>
        {beneath ?? <PrintedByFactbook leaf={leaf} facts={facts} />}
      </>
    );
  }
  if (isLong(leaf)) return <LongText name={name}>{together(leaf.text)}</LongText>;
  const printed = dated(leaf.text);
  return (
    <>
      {reconciled ? reconciled.sourced(asSet(printed.text)) : asSet(printed.text)}
      {year ? <Year>{yearText(printed)}</Year> : null}
    </>
  );
}

const Notes = ({ leaves }: { leaves: readonly Leaf[] }) =>
  leaves.map((leaf) => (
    <div key={leaf.id} className="almanac-note" {...place(leaf)}>
      {leaf.note || !leaf.field ? null : `${fieldLabel(leaf.field)}: `}
      {isLong(leaf) ? <LongText name="note">{together(leaf.text)}</LongText> : together(leaf.text)}
    </div>
  ));

/* ── What a row draws. A lead figure uses the same pieces under its large number. ── */

/** Over a run of years: whose run it is, and in whose prices. */
const RunBy = ({ points, facts }: Pick<SeriesRow, "points"> & { facts: ReconciledFacts }) => (
  <span className="almanac-by">
    CIA World Factbook, {points[0].year} to {points[points.length - 1].year}{factbookBasis(points[points.length - 1].leaf, facts)}
  </span>
);

const Run = ({ points }: Pick<SeriesRow, "points">) =>
  points.length < 2 ? null : (
    <YearRun
      color={FACTBOOK_COLOR}
      points={points.map(({ leaf, year, value }) => ({ year, value, text: together(shortAmount(dated(leaf.text).text)), item: place(leaf) }))}
    />
  );

function Pair({ pair, percent }: Pick<PairRow, "pair" | "percent">) {
  if (percent) {
    return <AmountBars max={100} rows={pair.map(({ name, leaf, value }) => ({ name, value, text: together(shortAmount(dated(leaf.text).text)), item: namedPlace(leaf) }))} />;
  }
  return (
    <dl className="almanac-pair">
      {pair.map(({ name, leaf }) => (
        <div key={name} {...namedPlace(leaf)}>
          <dt data-name="">{name}</dt>
          <dd>{shortAmount(dated(leaf.text).text).replace(/ (?:years|deaths\/.*)$/, "")}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The year of a pair whose total does not state one. */
const pairYear = ({ total, pair }: PairRow) => (total && dated(total.text).year ? "" : (pair.map(({ leaf }) => yearText(dated(leaf.text))).find(Boolean) ?? ""));

/** Parts that come back on many pages keep one color: farmland, forest, water power, wind, fossil fuels. */
const PART_SLOTS: readonly (readonly [RegExp, number])[] = [
  [/^agricult/i, 1], [/^forest/i, 5], [/^services/i, 0], [/^industr/i, 2], [/^hydro/i, 0], [/^wind/i, 3], [/^solar/i, 1],
  [/^nuclear/i, 4], [/^fossil|^petroleum/i, 2], [/^biomass/i, 5], [/^natural gas/i, 3], [/^coal/i, 7], [/^municipal/i, 0],
];

function inlineParts(parts: readonly Part[]): InlinePart[] {
  const taken = new Set<number>();
  return parts.map(({ name, text, value, other, leaf }) => {
    const slot = PART_SLOTS.find(([pattern]) => pattern.test(name))?.[1];
    const free = slot !== undefined && !taken.has(slot);
    if (free) taken.add(slot);
    return { name: `${name.charAt(0).toUpperCase()}${name.slice(1)}`, text: asSet(text), value, other, color: free ? CHART_CATEGORICAL[slot] : undefined, item: leaf ? place(leaf) : undefined };
  });
}

/** The year every part shares, or nothing. */
const partsYear = ({ parts }: CompositionRow | AmountsRow) => {
  const years = new Set(parts.map(({ leaf }) => (leaf ? yearText(dated(leaf.text)) : "")));
  return years.size === 1 ? [...years][0] : "";
};

const RESTS: Readonly<Record<string, string>> = { "Share of GDP": "Not allocated by the source", "Share of trade": "Partners not listed" };

/** The figures Civica reconciles come before the Factbook's breakdown, which has its own year and total. */
function BreakdownHead({ row, facts }: { row: CompositionRow | AmountsRow; facts: ReconciledFacts }) {
  const own = [row.total, ...row.parts.map(({ leaf }) => leaf ?? null)].flatMap((leaf) => {
    const reconciled = leaf && reconciledValue(leaf, leaf === row.total ? row.label : fieldLabel(leaf.field), facts);
    return leaf && reconciled?.byAnother ? [{ leaf, reconciled }] : [];
  });
  const total = row.total && dated(row.total.text);
  return (
    <>
      {own.length > 0 ? (
        <p className="almanac-ledes">
          {own.map(({ leaf, reconciled }) => (
            <span key={leaf.id}>
              <b>{reconciled.figure}</b> {leaf === row.total ? null : `${fieldLabel(leaf.field).toLowerCase()} `}
              <span className="almanac-year">{reconciled.by}</span>
            </span>
          ))}
        </p>
      ) : null}
      {row.total && total ? (
        <p {...place(row.total)}>
          {own.length > 0 ? <span className="almanac-year">CIA World Factbook’s breakdown: </span> : null}
          {together(total.text)}
          <Year>{yearText(total)}</Year>
        </p>
      ) : (
        <p className="almanac-year">{own.length > 0 ? `CIA World Factbook’s breakdown. ${row.caption}` : row.caption}</p>
      )}
    </>
  );
}

/** Parts of a part. Their year is printed only when it is not the one the drawing already states. */
const Within = ({ within, year }: Pick<CompositionRow, "within"> & { year: string }) =>
  within ? (
    <p className="almanac-within">
      Of the {within.name.toLowerCase()}:{" "}
      {within.leaves.map((leaf, i) => (
        <span key={leaf.id} {...place(leaf)}>
          {i > 0 ? ", " : null}
          {fieldLabel(leaf.field).toLowerCase()} <b>{yearText(dated(leaf.text)) === year ? together(dated(leaf.text).text) : together(leaf.text)}</b>
        </span>
      ))}
    </p>
  ) : null;

function Composition({ row, facts }: { row: CompositionRow; facts: ReconciledFacts }) {
  const [what] = row.caption.split(",");
  // The names and shares above are the whole text, unless it says more in brackets.
  const inFull = row.listed && /\([^)]*[a-z]{3}/i.test(dated(row.listed.text).text) ? row.listed : null;
  return (
    <>
      <BreakdownHead row={row} facts={facts} />
      <PartsBar parts={inlineParts(row.parts)} whole={row.whole} item={row.listed && !inFull ? place(row.listed) : undefined} rest={row.rest > 0 ? (RESTS[what] ?? "Not given") : null} />
      <Within within={row.within} year={partsYear(row)} />
      {inFull ? (
        <div className="almanac-note" {...place(inFull)}>
          {isLong(inFull) ? <LongText name={`${row.label}, in full`}>In full: {together(inFull.text)}</LongText> : <>In full: {together(inFull.text)}</>}
        </div>
      ) : null}
    </>
  );
}

function Amounts({ row, facts }: { row: AmountsRow; facts: ReconciledFacts }) {
  const year = partsYear(row);
  return (
    <>
      <BreakdownHead row={row} facts={facts} />
      <AmountBars
        max={row.caption.startsWith("Share") ? 100 : undefined}
        rows={row.parts.map(({ name, text, value, leaf }) => ({
          name: `${name.charAt(0).toUpperCase()}${name.slice(1)}`,
          value,
          text: <>{asSet(text)}{!year && leaf ? <Year>{yearText(dated(leaf.text))}</Year> : null}</>,
          item: leaf ? place(leaf) : undefined,
        }))}
      />
      <Within within={row.within} year={partsYear(row)} />
    </>
  );
}

const Ages = ({ row }: { row: AgesRow }) => (
  <>
    <p className="almanac-year">People by age and sex{row.year ? `, ${row.year}` : ""}</p>
    <AgeBars groups={row.groups.toReversed().map(({ leaf, ...group }) => ({ ...group, item: place(leaf) }))} />
  </>
);

const Access = ({ row }: { row: AccessRow }) => (
  <>
    <p className="almanac-year">Share of people with {/sanitation/i.test(row.label) ? "improved facilities" : "an improved source"}{row.year ? `, ${row.year}` : ""}</p>
    <AmountBars
      max={100}
      rows={row.groups.map(({ name, leaf, value, without }) => ({
        name,
        value,
        text: together(shortAmount(dated(leaf.text).text)),
        aside: without ? <span {...place(without)}>{shortAmount(dated(without.text).text)} without</span> : undefined,
        item: place(leaf),
      }))}
    />
    {row.missing.length > 0 ? (
      <p className="almanac-year">
        No figure in the Factbook:{" "}
        {row.missing.map(({ name, leaves }, i) => (
          <Fragment key={name}>
            {i > 0 ? ", " : null}
            {leaves.reduceRight<ReactNode>((inside, leaf) => <span {...place(leaf)}>{inside}</span>, lowerFirst(name))}
          </Fragment>
        ))}
      </p>
    ) : null}
  </>
);

/** Short whole numbers stand in a line; everything else is a small list. */
function SetOfValues({ row, facts }: { row: SetRow; facts: ReconciledFacts }) {
  const counts = row.items.filter(({ leaf }) => /^\d{1,3}$/.test(dated(leaf.text).text));
  const line = counts.length > 3 ? counts : [];
  const rest = row.items.filter((item) => !line.includes(item));
  return (
    <>
      {line.length > 0 ? (
        <dl className="almanac-counts">
          {line.map(({ label, leaf }) => (
            <div key={leaf.id} {...namedPlace(leaf)}>
              <dt data-name="">{label}{row.year ? null : <Year>{yearText(dated(leaf.text))}</Year>}</dt>
              <dd>{dated(leaf.text).text}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {rest.length > 0 ? (
        <dl className="almanac-set">
          {rest.map(({ label, leaf }) => (
            <div key={leaf.id} {...namedPlace(leaf)} data-wide={leaf.text.length > 62 ? "" : undefined}>
              <dt data-name="" className={label === row.label ? "sr-only" : undefined}>{label}</dt>
              <dd><Value leaf={leaf} name={`${row.label}, ${label}`} facts={facts} year={!row.year} /></dd>
            </div>
          ))}
        </dl>
      ) : null}
    </>
  );
}

/** What stands on the right of a row. */
function RowBody({ row, facts }: { row: Row; facts: ReconciledFacts }): ReactNode {
  switch (row.kind) {
    case "text":
      return <div {...place(row.leaf)}><Value leaf={row.leaf} name={row.label} facts={facts} /></div>;
    case "series": {
      const latest = row.points[row.points.length - 1].leaf;
      const several = row.points.length > 1;
      return (
        <div className="almanac-series">
          <div {...(several ? null : place(latest))}>
            <Value leaf={latest} name={row.label} facts={facts} beneath={several ? <RunBy points={row.points} facts={facts} /> : undefined} />
          </div>
          <Run points={row.points} />
        </div>
      );
    }
    case "pair":
      return (
        <>
          {row.total ? <div {...place(row.total)}><Value leaf={row.total} name={row.label} facts={facts} beneath={<PrintedByFactbook leaf={row.total} facts={facts} bySex />} /></div> : null}
          <Year>{pairYear(row)}</Year>
          <Pair pair={row.pair} percent={row.percent} />
        </>
      );
    case "ages":
      return <Ages row={row} />;
    case "access":
      return <Access row={row} />;
    case "composition":
      return <Composition row={row} facts={facts} />;
    case "amounts":
      return <Amounts row={row} facts={facts} />;
    case "set":
      return <SetOfValues row={row} facts={facts} />;
    case "table":
      return null;
  }
}

/** One row of a theme: its name on the left, what the Factbook prints on the right. */
export function AlmanacRow({ row, facts, unnamed = false, children }: {
  row: Row;
  facts: ReconciledFacts;
  /** The heading above already says its name. */
  unnamed?: boolean;
  /** Said under the value, before the notes. */
  children?: ReactNode;
}) {
  return (
    <div className="almanac-row" id={row.id} data-row="" data-kind={row.kind} data-unnamed={unnamed ? "" : undefined}>
      <dt className={unnamed ? "sr-only" : undefined}>
        <span data-label="">{row.label}</span>
        {row.kind === "set" && row.year ? <Year>{row.year}</Year> : null}
      </dt>
      <dd>
        <RowBody row={row} facts={facts} />
        {children}
        <Notes leaves={row.notes} />
      </dd>
    </div>
  );
}

/** Entries side by side. Addresses and telephone numbers stay folded until they are asked for. */
export function AlmanacTable({ row, facts }: { row: TableRow; facts: ReconciledFacts }) {
  const table = (
    <TableScroll>
      <table className="almanac-table">
        <thead>
          <tr>
            <th scope="col"><span className="sr-only">Field</span></th>
            {row.columns.map((column) => <th key={column} scope="col">{column}</th>)}
          </tr>
        </thead>
        <tbody>
          {row.rows.map(({ label, cells }) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              {cells.map((leaf, i) =>
                leaf ? (
                  <td key={leaf.id} data-column={row.columns[i]} {...place(leaf)}><Value leaf={leaf} name={`${label}, ${row.columns[i]}`} facts={facts} /></td>
                ) : (
                  <td key={i} data-column={row.columns[i]} className="almanac-year">Not given</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </TableScroll>
  );
  return (
    <div className="almanac-wide" id={row.id} data-row="">
      {row.folded ? (
        <Unfold heading={5} closedLabel={<span data-label="">{row.label}</span>}>{table}</Unfold>
      ) : (
        <>
          <h5 data-label="">{row.label}</h5>
          {table}
        </>
      )}
      <Notes leaves={row.notes} />
    </div>
  );
}

/** A drawing that opens a subject, under its own small heading. */
export function AlmanacFeature({ row, facts }: { row: Row; facts: ReconciledFacts }) {
  return (
    <div className="almanac-feature" id={row.id} data-row="">
      <dt data-label="">{row.label}</dt>
      <dd>
        <RowBody row={row} facts={facts} />
        <Notes leaves={row.notes} />
      </dd>
    </div>
  );
}

/** One of the few figures that say most about a subject, set large, with everything that belongs to it. */
export function AlmanacLead({ figure: { title, leaf, row }, facts }: { figure: LeadFigure; facts: ReconciledFacts }) {
  const reconciled = reconciledValue(leaf, title, facts);
  const printed = dated(leaf.text);
  const [figure, unit] = reconciled?.byAnother ? [null, ""] : splitFigure(printed.text);
  // What follows a number is its unit and stays with it. What follows a date is a remark.
  const measured = /\d/.test(figure?.charAt(0) ?? "") || /^[-−$]/.test(figure ?? "");
  const beside = reconciled?.byAnother ? reconciled.by : [measured ? "" : together(unit), yearText(printed)].filter(Boolean).join(", ");
  return (
    <div className="almanac-lead" id={row.id === leaf.id ? undefined : row.id} data-row="">
      <dt data-label="">{title}</dt>
      <dd>
        {/* In a run of years the value is printed again over its own year, and that one is the anchor. */}
        <div {...(row.kind === "series" && row.points.length > 1 ? null : place(leaf))}>
          <b data-long={(figure?.length ?? 0) > 16 ? "" : undefined}>
            {figure === null ? reconciled?.figure : reconciled ? reconciled.sourced(asSet(figure), measured ? together(unit) : null) : asSet(figure)}
            {!reconciled && measured && unit ? <span className="source-figure__unit"> {together(unit)}</span> : null}
          </b>
          {beside ? <span className="almanac-by">{beside}</span> : null}
          {!reconciled?.byAnother ? null : row.kind === "series" && row.points.length > 1 ? <RunBy points={row.points} facts={facts} /> : <PrintedByFactbook leaf={leaf} facts={facts} bySex={row.kind === "pair"} />}
        </div>
        {row.kind === "series" ? <Run points={row.points} /> : null}
        {row.kind === "pair" ? <Pair pair={row.pair} percent={row.percent} /> : null}
        {row.kind === "set" && row.items.length > 1 ? (
          <dl className="almanac-mates">
            {row.items.filter((item) => item.leaf !== leaf).map((item) => (
              <div key={item.leaf.id} {...namedPlace(item.leaf)}>
                <dt data-name="">{item.label}</dt>
                <dd><Value leaf={item.leaf} name={`${title}, ${item.label}`} facts={facts} year={yearText(dated(item.leaf.text)) !== yearText(printed)} /></dd>
              </div>
            ))}
          </dl>
        ) : null}
        <Notes leaves={row.notes} />
      </dd>
    </div>
  );
}
