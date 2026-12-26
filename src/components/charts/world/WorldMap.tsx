import { Fragment, type ReactNode } from "react";

import { comparePublicLabels } from "@/lib/i18n/presentation";
import { ChartFigure, type FigureText } from "../ChartFigure";
import { ByLayer, LayerChoice } from "./LayerChoice";
import type { MapLayer } from "./layers";
import type { WorldView } from "./layout";
import { MapExplorer, type ExplorerLayer } from "./MapExplorer";
import { MapCaveats, MapDrawingNote } from "./MapNotes";
import type { MapPlace } from "./MapStage";

export interface MapCountry {
  iso3: string;
  name: string;
  /** Its page, linked from the reading and the table. */
  href?: string;
  /** Colored and listed, but left out of every count, as with Taiwan among sovereign states. */
  uncounted?: boolean;
  /** For a page about the map: more about the country, in a reading that is then a band under the map. */
  facts?: MapPlace["facts"];
}

const filed = (name: string) => name.replace(/^The /, "");
/** "The Bahamas" is filed under B, as in the directory. */
export const byName = (a: { name: string }, b: { name: string }) => comparePublicLabels(filed(a.name), filed(b.name));

export const countryCell = ({ name, href }: MapCountry): ReactNode => (href ? <a href={href}>{name}</a> : name);

export interface WorldMapProps extends Omit<FigureText, "source"> {
  /** Anything to say after the sources of the layers. */
  source?: ReactNode;
  /** Every country the map speaks about. The rest of the land is drawn plain. */
  countries: readonly MapCountry[];
  /** What the counted countries are, such as "Sovereign states". */
  scopeLabel: string;
  /** The first one is shown first, unless `defaultLayer` names another. */
  layers: readonly [MapLayer, ...MapLayer[]];
  defaultLayer?: string;
  defaultView?: WorldView;
  /** @deprecated Nothing reads it: every view fits its pane. */
  focus?: string;
  defaultSelected?: string;
  /** Where a country can be compared with others: this and the last part of its address make the link. "/compare?c=" */
  compareAt?: string;
  /** Query parameter that keeps the layer in the address, so that a link opens on it. */
  layerParam?: string;
}

const MISSING = "missing";

const classOf = (layer: MapLayer, iso3: string) => layer.classes.find(({ key }) => key === layer.values[iso3]);
const labelOf = (layer: MapLayer, iso3: string) => classOf(layer, iso3)?.label ?? layer.missingLabel ?? "No data";

/**
 * The world by one publisher's classes at a time, with the counts of each and a
 * table of every layer. The table and the readings hold all layers, so the
 * source line names the publisher of each.
 */
export function WorldMap({ countries, scopeLabel, layers, defaultLayer, defaultView, defaultSelected, layerParam, compareAt, notes, about, source, ...text }: WorldMapProps) {
  const sorted = [...countries].sort(byName);
  const explorerLayers = layers.map((layer): ExplorerLayer => {
    const count = (key: string | undefined) => sorted.filter(({ iso3, uncounted }) => !uncounted && classOf(layer, iso3)?.key === key).length;
    return {
      id: layer.id,
      label: layer.label,
      title: layer.finding?.title,
      entries: [
        ...layer.classes.map(({ key, label, color, round }) => ({ id: key, label, fill: color, round, count: count(key) })),
        ...(sorted.some(({ iso3 }) => !classOf(layer, iso3)) ? [{ id: MISSING, label: layer.missingLabel ?? "No data", fill: "hatch", count: count(undefined) }] : []),
      ],
      groups: Object.fromEntries(sorted.map(({ iso3 }) => [iso3, classOf(layer, iso3)?.key ?? MISSING])),
    };
  });
  const places: MapPlace[] = sorted.map(({ iso3, name, href, uncounted, facts }) => ({
    iso3,
    name,
    href,
    facts,
    rows: layers.map((layer) => ({ label: layer.subject, value: labelOf(layer, iso3) })),
    note: uncounted ? "Not in the counts." : undefined,
  }));
  const [first] = layers;
  const wordsOf = (part: "title" | "about") => Object.fromEntries(layers.map(({ id, finding }) => [id, finding?.[part] ?? (part === "title" ? text.title : text.description)]));
  const figure = (
    <ChartFigure
      {...text}
      heading={first.finding ? <ByLayer words={wordsOf("title")} /> : undefined}
      description={first.finding ? <ByLayer words={wordsOf("about")} /> : text.description}
      source={
        <>
          {layers.map(({ id, label, source: publisher }) => (
            <Fragment key={id}>{layers.length > 1 ? `${label}. ` : null}{publisher} </Fragment>
          ))}
          {source}
        </>
      }
      notes={countries.some(({ uncounted }) => uncounted) || notes ? <><MapCaveats countries={countries} />{notes}</> : undefined}
      about={
        <>
          {about}
          <p>Civica counted the {scopeLabel.toLowerCase()} in each class.</p>
          <MapDrawingNote />
        </>
      }
      table={{
        columns: [{ label: "Country" }, ...layers.map(({ label }) => ({ label }))],
        rows: sorted.map((country) => ({ id: country.iso3, cells: [countryCell(country), ...layers.map((layer) => labelOf(layer, country.iso3))] })),
      }}
    >
      <MapExplorer
        label={text.title}
        places={places}
        layers={explorerLayers}
        totalLabel={scopeLabel}
        defaultView={defaultView}
        compareAt={compareAt}
        defaultSelected={defaultSelected}
      />
    </ChartFigure>
  );
  return <LayerChoice layers={layers.map(({ id }) => id)} first={defaultLayer ?? first.id} param={layerParam}>{figure}</LayerChoice>;
}
