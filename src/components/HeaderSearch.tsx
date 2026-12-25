"use client";

import { useEffect } from "react";
import { Search } from "lucide-react";
import { CountrySearchCombobox } from "@/components/CountrySearchCombobox";
import { useHeaderPanel } from "@/components/useHeaderPanel";

/** Find a country from any page: the button in the header, or Command or Control K. */
export function HeaderSearch() {
  const { open, toggle, show, buttonRef, panelRef } = useHeaderPanel();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || (!event.metaKey && !event.ctrlKey)) return;
      event.preventDefault();
      show();
      panelRef.current?.querySelector("input")?.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  });

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="icon-button"
        aria-label="Find a country"
        aria-expanded={open}
        aria-controls={open ? "site-search" : undefined}
        aria-keyshortcuts="Meta+K Control+K"
        onClick={toggle}
      >
        <Search aria-hidden="true" focusable="false" />
      </button>
      {open ? (
        <div ref={panelRef} id="site-search" className="header-panel" role="search">
          <CountrySearchCombobox
            autoFocus
            placeholder="Find a country"
            ariaLabel="Search countries and areas"
          />
        </div>
      ) : null}
    </>
  );
}
