import { createFileRoute } from "@tanstack/react-router";

/** Public Broadcastify dispatch pages. Raw mp3 mounts are login-walled. */
const FEEDS: Record<string, string> = {
  "25473": "https://www.broadcastify.com/listen/feed/25473",
  "38965": "https://www.broadcastify.com/listen/feed/38965",
  "215": "https://www.broadcastify.com/listen/feed/215",
  "45038": "https://www.broadcastify.com/listen/feed/45038",
  "13671": "https://www.broadcastify.com/listen/feed/13671",
  "18094": "https://www.broadcastify.com/listen/feed/18094",
  "40593": "https://www.broadcastify.com/listen/feed/40593",
};

export const Route = createFileRoute("/api/scan")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const feed = new URL(request.url).searchParams.get("feed") ?? "";
        const page = FEEDS[feed];
        if (!page) return new Response("Unknown scanner", { status: 404 });

        let html = "";
        try {
          const upstream = await fetch(page, {
            headers: {
              "User-Agent":
                "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15",
              Accept: "text/html",
            },
            redirect: "follow",
            signal: AbortSignal.timeout(8000),
          });
          if (!upstream.ok) return new Response("Scanner unavailable", { status: 502 });
          html = await upstream.text();
        } catch {
          return new Response("Scanner unavailable", { status: 502 });
        }

        const match = html.match(/hlsUrl:\s*"((?:\\.|[^"\\])*)"/);
        if (!match?.[1]) return new Response("Scanner unavailable", { status: 502 });
        const raw = match[1].replace(/\\\//g, "/");

        let parsed: URL;
        try {
          parsed = new URL(raw);
        } catch {
          return new Response("Scanner unavailable", { status: 502 });
        }
        const hostOk = parsed.hostname === "broadcastify.com" || parsed.hostname.endsWith(".broadcastify.com");
        const pathOk =
          parsed.pathname.includes(`/feed/${feed}/`) && parsed.pathname.endsWith(".m3u8");
        if (parsed.protocol !== "https:" || !hostOk || !pathOk) {
          return new Response("Scanner unavailable", { status: 502 });
        }

        return Response.json(
          { url: parsed.toString() },
          { headers: { "Cache-Control": "no-store" } },
        );
      },
    },
  },
});
