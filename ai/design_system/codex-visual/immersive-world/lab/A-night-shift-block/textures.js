// Canvas-drawn textures: neon glyphs, billboard copy, nameplate, vending machine, ghost sign.
// Neon textures are data textures: R = tube core, G = soft halo (tinted in the shader).

import * as THREE from 'three/webgpu';

export async function waitFonts(timeout = 2500) {
  if (!document.fonts || !document.fonts.load) return;
  const wanted = ['64px Monoton', '64px Yellowtail', '64px Bungee', '64px Anton', '500 20px "IBM Plex Mono"', '400 20px "IBM Plex Sans"'];
  try {
    await Promise.race([
      Promise.all(wanted.map((f) => document.fonts.load(f))),
      new Promise((r) => setTimeout(r, timeout)),
    ]);
  } catch (e) {
    // fonts are decoration; fall back to system faces
  }
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function dataTexture(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

function colorTexture(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

// lines: [{ text, font, size, y }] in a w×h canvas (y as 0..1)
export function neonTexture(lines, w = 1024, h = 256, { stroke = 0 } = {}) {
  const [c, g] = canvas(w, h);
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.globalCompositeOperation = 'lighter';
  for (const L of lines) {
    g.font = `${L.weight || 400} ${L.size}px ${L.font}`;
    const x = (L.x ?? 0.5) * w;
    const y = L.y * h;
    // halo → green channel
    g.shadowColor = 'rgb(0,255,0)';
    g.shadowBlur = L.size * 0.45;
    g.fillStyle = 'rgb(0,150,0)';
    g.fillText(L.text, x, y);
    g.shadowBlur = L.size * 0.9;
    g.fillText(L.text, x, y);
    g.shadowBlur = 0;
    // core → red channel
    g.fillStyle = 'rgb(255,0,0)';
    if (stroke) {
      g.lineWidth = stroke;
      g.lineJoin = 'round';
      g.strokeStyle = 'rgb(255,0,0)';
      g.strokeText(L.text, x, y);
    } else {
      g.fillText(L.text, x, y);
    }
  }
  return dataTexture(c);
}

// The café's round lightbox: a cup with steam, ringed.
export function cupSignTexture(size = 512) {
  const [c, g] = canvas(size, size);
  g.fillStyle = '#000';
  g.fillRect(0, 0, size, size);
  g.globalCompositeOperation = 'lighter';
  const s = size / 512;
  const drawShape = (style, blur, width) => {
    g.shadowColor = style;
    g.shadowBlur = blur;
    g.strokeStyle = style;
    g.lineWidth = width;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    // ring
    g.beginPath();
    g.arc(256 * s, 256 * s, 222 * s, 0, Math.PI * 2);
    g.stroke();
    // cup
    g.beginPath();
    g.moveTo(150 * s, 230 * s);
    g.lineTo(330 * s, 230 * s);
    g.quadraticCurveTo(326 * s, 350 * s, 240 * s, 362 * s);
    g.quadraticCurveTo(156 * s, 350 * s, 150 * s, 230 * s);
    g.stroke();
    // handle
    g.beginPath();
    g.arc(338 * s, 270 * s, 30 * s, -Math.PI * 0.55, Math.PI * 0.55);
    g.stroke();
    // saucer
    g.beginPath();
    g.moveTo(130 * s, 382 * s);
    g.quadraticCurveTo(240 * s, 402 * s, 350 * s, 382 * s);
    g.stroke();
    // steam
    for (const dx of [-38, 0, 38]) {
      g.beginPath();
      g.moveTo((240 + dx) * s, 205 * s);
      g.bezierCurveTo((222 + dx) * s, 175 * s, (258 + dx) * s, 150 * s, (240 + dx) * s, 118 * s);
      g.stroke();
    }
  };
  drawShape('rgb(0,140,0)', 40 * s, 16 * s);
  g.shadowBlur = 0;
  drawShape('rgb(255,0,0)', 0, 9 * s);
  return dataTexture(c);
}

function wrap(g, text, maxW) {
  const words = text.split(/\s+/);
  const out = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (g.measureText(test).width > maxW && line) {
      out.push(line);
      line = w;
    } else line = test;
  }
  if (line) out.push(line);
  return out;
}

// Billboard copy for one project (left panel of the ad), transparent elsewhere.
export function billboardOverlay(project, ch, w = 1024, h = 576) {
  const [c, g] = canvas(w, h);
  g.clearRect(0, 0, w, h);
  const pad = 34;
  const panelW = w * 0.42 - pad * 1.4;
  g.textBaseline = 'top';
  g.fillStyle = project.accent;
  g.font = '600 20px "IBM Plex Mono", monospace';
  g.fillText(`CH ${String(ch).padStart(2, '0')} · NOW SHOWING`, pad, pad);
  g.fillStyle = '#f6efe2';
  let size = 86;
  g.font = `400 ${size}px Anton, Impact, sans-serif`;
  let lines = wrap(g, project.title.toUpperCase(), panelW);
  while (lines.length > 3 && size > 50) {
    size -= 8;
    g.font = `400 ${size}px Anton, Impact, sans-serif`;
    lines = wrap(g, project.title.toUpperCase(), panelW);
  }
  let y = pad + 46;
  for (const L of lines) {
    g.fillText(L, pad, y);
    y += size * 0.98;
  }
  y += 14;
  g.fillStyle = project.accent;
  g.fillRect(pad, y, 64, 6);
  y += 24;
  g.fillStyle = 'rgba(246,239,226,0.92)';
  g.font = '500 21px "IBM Plex Mono", monospace';
  g.fillText(`${project.category.toUpperCase()} · ${project.year}`, pad, y);
  y += 38;
  g.font = '400 23px "IBM Plex Sans", sans-serif';
  g.fillStyle = 'rgba(246,239,226,0.85)';
  const first = project.oneLiner.split(/ — |\. /)[0];
  for (const L of wrap(g, first, panelW).slice(0, 4)) {
    g.fillText(L, pad, y);
    y += 30;
  }
  g.font = '600 18px "IBM Plex Mono", monospace';
  g.fillStyle = project.accent;
  g.fillText('▶ CLICK TO TUNE IN', pad, h - pad - 20);
  return colorTexture(c);
}

export function nameplateTexture(profile) {
  const [c, g] = canvas(1024, 160);
  const grd = g.createLinearGradient(0, 0, 0, 160);
  grd.addColorStop(0, '#d9b77a');
  grd.addColorStop(0.5, '#a9844b');
  grd.addColorStop(1, '#7d5f33');
  g.fillStyle = grd;
  g.fillRect(0, 0, 1024, 160);
  g.strokeStyle = 'rgba(40,25,8,0.6)';
  g.lineWidth = 4;
  g.strokeRect(10, 10, 1004, 140);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(38,24,8,0.92)';
  g.font = '400 56px Anton, Impact, sans-serif';
  g.fillText('NIGHT SHIFT BLOCK', 512, 58);
  g.font = '500 22px "IBM Plex Mono", monospace';
  g.fillText(`${profile.name.toUpperCase()}  ·  ${profile.role.toUpperCase()}  ·  02:00 AM  ·  1:87`, 512, 116);
  return colorTexture(c);
}

export function vendingTexture(skills) {
  const [c, g] = canvas(512, 900);
  g.fillStyle = '#0b1820';
  g.fillRect(0, 0, 512, 900);
  // header
  g.fillStyle = '#46e0d3';
  g.fillRect(0, 0, 512, 120);
  g.fillStyle = '#071014';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '400 68px Bungee, Impact, sans-serif';
  g.fillText('SKILLS', 256, 62);
  // rows of cans
  const rows = skills.length;
  for (let r = 0; r < rows; r++) {
    const s = skills[r];
    const y0 = 150 + r * 150;
    g.fillStyle = 'rgba(255,255,255,0.06)';
    g.fillRect(24, y0, 464, 128);
    for (let k = 0; k < 5; k++) {
      const x = 58 + k * 92;
      g.fillStyle = s.accent;
      g.beginPath();
      g.roundRect(x - 26, y0 + 12, 52, 84, 10);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.fillRect(x - 18, y0 + 20, 8, 66);
      g.fillStyle = '#0b1820';
      g.font = '600 13px "IBM Plex Mono", monospace';
      g.fillText('¥', x, y0 + 110);
    }
    g.fillStyle = '#eafffb';
    g.font = '600 19px "IBM Plex Mono", monospace';
    g.textAlign = 'left';
    g.fillText(s.name.toUpperCase(), 30, y0 - 12);
    g.textAlign = 'center';
  }
  g.fillStyle = '#05090c';
  g.fillRect(60, 790, 392, 80);
  g.fillStyle = 'rgba(70,224,211,0.6)';
  g.font = '500 20px "IBM Plex Mono", monospace';
  g.fillText('PUSH  ▸  ABOUT ME', 256, 830);
  return colorTexture(c);
}

export function ghostSignTexture() {
  const [c, g] = canvas(1024, 1024);
  g.clearRect(0, 0, 1024, 1024);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(236,226,206,0.9)';
  g.font = '400 170px Anton, Impact, sans-serif';
  g.fillText('DOUBLE', 512, 250);
  g.fillText('SHOT', 512, 430);
  g.font = '400 92px Yellowtail, cursive';
  g.fillText('coffee · open late', 512, 590);
  g.font = '500 54px "IBM Plex Mono", monospace';
  g.fillText('EST. 2025 · LAB', 512, 720);
  g.fillRect(170, 790, 684, 10);
  // erode it like old paint
  const img = g.getImageData(0, 0, 1024, 1024);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const x = (i / 4) % 1024;
    const y = Math.floor(i / 4 / 1024);
    const n = Math.sin(x * 0.05) * Math.cos(y * 0.043) + Math.sin((x + y) * 0.013) + Math.random() * 0.9;
    d[i + 3] = d[i + 3] * Math.max(0, Math.min(1, (n + 0.2) * 0.75)) * 0.55;
  }
  g.putImageData(img, 0, 0);
  return colorTexture(c);
}

export function marqueeTexture(text, accent) {
  const [c, g] = canvas(512, 128);
  const grd = g.createLinearGradient(0, 0, 512, 0);
  grd.addColorStop(0, '#120814');
  grd.addColorStop(0.5, '#1c0d20');
  grd.addColorStop(1, '#120814');
  g.fillStyle = grd;
  g.fillRect(0, 0, 512, 128);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = accent;
  g.shadowBlur = 18;
  g.fillStyle = accent;
  g.font = '400 58px Bungee, Impact, sans-serif';
  g.fillText(text, 256, 68);
  return colorTexture(c);
}

export function posterTexture(lines, bg, fg) {
  const [c, g] = canvas(256, 360);
  g.fillStyle = bg;
  g.fillRect(0, 0, 256, 360);
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.font = '400 54px Anton, Impact, sans-serif';
  lines.forEach((t, i) => g.fillText(t, 128, 90 + i * 60));
  g.fillRect(40, 300, 176, 6);
  return colorTexture(c);
}
