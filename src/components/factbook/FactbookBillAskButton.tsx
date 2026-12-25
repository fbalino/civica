"use client";

import { Button } from "@/components/editorial/Button";
import { dispatchCivicaAsk } from "@/lib/shell/events";

/** Opens the page's assistant with a question about one bill. */
export function FactbookBillAskButton({ title, countryName }: { title: string; countryName: string }) {
  return (
    <Button
      variant="text"
      size="sm"
      aria-label={`Ask Civica about ${title}`}
      onClick={() =>
        dispatchCivicaAsk(
          `Explain "${title}": what does it actually do, who wins, who loses, and where is it in ${countryName}'s legislative process?`,
        )
      }
    >
      Ask Civica
    </Button>
  );
}
