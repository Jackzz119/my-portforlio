// Six small living worlds, one behind each painting. Window space: the painting is the
// rectangle |x|<=w/2, |y|<=h/2 on z=0; everything lives at z<0, viewed from z≈+4.
import * as THREE from 'three/webgpu';
import {
  color, vec2, vec3, float, uv, time, hash, instanceIndex, positionLocal, normalWorld, mix, smoothstep, step, sin, cos,
  fract, floor, abs, pow, dot, length, max, normalize, instancedBufferAttribute, mx_noise_float, select,
} from 'three/tsl';
import { lettering } from './textures.js';

const PI = Math.PI;
const one = float(1);
const std = (c, o = {}) => new THREE.MeshStandardNodeMaterial({ color: c, roughness: 0.85, metalness: 0, ...o });
const basic = (c, o = {}) => new THREE.MeshBasicNodeMaterial({ color: c, ...o });
const glowMat = (c, k = 2.5) => { const m = new THREE.MeshBasicNodeMaterial(); m.colorNode = color(c).mul(k); return m; };
function stars(dir, density = 0.996, scale = 220) {
  const c = floor(dir.mul(scale)).add(400.0);
  return step(density, hash(c.x.add(c.y.mul(811.0)).add(c.z.mul(657721.0))));
}
const sky = (bottom, top, a = -0.1, b = 0.6) => mix(color(bottom), color(top), smoothstep(a, b, normalWorld.y));
function rng(seed) { let a = seed; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }

export function buildMiniWorld(project) {
  const make = { 'sugar-spire': sugarSpire, 'night-shift-monsters': nightShift, 'realtime-game-platform': platform, 'operator-portal': operator, 'orbital-visualizer': orbital, 'double-shot-lab': lab }[project.slug];
  return make();
}

// I · a midnight dessert tower, warm cocoa gouache
function sugarSpire() {
  const scene = new THREE.Scene();
  const moon = smoothstep(0.9965, 0.9975, dot(normalWorld, normalize(vec3(-0.35, 0.55, -1))));
  scene.backgroundNode = sky('#9a5562', '#1d1838', -0.15, 0.55).add(stars(normalWorld).mul(0.9)).add(color('#fff1d0').mul(moon.mul(2.2)));
  scene.add(new THREE.HemisphereLight('#ffd6c4', '#3a2132', 1.3));
  const key = new THREE.DirectionalLight('#ffcf9e', 2.6); key.position.set(3, 4, 5); scene.add(key);
  const rim = new THREE.PointLight('#ff8fbf', 30, 14); rim.position.set(-2, 3, -11); scene.add(rim);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 7, 1.2, 48), std('#4f2c25'));
  plate.position.set(0, -3.0, -8); scene.add(plate);
  const icing = new THREE.Mesh(new THREE.TorusGeometry(6.45, 0.22, 10, 72), std('#ffe3ea'));
  icing.rotation.x = PI / 2; icing.position.set(0, -2.42, -8); scene.add(icing);
  const tower = new THREE.Group(); tower.position.set(0, -2.4, -8); scene.add(tower);
  const tiers = [[1.75, 0.95, '#6e3b2f'], [1.42, 0.9, '#f6e0c0'], [1.14, 0.85, '#ea8ca2'], [0.9, 0.8, '#e2a362'], [0.68, 0.72, '#b9dca9'], [0.48, 0.66, '#fff0d4']];
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 10, 6), std('#ffffff', { roughness: 0.4 }), 64);
  let y = 0, di = 0;
  const pal = ['#ff9fb8', '#9fd8ff', '#fff19f', '#b8f5c8', '#d9b8ff'];
  tiers.forEach(([r, h, c], i) => {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.05, h, 48), std(c));
    cyl.position.y = y + h / 2; tower.add(cyl);
    const drip = new THREE.Mesh(new THREE.TorusGeometry(r * 0.99, 0.1, 10, 56), std(i % 2 ? '#fff7f0' : '#ffd0dd', { roughness: 0.5 }));
    drip.rotation.x = PI / 2; drip.position.y = y + h - 0.03; tower.add(drip);
    const n = Math.max(6, Math.round(r * 7));
    for (let k = 0; k < n && di < 64; k++, di++) {
      const a = (k / n) * PI * 2 + i;
      dots.setMatrixAt(di, new THREE.Matrix4().makeTranslation(Math.cos(a) * (r + 0.03), y + h * 0.45, Math.sin(a) * (r + 0.03)));
      dots.setColorAt(di, new THREE.Color(pal[(k + i) % pal.length]));
    }
    y += h;
  });
  dots.count = di; tower.add(dots);
  const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 12), std('#fff4f8'));
  candle.position.y = y + 0.25; tower.add(candle);
  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8).scale(1, 1.8, 1), glowMat('#ffcf6a', 4));
  flame.position.y = y + 0.62; tower.add(flame);
  const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 12), std('#e8334f', { roughness: 0.25, emissive: '#701020' }));
  cherry.position.set(0.25, y + 0.12, 0.1); tower.add(cherry);
  // candies drifting around the spire
  const candies = new THREE.InstancedMesh(new THREE.TorusGeometry(0.12, 0.06, 8, 16), std('#ffffff', { roughness: 0.35 }), 28);
  const cd = [];
  const r = rng(3);
  for (let i = 0; i < 28; i++) { cd.push([2.2 + r() * 2.6, -1.2 + r() * 6.4, r() * PI * 2, 0.15 + r() * 0.25]); candies.setColorAt(i, new THREE.Color(pal[i % pal.length])); }
  scene.add(candies);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), p = new THREE.Vector3(), s1 = new THREE.Vector3(1, 1, 1);
  return {
    scene,
    update(t) {
      tower.rotation.y = t * 0.16;
      flame.scale.set(1, 1 + Math.sin(t * 13) * 0.12, 1);
      cd.forEach(([rad, h, a0, sp], i) => {
        const a = a0 + t * sp;
        p.set(Math.cos(a) * rad, -2.4 + h + Math.sin(t * 0.8 + i) * 0.15, -8 + Math.sin(a) * rad);
        q.setFromEuler(eu.set(t * 0.7 + i, t * 0.5, 0));
        candies.setMatrixAt(i, m4.compose(p, q, s1));
      });
      candies.instanceMatrix.needsUpdate = true;
    },
  };
}

// II · a warm shop window on a rainy night street, two monsters behind the counter
function nightShift() {
  const scene = new THREE.Scene();
  scene.backgroundNode = sky('#3c4f86', '#0d1430', -0.1, 0.5);
  scene.add(new THREE.HemisphereLight('#6f86c8', '#1a1426', 0.8));
  const warm = new THREE.PointLight('#ffb554', 26, 12); warm.position.set(-0.6, 0.2, -4.4); scene.add(warm);
  const inside = new THREE.PointLight('#ffc070', 12, 6); inside.position.set(-0.6, 0.6, -6.9); scene.add(inside);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(30, 30).rotateX(-PI / 2), std('#1c2440', { roughness: 0.22, metalness: 0.55 }));
  ground.position.set(0, -2.3, -8); scene.add(ground);
  // the window's reflection smeared on the wet street
  const reflMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const ru = uv();
  reflMat.colorNode = color('#ffb04e').mul(0.9);
  reflMat.opacityNode = smoothstep(0.0, 0.5, ru.y).mul(one.sub(smoothstep(0.25, 0.5, abs(ru.x.sub(0.5))))).mul(mx_noise_float(vec3(ru.x.mul(8.0), ru.y.mul(30.0).add(time.mul(1.5)), 0.0)).mul(0.5).add(0.5)).mul(0.55);
  const refl = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 4).rotateX(-PI / 2), reflMat);
  refl.position.set(-0.6, -2.28, -3.2); scene.add(refl);
  // facade built around a real window opening, so you can see into the shop
  const facadeMat = std('#3d2b4b');
  for (const [w, h, x, y] of [[2.2, 7, -3.4, 1.2], [3.4, 7, 2.8, 1.2], [3.4, 3.9, -0.6, 2.75], [3.4, 0.8, -0.6, -1.9]]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.4), facadeMat); b.position.set(x, y, -6.2); scene.add(b);
  }
  const interior = new THREE.MeshBasicNodeMaterial();
  interior.colorNode = mix(color('#ff9a3c'), color('#ffe2a0'), uv().y).mul(2.2);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(5, 4), interior);
  win.position.set(-0.6, -0.3, -7.6); scene.add(win);
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.06, 0.3), std('#8a5a44'));
  shelf.position.set(-0.6, 0.35, -7.45); scene.add(shelf);
  const jars = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.09, 0.22, 10), std('#ffd9a0', { roughness: 0.3 }), 9);
  for (let i = 0; i < 9; i++) { jars.setMatrixAt(i, new THREE.Matrix4().makeTranslation(-1.9 + i * 0.32, 0.49, -7.45)); jars.setColorAt(i, new THREE.Color(['#ffb3c8', '#ffe6a0', '#b6f0d6', '#dcc0ff'][i % 4])); }
  scene.add(jars);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.12, 0.5), std('#5b3f5e'));
  sill.position.set(-0.6, -1.55, -5.95); scene.add(sill);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.6), basic('#1e1428'));
  door.position.set(2.4, -1.0, -5.98); scene.add(door);
  const doorPane = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.9), glowMat('#ffbf70', 1.6));
  doorPane.position.set(2.4, -0.4, -5.96); scene.add(doorPane);
  const awnMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.8 });
  awnMat.colorNode = mix(color('#e8536a'), color('#fff1e6'), step(0.5, fract(uv().x.mul(9.0))));
  const awn = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.08, 1.2), awnMat);
  awn.position.set(-0.6, 1.15, -5.5); awn.rotation.x = 0.32; scene.add(awn);
  const signMat = new THREE.MeshBasicNodeMaterial({ map: lettering('NIGHT SHIFT', 'open late · no timers', '#ffd9a6', 1024, 256), transparent: true });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.9), signMat);
  sign.position.set(-0.6, 2.25, -5.98); scene.add(sign);
  const neon = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.05, 0.05), glowMat('#ff7aa8', 3));
  neon.position.set(-0.6, 1.72, -5.96); scene.add(neon);
  // two monsters who would rather not work
  const mon = new THREE.Group(); mon.position.set(-0.6, -1.5, -7.05); scene.add(mon);
  const silhouette = basic('#2a1d3c');
  const big = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.7, 6, 16), silhouette); big.position.set(-0.7, 0.75, 0); mon.add(big);
  for (const sx of [-0.25, 0.25]) { const horn = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.28, 8), silhouette); horn.position.set(-0.7 + sx, 1.45, 0); horn.rotation.z = -sx * 0.9; mon.add(horn); }
  const small = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 14), silhouette); small.position.set(0.55, 0.45, 0); mon.add(small);
  const eyeMat = glowMat('#fff3a0', 3);
  const eyes = [[-0.85, 1.05], [-0.55, 1.05], [0.42, 0.55], [0.66, 0.55]].map(([x, y]) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 6), eyeMat); e.position.set(x, y, 0.38); mon.add(e); return e; });
  const counter = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.55, 0.3), std('#7a4b3a'));
  counter.position.set(-0.6, -1.25, -6.75); scene.add(counter);
  // street lamp
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 5, 10), std('#2b2f45'));
  post.position.set(3.6, 0.2, -4.2); scene.add(post);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 10), glowMat('#ffe0a0', 3.2));
  bulb.position.set(3.6, 2.75, -4.2); scene.add(bulb);
  const coneMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  coneMat.colorNode = color('#ffd38a'); coneMat.opacityNode = pow(one.sub(uv().y), 1.5).mul(0.16);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(1.6, 5, 24, 1, true), coneMat);
  cone.position.set(3.6, 0.2, -4.2); scene.add(cone);
  // rain: instanced streaks animated in the vertex shader
  const rainMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const h1 = hash(instanceIndex), h2 = hash(instanceIndex.add(101)), h3 = hash(instanceIndex.add(211));
  const fall = fract(h2.add(time.mul(mix(0.7, 1.1, h3))));
  rainMat.positionNode = positionLocal.add(vec3(h1.sub(0.5).mul(11.0), float(5.6).sub(fall.mul(8.0)), h3.mul(-8.5).sub(0.6)));
  rainMat.colorNode = color('#b8ceff'); rainMat.opacityNode = float(0.32);
  const rain = new THREE.Mesh(new THREE.PlaneGeometry(0.012, 0.34), rainMat);
  rain.count = 2600; rain.frustumCulled = false; scene.add(rain);
  return {
    scene,
    update(t) {
      const blink = (o) => ((t * 0.7 + o) % 3.2 < 0.12 ? 0.12 : 1);
      eyes.forEach((e, i) => e.scale.set(1, blink(i < 2 ? 0 : 1.3), 1));
      big.rotation.z = Math.sin(t * 0.9) * 0.05; small.position.y = 0.45 + Math.abs(Math.sin(t * 1.6)) * 0.05;
      bulb.scale.setScalar(1 + Math.sin(t * 17) * Math.sin(t * 3.1) * 0.04);
    },
  };
}

// III · an instrument panel with a coral signal trace (anonymized platform)
function platform() {
  const scene = new THREE.Scene();
  scene.backgroundNode = sky('#252d44', '#0f121d', -0.3, 0.6);
  // gauges at several depths
  const gauges = [];
  const gaugeDef = [[-0.75, 1.0, -3.2, 0.62], [0.85, 0.25, -4.6, 0.75], [-0.4, -0.9, -6.2, 0.95], [1.5, 2.2, -7.5, 0.9], [-1.9, 2.6, -8.8, 1.1]];
  for (const [x, y, z, r] of gaugeDef) {
    const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g);
    g.add(new THREE.Mesh(new THREE.CircleGeometry(r, 48), basic('#1b2133')));
    g.add(new THREE.Mesh(new THREE.TorusGeometry(r, 0.025, 6, 64), glowMat('#ff6363', 1.6)));
    const ticks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.02, 0.11, 0.01), basic('#e9f2ff'), 24);
    for (let i = 0; i < 24; i++) { const a = PI * 1.25 - (i / 23) * PI * 1.5; ticks.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82, 0.01), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, a - PI / 2)), new THREE.Vector3(1, i % 4 ? 1 : 1.7, 1))); }
    g.add(ticks);
    const needle = new THREE.Mesh(new THREE.BoxGeometry(0.03, r * 0.75, 0.01).translate(0, r * 0.37, 0.02), glowMat('#59d499', 2.2));
    g.add(needle); gauges.push(needle);
  }
  // the signal trace: a chain of glowing beads riding a travelling wave
  const traceMat = new THREE.MeshBasicNodeMaterial();
  const xi = float(instanceIndex).div(220.0);
  const xw = xi.mul(9.0).sub(4.5);
  const wave = sin(xw.mul(2.6).sub(time.mul(3.2))).mul(0.35).add(sin(xw.mul(7.1).sub(time.mul(5.3))).mul(0.12)).add(pow(max(sin(xw.mul(0.7).sub(time.mul(1.1))), 0.0), 18.0).mul(1.1));
  traceMat.positionNode = positionLocal.add(vec3(xw, wave.sub(0.2), -2.6));
  traceMat.colorNode = color('#ff6a6a').mul(mix(1.2, 3.5, smoothstep(0.5, 1.2, wave)));
  const trace = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), traceMat);
  trace.count = 220; trace.frustumCulled = false; scene.add(trace);
  // dense data bars in the distance
  const barMat = new THREE.MeshBasicNodeMaterial();
  const bi = float(instanceIndex);
  const col = bi.mod(26.0), row = floor(bi.div(26.0));
  const hgt = mx_noise_float(vec3(col.mul(0.35), row.mul(0.5), time.mul(0.6))).mul(0.5).add(0.55);
  barMat.positionNode = positionLocal.mul(vec3(1, hgt.mul(2.0), 1)).add(vec3(col.mul(0.34).sub(4.3), hgt.sub(2.6), row.mul(-0.6).sub(5.5)));
  barMat.colorNode = mix(color('#2c3a5c'), color('#59d499'), smoothstep(0.5, 1.0, hgt)).mul(1.3);
  const bars = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1, 0.22).translate(0, 0.5, 0), barMat);
  bars.count = 26 * 9; bars.frustumCulled = false; scene.add(bars);
  const grid = new THREE.GridHelper(30, 60, '#33415f', '#232c44'); grid.position.set(0, -2.6, -8); scene.add(grid);
  return { scene, update(t) { gauges.forEach((n, i) => { n.rotation.z = Math.sin(t * (0.6 + i * 0.23) + i) * 1.1; }); } };
}

// IV · modular console blocks with status lights (anonymized operations platform)
function operator() {
  const scene = new THREE.Scene();
  scene.backgroundNode = sky('#1d4a4a', '#0c1d24', -0.2, 0.6);
  scene.add(new THREE.HemisphereLight('#c9fff0', '#10282c', 1.4));
  const d = new THREE.DirectionalLight('#ffffff', 1.6); d.position.set(2, 4, 5); scene.add(d);
  const cells = [];
  for (let z = 0; z < 3; z++) for (let y = 0; y < 5; y++) for (let x = 0; x < 6; x++) cells.push([x, y, z]);
  const blocks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.62, 0.7), std('#f2fff9', { roughness: 0.55 }), cells.length);
  const pal = ['#e9fff6', '#c6f2e2', '#fff2e6', '#d9f0ff'];
  cells.forEach((c, i) => blocks.setColorAt(i, new THREE.Color(pal[(c[0] + c[1] + c[2]) % 4])));
  scene.add(blocks);
  const ledMat = new THREE.MeshBasicNodeMaterial();
  const li = float(instanceIndex);
  const scan = fract(time.mul(0.35).sub(li.mod(6.0).mul(0.08)).sub(floor(li.div(6.0)).mod(5.0).mul(0.05)));
  const on = step(0.82, scan).add(step(0.6, hash(instanceIndex.add(floor(time.mul(1.5)).toUint())))).min(1.0);
  ledMat.colorNode = select(hash(instanceIndex).greaterThan(0.2), color('#3ef0a6'), color('#ff6f7a')).mul(on.mul(3.0).add(0.2));
  const leds = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.1, 0.02), ledMat, cells.length);
  scene.add(leds);
  const m = new THREE.Matrix4();
  function place(t) {
    cells.forEach(([x, y, z], i) => {
      const shift = Math.sin(t * 0.5 + y * 1.3 + z) > 0.92 ? Math.sin(t * 2 + y) * 0.25 : 0;
      const px = -2.3 + x * 0.98 + (z % 2) * 0.4 + shift, py = -1.9 + y * 0.7 + Math.sin(t * 0.8 + i) * 0.02, pz = -3.2 - z * 2.6;
      blocks.setMatrixAt(i, m.makeTranslation(px, py, pz));
      leds.setMatrixAt(i, m.makeTranslation(px + 0.3, py + 0.16, pz + 0.36));
    });
    blocks.instanceMatrix.needsUpdate = true; leds.instanceMatrix.needsUpdate = true;
  }
  place(0);
  const floorM = new THREE.Mesh(new THREE.PlaneGeometry(20, 20).rotateX(-PI / 2), std('#123036', { roughness: 0.4, metalness: 0.4 }));
  floorM.position.set(0, -2.4, -8); scene.add(floorM);
  return { scene, update: place };
}

// V · a luminous electron probability cloud (hydrogen 3d_z²), teal and coral
function orbital() {
  const scene = new THREE.Scene();
  scene.backgroundNode = sky('#141b33', '#04060d', -0.4, 0.7).add(stars(normalWorld, 0.997).mul(0.5));
  const N = 52000;
  const arr = new Float32Array(N * 4);
  const r = rng(11);
  let n = 0;
  // rejection-sample |psi_320|^2 ∝ r^4 e^{-2r/3} (3cos²θ-1)²  (Bohr units)
  while (n < N) {
    const x = (r() - 0.5) * 36, y = (r() - 0.5) * 36, z = (r() - 0.5) * 36;
    const rr = Math.hypot(x, y, z) || 1e-6, ct = y / rr, ang = 3 * ct * ct - 1;
    const dens = Math.pow(rr, 4) * Math.exp((-2 * rr) / 3) * ang * ang;
    if (r() * 160 < dens) { arr.set([x * 0.17, y * 0.17, z * 0.17, ang > 0 ? 1 : 0], n * 4); n++; }
  }
  const attr = new THREE.InstancedBufferAttribute(arr, 4);
  const a = instancedBufferAttribute(attr);
  const mat = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  mat.positionNode = a.xyz;
  const tw = sin(time.mul(2.0).add(hash(instanceIndex).mul(40.0))).mul(0.35).add(0.75);
  mat.colorNode = mix(color('#ff6b6b'), color('#5fe0da'), a.w).mul(tw);
  mat.scaleNode = float(0.034);
  mat.opacityNode = pow(one.sub(smoothstep(0.0, 0.5, length(uv().sub(0.5)))), 1.5).mul(0.55);
  const cloud = new THREE.Sprite(mat);
  cloud.count = N; cloud.frustumCulled = false;
  const g = new THREE.Group(); g.position.set(0, 0.3, -5.2); g.add(cloud); scene.add(g);
  const nucleus = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 10), glowMat('#fff6e0', 5));
  g.add(nucleus);
  return { scene, update(t) { g.rotation.set(0.35 + Math.sin(t * 0.2) * 0.15, t * 0.22, 0.1); } };
}

// VI · the workbench: double espresso, a tiny prototype running on a screen
function lab() {
  const scene = new THREE.Scene();
  scene.backgroundNode = sky('#5a3b30', '#2a1d1c', -0.3, 0.5);
  scene.add(new THREE.HemisphereLight('#ffe2c8', '#3a2420', 1.2));
  const lamp = new THREE.SpotLight('#ffd09a', 60, 14, 0.7, 0.6); lamp.position.set(-1.6, 2.6, -2.6); lamp.target.position.set(0, -1.5, -4.2); scene.add(lamp, lamp.target);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), std('#7a5444'));
  wall.position.set(0, 1, -7.2); scene.add(wall);
  const winMat = new THREE.MeshBasicNodeMaterial();
  winMat.colorNode = mix(color('#ffb48a'), color('#ffe3c2'), uv().y).mul(1.6);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.8), winMat); win.position.set(1.7, 1.6, -7.15); scene.add(win);
  for (const [x, y, w, h] of [[1.7, 1.6, 0.08, 1.8], [1.7, 1.6, 2.4, 0.08]]) { const bar = new THREE.Mesh(new THREE.PlaneGeometry(w, h), basic('#5b3b30')); bar.position.set(x, y, -7.14); scene.add(bar); }
  const pegs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 6).rotateX(PI / 2), std('#c9a184'), 80);
  for (let i = 0; i < 80; i++) pegs.setMatrixAt(i, new THREE.Matrix4().makeTranslation(-3.4 + (i % 10) * 0.38, 0.4 + Math.floor(i / 10) * 0.38, -7.1));
  scene.add(pegs);
  const noteCols = ['#ffe680', '#ff9fb8', '#9fe8d0', '#c9b8ff'];
  noteCols.forEach((c, i) => { const n = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.45), basic(c)); n.position.set(-2.9 + i * 0.6, 2.7 - (i % 2) * 0.2, -7.0); n.rotation.z = (i - 1.5) * 0.08; scene.add(n); });
  const desk = new THREE.Mesh(new THREE.BoxGeometry(6, 0.18, 2.4), std('#c08a5c', { roughness: 0.7 }));
  desk.position.set(0, -1.7, -4.4); scene.add(desk);
  // monitor running a tiny prototype (a bouncing ball between two paddles)
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.15, 0.12), std('#e9e2da'));
  body.position.set(0.9, -0.85, -5.1); scene.add(body);
  const scr = new THREE.MeshBasicNodeMaterial();
  const su = uv();
  const tri = (x) => abs(fract(x).mul(2.0).sub(1.0));
  const ball = vec2(tri(time.mul(0.37)).mul(0.86).add(0.07), tri(time.mul(0.53)).mul(0.8).add(0.1));
  const dBall = length(su.sub(ball).mul(vec2(1.5, 1.0)));
  const padL = step(abs(su.x.sub(0.04)), 0.015).mul(step(abs(su.y.sub(ball.y)), 0.12));
  const padR = step(abs(su.x.sub(0.96)), 0.015).mul(step(abs(su.y.sub(ball.y.mul(0.8).add(0.1))), 0.12));
  const scan = sin(su.y.mul(240.0)).mul(0.06).add(0.94);
  scr.colorNode = mix(color('#1d2b3a'), color('#7dffcf'), max(step(dBall, 0.035), max(padL, padR))).mul(scan).mul(1.6);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.95), scr); screen.position.set(0.9, -0.85, -5.03); scene.add(screen);
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.5, 0.15), std('#d9d0c8')); stand.position.set(0.9, -1.5, -5.15); scene.add(stand);
  // double shot: two cups with steam
  const steamMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const nn = mx_noise_float(vec3(su.x.mul(3.0), su.y.mul(2.5).sub(time.mul(0.6)), 1.7));
  steamMat.colorNode = color('#fff6ee');
  steamMat.opacityNode = smoothstep(0.0, 0.3, su.y).mul(one.sub(smoothstep(0.55, 1.0, su.y))).mul(one.sub(smoothstep(0.1, 0.45, abs(su.x.sub(0.5).add(nn.mul(0.2)))))).mul(0.5);
  for (const x of [-1.55, -0.95]) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.3, 20), std('#fffaf4')); cup.position.set(x, -1.46, -3.8); scene.add(cup);
    const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.18, 20).rotateX(-PI / 2), basic('#5a3122')); coffee.position.set(x, -1.32, -3.8); scene.add(coffee);
    const st = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 1.0), steamMat); st.position.set(x, -0.8, -3.8); scene.add(st);
  }
  // prototype cubes: some graduate (rise, glow), some die cheap (shrink)
  const cubes = [0, 1, 2, 3, 4].map((i) => { const c = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), std(['#ff6363', '#cf2f98', '#ffd166', '#59d499', '#7cc8ff'][i], { emissive: '#ff8a7a', emissiveIntensity: 0 })); scene.add(c); return c; });
  const lampHead = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.4, 20, 1, true), std('#ff8a7a', { side: THREE.DoubleSide }));
  lampHead.position.set(-1.6, 1.0, -4.6); lampHead.rotation.z = 0.5; scene.add(lampHead);
  const bulbL = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), glowMat('#fff0c8', 4)); bulbL.position.set(-1.55, 0.85, -4.6); scene.add(bulbL);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.6, 8), std('#ff8a7a')); arm.position.set(-1.9, -0.35, -4.7); arm.rotation.z = -0.12; scene.add(arm);
  return {
    scene,
    update(t) {
      cubes.forEach((c, i) => {
        const ph = (t * 0.25 + i / 5) % 1, grad = i % 2 === 0;
        c.position.set(-0.4 + i * 0.32 - 0.3, -1.45 + (grad ? ph * 2.2 : 0.11), -3.6 - (i % 2) * 0.35);
        const s = grad ? 1 : Math.max(0.01, 1 - ph * 1.1);
        c.scale.setScalar(s); c.rotation.set(t * 0.6 + i, t * 0.8, 0);
        c.material.emissiveIntensity = grad ? ph * 2.5 : 0;
      });
    },
  };
}
