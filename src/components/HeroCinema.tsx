/**
 * HeroCinema — sticky full-viewport stage + scroll-scrubbed 3D film.
 * Down-scroll plays the show forward, up-scroll rewinds it.
 * Fallback (reduced motion / no WebGL): classic static hero + poster,
 * with the film's chapter beats flattened into readable copy.
 */
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { site } from "../config/site.config";
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion";
import { useWebGLSupport } from "../hooks/useWebGLSupport";

const HeroCinemaScene = lazy(() => import("../three/HeroCinemaScene"));

/** chapter overlay windows over scroll progress [start, end] */
const CHAPTERS = [
  { at: [0.0, 0.14] as const, key: "intro" },
  { at: [0.15, 0.34] as const, key: "tape", title: "insert the tape", sub: "scroll down — the show plays forward; scroll up, it rewinds" },
  { at: [0.37, 0.56] as const, key: "power", title: "the world powers on", sub: "leds green · modules on parade · dust in the beam" },
  { at: [0.59, 0.82] as const, key: "stories", title: "every module is a story I shipped", sub: "sugar spire · night shift monsters · two under nda" },
  { at: [0.86, 1.01] as const, key: "land", title: "now pick one ↓", sub: "the bench settles — the work is right below" },
];

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** chapter opacity: fade in 20% / hold / fade out 20% of its window.
 *  The opening chapter (a = 0) starts fully lit — the H1 must be visible at p = 0. */
function chapterOpacity(p: number, a: number, b: number) {
  if (p < a || p > b) return 0;
  const w = b - a;
  if (a > 0 && p < a + w * 0.22) return (p - a) / (w * 0.22);
  if (p > b - w * 0.22) return (b - p) / (w * 0.22);
  return 1;
}

export default function HeroCinema() {
  const reducedMotion = usePrefersReducedMotion();
  const webgl = useWebGLSupport();
  const show3D = webgl && !reducedMotion;
  const wrapRef = useRef<HTMLElement>(null);
  const [progress, setProgress] = useState(0);
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.innerWidth < 760,
  );

  useEffect(() => {
    if (!show3D) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = wrapRef.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        setProgress(clamp01(-r.top / (r.height - window.innerHeight)));
      });
    };
    const onResize = () => setIsMobile(window.innerWidth < 760);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      cancelAnimationFrame(raf);
    };
  }, [show3D]);

  /* ---------- static fallback: no film, but every beat still readable ---------- */
  if (!show3D) {
    return (
      <section className="hero container" aria-label="Introduction">
        <div className="hero-copy">
          <span className="hero-eyebrow mono">
            <span style={{ color: "var(--green)" }}>●</span> the workshop is open
          </span>
          <h1>{site.name}</h1>
          <p className="hero-role">{site.role}</p>
          <p className="hero-lede">{site.lede}</p>
          <p className="hero-sub">{site.sub}</p>
          <div className="hero-cta">
            <a className="btn btn-primary" href="#work">
              View work <span aria-hidden="true">↓</span>
            </a>
            <a className="btn btn-ghost" href="#contact">
              Contact
            </a>
          </div>
          <p className="hero-sub mono" style={{ marginTop: 28, fontSize: "0.8rem" }}>
            the tape is in · the world is on · every module below is a story I shipped
          </p>
        </div>
        <div className="hero-stage">
          <img
            className="hero-poster"
            src="/assets/hero-workbench.jpg"
            alt="The workbench: four project modules docked in a dark metal frame"
          />
        </div>
      </section>
    );
  }

  /* ---------- the film ---------- */
  return (
    <section className="hero hero-cinema" ref={wrapRef} aria-label="Introduction — a short scroll-driven film">
      <div className="cinema-stage">
        <div className="hero-stage cinema-canvas">
          <Suspense
            fallback={
              <img
                className="hero-poster"
                src="/assets/hero-workbench.jpg"
                alt="The workbench: four project modules docked in a dark metal frame"
              />
            }
          >
            <HeroCinemaScene progress={progress} isMobile={isMobile} />
          </Suspense>
        </div>

        {/* chapter overlays — HTML, transform/opacity only */}
        {CHAPTERS.map((c) => {
          const o = chapterOpacity(progress, c.at[0], c.at[1]);
          const active = o > 0.5;
          return (
            <div
              key={c.key}
              className={`cinema-chapter cinema-chapter-${c.key}`}
              style={{ opacity: o, transform: `translateY(${(1 - o) * 26}px)` }}
              aria-hidden={!active}
            >
              {c.key === "intro" ? (
                <div className="hero-copy cinema-intro">
                  <span className="hero-eyebrow mono">
                    <span style={{ color: "var(--green)" }}>●</span> the workshop is open
                  </span>
                  <h1>{site.name}</h1>
                  <p className="hero-role">{site.role}</p>
                  <p className="hero-lede">{site.lede}</p>
                  <div className="hero-cta" style={{ pointerEvents: active ? "auto" : "none" }}>
                    <a className="btn btn-primary" href="#work" tabIndex={active ? 0 : -1}>
                      View work <span aria-hidden="true">↓</span>
                    </a>
                    <a className="btn btn-ghost" href="#contact" tabIndex={active ? 0 : -1}>
                      Contact
                    </a>
                  </div>
                </div>
              ) : (
                <div>
                  <h2 className="cinema-title">{c.title}</h2>
                  <p className="cinema-sub mono">{c.sub}</p>
                </div>
              )}
            </div>
          );
        })}

        <a className="cinema-skip mono" href="#work">
          skip the show ↓
        </a>
        <div className="cinema-hud mono" aria-hidden="true">
          <span>{String(Math.round(progress * 100)).padStart(3, "0")}%</span>
          <span className="cinema-hud-bar">
            <i style={{ width: `${progress * 100}%` }} />
          </span>
          <span>scroll = play · rewind</span>
        </div>
      </div>
    </section>
  );
}
