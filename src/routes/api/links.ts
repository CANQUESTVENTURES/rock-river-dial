import { createFileRoute } from "@tanstack/react-router";
import { probeStation } from "@/lib/link-check";
import { stationById } from "@/lib/stations";

const UP_MS = 5 * 60 * 1000;
/** Stations that just answered, so many visitors do not mean many probes. Misses are always tried again. */
const answered = new Map<string, number>();

async function isUp(id: string): Promise<boolean> {
  const station = stationById(id);
  if (!station) return false;
  if ((answered.get(id) ?? 0) > Date.now()) return true;
  if (!(await probeStation(station))) return false;
  answered.set(id, Date.now() + UP_MS);
  return true;
}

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
            if (await isUp(id)) up.push(id);
            else down.push(id);
          }),
        );
        return Response.json({ up, down }, { headers: { "Cache-Control": "no-store" } });
      },
    },
  },
});
