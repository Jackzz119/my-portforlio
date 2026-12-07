// Shared content for the immersive-world pitch demos (A / B / C).
// Read-only for pitch sessions: every demo shows the same people and projects,
// so the comparison is about theme, style and interaction — not copy.
// Snapshot of src/content/projects.ts, src/content/profile.ts and
// src/config/site.config.ts taken 2026-12-06. Links that are null render as
// "Link coming"; never invent URLs, metrics or company names.

const asset = (name) => new URL(`./assets/${name}`, import.meta.url).href;

export const profile = {
  name: "Cheng Zheng",
  role: "Frontend Engineer × Game Developer",
  tagline: "I turn systems into experiences you can feel.",
  lede: "Playable interfaces — where strong systems, clear feedback, and visual character become one experience.",
  sub: "Six years of production React / TypeScript, real-time products, and game development in Unity & Godot. I care about the last 10%: feedback, feel, and finish.",
  availability: "Selective availability",
  brand: "Double Shot Lab",
  avatar: asset("sprite.png"),
  links: [
    { label: "Email", href: null },
    { label: "GitHub", href: null },
    { label: "LinkedIn", href: null },
    { label: "Resume", href: null },
  ],
};

/**
 * visibility: "public" personal work · "nda" anonymized commercial work
 * (never name the company) · "tbc" contribution scope still being confirmed
 * (show it, but keep the "scope TBC" wording).
 */
export const projects = [
  {
    slug: "sugar-spire",
    title: "Sugar Spire",
    category: "Game",
    year: "2025",
    role: "Design + Engineering",
    status: "Vertical slice → Godot migration",
    visibility: "public",
    featured: true,
    oneLiner:
      "A cozy, mobile-first sudoku tower-climb — a puzzle ritual designed to teach real techniques without ever feeling like homework.",
    thesis:
      "Low cognitive load is a feature, not a limitation. Every system — candy items, soft feedback, warm materials — protects the player's sense of safety while the sudoku stays honest.",
    stack: ["React", "TypeScript", "Vite", "Godot 4.7", "C#", "Design Tokens"],
    image: asset("sugar-spire.jpg"),
    imageAlt: "Sugar Spire key art — a warm gouache dessert tower rising into a midnight sky",
    mood: "midnight dessert tower in warm cocoa gouache",
    accent: "#f0b27a",
    accent2: "#d96c85",
    links: [
      { label: "Playable demo", href: "https://sugarspire.todaynook.com/" },
      { label: "Dev log", href: null },
    ],
  },
  {
    slug: "night-shift-monsters",
    title: "Night Shift Monsters",
    category: "Game",
    year: "2025",
    role: "Design + Engineering",
    status: "Playable vertical slice",
    visibility: "public",
    featured: true,
    oneLiner:
      "Two monsters who'd rather not work run a late-night shop in the rain — a 10–14 minute cozy idle slice with no fail state and no timer.",
    thesis:
      "Companionship over compulsion. Clicking a monster gives you an emotional reaction, not coins. The world keeps living whether or not you touch it.",
    stack: ["React", "TypeScript", "Vite", "State Machines", "FX Event Queue"],
    image: asset("night-shift.jpg"),
    imageAlt: "Night Shift Monsters key art — a warm shop window glowing on a rainy night street",
    mood: "warm shop window on a rainy night street",
    accent: "#f2b134",
    accent2: "#6fa8dc",
    links: [{ label: "Playable demo", href: null }],
  },
  {
    slug: "realtime-game-platform",
    title: "Real-time Game Platform",
    category: "Platform",
    year: "2021 — 2024",
    role: "Senior Frontend Engineer",
    status: "Production (anonymized)",
    visibility: "nda",
    featured: true,
    oneLiner:
      "Production frontend for real-time, data-dense game products — Unity WebGL embedded in React, live state over sockets, one shared SDK.",
    thesis:
      "Treat the engine and the DOM as one state system. A shared middleware facade keeps Unity, sockets and React honest with each other.",
    stack: ["React 19", "TypeScript", "Unity WebGL", "Socket.IO", "Protobuf", "Zustand", "i18n", "Storybook"],
    image: asset("platform-realtime.jpg"),
    imageAlt: "Abstract instrument panel with tick marks and a coral signal trace — placeholder art for an anonymized platform",
    mood: "instrument panel, coral signal trace",
    accent: "#ff6363",
    accent2: "#59d499",
    links: [],
  },
  {
    slug: "operator-portal",
    title: "Game Operations Platform",
    category: "Web",
    year: "2024",
    role: "Frontend Engineer",
    status: "Production (anonymized)",
    visibility: "nda",
    featured: true,
    oneLiner:
      "A multi-app B2B operations platform — portal, console and launcher in one Turborepo, with permissions, audit trails and a shared UI system.",
    thesis:
      "Boring where it should be, sharp where it matters. Strict app boundaries, one design system, and permissions modeled as data.",
    stack: ["Next.js", "Turborepo", "PostgreSQL", "Prisma", "better-auth", "shadcn/ui", "Tailwind"],
    image: asset("portal-console.jpg"),
    imageAlt: "Abstract modular console blocks with status lights — placeholder art for an anonymized operations platform",
    mood: "modular console blocks with status lights",
    accent: "#59d499",
    accent2: "#ff6363",
    links: [],
  },
  {
    slug: "orbital-visualizer",
    title: "Quantum Orbital Visualizer",
    category: "Experiment",
    year: "2023",
    role: "Contributor — scope TBC",
    status: "Experiment",
    visibility: "tbc",
    featured: false,
    oneLiner:
      "Real-time hydrogen orbital sampling rendered three ways — realtime, raytraced, and 2D — in C++17 and OpenGL, with a web variant.",
    thesis:
      "Scientific visualization earns its complexity only when the interaction teaches the math.",
    stack: ["C++17", "OpenGL", "Web", "Scientific Visualization"],
    image: asset("orbital.jpg"),
    imageAlt: "A luminous electron-orbital probability cloud visualization in teal and coral",
    mood: "luminous electron probability cloud, teal and coral",
    accent: "#5fd4d0",
    accent2: "#ff6363",
    links: [{ label: "Repository", href: null }],
  },
  {
    slug: "double-shot-lab",
    title: "Double Shot Lab",
    category: "Experiment",
    year: "2025 —",
    role: "Everything",
    status: "Ongoing",
    visibility: "public",
    featured: false,
    oneLiner:
      "My indie demo workshop: lightweight web vertical slices that validate a play idea fast, then either graduate to a real engine or die cheap.",
    thesis:
      "Prototype to learn, not to keep. The slice is a question with a build target — design doc, playable loop, on-device test, then a decision: migrate or kill.",
    stack: ["React", "TypeScript", "Vite", "Godot", "C#"],
    image: asset("hero-workbench.jpg"),
    imageAlt: "The workbench — Double Shot Lab's home among the tools",
    mood: "a warm workbench among tools",
    accent: "#ff6363",
    accent2: "#cf2f98",
    links: [{ label: "Lab index", href: null }],
  },
];

export const skills = [
  {
    name: "Product Frontend",
    blurb: "Complex, data-dense interfaces that stay legible under real-time pressure.",
    accent: "#ff6363",
    tags: ["React", "Next.js", "TypeScript", "State architecture", "Real-time", "Accessibility", "Performance"],
  },
  {
    name: "Game & Interaction",
    blurb: "Feedback systems, game UI and the feel layer between rules and players.",
    accent: "#f0b27a",
    tags: ["Unity", "C#", "Godot", "Three.js", "R3F", "Game UI", "Feedback systems", "Motion"],
  },
  {
    name: "Systems",
    blurb: "The plumbing that lets teams move without breaking each other.",
    accent: "#59d499",
    tags: ["Monorepo", "Shared SDK", "Component systems", "Testing", "WebSocket", "Protobuf"],
  },
  {
    name: "Design Practice",
    blurb: "Design decisions written down as constitutions, not vibes.",
    accent: "#cf2f98",
    tags: ["UI/UX", "Prototyping", "Design tokens", "Visual QA", "Mobile validation"],
  },
];

export const workLoop = [
  { title: "Observe", detail: "Watch how people actually touch the thing before designing for them." },
  { title: "Define the rule", detail: "Name the one experience rule everything else must obey." },
  { title: "Prototype fast", detail: "A playable question on a real phone beats a perfect deck." },
  { title: "Build the system", detail: "State machines, tokens and boundaries that survive new content." },
  { title: "Tune feedback", detail: "Pressed, hover, success, failure — every state earns its motion." },
  { title: "Validate on device", detail: "390px, real thumbs, real lighting. Not a simulator of convenience." },
  { title: "Document & migrate", detail: "Write the constitution, then carry the slice into its real engine." },
];

export const getProject = (slug) => projects.find((p) => p.slug === slug);
