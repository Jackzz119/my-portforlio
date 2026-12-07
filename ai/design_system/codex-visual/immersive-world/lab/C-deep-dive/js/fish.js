// GPU fish: 32,768 boids in TSL compute.
// WebGPU: a spatial hash grid built every frame with atomics (clear -> bin -> steer),
// so each fish only checks the 27 cells around it instead of every other fish.
// WebGL2 fallback: same kernel without the neighbour pass (no atomics there).
// Biome schools mill around their reef until it wakes, then swim into the title.
import * as THREE from 'three/webgpu';
import {
  Fn, instancedArray, instanceIndex, uniform, uniformArray, uint, int, float, vec3, vec4, ivec3, uvec3,
  floor, min, max, dot, length, normalize, cross, mix, clamp, exp, sin, cos, hash, If, Loop, Continue,
  atomicAdd, atomicStore, atomicLoad, positionGeometry, normalGeometry, varying, cameraPosition, smoothstep, abs, vec2,
} from 'three/tsl';
import { U, fmod } from './shared.js';
import { COUNTS } from './config.js';

const CELL = 1.6;
const TABLE = 1 << 16;
const CAP = 8;

function fishGeometry() {
  // z = forward. rings: [z, half height, half width]
  const rings = [[0.3, 0.07, 0.045], [0.06, 0.115, 0.06], [-0.2, 0.08, 0.04], [-0.36, 0.03, 0.016]];
  const ring = ([z, h, w]) => [[0, h, z], [w, 0, z], [0, -h, z], [-w, 0, z]];
  const R = rings.map(ring);
  const nose = [0, 0, 0.5];
  const tris = [];
  for (let k = 0; k < 4; k++) tris.push(nose, R[0][(k + 1) % 4], R[0][k]);
  for (let r = 0; r < R.length - 1; r++) {
    for (let k = 0; k < 4; k++) {
      const a = R[r][k], b = R[r][(k + 1) % 4], c = R[r + 1][k], d = R[r + 1][(k + 1) % 4];
      tris.push(a, b, c, b, d, c);
    }
  }
  const t0 = [0, 0, -0.34], ft = [0, 0.17, -0.52], fb = [0, -0.17, -0.52];
  tris.push(t0, ft, fb, t0, fb, ft); // tail fin, both sides
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3));
  g.computeVertexNormals();
  return g;
}

export function createFish({ useGrid, targets, colors }) {
  const N = COUNTS.fish, S = COUNTS.school, NB = COUNTS.biomeSchools;
  const pos = instancedArray(N, 'vec4').setName('fishPos'); // xyz, w = swim phase
  const vel = instancedArray(N, 'vec4').setName('fishVel');
  const head = instancedArray(N, 'vec4').setName('fishHead'); // xyz heading, w glow
  const tgt = instancedArray(targets, 'vec4').setName('fishTarget');
  const v4 = (n) => Array.from({ length: n }, () => new THREE.Vector4());
  const uHome = uniformArray(v4(NB + 1), 'vec4'); // xyz centre, w orbit radius
  const uMode = uniformArray(v4(NB + 1), 'vec4'); // x formation, y wake, z orbit dir, w vertical spread
  const uTextC = uniformArray(v4(NB), 'vec4'); // xyz centre, w scale
  const uTextR = uniformArray(v4(NB), 'vec4');
  const uTextU = uniformArray(v4(NB), 'vec4');
  const uColor = uniformArray(colors.map((c) => new THREE.Vector4(c.r, c.g, c.b, 1)), 'vec4');
  const uRule = uniform(new THREE.Vector4(1.1, 0.55, 0.32, CELL * CELL)); // separation, alignment, cohesion, r^2

  const schoolOf = (i) => min(i.div(uint(S)), uint(NB));
  const cellOf = (p) => ivec3(floor(p.div(CELL)));
  const hashCell = (c) => {
    const u = uvec3(c.add(ivec3(4096)));
    return u.x.mul(uint(73856093)).bitXor(u.y.mul(uint(19349663))).bitXor(u.z.mul(uint(83492791))).bitAnd(uint(TABLE - 1));
  };

  const init = Fn(() => {
    const i = instanceIndex;
    const h = uHome.element(schoolOf(i));
    const a = hash(i).mul(6.2832);
    const r = hash(i.add(11)).mul(0.9).add(0.35).mul(h.w);
    const p = h.xyz.add(vec3(cos(a).mul(r), hash(i.add(23)).sub(0.5).mul(7.0), sin(a).mul(r)));
    const t = vec3(sin(a).negate(), 0, cos(a)).mul(2.5);
    pos.element(i).assign(vec4(p, hash(i.add(5)).mul(6.28)));
    vel.element(i).assign(vec4(t, 0));
    head.element(i).assign(vec4(normalize(t), 0.3));
  })().compute(N, [64]).setName('fishInit');

  let clearGrid = null, binGrid = null;
  let gridCount = null, gridItems = null;
  if (useGrid) {
    gridCount = instancedArray(TABLE, 'uint').toAtomic().setName('gridCount');
    gridItems = instancedArray(TABLE * CAP, 'uint').setName('gridItems');
    clearGrid = Fn(() => {
      atomicStore(gridCount.element(instanceIndex), uint(0));
    })().compute(TABLE, [256]).setName('gridClear');
    binGrid = Fn(() => {
      const i = instanceIndex;
      const h = hashCell(cellOf(pos.element(i).xyz)).toVar();
      const slot = atomicAdd(gridCount.element(h), uint(1)).toVar();
      If(slot.lessThan(uint(CAP)), () => {
        gridItems.element(h.mul(uint(CAP)).add(slot)).assign(i);
      });
    })().compute(N, [64]).setName('gridBin');
  }

  const steer = Fn(() => {
    const i = instanceIndex;
    const s = schoolOf(i).toVar();
    const P = pos.element(i);
    const V = vel.element(i);
    const Hd = head.element(i);
    const p = P.xyz.toVar();
    const v = V.xyz.toVar();
    const dt = U.dt;
    const t = U.time;
    const home = uHome.element(s);
    const mode = uMode.element(s);
    const seed = hash(i.add(977));
    const acc = vec3(0).toVar();

    if (useGrid) {
      const sep = vec3(0).toVar();
      const ali = vec3(0).toVar();
      const coh = vec3(0).toVar();
      const cnt = float(0).toVar();
      const c = cellOf(p).toVar();
      Loop({ start: int(-1), end: int(2), type: 'int', name: 'gz', condition: '<' }, ({ gz }) => {
        Loop({ start: int(-1), end: int(2), type: 'int', name: 'gy', condition: '<' }, ({ gy }) => {
          Loop({ start: int(-1), end: int(2), type: 'int', name: 'gx', condition: '<' }, ({ gx }) => {
            const h = hashCell(c.add(ivec3(gx, gy, gz))).toVar();
            const n = min(atomicLoad(gridCount.element(h)), uint(CAP)).toVar();
            Loop({ start: uint(0), end: n, type: 'uint', name: 'gk', condition: '<' }, ({ gk }) => {
              const j = gridItems.element(h.mul(uint(CAP)).add(gk)).toVar();
              If(j.equal(i), () => { Continue(); });
              const q = pos.element(j).xyz.toVar();
              const d = p.sub(q).toVar();
              const d2 = dot(d, d).toVar();
              If(d2.lessThan(uRule.w).and(d2.greaterThan(0.0001)), () => {
                sep.addAssign(d.div(d2.add(0.05)));
                If(schoolOf(j).equal(s), () => {
                  ali.addAssign(vel.element(j).xyz);
                  coh.addAssign(q);
                  cnt.addAssign(1.0);
                });
              });
            });
          });
        });
      });
      acc.addAssign(sep.mul(uRule.x));
      If(cnt.greaterThan(0.0), () => {
        acc.addAssign(ali.div(cnt).sub(v).mul(uRule.y));
        acc.addAssign(coh.div(cnt).sub(p).mul(uRule.z));
      });
    } else {
      // no neighbour data: a little per-fish wobble keeps the school from looking rigid
      acc.addAssign(vec3(sin(t.mul(1.3).add(seed.mul(40.0))), cos(t.mul(1.1).add(seed.mul(23.0))), sin(t.mul(0.9).add(seed.mul(17.0)))).mul(1.2));
    }

    // milling: swim a thick torus around the school's home
    const toHome = p.sub(home.xyz);
    const rxz = max(length(vec2(toHome.x, toHome.z)), 0.001);
    const radial = vec3(toHome.x, 0, toHome.z).div(rxz);
    const tangent = vec3(radial.z.negate(), 0, radial.x).mul(mode.z);
    const prefR = home.w.mul(seed.mul(0.75).add(0.55));
    const prefY = home.y.add(sin(seed.mul(6.283).add(t.mul(0.21))).mul(mode.w));
    const desired = tangent.mul(seed.mul(1.4).add(2.4))
      .add(radial.mul(prefR.sub(rxz).mul(0.5)))
      .add(vec3(0, prefY.sub(p.y).mul(0.45), 0));
    const roam = desired.sub(v).mul(0.85);

    // formation: each biome fish owns one point of its title
    const sb = min(s, uint(NB - 1));
    const tc = uTextC.element(sb);
    const tr = uTextR.element(sb).xyz;
    const tu = uTextU.element(sb).xyz;
    const fw = cross(tr, tu);
    const tg = tgt.element(i);
    const shimmer = tu.mul(sin(t.mul(2.1).add(seed.mul(30.0))).mul(0.018)).add(fw.mul(cos(t.mul(1.7).add(seed.mul(20.0))).mul(0.06)));
    const T = tc.xyz.add(tr.mul(tg.x.mul(tc.w))).add(tu.mul(tg.y.mul(tc.w))).add(fw.mul(tg.z)).add(shimmer);
    const f = clamp(mode.x.mul(1.7).sub(tg.w.mul(0.7)), 0.0, 1.0).toVar();
    const toT = T.sub(p);
    const dT = length(toT).toVar();
    const desiredT = toT.div(max(dT, 0.001)).mul(min(dT.mul(2.6), 12.0)).add(tr.mul(smoothstep(1.2, 0.0, dT).mul(0.2)));
    const form = desiredT.sub(v).mul(4.5);
    acc.assign(mix(acc.add(roam), form.add(acc.mul(0.12)), f));

    // the player's light scatters them
    const dp = p.sub(U.player);
    const pd = length(dp).toVar();
    const pspeed = length(U.playerVel);
    const fleeR = float(3.2).add(pspeed.mul(0.32));
    const fleeBoost = float(0).toVar();
    If(pd.lessThan(fleeR), () => {
      const k = float(1).sub(pd.div(fleeR));
      acc.addAssign(dp.div(max(pd, 0.05)).mul(k.mul(k).mul(32.0).mul(float(1).sub(f.mul(0.75)))));
      fleeBoost.assign(k.mul(7.0));
    });
    // stay between the basin floor and the surface
    acc.addAssign(vec3(0, smoothstep(-40.0, -45.0, p.y).mul(9.0).sub(smoothstep(-5.0, -1.5, p.y).mul(9.0)), 0));

    v.addAssign(acc.mul(dt));
    const sp = length(v).toVar();
    const maxS = mix(6.5, 12.0, f).add(fleeBoost);
    const minS = mix(1.7, 0.0, f);
    v.assign(v.div(max(sp, 0.0001)).mul(clamp(sp, minS, maxS)));
    p.addAssign(v.mul(dt));

    const hv = normalize(v.add(vec3(0.0001, 0.0, 0.0)));
    const settle = f.mul(smoothstep(1.6, 0.2, dT));
    const hT = normalize(mix(hv, tr, settle.mul(0.9)));
    const hN = normalize(mix(Hd.xyz, hT, float(1).sub(exp(dt.mul(-7.0)))));
    const glow = mix(0.2, 1.0, f).add(smoothstep(9.0, 0.0, pd).mul(0.55)).add(mode.y.mul(0.15));
    const phase = P.w.add(dt.mul(sp.mul(2.4).add(5.0)));
    pos.element(i).assign(vec4(p, fmod(phase, float(628.3))));
    vel.element(i).assign(vec4(v, settle));
    head.element(i).assign(vec4(hN, glow));
  })().compute(N, [64]).setName('fishSteer');

  // ---- render ----
  const Pa = pos.toAttribute();
  const Ha = head.toAttribute();
  const Va = vel.toAttribute();
  const lp = positionGeometry; // raw geometry (positionLocal is rewritten by positionNode)
  const along = lp.z.add(0.5); // 0 tail .. 1 nose
  const tailW = float(1).sub(along).pow(2.0);
  const sway = sin(Pa.w.sub(lp.z.mul(5.5))).mul(tailW.mul(0.26).add(0.025));
  const size = hash(instanceIndex.add(4242)).mul(0.15).add(0.24).mul(mix(1.0, 0.6, Va.w));
  const fwd = normalize(Ha.xyz);
  const right = normalize(cross(vec3(0, 1, 0), fwd).add(vec3(0.0001, 0, 0)));
  const up = cross(fwd, right);
  const world = Pa.xyz.add(right.mul(lp.x.add(sway)).add(up.mul(lp.y)).add(fwd.mul(lp.z)).mul(size));
  const nW = normalize(right.mul(normalGeometry.x).add(up.mul(normalGeometry.y)).add(fwd.mul(normalGeometry.z)));
  const school = min(instanceIndex.div(uint(S)), uint(NB));
  const accent = uColor.element(school).xyz;
  const glow = Ha.w;
  const viewDir = normalize(cameraPosition.sub(world));
  const flash = max(dot(nW, viewDir), 0.0).pow(5.0);
  const side = smoothstep(0.02, 0.04, abs(lp.x)); // flanks carry the lateral glow line
  const nose = smoothstep(0.3, 0.45, lp.z);
  const col = accent.mul(glow.mul(2.6).mul(side.mul(0.6).add(0.4).add(nose.mul(0.8))).mul(U.bio.mul(0.65).add(0.35)))
    .add(vec3(0.7, 0.82, 0.95).mul(flash.mul(0.55).mul(float(1.15).sub(glow.min(1.0)))))
    .add(accent.mul(0.03));
  const mat = new THREE.MeshBasicNodeMaterial();
  mat.positionNode = world;
  mat.colorNode = varying(col, 'vFishCol');
  const mesh = new THREE.Mesh(fishGeometry(), mat);
  mesh.count = N;
  mesh.frustumCulled = false;

  return {
    mesh, count: N, useGrid,
    passes: useGrid ? 3 : 1,
    init(renderer) { renderer.compute(init); },
    update(renderer) {
      if (useGrid) renderer.compute([clearGrid, binGrid, steer]);
      else renderer.compute(steer);
    },
    setHome(k, x, y, z, radius, dir = 1, spread = 3) {
      uHome.array[k].set(x, y, z, radius);
      uMode.array[k].z = dir;
      uMode.array[k].w = spread;
    },
    setMode(k, formation, wake) {
      uMode.array[k].x = formation;
      uMode.array[k].y = wake;
    },
    setText(k, c, r, u, scale) {
      uTextC.array[k].set(c.x, c.y, c.z, scale);
      uTextR.array[k].set(r.x, r.y, r.z, 0);
      uTextU.array[k].set(u.x, u.y, u.z, 0);
    },
    rule: uRule,
  };
}
