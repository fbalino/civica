// CLM-012: exported so contract/registry.ts, helpers.ts, and deprecation.ts
// share the real header values without pulling DB or site-state modules into
// client-reachable or static-config modules.
export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
} as const;
