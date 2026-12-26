/**
 * The order of a country's two highest posts, on every page, in every file and
 * in the design system: the head of state first, then the head of government.
 * It imports nothing, so that a component in the browser can read it too.
 */
export const TOP_POSTS = ["head_of_state", "head_of_government"] as const;
export type TopPost = (typeof TOP_POSTS)[number];

const PLACE = new Map<string, number>(TOP_POSTS.map((type, place) => [type, place]));

/** Where an office of this type stands. Every other office comes after the two. */
export const postPlace = (type: string | null | undefined): number => PLACE.get(type ?? "") ?? TOP_POSTS.length;

/** The same items with the two highest posts first. All else keeps the order it came in. */
export const inPostOrder = <T>(items: readonly T[], typeOf: (item: T) => string | null | undefined): T[] =>
  items.toSorted((a, b) => postPlace(typeOf(a)) - postPlace(typeOf(b)));
