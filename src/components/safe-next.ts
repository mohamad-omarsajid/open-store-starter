/** Same-site paths only, so ?next= can't send people to another site. */
export function safeNext(next: string | null | undefined, fallback = "/account") {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  // Browsers drop tabs/newlines in URLs ("/\t/evil.example" becomes "//evil.example") and read "\" as "/".
  if (/[\s\u0000-\u001f\u007f\\]/.test(next)) return fallback;
  try {
    // Must still be this site once the browser resolves it.
    if (new URL(next, "http://same.invalid").host !== "same.invalid") return fallback;
  } catch {
    return fallback;
  }
  return next;
}
