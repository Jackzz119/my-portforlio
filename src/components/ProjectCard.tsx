import { Link } from "react-router-dom";
import type { Project } from "../content/projects";

export function ProjectCard({ project }: { project: Project }) {
  const cover = project.media[0];
  return (
    <Link
      to={`/work/${project.slug}`}
      className="project-card"
      style={{ ["--card-accent" as string]: project.theme.accent }}
      aria-label={`Open case study: ${project.title}`}
    >
      <div className="project-thumb">
        {cover && <img src={cover.src} alt={cover.alt} loading="lazy" width={800} height={450} />}
      </div>
      <div className="project-body">
        <div className="project-meta">
          <span>{project.category}</span>
          <span className="sep" aria-hidden="true" />
          <span>{project.year}</span>
          <span className="sep" aria-hidden="true" />
          <span>{project.publicSafety === "nda" ? "Anonymized" : project.status}</span>
        </div>
        <h3>{project.title}</h3>
        <p className="project-problem">{project.oneLiner}</p>
        <div className="project-foot">
          <span>Open the module →</span>
          <span className="mono">{project.role}</span>
        </div>
      </div>
    </Link>
  );
}
