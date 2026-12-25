/** Slugify a section id (`section/8`) into a DOM-safe id (`sec-section-8`), the anchor of search results and citations. */
export function constitutionSectionDomId(sectionId: string, index = 0): string {
  const base = (sectionId || `s${index}`).replace(/[^a-zA-Z0-9]+/g, "-");
  return `sec-${base}`;
}
