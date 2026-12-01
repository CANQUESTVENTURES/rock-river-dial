import { createFileRoute } from "@tanstack/react-router";
import { probeStation } from "@/lib/link-check";
import { stationById } from "@/lib/stations";

export const Route = createFileRoute("/api/links")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const ids = [
          ...new Set(
            (new URL(request.url).searchParams.get("ids") ?? "")
              .split(",")
              .map((id) => id.trim())
              .filter((id) => /^[a-z0-9-]{1,40}$/.test(id)),
          ),
        ].slice(0, 8);
        const up: string[] = [];
        const down: string[] = [];
        await Promise.all(
          ids.map(async (id) => {
            const station = stationById(id);
            if (station && (await probeStation(station))) up.push(id);
            else down.push(id);
          }),
        );
        return Response.json({ up, down }, { headers: { "Cache-Control": "no-store" } });
      },
    },
  },
});
