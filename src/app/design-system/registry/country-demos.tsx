"use client";

import { useState } from "react";

import { AskCivica } from "@/components/ask-civica/AskCivica";
import { LetterPicker } from "@/components/country/LetterPicker";
import { Button } from "@/components/editorial/Button";
import { dispatchCivicaAsk } from "@/lib/shell/events";

const AVAILABLE = new Set("ABCDEFGHIJKLMNOPQRSTUVWYZ");

export function LetterPickerDemo() {
  const [letter, setLetter] = useState("C");
  return <LetterPicker label="First letter" available={AVAILABLE} value={letter} onChange={setLetter} />;
}

export function AskCivicaDemo() {
  return (
    <>
      <Button variant="secondary" aria-haspopup="dialog" onClick={() => dispatchCivicaAsk("", { autoSend: false })}>
        Ask about Uruguay
      </Button>
      <AskCivica slug="uruguay" name="Uruguay" />
    </>
  );
}
