import Link from "next/link";

import { Disclosure } from "@/components/editorial/Disclosure";
import { ClassMark } from "@/components/country/ClassMark";
import { REGIME_CLASSES } from "@/lib/charts/palette";
import { regimeAnchor, REGIME_DEFINITIONS, REGIME_PAPER } from "@/lib/country/regime-definitions";
import { regimeMark } from "@/lib/country/regime-mark";

/** One line for each of V-Dem's four classes, under a key that names them. */
export function RegimeMeanings() {
  return (
    <Disclosure look="line" summary="What the four classes mean">
      {REGIME_CLASSES.map(({ key, label, color }) => (
        <p key={key}>
          <ClassMark color={color} round={regimeMark(key)?.round} /> <Link href={`/glossary#${regimeAnchor(key)}`} prefetch={false}>{label}</Link>. {REGIME_DEFINITIONS[key]}
        </p>
      ))}
      <p>
        In Civica’s words, after <a href={REGIME_PAPER.url} rel="external noreferrer">V-Dem’s own definitions</a>. The classes are names, not grades.
      </p>
    </Disclosure>
  );
}
