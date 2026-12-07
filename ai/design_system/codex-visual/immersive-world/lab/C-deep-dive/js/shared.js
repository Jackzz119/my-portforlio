// Shared uniforms and TSL helpers: the deep-sea lighting model, caustics and material factories.
import * as THREE from 'three/webgpu';
import {
  uniform, uniformArray, Fn, vec2, vec3, float, dot, max, normalize, exp, smoothstep,
  positionWorld, normalWorld, cameraPosition, length, floor, mix, clamp, color, texture, sin, cos, min,
} from 'three/tsl';
import { PALETTES } from './config.js';

const v4s = (n) => Array.from({ length: n }, () => new THREE.Vector4());

export const U = {
  time: uniform(0),
  dt: uniform(1 / 60),
  player: uniform(new THREE.Vector3(0, -16, 14)),
  playerVel: uniform(new THREE.Vector3()),
  playerLight: uniform(1.0),
  playerColor: uniform(new THREE.Color('#c8fbff')),
  camVel: uniform(new THREE.Vector3()),
  camRight: uniform(new THREE.Vector3(1, 0, 0)),
  camUp: uniform(new THREE.Vector3(0, 1, 0)),
  pixelAngle: uniform(0.001), // radians per pixel, for sub-pixel sprite fixes
  underwater: uniform(1), // 1 when the camera is below the surface (smoothed)
  fog: uniform(new THREE.Color()),
  fogDensity: uniform(0.03),
  bgTop: uniform(new THREE.Color()),
  bgBottom: uniform(new THREE.Color()),
  ambient: uniform(new THREE.Color()),
  caustic: uniform(new THREE.Color()),
  causticK: uniform(0.7),
  shaft: uniform(new THREE.Color()),
  shaftK: uniform(0.3),
  snow: uniform(new THREE.Color()),
  snowK: uniform(0.1),
  plankton: uniform(new THREE.Color()),
  bio: uniform(1),
  skyTop: uniform(new THREE.Color()),
  skyHorizon: uniform(new THREE.Color()),
  moon: uniform(new THREE.Color()),
  moonDir: uniform(new THREE.Vector3(0, 1, 0)),
  waterDeep: uniform(new THREE.Color()),
  waterTint: uniform(new THREE.Color()),
  // biome lights: xyz position, w intensity (driven by how awake the biome is)
  biomeLight: uniformArray(v4s(6), 'vec4'),
  biomeColor: uniformArray(v4s(6), 'vec4'),
};

// ---- palette (style switch): targets are lerped every frame ----
const target = {};
let fogAboveColor = new THREE.Color(), fogBelowColor = new THREE.Color();
let fogAbove = 0.006, fogBelow = 0.03, exposure = 1;
export const paletteState = { name: 'midnight', exposure: 1 };

export function setPalette(name, instant = false) {
  const p = PALETTES[name];
  paletteState.name = name;
  for (const k of ['bgTop', 'bgBottom', 'ambient', 'caustic', 'shaft', 'snow', 'plankton', 'skyTop', 'skyHorizon', 'moon', 'waterDeep', 'waterTint']) {
    target[k] = new THREE.Color(p[k]);
  }
  target.player = new THREE.Color(p.player);
  target.fogBelow = new THREE.Color(p.fog);
  target.fogAbove = new THREE.Color(p.fogAbove);
  target.causticK = p.causticK; target.shaftK = p.shaftK; target.snowK = p.snowK; target.bio = p.bio;
  target.fogDensity = p.fogDensity; target.fogDensityAbove = p.fogDensityAbove; target.exposure = p.exposure;
  target.moonDir = new THREE.Vector3(...p.moonDir).normalize();
  if (instant) updatePalette(1, 1);
}

export function updatePalette(dt, underwater, k = 1 - Math.exp(-dt * 2.2)) {
  for (const key of ['bgTop', 'bgBottom', 'ambient', 'caustic', 'shaft', 'snow', 'plankton', 'skyTop', 'skyHorizon', 'moon', 'waterDeep', 'waterTint']) {
    U[key].value.lerp(target[key], k);
  }
  U.playerColor.value.lerp(target.player, k);
  fogBelowColor.lerp(target.fogBelow, k);
  fogAboveColor.lerp(target.fogAbove, k);
  for (const key of ['causticK', 'shaftK', 'snowK', 'bio']) U[key].value += (target[key] - U[key].value) * k;
  fogBelow += (target.fogDensity - fogBelow) * k;
  fogAbove += (target.fogDensityAbove - fogAbove) * k;
  exposure += (target.exposure - exposure) * k;
  paletteState.exposure = exposure;
  U.moonDir.value.lerp(target.moonDir, k).normalize();
  // fog follows the camera across the surface
  U.fog.value.copy(fogAboveColor).lerp(fogBelowColor, underwater);
  U.fogDensity.value = fogAbove + (fogBelow - fogAbove) * underwater;
}

// ---- TSL helpers ----
// floor-based modulo, identical on WGSL and GLSL
export const fmod = (x, y) => x.sub(floor(x.div(y)).mul(y));

// Caustics: two drifting Worley layers; their cell edges multiply into the familiar net.
// A tileable caustic net baked once on the CPU (periodic Worley F2-F1 edges, domain-warped),
// then sampled twice per pixel at drifting offsets; min() of the two layers gives the moving net.
function bakeCausticTexture(size = 256, cells = 7, seed = 7) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const pts = new Float32Array(cells * cells * 2);
  for (let i = 0; i < cells * cells; i++) { pts[i * 2] = rnd(); pts[i * 2 + 1] = rnd(); }
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // gentle periodic warp so the cell walls curve
      const wx = 0.22 * Math.sin((y / size) * Math.PI * 2 * 2 + 1.3) + 0.12 * Math.sin((x / size) * Math.PI * 2 * 3);
      const wy = 0.22 * Math.sin((x / size) * Math.PI * 2 * 2 + 0.4) + 0.12 * Math.cos((y / size) * Math.PI * 2 * 3);
      const u = (x / size) * cells + wx, v = (y / size) * cells + wy;
      const ci = Math.floor(u), cj = Math.floor(v);
      let f1 = 9, f2 = 9;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const gi = ci + di, gj = cj + dj;
          const k = (((gj % cells) + cells) % cells) * cells + (((gi % cells) + cells) % cells);
          const dx = gi + pts[k * 2] - u, dy = gj + pts[k * 2 + 1] - v;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
        }
      }
      const e = Math.min(1, Math.max(0, (f2 - f1) / 0.2));
      const line = Math.pow(1 - e * e * (3 - 2 * e), 2.2);
      const o = (y * size + x) * 4;
      data[o] = data[o + 1] = data[o + 2] = Math.round(line * 255);
      data[o + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
const causticTex = bakeCausticTexture();

export const caustics = Fn(([xz, t]) => {
  const w = vec2(sin(xz.y.mul(0.23).add(t.mul(0.55))), cos(xz.x.mul(0.21).add(t.mul(0.47)))).mul(0.018);
  const a = texture(causticTex, xz.mul(0.047).add(vec2(t.mul(0.011), t.mul(0.007))).add(w)).r;
  const b = texture(causticTex, xz.mul(0.061).add(vec2(t.mul(-0.009), t.mul(0.012))).add(0.37).sub(w)).r;
  return min(a, b).mul(2.4).add(a.add(b).mul(0.12));
});

// How much moon/sun light reaches a point: bright on the plateau, fading with depth.
export const causticMask = Fn(([p, n]) => {
  const r = length(p.xz);
  const plateau = smoothstep(46.0, 12.0, r);
  const depth = exp(p.y.mul(0.03));
  const facing = clamp(n.y, 0, 1);
  return plateau.mul(0.75).add(0.25).mul(depth).mul(facing).mul(U.underwater);
});

// Deep-sea lighting for lit surfaces: dim ambient from above, the player's light,
// the six biome glows, and caustics. Everything is done by hand so there are no
// three.js lights to pay for on every material.
export function deepLight(albedo, p, n, withCaustics = true) {
  // pure expression chain (no assignments) so it can be used outside an Fn stack
  const depthK = exp(p.y.mul(0.04)).mul(0.75).add(0.25);
  let light = U.ambient.mul(n.y.mul(0.35).add(0.65)).mul(depthK).mul(0.55);
  const lp = U.player.sub(p);
  const d2 = dot(lp, lp);
  const ndl = max(dot(n, normalize(lp)), 0.0).mul(0.75).add(0.25);
  light = light.add(U.playerColor.mul(U.playerLight).mul(ndl).div(d2.mul(0.07).add(1.0)).mul(0.85));
  for (let k = 0; k < 6; k++) {
    const L = U.biomeLight.element(k);
    const C = U.biomeColor.element(k);
    const v = L.xyz.sub(p);
    const dd = dot(v, v);
    const nl = max(dot(n, normalize(v)), 0.0).mul(0.7).add(0.3);
    light = light.add(C.xyz.mul(L.w).mul(nl).div(dd.mul(0.011).add(1.0)));
  }
  let out = albedo.mul(light);
  if (withCaustics) {
    const c = caustics(p.xz, U.time).mul(causticMask(p, n)).mul(U.causticK);
    out = out.add(U.caustic.mul(c).mul(albedo.add(0.08)));
  }
  return out;
}

// ---- material factories ----
// Lit, fogged surface (rock, sand, hulls).
export function litMaterial(albedo, { caustics: withC = true, side = THREE.FrontSide, flat = false } = {}) {
  const m = new THREE.MeshBasicNodeMaterial({ side });
  const a = albedo.isNode ? albedo : color(albedo);
  m.colorNode = deepLight(a, positionWorld, normalWorld, withC);
  m.flatShading = flat;
  return m;
}

// Emissive bioluminescent part: colour * (base + wake * gain) * global bio level.
export function glowMaterial(tint, wakeU, { base = 0.35, gain = 2.6, additive = false, opacity = 1, side = THREE.FrontSide } = {}) {
  const m = new THREE.MeshBasicNodeMaterial({ side });
  const c = tint.isNode ? tint : color(tint);
  const w = wakeU ? wakeU : float(0);
  m.colorNode = c.mul(float(base).add(w.mul(gain))).mul(U.bio.mul(0.6).add(0.4));
  if (additive) {
    m.transparent = true; m.depthWrite = false; m.blending = THREE.AdditiveBlending; m.opacity = opacity;
  }
  return m;
}

// Distance fade for additive things that should vanish into the dark (not into fog colour).
export const darkFade = Fn(([p]) => {
  const d = length(p.sub(cameraPosition));
  return exp(d.mul(U.fogDensity).pow(2.0).negate());
});

export const mixColor = (a, b, t) => mix(a, b, t);
