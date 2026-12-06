import { createFileRoute, Link } from "@tanstack/react-router";
import { APP_NAME, APP_VERSION } from "@/lib/app-meta";

export const Route = createFileRoute("/about")({
  component: About,
});

function About() {
  return (
    <main className="legal">
      <p>
        <Link to="/">Back to the dial</Link>
      </p>
      <h1>About {APP_NAME}</h1>
      <p>Version {APP_VERSION}</p>
      <p>
        {APP_NAME} is a retro radio for six Midwest cities. Rock River (Rockford, Beloit,
        Janesville) is one of them, along with the Quad Cities, Des Moines, Madison, Minneapolis–St.
        Paul, and Chicago. Jam, archive, scripture, and internet stations are shared. Each city's
        own stations stay with that city.
      </p>
      <h2>Credits</h2>
      <p>
        Built for CANQUEST. Live shows come from the Live Music Archive through Relisten, or from
        archive.org when a band is not on Relisten. Scripture readings are LibriVox. Station streams
        are the public listener URLs those stations publish.
      </p>
      <h2>Sources</h2>
      <p>
        A station is listed only after its stream returned real audio. Notes on what was skipped,
        and on archive rights, are in the project notes that ship with the source.
      </p>
      <h2>Contact</h2>
      <p>
        This copy does not include a public inbox. The person who publishes it supplies contact
        details for the store listing.
      </p>
      <p>
        <Link to="/privacy">Privacy</Link>
        {" · "}
        <Link to="/terms">Terms</Link>
      </p>
    </main>
  );
}
