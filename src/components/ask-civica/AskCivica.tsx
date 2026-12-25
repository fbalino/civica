"use client";

import { useEffect, useState, type ComponentType } from "react";

import { Button } from "@/components/editorial/Button";
import { Notice } from "@/components/editorial/Notice";
import { Sheet } from "@/components/editorial/Sheet";
import { Skeleton } from "@/components/editorial/Skeleton";
import { onCivicaAsk } from "@/lib/shell/events";
import type { AskCivicaPanelProps } from "./AskCivicaPanel";

export interface AskCivicaProps {
  /** The country it answers about, and its name. */
  slug: string;
  name: string;
}

/**
 * The assistant of a country's pages. It draws nothing until a reader presses
 * something that calls `dispatchCivicaAsk`; only then does the browser fetch
 * the conversation and what sets its answers. A conversation kept from an
 * earlier visit waits inside and never opens by itself.
 */
export function AskCivica({ slug, name }: AskCivicaProps) {
  const [open, setOpen] = useState(false);
  const [asked, setAsked] = useState<AskCivicaPanelProps["asked"]>(null);
  const [Panel, setPanel] = useState<ComponentType<AskCivicaPanelProps> | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(
    () =>
      onCivicaAsk(({ question, autoSend = true }) => {
        setAsked(question ? { question, send: autoSend } : null);
        setOpen(true);
      }),
    [],
  );

  const wanted = open && !Panel && !failed;
  useEffect(() => {
    if (!wanted) return;
    let current = true;
    import("./AskCivicaPanel").then(
      (loaded) => current && setPanel(() => loaded.AskCivicaPanel),
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [wanted]);

  return (
    <Sheet label={`Ask Civica AI about ${name}`} side="end" open={open} onClose={() => setOpen(false)}>
      {Panel ? (
        <Panel slug={slug} name={name} asked={asked} onTaken={() => setAsked(null)} />
      ) : failed ? (
        <Notice tone="danger" live="alert" title="The assistant could not be loaded">
          <p>Check your connection.</p>
          <Button size="sm" variant="secondary" onClick={() => setFailed(false)}>
            Try again
          </Button>
        </Notice>
      ) : (
        <Skeleton lines={4} label="Loading the assistant" />
      )}
    </Sheet>
  );
}
