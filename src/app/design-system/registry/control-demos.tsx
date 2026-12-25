"use client";

import { useState } from "react";

import { MultiSelect } from "@/components/editorial/MultiSelect";
import { SegmentedControl } from "@/components/editorial/SegmentedControl";
import { Tabs } from "@/components/editorial/Tabs";
import { REGIONS } from "@/lib/jurisdictions/regions";

const VIEWS = ["Map", "List", "A to Z"].map((label) => ({ value: label, label }));
const PARTS = ["World", "Africa", "Asia", "Europe", "North America", "South America", "Oceania"].map((label) => ({ value: label, label }));
const REGION_OPTIONS = REGIONS.map((label) => ({ value: label, label }));

export function SegmentedDemo({ links = false, many = false }: { links?: boolean; many?: boolean }) {
  const [value, setValue] = useState(many ? "World" : "Map");
  return links ? (
    <SegmentedControl ariaLabel="View" labelShown value="List" options={VIEWS} hrefFor={() => "/design-system/controls#SegmentedControl"} />
  ) : (
    <SegmentedControl ariaLabel={many ? "Part of the world" : "Arrange by"} value={value} options={many ? PARTS : VIEWS} onChange={setValue} />
  );
}

export function TabsDemo() {
  return (
    <Tabs
      label="Electoral systems"
      items={[
        { id: "list", label: "Party lists", panel: <p>Voters choose a list, and seats follow the votes for each.</p> },
        { id: "first", label: "First past the post", panel: <p>One seat for each district, for whoever has the most votes.</p> },
        { id: "mixed", label: "Mixed", panel: <p>Some seats from districts, some from lists.</p> },
      ]}
    />
  );
}

export function MultiSelectDemo() {
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set(["Asia"]));
  const toggle = (region: string) =>
    setSelected((before) => new Set(before.has(region) ? [...before].filter((other) => other !== region) : [...before, region]));
  return <MultiSelect label="Region" options={REGION_OPTIONS} selected={selected} onToggle={toggle} onClear={() => setSelected(new Set())} />;
}
