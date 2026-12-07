// Turn a title into N target points on a plane by sampling canvas-rendered text.
// Output per point: x, y (metres, centred), z (small depth jitter), w (arrival delay 0..1).

export function splitTitle(title, maxLine = 15) {
  const t = title.toUpperCase();
  if (t.length <= maxLine) return [t];
  const mid = t.length / 2;
  let best = -1;
  for (let i = 0; i < t.length; i++) {
    if (t[i] === ' ' && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
  }
  return best < 0 ? [t] : [t.slice(0, best), t.slice(best + 1)];
}

function mulberry(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let r = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function sampleText(title, count, { width = 15, font = 'Inter, "Segoe UI", system-ui, sans-serif', weight = 800, seed = 7 } = {}) {
  const lines = splitTitle(title);
  const W = 1024, lineH = 170;
  const H = lineH * lines.length + 40;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let px = 150;
  const longest = lines.reduce((a, b) => (a.length > b.length ? a : b));
  g.font = `${weight} ${px}px ${font}`;
  while (g.measureText(longest).width > W * 0.94 && px > 40) { px -= 4; g.font = `${weight} ${px}px ${font}`; }
  if ('letterSpacing' in g) g.letterSpacing = '2px';
  lines.forEach((ln, i) => g.fillText(ln, W / 2, 20 + lineH * (i + 0.5)));
  const img = g.getImageData(0, 0, W, H).data;
  const pts = [];
  let minX = W, maxX = 0, minY = H, maxY = 0;
  for (let y = 0; y < H; y += 2) {
    for (let x = 0; x < W; x += 2) {
      if (img[(y * W + x) * 4 + 3] > 140) {
        pts.push(x, y);
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
  }
  const out = new Float32Array(count * 4);
  const rnd = mulberry(seed);
  const n = pts.length / 2;
  if (!n) return { data: out, aspect: 1 };
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const scale = width / Math.max(1, maxX - minX);
  for (let i = 0; i < count; i++) {
    const k = Math.floor(rnd() * n) * 2;
    out[i * 4 + 0] = (pts[k] - cx + (rnd() - 0.5) * 1.6) * scale;
    out[i * 4 + 1] = -(pts[k + 1] - cy + (rnd() - 0.5) * 1.6) * scale;
    out[i * 4 + 2] = (rnd() - 0.5) * 0.3;
    // fish arrive from left to right, like the word being written
    out[i * 4 + 3] = Math.min(1, Math.max(0, (pts[k] - minX) / Math.max(1, maxX - minX) * 0.8 + rnd() * 0.2));
  }
  return { data: out, height: (maxY - minY) * scale, width };
}
