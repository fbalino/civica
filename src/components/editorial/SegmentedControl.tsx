import { IntentLink } from "@/components/IntentLink";
import { useId, type KeyboardEvent, type PointerEvent } from "react";

export interface SegmentedOption<T extends string = string> {
  value: T;
  label: string;
}

type SegmentedControlProps<T extends string> = {
  /** What is being chosen. */
  ariaLabel: string;
  /** Print it before the choices. */
  labelShown?: boolean;
  value: T;
  options: ReadonlyArray<SegmentedOption<T>>;
  className?: string;
} & ({ onChange: (value: T) => void; hrefFor?: undefined } | { hrefFor: (value: T) => string; onChange?: undefined });

/**
 * One choice of a few, all on show, the one in force filled. In a page it is a
 * set of radio buttons, so arrow keys move the choice. With `hrefFor` each
 * choice is a link, for a choice that lives in the address.
 */
export function SegmentedControl<T extends string>({ ariaLabel, labelShown = false, value, options, className, onChange, hrefFor }: SegmentedControlProps<T>) {
  const name = useId();
  // Safari stops drawing the focus ring once an arrow key has moved the choice, so the set remembers how it is being used.
  const keys = hrefFor
    ? null
    : {
        onKeyDown: ({ currentTarget }: KeyboardEvent<HTMLElement>) => void (currentTarget.dataset.keys = ""),
        onPointerDown: ({ currentTarget }: PointerEvent<HTMLElement>) => void delete currentTarget.dataset.keys,
      };
  return (
    <div className={className ? `segmented ${className}` : "segmented"} role={hrefFor ? "group" : "radiogroup"} aria-labelledby={name} {...keys}>
      <span id={name} className={labelShown ? "field__label" : "sr-only"}>
        {ariaLabel}
      </span>
      <span className="segmented__set">
        {options.map((option) =>
          hrefFor ? (
            <IntentLink key={option.value} className="segmented__item" href={hrefFor(option.value)} scroll={false} aria-current={option.value === value || undefined}>
              {option.label}
            </IntentLink>
          ) : (
            <label key={option.value} className="segmented__item">
              <input type="radio" name={name} value={option.value} checked={option.value === value} onChange={() => onChange?.(option.value)} />
              {option.label}
            </label>
          ),
        )}
      </span>
    </div>
  );
}
