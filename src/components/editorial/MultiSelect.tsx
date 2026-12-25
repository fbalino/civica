"use client";

import { ChevronDown } from "lucide-react";

import { Button } from "./Button";
import { Checkbox, type SelectOption } from "./Field";
import { Popover } from "./Popover";

/** Several choices from a list. The button says how many are in force. */
export function MultiSelect<Value extends string>({
  label,
  options,
  selected,
  onToggle,
  onClear,
  size = "md",
}: {
  label: string;
  options: readonly SelectOption<Value>[];
  selected: ReadonlySet<Value>;
  onToggle: (value: Value) => void;
  onClear?: () => void;
  /** `sm` stands in a row of toggles. */
  size?: "md" | "sm";
}) {
  return (
    <Popover
      label={label}
      triggerClassName={`btn btn--secondary${size === "sm" ? " btn--sm" : ""} multi-select`}
      sides={["below", "above"]}
      trigger={
        <>
          {label}
          {selected.size > 0 ? <span className="multi-select__count">{selected.size}</span> : null}
          <ChevronDown aria-hidden />
        </>
      }
    >
      <div>
        {options.map((option) => (
          <Checkbox key={option.value} label={option.label} checked={selected.has(option.value)} onChange={() => onToggle(option.value)} />
        ))}
      </div>
      {onClear && selected.size > 0 ? (
        <Button variant="secondary" size="sm" onClick={onClear}>
          Clear
        </Button>
      ) : null}
    </Popover>
  );
}
