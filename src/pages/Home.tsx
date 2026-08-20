import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { site } from "../config/site.config";
import { featuredProjects, type Category } from "../content/projects";
import { workLoop, skillMap } from "../content/profile";
import { ProjectCard } from "../components/ProjectCard";
import { Reveal } from "../components/Reveal";
import HeroCinema from "../components/HeroCinema";

const FILTERS: (Category | "All")[] = ["All", "Game", "Web", "Platform", "Experiment"];

export default function Home() {
  const [filter, setFilter] = useState<Category | "All">("All");
  const shown = useMemo(
    () =>
      filter === "All"
        ? featuredProjects
        : featuredProjects.filter((p) => p.category === filter),
    [filter],
  );

  return (
    <main>
      <HeroCinema />

      <section id="work" className="section container" aria-label="Featured work">
        <Reveal>
          <div className="section-head">
            <div>
              <span className="mono">01 — featured work</span>
              <h2>Modules on the bench</h2>
            </div>
            <div className="filters" role="group" aria-label="Filter projects by category">
              {FILTERS.map((f) => (
                <button key={f} className="chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>
                  {f}
                </button>
              ))}
            </div>
          </div>
        </Reveal>
        {shown.length > 0 ? (
          <div className="work-grid">
            {shown.map((p) => (
              <Reveal key={p.slug}>
                <ProjectCard project={p} />
              </Reveal>
            ))}
          </div>
        ) : (
          <p className="mono">Nothing on this shelf yet — experiments live in the <Link to="/lab" style={{ color: "var(--coral)" }}>Lab</Link>.</p>
        )}
      </section>

      <section id="about" className="section container" aria-label="How I work">
        <Reveal>
          <div className="section-head">
            <div>
              <span className="mono">02 — how i work</span>
              <h2>One loop, every project</h2>
            </div>
            <p style={{ color: "var(--text-dim)", maxWidth: "26rem", fontSize: "0.95rem" }}>
              I translate between design and engineering — the person who cares how it feels
              and who is responsible for how it holds up.
            </p>
          </div>
        </Reveal>
        <Reveal>
          <ol className="loop-track" style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {workLoop.map((step, i) => (
              <li className="loop-step" key={step.title}>
                <span className="idx">{String(i + 1).padStart(2, "0")}</span>
                <h3>{step.title}</h3>
                <p>{step.detail}</p>
              </li>
            ))}
          </ol>
        </Reveal>
      </section>

      <section className="section container" aria-label="Skills system map">
        <Reveal>
          <div className="section-head">
            <div>
              <span className="mono">03 — system map</span>
              <h2>Capabilities, wired together</h2>
            </div>
          </div>
        </Reveal>
        <div className="skills-grid">
          {skillMap.map((node) => (
            <Reveal key={node.name}>
              <div className="skill-node" style={{ ["--node-accent" as string]: node.accent }}>
                <h3>{node.name}</h3>
                <p>{node.blurb}</p>
                <div className="skill-tags">
                  {node.tags.map((t) => (
                    <span key={t}>{t}</span>
                  ))}
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section id="contact" className="section container" aria-label="Contact">
        <Reveal>
          <div className="contact-band">
            <div>
              <span className="mono">04 — contact</span>
              <h2>Have a system that should feel alive?</h2>
              <p>
                I take on a small number of things at a time — game-feel prototypes, frontend
                systems that need to survive production, or the strange space between the two.
              </p>
            </div>
            <div className="contact-links">
              {site.email ? (
                <a className="contact-link" href={`mailto:${site.email}`}>
                  <span className="label">Email</span>
                  <span className="value">{site.email}</span>
                </a>
              ) : (
                <div className="contact-link is-pending" title="Pending final contact details">
                  <span className="label">Email</span>
                  <span className="value">link coming</span>
                </div>
              )}
              {(["github", "linkedin", "resume"] as const).map((key) => {
                const href = site.social[key];
                const label = key === "resume" ? "Resume" : key[0].toUpperCase() + key.slice(1);
                return href ? (
                  <a key={key} className="contact-link" href={href} target="_blank" rel="noreferrer">
                    <span className="label">{label}</span>
                    <span className="value">open ↗</span>
                  </a>
                ) : (
                  <div key={key} className="contact-link is-pending" title="Pending final link">
                    <span className="label">{label}</span>
                    <span className="value">link coming</span>
                  </div>
                );
              })}
            </div>
          </div>
        </Reveal>
      </section>
    </main>
  );
}
