/**
 * Visual QA sweep: desktop / mobile / reduced-motion / WebGL pixel check.
 * Run with `vite preview` serving dist on :4173.
 * Output: qa-shots/*.png + console report.
 */
import { chromium } from "playwright";
import { mkdirSync, readFileSync } from "node:fs";
import { PNG } from "pngjs";

const BASE = "http://localhost:4173";
mkdirSync("qa-shots", { recursive: true });

const results = [];
const check = (name, ok, detail = "") => {
  results.push(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
};

const browser = await chromium.launch({
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});

// ---------- desktop ----------
{
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(2500); // let R3F mount + warm up
  await page.screenshot({ path: "qa-shots/01-desktop-hero.png" });

  // WebGL canvas present and non-blank? Screenshot the stage and count lit pixels
  // (readPixels needs preserveDrawingBuffer, so we sample the composited result).
  const stageShot = await page.locator(".hero-stage").screenshot();
  const png = PNG.sync.read(stageShot);
  let lit = 0;
  let sampled = 0;
  for (let i = 0; i < png.data.length; i += 40) {
    sampled++;
    if (png.data[i] + png.data[i + 1] + png.data[i + 2] > 120) lit++;
  }
  const litRatio = lit / sampled;
  check(
    "desktop: 3D workbench canvas non-blank",
    litRatio > 0.05,
    `litRatio=${litRatio.toFixed(3)}`,
  );

  // H1 visible without scrolling (LCP not gated on 3D)
  check("desktop: H1 in first viewport", await page.locator(".hero h1").isVisible());

  // scroll-explode: mid-scroll state
  await page.mouse.move(720, 450);
  await page.evaluate(() => window.scrollTo({ top: window.innerHeight * 0.5 }));
  await page.waitForTimeout(900);
  await page.screenshot({ path: "qa-shots/02-desktop-scroll-explode.png" });

  // featured work grid
  await page.evaluate(() => document.querySelector("#work")?.scrollIntoView());
  await page.waitForTimeout(900);
  await page.screenshot({ path: "qa-shots/03-desktop-work.png" });
  check("desktop: 4 featured cards", (await page.locator(".project-card").count()) === 4);

  // filter interaction
  await page.getByRole("button", { name: "Game", exact: true }).click();
  await page.waitForTimeout(400);
  check("desktop: Game filter → 2 cards", (await page.locator(".project-card").count()) === 2);
  await page.getByRole("button", { name: "All" }).click();
  await page.waitForTimeout(300);

  // about loop + skills
  await page.evaluate(() => document.querySelector("#about")?.scrollIntoView());
  await page.waitForTimeout(700);
  await page.screenshot({ path: "qa-shots/04-desktop-about.png" });

  // contact
  await page.evaluate(() => document.querySelector("#contact")?.scrollIntoView());
  await page.waitForTimeout(700);
  await page.screenshot({ path: "qa-shots/05-desktop-contact.png" });

  // case study — Sugar Spire theme takeover
  await page.goto(`${BASE}/work/sugar-spire`, { waitUntil: "networkidle" });
  await page.waitForTimeout(800);
  await page.screenshot({ path: "qa-shots/06-case-sugar-spire.png", fullPage: false });
  check("case: title", (await page.locator(".case-hero h1").textContent())?.includes("Sugar Spire"));

  await page.goto(`${BASE}/work/night-shift-monsters`, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  await page.screenshot({ path: "qa-shots/07-case-night-shift.png" });

  // lab
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle" });
  await page.waitForTimeout(700);
  await page.screenshot({ path: "qa-shots/08-lab.png" });

  // 404
  await page.goto(`${BASE}/nope`, { waitUntil: "networkidle" });
  await page.waitForTimeout(500);
  await page.screenshot({ path: "qa-shots/09-404.png" });

  check("desktop: zero console/page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
  await page.close();
}

// ---------- mobile 390×844 ----------
{
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));

  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(2200);
  await page.screenshot({ path: "qa-shots/10-mobile-hero.png" });

  // horizontal overflow check
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check("mobile: no horizontal overflow", overflow <= 1, `overflow=${overflow}px`);

  // tap targets ≥44px on primary CTAs
  const ctaBox = await page.locator(".hero-cta .btn-primary").boundingBox();
  check("mobile: primary CTA ≥44px tall", (ctaBox?.height ?? 0) >= 44, `h=${ctaBox?.height}`);

  await page.evaluate(() => document.querySelector("#work")?.scrollIntoView());
  await page.waitForTimeout(800);
  await page.screenshot({ path: "qa-shots/11-mobile-work.png" });

  await page.goto(`${BASE}/work/sugar-spire`, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  await page.screenshot({ path: "qa-shots/12-mobile-case.png" });
  const overflow2 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check("mobile case: no horizontal overflow", overflow2 <= 1, `overflow=${overflow2}px`);

  check("mobile: zero page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
  await page.close();
}

// ---------- reduced motion ----------
{
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce",
  });
  const page = await ctx.newPage();
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: "qa-shots/13-reduced-motion-hero.png" });
  // reduced-motion path renders the poster, not a live canvas
  const hasCanvas = (await page.locator(".hero-stage canvas").count()) > 0;
  const hasPoster = await page.locator(".hero-poster").isVisible();
  check("reduced-motion: poster fallback, no live canvas", !hasCanvas && hasPoster);
  // reveal elements must be visible without animation
  await page.evaluate(() => document.querySelector("#work")?.scrollIntoView());
  await page.waitForTimeout(400);
  const cardOpacity = await page.locator(".reveal").first().evaluate((el) => getComputedStyle(el).opacity);
  check("reduced-motion: reveals fully opaque", cardOpacity === "1", `opacity=${cardOpacity}`);
  await page.close();
}

// ---------- WebGL disabled fallback ----------
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (String(type).includes("webgl")) return null;
      return orig.call(this, type, ...args);
    };
  });
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: "qa-shots/14-no-webgl-hero.png" });
  const hasPoster = await page.locator(".hero-poster").isVisible();
  check("no-WebGL: poster fallback visible", hasPoster);
  check("no-WebGL: H1 still visible", await page.locator(".hero h1").isVisible());
  await page.close();
}

await browser.close();

console.log("\n===== VISUAL QA REPORT =====");
for (const r of results) console.log(r);
const fails = results.filter((r) => r.startsWith("FAIL")).length;
console.log(`\n${results.length - fails}/${results.length} passed`);
process.exit(fails ? 1 : 0);
