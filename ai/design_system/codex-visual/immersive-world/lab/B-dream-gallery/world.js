// The dream: sky, sea of clouds, a floating ring arcade around a mirror pool,
// a lobby and six halls. Static stone is merged per material (few draw calls).
import * as THREE from 'three/webgpu';
import {
  attribute, uniform, vec2, vec3, float, color, uv, time, positionWorld, positionLocal, normalWorld, cameraPosition,
  mix, smoothstep, sin, atan, length, fract, floor, abs, max, pow, dot, normalize, mod, hash, step,
  mx_fractal_noise_float, mx_noise_float, reflector, instanceIndex, select,
} from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RING, HALL, LOBBY, FRAME, stations, ROMAN } from './layout.js';
import { U } from './palette.js';
import * as TX from './textures.js';
import { profile, skills } from '../shared/content.js';

const PI = Math.PI;
const one = float(1);
const sstep = (a, b, x) => (a < b ? smoothstep(a, b, x) : one.sub(smoothstep(b, a, x)));
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export function M(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}
const hex = (h) => new THREE.Color(h);
const pastel = (h, a = 0.55) => '#' + hex(h).lerp(hex('#ffffff'), a).getHexString();

class Batch {
  constructor() { this.geos = []; }
  add(geo, m, col) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(m);
    const n = g.attributes.position.count, c = new THREE.Color(col), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    g.clearGroups();
    this.geos.push(g);
    return this;
  }
  mesh(material) { const m = new THREE.Mesh(mergeGeometries(this.geos, false), material); this.geos = []; return m; }
}

// --- geometry helpers ---------------------------------------------------------
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
// wall in the XY plane (thickness along Z), optional doorway arch from the floor
function doorWall(w, h, t, doorW = 0, doorH = 0) {
  const s = new THREE.Shape();
  if (doorW > 0) {
    const r = doorW / 2;
    s.moveTo(-w / 2, 0); s.lineTo(-r, 0); s.lineTo(-r, doorH - r);
    s.absarc(0, doorH - r, r, PI, 0, true);
    s.lineTo(r, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.lineTo(-w / 2, 0);
  } else { s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.lineTo(-w / 2, 0); }
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 18 });
  g.translate(0, 0, -t / 2);
  return g;
}
// wall with arched windows (holes) at given centres along X
function windowWall(w, h, t, wins, winW, y0, y1) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.lineTo(-w / 2, 0);
  for (const cx of wins) {
    const r = winW / 2, p = new THREE.Path();
    p.moveTo(cx - r, y0); p.lineTo(cx + r, y0); p.lineTo(cx + r, y1 - r);
    p.absarc(cx, y1 - r, r, 0, PI, false); p.lineTo(cx - r, y0);
    s.holes.push(p);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 14 });
  g.translate(0, 0, -t / 2);
  return g;
}
// half-annulus archivolt that trims a doorway arch (centre at the spring line)
function archRing(r, w, t) {
  const s = new THREE.Shape();
  s.absarc(0, 0, r + w, 0, PI, false); s.lineTo(-r, 0); s.absarc(0, 0, r, PI, 0, true); s.lineTo(r + w, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 28 });
  g.translate(0, 0, -t / 2);
  return g;
}
const ringBand = (r0, r1, y0, y1, seg = 128, phi0 = 0, phiLen = PI * 2) =>
  new THREE.LatheGeometry([new THREE.Vector2(r1, y0), new THREE.Vector2(r1, y1), new THREE.Vector2(r0, y1), new THREE.Vector2(r0, y0), new THREE.Vector2(r1, y0)], seg, phi0, phiLen);

// --- materials ------------------------------------------------------------------
function stoneMaterial() {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.88, metalness: 0 });
  const ao = mix(0.78, 1.0, smoothstep(-0.2, 1.3, positionWorld.y));
  m.colorNode = attribute('color', 'vec3').mul(ao);
  // soft pastel bounce: shadows stay coloured instead of going grey (dreams have soft shadows)
  m.emissiveNode = attribute('color', 'vec3').mul(U.hemiGround).mul(0.16);
  return m;
}
function tileMaterial() {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.62, metalness: 0 });
  const p = positionWorld.xz;
  const q = vec2(p.x.add(p.y), p.x.sub(p.y)).mul(0.7071 / 0.95);
  const cell = floor(q);
  const checker = mod(cell.x.add(cell.y), 2.0);
  const f = fract(q);
  const edge = max(abs(f.x.sub(0.5)), abs(f.y.sub(0.5)));
  const grout = smoothstep(0.455, 0.49, edge);
  m.colorNode = attribute('color', 'vec3').mul(mix(1.0, 0.9, checker)).mul(mix(1.0, 0.82, grout));
  return m;
}
function ringFloorMaterial() {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.6, metalness: 0 });
  const p = positionWorld.xz;
  const r = length(p);
  const a = atan(p.x, p.y).add(PI);
  const row = floor(r.div(1.55));
  const seg = floor(a.mul(row.mul(1.55).add(0.8)).div(1.7));
  const checker = mod(row.add(seg), 2.0);
  const fr = fract(r.div(1.55)), fs = fract(a.mul(row.mul(1.55).add(0.8)).div(1.7));
  const grout = max(sstep(0.05, 0.0, fr), sstep(0.95, 1.0, fr)).max(max(sstep(0.04, 0.0, fs), sstep(0.96, 1.0, fs)));
  const inlay = sstep(0.35, 0.0, abs(r.sub(16.45))).mul(0.6);
  const base = mix(color('#fff0df'), color('#ffc9c0'), checker);
  m.colorNode = mix(base, color('#ff9f9a'), inlay).mul(mix(1.0, 0.84, grout));
  return m;
}

// --- the world ------------------------------------------------------------------
export async function buildWorld({ scene, quality }) {
  const pickables = [], floors = [], occluders = [], animated = [], frames = [];
  const stone = new Batch(), tiles = new Batch(), glow = new Batch();
  const stoneMat = stoneMaterial();
  const glowMat = new THREE.MeshBasicNodeMaterial();
  glowMat.colorNode = attribute('color', 'vec3').mul(mix(1.0, 3.2, U.lantern));

  // sky dome (follows the camera)
  const skyMat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false });
  skyMat.fog = false;
  {
    const dir = normalize(positionWorld.sub(cameraPosition));
    const y = dir.y;
    let c = mix(U.horizon, U.skyMid, smoothstep(0.0, 0.3, y));
    c = mix(c, U.skyTop, smoothstep(0.24, 0.9, y));
    c = mix(c, U.below, sstep(0.0, -0.28, y));
    const sd = max(dot(dir, U.sunDir), 0.0);
    c = c.add(U.sun.mul(pow(sd, 1400.0).mul(U.sunDisk).mul(7.0).add(pow(sd, 48.0).mul(0.35)).add(pow(sd, 6.0).mul(0.14))));
    const n = mx_fractal_noise_float(vec3(dir.x.mul(2.4), dir.y.mul(10.0), dir.z.mul(2.4)).add(vec3(time.mul(0.006), 0, 0)), 3);
    const streak = smoothstep(0.05, 0.6, n).mul(sstep(0.45, 0.05, y)).mul(smoothstep(-0.04, 0.06, y));
    c = mix(c, U.cloudLit, streak.mul(0.6));
    const cell = floor(dir.mul(260.0)).add(300.0);
    const star = step(0.9972, hash(cell.x.add(cell.y.mul(601.0)).add(cell.z.mul(361201.0)))).mul(U.stars).mul(smoothstep(0.12, 0.6, y));
    skyMat.colorNode = c.add(star);
  }
  const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 48, 24), skyMat);
  sky.renderOrder = -10; sky.frustumCulled = false;
  scene.add(sky);

  // fog: distance haze + mist that thickens toward the cloud sea
  const { fog, rangeFogFactor } = await import('three/tsl');
  scene.fogNode = fog(U.fog, max(rangeFogFactor(70, 520), sstep(-3.0, -17.0, positionWorld.y).mul(0.72)));

  // sea of clouds: a noise sheet + soft instanced cloud puffs
  const seaMat = new THREE.MeshBasicNodeMaterial();
  {
    const w = positionWorld.xz.mul(0.011);
    const n = mx_fractal_noise_float(vec3(w.x.add(time.mul(0.008)), w.y, time.mul(0.015)), 4, 2.0, 0.5);
    const puff = smoothstep(-0.35, 0.55, n);
    const toSun = max(dot(normalize(positionWorld.sub(cameraPosition)).xz.normalize(), U.sunDir.xz.normalize()), 0.0);
    seaMat.colorNode = mix(U.cloudShade, U.cloudLit, puff).add(U.sun.mul(pow(toSun, 6.0).mul(0.25)));
  }
  const sea = new THREE.Mesh(new THREE.CircleGeometry(900, 64).rotateX(-PI / 2), seaMat);
  sea.position.y = -17;
  scene.add(sea);

  const cloudMat = new THREE.MeshBasicNodeMaterial();
  {
    const lit = smoothstep(-0.5, 0.9, normalWorld.y.add(dot(normalWorld, U.sunDir).mul(0.5)));
    const rim = pow(one.sub(max(dot(normalWorld, normalize(cameraPosition.sub(positionWorld))), 0.0)), 2.5);
    cloudMat.colorNode = mix(U.cloudShade, U.cloudLit, lit).add(U.cloudLit.mul(rim.mul(0.35)));
  }
  {
    const rand = mulberry(7);
    const puffs = [];
    const cluster = (cx, cy, cz, n, s0, s1, spread) => {
      for (let i = 0; i < n; i++) {
        const s = s0 + rand() * (s1 - s0);
        puffs.push([cx + (rand() - 0.5) * spread * 2, cy + (rand() - 0.3) * spread * 0.45, cz + (rand() - 0.5) * spread * 2, s]);
      }
    };
    for (let i = 0; i < 16; i++) { const a = (i / 16) * PI * 2 + rand() * 0.3, r = 25 + rand() * 16; cluster(Math.sin(a) * r, -13 + rand() * 4, Math.cos(a) * r, 12, 3, 7, 7); }
    for (let i = 0; i < 26; i++) { const a = rand() * PI * 2, r = 80 + rand() * 200; cluster(Math.sin(a) * r, -16 + rand() * 18, Math.cos(a) * r, 14, 7, 18, 20); }
    for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2 + rand() * 0.4, r = 150 + rand() * 170; cluster(Math.sin(a) * r, 34 + rand() * 46, Math.cos(a) * r, 9, 8, 20, 22); }
    const im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 3), cloudMat, puffs.length);
    puffs.forEach(([x, y, z, s], i) => im.setMatrixAt(i, M(x, y, z, 0, 0, 0, s * 1.25, s * 0.82, s * 1.25)));
    im.instanceMatrix.needsUpdate = true;
    scene.add(im);
  }

  // --- island + ring arcade ---------------------------------------------------
  const pink = '#f6c2bb', rose = '#f1aab3', cream = '#fff3e8', peach = '#ffd9c7';
  stone.add(new THREE.CylinderGeometry(RING.floorOut + 0.2, 7, 12, 64, 1), M(0, -6.6, 0), pink);
  stone.add(new THREE.CylinderGeometry(5, 0.5, 9, 24), M(0, -16.5, 0), rose);
  for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.3, r = 10 + (i % 3) * 3; stone.add(new THREE.ConeGeometry(1.5 + (i % 3), 6 + (i % 4) * 2, 10).rotateX(PI), M(Math.sin(a) * r, -13 - (i % 4), Math.cos(a) * r), i % 2 ? pink : rose); }
  stone.add(ringBand(RING.poolR - 0.1, RING.rimR, -0.6, 0.16, 160), M(), cream);
  stone.add(ringBand(RING.floorOut - 0.15, RING.floorOut + 0.15, -0.6, 0.04, 160), M(), peach);
  stone.add(ringBand(13.55, 13.95, RING.beamY - 0.18, RING.beamY + 0.18, 160), M(), cream);
  stone.add(ringBand(19.05, 19.45, RING.beamY - 0.18, RING.beamY + 0.18, 160), M(), cream);

  const ringFloor = new THREE.Mesh(new THREE.RingGeometry(RING.rimR - 0.05, RING.floorOut, 160, 3).rotateX(-PI / 2), ringFloorMaterial());
  ringFloor.receiveShadow = true;
  ringFloor.userData = { type: 'floor' };
  scene.add(ringFloor); floors.push(ringFloor);

  // columns (instanced) and pergola beams: striped shadows on the ring
  const colGeo = mergeGeometries([
    box(0.62, 0.3, 0.62).translate(0, 0.15, 0),
    new THREE.CylinderGeometry(0.2, 0.24, RING.beamY - 0.7, 14).translate(0, 0.3 + (RING.beamY - 0.7) / 2, 0),
    new THREE.CylinderGeometry(0.34, 0.2, 0.3, 14).translate(0, RING.beamY - 0.35, 0),
  ].map((g) => g.toNonIndexed()));
  const colMat = new THREE.MeshStandardNodeMaterial({ color: '#fff4ea', roughness: 0.8 });
  const colXZ = [];
  const nearStation = (a, half) => stations.some((st) => Math.abs(Math.atan2(Math.sin(a - st.angle), Math.cos(a - st.angle))) < half);
  // inner colonnade opens on each hall's axis, so every hall looks across the pool at the sculpture
  for (let i = 0; i < 42; i++) { const a = (i / 42) * PI * 2 + PI / 42; if (!nearStation(a, 0.11)) colXZ.push([Math.sin(a) * 13.75, Math.cos(a) * 13.75]); }
  for (let i = 0; i < 84; i++) { const a = (i / 84) * PI * 2; if (!nearStation(a, 0.3)) colXZ.push([Math.sin(a) * 19.25, Math.cos(a) * 19.25]); }
  const cols = new THREE.InstancedMesh(colGeo, colMat, colXZ.length);
  colXZ.forEach(([x, z], i) => cols.setMatrixAt(i, M(x, 0, z)));
  cols.castShadow = true; cols.receiveShadow = true;
  scene.add(cols);

  const beamAngles = [];
  for (let i = 0; i < 40; i++) beamAngles.push((i / 40) * PI * 2 + PI / 40);
  const beams = new THREE.InstancedMesh(box(0.22, 0.34, 6.1), colMat, beamAngles.length);
  beamAngles.forEach((a, i) => beams.setMatrixAt(i, M(Math.sin(a) * 16.5, RING.beamY + 0.3, Math.cos(a) * 16.5, a)));
  beams.castShadow = true;
  scene.add(beams);

  // low balustrade on the open stretches of the outer edge
  for (let k = 0; k < 7; k++) {
    const a0 = stations[k].angle + 0.31, a1 = stations[(k + 1) % 7].angle + (k === 6 ? PI * 2 : 0) - 0.31;
    stone.add(ringBand(19.15, 19.45, 0, 1.0, 24, a0, a1 - a0), M(), cream);
  }

  // lanterns hanging under the pergola (glow at dusk)
  const lanternXZ = [];
  for (let i = 0; i < 20; i++) { const a = (i / 20) * PI * 2 + PI / 40; lanternXZ.push([Math.sin(a) * 16.5, 3.75, Math.cos(a) * 16.5, '#fff0d8']); }

  // --- mirror pool + floating sculpture ---------------------------------------
  const reflection = reflector({ resolutionScale: quality.reflection, bounces: false });
  reflection.target.rotateX(-PI / 2);
  reflection.target.position.y = RING.waterY;
  scene.add(reflection.target);
  const waterMat = new THREE.MeshBasicNodeMaterial();
  {
    const w = positionWorld.xz;
    const n1 = mx_noise_float(vec3(w.mul(0.55), time.mul(0.35)));
    const n2 = mx_noise_float(vec3(w.mul(0.55).add(11.3), time.mul(0.35)));
    reflection.uvNode = reflection.uvNode.add(vec2(n1, n2).mul(0.0032));
    const v = normalize(cameraPosition.sub(positionWorld));
    const fres = pow(one.sub(abs(v.y)), 2.0).mul(0.42).add(0.5);
    const glint = pow(max(mx_noise_float(vec3(w.mul(1.6), time.mul(0.9))), 0.0), 10.0).mul(3.0);
    const edge = smoothstep(RING.poolR - 1.6, RING.poolR, length(w));
    waterMat.colorNode = mix(U.water, reflection.rgb.mul(vec3(0.93, 0.97, 1.02)), fres).mul(mix(1.0, 0.86, edge)).add(U.sun.mul(glint));
  }
  const water = new THREE.Mesh(new THREE.CircleGeometry(RING.poolR + 0.1, 128).rotateX(-PI / 2), waterMat);
  water.position.y = RING.waterY;
  scene.add(water);

  const sculpt = new THREE.Group();
  scene.add(sculpt);
  stone.add(new THREE.CylinderGeometry(2.3, 2.6, 0.7, 40), M(0, -0.25, 0), cream);
  stone.add(new THREE.CylinderGeometry(1.4, 1.6, 0.35, 32), M(0, 0.25, 0), peach);
  const gateMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.55, metalness: 0.05 });
  gateMat.colorNode = mix(color('#fff2e6'), color('#ffc0cf'), sin(atan(positionLocal.y, positionLocal.x).mul(2.0)).mul(0.5).add(0.5));
  const gate = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.38, 24, 120), gateMat);
  gate.position.y = 6.2; gate.castShadow = true;
  sculpt.add(gate);
  const gateGlow = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.07, 8, 120), new THREE.MeshBasicNodeMaterial());
  gateGlow.material.colorNode = mix(color('#ffd6e0'), color('#ff8fb0'), U.lantern).mul(mix(1.2, 4.0, U.lantern));
  gateGlow.position.copy(gate.position); gateGlow.scale.setScalar(0.9);
  sculpt.add(gateGlow);
  const stairs = new THREE.Group();
  const stairGeoms = [];
  for (let i = 0; i < 24; i++) stairGeoms.push(box(1.5, 0.14, 0.55).translate(1.85, 0, 0).applyMatrix4(M(0, 0.7 + i * 0.4, 0, i * 0.4)));
  for (let i = 0; i < 9; i++) stairGeoms.push(box(1.5, 0.14, 0.55).translate(1.85, 0, 0).applyMatrix4(M(0, 15.4 - i * 0.4, 0, -i * 0.4 + PI, PI)));
  const stairMesh = new THREE.Mesh(mergeGeometries(stairGeoms.map((g) => g.toNonIndexed())), new THREE.MeshStandardNodeMaterial({ color: '#ffe6d2', roughness: 0.8 }));
  stairMesh.castShadow = true;
  stairs.add(stairMesh); sculpt.add(stairs);
  const orbs = [['#d6c1ff', 4.6, 0.7, 0.0], ['#b9f0dc', 5.4, 0.55, 2.1], ['#ffe6a6', 3.9, 0.5, 4.2]].map(([c, r, s, ph]) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(s, 32, 16), new THREE.MeshStandardNodeMaterial({ color: c, roughness: 0.3, emissive: c, emissiveIntensity: 0.25 }));
    m.castShadow = true; m.userData = { r, ph }; sculpt.add(m); return m;
  });
  animated.push((t) => {
    gate.rotation.y = t * 0.12; gateGlow.rotation.y = gate.rotation.y;
    stairs.rotation.y = -t * 0.05;
    orbs.forEach((o, i) => { const a = t * (0.18 + i * 0.05) + o.userData.ph; o.position.set(Math.cos(a) * o.userData.r, 6.2 + Math.sin(a * 1.3) * 1.6, Math.sin(a) * o.userData.r); });
  });

  // impossible fragments drifting in the sky (Escher-ish: some upside down)
  {
    const rand = mulberry(21);
    const cols = ['#d6c1ff', '#b9f0dc', '#ffd2c2', '#ffe6a6', '#ffc2d4'];
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * PI * 2 + rand() * 0.4, r = 48 + rand() * 50, y = 12 + rand() * 30;
      const flip = i % 3 === 0 ? PI : 0, ry = rand() * PI * 2, c = cols[i % cols.length];
      const base = M(Math.sin(a) * r, y, Math.cos(a) * r, ry, flip, (rand() - 0.5) * 0.4);
      stone.add(doorWall(4.4, 5.4, 0.5, 2.4, 3.8), base, c);
      stone.add(box(5.2, 0.5, 2.6), base.clone().multiply(M(0, -0.25, 0.8)), pastel(c, 0.3));
      for (let s = 0; s < 6; s++) stone.add(box(2.2, 0.32, 0.6), base.clone().multiply(M(0, -0.5 - s * 0.32, 2.4 + s * 0.6)), pastel(c, 0.15));
    }
  }

  // --- stations ------------------------------------------------------------------
  const avatarImg = await TX.loadImage(profile.avatar);
  const planeMat = (map, extra = {}) => { const m = new THREE.MeshBasicNodeMaterial({ map, transparent: !!extra.transparent, ...extra }); m.fog = true; return m; };
  const addPlane = (st, w, h, lx, y, lz, ry, map, userData, extra) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), planeMat(map, extra));
    const [x, z] = st.toWorld(lx, lz);
    m.position.set(x, y, z); m.rotation.y = st.angle + ry;
    if (userData) { m.userData = userData; pickables.push(m); }
    scene.add(m); return m;
  };
  const SM = (st) => M(st.ox, 0, st.oz, st.angle);
  const put = (batch, st, geo, lm, col) => batch.add(geo, SM(st).multiply(lm), col);
  const occ = (st, w, h, d, lx, y, lz) => { const o = new THREE.Mesh(box(w, h, d)); o.matrixAutoUpdate = false; o.matrix.copy(SM(st).multiply(M(lx, y, lz))); o.matrixWorld.copy(o.matrix); occluders.push(o); };
  const floorProxy = (st, w, d, lz, y) => { const f = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-PI / 2)); f.matrixAutoUpdate = false; f.matrix.copy(SM(st).multiply(M(0, y, lz))); f.matrixWorld.copy(f.matrix); f.userData = { type: 'floor' }; floors.push(f); };

  for (const st of stations) {
    const D = st.isLobby ? LOBBY : HALL, e = st.elev, W = D.halfW * 2 + 1.2;
    const wall = st.isLobby ? '#fff1ea' : pastel(st.accent, 0.62);
    const trim = st.isLobby ? '#ffc9c0' : pastel(st.accent, 0.25);
    const floorCol = st.isLobby ? '#ffe9df' : pastel(st.accent2, 0.78);
    const depth = D.depth;
    // front (ring side) wall with the arch, back wall, side walls
    put(stone, st, doorWall(W, D.wallH, D.wall, D.archHalfW * 2, D.archH), M(0, 0, D.wall / 2), wall);
    put(stone, st, archRing(D.archHalfW, 0.36, D.wall + 0.16), M(0, D.archH - D.archHalfW, D.wall / 2), trim);
    for (const sx of [-1, 1]) put(stone, st, box(0.36, D.archH - D.archHalfW, D.wall + 0.16), M(sx * (D.archHalfW + 0.18), (D.archH - D.archHalfW) / 2, D.wall / 2), trim);
    if (st.isLobby) put(stone, st, doorWall(W, D.wallH, D.wall, 5.0, 5.4), M(0, 0, depth + D.wall / 2), wall);
    else put(stone, st, box(W, D.wallH + e, D.wall), M(0, (D.wallH + e) / 2, depth + D.wall / 2), wall);
    const sideL = st.isLobby ? windowWall(depth + D.wall * 2, D.wallH, D.wall, [-2.4, 2.4], 1.9, 1.3, 4.9) : windowWall(depth + D.wall * 2, D.wallH + e, D.wall, [-2.0, 2.2], 1.8, e + 1.3, e + 4.7);
    const sideR = st.isLobby ? box(D.wall, D.wallH, depth + D.wall * 2).translate(0, D.wallH / 2, 0) : sideL;
    put(stone, st, sideL, M(-D.halfW - D.wall / 2, 0, (depth + D.wall) / 2, PI / 2), wall);
    put(stone, st, sideR, st.isLobby ? M(D.halfW + D.wall / 2, 0, (depth + D.wall) / 2) : M(D.halfW + D.wall / 2, 0, (depth + D.wall) / 2, PI / 2), wall);
    // cornice + pergola beams
    put(stone, st, box(W + 0.4, 0.3, 0.9), M(0, D.wallH + 0.15, D.wall / 2), trim);
    put(stone, st, box(W + 0.4, 0.3, 0.9), M(0, D.wallH + e + 0.15, depth + D.wall / 2), trim);
    for (let i = 0; i < 4; i++) put(stone, st, box(W, 0.3, 0.26), M(0, D.wallH + e - 0.1, 2.6 + i * 2.6), cream);
    // tower plunging into the clouds (Bofill-ish massive base)
    put(stone, st, new THREE.CylinderGeometry(Math.SQRT1_2, 0.42, 1, 4, 1).rotateY(PI / 4).scale(W, 18, depth + D.wall * 2), M(0, -9.6, (depth + D.wall) / 2), pink);
    // floor + stairs
    const f0 = e > 0 ? 2.6 : D.wall;
    put(tiles, st, box(D.halfW * 2, 0.6 + e, depth - f0), M(0, (e - 0.6) / 2, f0 + (depth - f0) / 2), floorCol);
    if (e > 0) for (let k = 0; k < 6; k++) { const top = (e * (k + 1)) / 6, z0 = D.wall + (k * 2) / 6; put(tiles, st, box(D.halfW * 2, 0.6 + top, 2.6 - z0), M(0, (top - 0.6) / 2, z0 + (2.6 - z0) / 2), k % 2 ? floorCol : pastel(st.accent, 0.7)); }
    put(tiles, st, box(D.archHalfW * 2 - 0.2, 0.6, D.wall + 0.3), M(0, -0.3, D.wall / 2), floorCol);
    floorProxy(st, D.halfW * 2, depth, depth / 2, e * 0.6);
    // raycast occluders (walls)
    const ph = D.wallH + e;
    occ(st, W, ph, D.wall, 0, ph / 2 + D.archH, D.wall / 2);
    occ(st, D.halfW - D.archHalfW + 0.6, ph, D.wall, -(D.archHalfW + (D.halfW - D.archHalfW + 0.6) / 2), ph / 2, D.wall / 2);
    occ(st, D.halfW - D.archHalfW + 0.6, ph, D.wall, D.archHalfW + (D.halfW - D.archHalfW + 0.6) / 2, ph / 2, D.wall / 2);
    occ(st, D.wall, ph, depth, -D.halfW - D.wall / 2, ph / 2, depth / 2);
    occ(st, D.wall, ph, depth, D.halfW + D.wall / 2, ph / 2, depth / 2);
    if (!st.isLobby) occ(st, W, ph, D.wall, 0, ph / 2, depth + D.wall / 2);
    for (const sx of [-3.6, 3.6]) { const [lx, lz] = st.toWorld(sx, 2.2); lanternXZ.push([lx, 3.9 + e, lz, '#fff0d8']); }

    if (st.isLobby) buildLobby(st);
    else buildHall(st);
  }

  function buildLobby(st) {
    // ring-facing sign, inner frieze, outer gate lettering
    addPlane(st, 6.4, 1.6, 0, 6.5, -0.02, PI, TX.archSign('Cheng Zheng', 'Lobby · About · Guestbook', '#ff8a7a'), { type: 'about' }, { transparent: true });
    addPlane(st, 11, 1.9, 0, 6.6, LOBBY.wall + 0.02, 0, TX.lettering(profile.tagline, profile.role, '#6a3f6e', 2048, 300), null, { transparent: true });
    addPlane(st, 11.5, 2.4, 0, 6.5, LOBBY.depth + LOBBY.wall + 0.03, 0, TX.lettering('CHENG ZHENG', 'a dream gallery of playable things', '#d9566f'), null, { transparent: true });
    // outer stairs descending into the clouds
    for (let k = 0; k < 16; k++) put(stone, st, box(5, 1, 0.5), M(0, -0.5 - 0.36 * (k + 1), LOBBY.depth + LOBBY.wall + 0.25 + k * 0.5), k % 2 ? '#ffe3d6' : '#ffd0c6');
    put(stone, st, box(0.5, 1.2, 8.5), M(-2.75, -2.6, LOBBY.depth + 4.8, 0, -0.62), pink);
    put(stone, st, box(0.5, 1.2, 8.5), M(2.75, -2.6, LOBBY.depth + 4.8, 0, -0.62), pink);
    // portrait on the east wall (oval), frame of gilded cream
    const pt = TX.portrait(avatarImg, profile);
    const pMat = new THREE.MeshBasicNodeMaterial({ map: pt });
    const pu = uv().sub(0.5).mul(vec2(2.0, 2.0));
    pMat.opacityNode = one.sub(smoothstep(0.97, 1.0, length(pu)));
    pMat.alphaTest = 0.5;
    const portraitPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.5), pMat);
    const [px, pz] = st.toWorld(LOBBY.halfW - 0.04, 6.2);
    portraitPlane.position.set(px, 2.75, pz); portraitPlane.rotation.y = st.angle - PI / 2;
    portraitPlane.userData = { type: 'about' }; pickables.push(portraitPlane); scene.add(portraitPlane);
    put(stone, st, new THREE.TorusGeometry(1, 0.11, 12, 64).scale(1.04, 1.3, 1), M(LOBBY.halfW - 0.08, 2.75, 6.2, -PI / 2), '#ffd98a');
    put(stone, st, new THREE.TorusGeometry(1, 0.05, 8, 64).scale(1.13, 1.4, 1), M(LOBBY.halfW - 0.06, 2.75, 6.2, -PI / 2), '#ffb4c4');
    put(stone, st, box(0.5, 0.18, 1.6), M(LOBBY.halfW - 0.25, 1.05, 6.2), '#ffd98a');
    // skill banners flanking the portrait
    skills.forEach((sk, i) => {
      const lz = [2.3, 3.75, 8.65, 10.1][i];
      addPlane(st, 1.05, 2.62, LOBBY.halfW - 0.05, 3.7, lz, -PI / 2, TX.banner(sk), { type: 'about' }, { transparent: true, alphaTest: 0.5 });
      put(stone, st, box(0.08, 0.08, 1.25), M(LOBBY.halfW - 0.08, 5.05, lz), '#ffd98a');
    });
    // guestbook on a lectern by the west wall
    put(stone, st, new THREE.CylinderGeometry(0.16, 0.28, 1.05, 12), M(-4.3, 0.52, 6.4), '#ffd0c6');
    put(stone, st, box(0.9, 0.08, 1.25), M(-4.3, 1.08, 6.4, 0, 0, -0.32), '#fff3e8');
    const gb = TX.guestbook(profile);
    const book = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.75), planeMat(gb));
    const [bx, bz] = st.toWorld(-4.3, 6.4);
    book.position.set(bx, 1.14, bz);
    book.rotation.set(0, 0, 0); book.rotateY(st.angle + PI / 2); book.rotateX(-PI / 2 + 0.32);
    book.userData = { type: 'about' }; pickables.push(book); scene.add(book);
    // little mailbox of roses: a lit bowl of light by the guestbook
    glow.add(new THREE.SphereGeometry(0.16, 16, 8), SM(st).multiply(M(-4.05, 1.35, 6.95)), '#ffd7a8');
  }

  function buildHall(st) {
    const p = st.project, e = st.elev, roman = ROMAN[st.index];
    const accent = st.accent, a2 = st.accent2;
    addPlane(st, 5.6, 1.4, 0, 5.95, -0.03, PI, TX.archSign(p.title, `Hall ${roman} · ${p.category} · ${p.year}`, accent), { type: 'project', slug: p.slug }, { transparent: true });
    // museum plaque on a stand, out on the ring by the arch
    put(stone, st, box(0.14, 1.05, 0.14), M(-4.2, 0.52, -1.25), pastel(accent, 0.2));
    put(stone, st, box(0.95, 1.18, 0.07), M(-4.2, 1.28, -1.25, 0, 0.32), pastel(accent, 0.4));
    {
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 1.05), planeMat(TX.plaque(p, roman)));
      const [x, z] = st.toWorld(-4.2, -1.3);
      pl.position.set(x, 1.28, z); pl.rotation.set(0, 0, 0); pl.rotateY(st.angle + PI); pl.rotateX(-0.32);
      pl.userData = { type: 'project', slug: p.slug }; pickables.push(pl); scene.add(pl);
    }
    // the painting's ornate frame + plinth (the live surface itself is made in portals.js)
    const cy = e + FRAME.bottom + FRAME.h / 2, fz = FRAME.z, bw = 0.3;
    const fc = pastel(accent, 0.15), gold = '#ffe1a0';
    put(stone, st, box(FRAME.w + bw * 2, bw, 0.3), M(0, cy + FRAME.h / 2 + bw / 2, fz + 0.05), fc);
    put(stone, st, box(FRAME.w + bw * 2, bw, 0.3), M(0, cy - FRAME.h / 2 - bw / 2, fz + 0.05), fc);
    put(stone, st, box(bw, FRAME.h, 0.3), M(-FRAME.w / 2 - bw / 2, cy, fz + 0.05), fc);
    put(stone, st, box(bw, FRAME.h, 0.3), M(FRAME.w / 2 + bw / 2, cy, fz + 0.05), fc);
    put(stone, st, new THREE.CylinderGeometry(1.25, 1.25, 0.3, 32, 1, false, PI / 2, PI).rotateX(PI / 2), M(0, cy + FRAME.h / 2 + bw, fz + 0.05), fc);
    put(stone, st, new THREE.TorusGeometry(0.42, 0.06, 8, 32), M(0, cy + FRAME.h / 2 + bw + 0.55, fz - 0.12), gold);
    put(stone, st, box(FRAME.w + 0.9, e + FRAME.bottom - 0.08, 0.7), M(0, (e + FRAME.bottom - 0.08) / 2, fz + 0.1), trimColor(accent));
    glow.add(box(FRAME.w + 0.04, 0.05, 0.05), SM(st).multiply(M(0, cy - FRAME.h / 2 - 0.02, fz - 0.12)), pastel(accent, 0.1));
    glow.add(box(FRAME.w + 0.04, 0.05, 0.05), SM(st).multiply(M(0, cy + FRAME.h / 2 + 0.02, fz - 0.12)), pastel(accent, 0.1));
    const frameMatrix = SM(st).multiply(M(0, cy, fz, PI));
    frames.push({ st, matrix: frameMatrix, w: FRAME.w, h: FRAME.h });
    // a runner leading to the painting, and the painting's light pooling on the floor
    put(stone, st, box(2.2, 0.03, 7.3), M(0, e + 0.015, 6.65), pastel(accent, 0.32));
    {
      const lm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      const d = length(uv().sub(0.5).mul(vec2(1.0, 1.35)));
      lm.colorNode = color(accent);
      lm.opacityNode = pow(one.sub(smoothstep(0.0, 0.5, d)), 2.0).mul(sin(time.mul(1.3)).mul(0.07).add(0.3));
      const lp = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 3.2).rotateX(-PI / 2), lm);
      const [x, z] = st.toWorld(0, 9.5);
      lp.position.set(x, e + 0.035, z); lp.rotation.y = st.angle; lp.renderOrder = 2;
      scene.add(lp);
    }
    hallProps(st, e, accent, a2);
  }

  function trimColor(a) { return pastel(a, 0.35); }

  function hallProps(st, e, accent, a2) {
    const slug = st.slug;
    const W = (lx, y, lz) => { const [x, z] = st.toWorld(lx, lz); return [x, y, z]; };
    if (slug === 'sugar-spire') {
      // candy-striped twisted columns + floating macarons
      const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.5 });
      const ang = atan(positionLocal.z, positionLocal.x);
      mat.colorNode = mix(color('#fff4ec'), color(a2), step(0.5, fract(ang.div(PI * 2).mul(2.0).add(positionLocal.y.mul(0.55)))));
      for (const sx of [-2.35, 2.35]) {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 4.6, 24, 1), mat);
        c.position.set(...W(sx, e + 2.3, 10.2)); c.castShadow = true; scene.add(c);
        put(stone, st, new THREE.SphereGeometry(0.42, 20, 12), M(sx, e + 4.75, 10.2), '#ffe1a0');
      }
      const mac = new THREE.Group();
      const macCols = ['#ffc2d4', '#c9e8ff', '#d6c1ff', '#fff0b8', '#c8f3dc'];
      for (let i = 0; i < 5; i++) {
        const g = new THREE.Group();
        const c = macCols[i];
        const shell = new THREE.MeshStandardNodeMaterial({ color: c, roughness: 0.75 });
        const a = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 12).scale(1, 0.45, 1), shell); a.position.y = 0.16;
        const b = a.clone(); b.position.y = -0.16;
        const cream2 = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.16, 24), new THREE.MeshStandardNodeMaterial({ color: '#fff8ef' }));
        g.add(a, b, cream2); g.userData.i = i;
        g.position.set(...W(-3.4 + i * 1.7, e + 3.8 + (i % 2) * 0.8, 5.5 + (i % 3) * 1.2));
        g.traverse((o) => { o.castShadow = true; });
        mac.add(g);
      }
      scene.add(mac);
      animated.push((t) => mac.children.forEach((g) => { const i = g.userData.i; g.position.y = e + 3.8 + (i % 2) * 0.8 + Math.sin(t * 0.9 + i) * 0.22; g.rotation.set(0.35 * Math.sin(t * 0.5 + i), t * 0.4 + i, 0.2); }));
    } else if (slug === 'night-shift-monsters') {
      // strings of amber lanterns + a glowing "open" sign in a window
      for (let i = 0; i < 9; i++) lanternXZ.push([...W(-3.6 + (i % 3) * 3.6, e + 4.2 + ((i * 7) % 3) * 0.45, 3 + Math.floor(i / 3) * 2.8), '#ffbf5a']);
      for (let i = 0; i < 3; i++) put(stone, st, box(7.6, 0.03, 0.03), M(0, e + 4.85 + (i % 2) * 0.2, 3 + i * 2.8), '#8a6a5a');
      glow.add(box(1.2, 0.5, 0.06), SM(st).multiply(M(-HALL.halfW + 0.05, e + 3.9, 7.6, PI / 2)), '#ffb648');
    } else if (slug === 'realtime-game-platform') {
      // gauge tick-rails along both walls + a pulsing signal line on the floor
      const ticks = new THREE.InstancedMesh(box(0.05, 0.36, 0.05), new THREE.MeshStandardNodeMaterial({ color: '#fff6f2' }), 120);
      for (let i = 0; i < 120; i++) { const side = i < 60 ? -1 : 1, k = i % 60; ticks.setMatrixAt(i, SM(st).multiply(M(side * (HALL.halfW - 0.05), e + 2.6 + (k % 5 === 0 ? 0.1 : 0), 1.4 + k * 0.15, 0, 0, 0, 1, k % 5 === 0 ? 1.6 : 1, 1))); }
      scene.add(ticks);
      const lineMat = new THREE.MeshBasicNodeMaterial();
      const lz = positionWorld.xz.sub(vec2(st.ox, st.oz)).length();
      lineMat.colorNode = color(accent).mul(mix(1.0, 3.5, pow(fract(lz.mul(0.25).sub(time.mul(0.6))), 6.0)));
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 8.6).rotateX(-PI / 2), lineMat);
      line.position.set(...W(0, e + 0.015, 6.0)); line.rotation.y = st.angle;
      scene.add(line);
      glow.add(new THREE.SphereGeometry(0.09, 10, 6), SM(st).multiply(M(-HALL.halfW + 0.1, e + 3.2, 3.0)), '#59d499');
      glow.add(new THREE.SphereGeometry(0.09, 10, 6), SM(st).multiply(M(HALL.halfW - 0.1, e + 3.2, 6.0)), '#59d499');
    } else if (slug === 'operator-portal') {
      // modular console blocks with blinking status lights
      const blocks = [];
      for (let side = -1; side <= 1; side += 2) for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) blocks.push([side * (HALL.halfW - 0.6), e + 0.45 + j * 0.92, 2.2 + i * 1.9]);
      const bm = new THREE.InstancedMesh(box(0.9, 0.82, 1.7), new THREE.MeshStandardNodeMaterial({ color: '#f4fff9', roughness: 0.6 }), blocks.length);
      const lm = new THREE.MeshBasicNodeMaterial();
      const blink = step(0.35, fract(hash(instanceIndex).mul(13.0).add(time.mul(hash(instanceIndex.add(5)).mul(0.6).add(0.25)))));
      lm.colorNode = select(hash(instanceIndex.add(9)).greaterThan(0.25), color('#3fe0a0'), color('#ff6f7a')).mul(blink.mul(2.6).add(0.25));
      const lights = new THREE.InstancedMesh(box(0.06, 0.12, 0.3), lm, blocks.length);
      blocks.forEach(([x, y, z], i) => { bm.setMatrixAt(i, SM(st).multiply(M(x, y, z))); lights.setMatrixAt(i, SM(st).multiply(M(x - Math.sign(x) * 0.46, y + 0.15, z))); });
      bm.castShadow = true; bm.receiveShadow = true;
      scene.add(bm, lights);
    } else if (slug === 'orbital-visualizer') {
      // a little orrery overhead: tilted rings with orbiting glows
      const orr = new THREE.Group();
      orr.position.set(...W(0, e + 4.9, 5.4));
      for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.2 + i * 0.55, 0.025, 6, 96), new THREE.MeshBasicNodeMaterial({ color: i % 2 ? '#ffb2aa' : '#9ff0ec' }));
        ring.rotation.set(PI / 2 + i * 0.5, i * 0.9, 0); orr.add(ring);
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 8), new THREE.MeshBasicNodeMaterial({ color: i % 2 ? '#ff8f86' : '#5fd4d0' }));
        ball.userData = { ring, r: 1.2 + i * 0.55, s: 0.6 - i * 0.12 }; orr.add(ball);
      }
      const nucleus = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 12), new THREE.MeshBasicNodeMaterial({ color: '#fff4e0' }));
      orr.add(nucleus);
      scene.add(orr);
      const v = new THREE.Vector3();
      animated.push((t) => orr.children.forEach((b) => { if (!b.userData.ring) return; const a = t * b.userData.s * 2; v.set(Math.cos(a) * b.userData.r, Math.sin(a) * b.userData.r, 0).applyEuler(b.userData.ring.rotation); b.position.copy(v); }));
    } else if (slug === 'double-shot-lab') {
      // two giant espresso cups with rising steam
      const steamMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
      const su = uv();
      const n = mx_noise_float(vec3(su.x.mul(3.0), su.y.mul(2.0).sub(time.mul(0.45)), 0.0));
      steamMat.colorNode = color('#fffaf6');
      steamMat.opacityNode = smoothstep(0.0, 0.25, su.y).mul(one.sub(smoothstep(0.6, 1.0, su.y))).mul(one.sub(smoothstep(0.15, 0.5, abs(su.x.sub(0.5).add(n.mul(0.18)))))).mul(0.55);
      for (const sx of [-3.1, 3.1]) {
        const cz = 2.9;
        put(stone, st, new THREE.CylinderGeometry(0.8, 0.6, 1.15, 32, 1), M(sx, e + 0.74, cz), '#fff6f0');
        put(stone, st, new THREE.CylinderGeometry(0.72, 0.72, 0.05, 32), M(sx, e + 1.28, cz), '#7a4a35');
        put(stone, st, new THREE.TorusGeometry(0.3, 0.09, 10, 24, PI * 1.3).rotateZ(-PI * 0.65), M(sx + Math.sign(sx) * 0.78, e + 0.8, cz), '#fff6f0');
        put(stone, st, new THREE.CylinderGeometry(1.2, 1.1, 0.14, 32), M(sx, e + 0.07, cz), pastel(a2, 0.55));
        for (let k = 0; k < 2; k++) {
          const s = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 2.2), steamMat);
          s.position.set(...W(sx + (k - 0.5) * 0.25, e + 2.45, cz)); s.rotation.y = st.angle + k * 1.2;
          scene.add(s);
        }
      }
    }
  }

  // lanterns: one instanced draw, glow at dusk
  {
    const valid = lanternXZ.filter((l) => l && l.length >= 4);
    const lm = new THREE.MeshBasicNodeMaterial();
    lm.colorNode = vec3(mix(1.0, 3.6, U.lantern)); // three multiplies the per-instance colour in
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.22, 16, 10), lm, valid.length);
    valid.forEach(([x, y, z, c], i) => { im.setMatrixAt(i, M(x, y, z, 0, 0, 0, 1, 1.25, 1)); im.setColorAt(i, new THREE.Color(c)); });
    scene.add(im);
  }

  const stoneMesh = stone.mesh(stoneMat);
  stoneMesh.castShadow = true; stoneMesh.receiveShadow = true;
  const tileMesh = tiles.mesh(tileMaterial());
  tileMesh.receiveShadow = true;
  const glowMesh = glow.mesh(glowMat);
  scene.add(stoneMesh, tileMesh, glowMesh);

  // --- lights ----------------------------------------------------------------------
  const sun = new THREE.DirectionalLight('#ffffff', 2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(quality.shadowMap, quality.shadowMap);
  const sc = sun.shadow.camera;
  sc.left = -36; sc.right = 36; sc.top = 36; sc.bottom = -36; sc.near = 1; sc.far = 180;
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight('#ffffff', '#ffffff', 1.5);
  scene.add(hemi);
  function syncLights() {
    sun.color.copy(U.sun.value); sun.intensity = U.sunI.value;
    sun.position.copy(U.sunDir.value).multiplyScalar(80);
    hemi.color.copy(U.hemiSky.value); hemi.groundColor.copy(U.hemiGround.value); hemi.intensity = U.hemiI.value;
  }
  syncLights();

  return {
    sky, sun, hemi, pickables, floors, occluders, frames, syncLights,
    setReflection(scale) { reflection.resolutionScale = scale; },
    update(t, camera) { sky.position.copy(camera.position); for (const f of animated) f(t); },
  };
}

function mulberry(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
