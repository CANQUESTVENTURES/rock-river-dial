import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { APP_NAME, APP_VERSION } from "@/lib/app-meta";
import { CONTACT_ADS_EMAIL, CONTACT_TOPICS, type ContactTopic } from "@/lib/contact";
import { SiteLinks } from "@/components/site-links";

export const Route = createFileRoute("/about")({
  component: About,
});

function About() {
  const [topic, setTopic] = useState<ContactTopic>("Feedback");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const thanksRef = useRef<HTMLParagraphElement>(null);

  // The form, and the Send button that had focus, is gone by now.
  useEffect(() => {
    if (sent) thanksRef.current?.focus({ preventScroll: true });
  }, [sent]);

  function chooseTopic(next: ContactTopic) {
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
      <div className="about-body">
        <p>
          The Midwest Dial is a retro radio and classified bulletin for Rockford, Beloit,
          Janesville, the Quad Cities, Des Moines, Madison, Minneapolis–St. Paul, and Chicago. Set
          your home city for local stations or cruise the region!
        </p>
        <h2>Credits</h2>
        <p>
          Midwest Dial was built by CanQuest Ventures to serve its home region and the people of its
          local communities.
        </p>
        <h2>Sources</h2>
        <p>
          A station is listed only after its stream returned real audio. Notes on what was skipped,
          and on archive rights, are in the project notes that ship with the source.
        </p>
        <p>
          City maps are simplified from OpenStreetMap data, © OpenStreetMap contributors, used under
          the Open Database License. The Web Archive map uses Natural Earth, which is public domain.
        </p>
        <p>
          If you'd like your station removed from Midwest Dial, please{" "}
          <button
            type="button"
            className="about-inline"
            onClick={() => chooseTopic("Station removal")}
          >
            contact us
          </button>
          .
        </p>
        <p>
          Midwest Dial's Classifieds are a local bulletin for each city, where businesses and
          neighbors post paid ads for local listeners. Interested in a spot?{" "}
          <button type="button" className="about-inline" onClick={() => chooseTopic("Classifieds")}>
            Reach out
          </button>
          .
        </p>
        <h2>Contact</h2>
        <p className="about-mail">
          Classifieds and ads: <a href={`mailto:${CONTACT_ADS_EMAIL}`}>{CONTACT_ADS_EMAIL}</a>
        </p>
        {sent ? (
          <p ref={thanksRef} tabIndex={-1} className="about-thanks" role="status">
            Thanks. We have your note.
          </p>
        ) : (
          <form className="about-form" onSubmit={onSubmit}>
            <label>
              Name
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={80}
                required
                autoComplete="name"
              />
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
              <select
                value={topic}
                onChange={(event) => setTopic(event.target.value as ContactTopic)}
              >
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
            {error ? (
              <p className="about-form-error" role="alert">
                {error}
              </p>
            ) : null}
            <button type="submit" className="about-send" disabled={pending}>
              {pending ? "Sending" : "Send"}
            </button>
          </form>
        )}
      </div>
      <SiteLinks current="/about" />
    </main>
  );
}
