/**
 * What each registered component takes, read from its own types, so
 * `/design-system` cannot describe a property that is not there.
 * `npm run generate:design-system` writes the result to a file the page reads:
 * the server that rebuilds the page has neither the source nor the compiler.
 */
import path from "node:path";
import ts from "typescript";

import type { GateFile } from "./ratchet";
import { readRegistryGroups, type RegisteredGroup, type RegisteredPart } from "./registry-source";

export const CATALOGUE_FILE = "src/app/design-system/catalogue.generated.json";

export interface PropDoc {
  name: string;
  type: string;
  required?: true;
  default?: string;
  /** The comment above it in the source. */
  note?: string;
}

export interface ComponentProps {
  props: PropDoc[];
  /** It also takes the attributes of the element it renders. */
  attributes?: true;
  /** It also takes the words every figure of the chart kit takes. */
  figure?: true;
}

/** Properties by component name, for every component file in the registry. */
export type PropsCatalogue = Record<string, ComponentProps>;

/** What `/design-system` needs to know without drawing anything. */
export interface DesignCatalogue {
  /** In the order of the site's own index. */
  groups: (RegisteredGroup & { parts: { name: string; purpose: string }[] })[];
  props: PropsCatalogue;
}

const oneLine = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\s+/g, " ").trim();

export function readProps(root: string, parts: readonly RegisteredPart[]): PropsCatalogue {
  const wanted = parts.filter(({ file }) => file.endsWith(".tsx"));
  const { config } = ts.readConfigFile(path.join(root, "tsconfig.json"), ts.sys.readFile);
  const { options } = ts.parseJsonConfigFileContent(config, ts.sys, root);
  const program = ts.createProgram([...new Set(wanted.map(({ file }) => path.join(root, file)))], { ...options, noEmit: true, incremental: false });
  const checker = program.getTypeChecker();

  /** A name for a list of words is written out; any other type keeps the name the source uses. */
  const describe = (type: ts.Type, declaration: ts.Declaration | undefined): string => {
    const written = declaration && ts.isPropertySignature(declaration) && declaration.type ? oneLine(declaration.type.getText()) : null;
    const members = type.isUnion() ? type.types.filter((member) => !(member.flags & ts.TypeFlags.Undefined)) : [];
    const words = members.length > 0 && members.every((member) => member.isStringLiteral() || member.isNumberLiteral());
    if (words) {
      // The compiler numbers types as it meets them, so its own order changes
      // from run to run. Keep the order of the source, then the alphabet.
      const node = declaration && ts.isPropertySignature(declaration) ? declaration.type : undefined;
      const alias = node && checker.getTypeFromTypeNode(node).aliasSymbol?.declarations?.[0];
      const source = (alias ?? node)?.getText() ?? "";
      const place = (word: string) => (source.includes(word) ? source.indexOf(word) : Infinity);
      const listed = members.map((member) => JSON.stringify((member as ts.LiteralType).value));
      return listed.sort((a, b) => (place(a) === place(b) ? (a < b ? -1 : 1) : place(a) - place(b))).join(" | ");
    }
    return written ?? checker.typeToString(checker.getNonNullableType(type), undefined, ts.TypeFormatFlags.NoTruncation);
  };

  /** `{ size = "md" }`, in the parameter or in the first lines of the body. */
  const defaultsOf = (declaration: ts.SignatureDeclaration): Map<string, string> => {
    const defaults = new Map<string, string>();
    const read = (pattern: ts.BindingName) => {
      if (!ts.isObjectBindingPattern(pattern)) return;
      for (const { propertyName, name, initializer } of pattern.elements) {
        if (initializer) defaults.set((propertyName ?? name).getText().replace(/^"|"$/g, ""), oneLine(initializer.getText()));
      }
    };
    const [parameter] = declaration.parameters;
    if (parameter) read(parameter.name);
    const body = "body" in declaration ? declaration.body : undefined;
    if (parameter && ts.isIdentifier(parameter.name) && body && ts.isBlock(body)) {
      for (const statement of body.statements) {
        if (!ts.isVariableStatement(statement)) continue;
        for (const { name, initializer } of statement.declarationList.declarations) {
          if (initializer?.getText() === parameter.name.text) read(name);
        }
      }
    }
    return defaults;
  };

  const read = (file: string, name: string): ComponentProps | null => {
    const source = program.getSourceFile(path.join(root, file));
    const exports = source && checker.getSymbolAtLocation(source);
    const symbol = exports && checker.getExportsOfModule(exports).find((exported) => exported.name === name);
    if (!symbol) return null;
    const signature = checker.getTypeOfSymbol(symbol).getCallSignatures()[0];
    const parameter = signature?.parameters[0];
    if (!parameter) return { props: [] };
    const type = checker.getTypeOfSymbol(parameter);
    const defaults = signature.declaration ? defaultsOf(signature.declaration as ts.SignatureDeclaration) : new Map<string, string>();
    // Either a link or a button: list what any of them takes.
    const shapes = type.isUnion() ? type.types : [type];
    const found = new Map<string, { doc: PropDoc; types: Set<string>; in: number }>();
    let attributes = false;
    let figure = false;
    for (const shape of shapes) {
      for (const property of checker.getPropertiesOfType(shape)) {
        const declaration = property.declarations?.[0];
        if (!declaration || program.isSourceFileFromExternalLibrary(declaration.getSourceFile()) || /\/node_modules\//.test(declaration.getSourceFile().fileName)) {
          if (property.name !== "children" && property.name !== "key" && property.name !== "ref") attributes = true;
          if (property.name !== "children") continue;
        }
        if (declaration && ts.isInterfaceDeclaration(declaration.parent) && declaration.parent.name.text === "FigureText" && name !== "ChartFigure") {
          figure = true;
          continue;
        }
        const propertyType = checker.getTypeOfSymbol(property);
        const text = describe(propertyType, declaration);
        // `href?: undefined` only tells two shapes apart.
        if (propertyType.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Never)) continue;
        const known = found.get(property.name);
        if (known) {
          known.in += 1;
          known.types.add(text);
          if (property.flags & ts.SymbolFlags.Optional) delete known.doc.required;
          continue;
        }
        const note = oneLine(ts.displayPartsToString(property.getDocumentationComment(checker)));
        found.set(property.name, {
          in: 1,
          types: new Set([text]),
          doc: {
            name: property.name,
            type: text,
            ...(property.flags & ts.SymbolFlags.Optional ? {} : { required: true }),
            ...(defaults.has(property.name) ? { default: defaults.get(property.name) } : {}),
            ...(note ? { note } : {}),
          },
        });
      }
    }
    const props = [...found.values()].map(({ doc, types, in: count }) => {
      if (count < shapes.length) delete doc.required;
      return { ...doc, type: [...types].join(" | ") };
    });
    return { props, ...(attributes ? { attributes: true as const } : {}), ...(figure ? { figure: true as const } : {}) };
  };

  return Object.fromEntries(
    wanted
      .flatMap(({ file, name, covers }) => [name, ...covers].map((part) => [part, read(file, part)] as const))
      .filter((entry): entry is [string, ComponentProps] => entry[1] !== null)
      .sort(([a], [b]) => (a < b ? -1 : 1)),
  );
}

export function buildCatalogue(root: string, files: readonly GateFile[], order: readonly string[]): DesignCatalogue {
  const { groups, parts } = readRegistryGroups(files);
  const missing = [...order.filter((id) => !groups.some((group) => group.id === id)), ...groups.map(({ id }) => id).filter((id) => !order.includes(id))];
  if (missing.length > 0) throw new Error(`GROUP_ORDER and the registry disagree about: ${missing.join(", ")}`);
  return {
    groups: order.map((id) => ({
      ...groups.find((group) => group.id === id)!,
      parts: parts.filter(({ group }) => group === id).map(({ name, purpose }) => ({ name, purpose })),
    })),
    props: readProps(root, parts),
  };
}
