import Link from "next/link";

import { DefinitionRows } from "@/components/editorial/DefinitionRows";
import { Disclosure } from "@/components/editorial/Disclosure";
import type { ComponentProps } from "@/lib/design/catalogue";

import { CATALOGUE } from "./catalogue";
import type { RegistryEntry } from "./registry/types";

/** What it takes, as its types say. */
function Properties({ name, of: { props, attributes, figure } }: { name: string; of: ComponentProps }) {
  if (props.length === 0 && !attributes) return null;
  return (
    <Disclosure look="line" summary={`Properties of ${name}`} meta={props.length}>
      <DefinitionRows
        rows={props.map((prop) => ({
          term: <code>{prop.required ? prop.name : `${prop.name}?`}</code>,
          key: prop.name,
          value: (
            <>
              <code>{prop.type}</code>
              {prop.default ? <> = <code>{prop.default}</code></> : null}
            </>
          ),
          note: prop.note,
        }))}
      />
      {figure ? <p>And the words every figure takes: title, description, source, notes, and the others of ChartFigure.</p> : null}
      {attributes ? <p>And every attribute of the element it renders.</p> : null}
    </Disclosure>
  );
}

/** "On /contact", with the address as a link. */
function SeenAt({ children }: { children: string }) {
  return (
    <p className="ds-example__state">
      {children.split(/(\/[a-z-]+(?:\/[a-z-]+)*)/).map((part, i) => (i % 2 === 1 ? <Link key={part} href={part}>{part}</Link> : part))}
    </p>
  );
}

/** One part of the system: what it is for, when to use it, what it takes, and every state of it, live. */
export function Entry({ entry }: { entry: RegistryEntry }) {
  const { name, file, purpose, rule, seenAt, examples, covers = [] } = entry;
  return (
    <article className="ds-entry" id={name}>
      <header className="ds-entry__about">
        <h2>{name}</h2>
        <p>{purpose}</p>
        <p>{rule}</p>
        <p className="ds-entry__file">
          <code>{file}</code>
        </p>
        {[name, ...covers].map((part) => (CATALOGUE.props[part] ? <Properties key={part} name={part} of={CATALOGUE.props[part]} /> : null))}
      </header>
      <div className="ds-entry__examples">
        {seenAt ? <SeenAt>{seenAt}</SeenAt> : null}
        {examples.map((example) => (
          <div className={example.wide ? "ds-example ds-example--wide" : "ds-example"} key={example.state}>
            <p className="ds-example__state">{example.state}</p>
            <div className="ds-example__show">{example.show}</div>
          </div>
        ))}
      </div>
    </article>
  );
}
