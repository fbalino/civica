/**
 * Reads the registry of `/design-system` from its source, so a check can ask
 * what is registered without running the examples.
 */
import ts from "typescript";

import type { GateFile } from "./ratchet";

export const REGISTRY_FOLDER = "src/app/design-system/registry/";

export interface RegisteredPart {
  name: string;
  /** What it is for, in one sentence. */
  purpose: string;
  /** The group whose page shows it. */
  group: string;
  /** The file that defines it. */
  file: string;
  /** Other exports of that file the entry covers. */
  covers: string[];
  /** Whether a reader of the page can see it: examples, or where it stands on the site. */
  shown: boolean;
  /** Where the entry is written. */
  at: { file: string; line: number };
}

export interface RegisteredGroup {
  id: string;
  title: string;
  intro: string;
}

/**
 * A group is an object literal with an `id`, a `title`, an `intro`, and
 * `entries`; an entry has a `name`, a `file`, a `purpose`, and a `rule`.
 */
export function readRegistryGroups(files: readonly GateFile[]): { groups: RegisteredGroup[]; parts: RegisteredPart[] } {
  const groups: RegisteredGroup[] = [];
  const parts: RegisteredPart[] = [];
  for (const { path, text } of files) {
    if (!path.startsWith(REGISTRY_FOLDER) || !path.endsWith(".tsx")) continue;
    const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const visit = (node: ts.Node, group: string): void => {
      if (ts.isObjectLiteralExpression(node)) {
        const values = new Map(
          node.properties.flatMap((property) =>
            ts.isPropertyAssignment(property) && ts.isIdentifier(property.name) ? [[property.name.text, property.initializer] as const] : [],
          ),
        );
        const word = (key: string) => {
          const value = values.get(key);
          return value && ts.isStringLiteralLike(value) ? value.text : null;
        };
        const [id, title, intro] = [word("id"), word("title"), word("intro")];
        if (id && title && intro && values.has("entries")) {
          groups.push({ id, title, intro });
          group = id;
        }
        const [name, file, purpose] = [word("name"), word("file"), word("purpose")];
        if (name && file && purpose && values.has("rule")) {
          const covers = values.get("covers");
          const examples = values.get("examples");
          parts.push({
            name,
            purpose,
            group,
            file,
            covers: covers && ts.isArrayLiteralExpression(covers) ? covers.elements.filter(ts.isStringLiteralLike).map((element) => element.text) : [],
            shown: Boolean(word("seenAt")) || (examples !== undefined && !(ts.isArrayLiteralExpression(examples) && examples.elements.length === 0)),
            at: { file: path, line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1 },
          });
        }
      }
      ts.forEachChild(node, (child) => visit(child, group));
    };
    visit(source, "");
  }
  return { groups, parts };
}

export const readRegistry = (files: readonly GateFile[]): RegisteredPart[] => readRegistryGroups(files).parts;
