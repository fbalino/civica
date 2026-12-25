import { actions } from "./actions";
import { almanac } from "./almanac";
import { country } from "./country";
import { controls } from "./controls";
import { facts } from "./facts";
import { floating } from "./floating";
import { notes } from "./notes";
import { sources } from "./sources";
import { tables } from "./tables";
import type { RegistryGroup } from "./types";

/** Every group on `/design-system`, in the order of the page. */
export const REGISTRY: readonly RegistryGroup[] = [actions, controls, tables, facts, notes, floating, sources, country, almanac];
