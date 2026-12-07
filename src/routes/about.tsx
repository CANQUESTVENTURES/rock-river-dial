import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { APP_NAME, APP_VERSION } from "@/lib/app-meta";
import { CONTACT_ADS_EMAIL, CONTACT_TOPICS, isContactTopic, type ContactTopic } from "@/lib/contact";
import { SiteLinks } from "@/components/site-links";

type Panel = "about" | "sources" | "contact";

export const Route = createFileRoute("/about")({
  validateSearch: (search: Record<string, unknown>): { panel: Panel; topic: ContactTopic | "" } => {
    const panel: Panel = search.panel === "sources" || search.panel === "contact" ? search.panel : "about";
    const topic = isContactTopic(search.topic) ? search.topic : "";
    return { panel, topic };
  },
  component: About,
});

function About() {
  const search = Route.useSearch();
  const [panel, setPanel] = useState<Panel>(search.panel);
  const [topic, setTopic] = useState<ContactTopic>(search.topic === "" ? "Feedback" : search.topic);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  function openContact(next: ContactTopic) {
    setPanel("contact");
    setTopic(next);
    setSent(false);
    window.setTimeout(() => document.getElementById("contact-message")?.focus(), 0);
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ name, email, topic, message }),
      });
      if (!res.ok) {
        setError("Check the form and try again.");
        return;
      }
      setSent(true);
    } catch {
      setError("Check the form and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="legal about-page">
      <p className="about-back">
        <Link to="/">Back to the dial</Link>
      </p>
      <h1>About {APP_NAME}</h1>
      <p className="about-version">Version {APP_VERSION}</p>
      <div className="about-tabs" role="tablist" aria-label="About">
        {(
          [
            ["about", "About"],
            ["sources", "Sources"],
            ["contact", "Contact"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={panel === id}
            className="about-tab"
            onClick={() => setPanel(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="about-panel" role="tabpanel">
        {panel === "about" ? (
          <>
            <p>
              The Midwest Dial is a retro radio and classified bulletin for Rockford, Beloit,
              Janesville, the Quad Cities, Des Moines, Madison, Minneapolis–St. Paul, and Chicago. Set
              your home city for local stations or cruise the region!
            </p>
            <h2>Credits</h2>
            <p>
              Midwest Dial was built by CanQuest Ventures to serve its home region and the people of
              its local communities.
            </p>
          </>
        ) : null}
        {panel === "sources" ? (
          <>
            <h2>Sources</h2>
            <p>
              A station is listed only after its stream returned real audio. Notes on what was
              skipped, and on archive rights, are in the project notes that ship with the source.
            </p>
            <p>
              If you'd like your station removed from Midwest Dial, please{" "}
              <button type="button" className="about-inline" onClick={() => openContact("Station removal")}>
                contact us
              </button>
              .
            </p>
          </>
        ) : null}
        {panel === "contact" ? (
          <>
            <h2>Contact</h2>
            <p className="about-mail">
              Classifieds and ads:{" "}
              <a href={`mailto:${CONTACT_ADS_EMAIL}`}>{CONTACT_ADS_EMAIL}</a>
            </p>
            <p>
              Midwest Dial's Classifieds are a local bulletin for each city, where businesses and
              neighbors post paid ads for local listeners. Interested in a spot?{" "}
              <button type="button" className="about-inline" onClick={() => openContact("Classifieds")}>
                Reach out
              </button>
              .
            </p>
            {sent ? (
              <p className="about-thanks" role="status">
                Thanks. We have your note.
              </p>
            ) : (
              <form className="about-form" onSubmit={onSubmit}>
                <label>
                  Name
                  <input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required />
                </label>
                <label>
                  Email
                  <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    maxLength={120}
                    required
                    autoComplete="email"
                  />
                </label>
                <label>
                  Topic
                  <select value={topic} onChange={(event) => setTopic(event.target.value as ContactTopic)}>
                    {CONTACT_TOPICS.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Message
                  <textarea
                    id="contact-message"
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                    maxLength={2000}
                    rows={2}
                    required
                  />
                </label>
                {error ? <p className="about-form-error">{error}</p> : null}
                <button type="submit" className="about-send" disabled={pending}>
                  {pending ? "Sending" : "Send"}
                </button>
              </form>
            )}
          </>
        ) : null}
      </div>
      <SiteLinks current="/about" />
    </main>
  );
}
