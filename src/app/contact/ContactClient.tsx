"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/editorial/Button";
import { PageHeader } from "@/components/PageHeader";
import { Notice } from "@/components/editorial/Notice";
import { FieldGroup, Radio, TextArea, TextField } from "@/components/editorial/Field";

const SUBJECTS = [
  { value: "Data correction", label: "Data correction" },
  { value: "Story tip", label: "Story tip" },
  { value: "Partnership", label: "Partnership" },
  { value: "Press", label: "Press" },
  { value: "Other", label: "Other" },
] as const;

type FormState = "idle" | "submitting" | "success" | "error";

interface FormValues {
  name: string;
  email: string;
  subject: string;
  message: string;
}

interface FieldErrors {
  name?: string;
  email?: string;
  subject?: string;
  message?: string;
}

function validate(values: FormValues): FieldErrors {
  const errors: FieldErrors = {};
  if (!values.name.trim()) errors.name = "Required";
  if (!values.email.trim()) {
    errors.email = "Required";
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
    errors.email = "Enter a valid email";
  }
  if (!values.subject) errors.subject = "Pick a category";
  if (!values.message.trim()) {
    errors.message = "Required";
  } else if (values.message.trim().length < 10) {
    errors.message = "At least 10 characters";
  }
  return errors;
}

function SuccessPanel({ onReset }: { onReset: () => void }) {
  return (
    <div role="status" aria-live="polite">
      <h2>Thanks &mdash; we&rsquo;ve got it.</h2>
      <p>
        Messages are reviewed manually. We&rsquo;ll get back to you as soon as
        possible. For urgent data corrections, use the dedicated{" "}
        <Link href="/report-data-issue">report form</Link>.
      </p>
      <Button variant="secondary" size="sm" onClick={onReset}>
        Send another
      </Button>
    </div>
  );
}

export default function ContactClient() {
  const [values, setValues] = useState<FormValues>({ name: "", email: "", subject: "", message: "" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [state, setState] = useState<FormState>("idle");
  const [serverError, setServerError] = useState<string | null>(null);
  // Honeypot: a real, visually-hidden field a human never sees or fills, but a
  // dumb bot autocompletes. Its value is sent to the API, which silently drops
  // any submission where it's non-empty. Bound to state so it actually carries
  // a value (previously a hardcoded "", which made the trap a no-op).
  const [trap, setTrap] = useState("");


  // EXP-034: refs for moving focus to the first invalid field (or the error
  // summary as a fallback) on a failed submit, so keyboard/AT users land on
  // the problem instead of having to hunt for it.
  const summaryRef = useRef<HTMLDivElement>(null);
  const firstChipRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);

  /** Focuses the first invalid field in the form's visual order (category →
   *  name → email → message), falling back to the validation summary banner
   *  if none of the known refs are available. */
  const focusFirstInvalid = (fieldErrors: FieldErrors) => {
    if (fieldErrors.subject && firstChipRef.current) {
      firstChipRef.current.focus();
    } else if (fieldErrors.name && nameRef.current) {
      nameRef.current.focus();
    } else if (fieldErrors.email && emailRef.current) {
      emailRef.current.focus();
    } else if (fieldErrors.message && messageRef.current) {
      messageRef.current.focus();
    } else if (summaryRef.current) {
      summaryRef.current.focus();
    }
  };

  const handleChange =
    (field: keyof FormValues) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      setValues((prev) => ({ ...prev, [field]: e.target.value }));
      if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
    };

  const setSubject = (value: string) => {
    setValues((prev) => ({ ...prev, subject: value }));
    if (errors.subject) setErrors((prev) => ({ ...prev, subject: undefined }));
  };

  const reset = () => {
    setValues({ name: "", email: "", subject: "", message: "" });
    setErrors({});
    setServerError(null);
    setState("idle");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = validate(values);
    if (Object.keys(next).length) {
      setErrors(next);
      setState("idle");
      focusFirstInvalid(next);
      return;
    }
    setState("submitting");
    setServerError(null);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, _trap: trap }),
      });
      if (res.status === 201) {
        setState("success");
      } else if (res.status === 422) {
        const data = await res.json().catch(() => ({}));
        const serverFieldErrors: FieldErrors = data.errors ?? {};
        setErrors(serverFieldErrors);
        setState("idle");
        focusFirstInvalid(serverFieldErrors);
      } else if (res.status === 429) {
        throw new Error("Too many submissions. Please wait a few minutes.");
      } else {
        throw new Error("Something went wrong. Please try again later.");
      }
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Network error.");
      setState("error");
    }
  };

  return (
    <>
      <PageHeader
        title="Contact the editors"
        breadcrumbs={[{ label: "About", href: "/about" }, { label: "Contact" }]}
        description={
          <>
            Send a data correction, research question, press inquiry, or collaboration proposal. Fernando Baliño
            reviews submissions manually.
          </>
        }
      />
      <div className="editorial-page form-page">
      <section className="form-page__main" aria-label="Write to the editors">
        {state === "success" ? (
          <SuccessPanel onReset={reset} />
        ) : (
          <form className="form" onSubmit={submit} noValidate>
            {/* Honeypot — visually hidden, off the tab order, hidden from AT.
                Humans never fill it; bots do, and the API drops those. */}
            <div aria-hidden="true" className="sr-only">
              <label htmlFor="contact-website">
                Leave this field empty
                <input
                  id="contact-website"
                  type="text"
                  name="website"
                  tabIndex={-1}
                  autoComplete="off"
                  value={trap}
                  onChange={(e) => setTrap(e.target.value)}
                />
              </label>
            </div>
            {Object.keys(errors).length > 0 ? (
              <div
                role="alert"
                  tabIndex={-1}
                ref={summaryRef}
              >
                <Notice tone="danger">Review the highlighted fields before submitting.</Notice>
              </div>
            ) : null}

            <FieldGroup className="field-group" legend="Category (required)" row error={errors.subject}>
              {SUBJECTS.map((s, i) => (
                <Radio
                  key={s.value}
                  name="category"
                  ref={i === 0 ? firstChipRef : undefined}
                  label={s.label}
                  checked={values.subject === s.value}
                  onChange={() => setSubject(s.value)}
                />
              ))}
            </FieldGroup>

            <div className="form-pairs">
              <TextField
                label="Name"
                required
                error={errors.name}
                ref={nameRef}
                  value={values.name}
                  onChange={handleChange("name")}
              />
              <TextField
                label="Email"
                required
                error={errors.email}
                type="email"
                  ref={emailRef}
                  value={values.email}
                  onChange={handleChange("email")}
              />
            </div>

            <TextArea
                label="Message"
                required
                error={errors.message}
                ref={messageRef}
                value={values.message}
                onChange={handleChange("message")}
              />

            {state === "error" && serverError && (
              <Notice tone="danger" live="alert">{serverError}</Notice>
            )}

            <Button
                type="submit"
                variant="primary"
                busy={state === "submitting"}
              >
                {state === "submitting" ? "Sending…" : "Send message"}
              </Button>
          </form>
        )}
      </section>

      <aside className="form-page__aside" aria-label="Other ways">
        <h2>Response</h2>
        <p>Messages are reviewed manually. We&rsquo;ll get back to you as soon as possible.</p>
        <h2>A wrong figure or name</h2>
        <p>
          The <Link href="/report-data-issue">data report form</Link> keeps the record, field, release, and source
          together.
        </p>
        <h2>Developers</h2>
        <p>
          Use the free <Link href="/api-docs">public API</Link> &mdash; no account required.
        </p>
        <h2>Bugs</h2>
        <p>
          <a href="https://github.com/fbalino/civica/issues" target="_blank" rel="noopener noreferrer">
            Open a ticket on GitHub
          </a>{" "}
          with the URL and a screenshot.
        </p>
      </aside>
      </div>
    </>
  );
}
