import handler, { createServerEntry } from "@tanstack/react-start/server-entry";

/**
 * Inline scripts stay allowed because the framework streams its hydration data in them. Images may come from
 * any https host: a saved station can carry its own lock-screen picture. Everything else is this origin only.
 */
const PAGE_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "media-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join("; ");

// Test build: keep every dynamic response out of search indexes. Static assets
// get the same headers from public/_headers.
export default createServerEntry({
  async fetch(request) {
    const response = await handler.fetch(request);
    const out = new Response(response.body, response);
    out.headers.set("X-Robots-Tag", "noindex, nofollow");
    out.headers.set("X-Content-Type-Options", "nosniff");
    out.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    out.headers.set("Strict-Transport-Security", "max-age=31536000");
    // The dev server is left alone: it injects its own scripts and is previewed inside a frame.
    if (import.meta.env.PROD && out.headers.get("Content-Type")?.startsWith("text/html")) {
      out.headers.set("Content-Security-Policy", PAGE_POLICY);
      out.headers.set("X-Frame-Options", "SAMEORIGIN");
      out.headers.set(
        "Permissions-Policy",
        "geolocation=(self), camera=(), microphone=(), payment=()",
      );
    }
    return out;
  },
});
