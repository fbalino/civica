import type { ReactNode } from "react";

import "./field-label.css";

/** Label above a form field, with the mark for a required answer. */
export function FieldLabel({
  htmlFor,
  required,
  children,
}: {
  htmlFor: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <label htmlFor={htmlFor} className="contact-label">
      {children}
      {required ? <span className="contact-label__required">*</span> : null}
    </label>
  );
}
