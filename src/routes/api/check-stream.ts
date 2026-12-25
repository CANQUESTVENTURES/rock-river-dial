import { createFileRoute } from "@tanstack/react-router";
import { probeAudioUrl } from "@/lib/link-check";
import { createLimiter, fromOtherSite, readJson } from "@/lib/request-guard";
import { publicUrl, textUpTo } from "@/lib/safe-fetch";

const UA = "Mozilla/5.0 (compatible; MidwestDial/1.0)";

const MAX_ITEM = 8_000_000;
const allow = createLimiter(20, 60_000);

/** A message written for the listener. Anything else that goes wrong stays on the server. */
class LinkError extends Error {}

function fail(error: string, status = 400) {
  return Response.json({ ok: false, error }, { status, headers: { "Cache-Control": "no-store" } });
}

async function mp3FromItem(id: string): Promise<string | null> {
  const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(id)}`, {
    headers: { "User-Agent": UA, Accept: "application/json" },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) return null;
  const body = JSON.parse((await textUpTo(res, MAX_ITEM)) ?? "{}") as {
    files?: { name?: string; format?: string }[];
    metadata?: { mediatype?: string };
  };
  const files = body.files ?? [];
  const mp3 =
    files.find(
      (file) =>
        /vbr mp3/i.test(file.format ?? "") && (file.name ?? "").toLowerCase().endsWith(".mp3"),
    ) ?? files.find((file) => (file.name ?? "").toLowerCase().endsWith(".mp3"));
  if (!mp3?.name) return null;
  return `https://archive.org/download/${encodeURIComponent(id)}/${mp3.name
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
}

async function resolveArchive(id: string): Promise<string | null> {
  const direct = await mp3FromItem(id);
  if (direct) return direct;
  const query = `collection:${id} AND mediatype:audio`;
  const res = await fetch(
    `https://archive.org/advancedsearch.php?q=${encodeURIComponent(query)}&fl[]=identifier&sort[]=downloads+desc&rows=1&output=json`,
    { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(12000) },
  );
  if (!res.ok) return null;
  const body = (await res.json()) as { response?: { docs?: { identifier?: string }[] } };
  const item = body.response?.docs?.[0]?.identifier;
  if (!item) return null;
  return mp3FromItem(item);
}

async function resolve(input: string, selfHost: string): Promise<string> {
  if (input.length > 500) throw new LinkError("That link is too long.");
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new LinkError("That link is not a URL.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new LinkError("Use an http or https link.");
  }
  if (!publicUrl(input, selfHost)) throw new LinkError("That link did not return audio.");
  const host = url.hostname.replace(/^www\./, "");
  if (host !== "archive.org") return input;
  const details = url.pathname.match(/^\/details\/([^/]+)/);
  const download = url.pathname.match(/^\/download\/([^/]+)\/(.+)$/);
  if (download && /\.(mp3|aac|ogg|m4a|flac)$/i.test(download[2] ?? "")) return input;
  const id = details?.[1] ?? url.pathname.match(/^\/download\/([^/]+)/)?.[1];
  // Archive identifiers are plain; anything else could rewrite the search query below.
  if (!id || !/^[A-Za-z0-9._-]{1,120}$/.test(id))
    throw new LinkError("Use an archive.org item or collection link.");
  const audio = await resolveArchive(id);
  if (!audio) throw new LinkError("No playable audio turned up at that archive.org link.");
  return audio;
}

export const Route = createFileRoute("/api/check-stream")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (fromOtherSite(request)) return fail("Not allowed.", 403);
        if (!allow(request)) return fail("Too many links at once. Try again in a minute.", 429);
        const body = await readJson(request, 4096);
        if (!body) return fail("Send a link to check.");
        const raw = typeof body.url === "string" ? body.url.trim() : "";
        if (!raw) return fail("Add a stream link.");
        let stream: string;
        try {
          stream = await resolve(raw, new URL(request.url).hostname);
        } catch (err) {
          return fail(err instanceof LinkError ? err.message : "That link did not resolve.");
        }
        const probe = await probeAudioUrl(stream, new URL(request.url).hostname);
        if (!probe.ok) {
          return fail("That link did not return audio. Check the address and try again.");
        }
        return Response.json({ ok: true, stream }, { headers: { "Cache-Control": "no-store" } });
      },
    },
  },
});
