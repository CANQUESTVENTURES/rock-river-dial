import { createFileRoute } from "@tanstack/react-router";
import { showsFor, yearsFor, type TapeAct } from "@/lib/tapes";

function isAct(value: string): value is TapeAct {
  return value === "phish" || value === "dead" || value === "phc";
}

export const Route = createFileRoute("/api/shows")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const act = url.searchParams.get("act") ?? "";
        if (!isAct(act)) return new Response("Unknown show", { status: 404 });
        const yearRaw = url.searchParams.get("year");
        try {
          if (!yearRaw) {
            const years = await yearsFor(act);
            return Response.json({ years }, { headers: { "Cache-Control": "no-store" } });
          }
          if (!/^\d{4}$/.test(yearRaw)) return new Response("Bad year", { status: 400 });
          const year = Number(yearRaw);
          if (year < 1965 || year > 2026) return new Response("Bad year", { status: 400 });
          const shows = await showsFor(act, year);
          return Response.json({ shows }, { headers: { "Cache-Control": "no-store" } });
        } catch {
          return new Response("Shows unavailable", { status: 502 });
        }
      },
    },
  },
});
