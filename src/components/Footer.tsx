import { site } from "../config/site.config";

export function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <span>
          © {new Date().getFullYear()} {site.name} — a workshop, not a template.
        </span>
        <span className="mono">built with react · three.js · stubbornness</span>
      </div>
    </footer>
  );
}
