import { createFileRoute, Link } from "@tanstack/react-router";
import { APP_NAME } from "@/lib/app-meta";

export const Route = createFileRoute("/terms")({
  component: Terms,
});

function Terms() {
  return (
    <main className="legal">
      <p>
        <Link to="/">Back to the dial</Link>
      </p>
      <h1>Terms</h1>
      <p>
        {APP_NAME} plays streams and recordings that other people publish. Those streams and
        recordings stay theirs. The app is offered as-is, with no promise that a station will keep
        streaming.
      </p>
      <p>
        If you add a station, you are responsible for having the rights to it. The app checks that
        the link returns audio. It does not check who owns it.
      </p>
      <p>
        Do not use the app to break the law or to overload someone else's stream. The publisher of a
        copy can stop offering it at any time.
      </p>
      <p>
        <Link to="/about">About</Link>
        {" · "}
        <Link to="/privacy">Privacy</Link>
      </p>
    </main>
  );
}
