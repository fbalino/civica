import type { z } from "zod";

import { isUnlistedRosterOffice, publishedTermStartDate } from "@/lib/factbook/cabinet-roster";
import type { zCountryDetail } from "./schemas";

type ContractOffice = z.infer<typeof zCountryDetail>["government"][string][number]["offices"][number];

interface StoredOffice {
  id: string;
  bodyId: string;
  name: string;
  officeType: string;
  isElected: boolean | null;
  displayOrder: number | null;
}

interface GivenTerm {
  officeId: string;
  partyName: string | null;
  startDate: string | null;
  person: { id: string; name: string; photoUrl: string | null };
}

/**
 * The offices of one body as `/api/v1/countries/:code` publishes them. DAT-037:
 * one holder for each office (a roster title several people hold keeps them all
 * in storage, and this field has the first by name), no title a later roster
 * dropped, and no stored date on an undated roster office. `terms` are the ones
 * the country's page gives: an office whose stored holder it does not name has
 * none here.
 */
export function officesInContract(bodyId: string, { offices, terms, heldOffices }: { offices: readonly StoredOffice[]; terms: readonly GivenTerm[]; heldOffices: ReadonlySet<string> }): ContractOffice[] {
  const ordered = terms.toSorted((a, b) => a.person.name.localeCompare(b.person.name, "en") || (a.person.id < b.person.id ? -1 : a.person.id > b.person.id ? 1 : 0));
  return offices
    .filter((office) => office.bodyId === bodyId && !isUnlistedRosterOffice(office, heldOffices.has(office.id)))
    .map(({ id, name, officeType, isElected }) => {
      const holder = ordered.find(({ officeId }) => officeId === id);
      return {
        id,
        name,
        type: officeType,
        isElected,
        currentHolder: holder ? { name: holder.person.name, party: holder.partyName, since: publishedTermStartDate(officeType, holder.startDate), photoUrl: holder.person.photoUrl } : null,
      };
    });
}
