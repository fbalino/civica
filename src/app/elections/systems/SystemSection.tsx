import { ElectoralSystemDiagram, ruleOutcome } from "@/components/charts/power";
import { SectionHeader } from "@/components/editorial/SectionHeader";
import { NameColumns } from "@/components/editorial/NameGroups";
import { Disclosure } from "@/components/editorial/Disclosure";
import { SourceDot } from "@/components/SourceDot";
import type { SystemCountry } from "@/lib/elections/electoral-systems";
import type { SystemCopy } from "./systems";

const list = (items: readonly string[]) => (
  <ul>
    {items.map((item) => (
      <li key={item}>{item}</li>
    ))}
  </ul>
);

/** One family of rules: how it counts, what speaks for and against it, and who uses it. */
export function SystemSection({ system, countries, retrievedAt }: { system: SystemCopy; countries: readonly SystemCountry[] | null; retrievedAt: string | null }) {
  const { key, name, rules, about, advantages, tradeOffs } = system;
  // Named only where the group holds more than one kind.
  const kinds = [...Map.groupBy(countries ?? [], ({ subtypeLabel }) => subtypeLabel)].sort(([, a], [, b]) => b.length - a.length);
  return (
    <section id={key} className="politics-section system">
      <SectionHeader title={name} dek={about} />
      <div className="system__words">
        <div>
          <h3>What speaks for it</h3>
          {list(advantages)}
        </div>
        <div>
          <h3>What it costs</h3>
          {list(tradeOffs)}
        </div>
      </div>
      {rules.map((rule) => {
        const { name: ruleName, outcome } = ruleOutcome(rule);
        return (
          <Disclosure key={rule} summary={rules.length > 1 ? `How ${ruleName.toLowerCase()} counts` : "How it counts"} meta={outcome}>
            <ElectoralSystemDiagram id={`how-${rule}`} rule={rule} beside />
          </Disclosure>
        );
      })}
      {countries && countries.length > 0 ? (
        <Disclosure
          summary={
            <>
              Used in {countries.length} {countries.length === 1 ? "country" : "countries"} <SourceDot source="ipu_parline" retrievedAt={retrievedAt} />
            </>
          }
        >
          {kinds.map(([kind, members]) => (
            <div key={kind} className="system__kind">
              {kinds.length > 1 ? (
                <h3>
                  {kind} <span>{members.length}</span>
                </h3>
              ) : null}
              <NameColumns names={members.map(({ slug, name: country }) => ({ id: slug, name: country, href: `/country/${slug}` }))} />
            </div>
          ))}
        </Disclosure>
      ) : null}
    </section>
  );
}
