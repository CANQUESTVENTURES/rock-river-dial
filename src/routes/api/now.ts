import { createFileRoute } from "@tanstack/react-router";
import { readNowPlaying } from "@/lib/now-playing";
import { stationById } from "@/lib/stations";
import { cueFor, episodeFor } from "@/lib/tapes";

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
        try {
          const now = await readNowPlaying(station.stream, AbortSignal.timeout(7000));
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
