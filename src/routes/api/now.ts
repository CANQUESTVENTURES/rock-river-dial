import { createFileRoute } from "@tanstack/react-router";
import { readNowPlaying, type NowPlaying } from "@/lib/now-playing";
import { stationById } from "@/lib/stations";
import { cueFor, episodeFor } from "@/lib/tapes";

/** One stream read serves everyone on the station until the next poll. Empty answers are not kept. */
const TITLE_MS = 10_000;
const titles = new Map<string, { now: NowPlaying; until: number }>();

export const Route = createFileRoute("/api/now")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const id = new URL(request.url).searchParams.get("id") ?? "";
        const station = stationById(id);
        const empty = Response.json(
          { title: "", artist: "" },
          { headers: { "Cache-Control": "no-store" } },
        );
        if (!station) return new Response("Unknown station", { status: 404 });
        if (station.feed) {
          try {
            await episodeFor(id);
          } catch {
            /* the episode title can wait */
          }
        }
        const cue = cueFor(id);
        if (cue) return Response.json(cue, { headers: { "Cache-Control": "no-store" } });
        if (!station.stream) return empty;
        const recent = titles.get(id);
        if (recent && recent.until > Date.now())
          return Response.json(recent.now, { headers: { "Cache-Control": "no-store" } });
        try {
          const now = await readNowPlaying(station.stream, AbortSignal.timeout(7000));
          if (now) titles.set(id, { now, until: Date.now() + TITLE_MS });
          return Response.json(now ?? { title: "", artist: "" }, {
            headers: { "Cache-Control": "no-store" },
          });
        } catch {
          return empty;
        }
      },
    },
  },
});
