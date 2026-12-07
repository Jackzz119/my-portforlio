// Marine snow: ~1M particles advected by a TSL compute kernel on the GPU.
// They sink, drift with the current, get shoved and swirled by the player's wake,
// and the disturbed ones flash with bioluminescence (like real dinoflagellates).
import * as THREE from 'three/webgpu';
import {
  Fn, instancedArray, instanceIndex, hash, uniform, vec3, vec4, float, sin, cos, length, normalize, cross,
  dot, max, min, mix, exp, smoothstep, If, uv, positionLocal, cameraPosition, varying, step, select,
} from 'three/tsl';
import { U, fmod } from './shared.js';
import { WORLD } from './config.js';

export function createSnow(count) {
  const B = WORLD.snowBox;
  const pos = instancedArray(count, 'vec4').setName('snowPos'); // xyz, w = seed
  const vel = instancedArray(count, 'vec4').setName('snowVel'); // xyz, w = agitation (glow)
  const uCurrent = uniform(new THREE.Vector3(0.06, 0, -0.035));
  const uWake = uniform(new THREE.Vector3(3.2, 7.0, 2.4)); // radius, push, swirl

  const init = Fn(() => {
    const i = instanceIndex;
    const r = vec3(hash(i), hash(i.add(7919)), hash(i.add(104729)));
    pos.element(i).assign(vec4(r.mul(B), hash(i.add(31337))));
    vel.element(i).assign(vec4(0));
  })().compute(count, [256]).setName('snowInit');

  const update = Fn(() => {
    const i = instanceIndex;
    const P = pos.element(i);
    const V = vel.element(i);
    const p = P.xyz.toVar();
    const v = V.xyz.toVar();
    const seed = P.w;
    const agit = V.w.toVar();
    const t = U.time;
    const dt = U.dt;
    const drift = vec3(
      sin(t.mul(0.21).add(p.y.mul(0.17)).add(seed.mul(6.283))).mul(0.12).add(uCurrent.x),
      seed.mul(0.09).add(0.025).negate(),
      cos(t.mul(0.17).add(p.x.mul(0.13)).add(seed.mul(4.1))).mul(0.12).add(uCurrent.z),
    );
    // nearest periodic image of this particle relative to the player
    const d = fmod(p.sub(U.player).add(B * 0.5), float(B)).sub(B * 0.5).toVar();
    const dist = length(d);
    const pv = U.playerVel;
    const speed = length(pv);
    const R = uWake.x.add(speed.mul(0.13));
    If(dist.lessThan(R), () => {
      const f = float(1).sub(dist.div(R));
      const away = d.div(max(dist, 0.05));
      const swirl = cross(pv.div(max(speed, 0.1)), away);
      const push = away.mul(f.mul(f).mul(uWake.y.add(speed.mul(0.8))))
        .add(pv.mul(f.mul(1.3)))
        .add(swirl.mul(f.mul(uWake.z).mul(speed.mul(0.25).add(0.5))));
      v.addAssign(push.mul(dt));
      agit.assign(max(agit, f.mul(min(speed.mul(0.1).add(0.3), 1.0))));
    });
    v.assign(mix(v, drift, float(1).sub(exp(dt.mul(-0.9)))));
    p.addAssign(v.mul(dt));
    pos.element(i).assign(vec4(fmod(p, float(B)), seed));
    vel.element(i).assign(vec4(v, agit.mul(exp(dt.mul(-0.65)))));
  })().compute(count, [256]).setName('snowUpdate');

  // ---- render: camera-facing quads, stretched into streaks by relative speed ----
  const P = pos.toAttribute();
  const V = vel.toAttribute();
  const center = fmod(P.xyz.sub(cameraPosition).add(B * 0.5), float(B)).sub(B * 0.5).add(cameraPosition);
  const toCam = cameraPosition.sub(center);
  const dist = length(toCam);
  const viewDir = toCam.div(max(dist, 0.001));
  const vrel = V.xyz.sub(U.playerVel);
  const vperp = vrel.sub(viewDir.mul(dot(vrel, viewDir)));
  const vlen = length(vperp);
  const axisA = select(vlen.greaterThan(0.05), vperp.div(max(vlen, 0.0001)), U.camRight);
  const axisB = normalize(cross(viewDir, axisA));
  const big = step(0.955, P.w);
  const baseSize = mix(0.024, 0.05, big);
  const size = max(baseSize, dist.mul(U.pixelAngle).mul(1.35));
  const coverage = baseSize.div(size).pow(2.0);
  const streak = min(vlen.mul(0.026), 1.2);

  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  mat.fog = false;
  mat.positionNode = center.add(axisA.mul(positionLocal.x.mul(size.add(streak)))).add(axisB.mul(positionLocal.y.mul(size)));

  const toP = center.sub(U.player);
  let col = U.snow.mul(U.snowK.add(U.playerLight.mul(0.9).div(dot(toP, toP).mul(0.12).add(1.0))));
  for (let k = 0; k < 6; k++) {
    const L = U.biomeLight.element(k);
    const C = U.biomeColor.element(k);
    const v = L.xyz.sub(center);
    col = col.add(C.xyz.mul(L.w).mul(0.14).div(dot(v, v).mul(0.03).add(1.0)));
  }
  col = col.add(U.plankton.mul(V.w.mul(V.w).mul(3.2)));
  const fade = exp(dist.mul(U.fogDensity).pow(2.0).negate())
    .mul(smoothstep(B * 0.5, B * 0.5 - 9.0, dist))
    .mul(smoothstep(0.6, 2.6, dist))
    .mul(smoothstep(0.1, -0.4, center.y));
  const energy = size.div(size.add(streak)).mul(0.65).add(0.35);
  const vCol = varying(col.mul(fade).mul(coverage).mul(energy).mul(mix(0.85, 1.1, big)), 'vSnowCol');
  const q = uv().sub(0.5).mul(2.0);
  mat.colorNode = vCol.mul(max(float(1).sub(dot(q, q)), 0.0).pow(1.6));

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.count = count;
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;

  return {
    mesh, count,
    init(renderer) { renderer.compute(init); },
    update(renderer) { renderer.compute(update); },
    setWake(radius, push, swirl) { uWake.value.set(radius, push, swirl); },
  };
}
