"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/editorial/Button";
import { EditorialPage } from "@/components/editorial/EditorialPage";
import { Tag } from "@/components/editorial/Tag";
import {
  ADVISORY_APPLICATION_LIMITS,
  ADVISORY_APPLICATION_POLICY,
  validateAdvisoryApplication,
  type AdvisoryApplicationErrors,
  type AdvisoryApplicationField,
  type AdvisoryApplicationInput,
} from "@/lib/research/advisory-application";
import { Notice } from "@/components/editorial/Notice";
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
    <div className="contact-card" role="status" aria-live="polite">
      <div className="contact-success-head">
        <Tag tone="success">Application received</Tag>
      </div>
      <h2 className="contact-success-title">
        Thanks &mdash; your application is in.
      </h2>
      <p className="contact-success-body">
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
    <EditorialPage
      breadcrumbs={[
        { label: "About", href: "/about" },
        { label: "Advisory board", href: "/about/advisory-board" },
        { label: "Apply" },
      ]}
      title="Apply to the advisory board"
    >
      <section className="editorial-section">
        <p className="editorial-page-subtitle">
          Civica Atlas accepts private expressions of interest in the five areas
          named by the charter: governance measurement, political event data,
          research-data curation, data-heavy accessibility, and source rights.
          Fernando Baliño reads each application. Submission does not confer
          membership, a review role, or endorsement.
        </p>
        <p>
          Read the <Link href="/about/advisory-board">board charter</Link> before
          applying. It explains the advisory-only remit, expected workload,
          conflicts, compensation, confidentiality, and publication terms.
        </p>
      </section>

      <section className="editorial-section">
        {state === "success" ? (
          <SuccessPanel />
        ) : (
          <form className="contact-card" onSubmit={submit} noValidate>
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
            <div className="contact-field contact-row">
              <div>
                <TextField
                label="Full name"
                required
                error={errors.name}
                autoComplete="name"
                  maxLength={ADVISORY_APPLICATION_LIMITS.name}
                  value={values.name}
                  onChange={handleChange("name")}
              />
              </div>
              <div>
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
            </div>

            <div className="contact-field contact-row">
              <div>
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
              </div>
              <div>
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
            </div>

            <div className="contact-field">
              <TextField
                label="Primary area of expertise"
                required
                error={errors.expertiseArea}
                placeholder="e.g. Political event data · Accessibility · Source rights"
                maxLength={ADVISORY_APPLICATION_LIMITS.expertiseArea}
                value={values.expertiseArea}
                onChange={handleChange("expertiseArea")}
              />
            </div>

            <div className="contact-field">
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
            </div>

            <div className="contact-field">
              <TextArea
                label="Relevant links"
                error={errors.links}
                placeholder="Publications, Google Scholar, ORCID, LinkedIn — one per line."
                maxLength={ADVISORY_APPLICATION_LIMITS.links}
                value={values.links}
                onChange={handleChange("links")}
              />
            </div>

            <div className="contact-field">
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
              
            </div>

            {state === "error" && serverError && (
              <Notice tone="danger" live="alert">{serverError}</Notice>
            )}

            <div className="contact-privacy-box">
              <h2 className="contact-privacy-title">Application privacy</h2>
              <p>{ADVISORY_APPLICATION_POLICY.purpose}</p>
              <ul>
                <li><strong>Fields:</strong> {ADVISORY_APPLICATION_POLICY.collectedFields.join(", ")}.</li>
                <li><strong>Access:</strong> {ADVISORY_APPLICATION_POLICY.access}</li>
                <li><strong>Retention:</strong> {ADVISORY_APPLICATION_POLICY.retention}</li>
                <li><strong>Deletion:</strong> {ADVISORY_APPLICATION_POLICY.deletion}</li>
                <li><strong>Security:</strong> {ADVISORY_APPLICATION_POLICY.security}</li>
                <li><strong>Response:</strong> {ADVISORY_APPLICATION_POLICY.response}</li>
              </ul>
              <p>
                Full details are in the <Link href="/privacy#applications">privacy notice</Link>. Policy version {ADVISORY_APPLICATION_POLICY.schemaVersion}, effective {ADVISORY_APPLICATION_POLICY.effectiveOn}.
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

            <div className="contact-form-foot">
              <Button
                type="submit"
                variant="primary"
                busy={state === "submitting"}
              >
                {state === "submitting" ? "Sending…" : "Submit application"}
              </Button>
            </div>
          </form>
        )}
      </section>
    </EditorialPage>
  );
}
