"use client";

import { useState } from "react";

import { LetterPicker } from "@/components/country/LetterPicker";

const AVAILABLE = new Set("ABCDEFGHIJKLMNOPQRSTUVWYZ");

export function LetterPickerDemo() {
  const [letter, setLetter] = useState("C");
  return <LetterPicker label="First letter" available={AVAILABLE} value={letter} onChange={setLetter} />;
}
