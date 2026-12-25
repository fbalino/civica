import { ChevronDown } from "lucide-react";
import { useId, type ComponentProps, type ReactNode } from "react";

interface FieldWords {
  label: string;
  /** Read it out, but do not print it. Only where the control says it itself. */
  labelHidden?: boolean;
  /** What a good answer looks like. Stays on show while the reader types. */
  hint?: ReactNode;
  /** What is wrong and how to put it right. */
  error?: ReactNode;
  /** The label before the control instead of above it, for a row of filters. */
  inline?: boolean;
}

/** Splits the words of a field from what goes to the element, and ties them together. */
function useField<Props extends FieldWords & { id?: string; required?: boolean; className?: string; "aria-describedby"?: string }>(props: Props) {
  const { label, labelHidden = false, hint, error, inline = false, className, ...element } = props;
  const made = useId();
  const id = element.id ?? made;
  const describedBy = [element["aria-describedby"], hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  const frame = (control: ReactNode) => (
    <div className={["field", inline && "field--inline", className].filter(Boolean).join(" ")}>
      <label className={labelHidden ? "sr-only" : "field__label"} htmlFor={id}>
        {label}
        {element.required ? <span className="field__required"> (required)</span> : null}
      </label>
      {hint ? (
        <p className="field__hint" id={`${id}-hint`}>
          {hint}
        </p>
      ) : null}
      {control}
      {error ? (
        <p className="field__error" id={`${id}-error`}>
          {error}
        </p>
      ) : null}
    </div>
  );
  return { frame, element: { ...element, id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined } };
}

export function TextField(props: FieldWords & ComponentProps<"input">) {
  const { frame, element } = useField(props);
  return frame(<input type="text" {...element} />);
}

export function TextArea(props: FieldWords & ComponentProps<"textarea">) {
  const { frame, element } = useField(props);
  return frame(<textarea rows={6} {...element} />);
}

export interface SelectOption<Value extends string = string> {
  value: Value;
  label: string;
}

/**
 * One choice from a list, in the browser's own control: a phone opens its
 * wheel, typing finds an option, and it works in a form without scripts. For
 * two to five short choices, a SegmentedControl shows them all at once.
 */
export function Select<Value extends string = string>({
  options = [],
  onValueChange,
  ...props
}: FieldWords & { /** Or option elements as children, for one that stands first. */ options?: readonly SelectOption<Value>[]; onValueChange?: (value: Value) => void } & ComponentProps<"select">) {
  const { frame, element } = useField(props);
  return frame(
    <span className="select">
      <select onChange={onValueChange && ((event) => onValueChange(event.target.value as Value))} {...element}>
        {props.children}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden />
    </span>,
  );
}

type ChoiceProps = { label: ReactNode; hint?: ReactNode } & Omit<ComponentProps<"input">, "type">;

function Choice({ type, label, hint, className, ...props }: ChoiceProps & { type: "checkbox" | "radio" }) {
  return (
    <label className={className ? `choice ${className}` : "choice"}>
      <input type={type} {...props} />
      <span>
        {label}
        {hint ? <span className="choice__hint">{hint}</span> : null}
      </span>
    </label>
  );
}

/** Yes or no, on its own or as one of several that may all be true. */
export function Checkbox(props: ChoiceProps) {
  return <Choice type="checkbox" {...props} />;
}

/** One of several, with every choice and its explanation on show. */
export function Radio(props: ChoiceProps) {
  return <Choice type="radio" {...props} />;
}

/** Fields or choices that answer one question. */
export function FieldGroup({ legend, legendHidden = false, hint, error, row = false, children, ...props }: { legend: ReactNode; legendHidden?: boolean; hint?: ReactNode; error?: ReactNode; /** Side by side while there is room. */ row?: boolean } & ComponentProps<"fieldset">) {
  const id = useId();
  return (
    <fieldset className="field-group" aria-describedby={[hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined} {...props}>
      <legend className={legendHidden ? "sr-only" : "field__label"}>{legend}</legend>
      {hint ? (
        <p className="field__hint" id={`${id}-hint`}>
          {hint}
        </p>
      ) : null}
      <div className={row ? "field-group__row" : "field-group__stack"}>{children}</div>
      {error ? (
        <p className="field__error" id={`${id}-error`}>
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

/** The controls that narrow what is below them. */
export function Filters({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="filters" role="group" aria-label={label}>
      {children}
    </div>
  );
}
