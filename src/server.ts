import handler, { createServerEntry } from "@tanstack/react-start/server-entry";

// Test build: keep every dynamic response out of search indexes. Static assets
// get the same header from public/_headers.
export default createServerEntry({
  async fetch(request) {
    const response = await handler.fetch(request);
    const out = new Response(response.body, response);
    out.headers.set("X-Robots-Tag", "noindex, nofollow");
    return out;
  },
});
