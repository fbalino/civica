import { REGISTRY } from ".";

/** Every registered component, with its rule and its states. */
export function RegistrySections() {
  return REGISTRY.map((group) => (
    <section className="ds-section" id={group.id} key={group.id}>
      <h2>{group.title}</h2>
      {group.entries.map((entry) => (
        <article className="ds-entry" id={entry.name} key={entry.name}>
          <header className="ds-entry__about">
            <h3>{entry.name}</h3>
            <p>{entry.purpose}</p>
            <p className="ds-entry__rule">{entry.rule}</p>
            <p className="ds-entry__file">
              <code>{entry.file}</code>
            </p>
          </header>
          <div className="ds-entry__examples">
            {entry.examples.map((example) => (
              <div className={example.wide ? "ds-example ds-example--wide" : "ds-example"} key={example.state}>
                <p className="ds-example__state">{example.state}</p>
                <div className="ds-example__show">{example.show}</div>
              </div>
            ))}
          </div>
        </article>
      ))}
    </section>
  ));
}
