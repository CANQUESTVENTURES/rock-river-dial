import { createFileRoute } from "@tanstack/react-router";
import { isAct } from "@/lib/acts";
import { isShowYear } from "@/lib/show-year";
import { pickAct, type TapeQuery } from "@/lib/tapes";

function queryFrom(url: URL): TapeQuery | null {
  const date = url.searchParams.get("date");
  const yearRaw = url.searchParams.get("year");
  const monthRaw = url.searchParams.get("month");
  const ref = url.searchParams.get("ref");
  const query: TapeQuery = {};
  if (ref) {
    if (!/^[a-z0-9]{1,10}$/.test(ref)) return null;
    query.ref = ref;
    return query;
  }
  if (date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    query.date = date;
    return query;
  }
  if (yearRaw) {
    if (!/^\d{1,4}$/.test(yearRaw)) return null;
    const year = Number(yearRaw);
    if (!isShowYear(year)) return null;
    query.year = year;
  }
  if (monthRaw) {
    if (!query.year || !/^\d{1,2}$/.test(monthRaw)) return null;
    const month = Number(monthRaw);
    if (month < 1 || month > 12) return null;
    query.month = month;
  }
  return query;
}

export const Route = createFileRoute("/api/pick")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const act = url.searchParams.get("act") ?? "";
        if (!isAct(act)) return new Response("Unknown show", { status: 404 });
        const query = queryFrom(url);
        if (!query) return new Response("Bad date", { status: 400 });
        try {
          const tape = await pickAct(act, query);
          return Response.json(
            {
              token: tape.token,
              title: tape.title,
              artist: tape.artist,
              date: tape.date,
              ref: tape.ref,
              titles: tape.titles,
              count: tape.tracks.length,
            },
            { headers: { "Cache-Control": "no-store" } },
          );
        } catch {
          return new Response("Show unavailable", { status: 502 });
        }
      },
    },
  },
});
