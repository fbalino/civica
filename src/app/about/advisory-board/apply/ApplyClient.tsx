"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/editorial/Button";
import { DefinitionRows } from "@/components/editorial/DefinitionRows";
import { PageHeader } from "@/components/PageHeader";
import {
  ADVISORY_APPLICATION_LIMITS,
  ADVISORY_APPLICATION_POLICY,
  validateAdvisoryApplication,
  type AdvisoryApplicationErrors,
  type AdvisoryApplicationField,
  type AdvisoryApplicationInput,
} from "@/lib/research/advisory-application";
import { Notice } from "@/components/editorial/Notice";
import { formatPublicDate } from "@/lib/i18n/presentation";
import { Checkbox, TextArea, TextField } from "@/components/editorial/Field";

type FormState = "idle" | "submitting" | "success" | "error";

const EMPTY: AdvisoryApplicationInput = {
  name: "",
  email: "",
  institution: "",
  role: "",
  expertiseArea: "",
  experience: "",
  links: "",
  cvUrl: "",
  consent: false,
};

function SuccessPanel() {
  return (
    <div role="status" aria-live="polite">
      <h2>
        Thanks &mdash; your application is in.
      </h2>
      <p>
        This page is your receipt; no confirmation email is sent. Fernando
        Baliño reviews applications and may write when follow-up is useful.
        Submission does not guarantee a reply, appointment, or review assignment.
      </p>
      <Button variant="secondary" size="sm" href="/about/advisory-board">
        Back to the advisory board
      </Button>
    </div>
  );
}

export default function ApplyClient() {
  const [values, setValues] = useState<AdvisoryApplicationInput>(EMPTY);
  const [errors, setErrors] = useState<AdvisoryApplicationErrors>({});
  const [state, setState] = useState<FormState>("idle");
  const [serverError, setServerError] = useState<string | null>(null);
  // Honeypot: a real, visually-hidden field a human never sees or fills, but a
  // dumb bot autocompletes. Its value is sent to the API, which silently drops
  // any submission where it's non-empty. Bound to state so it actually carries
  // a value (previously a hardcoded "", which made the trap a no-op).
  const [trap, setTrap] = useState("");


  const handleChange =
    (field: Exclude<AdvisoryApplicationField, "consent">) =>
    (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) => {
      setValues((prev) => ({ ...prev, [field]: e.target.value }));
      if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
    };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = validateAdvisoryApplication(values);
    if (Object.keys(next).length) {
      setErrors(next);
      setState("idle");
      return;
    }
    setState("submitting");
    setServerError(null);
    try {
      const res = await fetch("/api/advisory-applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          privacyNoticeVersion: ADVISORY_APPLICATION_POLICY.schemaVersion,
          _trap: trap,
        }),
      });
      if (res.status === 201) {
        setState("success");
      } else if (res.status === 422) {
        const data = await res.json().catch(() => ({}));
        setErrors(data.errors ?? {});
        setState("idle");
      } else if (res.status === 429) {
        throw new Error("Too many applications. Please wait a few minutes.");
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
        title="Apply to the advisory board"
        breadcrumbs={[
          { label: "About", href: "/about" },
          { label: "Advisory board", href: "/about/advisory-board" },
          { label: "Apply" },
        ]}
        description={
          <>
            Civica Atlas accepts private expressions of interest in the five areas
            named by the charter: governance measurement, political event data,
            research-data curation, data-heavy accessibility, and source rights.
          </>
        }
      />
      <div className="editorial-page form-page">
      <section className="form-page__main" aria-label="Application">
        {state === "success" ? (
          <SuccessPanel />
        ) : (
          <form className="form" onSubmit={submit} noValidate>
            {/* Honeypot — visually hidden, off the tab order, hidden from AT.
                Humans never fill it; bots do, and the API drops those. */}
            <div aria-hidden="true" className="sr-only">
              <label htmlFor="advisory-website">
                Leave this field empty
                <input
                  id="advisory-website"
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
              <Notice tone="danger" live="alert">Review the highlighted fields before submitting.</Notice>
            ) : null}
            <div className="form-pairs">
              <TextField
                label="Full name"
                required
                error={errors.name}
                autoComplete="name"
                  maxLength={ADVISORY_APPLICATION_LIMITS.name}
                  value={values.name}
                  onChange={handleChange("name")}
              />
              <TextField
                label="Email"
                required
                error={errors.email}
                type="email"
                  autoComplete="email"
                  maxLength={ADVISORY_APPLICATION_LIMITS.email}
                  value={values.email}
                  onChange={handleChange("email")}
              />
            </div>

            <div className="form-pairs">
              <TextField
                label="Institution or affiliation"
                required
                error={errors.institution}
                autoComplete="organization"
                  maxLength={ADVISORY_APPLICATION_LIMITS.institution}
                  placeholder="Institution or Independent"
                  value={values.institution}
                  onChange={handleChange("institution")}
              />
              <TextField
                label="Role or title"
                required
                error={errors.role}
                autoComplete="organization-title"
                  maxLength={ADVISORY_APPLICATION_LIMITS.role}
                  placeholder="e.g. Associate Professor of Political Science"
                  value={values.role}
                  onChange={handleChange("role")}
              />
            </div>

            <TextField
                label="Primary area of expertise"
                required
                error={errors.expertiseArea}
                placeholder="e.g. Political event data · Accessibility · Source rights"
                maxLength={ADVISORY_APPLICATION_LIMITS.expertiseArea}
                value={values.expertiseArea}
                onChange={handleChange("expertiseArea")}
              />

            <TextArea
                label="Relevant experience"
                required
                error={errors.experience}
                placeholder="Describe the experience you would bring to the charter area you named and why Civica's work interests you."
                minLength={ADVISORY_APPLICATION_LIMITS.experienceMin}
                maxLength={ADVISORY_APPLICATION_LIMITS.experienceMax}
                value={values.experience}
                onChange={handleChange("experience")}
              />

            <TextArea
                label="Relevant links"
                error={errors.links}
                placeholder="Publications, Google Scholar, ORCID, LinkedIn — one per line."
                maxLength={ADVISORY_APPLICATION_LIMITS.links}
                value={values.links}
                onChange={handleChange("links")}
              />

            <TextField
                label="CV link"
                hint="We accept a link rather than a file upload. Paste a CV link, a Google Scholar profile, or your institutional page."
                error={errors.cvUrl}
                type="url"
                inputMode="url"
                placeholder="https:// — a link to your CV, scholar page, or personal site"
                maxLength={ADVISORY_APPLICATION_LIMITS.cvUrl}
                value={values.cvUrl}
                onChange={handleChange("cvUrl")}
              />

            {state === "error" && serverError && (
              <Notice tone="danger" live="alert">{serverError}</Notice>
            )}

            <div className="editorial-section">
              <h2>Application privacy</h2>
              <p>{ADVISORY_APPLICATION_POLICY.purpose}</p>
              <DefinitionRows
              rows={[
                { term: "Fields", value: `${ADVISORY_APPLICATION_POLICY.collectedFields.join(", ")}.` },
                { term: "Access", value: ADVISORY_APPLICATION_POLICY.access },
                { term: "Retention", value: ADVISORY_APPLICATION_POLICY.retention },
                { term: "Deletion", value: ADVISORY_APPLICATION_POLICY.deletion },
                { term: "Security", value: ADVISORY_APPLICATION_POLICY.security },
                { term: "Response", value: ADVISORY_APPLICATION_POLICY.response },
              ]}
            />
              <p>
                Full details are in the <Link href="/privacy#applications">privacy notice</Link>. Policy version {ADVISORY_APPLICATION_POLICY.schemaVersion}, effective {formatPublicDate(ADVISORY_APPLICATION_POLICY.effectiveOn, "long")}.
              </p>
              <Checkbox label="I have read these terms and consent to this processing for my application."
                  required
                  checked={values.consent}
                  onChange={(event) => {
                    setValues((previous) => ({ ...previous, consent: event.target.checked }));
                    if (errors.consent) setErrors((previous) => ({ ...previous, consent: undefined }));
                  }}
                aria-invalid={!!errors.consent}
                hint={errors.consent}
                />
            </div>

            <Button
                type="submit"
                variant="primary"
                busy={state === "submitting"}
              >
                {state === "submitting" ? "Sending…" : "Submit application"}
              </Button>
          </form>
        )}
      </section>
      <aside className="form-page__aside" aria-label="Before you apply">
        <h2>Before you apply</h2>
        <p>
          Read the <Link href="/about/advisory-board">board charter</Link>. It explains the advisory-only remit,
          expected workload, conflicts, compensation, confidentiality, and publication terms.
        </p>
        <h2>What happens next</h2>
        <p>
          Fernando Baliño reads each application. Submission does not confer
          membership, a review role, or endorsement.
        </p>
      </aside>
      </div>
    </>
  );
}
