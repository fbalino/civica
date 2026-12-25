/**
 * Split one CSV record into fields. Handles quoted fields, commas inside
 * quotes, doubled quotes, and a trailing carriage return. For publisher files
 * whose quoted fields never contain a line break, so callers can read them
 * line by line without holding a parsed copy of the whole file. The Index
 * ingest reads whole files, line breaks inside quotes included, with
 * `forEachCsvRow` in `src/lib/ci/source-utils.ts`.
 */
export function parseCsvLine(line: string): string[] {
  const end = line.endsWith("\r") ? line.length - 1 : line.length;
  const fields: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < end; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        field += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === "," && !quoted) {
      fields.push(field);
      field = "";
    } else {
      field += char;
    }
  }
  fields.push(field);
  return fields;
}
