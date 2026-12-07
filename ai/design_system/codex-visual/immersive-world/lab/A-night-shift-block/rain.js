// GPU rain: every drop lives in a storage buffer and is advanced by a TSL compute shader each frame.
//
// Mechanism borrowed from three.js' webgpu_compute_particles_rain (r187): an orthographic camera renders
// the scene's top surfaces once into a float render target; the compute shader samples it to know where
// a drop meets the world. Extended here: the target also stores a surface-material id, so asphalt,
// puddles, roofs, metal and leaves each splash differently, and splashes are spawned/aged on the GPU too.

import * as THREE from 'three/webgpu';
import {
  Fn, If, instancedArray, instanceIndex, hash, uint, float, vec2, vec3, vec4, uniform, texture, uv, varying,
  sin, cos, sqrt, mix, smoothstep, step, clamp, abs, length, normalize, dot, positionGeometry, positionWorld,
  cameraPosition, select, floor, pow, distance,
} from 'three/tsl';
import { U, puddleMask } from './materials.js';
import { COL, LAYER } from './world.js';

export const RAIN_COUNT = 131072; // 2^17 drops, all simulated by compute every frame

const R = 16.5;      // rain column radius: covers the 22×22 plinth (half-diagonal 15.6) and spills a little past its edges
const TOP = 26.0;
const BOTTOM = -18.0;
const MAP = 40.0;    // collision map covers x,z ∈ [-20, 20]

// Approximate lighting for drops and splashes: the streetlight cone and the neon signs.
function makeLightAt() {
  const apex = vec3(7.0, 5.9, 5.2);
  const axis = normalize(vec3(0.5, -5.9, 0.7));
  const neons = [
    { p: [1.6, 3.1, 2.6], c: [1.0, 0.33, 0.33], r: 2.2, k: 1.0, on: U.on.cafe },
    { p: [4.6, 4.55, 2.6], c: [1.0, 0.33, 0.33], r: 1.6, k: 0.9, on: U.on.cafe },
    { p: [-3.6, 3.0, 2.6], c: [1.0, 0.68, 0.2], r: 2.0, k: 0.8, on: U.on.shop },
    { p: [4.5, 3.8, -6.1], c: [0.27, 0.88, 0.83], r: 2.4, k: 0.9, on: U.on.arcade },
    { p: [-6.4, 1.2, -9.6], c: [0.6, 0.95, 0.92], r: 1.6, k: 0.6, on: U.on.city },
  ];
  return Fn(([p]) => {
    const d = p.sub(apex);
    const dl = length(d);
    const cosA = dot(d.div(dl), axis);
    const cone = smoothstep(0.8, 0.9, cosA).mul(float(1.0).div(dl.mul(dl).mul(0.025).add(1.0))).mul(U.on.street).mul(mix(1.0, 0.15, U.dawn));
    const col = vec3(0.16, 0.185, 0.24).mul(mix(1.0, 1.5, U.dawn)).toVar();
    col.addAssign(vec3(1.0, 0.62, 0.3).mul(cone.mul(2.6)));
    for (const L of neons) {
      const dd = p.sub(vec3(...L.p));
      const f = float(1.0).div(dot(dd, dd).div(L.r * L.r).add(1.0));
      col.addAssign(vec3(...L.c).mul(f.mul(L.k)).mul(L.on).mul(mix(1.0, 0.4, U.dawn)));
    }
    const bb = p.sub(vec3(2.4, 8.75, -0.2));
    const fb = float(1.0).div(dot(bb, bb).div(14.0).add(1.0));
    col.addAssign(U.billboardTint.mul(fb.mul(0.9)).mul(U.on.billboard));
    return col;
  });
}

export function createRain({ renderer, world, count = RAIN_COUNT }) {
  const N = count;

  // ------------------------------------------------------------- collision map (rendered once: the block is static)
  const rt = new THREE.RenderTarget(512, 512, { type: THREE.HalfFloatType, depthBuffer: true });
  rt.texture.minFilter = THREE.NearestFilter;
  rt.texture.magFilter = THREE.NearestFilter;
  rt.texture.generateMipmaps = false;
  const colCam = new THREE.OrthographicCamera(-MAP / 2, MAP / 2, MAP / 2, -MAP / 2, 0.1, 100);
  colCam.position.y = 60;
  colCam.lookAt(0, 0, 0);
  const colScene = new THREE.Scene();
  const colMats = new Map();
  const colMat = (id, puddles) => {
    const key = puddles ? 'puddles' : id;
    if (colMats.has(key)) return colMats.get(key);
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
    m.fog = false;
    m.toneMapped = false;
    const h = positionWorld.y.add(20.0).div(60.0);
    const idNode = puddles
      ? select(puddleMask(positionWorld.xz).greaterThan(0.5), float(COL.PUDDLE), float(COL.STREET))
      : uniform(id);
    m.colorNode = vec4(h, idNode.add(0.5).div(8.0), 1.0, 1.0);
    colMats.set(key, m);
    return m;
  };
  for (const c of world.collidables) {
    c.mesh.updateWorldMatrix(true, false);
    const proxy = new THREE.Mesh(c.mesh.geometry, colMat(c.matId, c.puddles));
    proxy.matrixAutoUpdate = false;
    proxy.matrix.copy(c.mesh.matrixWorld);
    colScene.add(proxy);
  }
  function renderCollision() {
    const prevTarget = renderer.getRenderTarget();
    const prevColor = renderer.getClearColor(new THREE.Color());
    const prevAlpha = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(colScene, colCam);
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevColor, prevAlpha);
  }

  // ------------------------------------------------------------- buffers & uniforms
  const pos = instancedArray(N, 'vec4');   // xyz + fall speed
  const spl = instancedArray(N, 'vec4');   // splash xyz + age (0..1 alive, ≥1 dead)
  const meta = instancedArray(N, 'vec4');  // x: surface id · y: random · z: 1/lifetime
  const uDt = uniform(1 / 60);
  const uSeed = uniform(1);
  const uWind = uniform(0.9);
  const uSpawn = uniform(0.1);   // share of impacts that draw a splash (keeps the street legible)
  const uFall = uniform(1.0);
  const uDraw = uniform(1.0);    // share of drops drawn (dawn drizzle draws fewer; all are still simulated)
  const uAlpha = uniform(0.55);
  const uWidth = uniform(0.02);
  const uStreak = uniform(0.024); // streak length per unit of fall speed (≈ motion blur)
  const colTex = texture(rt.texture);

  const disc = (a, b) => {
    const ang = a.mul(Math.PI * 2.0);
    const r = sqrt(b).mul(R);
    return vec2(cos(ang).mul(r), sin(ang).mul(r));
  };

  const computeInit = Fn(() => {
    const i = instanceIndex;
    const r1 = hash(i);
    const r2 = hash(i.add(uint(40503)));
    const r3 = hash(i.add(uint(91283)));
    const r4 = hash(i.add(uint(17713)));
    const xz = disc(r1, r2);
    pos.element(i).assign(vec4(xz.x, mix(float(BOTTOM), float(TOP), r3), xz.y, mix(float(15.0), float(22.0), r4)));
    spl.element(i).assign(vec4(0.0, -50.0, 0.0, 2.0));
    meta.element(i).assign(vec4(0.0, hash(i.add(uint(7))), 2.0, 0.0));
  })().compute(N).setName('Rain init');

  const computeUpdate = Fn(() => {
    const i = instanceIndex;
    const p = pos.element(i);
    const s = spl.element(i);
    const m = meta.element(i);

    p.y = p.y.sub(p.w.mul(uFall).mul(uDt));
    p.x = p.x.add(uWind.mul(uDt));
    s.w = s.w.add(uDt.mul(m.z));

    const c = colTex.sample(vec2(p.x, p.z).add(MAP / 2).div(MAP));
    const floorY = c.x.mul(60.0).sub(20.0);
    const hitSurface = c.z.greaterThan(0.5).and(p.y.lessThan(floorY));
    const fellThrough = p.y.lessThan(BOTTOM);

    If(hitSurface, () => {
      const rs = hash(i.add(uint(uSeed).mul(uint(7919))));
      If(rs.lessThan(uSpawn), () => {
        const id = floor(c.y.mul(8.0));
        s.assign(vec4(p.x, floorY.add(0.012), p.z, 0.0));
        m.x = id;
        m.y = rs.div(uSpawn);
        m.z = select(id.equal(float(COL.PUDDLE)), float(1.35),
          select(id.equal(float(COL.STREET)), float(2.2),
            select(id.equal(float(COL.SIDEWALK)), float(2.6), float(3.0))));
      });
    });

    If(hitSurface.or(fellThrough), () => {
      const a = hash(i.add(uint(uSeed).mul(uint(9781))).add(uint(13)));
      const b = hash(i.add(uint(uSeed).mul(uint(6271))).add(uint(71)));
      const xz = disc(a, b);
      p.x = xz.x;
      p.z = xz.y;
      p.y = float(TOP).add(a.mul(2.0));
    });
  })().compute(N).setName('Rain update');

  const lightAt = makeLightAt();

  // ------------------------------------------------------------- drops: velocity-aligned streaks, billboarded around the fall axis
  const P = pos.toAttribute();
  const center = P.xyz;
  const toCam = cameraPosition.sub(center);
  const side = normalize(vec3(toCam.z, 0.0, toCam.x.negate()));
  const len = P.w.mul(uStreak);
  const fade = smoothstep(TOP + 2.0, TOP - 2.0, center.y)
    .mul(smoothstep(-14.0, -1.0, center.y))
    .mul(smoothstep(5.0, 13.0, distance(cameraPosition, center)));
  // invisible drops (dawn drizzle subset, faded near the lens) collapse to zero area: no fragments, no fill cost
  const keep = step(hash(instanceIndex.add(uint(3))), uDraw).mul(step(0.004, fade));
  // double-sided: the streak points down the fall axis, which flips the quad's winding relative to the camera
  const rainMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const along = positionGeometry.y.mul(len).mul(keep);
  rainMat.positionNode = center
    .add(side.mul(positionGeometry.x.mul(uWidth).mul(keep)))
    .add(vec3(along.mul(uWind.div(P.w)), along.mul(-1.0), 0.0));
  // a quarter of the drops are bright 'hero' streaks, the rest a fine haze
  const hero = select(hash(instanceIndex.add(uint(911))).greaterThan(0.75), float(1.6), float(0.38));
  const vLit = varying(lightAt(center).mul(hero));
  const vFade = varying(fade);
  {
    const st = uv();
    const across = abs(st.x.sub(0.5)).mul(2.0).oneMinus();
    const a = pow(across, 1.5).mul(pow(st.y, 1.4)).mul(vFade).mul(uAlpha);
    rainMat.colorNode = vec4(vLit, a);
  }
  const rainMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), rainMat);
  rainMesh.count = N;
  rainMesh.frustumCulled = false;
  rainMesh.layers.set(LAYER.RAIN);
  rainMesh.name = 'rain';

  // ------------------------------------------------------------- splashes
  const S = spl.toAttribute();
  const SM = meta.toAttribute();
  const age = S.w;
  const id = SM.x;
  const rnd = SM.y;
  const alive = step(age, 0.999);

  // ripple rings (asphalt, puddles, sidewalk) lying on the surface
  const isRing = id.equal(float(COL.STREET)).or(id.equal(float(COL.PUDDLE))).or(id.equal(float(COL.SIDEWALK)));
  const ringSize = select(id.equal(float(COL.PUDDLE)), float(0.5), select(id.equal(float(COL.SIDEWALK)), float(0.16), float(0.24))).mul(rnd.mul(0.5).add(0.75));
  const ringOn = alive.mul(select(isRing, float(1.0), float(0.0)));
  const ringGeo = new THREE.PlaneGeometry(1, 1);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  ringMat.positionNode = S.xyz.add(positionGeometry.mul(ringSize.mul(ringOn)));
  {
    const vAge = varying(age);
    const vPud = varying(select(id.equal(float(COL.PUDDLE)), float(1.0), float(0.0)));
    const vL = varying(lightAt(S.xyz));
    const r = length(uv().sub(0.5)).mul(2.0);
    const rad = pow(vAge, 0.55);
    const ring1 = smoothstep(0.08, 0.0, abs(r.sub(rad)));
    const ring2 = smoothstep(0.07, 0.0, abs(r.sub(rad.mul(0.6)))).mul(vPud).mul(0.6);
    const a = ring1.add(ring2).mul(pow(vAge.oneMinus().max(0.0), 1.5)).mul(0.38).mul(step(r, 1.0));
    ringMat.colorNode = vec4(vL.mul(1.15).add(0.012), a);
  }
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.count = N;
  ringMesh.frustumCulled = false;
  ringMesh.layers.set(LAYER.RAIN);
  ringMesh.name = 'rain-rings';

  // crowns: little droplets thrown up (roofs, awning, metal, leaves, a bit on asphalt)
  const isCrown = id.notEqual(float(COL.PUDDLE));
  const crownSize = select(id.equal(float(COL.ROOF)), float(0.24), select(id.equal(float(COL.METAL)), float(0.2), select(id.equal(float(COL.LEAF)), float(0.15), float(0.16))))
    .mul(rnd.mul(0.5).add(0.75));
  const crownOn = alive.mul(select(isCrown, float(1.0), float(0.0)));
  const cToCam = cameraPosition.sub(S.xyz);
  const cSide = normalize(vec3(cToCam.z, 0.0, cToCam.x.negate()));
  const crownMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  crownMat.positionNode = S.xyz
    .add(cSide.mul(positionGeometry.x.mul(crownSize).mul(crownOn)))
    .add(vec3(0.0, positionGeometry.y.add(0.5).mul(crownSize).mul(crownOn), 0.0));
  {
    const t = varying(age);
    const vr = varying(rnd);
    const vL = varying(lightAt(S.xyz));
    const vMetal = varying(select(id.equal(float(COL.METAL)), float(1.0), float(0.0)));
    const st = uv();
    let dots = float(0.0);
    for (let k = 0; k < 5; k++) {
      const ang = float((k / 4 - 0.5) * 2.2).add(vr.sub(0.5).mul(0.5));
      const vx = sin(ang).mul(0.45);
      const vy = cos(ang).mul(1.15).add(k % 2 ? 0.15 : 0.0);
      const px = float(0.5).add(vx.mul(t));
      const py = vy.mul(t).sub(t.mul(t).mul(1.25));
      const d = length(vec2(st.x.sub(px), st.y.sub(py)));
      dots = dots.add(smoothstep(0.075, 0.0, d));
    }
    const sheet = smoothstep(0.06, 0.0, abs(length(vec2(st.x.sub(0.5), st.y.mul(2.2))).sub(t.mul(0.5)))).mul(smoothstep(0.35, 0.0, t)).mul(0.6);
    const a = clamp(dots.add(sheet), 0.0, 1.0).mul(pow(t.oneMinus().max(0.0), 1.2)).mul(0.45);
    crownMat.colorNode = vec4(vL.mul(mix(1.4, 2.2, vMetal)).add(0.02), a);
  }
  const crownMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), crownMat);
  crownMesh.count = N;
  crownMesh.frustumCulled = false;
  crownMesh.layers.set(LAYER.RAIN);
  crownMesh.name = 'rain-crowns';

  let initialised = false;
  return {
    count: N,
    meshes: [rainMesh, ringMesh, crownMesh],
    uniforms: { uWind, uSpawn, uFall, uDraw, uAlpha, uWidth, uStreak },
    buffers: { pos, spl, meta },
    collisionTarget: rt,
    init() {
      renderCollision();
      renderer.compute(computeInit);
      initialised = true;
    },
    update(dt) {
      if (!initialised) return;
      uDt.value = Math.min(Math.max(dt, 0), 1 / 20);
      uSeed.value = (uSeed.value + 1) % 1000003;
      renderer.compute(computeUpdate);
    },
  };
}
