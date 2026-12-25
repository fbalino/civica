import { DataTable, Table, type Column } from "@/components/editorial/DataTable";
import { BarCell } from "@/components/charts/distribution";

import { PaginationDemo, ShowMoreDemo } from "./table-demos";
import type { RegistryGroup } from "./types";

interface Place {
  name: string;
  people: number | null;
  area: number;
  capital: string;
  legislature: string;
}

/** Invented places, so nobody reads this page as data. */
const PLACES: Place[] = [
  { name: "Arvenia", people: 48_200_000, area: 512_000, capital: "Port Sel", legislature: "Two chambers, both elected on one day every four years" },
  { name: "Brask", people: 9_100_000, area: 87_400, capital: "Brask", legislature: "One chamber" },
  { name: "Republic of the Eastern Corran Islands", people: null, area: 1_240, capital: "Tamm", legislature: "One chamber, half of it renewed every two years" },
  { name: "Dellmark", people: 61_700_000, area: 340_100, capital: "Osten", legislature: "Two chambers; the upper one is appointed" },
];
const count = new Intl.NumberFormat("en-US");

const COLUMNS: Column<Place>[] = [
  { id: "name", label: "Country", sortValue: (row) => row.name, cell: (row) => row.name },
  { id: "people", label: "People", numeric: true, absent: "not_observed", meta: "in 2025", sortValue: (row) => row.people, cell: (row) => row.people && count.format(row.people) },
  { id: "area", label: "Area", numeric: true, meta: "km²", priority: 2, sortValue: (row) => row.area, cell: (row) => count.format(row.area) },
  { id: "capital", label: "Capital", priority: 3, sortValue: (row) => row.capital, cell: (row) => row.capital },
  { id: "legislature", label: "Legislature", priority: 3, cell: (row) => row.legislature },
];

const SIDE_BY_SIDE = [
  { name: "Capital", a: "Port Sel", b: "Osten" },
  { name: "Legislature", a: PLACES[0].legislature, b: PLACES[3].legislature },
];

const table = { rows: PLACES, rowKey: (row: Place) => row.name };

export const tables: RegistryGroup = {
  id: "tables",
  title: "Tables",
  intro: "One table for the whole site, and what goes with a long one.",
  entries: [
    {
      name: "DataTable",
      file: "src/components/editorial/DataTable.tsx",
      purpose: "Rows of the same kind of thing, one value to a cell.",
      rule: "The first column names the row. Give a column a priority and it leaves first where there is no room; a reader can bring it back. Figures scroll sideways on a phone under a name that stays. Words use narrow=“stack”. An empty cell says which kind of absence it is. More than about thirty countries need findCountry.",
      examples: [
        {
          state: "Ordered by a heading, with one row the page is about",
          wide: true,
          show: <DataTable {...table} caption="Four invented countries" columns={COLUMNS} sort={{ by: "people", direction: "descending" }} selected="Brask" />,
        },
        {
          state: "Not enough room: two columns have left",
          show: (
            <div className="ds-narrow">
              <DataTable {...table} caption="In a narrow column" columns={COLUMNS} />
            </div>
          ),
        },
        {
          state: "stack, for words on a phone",
          show: (
            <div className="ds-narrow">
              <DataTable
                {...table}
                caption="Legislatures"
                narrow="stack"
                columns={COLUMNS.filter(({ id }) => id !== "area").map((column) => ({ ...column, priority: 1 }))}
              />
            </div>
          ),
        },
        {
          state: "columns, for two or three things side by side",
          wide: true,
          show: <DataTable caption="Two invented countries" narrow="columns" rows={SIDE_BY_SIDE} rowKey={(row) => row.name} columns={[{ id: "name", label: "What is compared", cell: (row) => row.name }, { id: "a", label: "Arvenia", cell: (row) => row.a }, { id: "b", label: "Dellmark", cell: (row) => row.b }]} />,
        },
        {
          state: "The same on a phone",
          show: (
            <div className="ds-narrow">
              <DataTable caption="Two invented countries, narrow" narrow="columns" rows={SIDE_BY_SIDE} rowKey={(row) => row.name} columns={[{ id: "name", label: "What is compared", cell: (row) => row.name }, { id: "a", label: "Arvenia", cell: (row) => row.a }, { id: "b", label: "Dellmark", cell: (row) => row.b }]} />
            </div>
          ),
        },
        {
          state: "limit: the first rows, and a way to the rest",
          show: <DataTable {...table} caption="The largest two" compact columns={COLUMNS.slice(0, 2)} sort={{ by: "people", direction: "descending" }} limit={{ rows: 2, noun: "countries" }} />,
        },
        {
          state: "limit with keep: the rest is in the page, out of sight",
          show: <DataTable {...table} caption="The largest two, with all four in the page" compact columns={COLUMNS.slice(0, 2)} sort={{ by: "people", direction: "descending" }} limit={{ rows: 2, noun: "countries", keep: true }} />,
        },
        {
          state: "findCountry: a search brings one row to the top, also from out of sight",
          wide: true,
          show: <DataTable {...table} caption="Invented countries to look through" columns={COLUMNS.slice(0, 4)} sort={{ by: "name", direction: "ascending" }} limit={{ rows: 2, noun: "countries", keep: true }} findCountry />,
        },
      ],
    },
    {
      name: "Table",
      file: "src/components/editorial/DataTable.tsx",
      purpose: "The same look for a table written out by hand.",
      rule: "For merged headings, totals, or Markdown. Anything that is a list of records is a DataTable. Marks from the chart kit may stand in a cell.",
      examples: [
        {
          state: "With bars, a total, and compact rows",
          show: (
            <Table compact>
              <caption>Seats in an invented chamber</caption>
              <thead>
                <tr>
                  <th scope="col">Party</th>
                  <th scope="col" className="num">
                    Seats
                  </th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["Civic Alliance", 58],
                  ["National Union", 31],
                ].map(([party, seats]) => (
                  <tr key={party}>
                    <th scope="row">{party}</th>
                    <td className="num">
                      <BarCell value={Number(seats)} max={58}>
                        {seats}
                      </BarCell>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">Together</th>
                  <td className="num">89</td>
                </tr>
              </tfoot>
            </Table>
          ),
        },
      ],
    },
    {
      name: "Pagination",
      file: "src/components/editorial/Pagination.tsx",
      purpose: "Moves through a list too long for one page.",
      rule: "When each page has its own address or is fetched on its own. Nothing is drawn when there is one page.",
      examples: [
        { state: "Between pages, and at both ends", show: <PaginationDemo /> },
      ],
    },
    {
      name: "ShowMore",
      file: "src/components/editorial/Pagination.tsx",
      purpose: "Brings the rest of a list into place, and says how much is on show.",
      rule: "When the whole list is already here. DataTable has it built in as limit.",
      examples: [{ state: "Until everything is on show", show: <ShowMoreDemo /> }],
    },
  ],
};
