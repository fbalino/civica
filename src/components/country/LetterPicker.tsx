"use client";

import "./letter-picker.css";

const LETTERS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];

/** The letter a name is filed under: "The Gambia" and "Åland" under G and A. */
export function filedUnder(name: string): string {
  const letter = name.normalize("NFD").replace(/^The /, "").trim().charAt(0).toUpperCase();
  return LETTERS.includes(letter) ? letter : "#";
}

type LetterPickerProps = {
  /** Letters that have something under them. The rest stay in place and cannot be pressed. */
  available: ReadonlySet<string>;
  /** What the letters lead to: "Countries by first letter". */
  label: string;
} & (
  | { /** Shows one letter at a time. */ value: string; onChange: (letter: string) => void; hrefFor?: undefined; current?: undefined }
  | { /** Goes to that letter further down the page. */ hrefFor: (letter: string) => string; /** The letter being read. */ current?: string; value?: undefined; onChange?: undefined }
);

/** The alphabet as a block of squares, each large enough for a finger. */
export function LetterPicker({ available, label, value, onChange, hrefFor, current }: LetterPickerProps) {
  const Frame = hrefFor ? "nav" : "div";
  return (
    <Frame className="letter-picker" aria-label={label} role={hrefFor ? undefined : "group"}>
      {LETTERS.map((letter) =>
        !available.has(letter) ? (
          <span key={letter} className="letter-picker__letter" data-empty="" aria-hidden="true">{letter}</span>
        ) : hrefFor ? (
          <a key={letter} className="letter-picker__letter" href={hrefFor(letter)} aria-current={letter === current ? "location" : undefined}>{letter}</a>
        ) : (
          <button key={letter} type="button" className="letter-picker__letter" aria-pressed={letter === value} onClick={() => onChange(letter)}>
            {letter}
          </button>
        ),
      )}
    </Frame>
  );
}
