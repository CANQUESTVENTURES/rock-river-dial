import { createFileRoute } from "@tanstack/react-router";

type CfGeo = {
  postalCode?: string;
  country?: string;
  latitude?: string | number;
  longitude?: string | number;
};

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const next = Number(value);
    return Number.isFinite(next) ? next : null;
  }
  return null;
}

/** The visitor's ZIP and coordinates from Cloudflare. No browser permission prompt. */
export const Route = createFileRoute("/api/geo")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const cf = (request as Request & { cf?: CfGeo }).cf;
        const postal = typeof cf?.postalCode === "string" ? cf.postalCode : null;
        const country = typeof cf?.country === "string" ? cf.country : null;
        return Response.json(
          {
            postalCode: postal,
            country,
            latitude: num(cf?.latitude),
            longitude: num(cf?.longitude),
          },
          { headers: { "Cache-Control": "no-store" } },
        );
      },
    },
  },
});
