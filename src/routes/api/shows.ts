import { createFileRoute } from "@tanstack/react-router";
import { isAct, SCRIPTURE_ACTS } from "@/lib/acts";
import { scriptureBooks, showsFor, yearsFor } from "@/lib/tapes";

export const Route = createFileRoute("/api/shows")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const act = url.searchParams.get("act") ?? "";
        if (!isAct(act)) return new Response("Unknown show", { status: 404 });
        const yearRaw = url.searchParams.get("year");
        if (SCRIPTURE_ACTS.includes(act)) {
          return Response.json(
            { books: scriptureBooks(act) },
            { headers: { "Cache-Control": "public, max-age=3600" } },
          );
        }
        try {
          if (!yearRaw) {
            const years = await yearsFor(act);
            return Response.json({ years }, { headers: { "Cache-Control": "no-store" } });
          }
          if (!/^\d{1,4}$/.test(yearRaw)) return new Response("Bad year", { status: 400 });
          const year = Number(yearRaw);
          if (year !== 0 && (year < 1930 || year > 2026)) {
            return new Response("Bad year", { status: 400 });
          }
          const shows = await showsFor(act, year);
          return Response.json({ shows }, { headers: { "Cache-Control": "no-store" } });
        } catch {
          return new Response("Shows unavailable", { status: 502 });
        }
      },
    },
  },
});
