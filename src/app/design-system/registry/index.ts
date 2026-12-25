import { actions } from "./actions";
import { floating } from "./floating";
import { notes } from "./notes";
import { sources } from "./sources";
import type { RegistryGroup } from "./types";

/** Every group on `/design-system`, in the order of the page. */
export const REGISTRY: readonly RegistryGroup[] = [actions, notes, floating, sources];
