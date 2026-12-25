import { createFileRoute } from "@tanstack/react-router";
import { fromOtherSite } from "@/lib/request-guard";
import { fetchPublic } from "@/lib/safe-fetch";
import { STREAM_BY_ID, stationById } from "@/lib/stations";
import { episodeFor, trackUrl } from "@/lib/tapes";
import { decodeUserStream } from "@/lib/user-stations";

function mimeFor(url: string, header: string | null): string | null {
  const raw = header?.split(";")[0]?.trim().toLowerCase() ?? "";
  if (raw.includes("text/html") || raw.includes("json") || raw.includes("xml")) return null;
  if (raw === "audio/aacp" || raw === "application/aacp") return "audio/aac";
  if (raw.startsWith("audio/")) return raw;
  if (url.includes("mp3")) return "audio/mpeg";
  if (url.includes("aac")) return "audio/aac";
  if (raw === "application/octet-stream" || raw === "") return "audio/mpeg";
  return null;
}

/** How long an upstream may take to answer. Once audio flows there is no limit. */
const CONNECT_MS = 20000;

type Source = "live" | "file" | "user";

async function proxy(upstream: string, request: Request, source: Source): Promise<Response> {
  const file = source === "file";
  const headers: Record<string, string> = {
    "User-Agent": "Mozilla/5.0 (compatible; RockRiverDial/1.0)",
    Accept: "*/*",
    "Accept-Encoding": "identity",
    "Icy-MetaData": "0",
  };
  const range = file ? (request.headers.get("range")?.trim() ?? "") : "";
  if (/^bytes=\d+-\d*$/.test(range)) headers.Range = range;

  const slow = new AbortController();
  const timer = setTimeout(() => slow.abort(), CONNECT_MS);
  let upstreamRes: Response;
  try {
    upstreamRes = await fetchPublic(
      upstream,
      { headers, signal: AbortSignal.any([request.signal, slow.signal]) },
      new URL(request.url).hostname,
    );
  } catch {
    return new Response("Stream unavailable", { status: 502 });
  } finally {
    clearTimeout(timer);
  }

  if ((!upstreamRes.ok && upstreamRes.status !== 206) || !upstreamRes.body) {
    await upstreamRes.body?.cancel().catch(() => {});
    return new Response("Stream unavailable", { status: 502 });
  }

  // A listener's own link has to say it is audio: its address is not evidence.
  const mime = mimeFor(source === "user" ? "" : upstream, upstreamRes.headers.get("content-type"));
  if (!mime) {
    await upstreamRes.body.cancel().catch(() => {});
    return new Response("Stream unavailable", { status: 502 });
  }

  const out = new Headers({
    "Content-Type": mime,
    "Cache-Control": file ? "private, max-age=3600" : "no-store",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": source === "user" ? "same-origin" : "cross-origin",
  });
  if (source !== "user") {
    out.set("Access-Control-Allow-Origin", "*");
    out.set("Access-Control-Expose-Headers", "Content-Length, Content-Range, Accept-Ranges");
  }
  if (file) {
    out.set("Accept-Ranges", "bytes");
    const len = upstreamRes.headers.get("content-length");
    const span = upstreamRes.headers.get("content-range");
    if (len) out.set("Content-Length", len);
    if (span) out.set("Content-Range", span);
  }

  return new Response(upstreamRes.body, {
    status: upstreamRes.status === 206 ? 206 : 200,
    headers: out,
  });
}

export const Route = createFileRoute("/api/air")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const user = url.searchParams.get("user");
        if (user) {
          if (fromOtherSite(request)) return new Response("Not allowed", { status: 403 });
          const upstream = decodeUserStream(user);
          if (!upstream) return new Response("Unknown station", { status: 404 });
          return proxy(upstream, request, "user");
        }

        const tape = url.searchParams.get("tape");
        if (tape) {
          const index = Number(url.searchParams.get("n") ?? "0");
          const upstream = trackUrl(tape, Number.isFinite(index) ? index : 0);
          if (!upstream) return new Response("Unknown show", { status: 404 });
          return proxy(upstream, request, "file");
        }

        const id = url.searchParams.get("id") ?? "";
        const station = stationById(id);
        if (station?.feed) {
          try {
            const upstream = await episodeFor(id);
            if (!upstream) return new Response("Episode unavailable", { status: 502 });
            return proxy(upstream, request, "file");
          } catch {
            return new Response("Episode unavailable", { status: 502 });
          }
        }

        const upstream = STREAM_BY_ID[id];
        if (!upstream) return new Response("Unknown station", { status: 404 });
        return proxy(upstream, request, "live");
      },
    },
  },
});
