/**
 * Project content model. Adding a project = adding one entry here.
 * Rules (from DESIGN_BRIEF): no invented metrics; NDA projects stay anonymous;
 * unconfirmed links stay null and render as "Link coming" placeholders.
 */

export type Category = "Game" | "Web" | "Platform" | "Experiment";

export interface ProjectTheme {
  /** Accent that takes over the stage on the detail page */
  accent: string;
  accent2: string;
  accentSoft: string;
}

export interface Project {
  slug: string;
  title: string;
  shortTitle: string;
  category: Category;
  year: string;
  role: string;
  status: string;
  /** "public" personal work, or "nda" anonymized commercial work */
  publicSafety: "public" | "nda" | "tbc";
  oneLiner: string;
  problem: string;
  experienceThesis: string;
  contributions: string[];
  stack: string[];
  outcomes: string[];
  process: { label: string; detail: string }[];
  media: { type: "image"; src: string; alt: string }[];
  links: { label: string; href: string | null }[];
  theme: ProjectTheme;
  featured: boolean;
  order: number;
}

export const projects: Project[] = [
  {
    slug: "sugar-spire",
    title: "Sugar Spire",
    shortTitle: "Sugar Spire",
    category: "Game",
    year: "2025",
    role: "Design + Engineering",
    status: "Vertical slice → Godot migration",
    publicSafety: "public",
    oneLiner:
      "A cozy, mobile-first sudoku tower-climb — a puzzle ritual designed to teach real techniques without ever feeling like homework.",
    problem:
      "Most puzzle roguelikes stack complexity until only experts survive. Can a sudoku game stay genuinely cozy and low-pressure while still teaching real technique and showing visible growth?",
    experienceThesis:
      "Low cognitive load is a feature, not a limitation. Every system — candy items, soft feedback, warm materials — exists to protect the player's sense of safety while the sudoku itself stays honest.",
    contributions: [
      "Defined the design constitution: cozy safety, real technique teaching, visible growth — and a hard non-goals list",
      "Built the playable web vertical slice in React + TypeScript + Vite before committing to an engine",
      "Authored the UI system: design tokens, feedback timelines, theme-specific materials, reduced-motion rules",
      "Led the migration to Godot 4.7 + C# at a 390×845 portrait target, with on-device visual QA",
    ],
    stack: ["React", "TypeScript", "Vite", "Godot 4.7", "C#", "Design Tokens"],
    outcomes: [
      "Playable web vertical slice validating the core loop end to end",
      "A documented visual constitution — 'midnight dessert tower in warm cocoa gouache' — that survives contact with new content",
      "Godot migration in progress with 390×845 on-device visual QA as a hard gate",
    ],
    process: [
      { label: "Playtest the idea", detail: "Prototyped the sudoku-climb loop as a fast web vertical slice before any engine commitment." },
      { label: "Write the constitution", detail: "Locked design tokens, feedback timelines and materials so every later decision had a ruler to measure against." },
      { label: "Build the feedback system", detail: "State machines over sprites: every cell, hint and reward runs on an explicit feedback timeline." },
      { label: "Migrate to Godot", detail: "Ported the validated slice to Godot 4.7 + C#, targeting 390×845 portrait with on-device QA." },
    ],
    media: [
      {
        type: "image",
        src: "/assets/sugar-spire.jpg",
        alt: "Sugar Spire key art — a warm gouache dessert tower rising into a midnight sky",
      },
    ],
    links: [
      { label: "Playable demo", href: "https://sugarspire.todaynook.com/" },
      { label: "Dev log", href: null }, // TODO: Cheng to provide
    ],
    theme: { accent: "#f0b27a", accent2: "#d96c85", accentSoft: "rgba(240, 178, 122, 0.12)" },
    featured: true,
    order: 1,
  },
  {
    slug: "night-shift-monsters",
    title: "Night Shift Monsters",
    shortTitle: "Night Shift",
    category: "Game",
    year: "2025",
    role: "Design + Engineering",
    status: "Playable vertical slice",
    publicSafety: "public",
    oneLiner:
      "Two monsters who'd rather not work run a late-night shop in the rain — a 10–14 minute cozy idle slice with no fail state and no timer.",
    problem:
      "Idle games optimize players into spreadsheet operators. Can an idle game make care — not optimization — the main interaction, and still hold someone for fifteen minutes?",
    experienceThesis:
      "Companionship over compulsion. Clicking a monster gives you an emotional reaction, not coins. The world keeps living whether or not you touch it — and that's the point.",
    contributions: [
      "Designed the experience rhythm: auto-operation, facility upgrades, blackouts, nightly rule drafts, shift reports, offline earnings",
      "Built the full slice in Vite + React + TypeScript with a reducer-driven state machine and an FX event queue",
      "Ran the AI-assisted art pipeline behind a unified manifest, keeping assets and logic strictly layered",
      "Tuned 'world self-turns' ambient simulation so the shop feels alive without input",
    ],
    stack: ["React", "TypeScript", "Vite", "State Machines", "FX Event Queue"],
    outcomes: [
      "Complete 10–14 minute vertical slice with zero backend",
      "A feedback-first architecture: juice (bounce, particles, warmth) treated as a first-class system, not polish",
      "Design pillars — companionship, self-turning world, gentle growth — survived from doc to build",
    ],
    process: [
      { label: "Define the pillars", detail: "Companionship, a world that turns by itself, gentle growth — plus an explicit list of pressures the game refuses to apply." },
      { label: "Simulate before art", detail: "The whole shift ran on placeholder states first: auto-operation, upgrades, blackouts, reports." },
      { label: "Layer in character", detail: "Art batches arrived behind a manifest; logic never touched a raw asset path." },
      { label: "Tune the rhythm", detail: "Nightly rule drafts and shift reports pace the session; blackout scenes give the shop a heartbeat." },
    ],
    media: [
      {
        type: "image",
        src: "/assets/night-shift.jpg",
        alt: "Night Shift Monsters key art — a warm shop window glowing on a rainy night street",
      },
    ],
    links: [
      { label: "Playable demo", href: null }, // TODO: Cheng to provide
    ],
    theme: { accent: "#f2b134", accent2: "#6fa8dc", accentSoft: "rgba(242, 177, 52, 0.1)" },
    featured: true,
    order: 2,
  },
  {
    slug: "realtime-game-platform",
    title: "Real-time Game Platform",
    shortTitle: "RT Platform",
    category: "Platform",
    year: "2021 — 2024",
    role: "Senior Frontend Engineer",
    status: "Production (anonymized)",
    publicSafety: "nda",
    oneLiner:
      "Production frontend for real-time, data-dense game products — Unity WebGL embedded in React, live state over sockets, one shared SDK.",
    problem:
      "Real-time game UIs fail in boring ways: stale state, dropped frames on mid-range phones, and UI drifting out of sync with the engine. How do you keep live state legible, testable and fast on mobile?",
    experienceThesis:
      "Treat the engine and the DOM as one state system. A shared middleware facade keeps Unity, sockets and React honest with each other — so the UI can be playful without ever being wrong.",
    contributions: [
      "Owned the React 19 + TypeScript shell around Unity WebGL (react-unity-webgl), including mobile scaling and engine↔DOM messaging",
      "Designed a shared middleware facade unifying Socket.IO streams, protobuf payloads and Zustand stores across titles",
      "Built the component system and i18n pipeline used across multiple live titles",
      "Kept the surface testable: component tests, Playwright/Vitest coverage, Storybook for state review",
    ],
    stack: ["React 19", "TypeScript", "Unity WebGL", "Socket.IO", "Protobuf", "Zustand", "i18n", "Storybook"],
    outcomes: [
      "Served a real production audience — products in this line operated at 15K+ DAU scale",
      "One shared SDK and facade across titles instead of per-game forks",
      "Mobile-first scaling strategy for Unity/Web UI integration",
    ],
    process: [
      { label: "One state system", detail: "Mapped engine events, socket streams and UI state into a single typed flow — no shadow copies." },
      { label: "Facade over middleware", detail: "A shared layer absorbed protobuf/socket churn so game UIs stayed stable across backend changes." },
      { label: "Mobile legibility", detail: "Realtime states (bets, timers, results) designed to stay readable at 390px under motion." },
      { label: "Test the surface", detail: "Storybook states + component tests + Playwright smoke for the flows that money moves through." },
    ],
    media: [
      {
        type: "image",
        src: "/assets/platform-realtime.jpg",
        alt: "Abstract instrument panel with tick marks and a coral signal trace — placeholder art for an anonymized platform",
      },
    ],
    links: [],
    theme: { accent: "#ff6363", accent2: "#59d499", accentSoft: "rgba(255, 99, 99, 0.1)" },
    featured: true,
    order: 3,
  },
  {
    slug: "operator-portal",
    title: "Game Operations Platform",
    shortTitle: "Ops Portal",
    category: "Web",
    year: "2024",
    role: "Frontend Engineer",
    status: "Production (anonymized)",
    publicSafety: "nda",
    oneLiner:
      "A multi-app B2B operations platform — portal, console and launcher in one Turborepo, with permissions, audit trails and a shared UI system.",
    problem:
      "Operations tooling grows like weeds: three apps, five teams, and every shared component forking quietly. How do you keep a B2B platform coherent enough to maintain for years?",
    experienceThesis:
      "Boring where it should be, sharp where it matters. Strict app boundaries, one design system, and permissions modeled as data — so the complex parts stay explicit instead of clever.",
    contributions: [
      "Built on Next.js App Router inside a Turborepo monorepo: portal, console, launcher as separate deployables",
      "Shared UI package (shadcn/ui + Tailwind) with a single token source across apps",
      "Modeled auth and permissions with better-auth + Prisma over PostgreSQL, including audit surfaces",
      "Wrapped external dependencies behind adapter layers to keep vendor churn out of app code",
    ],
    stack: ["Next.js", "Turborepo", "PostgreSQL", "Prisma", "better-auth", "shadcn/ui", "Tailwind"],
    outcomes: [
      "Three deployable apps sharing one UI system and one permission model",
      "Adapter layers kept external-service changes from reaching feature code",
      "Architecture sized for long-term maintenance, not demo day",
    ],
    process: [
      { label: "Boundaries first", detail: "Apps, shared packages and adapters drawn before features — the monorepo's job is to make boundaries cheap." },
      { label: "One design system", detail: "A single token source feeds every app; divergence is a build error, not a code review comment." },
      { label: "Permissions as data", detail: "Roles and audit trails modeled in the schema, so access questions have one answer." },
      { label: "Adapt, don't adopt", detail: "External dependencies sit behind interfaces; swapping vendors touches one folder." },
    ],
    media: [
      {
        type: "image",
        src: "/assets/portal-console.jpg",
        alt: "Abstract modular console blocks with status lights — placeholder art for an anonymized operations platform",
      },
    ],
    links: [],
    theme: { accent: "#59d499", accent2: "#ff6363", accentSoft: "rgba(89, 212, 153, 0.1)" },
    featured: true,
    order: 4,
  },
  {
    slug: "orbital-visualizer",
    title: "Quantum Orbital Visualizer",
    shortTitle: "Orbital",
    category: "Experiment",
    year: "2023",
    role: "Contributor — scope TBC",
    status: "Experiment",
    publicSafety: "tbc",
    oneLiner:
      "Real-time hydrogen orbital sampling rendered three ways — realtime, raytraced, and 2D — in C++17 and OpenGL, with a web variant.",
    problem:
      "Quantum orbitals live in textbooks as static plots. What does an electron probability cloud feel like when you can move around it in real time?",
    experienceThesis:
      "Scientific visualization earns its complexity only when the interaction teaches the math. Sampling density, cut planes and render modes exist to build intuition, not to impress.",
    contributions: [
      "Contributor-level involvement — exact scope to be confirmed with the author before publication", // TODO: CONTENT_QUESTIONS #5
    ],
    stack: ["C++17", "OpenGL", "Web", "Scientific Visualization"],
    outcomes: ["Pending confirmation of contribution scope and a public link."],
    process: [
      { label: "TBC", detail: "Process notes pending confirmation of contribution scope." },
    ],
    media: [
      {
        type: "image",
        src: "/assets/orbital.jpg",
        alt: "A luminous electron-orbital probability cloud visualization in teal and coral",
      },
    ],
    links: [{ label: "Repository", href: null }], // TODO: confirm public link
    theme: { accent: "#5fd4d0", accent2: "#ff6363", accentSoft: "rgba(95, 212, 208, 0.1)" },
    featured: false,
    order: 5,
  },
  {
    slug: "double-shot-lab",
    title: "Double Shot Lab",
    shortTitle: "DS Lab",
    category: "Experiment",
    year: "2025 —",
    role: "Everything",
    status: "Ongoing",
    publicSafety: "public",
    oneLiner:
      "My indie demo workshop: lightweight web vertical slices that validate a play idea fast, then either graduate to a real engine or die cheap.",
    problem:
      "Game ideas are cheap; finding out one doesn't work is expensive. How fast can you go from 'what if' to a stranger's honest thumbs on a phone?",
    experienceThesis:
      "Prototype to learn, not to keep. The slice is a question with a build target — design doc, playable loop, on-device test, then a decision: migrate or kill.",
    contributions: [
      "Designed the pipeline: scope tables, non-goals, smoke-tested engines, placeholder-first builds, batched art",
      "Shipped Sugar Spire and Night Shift Monsters through it; both graduated to engine-track development",
    ],
    stack: ["React", "TypeScript", "Vite", "Godot", "C#"],
    outcomes: [
      "Two demos shipped through the pipeline; both promoted to full engine development",
      "Refresh-and-play feedback loop on real phones as the default QA gate",
    ],
    process: [
      { label: "Question first", detail: "Every demo starts as 3–5 falsifiable questions about the play experience." },
      { label: "Placeholder-fast", detail: "Logic and feedback ship behind an asset map; art arrives in batches and never blocks play." },
      { label: "Decide", detail: "On-device playtest, then an honest call: migrate to an engine or archive the lesson." },
    ],
    media: [
      {
        type: "image",
        src: "/assets/hero-workbench.jpg",
        alt: "The workbench — Double Shot Lab's home among the tools",
      },
    ],
    links: [{ label: "Lab index", href: "/lab" }],
    theme: { accent: "#ff6363", accent2: "#cf2f98", accentSoft: "rgba(255, 99, 99, 0.1)" },
    featured: false,
    order: 6,
  },
];

export const featuredProjects = projects
  .filter((p) => p.featured)
  .sort((a, b) => a.order - b.order);

export const labProjects = projects
  .filter((p) => !p.featured)
  .sort((a, b) => a.order - b.order);

export function getProject(slug: string): Project | undefined {
  return projects.find((p) => p.slug === slug);
}

/** Projects that map to the 3D workbench modules, in module order. */
export const workbenchModules = featuredProjects;
