import { Search } from "lucide-react";
import type { InputHTMLAttributes } from "react";

interface SearchFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: string;
}

/** Finds something in what is on the page. For a country, use CountrySearchCombobox. */
export function SearchField({
  label,
  className,
  ...props
}: SearchFieldProps) {
  return (
    <label
      className={className ? `search-field ${className}` : "search-field"}
    >
      <span className="sr-only">{label}</span>
      <Search aria-hidden />
      <input type="search" aria-label={label} {...props} />
    </label>
  );
}
