/**
 * Procedural v1 art for the workshop — deterministic painterly bitmaps.
 * Slots match src/content/* paths exactly; when AI bitmap generation is
 * available again, regenerate over these files without touching code.
 *
 * Run: node tools/generate-art.mjs
 */
import { PNG } from "pngjs";
import { writeFileSync, mkdirSync } from "node:fs";

const OUT = new URL("../public/assets/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

// ---------- tiny pixel kit ----------

function makeCanvas(w, h, transparent = false) {
  return { w, h, px: new Float32Array(w * h * 4).fill(transparent ? 0 : 0), transparent };
}

function hex(c) {
  return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
}

function hash(x, y, seed = 0) {
  let n = x * 374761393 + y * 668265263 + seed * 1442695041;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function valueNoise(x, y, scale, seed) {
  const xs = x / scale;
  const ys = y / scale;
  const x0 = Math.floor(xs);
  const y0 = Math.floor(ys);
  const fx = xs - x0;
  const fy = ys - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash(x0, y0, seed);
  const b = hash(x0 + 1, y0, seed);
  const c = hash(x0, y0 + 1, seed);
  const d = hash(x0 + 1, y0 + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbm(x, y, seed, octaves = 4, base = 180) {
  let v = 0;
  let amp = 0.5;
  let scale = base;
  for (let i = 0; i < octaves; i++) {
    v += valueNoise(x, y, scale, seed + i * 91) * amp;
    amp *= 0.5;
    scale *= 0.5;
  }
  return v; // ~0..1
}

function blend(c, x, y, [r, g, b], a) {
  if (x < 0 || y < 0 || x >= c.w || y >= c.h || a <= 0) return;
  const i = (y * c.w + x) * 4;
  const ia = 1 - a;
  c.px[i] = r * a + c.px[i] * ia;
  c.px[i + 1] = g * a + c.px[i + 1] * ia;
  c.px[i + 2] = b * a + c.px[i + 2] * ia;
  c.px[i + 3] = Math.min(255, c.px[i + 3] + a * 255);
}

function add(c, x, y, [r, g, b], a) {
  if (x < 0 || y < 0 || x >= c.w || y >= c.h || a <= 0) return;
  const i = (y * c.w + x) * 4;
  c.px[i] = Math.min(255, c.px[i] + r * a);
  c.px[i + 1] = Math.min(255, c.px[i + 1] + g * a);
  c.px[i + 2] = Math.min(255, c.px[i + 2] + b * a);
  if (c.transparent) c.px[i + 3] = Math.min(255, c.px[i + 3] + a * 255);
}

function fillBg(c, [r, g, b]) {
  for (let i = 0; i < c.px.length; i += 4) {
    c.px[i] = r;
    c.px[i + 1] = g;
    c.px[i + 2] = b;
    c.px[i + 3] = 255;
  }
}

function vGradient(c, top, bottom) {
  const t = hex(top);
  const b = hex(bottom);
  for (let y = 0; y < c.h; y++) {
    const f = y / c.h;
    const col = [t[0] + (b[0] - t[0]) * f, t[1] + (b[1] - t[1]) * f, t[2] + (b[2] - t[2]) * f];
    for (let x = 0; x < c.w; x++) blend(c, x, y, col, 1);
  }
}

function glow(c, cx, cy, radius, color, intensity = 1) {
  const col = hex(color);
  const r2 = radius * radius;
  const x0 = Math.max(0, Math.floor(cx - radius));
  const x1 = Math.min(c.w - 1, Math.ceil(cx + radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const y1 = Math.min(c.h - 1, Math.ceil(cy + radius));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d2 = (x - cx) ** 2 + (y - cy) ** 2;
      if (d2 > r2) continue;
      const f = 1 - d2 / r2;
      add(c, x, y, col, f * f * intensity);
    }
  }
}

function rrect(c, x0, y0, w, h, r, color, alpha = 1, soft = 1.5) {
  const col = hex(color);
  for (let y = Math.floor(y0 - soft); y < y0 + h + soft; y++) {
    for (let x = Math.floor(x0 - soft); x < x0 + w + soft; x++) {
      const dx = Math.max(x0 - x, 0, x - (x0 + w));
      const dy = Math.max(y0 - y, 0, y - (y0 + h));
      let d = Math.hypot(dx, dy);
      if (dx === 0 || dy === 0) {
        // inside straight span — clamp to rounded corners
        const cx = Math.max(x0 + r, Math.min(x, x0 + w - r));
        const cy = Math.max(y0 + r, Math.min(y, y0 + h - r));
        d = Math.hypot(x - cx, y - cy);
      } else {
        const cx = x < x0 + r ? x0 + r : x0 + w - r;
        const cy = y < y0 + r ? y0 + r : y0 + h - r;
        d = Math.hypot(x - cx, y - cy);
      }
      const edge = r - d;
      if (edge < -soft) continue;
      const a = alpha * Math.min(1, Math.max(0, (edge + soft) / (soft * 2)));
      blend(c, x, y, col, a);
    }
  }
}

function grain(c, amount = 6, seed = 7) {
  for (let y = 0; y < c.h; y++) {
    for (let x = 0; x < c.w; x++) {
      const n = (hash(x, y, seed) - 0.5) * amount;
      const i = (y * c.w + x) * 4;
      c.px[i] = Math.max(0, Math.min(255, c.px[i] + n));
      c.px[i + 1] = Math.max(0, Math.min(255, c.px[i + 1] + n));
      c.px[i + 2] = Math.max(0, Math.min(255, c.px[i + 2] + n));
    }
  }
}

function vignette(c, strength = 0.35) {
  const cx = c.w / 2;
  const cy = c.h / 2;
  const maxD = Math.hypot(cx, cy);
  for (let y = 0; y < c.h; y++) {
    for (let x = 0; x < c.w; x++) {
      const d = Math.hypot(x - cx, y - cy) / maxD;
      const f = 1 - d * d * strength;
      const i = (y * c.w + x) * 4;
      c.px[i] *= f;
      c.px[i + 1] *= f;
      c.px[i + 2] *= f;
    }
  }
}

function save(c, name) {
  const png = new PNG({ width: c.w, height: c.h });
  for (let i = 0; i < c.px.length; i++) png.data[i] = Math.round(Math.max(0, Math.min(255, c.px[i])));
  writeFileSync(OUT + name, PNG.sync.write(png));
  console.log("wrote", name);
}

// ---------- 1. hero workbench ----------

function heroWorkbench() {
  const c = makeCanvas(1600, 1000);
  fillBg(c, hex("#101010"));
  // faint workbench texture
  for (let y = 0; y < c.h; y++)
    for (let x = 0; x < c.w; x++) {
      const n = fbm(x, y, 11, 4, 260);
      add(c, x, y, [18, 17, 16], n * 0.5);
    }
  // device sits right-of-center, leaving left negative space for copy
  const cx = 1010;
  const cy = 500;
  glow(c, cx, cy + 260, 420, "#ff6363", 0.16); // underglow
  glow(c, cx - 200, cy - 220, 300, "#fff4e8", 0.05); // key light spill
  rrect(c, cx - 360, cy - 260, 720, 520, 46, "#191917", 1, 3);
  rrect(c, cx - 346, cy - 246, 692, 492, 38, "#1e1e1c", 1, 2);
  const accents = ["#f0b27a", "#f2b134", "#ff6363", "#59d499"];
  const faces = ["#e9d9c2", "#f2b134", "#ff8a8a", "#8fe3bd"];
  const mw = 300;
  const mh = 200;
  const gap = 26;
  for (let i = 0; i < 4; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const mx = cx - mw - gap / 2 + col * (mw + gap);
    const my = cy - mh - gap / 2 + row * (mh + gap);
    glow(c, mx + mw / 2, my + mh / 2, 210, accents[i], 0.1);
    rrect(c, mx, my, mw, mh, 20, "#242422", 1, 2);
    rrect(c, mx + 26, my + 30, mw - 52, mh - 78, 12, faces[i], 0.92, 2);
    // gouache dabs on the face plate
    for (let k = 0; k < 90; k++) {
      const px = mx + 30 + hash(k, i, 3) * (mw - 60);
      const py = my + 34 + hash(k, i, 5) * (mh - 86);
      add(c, Math.round(px), Math.round(py), hex(accents[i]), 0.12 * hash(k, i, 9));
    }
    glow(c, mx + mw - 26, my + 24, 26, accents[i], 0.9); // LED
    rrect(c, mx + mw / 2 - 50, my + mh - 26, 100, 8, 4, "#0c0c0c", 1, 1); // grip slot
  }
  grain(c, 7, 3);
  vignette(c, 0.5);
  save(c, "hero-workbench.png");
}

// ---------- 2. sugar spire ----------

function sugarSpire() {
  const c = makeCanvas(1600, 900);
  vGradient(c, "#1a1a2e", "#3a2430");
  glow(c, 800, 900, 520, "#f0b27a", 0.35); // warm base light
  const layers = ["#f2e3ce", "#c98f5f", "#d96c85", "#a8d5ba", "#e0a458", "#8a5a44", "#f2e3ce", "#d96c85"];
  const baseY = 830;
  const lh = 96;
  for (let i = 0; i < layers.length; i++) {
    const w = 620 - i * 68;
    const x = 800 - w / 2 + (hash(i, 0, 21) - 0.5) * 36;
    const y = baseY - (i + 1) * lh + i * 8;
    glow(c, 800, y + lh / 2, w * 0.55, layers[i], 0.07);
    rrect(c, x, y, w, lh, 30, layers[i], 0.96, 3);
    // frosting highlight band
    rrect(c, x + 14, y + 8, w - 28, 20, 10, "#ffffff", 0.14, 4);
    // gouache texture
    for (let k = 0; k < 260; k++) {
      const px = x + hash(k, i, 31) * w;
      const py = y + hash(k, i, 37) * lh;
      add(c, Math.round(px), Math.round(py), hex("#ffffff"), 0.05 * hash(k, i, 41));
    }
    // tiny glowing windows
    const wins = 1 + Math.floor(hash(i, 5, 43) * 3);
    for (let wnd = 0; wnd < wins; wnd++) {
      const wx = x + 40 + hash(wnd, i, 47) * (w - 90);
      rrect(c, wx, y + lh / 2 - 12, 18, 24, 6, "#fff3d6", 0.95, 1);
      glow(c, wx + 9, y + lh / 2, 30, "#ffd98a", 0.5);
    }
  }
  glow(c, 800, 120, 90, "#ffd98a", 0.7); // spire light
  grain(c, 8, 13);
  vignette(c, 0.45);
  save(c, "sugar-spire.png");
}

// ---------- 3. night shift ----------

function nightShift() {
  const c = makeCanvas(1600, 900);
  vGradient(c, "#0c1220", "#1b2a3d");
  // distant rain streaks
  for (let k = 0; k < 700; k++) {
    const x = hash(k, 0, 51) * c.w;
    const y = hash(k, 0, 53) * c.h;
    const len = 14 + hash(k, 0, 57) * 30;
    for (let s = 0; s < len; s++) blend(c, Math.round(x + s * 0.18), Math.round(y + s), [150, 180, 220], 0.08);
  }
  // shop window
  const wx = 330;
  const wy = 190;
  const ww = 940;
  const wh = 560;
  glow(c, wx + ww / 2, wy + wh / 2, 640, "#f2b134", 0.22);
  rrect(c, wx, wy, ww, wh, 18, "#f7c95c", 0.95, 2);
  rrect(c, wx + 22, wy + 22, ww - 44, wh - 44, 10, "#e8a93f", 1, 2);
  // warm interior mottling
  for (let k = 0; k < 1400; k++) {
    const px = wx + 30 + hash(k, 1, 59) * (ww - 60);
    const py = wy + 30 + hash(k, 1, 61) * (wh - 60);
    add(c, Math.round(px), Math.round(py), hex("#fff0c8"), 0.06 * hash(k, 2, 63));
  }
  // shelf silhouettes
  for (let s = 0; s < 3; s++) {
    rrect(c, wx + 60, wy + 120 + s * 140, ww - 120, 16, 6, "#8a5a1e", 0.85, 1);
  }
  // two monster silhouettes (dark blobs with horns)
  const monster = (mx, my, s, flip) => {
    rrect(c, mx, my, 150 * s, 150 * s, 60 * s, "#4a2f10", 0.96, 3);
    rrect(c, mx + 18 * s, my - 26 * s, 22 * s, 34 * s, 10 * s, "#4a2f10", 0.96, 2);
    rrect(c, mx + 110 * s, my - 26 * s, 22 * s, 34 * s, 10 * s, "#4a2f10", 0.96, 2);
    // sleepy eyes
    rrect(c, mx + (flip ? 88 : 38) * s, my + 58 * s, 26 * s, 6 * s, 3 * s, "#ffe9b0", 0.9, 1);
    rrect(c, mx + (flip ? 38 : 88) * s, my + 58 * s, 26 * s, 6 * s, 3 * s, "#ffe9b0", 0.9, 1);
  };
  monster(wx + 220, wy + 330, 1.15, false);
  monster(wx + 560, wy + 360, 0.92, true);
  // window mullions
  rrect(c, wx + ww / 2 - 8, wy, 16, wh, 4, "#0e1622", 1, 1);
  rrect(c, wx, wy + wh / 2 - 8, ww, 16, 4, "#0e1622", 0.9, 1);
  // condensation drips on glass
  for (let k = 0; k < 60; k++) {
    const x = wx + hash(k, 3, 67) * ww;
    const y = wy + hash(k, 3, 71) * wh;
    const len = 8 + hash(k, 3, 73) * 26;
    for (let s = 0; s < len; s++) blend(c, Math.round(x), Math.round(y + s), [255, 244, 214], 0.05);
  }
  // street reflection
  glow(c, wx + ww / 2, 880, 700, "#f2b134", 0.1);
  grain(c, 8, 17);
  vignette(c, 0.5);
  save(c, "night-shift.png");
}

// ---------- 4. realtime platform ----------

function realtimePlatform() {
  const c = makeCanvas(1600, 900);
  fillBg(c, hex("#121212"));
  // engraved tick-mark board
  for (let row = 0; row < 6; row++) {
    const y = 130 + row * 120;
    for (let x = 90; x < c.w - 90; x += 18) {
      const tall = (x - 90) % 90 === 0;
      const h = tall ? 22 : 10;
      for (let s = 0; s < h; s++) blend(c, x, y + s, [200, 200, 196], tall ? 0.22 : 0.1);
    }
  }
  // coral waveform trace
  let prevY = 450;
  for (let x = 60; x < c.w - 60; x += 3) {
    const t = x / 60;
    const y =
      450 +
      Math.sin(t * 0.9) * 90 * Math.exp(-((t - 12) ** 2) / 220) +
      Math.sin(t * 3.1) * 26 +
      (hash(x, 0, 81) - 0.5) * 12;
    const steps = Math.abs(y - prevY) + 3;
    for (let s = 0; s <= steps; s++) {
      const yy = prevY + ((y - prevY) * s) / steps;
      blend(c, x, Math.round(yy), hex("#ff6363"), 0.85);
      add(c, x, Math.round(yy), hex("#ff9a9a"), 0.25);
    }
    if (x % 240 < 3) glow(c, x, y, 46, "#ff6363", 0.35);
    prevY = y;
  }
  // green status column
  for (let k = 0; k < 8; k++) {
    const y = 120 + k * 96;
    glow(c, 1510, y, 18, "#59d499", 0.8);
  }
  grain(c, 7, 23);
  vignette(c, 0.45);
  save(c, "platform-realtime.png");
}

// ---------- 5. operator portal ----------

function operatorPortal() {
  const c = makeCanvas(1600, 900);
  fillBg(c, hex("#0f1310"));
  // blueprint grid
  for (let x = 0; x < c.w; x += 40) for (let y = 0; y < c.h; y++) blend(c, x, y, [120, 200, 160], 0.03);
  for (let y = 0; y < c.h; y += 40) for (let x = 0; x < c.w; x++) blend(c, x, y, [120, 200, 160], 0.03);
  // modular blocks
  const blocks = [
    [180, 160, 380, 240],
    [620, 120, 300, 180],
    [980, 180, 420, 260],
    [260, 480, 300, 220],
    [640, 420, 360, 260],
    [1060, 520, 300, 190],
  ];
  blocks.forEach(([x, y, w, h], i) => {
    rrect(c, x, y, w, h, 12, "#161c17", 1, 2);
    rrect(c, x, y, w, 3, 1, "#59d499", 0.5, 1);
    glow(c, x + w - 24, y + 26, 16, i % 3 === 2 ? "#ff6363" : "#59d499", 0.85);
    // inner list lines
    for (let r = 0; r < Math.floor(h / 44); r++) {
      rrect(c, x + 22, y + 34 + r * 44, (w - 60) * (0.4 + hash(r, i, 91) * 0.6), 8, 4, "#2a332b", 1, 1);
    }
  });
  // connectors
  const link = (x0, y0, x1, y1) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let s = 0; s <= steps; s += 2) {
      const t = s / steps;
      blend(c, Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), hex("#59d499"), 0.3);
    }
  };
  link(560, 280, 620, 210);
  link(920, 210, 980, 300);
  link(410, 400, 490, 480);
  link(820, 300, 820, 420);
  link(1000, 440, 1150, 520);
  grain(c, 7, 29);
  vignette(c, 0.4);
  save(c, "portal-console.png");
}

// ---------- 6. orbital ----------

function orbital() {
  const c = makeCanvas(1600, 900);
  fillBg(c, hex("#0a0d12"));
  const cx = 800;
  const cy = 450;
  // probability-cloud sampling with lobes (|Y20|-ish angular structure)
  for (let k = 0; k < 26000; k++) {
    const u = hash(k, 0, 101);
    const v = hash(k, 0, 103);
    const theta = u * Math.PI * 2;
    const r = Math.pow(hash(k, 0, 105), 0.42) * 330;
    const lobe = Math.abs(Math.cos(theta * 2)) * 0.75 + 0.25;
    if (hash(k, 0, 107) > lobe * Math.exp(-r / 300)) continue;
    const x = cx + Math.cos(theta) * r * 1.25;
    const y = cy + Math.sin(theta) * r * 0.72;
    const heat = 1 - r / 340;
    const col = heat > 0.72 ? hex("#ffd9d9") : heat > 0.4 ? hex("#5fd4d0") : hex("#2e6f73");
    add(c, Math.round(x), Math.round(y), col, 0.16);
  }
  glow(c, cx, cy, 120, "#ff6363", 0.4);
  glow(c, cx, cy, 40, "#ffffff", 0.5);
  // orbit rings
  for (let ring = 0; ring < 3; ring++) {
    const rr = 150 + ring * 110;
    for (let a = 0; a < Math.PI * 2; a += 0.004) {
      const x = cx + Math.cos(a) * rr * 1.25;
      const y = cy + Math.sin(a) * rr * 0.72;
      blend(c, Math.round(x), Math.round(y), [140, 200, 210], 0.05);
    }
  }
  grain(c, 6, 37);
  vignette(c, 0.5);
  save(c, "orbital.png");
}

// ---------- 7. og image (1200×630 social card) ----------

function ogImage() {
  const c = makeCanvas(1200, 630);
  fillBg(c, hex("#101010"));
  for (let y = 0; y < c.h; y++)
    for (let x = 0; x < c.w; x++) {
      const n = fbm(x, y, 11, 4, 260);
      add(c, x, y, [18, 17, 16], n * 0.5);
    }
  // compact workbench on the right, matching hero composition
  const cx = 880;
  const cy = 315;
  glow(c, cx, cy + 170, 300, "#ff6363", 0.18);
  rrect(c, cx - 240, cy - 175, 480, 350, 32, "#191917", 1, 3);
  const accents = ["#f0b27a", "#f2b134", "#ff6363", "#59d499"];
  const faces = ["#e9d9c2", "#f2b134", "#ff8a8a", "#8fe3bd"];
  const mw = 200;
  const mh = 135;
  const gap = 18;
  for (let i = 0; i < 4; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const mx = cx - mw - gap / 2 + col * (mw + gap);
    const my = cy - mh - gap / 2 + row * (mh + gap);
    glow(c, mx + mw / 2, my + mh / 2, 140, accents[i], 0.1);
    rrect(c, mx, my, mw, mh, 14, "#242422", 1, 2);
    rrect(c, mx + 18, my + 20, mw - 36, mh - 52, 9, faces[i], 0.92, 2);
    glow(c, mx + mw - 18, my + 16, 18, accents[i], 0.9);
    rrect(c, mx + mw / 2 - 34, my + mh - 18, 68, 6, 3, "#0c0c0c", 1, 1);
  }
  // left-side wordmark built from block letters: "CZ" monogram + coral bar
  rrect(c, 90, 470, 210, 10, 5, "#ff6363", 1, 2);
  glow(c, 195, 475, 60, "#ff6363", 0.3);
  // grid ticks on the left, hinting at the workshop's engineering side
  for (let x = 90; x < 560; x += 22) {
    const tall = (x - 90) % 110 === 0;
    const h = tall ? 20 : 9;
    for (let s = 0; s < h; s++) blend(c, x, 540 + s, [200, 200, 196], tall ? 0.3 : 0.14);
  }
  grain(c, 7, 3);
  vignette(c, 0.45);
  save(c, "og.png");
}

// ---------- 8. sprite (transparent) ----------

function sprite() {
  const c = makeCanvas(512, 512, true);
  const cx = 256;
  const cy = 270;
  // restrained outer glow — keeps the silhouette readable at 56px
  glow(c, cx, cy, 210, "#ff8a5c", 0.35);
  // crisp ember body with a warm vertical gradient
  for (let r = 168; r > 0; r -= 1) {
    const f = r / 170;
    const col = [255 - f * 40, 99 + (1 - f) * 90, 92 + (1 - f) * 60];
    const step = 0.02 + (1 - f) * 0.01;
    for (let a = 0; a < Math.PI * 2; a += step) {
      const wobble = 1 + Math.sin(a * 3 + f * 8) * 0.025 * f;
      const x = Math.round(cx + Math.cos(a) * r * wobble);
      const y = Math.round(cy + Math.sin(a) * r * wobble * 0.96 - f * 14);
      blend(c, x, y, col, 1);
    }
  }
  // speckle texture
  for (let k = 0; k < 900; k++) {
    const a = hash(k, 0, 111) * Math.PI * 2;
    const r = hash(k, 0, 113) * 150;
    blend(c, Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r * 0.95 - 10), [255, 220, 190], 0.12);
  }
  // eyes — larger dark dots with a warm catchlight
  for (const ex of [-56, 56]) {
    for (let r = 26; r > 0; r--) {
      for (let a = 0; a < Math.PI * 2; a += 0.1) {
        blend(c, Math.round(cx + ex + Math.cos(a) * r), Math.round(cy - 22 + Math.sin(a) * r), [40, 18, 20], 1);
      }
    }
    glow(c, cx + ex - 7, cy - 31, 7, "#fff4e0", 0.8);
  }
  // tiny mouth
  rrect(c, cx - 11, cy + 26, 22, 8, 4, "#401814", 1, 1);
  save(c, "sprite.png");
}

heroWorkbench();
sugarSpire();
nightShift();
realtimePlatform();
operatorPortal();
orbital();
ogImage();
sprite();
console.log("done → public/assets/");
