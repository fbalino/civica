import { Search } from "lucide-react";

import { Button } from "@/components/editorial/Button";
import { Select } from "@/components/editorial/Field";
import { Notice } from "@/components/editorial/Notice";

interface ConstitutionSearchFormProps {
  defaultQuery?: string;
  defaultJurisdiction?: string;
  defaultTopic?: string;
  jurisdictionOptions?: ReadonlyArray<{ value: string; label: string }>;
  topicOptions?: ReadonlyArray<{ value: string; label: string }>;
  filterCatalogAvailable?: boolean;
}

/** Searches the text of every constitution. The answer lives in the address, so the form works without scripts. */
export function ConstitutionSearchForm({
  defaultQuery = "",
  defaultJurisdiction = "",
  defaultTopic = "",
  jurisdictionOptions = [],
  topicOptions = [],
  filterCatalogAvailable = true,
}: ConstitutionSearchFormProps) {
  return (
    <form className="constitution-search-form" action="/constitution/search" method="get" role="search" aria-label="Search constitutional text">
      <div className="search-field">
        <Search aria-hidden />
        <input
          name="q"
          type="search"
          aria-label="Words to find in the constitutions"
          defaultValue={defaultQuery}
          minLength={2}
          maxLength={256}
          required
          autoComplete="off"
          enterKeyHint="search"
          placeholder="Search rights, institutions, offices, or powers"
        />
      </div>
      {jurisdictionOptions.length > 0 ? (
        <Select label="Country" name="jurisdiction" defaultValue={defaultJurisdiction} options={jurisdictionOptions}>
          <option value="">All countries</option>
        </Select>
      ) : null}
      {topicOptions.length > 0 ? (
        <Select label="Topic" name="topic" defaultValue={defaultTopic} options={topicOptions}>
          <option value="">All topics</option>
        </Select>
      ) : null}
      <Button type="submit" arrow>
        Search passages
      </Button>
      {!filterCatalogAvailable ? (
        <Notice tone="warning" live="status">
          The list of countries did not load. The search itself still works.
        </Notice>
      ) : null}
      <p className="constitution-search-form__hint">Put words in quotation marks to find an exact phrase. The texts are in English, as the Constitute Project supplies them.</p>
    </form>
  );
}
