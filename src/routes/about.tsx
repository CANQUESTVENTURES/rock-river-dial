import { createFileRoute, Link } from "@tanstack/react-router";
import { APP_NAME, APP_VERSION } from "@/lib/app-meta";
import { SiteLinks } from "@/components/site-links";

export const Route = createFileRoute("/about")({
  component: About,
});

function About() {
  return (
    <main className="legal about-page">
      <p>
        <Link to="/">Back to the dial</Link>
      </p>
      <h1>About {APP_NAME}</h1>
      <p>Version {APP_VERSION}</p>
      <p>
        The Midwest Dial is a retro radio and classified bulletin for Rockford, Beloit, Janesville,
        the Quad Cities, Des Moines, Madison, Minneapolis–St. Paul, and Chicago. Set your home city
        for all your local stations or cruise the region!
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
      <h2>Contact</h2>
      <p>
        This copy does not include a public inbox. The person who publishes it supplies contact
        details for the store listing.
      </p>
      <SiteLinks current="/about" />
    </main>
  );
}
