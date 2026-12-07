import { createFileRoute } from "@tanstack/react-router";
import { isContactTopic } from "@/lib/contact";

type Note = {
  name: string;
  email: string;
  topic: string;
  message: string;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function readNote(body: unknown): Note | null {
  if (!body || typeof body !== "object") return null;
  const record = body as Record<string, unknown>;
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
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return Response.json({ ok: false, error: "Check the form and try again." }, { status: 400 });
        }
        const note = readNote(body);
        if (!note) {
          return Response.json({ ok: false, error: "Check the form and try again." }, { status: 400 });
        }
        console.info("midwest-dial contact", JSON.stringify(note));
        return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
      },
    },
  },
});
