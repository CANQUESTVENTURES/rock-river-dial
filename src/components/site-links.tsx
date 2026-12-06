import { Link } from "@tanstack/react-router";

const LINKS = [
  { to: "/", label: "Dial" },
  { to: "/classifieds", label: "Classifieds" },
  { to: "/about", label: "About" },
  { to: "/privacy", label: "Privacy" },
  { to: "/terms", label: "Terms" },
] as const;

/** The text link bar shared by the Classifieds page and the legal pages. */
export function SiteLinks({ current }: { current?: (typeof LINKS)[number]["to"] }) {
  return (
    <nav className="link-bar" aria-label="Pages">
      {LINKS.map((item) => (
        <Link key={item.to} to={item.to} aria-current={current === item.to ? "page" : undefined}>
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
