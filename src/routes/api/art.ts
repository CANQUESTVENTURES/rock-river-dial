import { createFileRoute } from "@tanstack/react-router";
import { APP_NAME } from "@/lib/app-meta";
import { stationById } from "@/lib/stations";

function escape(value: string): string {
  return (
    value
      // eslint-disable-next-line no-control-regex -- control characters make the whole SVG invalid
      .replace(/[\u0000-\u001f\ufffe\uffff]|\p{Surrogate}/gu, "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
  );
}

/** Lock-screen art: call letters on the Midwest Dial mark. No outside images. */
export const Route = createFileRoute("/api/art")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const query = new URL(request.url).searchParams;
        const station = stationById(query.get("id") ?? "");
        const call = (query.get("call") || station?.call || "FM").slice(0, 8);
        const name = query.get("name") || station?.name || APP_NAME;
        const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#070814"/>
  <circle cx="256" cy="256" r="210" fill="none" stroke="#3de7ff" stroke-width="10"/>
  <circle cx="256" cy="256" r="168" fill="none" stroke="#ff3dbe" stroke-width="4" opacity="0.8"/>
  <path d="M256 78 L270 250 L256 268 L242 250 Z" fill="#ffd0ef"/>
  <circle cx="256" cy="268" r="16" fill="#3de7ff"/>
  <text x="256" y="360" text-anchor="middle" fill="#f4f7ff" font-family="ui-sans-serif,system-ui,sans-serif" font-size="54" font-weight="700">${escape(call)}</text>
  <text x="256" y="410" text-anchor="middle" fill="#8ec9ff" font-family="ui-sans-serif,system-ui,sans-serif" font-size="22">${escape(name.slice(0, 28))}</text>
</svg>`;
        return new Response(svg, {
          headers: {
            "Content-Type": "image/svg+xml; charset=utf-8",
            "Cache-Control": "public, max-age=86400",
            // Opened directly, an SVG is a page on this origin. Give it nothing to run.
            "Content-Security-Policy": "default-src 'none'; sandbox",
          },
        });
      },
    },
  },
});
