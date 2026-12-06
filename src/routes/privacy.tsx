import { createFileRoute, Link } from "@tanstack/react-router";
import { APP_NAME } from "@/lib/app-meta";

export const Route = createFileRoute("/privacy")({
  component: Privacy,
});

function Privacy() {
  return (
    <main className="legal">
      <p>
        <Link to="/">Back to the dial</Link>
      </p>
      <h1>Privacy</h1>
      <p>
        {APP_NAME} does not have accounts, and it does not run an ad network or a third-party
        analytics tracker.
      </p>
      <p>
        Your city, volume, last frequency, hiss setting, shows you have heard, the station-check
        cache, and any stations you add are stored in this browser's localStorage. They stay on the
        device. Clearing the site data removes them.
      </p>
      <p>
        When you play a station, this app's server requests that stream and passes the audio back to
        you. The stream host sees that request from the server, not a profile of you. Stations you
        add are checked the same way, once, before they are saved, and the address is kept only in
        localStorage.
      </p>
      <p>
        The installed app may cache its own shell (the page, icon, and manifest) so it can open
        offline. Audio and API calls are not cached.
      </p>
      <p>
        <Link to="/about">About</Link>
        {" · "}
        <Link to="/terms">Terms</Link>
      </p>
    </main>
  );
}
