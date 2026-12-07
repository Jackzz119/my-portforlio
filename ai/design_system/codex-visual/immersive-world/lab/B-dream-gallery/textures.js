// Canvas-painted signage: arch signs, museum plaques, portrait, guestbook, skill banners.
import { CanvasTexture, SRGBColorSpace } from 'three/webgpu';

const DISPLAY = '"Fraunces", Georgia, serif';
const UI = '"Nunito", "Segoe UI", sans-serif';
const INK = '#2b2144';

export async function fontsReady() {
  if (!document.fonts) return;
  const loads = ['italic 600 80px Fraunces', '600 80px Fraunces', '800 40px Nunito', '700 40px Nunito'].map((f) => document.fonts.load(f));
  await Promise.race([Promise.all(loads), new Promise((r) => setTimeout(r, 2500))]).catch(() => {});
}

export function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function tex(c) {
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function fitText(g, text, maxW, size, font) {
  let s = size;
  do { g.font = font.replace('{s}', s); s -= 2; } while (g.measureText(text).width > maxW && s > 12);
  return s + 2;
}
function wrap(g, text, maxW) {
  const words = text.split(' '); const lines = []; let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (g.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}
function tint(hex, amt) { // mix towards white
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, gg = (n >> 8) & 255, b = n & 255;
  const m = (v) => Math.round(v + (255 - v) * amt);
  return `rgb(${m(r)},${m(gg)},${m(b)})`;
}

// Big lettering over each hall arch: "SUGAR SPIRE" + "Hall I · Game · 2025"
export function archSign(title, sub, accent) {
  const [c, g] = canvas(1024, 256);
  roundRect(g, 8, 8, 1008, 240, 36);
  g.fillStyle = '#fff7ef'; g.fill();
  g.lineWidth = 8; g.strokeStyle = accent; g.stroke();
  g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle';
  fitText(g, title, 920, 104, `italic 600 {s}px ${DISPLAY}`);
  g.fillText(title, 512, 112);
  g.font = `800 34px ${UI}`; g.fillStyle = accent;
  g.letterSpacing = '6px';
  g.fillText(sub.toUpperCase(), 512, 196);
  return tex(c);
}

// Museum label on a stand outside each hall: title · category · year
export function plaque(project, roman) {
  const [c, g] = canvas(512, 640);
  g.fillStyle = '#fffaf4'; roundRect(g, 0, 0, 512, 640, 40); g.fill();
  g.fillStyle = project.accent; g.fillRect(0, 0, 512, 22);
  g.fillStyle = tint(project.accent, 0.7); g.fillRect(0, 22, 512, 10);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillStyle = project.accent; g.font = `800 28px ${UI}`; g.letterSpacing = '5px';
  g.fillText(`HALL ${roman}`, 44, 96);
  g.letterSpacing = '0px';
  g.fillStyle = INK; g.font = `italic 600 64px ${DISPLAY}`;
  const lines = wrap(g, project.title, 430).slice(0, 3);
  lines.forEach((l, i) => g.fillText(l, 44, 178 + i * 70));
  let y = 178 + lines.length * 70 + 10;
  g.font = `800 30px ${UI}`; g.fillStyle = '#5d5079';
  g.fillText(`${project.category} · ${project.year}`, 44, y);
  y += 52;
  g.font = `700 26px ${UI}`; g.fillStyle = '#8a7fa3';
  wrap(g, project.role, 430).slice(0, 2).forEach((l, i) => g.fillText(l, 44, y + i * 34));
  g.fillStyle = project.accent; g.font = `800 26px ${UI}`;
  g.fillText('Click the painting to enter →', 44, 596);
  return tex(c);
}

// Lettering on the lobby: outer gate + inner frieze
export function lettering(title, sub, color = INK, w = 1536, h = 320) {
  const [c, g] = canvas(w, h);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = color;
  fitText(g, title, w - 80, Math.round(h * 0.42), `600 {s}px ${DISPLAY}`);
  g.letterSpacing = '10px';
  g.fillText(title, w / 2, h * 0.4);
  g.letterSpacing = '4px';
  g.font = `800 ${Math.round(h * 0.11)}px ${UI}`;
  g.fillText(sub.toUpperCase(), w / 2, h * 0.8);
  return tex(c);
}

export function portrait(img, profile) {
  const [c, g] = canvas(512, 640);
  const grd = g.createRadialGradient(256, 280, 40, 256, 300, 340);
  grd.addColorStop(0, '#fff6e9'); grd.addColorStop(0.55, '#ffd3e1'); grd.addColorStop(1, '#c9b2f5');
  g.fillStyle = grd; g.fillRect(0, 0, 512, 640);
  // soft painted brush rings
  for (let i = 0; i < 26; i++) {
    g.strokeStyle = `rgba(255,255,255,${0.05 + (i % 3) * 0.03})`; g.lineWidth = 10 + (i % 5) * 4;
    g.beginPath(); g.ellipse(256, 300, 120 + i * 9, 150 + i * 10, 0, 0, Math.PI * 2); g.stroke();
  }
  if (img) g.drawImage(img, 116, 112, 280, 280);
  g.textAlign = 'center'; g.fillStyle = INK;
  g.font = `italic 600 46px ${DISPLAY}`; g.fillText(profile.name, 256, 452);
  g.font = `800 19px ${UI}`; g.fillStyle = '#5d5079'; g.letterSpacing = '3px';
  g.fillText('YOUR HOST', 256, 490);
  g.fillStyle = '#ff6f86'; g.fillText('CLICK TO MEET', 256, 520);
  return tex(c);
}

export function guestbook(profile) {
  const [c, g] = canvas(1024, 640);
  g.fillStyle = '#fffdf8'; g.fillRect(0, 0, 1024, 640);
  const shade = g.createLinearGradient(452, 0, 572, 0);
  shade.addColorStop(0, 'rgba(120,80,120,0)'); shade.addColorStop(0.5, 'rgba(120,80,120,.22)'); shade.addColorStop(1, 'rgba(120,80,120,0)');
  g.fillStyle = shade; g.fillRect(452, 0, 120, 640);
  g.fillStyle = INK; g.textAlign = 'left';
  g.font = `italic 600 58px ${DISPLAY}`; g.fillText('Guestbook', 60, 110);
  g.font = `700 26px ${UI}`; g.fillStyle = '#5d5079';
  wrap(g, profile.tagline, 380).forEach((l, i) => g.fillText(l, 60, 170 + i * 36));
  g.fillStyle = '#ff8a7a'; g.font = `800 24px ${UI}`; g.fillText(profile.availability, 60, 330);
  g.fillStyle = '#8a7fa3'; g.font = `italic 500 26px ${DISPLAY}`;
  g.fillText('— leave a note, say hello', 60, 400);
  g.fillStyle = INK; g.font = `800 26px ${UI}`; g.fillText('Write to Cheng', 582, 110);
  g.font = `700 25px ${UI}`;
  profile.links.forEach((l, i) => {
    const y = 170 + i * 64;
    g.fillStyle = INK; g.fillText(l.label, 582, y);
    g.fillStyle = l.href ? '#2f7d63' : '#a497b8'; g.fillText(l.href ? 'open ↗' : 'Link coming', 780, y);
    g.strokeStyle = 'rgba(80,50,110,.15)'; g.lineWidth = 2; g.beginPath(); g.moveTo(582, y + 18); g.lineTo(964, y + 18); g.stroke();
  });
  g.fillStyle = '#ff8a7a'; g.font = `800 24px ${UI}`; g.fillText('Click the book to open →', 582, 560);
  return tex(c);
}

export function banner(skill) {
  const [c, g] = canvas(256, 640);
  g.fillStyle = skill.accent; g.fillRect(0, 0, 256, 560);
  g.beginPath(); g.moveTo(0, 560); g.lineTo(128, 630); g.lineTo(256, 560); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(14, 14, 228, 532);
  g.fillStyle = '#fffaf4'; g.textAlign = 'center';
  g.font = `italic 600 34px ${DISPLAY}`;
  wrap(g, skill.name, 210).forEach((l, i) => g.fillText(l, 128, 80 + i * 40));
  g.font = `800 20px ${UI}`;
  skill.tags.slice(0, 6).forEach((t, i) => g.fillText(t, 128, 230 + i * 44));
  return tex(c);
}
