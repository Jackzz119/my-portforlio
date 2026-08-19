import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { getProject, projects } from "../content/projects";
import { Reveal } from "../components/Reveal";
import NotFound from "./NotFound";

const ordered = [...projects].sort((a, b) => a.order - b.order);

export default function ProjectDetail() {
  const { slug } = useParams<{ slug: string }>();
  const project = slug ? getProject(slug) : undefined;

  useEffect(() => {
    if (project) {
      document.title = `${project.title} — Cheng Zheng`;
      window.scrollTo(0, 0);
    }
  }, [project]);

  if (!project) return <NotFound />;

  const idx = ordered.findIndex((p) => p.slug === project.slug);
  const prev = ordered[(idx - 1 + ordered.length) % ordered.length];
  const next = ordered[(idx + 1) % ordered.length];
  const cover = project.media[0];

  return (
    <main
      style={
        {
          "--accent": project.theme.accent,
          "--accent-2": project.theme.accent2,
          "--accent-soft": project.theme.accentSoft,
        } as React.CSSProperties
      }
    >
      <header className="case-hero">
        <div className="container">
          <Link to="/#work" className="mono" style={{ color: "var(--accent)" }}>
            ← back to the bench
          </Link>
          <h1>{project.title}</h1>
          <p className="oneliner">{project.oneLiner}</p>
          <dl className="case-meta">
            <div>
              <dt>Category</dt>
              <dd style={{ margin: 0 }}><b>{project.category}</b></dd>
            </div>
            <div>
              <dt>Year</dt>
              <dd style={{ margin: 0 }}><b>{project.year}</b></dd>
            </div>
            <div>
              <dt>Role</dt>
              <dd style={{ margin: 0 }}><b>{project.role}</b></dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd style={{ margin: 0 }}>
                <b>{project.publicSafety === "nda" ? `${project.status} · NDA-safe` : project.status}</b>
              </dd>
            </div>
          </dl>
        </div>
      </header>

      <div className="container">
        {cover && (
          <Reveal>
            <figure className="case-cover" style={{ margin: "0 0 64px" }}>
              <img src={cover.src} alt={cover.alt} width={1600} height={900} />
            </figure>
          </Reveal>
        )}

        <Reveal>
          <section className="case-section" aria-label="The hook">
            <h2>The hook</h2>
            <p>{project.oneLiner}</p>
          </section>
        </Reveal>

        <Reveal>
          <section className="case-section" aria-label="Context and constraints">
            <h2>Context &amp; constraints</h2>
            <p>{project.problem}</p>
          </section>
        </Reveal>

        <Reveal>
          <section className="case-section" aria-label="Experience thesis">
            <h2>Experience thesis</h2>
            <p>{project.experienceThesis}</p>
          </section>
        </Reveal>

        <Reveal>
          <section className="case-section" aria-label="What I did">
            <h2>What I did</h2>
            <ul className="case-list">
              {project.contributions.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </section>
        </Reveal>

        <Reveal>
          <section className="case-section" aria-label="Process">
            <h2>Process</h2>
            <div className="timeline">
              {project.process.map((step) => (
                <div className="timeline-item" key={step.label}>
                  <span className="t">{step.label}</span>
                  <p>{step.detail}</p>
                </div>
              ))}
            </div>
          </section>
        </Reveal>

        <Reveal>
          <section className="case-section" aria-label="Outcome">
            <h2>Outcome</h2>
            <ul className="case-list">
              {project.outcomes.map((o) => (
                <li key={o}>{o}</li>
              ))}
            </ul>
            <div className="case-stack" style={{ marginTop: 22 }}>
              {project.stack.map((s) => (
                <span key={s}>{s}</span>
              ))}
            </div>
          </section>
        </Reveal>

        <Reveal>
          <section className="case-section" aria-label="Artifacts" style={{ maxWidth: "none" }}>
            <h2>Artifact</h2>
            {project.links.length > 0 ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {project.links.map((l) =>
                  l.href ? (
                    <div className="artifact-box" key={l.label}>
                      <span className="beacon" aria-hidden="true" />
                      <span>
                        {l.label} — <a href={l.href} target="_blank" rel="noreferrer">open ↗</a>
                      </span>
                    </div>
                  ) : (
                    <div className="artifact-box" key={l.label}>
                      <span className="beacon" aria-hidden="true" />
                      <span>
                        {l.label} — <span className="mono">slot reserved, link coming</span>
                      </span>
                    </div>
                  ),
                )}
              </div>
            ) : (
              <div className="artifact-box">
                <span className="beacon" aria-hidden="true" />
                <span>
                  {project.publicSafety === "nda"
                    ? "Commercial work — shown anonymized by design. No brand, data, or internal material is published here."
                    : "No public artifact yet — this slot is wired and waiting."}
                </span>
              </div>
            )}
          </section>
        </Reveal>

        <nav className="case-nav" aria-label="More projects">
          <Link to={`/work/${prev.slug}`}>
            <span className="dir">← previous module</span>
            <span className="name">{prev.title}</span>
          </Link>
          <Link to={`/work/${next.slug}`} className="next">
            <span className="dir">next module →</span>
            <span className="name">{next.title}</span>
          </Link>
        </nav>
      </div>
    </main>
  );
}
