// Shared uniforms and TSL helpers: the deep-sea lighting model, caustics and material factories.
import * as THREE from 'three/webgpu';
import {
  uniform, uniformArray, Fn, vec2, vec3, float, dot, max, normalize, exp, smoothstep,
  mx_worley_noise_vec2, positionWorld, normalWorld, cameraPosition, length, floor, mix, clamp, color,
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
export const caustics = Fn(([xz, t]) => {
  const a = mx_worley_noise_vec2(vec3(xz.mul(0.34), t.mul(0.42)));
  const b = mx_worley_noise_vec2(vec3(xz.mul(0.53).add(vec2(17.3, 9.1)), t.mul(0.31).add(4.0)));
  const ea = float(1).sub(smoothstep(0.0, 0.11, a.y.sub(a.x)));
  const eb = float(1).sub(smoothstep(0.0, 0.13, b.y.sub(b.x)));
  return ea.mul(eb).mul(1.8).add(ea.add(eb).mul(0.16));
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
