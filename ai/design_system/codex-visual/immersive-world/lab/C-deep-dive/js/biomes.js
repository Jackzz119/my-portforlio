// The six biomes — one per project — built procedurally, plus their wake logic.
// Each biome sleeps dimly until the player comes close; then it lights up and its
// school of fish swims over to spell the project's title.
import * as THREE from 'three/webgpu';
import {
  uniform, uniformArray, color, vec2, vec3, float, uv, sin, cos, fract, smoothstep, step, length, mix, abs, max, min, hash, instanceIndex,
  positionLocal, positionGeometry, positionWorld, normalWorld, cameraPosition, normalize, dot, pow, mx_noise_float,
  instancedBufferAttribute, texture, cross, floor, select, clamp, exp,
} from 'three/tsl';
import { U, litMaterial, glowMaterial, deepLight, darkFade } from './shared.js';
import { BIOMES, heightAt } from './config.js';
import { mulberry, mergeSimple } from './env.js';

const C = (hex) => new THREE.Color(hex);
const v3c = (hex) => color(hex); // NB: vec3(new Color()) would read .x/.y/.z and come out black

function place(mesh, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) {
  mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz);
  if (typeof s === 'number') mesh.scale.setScalar(s); else mesh.scale.set(...s);
  return mesh;
}

function instanced(geo, mat, list) {
  const m = new THREE.InstancedMesh(geo, mat, list.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  list.forEach(([x, y, z, rx, ry, rz, sx, sy, sz], i) => {
    m4.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s.set(sx, sy ?? sx, sz ?? sx));
    m.setMatrixAt(i, m4);
  });
  m.frustumCulled = false;
  return m;
}

// glowing parts that twinkle per instance (polyps, status lights)
function twinkleMaterial(colA, colB, wake, { split = 0.5, rate = 1.4, base = 0.5, gain = 2.8, blinkB = false } = {}) {
  const m = new THREE.MeshBasicNodeMaterial();
  const h = hash(instanceIndex.add(311));
  const isB = step(split, h);
  const col = mix(v3c(colA), v3c(colB), isB);
  const tw = sin(U.time.mul(rate).add(h.mul(40.0))).mul(0.35).add(0.65);
  const blink = blinkB ? mix(float(1), step(0.45, fract(U.time.mul(0.9).add(h.mul(7.0)))), isB) : float(1);
  m.colorNode = col.mul(tw).mul(blink).mul(float(base).add(wake.mul(gain))).mul(U.bio.mul(0.6).add(0.4));
  return m;
}

// ---------------------------------------------------------------- Sugar Spire
function buildSugar(b, wake, rnd) {
  const g = new THREE.Group();
  const a1 = b.project.accent, a2 = b.project.accent2;
  const cocoa = litMaterial(vec3(0.42, 0.25, 0.2));
  const cream = litMaterial(vec3(0.62, 0.48, 0.42));
  let y = 0;
  const polyps = [], branches = [];
  const tiers = 7;
  for (let k = 0; k < tiers; k++) {
    const r = 5.4 * (1 - k / tiers) + 1.0, h = 2.4 - k * 0.13;
    const ox = Math.sin(k * 0.9) * 0.45, oz = Math.cos(k * 0.9) * 0.45;
    g.add(place(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.84, r, h, 30), k % 2 ? cream : cocoa), ox, y + h / 2, oz, 0, k * 0.4));
    g.add(place(new THREE.Mesh(new THREE.TorusGeometry(r * 0.86, 0.13, 6, 44), glowMaterial(k % 2 ? a2 : a1, wake, { base: 0.3, gain: 1.5 })), ox, y + h, oz, Math.PI / 2));
    for (let n = 0; n < 34; n++) {
      const a = rnd() * 6.283, yy = y + rnd() * h;
      const rr = r * (0.84 + (1 - (yy - y) / h) * 0.16);
      polyps.push([ox + Math.cos(a) * rr, yy, oz + Math.sin(a) * rr, 0, 0, 0, 0.12 + rnd() * 0.14]);
    }
    for (let n = 0; n < 6; n++) {
      const a = rnd() * 6.283;
      branches.push([ox + Math.cos(a) * r * 0.9, y + h * 0.6, oz + Math.sin(a) * r * 0.9, Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9, 0.9 + rnd() * 0.6, 1.4 + rnd() * 1.4, 0.9 + rnd() * 0.6]);
    }
    y += h;
  }
  g.add(instanced(new THREE.IcosahedronGeometry(1, 1), twinkleMaterial(a1, a2, wake, { split: 0.45, base: 0.6, gain: 3.0 }), polyps));
  const capsule = new THREE.CapsuleGeometry(0.22, 1.6, 3, 8).translate(0, 0.9, 0);
  const bm = new THREE.MeshBasicNodeMaterial();
  const tipK = smoothstep(0.6, 1.8, positionGeometry.y);
  bm.colorNode = mix(deepLight(vec3(0.5, 0.3, 0.34), positionWorld, normalWorld, false), v3c(a2).mul(float(0.35).add(wake.mul(1.5))).mul(U.bio.mul(0.6).add(0.4)), tipK);
  g.add(instanced(capsule, bm, branches));
  // spiral icing ribbon with pulses travelling up
  const helix = [];
  for (let i = 0; i <= 160; i++) {
    const u = i / 160, a = u * Math.PI * 2 * 3.2, r = 6.6 * (1 - u) + 1.7;
    helix.push(new THREE.Vector3(Math.cos(a) * r, 0.6 + u * (y + 1.2), Math.sin(a) * r));
  }
  const rib = new THREE.MeshBasicNodeMaterial();
  const pulse = smoothstep(0.8, 1.0, fract(uv().x.mul(5.0).sub(U.time.mul(0.22))));
  rib.colorNode = v3c(a1).mul(float(0.3).add(wake.mul(1.6)).add(pulse.mul(wake.mul(4.0).add(0.6)))).mul(U.bio.mul(0.6).add(0.4));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helix), 320, 0.13, 6), rib));
  const crown = new THREE.Mesh(new THREE.OctahedronGeometry(1.3, 0), glowMaterial('#ffe0b8', wake, { base: 0.9, gain: 4.5 }));
  crown.position.y = y + 2.0;
  g.add(crown);
  return { group: g, top: y + 3, radius: 7.5, update: (t) => { crown.rotation.y = t * 0.6; crown.position.y = y + 2 + Math.sin(t * 1.3) * 0.3; } };
}

// ---------------------------------------------------------------- Night Shift Monsters
function buildShop(b, wake) {
  const g = new THREE.Group();
  const a1 = b.project.accent, a2 = b.project.accent2;
  const wall = litMaterial(vec3(0.3, 0.37, 0.4));
  g.add(place(new THREE.Mesh(new THREE.BoxGeometry(8, 4.6, 6), wall), 0, 2.0, 0));
  const roof = new THREE.CylinderGeometry(3.7, 3.7, 8.8, 3).rotateZ(Math.PI / 2).rotateX(Math.PI / 2);
  g.add(place(new THREE.Mesh(roof, litMaterial(vec3(0.3, 0.2, 0.2))), 0, 5.6, 0, Math.PI / 2, 0, 0, [1, 0.62, 0.95]));
  g.add(place(new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.4, 0.9), wall), 2.4, 6.6, -1.2));
  // window: a warm shop interior with two monsters who'd rather not work
  const W = 4.8, H = 2.5, asp = W / H;
  const wm = new THREE.MeshBasicNodeMaterial();
  const q = vec2(uv().x.mul(asp), uv().y);
  const interior = mix(v3c('#ff8a3d'), v3c(a1), smoothstep(0.0, 0.9, uv().y)).mul(1.4);
  const shelf = step(0.9, fract(uv().y.mul(3.3))).mul(step(0.4, uv().y)).mul(0.6);
  const jars = step(0.6, fract(q.x.mul(5.0))).mul(step(0.52, uv().y)).mul(step(fract(uv().y.mul(3.3)), 0.35)).mul(0.25);
  const bodyA = smoothstep(0.26, 0.24, length(q.sub(vec2(0.66, 0.2)).mul(vec2(1.0, 1.25))));
  const bodyB = smoothstep(0.3, 0.28, length(q.sub(vec2(1.36, 0.26)).mul(vec2(1.25, 0.95))));
  const hornB = smoothstep(0.06, 0.05, length(q.sub(vec2(1.29, 0.58)))).add(smoothstep(0.06, 0.05, length(q.sub(vec2(1.45, 0.58)))));
  const counter = step(uv().y, 0.13);
  const blinkA = step(0.06, fract(U.time.mul(0.21).add(0.3)));
  const blinkB = step(0.05, fract(U.time.mul(0.17).add(0.71)));
  const eyes = smoothstep(0.042, 0.03, length(q.sub(vec2(0.59, 0.29)))).add(smoothstep(0.042, 0.03, length(q.sub(vec2(0.73, 0.29))))).mul(blinkA)
    .add(smoothstep(0.075, 0.06, length(q.sub(vec2(1.37, 0.37)))).mul(blinkB));
  const frame = step(0.97, fract(uv().x.mul(3.0)).max(fract(uv().x.mul(-3.0).add(1.0)))).max(step(abs(uv().y.sub(0.55)), 0.012));
  const sil = max(max(bodyA, bodyB), max(hornB, counter)).max(frame);
  const lit = interior.add(shelf).sub(jars);
  wm.colorNode = mix(lit, v3c('#120a10'), sil).add(v3c('#fff3b0').mul(eyes.mul(3.0))).mul(float(0.45).add(wake.mul(1.6))).mul(U.bio.mul(0.5).add(0.5));
  g.add(place(new THREE.Mesh(new THREE.PlaneGeometry(W, H), wm), 0.6, 2.0, 3.01));
  g.add(place(new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.4), glowMaterial('#c9772e', wake, { base: 0.18, gain: 0.8 })), -3.0, 1.2, 3.01));
  // neon sign drawn on a canvas
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128;
  const cx = cv.getContext('2d');
  cx.fillStyle = '#05080c'; cx.fillRect(0, 0, 512, 128);
  cx.font = '700 66px "JetBrains Mono", Consolas, monospace'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  cx.shadowColor = '#9cd2ff'; cx.shadowBlur = 18; cx.fillStyle = '#cfe8ff';
  cx.fillText('NIGHT SHIFT', 256, 66);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sm = new THREE.MeshBasicNodeMaterial();
  sm.colorNode = texture(tex).rgb.mul(v3c(a2).mul(0.6).add(0.5)).mul(float(0.5).add(wake.mul(2.6))).mul(U.bio.mul(0.6).add(0.4));
  g.add(place(new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.95, 0.2), wall), 0.6, 3.95, 3.05));
  g.add(place(new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.85), sm), 0.6, 3.95, 3.16));
  // street lamp
  g.add(place(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 4.8, 6), litMaterial(vec3(0.2, 0.22, 0.24))), 5.0, 2.4, 4.2));
  g.add(place(new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 10), glowMaterial(a2, wake, { base: 1.2, gain: 3.5 })), 5.0, 4.95, 4.2));
  return { group: g, top: 7.5, radius: 6.5, chimney: new THREE.Vector3(2.4, 7.9, -1.2), faceHub: true, update: () => {} };
}

// ---------------------------------------------------------------- Real-time Game Platform (whale machine)
function buildWhale(b, wake, rnd) {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const a1 = b.project.accent, a2 = b.project.accent2;
  const L = 32;
  const prof = (u) => 4.4 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(u, 0.72) * 1.0)), 0.75) + 0.25;
  const metal = litMaterial(vec3(0.26, 0.3, 0.33));
  const ribs = 15, ticks = [];
  for (let k = 0; k < ribs; k++) {
    const u = 0.06 + (k / (ribs - 1)) * 0.88, x = (u - 0.5) * L, r = prof(u);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.16, 6, 40), metal);
    body.add(place(ring, x, 0, 0, 0, Math.PI / 2, 0, [1, 0.86, 1]));
    for (let n = 0; n < 22; n++) {
      const a = (n / 22) * Math.PI * 2;
      ticks.push([x, Math.sin(a) * r * 0.86, Math.cos(a) * r, a, 0, 0, 0.12, 0.42, 0.12]);
    }
  }
  const spine = [], keel = [], trace = [];
  for (let i = 0; i <= 40; i++) {
    const u = i / 40, x = (u - 0.5) * L;
    spine.push(new THREE.Vector3(x, prof(Math.max(0.02, u)) * 0.86, 0));
    keel.push(new THREE.Vector3(x, -prof(Math.max(0.02, u)) * 0.8, 0));
  }
  for (let i = 0; i <= 120; i++) {
    const u = 0.1 + (i / 120) * 0.8, x = (u - 0.5) * L;
    trace.push(new THREE.Vector3(x, Math.sin(u * 40) * 0.5 * Math.sin(u * 3.14), prof(u) + 0.5));
  }
  body.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spine), 80, 0.38, 8), metal));
  body.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(keel), 80, 0.26, 8), metal));
  // armour plates over the back
  for (let k = 0; k < 6; k++) {
    const u = 0.3 + k * 0.08, r = prof(u) + 0.15;
    const plate = new THREE.CylinderGeometry(r, r, 2.0, 20, 1, true, -1.1, 2.2).rotateZ(Math.PI / 2);
    body.add(place(new THREE.Mesh(plate, litMaterial(vec3(0.2, 0.22, 0.25), { side: THREE.DoubleSide })), (u - 0.5) * L, 0, 0, 0, 0, 0, [1, 0.86, 1]));
  }
  const tm = new THREE.MeshBasicNodeMaterial();
  const h = hash(instanceIndex.add(5));
  const isGreen = step(0.7, h);
  const sig = smoothstep(0.75, 1.0, sin(positionLocal.x.mul(0.45).sub(U.time.mul(3.2))));
  tm.colorNode = mix(v3c(a1), v3c(a2), isGreen).mul(float(0.35).add(wake.mul(1.8)).add(sig.mul(wake.mul(3.5).add(0.5)))).mul(U.bio.mul(0.6).add(0.4));
  body.add(instanced(new THREE.BoxGeometry(1, 1, 1), tm, ticks));
  const trm = new THREE.MeshBasicNodeMaterial();
  trm.colorNode = v3c(a1).mul(smoothstep(0.55, 1.0, fract(uv().x.mul(6.0).sub(U.time.mul(0.5)))).mul(wake.mul(4.0).add(0.6)).add(0.12)).mul(U.bio.mul(0.6).add(0.4));
  body.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(trace), 300, 0.07, 5), trm));
  const trace2 = trace.map((p) => new THREE.Vector3(p.x, p.y, -p.z));
  body.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(trace2), 300, 0.07, 5), trm));
  for (const sz of [1, -1]) {
    body.add(place(new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.12, 8, 28), glowMaterial(a1, wake, { base: 1.0, gain: 3.0 })), L * 0.36, 0.6, sz * (prof(0.86) + 0.05), 0, 0, 0));
    body.add(place(new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), glowMaterial('#ffd2c8', wake, { base: 1.4, gain: 4.0 })), L * 0.36, 0.6, sz * (prof(0.86) - 0.1)));
    const fin = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.18, 2.2), metal);
    body.add(place(fin, L * 0.16, -1.8, sz * 4.4, sz * 0.5, 0.35 * sz, -0.3));
  }
  const fluke = new THREE.Group();
  fluke.position.set(-L * 0.5, 0, 0);
  fluke.add(place(new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.2, 7.5), metal), -1.6, 0, 0, 0, 0, 0));
  body.add(fluke);
  return {
    group: g, top: 6, radius: 18, colliders: [[-8, 0, 0, 4.5], [0, 0, 0, 5], [8, 0, 0, 4.5], [14, 0, 0, 3]],
    update: (t) => {
      body.position.y = Math.sin(t * 0.32) * 0.7;
      body.rotation.y = Math.sin(t * 0.06) * 0.22;
      body.rotation.z = Math.sin(t * 0.21) * 0.03;
      fluke.rotation.z = Math.sin(t * 0.9) * 0.28;
    },
  };
}

// ---------------------------------------------------------------- Game Operations Platform (console reef)
function buildConsole(b, wake, rnd) {
  const g = new THREE.Group();
  const a1 = b.project.accent, a2 = b.project.accent2;
  const blocks = [], lights = [];
  for (let ix = -3; ix <= 3; ix++) {
    for (let iz = -3; iz <= 3; iz++) {
      if (rnd() < 0.28 || (ix === 0 && iz === 2)) continue;
      const d = Math.hypot(ix, iz);
      const h = 1.2 + Math.floor(rnd() * 4) * 1.4 + Math.max(0, 3 - d) * 1.6;
      const x = ix * 2.5 + (rnd() - 0.5) * 0.3, z = iz * 2.5 + (rnd() - 0.5) * 0.3;
      blocks.push([x, h / 2 - 0.2, z, 0, (rnd() - 0.5) * 0.08, 0, 2.15, h, 2.15]);
      const rows = Math.floor(h / 0.7);
      for (const [fx, fz, ry] of [[0, 1.09, 0], [1.09, 0, Math.PI / 2]]) {
        for (let r = 0; r < rows; r++) {
          const nL = 2 + Math.floor(rnd() * 4);
          for (let c = 0; c < nL; c++) lights.push([x + fx + (fz ? (c - nL / 2) * 0.32 : 0), 0.4 + r * 0.7, z + fz + (fx ? (c - nL / 2) * 0.32 : 0), 0, ry, 0, 0.2, 0.08, 0.04]);
        }
      }
    }
  }
  g.add(instanced(new THREE.BoxGeometry(1, 1, 1), litMaterial(vec3(0.17, 0.22, 0.25)), blocks));
  g.add(instanced(new THREE.BoxGeometry(1, 1, 1), twinkleMaterial(a1, a2, wake, { split: 0.9, rate: 2.2, base: 0.7, gain: 3.2, blinkB: true }), lights));
  // the monolith dashboard
  g.add(place(new THREE.Mesh(new THREE.BoxGeometry(2.8, 10, 1.4), litMaterial(vec3(0.12, 0.15, 0.17))), 0, 5, 5.6));
  const pm = new THREE.MeshBasicNodeMaterial();
  const cellUV = vec2(uv().x.mul(6.0), uv().y.mul(22.0));
  const cid = floor(cellUV);
  const bar = sin(U.time.mul(hash(cid.x.add(3.0)).mul(1.5).add(0.4)).add(cid.x)).mul(0.35).add(0.55);
  const on = step(uv().y, bar).mul(step(0.18, fract(cellUV.x))).mul(step(0.25, fract(cellUV.y)));
  const scan = smoothstep(0.02, 0.0, abs(fract(U.time.mul(0.15)).sub(uv().y)));
  pm.colorNode = v3c(a1).mul(on.mul(1.6).add(scan.mul(2.0)).add(0.04)).mul(float(0.4).add(wake.mul(1.8))).mul(U.bio.mul(0.6).add(0.4));
  g.add(place(new THREE.Mesh(new THREE.PlaneGeometry(2.3, 8.6), pm), 0, 5.2, 6.31));
  // cables with data pulses
  const cm = new THREE.MeshBasicNodeMaterial();
  cm.colorNode = v3c(a1).mul(smoothstep(0.8, 1.0, fract(uv().x.mul(4.0).sub(U.time.mul(0.7)))).mul(wake.mul(3.0).add(0.4)).add(0.06)).mul(U.bio.mul(0.6).add(0.4));
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2, r = 6 + rnd() * 3;
    const end = new THREE.Vector3(Math.cos(a) * r, 0.2, Math.sin(a) * r);
    const mid = new THREE.Vector3(Math.cos(a) * r * 0.5, -0.1, 5.6 * 0.5 + Math.sin(a) * r * 0.5);
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.6, 5.0), mid, end]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.09, 5), cm));
  }
  return { group: g, top: 11, radius: 9, faceHub: true, update: () => {} };
}

// ---------------------------------------------------------------- Quantum Orbital (electron-cloud jellyfish)
function gammaSample(rnd, k, theta) {
  let s = 0;
  for (let i = 0; i < k; i++) s -= Math.log(1 - rnd());
  return s * theta;
}
function buildOrbital(b, wake, rnd) {
  const g = new THREE.Group();
  const spin = new THREE.Group();
  g.add(spin);
  const a1 = b.project.accent, a2 = b.project.accent2;
  // hydrogen 3d_z2: radial r^6 e^(-2r/3) is Gamma(7, 1.5); angular (3cos^2 - 1)^2 by rejection
  const NP = 36000;
  const arr = new Float32Array(NP * 4);
  for (let i = 0; i < NP; i++) {
    const r = gammaSample(rnd, 7, 1.5) * 0.62;
    let u;
    do { u = rnd() * 2 - 1; } while (rnd() * 4 > (3 * u * u - 1) ** 2);
    const phi = rnd() * Math.PI * 2, st = Math.sqrt(1 - u * u);
    arr.set([r * st * Math.cos(phi), r * u, r * st * Math.sin(phi), (3 * u * u - 1 > 0 ? 1 : -1) * (0.3 + rnd() * 0.7)], i * 4);
  }
  const aP = instancedBufferAttribute(new THREE.InstancedBufferAttribute(arr, 4));
  const cm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  cm.fog = false;
  // the parent group never rotates, so world camera axes work as local billboard axes;
  // the slow spin is applied here instead
  const sz = float(0.085).add(abs(aP.w).mul(0.06));
  const breathe = sin(U.time.mul(0.9).add(aP.y.mul(0.6))).mul(0.06).add(1.0);
  const ang = U.time.mul(0.12);
  const ca = cos(ang), sa = sin(ang);
  const rp = vec3(aP.x.mul(ca).sub(aP.z.mul(sa)), aP.y, aP.x.mul(sa).add(aP.z.mul(ca))).mul(breathe);
  cm.positionNode = rp.add(U.camRight.mul(positionGeometry.x.mul(sz))).add(U.camUp.mul(positionGeometry.y.mul(sz)));
  const pos = step(0.0, aP.w);
  const tw = sin(U.time.mul(2.0).add(abs(aP.w).mul(60.0))).mul(0.3).add(0.7);
  const q = uv().sub(0.5).mul(2.0);
  cm.colorNode = mix(v3c(a2), v3c(a1), pos).mul(tw).mul(float(0.25).add(wake.mul(1.2))).mul(max(float(1).sub(dot(q, q)), 0.0).pow(1.5)).mul(darkFade(positionWorld)).mul(U.bio.mul(0.6).add(0.4));
  const cloud = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), cm);
  cloud.count = NP;
  cloud.frustumCulled = false;
  cloud.renderOrder = 4;
  g.add(cloud);
  // translucent bell
  const bell = new THREE.SphereGeometry(7.2, 40, 18, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const belm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  belm.fog = false;
  const fres = pow(float(1).sub(abs(dot(normalize(normalWorld), normalize(cameraPosition.sub(positionWorld))))), 2.5);
  const bands = sin(positionGeometry.y.mul(4.0).sub(U.time.mul(1.4))).mul(0.25).add(0.75);
  belm.colorNode = v3c(a1).mul(fres.mul(bands).mul(float(0.35).add(wake.mul(1.1)))).mul(darkFade(positionWorld));
  g.add(place(new THREE.Mesh(bell, belm), 0, 2.5, 0, 0, 0, 0, [1, 0.62, 1]));
  // tentacles
  const tmat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  tmat.fog = false;
  const ty = positionGeometry.y;
  tmat.positionNode = positionLocal.add(vec3(sin(U.time.mul(0.8).add(ty.mul(0.35))).mul(ty.mul(-0.06)), 0, cos(U.time.mul(0.6).add(ty.mul(0.3))).mul(ty.mul(-0.05))));
  const beads = smoothstep(0.7, 1.0, sin(ty.mul(5.0).add(U.time.mul(2.0))));
  tmat.colorNode = v3c(a1).mul(smoothstep(-16.0, 0.0, ty)).mul(beads.mul(1.2).add(0.35)).mul(float(0.35).add(wake.mul(1.6))).mul(darkFade(positionWorld));
  for (let k = 0; k < 22; k++) {
    const a = (k / 22) * Math.PI * 2 + rnd() * 0.2, r = 2.5 + rnd() * 3.8, len = 9 + rnd() * 8;
    const pts = [];
    for (let i = 0; i <= 10; i++) pts.push(new THREE.Vector3(Math.cos(a) * r * (1 - i * 0.03), -i * len / 10, Math.sin(a) * r * (1 - i * 0.03)));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.045, 4), tmat));
  }
  g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 2), glowMaterial('#ffb0a0', wake, { base: 1.5, gain: 5.0 })));
  return { group: g, top: 6, radius: 8, update: (t) => { spin.rotation.y = t * 0.12; g.position.y = g.userData.baseY + Math.sin(t * 0.4) * 0.8; } };
}

// ---------------------------------------------------------------- Double Shot Lab (hydrothermal vents)
function buildLab(b, wake, rnd) {
  const g = new THREE.Group();
  const a1 = b.project.accent, a2 = b.project.accent2;
  const vm = new THREE.MeshBasicNodeMaterial();
  const crackN = mx_noise_float(positionLocal.mul(vec3(1.4, 0.5, 1.4)).add(vec3(0, U.time.mul(0.25), 0)));
  const crack = smoothstep(0.07, 0.0, abs(crackN));
  const lava = mix(v3c(a2), v3c(a1), smoothstep(-0.5, 0.5, mx_noise_float(positionLocal.mul(0.3))));
  vm.colorNode = deepLight(vec3(0.16, 0.14, 0.15), positionWorld, normalWorld, false).add(lava.mul(crack).mul(float(0.5).add(wake.mul(2.8))).mul(U.bio.mul(0.6).add(0.4)));
  const vents = [[0, 0, 10], [4.2, -3.2, 6.5], [-3.6, 2.4, 7.5], [2.2, 4.6, 4.8]];
  const mouths = [];
  for (const [x, z, h] of vents) {
    const geo = new THREE.CylinderGeometry(0.85, 1.9, h, 12, 10);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i), py = p.getY(i), pz = p.getZ(i);
      const k = 1 + 0.18 * Math.sin(py * 2.1 + px * 3) + 0.12 * Math.cos(pz * 4 + py);
      p.setXYZ(i, px * k, py, pz * k);
    }
    geo.computeVertexNormals();
    g.add(place(new THREE.Mesh(geo, vm), x, h / 2 - 0.3, z));
    g.add(place(new THREE.Mesh(new THREE.SphereGeometry(0.75, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), glowMaterial(a1, wake, { base: 1.2, gain: 4.0 })), x, h - 0.35, z));
    mouths.push(new THREE.Vector3(x, h, z));
  }
  // heat plumes
  const plm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  plm.fog = false;
  const shimmer = mx_noise_float(vec3(positionGeometry.x.mul(1.5), positionGeometry.y.mul(0.5).sub(U.time.mul(1.2)), positionGeometry.z.mul(1.5))).mul(0.5).add(0.5);
  plm.colorNode = v3c(a2).mul(shimmer.mul(smoothstep(6.0, -6.0, positionGeometry.y))).mul(float(0.025).add(wake.mul(0.09))).mul(darkFade(positionWorld));
  for (const m of mouths) g.add(place(new THREE.Mesh(new THREE.CylinderGeometry(3.2, 0.6, 12, 16, 6, true), plm), m.x, m.y + 6, m.z));
  // the lab: a big flask of glowing liquid and two espresso cups
  const flaskPts = [[0, 0], [1.9, 0.05], [2.1, 0.6], [2.0, 1.6], [1.3, 2.6], [0.55, 3.1], [0.5, 4.4], [0.62, 4.6]].map(([x, y]) => new THREE.Vector2(x, y));
  const glass = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  glass.fog = false;
  const gf = pow(float(1).sub(abs(dot(normalize(normalWorld), normalize(cameraPosition.sub(positionWorld))))), 3.0);
  glass.colorNode = vec3(0.6, 0.85, 1.0).mul(gf.mul(0.8).add(0.03)).mul(darkFade(positionWorld));
  const fx = -5.2, fz = -3.6, fy = 0.2;
  g.add(place(new THREE.Mesh(new THREE.LatheGeometry(flaskPts, 28), glass), fx, fy, fz));
  const liquidPts = [[0, 0.06], [1.85, 0.1], [2.0, 0.6], [1.92, 1.45], [0, 1.45]].map(([x, y]) => new THREE.Vector2(x, y));
  const lq = new THREE.MeshBasicNodeMaterial();
  const bub = smoothstep(0.55, 0.8, mx_noise_float(vec3(positionLocal.x.mul(3.0), positionLocal.y.mul(3.0).sub(U.time.mul(1.5)), positionLocal.z.mul(3.0))));
  lq.colorNode = v3c(a2).mul(float(0.6).add(wake.mul(2.8)).add(bub.mul(1.5))).mul(U.bio.mul(0.6).add(0.4));
  g.add(place(new THREE.Mesh(new THREE.LatheGeometry(liquidPts, 28), lq), fx, fy, fz));
  const tube = new THREE.CatmullRomCurve3([new THREE.Vector3(fx, 4.7, fz), new THREE.Vector3(fx + 2.5, 7.5, fz + 1.5), new THREE.Vector3(-1.0, 8.5, 0.6), new THREE.Vector3(-0.6, 9.3, 0)]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(tube, 40, 0.16, 6), glass));
  const cupPts = [[0, 0], [0.42, 0.02], [0.52, 0.2], [0.6, 0.62], [0.64, 0.7], [0.58, 0.7], [0.53, 0.25], [0, 0.22]].map(([x, y]) => new THREE.Vector2(x, y));
  const porcelain = litMaterial(vec3(0.85, 0.82, 0.78));
  const cups = [];
  g.add(place(new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.7, 2.2), litMaterial(vec3(0.18, 0.16, 0.16))), 4.6, 0.25, 1.8, 0, 0.3, 0));
  for (const [cx, cz] of [[4.0, 1.7], [5.3, 2.2]]) {
    g.add(place(new THREE.Mesh(new THREE.LatheGeometry(cupPts, 20), porcelain), cx, 0.6, cz, 0, 0, 0, 1.1));
    g.add(place(new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 6, 14, Math.PI), porcelain), cx + 0.7, 1.0, cz, 0, 0, -Math.PI / 2, 1.1));
    g.add(place(new THREE.Mesh(new THREE.CircleGeometry(0.56, 18), glowMaterial('#7a3a1c', wake, { base: 0.6, gain: 1.4 })), cx, 1.27, cz, -Math.PI / 2, 0, 0, 1.0));
    cups.push(new THREE.Vector3(cx, 1.4, cz));
  }
  return { group: g, top: 11, radius: 7, vents: mouths, cups, update: () => {} };
}

const BUILDERS = {
  'sugar-spire': buildSugar,
  'night-shift-monsters': buildShop,
  'realtime-game-platform': buildWhale,
  'operator-portal': buildConsole,
  'orbital-visualizer': buildOrbital,
  'double-shot-lab': buildLab,
};

export const WAKE_R = 26; // metres: inside this a biome wakes and its school starts spelling
export const OPEN_R = 32; // inside this (and awake) the card can be opened

export function createBiomes(scene, projects) {
  const rnd = mulberry(2026);
  const list = BIOMES.map((cfg, idx) => {
    const project = projects.find((p) => p.slug === cfg.slug);
    const wake = uniform(0);
    const b = { ...cfg, project, idx };
    const built = BUILDERS[cfg.slug](b, wake, rnd);
    const floorY = heightAt(cfg.x, cfg.z);
    const base = new THREE.Vector3(cfg.x, floorY + (cfg.lift || 0), cfg.z);
    built.group.position.copy(base);
    built.group.userData.baseY = base.y;
    const toHub = Math.atan2(-cfg.x, -cfg.z);
    if (built.faceHub) built.group.rotation.y = toHub;
    else if (cfg.slug === 'realtime-game-platform') built.group.rotation.y = toHub + Math.PI / 2;
    scene.add(built.group);
    const center = base.clone().add(new THREE.Vector3(0, Math.min(built.top * 0.45, 6), 0));
    const textAnchor = base.clone().add(new THREE.Vector3(0, cfg.textY, 0));
    // move the title a little toward the hub so the reef never hides it
    const hubDir = new THREE.Vector3(-cfg.x, 0, -cfg.z).normalize();
    textAnchor.addScaledVector(hubDir, 5);
    const approach = textAnchor.clone().addScaledVector(hubDir, 16).add(new THREE.Vector3(0, -1.2, 0));
    const color = new THREE.Color(project.accent);
    return {
      ...b, ...built, wake, wakeV: 0, formation: 0, awake: false, discovered: false,
      base, center, textAnchor, approach, hubDir, color,
      textRight: new THREE.Vector3(1, 0, 0), textUp: new THREE.Vector3(0, 1, 0),
      lightPos: center.clone().add(new THREE.Vector3(0, built.top * 0.35, 0)),
      collide: (built.colliders || [[0, 0, 0, built.radius]]).map(([x, y, z, r]) => ({ local: new THREE.Vector3(x, y, z), r })),
    };
  });

  // ---- beacons: a faint pillar of rising light over every biome, readable from the plateau ----
  const bPos = uniformArray(list.map((b) => new THREE.Vector4(b.base.x, b.base.y - 1, b.base.z, 0.8)), 'vec4');
  const bCol = uniformArray(list.map((b) => new THREE.Vector4(b.color.r, b.color.g, b.color.b, 1)), 'vec4');
  const bm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  bm.fog = false;
  const BP = bPos.element(instanceIndex);
  const BC = bCol.element(instanceIndex);
  const basePt = vec3(BP.x, BP.y.add(positionGeometry.y.add(0.5).mul(52.0)), BP.z);
  const toCam = normalize(cameraPosition.sub(basePt));
  const bRight = normalize(cross(vec3(0, 1, 0), toCam));
  bm.positionNode = basePt.add(bRight.mul(positionGeometry.x.mul(float(3.4).add(positionGeometry.y.add(0.5).mul(3.0)))));
  const bu = uv();
  const bEdge = pow(float(1).sub(abs(bu.x.mul(2.0).sub(1.0))), 2.4);
  const bV = smoothstep(0.0, 0.06, bu.y).mul(pow(float(1).sub(bu.y), 1.3));
  const rise = smoothstep(0.2, 1.0, fract(bu.y.mul(3.0).sub(U.time.mul(0.22)).add(hash(instanceIndex)))).mul(0.35).add(0.65);
  const bd = length(basePt.sub(cameraPosition));
  const bFade = exp(bd.mul(U.fogDensity).mul(0.42).pow(2.0).negate());
  bm.colorNode = BC.xyz.mul(bEdge).mul(bV).mul(rise).mul(BP.w).mul(bFade).mul(U.underwater).mul(0.9);
  const beacons = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 14), bm);
  beacons.count = list.length;
  beacons.frustumCulled = false;
  beacons.renderOrder = 6;
  scene.add(beacons);

  const tmp = new THREE.Vector3();
  function update(dt, t, player, camera, { focus = -1 } = {}) {
    for (const b of list) {
      b.update(t);
      const d = player.position.distanceTo(b.textAnchor);
      const dc = player.position.distanceTo(b.center);
      const near = Math.min(d, dc);
      if (!b.awake && (near < WAKE_R || focus === b.idx)) b.awake = true;
      else if (b.awake && near > WAKE_R * 1.3 && focus !== b.idx) b.awake = false;
      const k = 1 - Math.exp(-dt * (b.awake ? 1.6 : 0.8));
      b.wakeV += ((b.awake ? 1 : 0) - b.wakeV) * k;
      b.wake.value = b.wakeV;
      // formation trails the wake a little so the reef lights up first
      b.formation += ((b.awake ? 1 : 0) - b.formation) * (1 - Math.exp(-dt * (b.awake ? 0.9 : 1.4)));
      // title faces the camera, turning slowly like a banner
      tmp.subVectors(camera.position, b.textAnchor).normalize();
      const right = new THREE.Vector3(tmp.z, 0, -tmp.x).normalize();
      const up = new THREE.Vector3().crossVectors(tmp, right).normalize();
      const k2 = 1 - Math.exp(-dt * 1.5);
      b.textRight.lerp(right, k2).normalize();
      b.textUp.lerp(up, k2).normalize();
      b.near = near;
      const beam = b.awake ? 0.15 : b.discovered ? 0.6 : 1.6;
      bPos.array[b.idx].w += (beam - bPos.array[b.idx].w) * (1 - Math.exp(-dt * 2));
      U.biomeLight.array[b.idx].set(b.lightPos.x, b.lightPos.y, b.lightPos.z, (0.3 + b.wakeV * 1.5));
      U.biomeColor.array[b.idx].set(b.color.r, b.color.g, b.color.b, 1);
    }
  }

  return { list, update };
}
