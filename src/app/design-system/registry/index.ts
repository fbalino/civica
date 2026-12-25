import { actions } from "./actions";
import { almanac } from "./almanac";
import { controls } from "./controls";
import { country } from "./country";
import { distribution } from "./distribution";
import { facts } from "./facts";
import { figures } from "./figures";
import { floating } from "./floating";
import { notes } from "./notes";
import { pages } from "./pages";
import { power } from "./power";
import { rows } from "./rows";
import { site } from "./site";
import { sources } from "./sources";
import { tables } from "./tables";
import { time } from "./time";
import type { GroupId } from "./order";
import type { RegistryGroup } from "./types";
import { world } from "./world";

/** Every group, by the last part of its address under `/design-system`. */
export const REGISTRY: Readonly<Record<GroupId, RegistryGroup>> = {
  actions,
  almanac,
  controls,
  country,
  distribution,
  facts,
  figures,
  floating,
  notes,
  pages,
  power,
  rows,
  site,
  sources,
  tables,
  time,
  world,
};
