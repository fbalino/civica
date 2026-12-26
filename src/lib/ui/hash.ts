/**
 * Decodes a URL hash fragment (with or without leading `#`) into an element ID.
 * Returns an empty string if the fragment contains a malformed percent escape.
 */
export function safeHashId(hash: string): string {
  try {
    return decodeURIComponent(hash.startsWith("#") ? hash.slice(1) : hash);
  } catch {
    return "";
  }
}
