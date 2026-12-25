import { createFileRoute } from "@tanstack/react-router";
import { isContactTopic } from "@/lib/contact";
import { createLimiter, fromOtherSite, readJson } from "@/lib/request-guard";

type Note = {
  name: string;
  email: string;
  topic: string;
  message: string;
};

/** Room for a full 2000-character message in any script, and nothing much larger. */
const MAX_BODY = 16_384;
const allow = createLimiter(5, 60_000);

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function refuse(status: number): Response {
  return Response.json(
    { ok: false, error: "Check the form and try again." },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function readNote(record: Record<string, unknown>): Note | null {
  const name = clean(record.name, 80);
  const email = clean(record.email, 120);
  const topic = clean(record.topic, 40);
  const message = clean(record.message, 2000);
  if (name.length < 1 || name.length > 80) return null;
  if (!EMAIL.test(email) || email.length > 120) return null;
  if (!isContactTopic(topic)) return null;
  if (message.length < 1 || message.length > 2000) return null;
  return { name, email, topic, message };
}

/**
 * Accepts a contact note. No KV or D1 binding is configured, so the note is
 * logged and acknowledged.
 * TODO: persist these notes when a KV or D1 binding exists.
 * Nothing is emailed. DNS and Email Routing are not touched.
 */
export const Route = createFileRoute("/api/contact")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (fromOtherSite(request)) return refuse(403);
        if (!allow(request)) return refuse(429);
        const body = await readJson(request, MAX_BODY);
        const note = body && readNote(body);
        if (!note) return refuse(400);
        console.info("midwest-dial contact", JSON.stringify(note));
        return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
      },
    },
  },
});
