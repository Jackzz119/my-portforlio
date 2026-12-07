// 100k+ drifting petals, simulated entirely on the GPU with a TSL compute shader:
// curl-ish noise wind, flutter, a soft swirl around the visitor, landing on the mirror
// pool / arcade floor, and wrap-around so the air around you is always full.
import * as THREE from 'three/webgpu';
import {
  Fn, If, instancedArray, instanceIndex, uniform, vec2, vec3, vec4, float, color, hash, time, sin, mix, smoothstep, step,
  length, floor, fract, abs, min, uv, positionLocal, positionWorld, cameraPosition, rotate, select, mx_noise_vec3,
} from 'three/tsl';
import { RING } from './layout.js';
import { U } from './palette.js';

const SPAN = 150, TOP = 26, BOTTOM = -20;

export function createPetals({ renderer, scene, count }) {
  const pos = instancedArray(count, 'vec4'); // xyz + life (s)
  const vel = instancedArray(count, 'vec4'); // xyz + seed (+2 while resting)
  const uCenter = uniform(new THREE.Vector3(0, 0, 18));
  const uDt = uniform(1 / 60);
  const uSeed = uniform(0);
  const uWind = uniform(new THREE.Vector3(0.55, 0, -0.35));

  const init = Fn(() => {
    const i = instanceIndex;
    const r1 = hash(i), r2 = hash(i.add(7919)), r3 = hash(i.add(104729)), r4 = hash(i.add(1299709)), r5 = hash(i.add(15485863));
    pos.element(i).assign(vec4(r1.sub(0.5).mul(SPAN), mix(BOTTOM + 4, TOP, r2), r3.sub(0.5).mul(SPAN).add(18), r4.mul(45)));
    vel.element(i).assign(vec4(0, -0.4, 0, r5.mul(0.999)));
  })().compute(count);

  const step1 = Fn(() => {
    const i = instanceIndex;
    const P = pos.element(i), V = vel.element(i);
    const p = P.xyz.toVar(), life = P.w.toVar(), v = V.xyz.toVar(), w = V.w.toVar();
    const seed = fract(w);
    life.subAssign(uDt);
    If(w.greaterThan(1.5), () => {
      p.addAssign(vec3(uWind.x, 0, uWind.z).mul(uDt.mul(0.06))); // resting petals drift a little
    }).Else(() => {
      const n = mx_noise_vec3(p.mul(0.035).add(vec3(time.mul(0.05), time.mul(0.021), time.mul(-0.03))));
      const flutter = sin(time.mul(2.3).add(seed.mul(61.0))).mul(0.35);
      const target = uWind.add(n.mul(vec3(1.5, 0.55, 1.5))).add(vec3(0, flutter.sub(0.42).sub(seed.mul(0.2)), 0)).toVar();
      const d = p.sub(uCenter.add(vec3(0, 1.0, 0)));
      const dl = length(d).max(0.001);
      const k = float(1).sub(smoothstep(0.5, 3.8, dl));
      target.addAssign(vec3(d.z.negate(), 0, d.x).div(dl).mul(k.mul(2.4)).add(d.div(dl).mul(k.mul(1.1))).add(vec3(0, k.mul(0.9), 0)));
      v.assign(mix(v, target, min(uDt.mul(1.7), 1.0)));
      p.addAssign(v.mul(uDt));
      const r = length(p.xz);
      If(r.lessThan(RING.poolR - 0.3).and(p.y.lessThan(RING.waterY + 0.02)), () => {
        p.assign(vec3(p.x, RING.waterY + 0.012, p.z));
        w.assign(seed.add(2.0));
        life.assign(min(life, seed.mul(16.0).add(16.0)));
      }).ElseIf(r.greaterThan(RING.rimR).and(r.lessThan(RING.floorOut)).and(p.y.lessThan(0.02)).and(p.y.greaterThan(-0.5)), () => {
        p.assign(vec3(p.x, 0.014, p.z));
        w.assign(seed.add(2.0));
        life.assign(min(life, seed.mul(8.0).add(6.0)));
      });
    });
    // keep the cloud of petals centred on the visitor (horizontal wrap)
    const rel = p.xz.sub(uCenter.xz);
    const wrapped = rel.sub(floor(rel.div(SPAN).add(0.5)).mul(SPAN));
    p.assign(vec3(uCenter.x.add(wrapped.x), p.y, uCenter.z.add(wrapped.y)));
    If(life.lessThan(0.0).or(p.y.lessThan(BOTTOM)), () => {
      const fi = i.toFloat();
      const h1 = hash(fi.add(uSeed)), h2 = hash(fi.mul(3.0).add(uSeed).add(17.0)), h3 = hash(fi.mul(7.0).add(uSeed).add(31.0));
      p.assign(vec3(uCenter.x.add(h1.sub(0.5).mul(SPAN)), mix(TOP - 10, TOP, h2), uCenter.z.add(h3.sub(0.5).mul(SPAN))));
      life.assign(h2.mul(30.0).add(30.0));
      w.assign(seed);
      v.assign(vec3(0, -0.3, 0));
    });
    P.assign(vec4(p, life));
    V.assign(vec4(v, w));
  })().compute(count);

  // render: one instanced quad per petal, shaped and coloured in the fragment shader
  const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  const PA = pos.toAttribute(), VA = vel.toAttribute();
  const seed = fract(VA.w);
  const resting = step(1.5, VA.w);
  const size = mix(0.06, 0.12, seed);
  const spin = time.mul(mix(0.6, 1.9, seed)).add(seed.mul(40.0));
  const rot = mix(vec3(spin, time.mul(0.7).add(seed.mul(17.0)), sin(spin.mul(0.7)).mul(0.6)), vec3(-Math.PI / 2, 0, seed.mul(6.283)), resting);
  mat.positionNode = rotate(positionLocal.mul(size), rot).add(PA.xyz);
  const q = uv().sub(0.5).mul(2.0);
  const taper = mix(0.42, 1.0, smoothstep(-1.0, 0.35, q.y));
  const e = length(vec2(q.x.div(taper), q.y));
  const notch = step(q.y, abs(q.x).mul(1.4).add(0.74));
  const fade = float(1).sub(smoothstep(28.0, 62.0, length(positionWorld.sub(cameraPosition))));
  mat.opacityNode = float(1).sub(smoothstep(0.86, 1.0, e)).mul(notch).mul(fade);
  mat.alphaTest = 0.45;
  const c = select(seed.lessThan(0.38), color('#ffb3c8'), select(seed.lessThan(0.58), color('#ff9f90'), select(seed.lessThan(0.74), color('#dcc0ff'), select(seed.lessThan(0.88), color('#ffe6a0'), color('#b6f0d6')))));
  mat.colorNode = c.mul(mix(0.8, 1.12, smoothstep(-1.0, 0.8, q.y))).mul(U.petalGlow.mul(1.3).add(1.0));

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.count = count;
  mesh.frustumCulled = false;
  scene.add(mesh);

  return {
    count, mesh,
    init() { renderer.compute(init); },
    update(dt, center) {
      uDt.value = Math.min(dt, 1 / 20);
      uCenter.value.copy(center);
      uSeed.value = Math.random() * 1000;
      renderer.compute(step1);
    },
  };
}
