import { useEffect } from "react";
import { Link } from "react-router-dom";
import { labProjects } from "../content/projects";
import { ProjectCard } from "../components/ProjectCard";
import { Reveal } from "../components/Reveal";

export default function Lab() {
  useEffect(() => {
    document.title = "Lab — Cheng Zheng";
  }, []);

  return (
    <main>
      <header className="case-hero">
        <div className="container">
          <Link to="/" className="mono" style={{ color: "var(--coral)" }}>
            ← back to the bench
          </Link>
          <h1>The Lab</h1>
          <p className="oneliner">
            Double Shot Lab is my demo workshop: lightweight web vertical slices that validate a
            play idea fast — then either graduate to a real engine or die cheap. These are the
            experiments currently on the shelf.
          </p>
        </div>
      </header>

      <section className="section container" style={{ paddingTop: 24 }} aria-label="Experiments">
        <div className="work-grid">
          {labProjects.map((p) => (
            <Reveal key={p.slug}>
              <ProjectCard project={p} />
            </Reveal>
          ))}
        </div>
        <Reveal>
          <div className="artifact-box" style={{ marginTop: 32 }}>
            <span className="beacon" aria-hidden="true" />
            <span>
              Playable builds plug in here — each experiment card has a reserved link slot, so
              dropping in a URL is a one-line change, not a rebuild.
            </span>
          </div>
        </Reveal>
      </section>
    </main>
  );
}
