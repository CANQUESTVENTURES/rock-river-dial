import { createFileRoute } from "@tanstack/react-router";
import { probeAudioUrl } from "@/lib/link-check";

const UA = "Mozilla/5.0 (compatible; MidwestDial/1.0)";

function fail(error: string, status = 400) {
  return Response.json({ ok: false, error }, { status, headers: { "Cache-Control": "no-store" } });
}

async function mp3FromItem(id: string): Promise<string | null> {
  const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(id)}`, {
    headers: { "User-Agent": UA, Accept: "application/json" },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) return null;
  const body = (await res.json()) as {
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

async function resolve(input: string): Promise<string> {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new Error("That link is not a URL.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Use an http or https link.");
  }
  if (input.length > 500) throw new Error("That link is too long.");
  const host = url.hostname.replace(/^www\./, "");
  if (host !== "archive.org") return input;
  const details = url.pathname.match(/^\/details\/([^/]+)/);
  const download = url.pathname.match(/^\/download\/([^/]+)\/(.+)$/);
  if (download && /\.(mp3|aac|ogg|m4a|flac)$/i.test(download[2] ?? "")) return input;
  const id = details?.[1] ?? url.pathname.match(/^\/download\/([^/]+)/)?.[1];
  if (!id) throw new Error("Use an archive.org item or collection link.");
  const audio = await resolveArchive(decodeURIComponent(id));
  if (!audio) throw new Error("No playable audio turned up at that archive.org link.");
  return audio;
}

export const Route = createFileRoute("/api/check-stream")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: { url?: string };
        try {
          body = (await request.json()) as { url?: string };
        } catch {
          return fail("Send a link to check.");
        }
        const raw = body.url?.trim() ?? "";
        if (!raw) return fail("Add a stream link.");
        let stream: string;
        try {
          stream = await resolve(raw);
        } catch (err) {
          return fail(err instanceof Error ? err.message : "That link did not resolve.");
        }
        const probe = await probeAudioUrl(stream);
        if (!probe.ok) {
          return fail("That link did not return audio. Check the address and try again.");
        }
        return Response.json({ ok: true, stream }, { headers: { "Cache-Control": "no-store" } });
      },
    },
  },
});
