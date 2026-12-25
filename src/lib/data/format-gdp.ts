import { formatPublicNumber } from "@/lib/i18n/presentation";

/** Compact US-dollar amount for a GDP figure given in raw dollars: "$5.2T", "$215B". */
export function formatGdp(n: number | null | undefined): string | null {
  if (n == null) return null;
  return n >= 1_000_000 ? `$${formatPublicNumber(n, { notation: "compact", maximumFractionDigits: 1 })}` : `$${formatPublicNumber(n)}`;
}
