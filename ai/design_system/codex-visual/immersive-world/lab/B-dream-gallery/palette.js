// Two atmospheres of the same dream (R3): bright pastel noon and a candy dusk.
// Every material reads these uniforms, so switching is a 1.6 s cross-fade, no recompiles.
import { Color, Vector3 } from 'three/webgpu';
import { uniform } from 'three/tsl';

export const STYLES = {
  day: {
    label: 'Day', icon: '☀',
    skyTop: '#7a9cff', skyMid: '#c3a4ff', horizon: '#ffc6de', below: '#ffbfca',
    sun: '#fff3df', sunDir: [0.78, 0.52, -0.2], sunI: 3.1, sunDisk: 1.0,
    hemiSky: '#ffe2f2', hemiGround: '#ffd0c0', hemiI: 2.1,
    fog: '#ffd3e6', cloudLit: '#fff3f6', cloudShade: '#d3a9f2', water: '#b4ecf2',
    lantern: 0.15, petalGlow: 0.0, bloom: 0.22, exposure: 1.0, stars: 0.0, rays: 0.34, raysMax: 0.28,
  },
  dusk: {
    label: 'Dusk', icon: '☾',
    skyTop: '#2c2763', skyMid: '#a3539a', horizon: '#ffa47c', below: '#e98495',
    sun: '#ffb27a', sunDir: [-0.62, 0.17, -0.77], sunI: 2.3, sunDisk: 1.6,
    hemiSky: '#8d7ce0', hemiGround: '#ff9c8a', hemiI: 1.05,
    fog: '#f5a0a6', cloudLit: '#ffc0a8', cloudShade: '#7c64c4', water: '#8e8fe0',
    lantern: 1.0, petalGlow: 0.55, bloom: 0.5, exposure: 1.0, stars: 1.0, rays: 0.62, raysMax: 0.5,
  },
};

const COLOR_KEYS = ['skyTop', 'skyMid', 'horizon', 'below', 'sun', 'hemiSky', 'hemiGround', 'fog', 'cloudLit', 'cloudShade', 'water'];
const NUM_KEYS = ['sunI', 'sunDisk', 'hemiI', 'lantern', 'petalGlow', 'bloom', 'exposure', 'stars', 'rays', 'raysMax'];

export const U = {};
for (const k of COLOR_KEYS) U[k] = uniform(new Color());
for (const k of NUM_KEYS) U[k] = uniform(0);
U.sunDir = uniform(new Vector3(0, 1, 0));

const from = {}, to = {};
let k = 1, current = 'day';

function snapshot(dst) {
  for (const key of COLOR_KEYS) (dst[key] ||= new Color()).copy(U[key].value);
  for (const key of NUM_KEYS) dst[key] = U[key].value;
  (dst.sunDir ||= new Vector3()).copy(U.sunDir.value);
}
function load(dst, name) {
  const s = STYLES[name];
  for (const key of COLOR_KEYS) (dst[key] ||= new Color()).set(s[key]);
  for (const key of NUM_KEYS) dst[key] = s[key];
  (dst.sunDir ||= new Vector3()).set(...s.sunDir).normalize();
}

export function setStyle(name, instant = false) {
  current = name;
  snapshot(from);
  load(to, name);
  k = instant ? 1 : 0;
  if (instant) apply(1);
}
export const styleName = () => current;

function apply(t) {
  const e = t * t * (3 - 2 * t);
  for (const key of COLOR_KEYS) U[key].value.copy(from[key]).lerp(to[key], e);
  for (const key of NUM_KEYS) U[key].value = from[key] + (to[key] - from[key]) * e;
  U.sunDir.value.copy(from.sunDir).lerp(to.sunDir, e).normalize();
}

// returns true while a transition is running (lights need syncing)
export function updateStyle(dt) {
  if (k >= 1) return false;
  k = Math.min(1, k + dt / 1.6);
  apply(k);
  return true;
}

load(from, 'day');
setStyle('day', true);
