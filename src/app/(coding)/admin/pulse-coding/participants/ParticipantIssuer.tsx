"use client";

import { useState } from "react";
import { Button } from "@/components/editorial/Button";
import { Select, TextField } from "@/components/editorial/Field";

interface StudyOption {
  id: string;
  title: string;
}

export function ParticipantIssuer({ studies }: { studies: StudyOption[] }) {
  const [accessCode, setAccessCode] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(formData: FormData) {
    setPending(true);
    setAccessCode(null);
    setMessage(null);
    try {
      const response = await fetch("/api/pulse-coding/admin/participants", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(Object.fromEntries(formData)),
      });
      const body = (await response.json()) as {
        accessCode?: string;
        assignments?: number;
        error?: string;
      };
      if (!response.ok || !body.accessCode)
        throw new Error(body.error || "Access could not be issued.");
      setAccessCode(body.accessCode);
      setMessage(`Created ${body.assignments ?? 0} packet assignments.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Access could not be issued.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form action={submit} className="admin-form">
      <Select label="Study" id="studyId" name="studyId" required>
          {studies.map((study) => (
            <option key={study.id} value={study.id}>{study.title}</option>
          ))}
        </Select>
      <TextField label="Pseudonym" id="pseudonym" name="pseudonym" required maxLength={80} />
      <div className="admin-grid-2">
        <Select label="Role slot" id="slot" name="slot" required>
            <option value="coder_a">Coder A</option>
            <option value="coder_b">Coder B</option>
            <option value="adjudicator">Adjudicator</option>
          </Select>
        <Select label="Participant type" id="actorType" name="actorType" required>
            <option value="qualified_human">Qualified human</option>
            <option value="agent_dry_pilot">Agent dry pilot</option>
          </Select>
      </div>
      <Select label="Use status" id="useStatus" name="useStatus" required>
          <option value="dry_run_not_gold">Dry run — not gold</option>
          <option value="evaluation_candidate">Evaluation candidate</option>
        </Select>
      <Button type="submit" disabled={pending || studies.length === 0}>
        {pending ? "Issuing…" : "Issue access"}
      </Button>
      {message ? <p className="admin-hint" role="status">{message}</p> : null}
      {accessCode ? (
        <div className="admin-note coding-access-code" role="status">
          <strong>Copy this code now.</strong> It is shown once and is never stored in plaintext.
          <code>{accessCode}</code>
        </div>
      ) : null}
    </form>
  );
}
