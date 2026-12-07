// Surface things: the lighthouse buoy (About), the name written in plankton for the intro,
// and a small CPU bubble pool (vents, chimney, cups, splash, sprint trail).
import * as THREE from 'three/webgpu';
import {
  vec2, vec3, float, uniform, uv, sin, cos, fract, smoothstep, step, length, mix, abs, max, dot, pow, hash,
  positionGeometry, positionWorld, normalWorld, cameraPosition, normalize, instancedBufferAttribute, select,
} from 'three/tsl';
import { U, litMaterial, glowMaterial, darkFade } from './shared.js';
import { BUOY, heightAt } from './config.js';
import { waveHeight } from './env.js';
import { sampleText } from './text.js';

export function createBuoy(scene) {
  const g = new THREE.Group();
  const tilt = new THREE.Group();
  g.add(tilt);
  const stripes = (y0) => {
    const m = new THREE.MeshBasicNodeMaterial();
    const band = step(0.5, fract(positionGeometry.y.mul(0.9).add(y0)));
    const lit = mix(vec3(0.62, 0.1, 0.1), vec3(0.82, 0.82, 0.8), band);
    // moonlight from above + a touch of the lantern
    const ndl = max(dot(normalWorld, U.moonDir), 0.0).mul(0.8).add(0.2);
    m.colorNode = lit.mul(U.moon.mul(ndl).mul(0.45).add(U.ambient.mul(0.5)));
    return m;
  };
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.75, 2.4, 24), stripes(0.0));
  hull.position.y = -0.2;
  tilt.add(hull);
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.9, 4.2, 16), stripes(0.25));
  tower.position.y = 3.0;
  tilt.add(tower);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.24, 8, 30), litMaterial(vec3(0.12, 0.13, 0.15), { caustics: false }));
  collar.rotation.x = Math.PI / 2; collar.position.y = 0.15;
  tilt.add(collar);
  const flash = uniform(1);
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.9, 14), glowMaterial('#ffe2a8', flash, { base: 1.2, gain: 6 }));
  lantern.position.y = 5.6;
  tilt.add(lantern);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.78, 0.8, 14), litMaterial(vec3(0.5, 0.1, 0.1), { caustics: false }));
  cap.position.y = 6.45;
  tilt.add(cap);
  // sweeping beams
  const beamM = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  beamM.fog = false;
  const along = uv().y; // cone tip (uv.y = 1) sits in the lantern
  beamM.colorNode = vec3(1.0, 0.88, 0.62).mul(pow(along, 2.2).mul(0.05)).mul(float(1.0).sub(U.underwater.mul(0.75))).mul(darkFade(positionWorld).mul(0.7).add(0.3));
  const beams = new THREE.Group();
  beams.position.y = 5.6;
  for (const s of [1, -1]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(3.2, 44, 24, 1, true), beamM);
    cone.rotation.z = (-s * Math.PI) / 2;
    cone.position.x = -s * 22;
    beams.add(cone);
  }
  tilt.add(beams);
  // the logbook lantern hanging under the hull
  const log = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.7), glowMaterial('#ffd59a', flash, { base: 0.9, gain: 1.5 }));
  log.position.y = -3.2;
  tilt.add(log);
  // anchor chain down to the plateau
  const floorY = heightAt(BUOY.x, BUOY.z);
  const pts = [];
  for (let i = 0; i <= 16; i++) {
    const u = i / 16;
    pts.push(new THREE.Vector3(Math.sin(u * 3) * 1.2 * u, -1.4 + (floorY + 1.4) * u, Math.cos(u * 2.4) * 0.8 * u));
  }
  const chainM = new THREE.MeshBasicNodeMaterial();
  const link = step(0.5, fract(uv().x.mul(90.0)));
  chainM.colorNode = mix(vec3(0.16, 0.17, 0.18), vec3(0.3, 0.3, 0.3), link).mul(U.ambient.mul(0.8).add(0.08)).add(vec3(1.0, 0.85, 0.6).mul(smoothstep(0.92, 1.0, fract(uv().x.mul(3.0).sub(U.time.mul(0.18)))).mul(0.35)));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.11, 6), chainM));
  g.position.set(BUOY.x, 0, BUOY.z);
  scene.add(g);
  return {
    group: g,
    position: g.position,
    update(t) {
      const h = waveHeight(BUOY.x, BUOY.z, t);
      const hx = waveHeight(BUOY.x + 1, BUOY.z, t) - h, hz = waveHeight(BUOY.x, BUOY.z + 1, t) - h;
      tilt.position.y = h - 0.15;
      tilt.rotation.set(hz * 0.6, 0, -hx * 0.6);
      beams.rotation.y = t * 0.55;
      flash.value = 0.35 + 0.65 * Math.pow(Math.max(0, Math.sin(t * 1.6)), 8);
    },
  };
}

// The name, written in glowing plankton above the water; it rains into the sea when you dive.
export function createNameText(scene, name) {
  const N = 16000;
  const { data } = sampleText(name, N, { width: 13.5, weight: 800, seed: 11 });
  const aP = instancedBufferAttribute(new THREE.InstancedBufferAttribute(data, 4));
  const scatter = uniform(0);
  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  mat.fog = false;
  const h = hash(float(0).add(aP.x.mul(91.7)).add(aP.y.mul(37.3)));
  const center = vec3(aP.x, aP.y.add(2.4).add(sin(U.time.mul(1.1).add(aP.x.mul(0.35))).mul(0.08)), aP.z.mul(0.6).sub(4.0));
  const s = scatter.sub(aP.w.mul(0.25)).max(0.0);
  const fall = vec3(sin(h.mul(40.0)).mul(s).mul(2.0), s.mul(s).mul(-9.0), cos(h.mul(29.0)).mul(s).mul(2.0));
  const sz = float(0.055).add(h.mul(0.04));
  mat.positionNode = center.add(fall).add(U.camRight.mul(positionGeometry.x.mul(sz))).add(U.camUp.mul(positionGeometry.y.mul(sz)));
  const q = uv().sub(0.5).mul(2.0);
  const tw = sin(U.time.mul(3.0).add(h.mul(50.0))).mul(0.25).add(0.75);
  const alive = float(1).sub(smoothstep(0.0, 0.7, s));
  mat.colorNode = mix(U.plankton, vec3(1.0, 0.95, 0.85), h.mul(0.5)).mul(tw.mul(2.2)).mul(alive).mul(max(float(1).sub(dot(q, q)), 0.0).pow(1.4));
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.count = N;
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  scene.add(mesh);
  return { mesh, scatter, count: N };
}

export function createBubbles(scene, max = 700) {
  const data = new Float32Array(max * 4);
  const attr = new THREE.InstancedBufferAttribute(data, 4);
  attr.setUsage(THREE.DynamicDrawUsage);
  const aB = instancedBufferAttribute(attr);
  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  mat.fog = false;
  mat.positionNode = aB.xyz.add(U.camRight.mul(positionGeometry.x.mul(aB.w))).add(U.camUp.mul(positionGeometry.y.mul(aB.w)));
  const r = length(uv().sub(0.5)).mul(2.0);
  const ring = smoothstep(0.55, 0.85, r).mul(float(1).sub(smoothstep(0.88, 1.0, r)));
  const spec = smoothstep(0.25, 0.0, length(uv().sub(vec2(0.36, 0.64))));
  mat.colorNode = vec3(0.7, 0.92, 1.0).mul(ring.mul(0.55).add(spec.mul(1.2))).mul(step(0.001, aB.w)).mul(darkFade(positionWorld).mul(0.8).add(0.2));
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.count = max;
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  scene.add(mesh);
  const vel = new Float32Array(max * 3), life = new Float32Array(max), seed = new Float32Array(max);
  let head = 0;
  return {
    mesh,
    emit(x, y, z, vx = 0, vy = 1, vz = 0, size = 0.12, ttl = 6) {
      const i = head; head = (head + 1) % max;
      data.set([x, y, z, size], i * 4);
      vel.set([vx, vy, vz], i * 3);
      life[i] = ttl; seed[i] = Math.random() * 100;
    },
    update(dt, t) {
      for (let i = 0; i < max; i++) {
        if (life[i] <= 0) { data[i * 4 + 3] = 0; continue; }
        life[i] -= dt;
        vel[i * 3 + 1] += dt * 1.6;
        vel[i * 3 + 1] = Math.min(vel[i * 3 + 1], 3.2);
        vel[i * 3] *= 0.98; vel[i * 3 + 2] *= 0.98;
        data[i * 4] += (vel[i * 3] + Math.sin(t * 5 + seed[i]) * 0.25) * dt;
        data[i * 4 + 1] += vel[i * 3 + 1] * dt;
        data[i * 4 + 2] += (vel[i * 3 + 2] + Math.cos(t * 4 + seed[i]) * 0.25) * dt;
        if (data[i * 4 + 1] > -0.15) life[i] = 0;
      }
      attr.needsUpdate = true;
    },
  };
}
