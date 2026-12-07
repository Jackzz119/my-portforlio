// The gallery plan: a ring arcade around a mirror pool, one lobby + six halls
// opening outward. Pure math (no three.js) — walkability, stations, paths.
import { projects } from '../shared/content.js';

export const RING = { poolR: 12.5, rimR: 13.4, floorOut: 19.5, walkIn: 14.15, walkOut: 18.95, waterY: -0.32, pathR: 16.6, beamY: 4.7 };
export const HALL = { halfW: 5, wall: 0.6, depth: 11, archHalfW: 3, archH: 5.0, wallH: 7.2 };
export const LOBBY = { halfW: 6, wall: 0.6, depth: 12, archHalfW: 3.2, archH: 5.6, wallH: 7.8 };
export const FRAME = { w: 2.6, h: 3.4, bottom: 0.55, z: 10.9 }; // painting surface, hall-local z
export const EYE = 1.62;

const N = 7;
const STEP = (Math.PI * 2) / N;
const clamp01 = (v) => Math.min(1, Math.max(0, v));

// Hall order follows content.js; odd halls sit up a short flight of stairs.
export const NAMES = ['Lobby', ...projects.map((p) => p.title)];
export const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];

function makeStation(index, project) {
  const angle = index * STEP;
  const s = Math.sin(angle), c = Math.cos(angle);
  const isLobby = !project;
  const elev = !isLobby && index % 2 === 1 ? 0.9 : 0;
  const st = {
    index, angle, project, isLobby, elev,
    slug: project ? project.slug : 'about',
    accent: project ? project.accent : '#ff8a7a',
    accent2: project ? project.accent2 : '#c9a7f5',
    ox: s * RING.floorOut, oz: c * RING.floorOut,
    ux: s, uz: c, tx: c, tz: -s,
    obstacles: isLobby ? [{ x: -4.3, z: 6.4, r: 0.75 }] : [],
    toWorld(lx, lz) { return [this.ox + this.tx * lx + this.ux * lz, this.oz + this.tz * lx + this.uz * lz]; },
    toLocal(x, z) { const dx = x - this.ox, dz = z - this.oz; return [dx * this.tx + dz * this.tz, dx * this.ux + dz * this.uz]; },
    // yaw that looks along a local direction (camera forward = (-sin yaw, -cos yaw))
    yawLocal(dx, dz) { const wx = this.tx * dx + this.ux * dz, wz = this.tz * dx + this.uz * dz; return Math.atan2(-wx, -wz); },
    groundLocal(lx, lz) {
      for (const o of this.obstacles) if ((lx - o.x) ** 2 + (lz - o.z) ** 2 < o.r * o.r) return null;
      const ax = Math.abs(lx);
      const D = isLobby ? LOBBY : HALL;
      if (lz >= -1.1 && lz <= 0.85 && ax <= D.archHalfW - 0.45) return 0; // through the arch
      if (isLobby) return lz > 0.6 && lz <= 11.3 && ax <= 5.35 ? 0 : null;
      if (lz > 0.6 && lz <= 10.25 && ax <= 4.4) return elev > 0 ? elev * clamp01((lz - 0.7) / 1.9) : 0;
      if (lz > 10.25 && lz <= 10.84 && ax <= FRAME.w / 2 - 0.2) return elev; // step into the painting
      return null;
    },
    contains(x, z) { const [lx, lz] = this.toLocal(x, z); return lz > 0.2 && lz < (isLobby ? 12 : 11) && Math.abs(lx) < (isLobby ? 6 : 5); },
  };
  st.center = st.toWorld(0, isLobby ? 6 : 5.6);
  st.door = st.toWorld(0, -2.9);
  st.inner = st.toWorld(0, 3.2);
  // where "go to this hall" lands: a few metres in front of the painting (or the portrait)
  if (isLobby) { st.view = st.toWorld(-0.6, 6.2); st.viewYaw = st.yawLocal(1, 0); }
  else { st.view = st.toWorld(0, 5.3); st.viewYaw = st.yawLocal(0, 1); }
  st.viewY = elev;
  st.viewPitch = isLobby ? 0.05 : 0.09;
  return st;
}

export const stations = [makeStation(0, null), ...projects.map((p, i) => makeStation(i + 1, p))];
export const halls = stations.slice(1);
export const stationBySlug = (slug) => stations.find((s) => s.slug === slug);

export function groundAt(x, z) {
  const r = Math.hypot(x, z);
  let h = r >= RING.walkIn && r <= RING.walkOut ? 0 : null;
  for (const st of stations) {
    const [lx, lz] = st.toLocal(x, z);
    if (lz < -1.5 || lz > 13 || Math.abs(lx) > 7) continue;
    const g = st.groundLocal(lx, lz);
    if (g !== null) h = h === null ? g : Math.max(h, g);
  }
  return h;
}

export function stationAt(x, z) {
  for (const st of stations) if (st.contains(x, z)) return st;
  return null;
}

// Nearest station by angle — used for prev / next while on the ring.
export function nearestStation(x, z) {
  const inside = stationAt(x, z);
  if (inside) return inside;
  const a = Math.atan2(x, z);
  let best = stations[0], bd = Infinity;
  for (const st of stations) {
    const d = Math.abs(Math.atan2(Math.sin(a - st.angle), Math.cos(a - st.angle)));
    if (d < bd) { bd = d; best = st; }
  }
  return best;
}

export function segmentWalkable(ax, az, bx, bz) {
  const len = Math.hypot(bx - ax, bz - az);
  const n = Math.max(1, Math.ceil(len / 0.3));
  let prev = groundAt(ax, az);
  if (prev === null) return false;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const h = groundAt(ax + (bx - ax) * t, az + (bz - az) * t);
    if (h === null || Math.abs(h - prev) > 0.45) return false;
    prev = h;
  }
  return true;
}

// Route along the ring: [hall inner → hall door] → arc on the ring path → [door → inner] → target.
export function planPath(fx, fz, tx, tz) {
  if (segmentWalkable(fx, fz, tx, tz)) return [[tx, tz]];
  const sa = stationAt(fx, fz), sb = stationAt(tx, tz);
  const pts = [];
  if (sa) { pts.push(sa.inner, sa.door); }
  const a0 = sa ? sa.angle : Math.atan2(fx, fz);
  const a1 = sb ? sb.angle : Math.atan2(tx, tz);
  const d = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0));
  const steps = Math.max(1, Math.ceil(Math.abs(d) / 0.18));
  for (let i = 1; i < steps; i++) {
    const a = a0 + (d * i) / steps;
    pts.push([Math.sin(a) * RING.pathR, Math.cos(a) * RING.pathR]);
  }
  if (sb) { pts.push(sb.door, sb.inner); }
  pts.push([tx, tz]);
  // drop leading points that are already behind us (we might be standing on the ring)
  while (pts.length > 1 && segmentWalkable(fx, fz, pts[1][0], pts[1][1]) && !sa) pts.shift();
  return pts;
}

// Distance-based music weights for every station (lobby included), summing to ≤ 1.
export function zoneWeights(x, z, out) {
  let sum = 0;
  for (let i = 0; i < stations.length; i++) {
    const [cx, cz] = stations[i].center;
    const d = Math.hypot(x - cx, z - cz);
    const w = clamp01((15 - d) / 9);
    out[i] = w * w * (3 - 2 * w);
    sum += out[i];
  }
  if (sum > 1) for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}
