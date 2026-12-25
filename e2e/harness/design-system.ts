import catalogue from "../../src/app/design-system/catalogue.generated.json";

/** Every page of the design system. */
export const DESIGN_SYSTEM_PATHS = ["/design-system", "/design-system/tokens", ...catalogue.groups.map(({ id }) => `/design-system/${id}`)];

/** The address at which `/design-system` shows a part. */
export function partPath(name: string): string {
  const group = catalogue.groups.find(({ parts }) => parts.some((part) => part.name === name));
  if (!group) throw new Error(`/design-system does not show ${name}`);
  return `/design-system/${group.id}#${name}`;
}
