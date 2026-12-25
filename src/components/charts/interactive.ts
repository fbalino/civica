"use client";

import { useSyncExternalStore } from "react";

const subscribeNever = () => () => {};

/**
 * True once scripts run. False on the server and while hydrating, so a page
 * without scripts gets no dead tab stop and no control that would do nothing.
 */
export const useInteractive = () => useSyncExternalStore(subscribeNever, () => true, () => false);
