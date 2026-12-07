// TSL materials for the Night Shift Block.
// Everything here is node-based so the same code compiles to WGSL (WebGPU) and GLSL (WebGL2 fallback).

import * as THREE from 'three/webgpu';
import {
  Fn, float, vec2, vec3, vec4, color, uniform, uv, time, texture,
  sin, cos, abs, fract, floor, mix, smoothstep, step, clamp, max, min, dot, length, normalize, pow, exp,
  positionWorld, normalWorld, cameraPosition, screenUV, mx_noise_float, select,
} from 'three/tsl';

// ---------------------------------------------------------------- global uniforms

export const U = {
  dawn: uniform(0),            // 0 = 02:00 rain noir · 1 = 05:40 first light
  rain: uniform(1),            // rain intensity (drives wetness / ripples)
  on: {                        // light groups, animated by the intro "lights on" sequence
    street: uniform(0),
    cafe: uniform(0),
    shop: uniform(0),
    arcade: uniform(0),
    studio: uniform(0),
    billboard: uniform(0),
    city: uniform(0),
  },
  billboardTint: uniform(new THREE.Color(0xff5d5d)),
};

// ---------------------------------------------------------------- small helpers

export const hash11 = (x) => fract(sin(x.mul(12.9898)).mul(43758.5453));
export const hash21 = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453123));

// Neon flicker: mostly steady, with rare short dips. Deterministic per seed.
export const flicker = (seed, rate = 13) => {
  const s = typeof seed === 'number' ? float(seed) : seed;
  const t = floor(time.mul(rate).add(s.mul(7.31)));
  const n = hash11(t.add(s.mul(3.17)));
  return select(n.lessThan(0.035), float(0.3), float(1.0));
};

// Shared between the street shader and the rain collision map: where puddles are.
export const puddleMask = Fn(([p]) => {
  const n = mx_noise_float(vec3(p.x.mul(0.21), 1.7, p.y.mul(0.21))).mul(0.65)
    .add(mx_noise_float(vec3(p.x.mul(0.63), 4.3, p.y.mul(0.63))).mul(0.3));
  const e1 = length(p.sub(vec2(8.4, 7.2)).mul(vec2(0.9, 1.35))).add(n.mul(0.9));
  const e2 = length(p.sub(vec2(-2.6, 7.7)).mul(vec2(0.62, 1.5))).add(n.mul(0.9));
  const e3 = length(p.sub(vec2(8.9, -3.8)).mul(vec2(1.5, 0.8))).add(n.mul(0.8));
  const e4 = length(p.sub(vec2(-4.0, -9.9)).mul(vec2(0.7, 1.6))).add(n.mul(0.7));
  const hero = max(max(smoothstep(1.8, 1.25, e1), smoothstep(1.75, 1.2, e2)), max(smoothstep(1.25, 0.85, e3), smoothstep(1.2, 0.8, e4)));
  const scattered = smoothstep(0.33, 0.43, n);
  return clamp(max(hero, scattered), 0.0, 1.0);
});

// Procedural rain ripples on standing water: returns a 2D normal offset.
export const rippleOffset = Fn(([p, t]) => {
  const sum = vec2(0.0).toVar();
  const layers = [
    { s: 2.3, sp: 1.25, o: 0.0 },
    { s: 3.4, sp: 0.95, o: 17.0 },
  ];
  for (const L of layers) {
    const q = p.mul(L.s);
    const cell = floor(q);
    const f = fract(q).sub(0.5);
    const h = hash21(cell.add(L.o));
    const h2 = hash21(cell.add(L.o + 5.37));
    const ph = fract(t.mul(L.sp).add(h));
    const c = vec2(h.sub(0.5), h2.sub(0.5)).mul(0.45);
    const d = f.sub(c);
    const r = length(d);
    const rad = ph.mul(0.48);
    const band = smoothstep(0.09, 0.0, abs(r.sub(rad)));
    const ring = sin(r.sub(rad).mul(46.0)).mul(band).mul(ph.oneMinus());
    sum.addAssign(d.div(r.add(0.0001)).mul(ring));
  }
  return sum;
});

// ---------------------------------------------------------------- background (studio void / dawn sky)

export function backgroundNode() {
  const c = screenUV.sub(vec2(0.5, 0.42));
  const r = length(c.mul(vec2(1.0, 1.25)));
  const night = mix(color(0x16203a), color(0x04060b), smoothstep(0.05, 0.85, r));
  const sky = mix(color(0xf4b48e), color(0x2a2f63), smoothstep(0.75, 0.05, screenUV.y));
  const dawn = mix(sky, sky.mul(0.55), smoothstep(0.2, 0.95, r));
  return mix(night, dawn, U.dawn);
}

// ---------------------------------------------------------------- street (wet asphalt + planar reflection)

export function streetMaterial(reflection) {
  const m = new THREE.MeshStandardNodeMaterial();
  const p = positionWorld.xz;
  const puddle = puddleMask(p);
  const grain = mx_noise_float(vec3(p.x.mul(5.0), 0.0, p.y.mul(5.0))).mul(0.5).add(0.5);
  const patch = mx_noise_float(vec3(p.x.mul(0.45), 9.0, p.y.mul(0.45))).mul(0.5).add(0.5);

  // road paint: zebra crossings + centre dashes
  const zebraFront = step(3.5, p.x).mul(step(p.x, 5.7)).mul(step(4.9, p.y)).mul(step(p.y, 10.6))
    .mul(step(0.5, fract(p.y.mul(1.0))));
  const zebraEast = step(0.6, p.y).mul(step(p.y, 2.9)).mul(step(6.8, p.x)).mul(step(p.x, 10.7))
    .mul(step(0.5, fract(p.x.mul(1.0))));
  const dashFront = step(abs(p.y.sub(7.7)), 0.07).mul(step(0.45, fract(p.x.mul(0.4)))).mul(step(p.x, 3.0));
  const dashEast = step(abs(p.x.sub(8.7)), 0.07).mul(step(0.45, fract(p.y.mul(0.4)))).mul(step(p.y, -0.4));
  const stopLine = step(abs(p.x.sub(3.0)), 0.12).mul(step(4.6, p.y)).mul(step(p.y, 7.5));
  const paint = clamp(zebraFront.add(zebraEast).add(dashFront).add(dashEast).add(stopLine), 0, 1)
    .mul(smoothstep(0.2, 0.65, grain.add(0.25)));

  // manhole
  const mh = length(p.sub(vec2(-5.4, 7.6)));
  const manhole = smoothstep(0.62, 0.58, mh);
  const manholeRing = smoothstep(0.05, 0.0, abs(mh.sub(0.6)));

  const asphalt = mix(color(0x15171d), color(0x22252d), grain.mul(0.6).add(patch.mul(0.4)));
  const base = mix(asphalt, color(0x101114), puddle.mul(0.7));
  const withPaint = mix(base, color(0xb9b3a6), paint.mul(puddle.oneMinus().mul(0.55).add(0.3)));
  const withManhole = mix(withPaint, color(0x1b1c20), manhole).sub(manholeRing.mul(0.05));
  m.colorNode = withManhole;

  const wet = mix(0.5, 1.0, U.rain).mul(mix(1.0, 0.65, U.dawn));
  m.roughnessNode = mix(mix(0.62, 0.3, wet), 0.05, puddle).add(paint.mul(0.12));
  m.metalnessNode = float(0.0);

  if (reflection) {
    const ripples = rippleOffset(p, time).mul(U.rain);
    const streak = vec2(mx_noise_float(vec3(p.x.mul(2.0), 3.0, p.y.mul(9.0))).mul(0.006), 0.0);
    reflection.uvNode = reflection.uvNode.add(ripples.mul(mix(0.004, 0.022, puddle))).add(streak.mul(puddle.oneMinus()));
    const toCam = normalize(cameraPosition.sub(positionWorld));
    const fres = pow(float(1.0).sub(clamp(toCam.y, 0.0, 1.0)), 2.2).mul(0.75).add(0.25);
    const strength = mix(0.36, 1.1, puddle).mul(wet).mul(fres);
    m.emissiveNode = reflection.rgb.mul(strength);
  }
  return m;
}

// ---------------------------------------------------------------- sidewalk (concrete tiles, damp)

export function sidewalkMaterial() {
  const m = new THREE.MeshStandardNodeMaterial();
  const p = positionWorld.xz;
  const f = fract(p.mul(0.85));
  const seam = smoothstep(0.035, 0.0, min(min(f.x, f.y), min(f.x.oneMinus(), f.y.oneMinus())));
  const tile = hash21(floor(p.mul(0.85)));
  const n = mx_noise_float(vec3(p.x.mul(3.0), 2.0, p.y.mul(3.0))).mul(0.5).add(0.5);
  const base = mix(color(0x2c3038), color(0x3a3e47), tile.mul(0.5).add(n.mul(0.5)));
  m.colorNode = base.mul(seam.mul(0.45).oneMinus());
  m.roughnessNode = mix(0.38, 0.7, n).add(seam.mul(0.2)).mul(mix(1.0, 1.25, U.dawn));
  m.metalnessNode = float(0.0);
  return m;
}

// ---------------------------------------------------------------- facades (world-space window grid)

// Windows on upper floors: spacing along the wall, 3.2 units per floor, starting at y = 3.35.
export function facadeMaterial({ wall = 0x2a2f3a, brick = false, seed: seedN = 0, lit: litN = 0.55, spacing: spacingN = 1.55 } = {}) {
  const m = new THREE.MeshStandardNodeMaterial();
  const seed = uniform(seedN);
  const lit = uniform(litN);
  const spacing = uniform(spacingN);
  const wallU = uniform(new THREE.Color(wall));
  const n = normalWorld;
  const alongX = abs(n.x).lessThan(0.5);
  const along = select(alongX, positionWorld.x, positionWorld.z);
  const y = positionWorld.y.sub(3.35);
  const cellX = floor(along.div(spacing));
  const cellY = floor(y.div(3.2));
  const fx = fract(along.div(spacing));
  const fy = fract(y.div(3.2));
  const face = select(alongX, select(n.z.greaterThan(0.0), float(1.0), float(2.0)), select(n.x.greaterThan(0.0), float(3.0), float(4.0)));
  const id = vec2(cellX.add(face.mul(31.0)).add(seed), cellY.add(seed.mul(0.37)));
  const h1 = hash21(id);
  const h2 = hash21(id.add(7.7));
  const h3 = hash21(id.add(3.1));
  const winX = smoothstep(0.2, 0.22, fx).mul(smoothstep(0.8, 0.78, fx));
  const winY = smoothstep(0.24, 0.26, fy).mul(smoothstep(0.78, 0.76, fy));
  const win = winX.mul(winY).mul(step(0.0, y));
  const frame = smoothstep(0.17, 0.2, fx).mul(smoothstep(0.83, 0.8, fx)).mul(smoothstep(0.21, 0.24, fy)).mul(smoothstep(0.81, 0.78, fy)).sub(win);

  let wallCol;
  if (brick) {
    const by = positionWorld.y.mul(4.2);
    const row = floor(by);
    const bx = along.mul(2.1).add(row.mul(0.5));
    const mortar = max(smoothstep(0.1, 0.0, fract(by)), smoothstep(0.06, 0.0, fract(bx)));
    const tone = hash21(vec2(floor(bx), row));
    wallCol = mix(mix(wallU, wallU.mul(1.25), tone), color(0x17171a), mortar.mul(0.7));
  } else {
    const nn = mx_noise_float(positionWorld.mul(1.3)).mul(0.5).add(0.5);
    wallCol = mix(wallU.mul(0.85), wallU.mul(1.1), nn);
  }

  // inside the window: a lit room seen through glass — ceiling glow, curtains, a silhouette, a mullion cross
  const wx = clamp(fx.sub(0.2).div(0.6), 0.0, 1.0);
  const wy = clamp(fy.sub(0.25).div(0.53), 0.0, 1.0);
  const mullion = max(smoothstep(0.035, 0.0, abs(wx.sub(0.5))), smoothstep(0.03, 0.0, abs(wy.sub(0.64))));
  const curtains = smoothstep(0.24, 0.17, wx).add(smoothstep(0.76, 0.83, wx)).mul(step(0.45, h3));
  const lamp = smoothstep(0.2, 0.0, length(vec2(wx.sub(mix(0.25, 0.75, h1)), wy.sub(0.3)).mul(vec2(1.0, 1.6))));
  const sofa = smoothstep(0.31, 0.27, wy).mul(smoothstep(0.15, 0.22, wx)).mul(smoothstep(0.85, 0.78, wx)).mul(step(0.55, h2));
  const room = mix(0.3, 1.0, smoothstep(0.2, 1.0, wy)).add(lamp.mul(0.9));

  const isLit = step(lit.oneMinus(), h1);
  const warm = mix(color(0xffa95a), color(0xffd29a), h2);
  const cool = color(0x8fa9d8);
  const tvBlue = color(0x6c8cff).mul(sin(time.mul(7.0).add(h3.mul(20.0))).mul(0.25).add(0.75));
  const tint = select(h3.lessThan(0.12), tvBlue, select(h2.lessThan(0.22), cool, warm));
  const level = mix(0.28, 0.85, h2);
  const glow = win.mul(isLit).mul(room).mul(curtains.mul(0.55).oneMinus()).mul(sofa.mul(0.85).oneMinus()).mul(mullion.oneMinus())
    .mul(level).mul(U.on.city).mul(mix(1.0, 0.35, U.dawn));

  const darkGlass = mix(color(0x0a0c12), color(0x1b2436), wy.mul(0.7));
  m.colorNode = mix(mix(wallCol, darkGlass, win), color(0x5a5e66), frame.add(mullion.mul(win)).clamp(0.0, 1.0).mul(0.8));
  m.roughnessNode = mix(mix(0.88, 0.1, win), 0.5, frame);
  m.metalnessNode = float(0.0);
  m.emissiveNode = tint.mul(glow);
  return m;
}

// ---------------------------------------------------------------- simple lit / emissive helpers

export function std(hex, rough = 0.7, metal = 0.0, extra = {}) {
  const m = new THREE.MeshStandardNodeMaterial({ color: hex, roughness: rough, metalness: metal, ...extra });
  return m;
}

// Unlit glow that follows a light group (lamps, bulbs, LEDs).
export function glow(hex, intensity, group, extra = {}) {
  const m = new THREE.MeshBasicNodeMaterial(extra);
  const base = uniform(new THREE.Color(hex));
  const on = group ?? float(1.0);
  m.colorNode = base.mul(float(0.06).add(on.mul(uniform(intensity))));
  return m;
}

// Interior walls: lit by a warm wash, brighter near the ceiling (fakes the room light falloff).
export function interiorMaterial(hex, group, warmth = 0x2a1a10) {
  const m = new THREE.MeshStandardNodeMaterial({ color: hex, roughness: 0.85, side: THREE.BackSide });
  const lift = smoothstep(0.0, 3.0, positionWorld.y.sub(0.15).mod(3.2)).mul(0.6).add(0.4);
  m.emissiveNode = uniform(new THREE.Color(warmth)).mul(lift).mul(group).mul(5.0);
  return m;
}

// ---------------------------------------------------------------- neon sign (canvas glyphs, additive)

export function neonMaterial(tex, hex, intensity, group, seed = 0) {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const t = texture(tex, uv());
  const core = t.r;     // tube core
  const halo = t.g;     // baked soft halo
  const tint = uniform(new THREE.Color(hex));
  const k = uniform(intensity);
  const on = group.mul(flicker(uniform(seed))).mul(mix(1.0, 0.45, U.dawn));
  const tube = tint.mul(core.mul(0.05)); // unlit glass tube
  const lit = tint.mul(core.mul(k).add(halo.mul(k.mul(0.18)))).mul(on);
  m.colorNode = vec4(tube.add(lit), 1.0);
  return m;
}

// ---------------------------------------------------------------- CRT screen (TSL)

// Cover-fits a 16:9 image onto a screen of the given aspect, then adds barrel distortion, RGB triads,
// scanlines, a rolling bar, static and a hover / tune response. Unlit and HDR so the bloom catches it.
export function screenMaterial({ map, aspect, group, hover, tune, curvature = 0.16, scan = 240, brightness = 1.35, imageAspect = 16 / 9, overlay = null }) {
  const m = new THREE.MeshBasicNodeMaterial();
  const fit = uniform(new THREE.Vector2(aspect > imageAspect ? 1.0 : aspect / imageAspect, aspect > imageAspect ? imageAspect / aspect : 1.0));
  const curv = uniform(curvature);
  const scanU = uniform(scan);
  const bright = uniform(brightness);

  const st = uv();
  const c = st.sub(0.5);
  const r2 = dot(c, c);
  const bc = c.mul(float(1.0).add(r2.mul(curv)));
  const suv = bc.add(0.5);
  const inside = smoothstep(0.0, 0.012, suv.x).mul(smoothstep(1.0, 0.988, suv.x))
    .mul(smoothstep(0.0, 0.012, suv.y)).mul(smoothstep(1.0, 0.988, suv.y));

  // slow drift so the picture feels broadcast, not printed
  const drift = vec2(sin(time.mul(0.11)).mul(0.018), cos(time.mul(0.09)).mul(0.012));
  const img = suv.sub(0.5).mul(fit).mul(0.94).add(0.5).add(drift);
  const ca = bc.mul(float(0.0035).add(tune.mul(0.02)));
  const rgb = vec3(texture(map, img.add(ca)).r, texture(map, img).g, texture(map, img.sub(ca)).b);

  const lines = sin(suv.y.mul(scanU.mul(Math.PI))).mul(0.5).add(0.5);
  const scanMul = mix(1.0, lines, 0.32);
  const triad = fract(suv.x.mul(scanU.mul(1.4)));
  const mask = vec3(
    smoothstep(0.0, 0.33, triad).mul(smoothstep(0.66, 0.33, triad)),
    smoothstep(0.33, 0.66, triad).mul(smoothstep(1.0, 0.66, triad)),
    max(smoothstep(0.66, 1.0, triad), smoothstep(0.33, 0.0, triad)),
  ).mul(0.35).add(0.75);
  const bar = exp(fract(suv.y.sub(time.mul(0.13))).sub(0.5).mul(5.0).pow(2.0).negate()).mul(0.12);
  const grain = hash21(floor(suv.mul(vec2(220.0, 160.0))).add(floor(time.mul(24.0)).mul(1.7)));
  const staticAmt = clamp(tune.add(float(0.05).mul(hover.oneMinus())), 0.0, 1.0);
  const vign = smoothstep(0.85, 0.2, length(c.mul(1.25)));

  let pic = mix(rgb, vec3(grain), staticAmt.mul(0.85));
  if (overlay) {
    const o = texture(overlay, suv);
    pic = mix(pic, o.rgb, o.a);
  }
  const power = group.mul(bright.add(hover.mul(0.9)));
  const out = pic.mul(scanMul).mul(mask).add(bar).mul(vign).mul(power).mul(inside);
  const glass = vec3(0.012, 0.014, 0.02); // off-state glass
  m.colorNode = vec4(out.add(glass), 1.0);
  return m;
}

// ---------------------------------------------------------------- rooftop billboard: procedural "ads"

// Two image slots (current / next) + a canvas overlay with the copy. A uniform drives a glitch wipe.
export function billboardMaterial({ mapA, mapB, overlayA, overlayB, mix: mixU, accentA, accentB, accent2A, accent2B, hover, group }) {
  const m = new THREE.MeshBasicNodeMaterial();
  const st = uv();
  const t = mixU; // 0 → A, 1 → B
  // glitch: horizontal bands displaced while transitioning
  const glitchAmt = smoothstep(0.0, 0.5, t).mul(smoothstep(1.0, 0.5, t));
  const band = floor(st.y.mul(26.0));
  const off = hash21(vec2(band, floor(time.mul(30.0)))).sub(0.5).mul(glitchAmt).mul(0.18);
  const gst = vec2(st.x.add(off), st.y);
  // wipe position with a soft noisy edge
  const wipe = smoothstep(t.mul(1.3).sub(0.15), t.mul(1.3).sub(0.05), gst.x.add(hash21(vec2(band, 3.0)).mul(0.1)));
  const useB = wipe.oneMinus();

  const ken = (phase) => {
    const k = fract(time.mul(0.035).add(phase));
    return gst.sub(0.5).mul(float(0.92).sub(k.mul(0.06))).add(0.5).add(vec2(k.mul(0.03), 0.0));
  };
  // mapA/mapB/overlayA/overlayB are TextureNodes: .sample() clones keep a reference to the base node,
  // so swapping base.value later swaps the picture without rebuilding the shader.
  const imgA = mapA.sample(ken(0.0)).rgb;
  const imgB = mapB.sample(ken(0.5)).rgb;

  const grade = (img, acc, acc2) => {
    const l = dot(img, vec3(0.299, 0.587, 0.114));
    const duo = mix(acc2.mul(0.35), acc.mul(1.2), smoothstep(0.05, 0.85, l));
    return mix(img, duo, 0.38);
  };
  let pic = mix(grade(imgA, accentA, accent2A), grade(imgB, accentB, accent2B), useB);

  // diagonal stripe panel on the left third (the "ad" layout)
  const accent = mix(accentA, accentB, useB);
  const diag = fract(gst.x.mul(9.0).add(gst.y.mul(5.0)).sub(time.mul(0.25)));
  const stripes = step(0.5, diag).mul(0.18);
  const panel = smoothstep(0.43, 0.42, gst.x);
  pic = mix(pic, mix(color(0x07090f), accent.mul(0.55), stripes), panel.mul(0.82));

  // sweeping light bar
  const sweep = exp(fract(time.mul(0.18)).sub(gst.x).mul(10.0).pow(2.0).negate()).mul(0.25);

  // copy overlay (canvas), cut over with the same wipe
  const oA = overlayA.sample(gst);
  const oB = overlayB.sample(gst);
  const o = mix(oA, oB, useB);
  pic = mix(pic, o.rgb, o.a);

  // LED pixel grid + scanlines
  const px = fract(st.mul(vec2(320.0, 180.0)));
  const led = smoothstep(0.0, 0.18, px.x).mul(smoothstep(1.0, 0.82, px.x)).mul(0.25).add(0.75);
  const scan = sin(st.y.mul(180.0 * Math.PI)).mul(0.08).add(0.92);
  const rgbSplit = glitchAmt.mul(0.6);
  const glitchBand = step(0.62, hash21(vec2(band, floor(time.mul(18.0)))));
  const noise = hash21(floor(st.mul(vec2(320.0, 180.0))).add(time.mul(9.0))).mul(glitchAmt).mul(glitchBand).mul(0.28);
  const power = group.mul(float(1.45).add(hover.mul(0.7)));
  const out = pic.add(sweep).add(noise).mul(led).mul(scan).mul(power);
  m.colorNode = vec4(out.add(accent.mul(rgbSplit.mul(0.3))), 1.0);
  return m;
}

// ---------------------------------------------------------------- volumetric light cone

export function coneMaterial(hex, strength, group) {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const v = uv().y; // 1 at apex (top), 0 at the base
  const toCam = normalize(cameraPosition.sub(positionWorld));
  const facing = abs(dot(normalWorld, toCam));
  const core = pow(facing, 2.2);
  const dust = mx_noise_float(positionWorld.mul(vec3(2.0, 0.6, 2.0)).add(vec3(0.0, time.mul(-0.6), 0.0))).mul(0.25).add(0.85);
  const fade = smoothstep(0.0, 0.55, v).mul(smoothstep(1.0, 0.9, v).mul(0.6).add(0.4));
  m.colorNode = vec4(color(hex).mul(core.mul(fade).mul(dust).mul(strength).mul(group).mul(mix(1.0, 0.25, U.dawn))), 1.0);
  return m;
}

// ---------------------------------------------------------------- shop glass with rain running down it

export function glassMaterial(tint = 0x9fb6d6, opacity = 0.16) {
  const m = new THREE.MeshStandardNodeMaterial({ color: tint, roughness: 0.06, metalness: 0.0, transparent: true, opacity, depthWrite: false });
  const p = vec2(select(abs(normalWorld.x).lessThan(0.5), positionWorld.x, positionWorld.z), positionWorld.y);
  // static beads
  const q = p.mul(vec2(9.0, 7.0));
  const cell = floor(q);
  const f = fract(q).sub(0.5);
  const h = hash21(cell);
  const bead = smoothstep(0.16, 0.05, length(f.sub(vec2(h.sub(0.5).mul(0.6), hash21(cell.add(3.3)).sub(0.5).mul(0.6))))).mul(step(0.55, h));
  // sliding drops with a trail
  const colX = floor(p.x.mul(6.0));
  const speed = hash21(vec2(colX, 1.0)).mul(0.25).add(0.12);
  const lane = fract(p.x.mul(6.0)).sub(0.5);
  const yy = fract(p.y.mul(0.5).add(time.mul(speed)).add(hash21(vec2(colX, 9.0))));
  const drop = smoothstep(0.12, 0.04, length(vec2(lane.mul(1.3), yy.sub(0.08).mul(3.2))));
  const trail = smoothstep(0.06, 0.0, abs(lane)).mul(smoothstep(0.08, 0.5, yy)).mul(smoothstep(0.9, 0.5, yy)).mul(0.35);
  const wetness = clamp(bead.add(drop).add(trail), 0.0, 1.0).mul(U.rain).mul(mix(1.0, 0.4, U.dawn));
  m.opacityNode = float(opacity).add(wetness.mul(0.45));
  m.emissiveNode = vec3(0.55, 0.62, 0.78).mul(wetness.mul(0.12));
  return m;
}
