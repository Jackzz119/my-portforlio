import { Link, useLocation } from "react-router-dom";
import { site } from "../config/site.config";

const LINKS = [
  { to: "/#work", label: "Work" },
  { to: "/lab", label: "Lab" },
  { to: "/#about", label: "About" },
  { to: "/#contact", label: "Contact" },
];

export function Nav() {
  const { pathname } = useLocation();

  return (
    <header className="nav">
      <div className="container nav-inner">
        <Link to="/" className="nav-logo" aria-label="Back to workshop home">
          <span className="dot" aria-hidden="true" />
          cheng / workshop
        </Link>
        <nav className="nav-links" aria-label="Primary">
          {LINKS.map((l) => (
            <Link key={l.label} to={l.to} aria-current={pathname === "/lab" && l.to === "/lab" ? "page" : undefined}>
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="nav-status" title="Availability is set in site.config.ts">
          <span className="pulse" aria-hidden="true" />
          {site.availability}
        </div>
      </div>
    </header>
  );
}
