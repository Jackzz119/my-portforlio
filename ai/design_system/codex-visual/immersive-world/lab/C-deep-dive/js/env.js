// Environment: sky/underwater background, the moonlit surface (Snell's window from below),
// terrain with caustics, rocks, bioluminescent tube worms and slanted light shafts.
import * as THREE from 'three/webgpu';
import {
  Fn, vec2, vec3, vec4, float, uniform, positionWorldDirection, positionLocal, positionGeometry, positionWorld,
  normalize, dot, max, min, mix, smoothstep, pow, sin, cos, sqrt, floor, fract, hash, length, step, reflect,
  refract, cameraPosition, instanceIndex, uv, abs, cross, exp, mx_noise_float, select, clamp, fog, densityFogFactor,
} from 'three/tsl';
import { U, litMaterial, deepLight, darkFade } from './shared.js';
import { heightAt, WORLD, BIOMES } from './config.js';

// ---- waves (shared by GPU surface and CPU buoy) ----
const WAVES = [
  [0.2, 0.86, 0.5, 0.9], [0.13, -0.38, 0.92, 1.25], [0.08, 0.72, -0.69, 1.95], [0.05, -0.96, -0.28, 2.7],
];
export function waveHeight(x, z, t) {
  let h = 0;
  for (const [a, dx, dz, k] of WAVES) h += a * Math.sin((x * dx + z * dz) * k + t * Math.sqrt(9.8 * k));
  return h;
}
const waveNode = (xz, t) => {
  let h = float(0), gx = float(0), gz = float(0);
  for (const [a, dx, dz, k] of WAVES) {
    const ph = xz.x.mul(dx * k).add(xz.y.mul(dz * k)).add(t.mul(Math.sqrt(9.8 * k)));
    h = h.add(sin(ph).mul(a));
    const c = cos(ph).mul(a * k);
    gx = gx.add(c.mul(dx));
    gz = gz.add(c.mul(dz));
  }
  return { h, gx, gz };
};

export function createEnvironment(scene, { quality }) {
  const env = { pick: [] };

  // ---- background: night sky above, deep gradient below ----
  const dir = normalize(positionWorldDirection);
  const md = max(dot(dir, U.moonDir), 0.0);
  const g = dir.mul(260.0);
  const cell = floor(g).add(1000.0);
  const h = hash(cell.x.add(cell.y.mul(157.0)).add(cell.z.mul(311.0)));
  const starsOn = smoothstep(0.35, 0.08, U.skyTop.x.add(U.skyTop.y).add(U.skyTop.z));
  const twinkle = sin(U.time.mul(h.mul(3.0).add(1.0)).add(h.mul(40.0))).mul(0.35).add(0.65);
  const star = step(0.9972, h).mul(smoothstep(0.42, 0.05, length(fract(g).sub(0.5)))).mul(smoothstep(0.0, 0.2, dir.y)).mul(twinkle).mul(starsOn);
  const sky = mix(U.fog, U.skyTop, smoothstep(0.0, 0.55, dir.y)).add(U.skyHorizon.mul(smoothstep(0.25, 0.0, abs(dir.y)).mul(0.35)));
  const moonCol = U.moon.mul(smoothstep(0.99955, 0.99978, md).mul(5.0).add(pow(md, 90.0).mul(0.45)).add(pow(md, 9.0).mul(0.07)));
  const above = sky.add(moonCol).add(vec3(0.85, 0.9, 1.0).mul(star.mul(1.4)));
  const under = mix(U.fog.mul(0.22), U.fog, smoothstep(-0.75, 0.05, dir.y)).add(U.bgTop.mul(smoothstep(0.05, 1.0, dir.y).mul(0.55)));
  scene.backgroundNode = mix(above, under, U.underwater);
  scene.fogNode = fog(U.fog, densityFogFactor(U.fogDensity));

  // ---- water surface: a radial grid that follows the camera ----
  const uOffset = uniform(new THREE.Vector2());
  const wgeo = new THREE.PlaneGeometry(2, 2, quality === 'low' ? 120 : 190, quality === 'low' ? 120 : 190);
  wgeo.rotateX(-Math.PI / 2);
  const wmat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  const lxz = vec2(positionGeometry.x, positionGeometry.z);
  const rr = length(lxz);
  const stretched = lxz.mul(pow(rr, 1.8).mul(520.0).add(rr.mul(30.0)).div(max(rr, 0.0001)));
  const wxz = stretched.add(uOffset);
  const wv = waveNode(wxz, U.time);
  wmat.positionNode = vec3(wxz.x, wv.h.mul(smoothstep(220.0, 60.0, rr.mul(520.0))), wxz.y);
  const fragWaves = waveNode(positionWorld.xz, U.time);
  // fine ripples only in the fragment shader (glitter)
  let rgx = fragWaves.gx, rgz = fragWaves.gz;
  for (const [a, dx, dz, k, w] of [[0.012, 0.6, 0.8, 7.0, 3.1], [0.008, -0.9, 0.3, 11.0, 4.0], [0.005, 0.2, -1.0, 17.0, 5.3]]) {
    const ph = positionWorld.x.mul(dx * k).add(positionWorld.z.mul(dz * k)).add(U.time.mul(w));
    rgx = rgx.add(cos(ph).mul(a * k * dx));
    rgz = rgz.add(cos(ph).mul(a * k * dz));
  }
  const n = normalize(vec3(rgx.negate(), 1.0, rgz.negate()));
  const viewV = normalize(cameraPosition.sub(positionWorld));
  const fres = pow(float(1).sub(max(dot(n, viewV), 0.0)), 5.0).mul(0.92).add(0.05);
  const R = reflect(viewV.negate(), n);
  const skyR = mix(U.fog, U.skyTop, smoothstep(0.0, 0.6, R.y)).add(U.skyHorizon.mul(0.25));
  const rm = max(dot(R, U.moonDir), 0.0);
  const glint = pow(rm, 1400.0).mul(90.0).add(pow(rm, 120.0).mul(1.4)).add(pow(rm, 12.0).mul(0.05));
  const aboveW = mix(U.waterDeep, skyR, fres).add(U.moon.mul(glint));
  // from below: inside Snell's window you see the sky, outside it total internal reflection
  const up = viewV.negate();
  const t = refract(up, n.negate(), 1.33);
  const inside = step(0.001, dot(t, t));
  const tm = max(dot(normalize(t.add(vec3(0, 0.0001, 0))), U.moonDir), 0.0);
  const through = mix(U.waterTint.mul(1.4), U.skyTop.add(U.skyHorizon.mul(0.6)), 0.5).add(U.moon.mul(pow(tm, 30.0).mul(2.5).add(pow(tm, 4.0).mul(0.25))));
  const rim = smoothstep(0.62, 0.66, dot(up, n)).mul(smoothstep(0.74, 0.66, dot(up, n)));
  const belowW = mix(U.fog.mul(0.5).add(U.waterTint.mul(0.15)), through, inside).add(U.moon.mul(rim.mul(0.25)));
  wmat.colorNode = mix(aboveW, belowW, U.underwater);
  const water = new THREE.Mesh(wgeo, wmat);
  water.frustumCulled = false;
  water.renderOrder = 1;
  scene.add(water);

  // ---- terrain ----
  const SIZE = 400, SEG = quality === 'low' ? 150 : 220;
  const tgeo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  tgeo.rotateX(-Math.PI / 2);
  const tp = tgeo.attributes.position;
  for (let i = 0; i < tp.count; i++) tp.setY(i, heightAt(tp.getX(i), tp.getZ(i)));
  tgeo.computeVertexNormals();
  const nz = mx_noise_float(positionWorld.xz.mul(0.07));
  const ripples = sin(positionWorld.x.mul(1.7).add(positionWorld.z.mul(0.6)).add(nz.mul(5.0))).mul(0.5).add(0.5);
  const sand = mix(vec3(0.36, 0.41, 0.44), vec3(0.5, 0.52, 0.5), nz.mul(0.5).add(0.5)).mul(ripples.mul(0.18).add(0.82));
  const terrain = new THREE.Mesh(tgeo, litMaterial(sand));
  scene.add(terrain);
  env.terrain = terrain;

  // ---- rocks ----
  const rockGeo = new THREE.DodecahedronGeometry(1, 1);
  const rpa = rockGeo.attributes.position;
  for (let i = 0; i < rpa.count; i++) {
    const x = rpa.getX(i), y = rpa.getY(i), z = rpa.getZ(i);
    const k = 1 + 0.22 * Math.sin(x * 4.1 + y * 2.3) * Math.cos(z * 3.7 - y);
    rpa.setXYZ(i, x * k, y * k * 0.8, z * k);
  }
  rockGeo.computeVertexNormals();
  const rocks = [];
  const rnd = mulberry(91);
  const nearBiome = (x, z, r) => BIOMES.some((b) => Math.hypot(x - b.x, z - b.z) < r);
  for (let i = 0; rocks.length < 170 && i < 2000; i++) {
    const rim = i < 500;
    const a = rnd() * Math.PI * 2;
    const r = rim ? 19 + rnd() * 14 : 30 + rnd() * 100;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (nearBiome(x, z, 15)) continue;
    const s = rim ? 1.2 + rnd() * 3.4 : 0.6 + rnd() * 2.8;
    rocks.push([x, heightAt(x, z) + s * 0.15, z, s, rnd() * 6.28]);
  }
  const rockMesh = new THREE.InstancedMesh(rockGeo, litMaterial(vec3(0.2, 0.23, 0.26)), rocks.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sv = new THREE.Vector3(), pv = new THREE.Vector3();
  rocks.forEach(([x, y, z, s, r], i) => {
    e.set(rnd() * 0.5, r, rnd() * 0.5); q.setFromEuler(e);
    m4.compose(pv.set(x, y, z), q, sv.set(s, s * (0.6 + rnd() * 0.6), s));
    rockMesh.setMatrixAt(i, m4);
  });
  scene.add(rockMesh);

  // ---- bioluminescent tube worms (sway on the GPU) ----
  const stalk = new THREE.CylinderGeometry(0.03, 0.05, 1, 5, 4).translate(0, 0.5, 0);
  const tip = new THREE.SphereGeometry(0.09, 6, 5).translate(0, 1.02, 0);
  const wormGeo = mergeSimple([stalk, tip]);
  const worms = [];
  const patches = [[0, 0, 16, 140], ...BIOMES.map((b) => [b.x, b.z, 20, 70]), [30, 70, 14, 50], [-80, -60, 14, 50], [90, -10, 14, 40]];
  for (const [cx, cz, rad, n] of patches) {
    for (let k = 0; k < n; k++) {
      const a = rnd() * 6.283, r = Math.sqrt(rnd()) * rad;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (nearBiome(x, z, 7)) continue;
      worms.push([x, heightAt(x, z) - 0.05, z, 0.6 + rnd() * 1.7]);
    }
  }
  const wmat2 = new THREE.MeshBasicNodeMaterial();
  const ph = hash(instanceIndex).mul(6.283);
  const bend = positionGeometry.y.mul(positionGeometry.y);
  wmat2.positionNode = positionLocal.add(vec3(sin(U.time.mul(1.1).add(ph)).mul(0.22), 0, cos(U.time.mul(0.8).add(ph.mul(1.3))).mul(0.22)).mul(bend));
  const hc = hash(instanceIndex.add(77));
  const wc = select(hc.lessThan(0.5), vec3(0.18, 0.95, 0.9), select(hc.lessThan(0.78), vec3(0.95, 0.22, 0.62), vec3(1.0, 0.45, 0.38)));
  const tipK = smoothstep(0.9, 1.02, positionGeometry.y);
  const pulse = sin(U.time.mul(1.6).add(ph.mul(3.0))).mul(0.3).add(0.7);
  const wormLit = deepLight(vec3(0.16, 0.2, 0.22), positionWorld, vec3(0, 1, 0), false);
  wmat2.colorNode = mix(wormLit.add(wc.mul(0.05)), wc.mul(pulse.mul(2.4)).mul(U.bio.mul(0.6).add(0.4)), tipK);
  const wormMesh = new THREE.InstancedMesh(wormGeo, wmat2, worms.length);
  worms.forEach(([x, y, z, s], i) => {
    m4.compose(pv.set(x, y, z), q.identity(), sv.set(1, s, 1));
    wormMesh.setMatrixAt(i, m4);
  });
  wormMesh.frustumCulled = false;
  scene.add(wormMesh);

  // ---- light shafts over the plateau (cylindrical billboards, additive) ----
  const NSH = 20;
  const sgeo = new THREE.PlaneGeometry(1, 1, 1, 10);
  const smat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  smat.fog = false;
  const i0 = instanceIndex;
  const h1 = hash(i0.add(3)), h2 = hash(i0.add(9)), h3 = hash(i0.add(15)), h4 = hash(i0.add(21));
  const base = vec3(h1.sub(0.5).mul(60.0), -0.4, h2.sub(0.5).mul(60.0));
  const len = h3.mul(10.0).add(25.0);
  const s = float(0.5).sub(positionGeometry.y);
  const slant = vec3(U.moonDir.x.negate(), 0, U.moonDir.z.negate()).mul(0.5);
  const along = base.add(vec3(slant.x.mul(s).mul(len), s.mul(len).negate(), slant.z.mul(s).mul(len)));
  const axis = normalize(vec3(slant.x.mul(len), len.negate(), slant.z.mul(len)));
  const toCam = normalize(cameraPosition.sub(along));
  const right = normalize(cross(axis, toCam));
  const width = h4.mul(3.6).add(1.0);
  smat.positionNode = along.add(right.mul(positionGeometry.x.mul(width).mul(s.mul(0.7).add(1.0))));
  const edge = pow(float(1).sub(abs(uv().x.mul(2.0).sub(1.0))), 1.6);
  const sv2 = float(1).sub(uv().y);
  const vert = smoothstep(0.0, 0.06, sv2).mul(pow(float(1).sub(sv2), 1.4));
  const flick = sin(U.time.mul(h1.mul(0.6).add(0.35)).add(h2.mul(30.0))).mul(0.4).add(0.6);
  smat.colorNode = U.shaft.mul(U.shaftK).mul(edge).mul(vert).mul(flick).mul(U.underwater).mul(darkFade(positionWorld)).mul(1.5);
  const shafts = new THREE.Mesh(sgeo, smat);
  shafts.count = NSH;
  shafts.frustumCulled = false;
  shafts.renderOrder = 6;
  scene.add(shafts);

  env.update = (camera) => {
    uOffset.value.set(Math.round(camera.position.x / 4) * 4, Math.round(camera.position.z / 4) * 4);
  };
  env.stats = { rocks: rocks.length, worms: worms.length, shafts: NSH };
  return env;
}

export function mulberry(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let r = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

// Minimal merge for non-indexed/indexed geometries with position + normal (+uv dropped).
export function mergeSimple(geos) {
  const parts = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  let count = 0;
  for (const g of parts) count += g.attributes.position.count;
  const P = new Float32Array(count * 3), Nn = new Float32Array(count * 3);
  let o = 0;
  for (const g of parts) {
    if (!g.attributes.normal) g.computeVertexNormals();
    P.set(g.attributes.position.array, o * 3);
    Nn.set(g.attributes.normal.array, o * 3);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(Nn, 3));
  return out;
}
