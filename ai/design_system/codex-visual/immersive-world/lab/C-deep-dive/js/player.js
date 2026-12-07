// The player: a small light-body with game feel — thrust, inertia, banking, a sprint
// dash — plus autopilot ("click somewhere, swim there") and a spring camera rig.
import * as THREE from 'three/webgpu';
import { vec3, float, uv, max, dot, smoothstep, attribute, positionGeometry, sin } from 'three/tsl';
import { U, glowMaterial } from './shared.js';
import { heightAt, WORLD, FLAGS } from './config.js';

const UP = new THREE.Vector3(0, 1, 0);
const TRAIL = 46;

export function createPlayer(scene, camera) {
  const p = {
    position: new THREE.Vector3(0, -16, 14),
    velocity: new THREE.Vector3(),
    yaw: 0, pitch: -0.1,
    camDist: 7.5, camDistTarget: 7.5,
    boost: 0, bank: 0, sprinting: false, dashCooldown: 0,
    autopilot: null,
    enabled: false,
    colliders: [],
  };
  const rm = FLAGS.reducedMotion;

  // ---- visuals ----
  const body = new THREE.Group();
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 3), glowMaterial('#eafeff', null, { base: 3.2 }));
  body.add(core);
  // halo ignores depth so the opaque core never punches a dark hole in its own glow
  const haloM = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
  haloM.fog = false;
  const q = uv().sub(0.5).mul(2.0);
  const fall = max(float(1).sub(dot(q, q)), 0.0);
  haloM.colorNode = U.playerColor.mul(fall.pow(4.0).mul(0.42).add(fall.pow(24.0).mul(1.4))).mul(U.playerLight.mul(0.5).add(0.2));
  haloM.positionNode = U.camRight.mul(positionGeometry.x.mul(1.5)).add(U.camUp.mul(positionGeometry.y.mul(1.5)));
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), haloM);
  halo.frustumCulled = false;
  halo.renderOrder = 9;
  scene.add(halo); // world-space so the billboard offsets are not rotated by the body
  const finGeo = new THREE.BufferGeometry();
  finGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.12, 0.62, 0, -0.18, 0, 0, -0.32], 3));
  const finM = glowMaterial('#7ff6ff', null, { base: 1.6, side: THREE.DoubleSide });
  const finL = new THREE.Mesh(finGeo, finM), finR = new THREE.Mesh(finGeo, finM);
  finR.scale.x = -1;
  const fins = new THREE.Group();
  fins.add(finL, finR);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.7, 8).rotateX(-Math.PI / 2).translate(0, 0, -0.45), glowMaterial('#9ff9ff', null, { base: 2.2 }));
  fins.add(tail);
  body.add(fins);
  scene.add(body);

  // ribbon trail (CPU-built, camera-facing)
  const tpos = new Float32Array(TRAIL * 2 * 3);
  const talong = new Float32Array(TRAIL * 2);
  for (let i = 0; i < TRAIL; i++) { talong[i * 2] = talong[i * 2 + 1] = i / (TRAIL - 1); }
  const tidx = [];
  for (let i = 0; i < TRAIL - 1; i++) { const a = i * 2; tidx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const tgeo = new THREE.BufferGeometry();
  tgeo.setAttribute('position', new THREE.BufferAttribute(tpos, 3).setUsage(THREE.DynamicDrawUsage));
  tgeo.setAttribute('along', new THREE.BufferAttribute(talong, 1));
  tgeo.setIndex(tidx);
  const trailM = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  trailM.fog = false;
  const al = attribute('along');
  trailM.colorNode = U.playerColor.mul(float(1).sub(al).pow(3.0).mul(0.2)).mul(U.playerLight.mul(0.5).add(0.15));
  const trail = new THREE.Mesh(tgeo, trailM);
  trail.frustumCulled = false;
  trail.renderOrder = 9;
  scene.add(trail);
  const pts = Array.from({ length: TRAIL }, () => p.position.clone());

  // ---- camera rig ----
  const camPos = new THREE.Vector3();
  const look = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  let fov = 60, roll = 0;

  function forward(out, yaw = p.yaw, pitch = p.pitch) {
    return out.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  }

  p.goTo = (target, { arrive = 3, onArrive = null, sprint = null } = {}) => {
    p.autopilot = { target: target.clone(), arrive, onArrive, sprint };
  };
  p.cancelAutopilot = () => { p.autopilot = null; };
  p.face = (target, seconds = 2.5) => { p.facing = { target: target.clone(), left: seconds }; };

  p.snapCamera = () => {
    forward(fwd);
    camPos.copy(p.position).addScaledVector(UP, 1.3).addScaledVector(fwd, -p.camDist);
    camera.position.copy(camPos);
    camera.lookAt(look.copy(p.position).addScaledVector(fwd, 3));
    for (const v of pts) v.copy(p.position);
  };

  p.update = (dt, input, t) => {
    const a = input.read();
    if (a.zoom) p.camDistTarget = THREE.MathUtils.clamp(p.camDistTarget + a.zoom * 0.004, 4, 14);
    p.camDist += (p.camDistTarget - p.camDist) * (1 - Math.exp(-dt * 6));
    let thrustF = 0, thrustUp = 0, turn = 0, sprint = false;
    if (p.enabled) {
      p.yaw -= a.lookX * 0.0042;
      p.pitch = THREE.MathUtils.clamp(p.pitch - a.lookY * 0.0036, -1.15, 1.0);
      turn = a.turn; thrustF = a.forward; thrustUp = a.rise; sprint = a.sprint;
      if ((thrustF || turn || thrustUp) && p.autopilot) p.autopilot = null;
    }
    if (p.autopilot) {
      const ap = p.autopilot;
      tmp.subVectors(ap.target, p.position);
      const dist = tmp.length();
      const wantYaw = Math.atan2(-tmp.x, -tmp.z);
      const wantPitch = THREE.MathUtils.clamp(Math.asin(tmp.y / Math.max(dist, 0.001)), -0.85, 0.85);
      let dy = wantYaw - p.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      const k = 1 - Math.exp(-dt * (rm ? 2 : 3.2));
      p.yaw += dy * k;
      p.pitch += (wantPitch * 0.6 - p.pitch) * k;
      turn = THREE.MathUtils.clamp(-dy * 1.5, -1, 1) * 0.4;
      sprint = ap.sprint ?? dist > 30;
      const cruise = Math.min(sprint ? 19 : 8.5, dist * 1.3 + 0.5);
      tmp2.copy(tmp).multiplyScalar(cruise / Math.max(dist, 0.001));
      p.velocity.lerp(tmp2, 1 - Math.exp(-dt * (sprint ? 1.8 : 2.6)));
      thrustF = 0;
      if (dist < ap.arrive && p.velocity.length() < 4) {
        const cb = ap.onArrive;
        p.autopilot = null;
        if (cb) cb();
      }
    } else if (p.enabled) {
      p.yaw -= turn * 2.1 * dt;
      if (p.facing) {
        p.facing.left -= dt;
        if (p.facing.left <= 0 || turn || thrustF || thrustUp || a.lookX || a.lookY) p.facing = null;
        else {
          tmp.subVectors(p.facing.target, p.position);
          const wy = Math.atan2(-tmp.x, -tmp.z);
          const wp = THREE.MathUtils.clamp(Math.asin(tmp.y / Math.max(tmp.length(), 0.001)), -0.6, 0.7);
          let dy = Math.atan2(Math.sin(wy - p.yaw), Math.cos(wy - p.yaw));
          const k = 1 - Math.exp(-dt * 2.4);
          p.yaw += dy * k;
          p.pitch += (wp - p.pitch) * k;
        }
      }
    }
    // sprint dash on press
    p.dashCooldown -= dt;
    if (sprint && !p.sprinting && p.dashCooldown <= 0) {
      forward(fwd);
      p.velocity.addScaledVector(fwd, 7);
      p.dashCooldown = 0.6;
      p.onDash?.();
    }
    p.sprinting = sprint;
    p.boost += ((sprint ? 1 : 0) - p.boost) * (1 - Math.exp(-dt * 4));

    forward(fwd);
    const accel = sprint ? 30 : 13;
    const maxSpeed = sprint ? 19 : 8.5;
    tmp.copy(fwd).multiplyScalar(thrustF).addScaledVector(UP, thrustUp);
    if (tmp.lengthSq() > 1) tmp.normalize();
    p.velocity.addScaledVector(tmp, accel * dt);
    const speed = p.velocity.length();
    p.velocity.multiplyScalar(Math.exp(-dt * (1.15 + Math.max(0, speed - maxSpeed) * 0.35)));
    p.position.addScaledVector(p.velocity, dt);

    // world limits: floor, surface, rim current, biome hulls
    const floor = heightAt(p.position.x, p.position.z) + 1.1;
    if (p.position.y < floor) { p.position.y = floor; p.velocity.y = Math.max(0, p.velocity.y); }
    if (p.position.y > 0.05) { p.position.y = 0.05; p.velocity.y = Math.min(0, p.velocity.y); }
    const r = Math.hypot(p.position.x, p.position.z);
    if (r > WORLD.radius) {
      const push = (r - WORLD.radius) * 2.5 * dt;
      p.position.x -= (p.position.x / r) * push; p.position.z -= (p.position.z / r) * push;
      p.velocity.x *= 0.96; p.velocity.z *= 0.96;
    }
    for (const c of p.colliders) {
      tmp2.subVectors(p.position, c.center);
      const d = tmp2.length();
      if (d < c.r && d > 0.001) {
        p.position.addScaledVector(tmp2, (c.r - d) / d);
        const vn = p.velocity.dot(tmp2) / d;
        if (vn < 0) p.velocity.addScaledVector(tmp2, -vn / d);
      }
    }

    // body pose: face velocity, bank into turns, fins flap faster with speed
    const sp = p.velocity.length();
    const targetBank = THREE.MathUtils.clamp(turn * 0.55 + (p.autopilot ? 0 : 0), -0.7, 0.7);
    p.bank += (targetBank - p.bank) * (1 - Math.exp(-dt * 5));
    body.position.copy(p.position);
    halo.position.copy(p.position);
    if (sp > 0.3) {
      tmp.copy(p.position).add(p.velocity);
      body.up.set(Math.sin(p.bank) * 0.5, 1, 0).normalize();
      body.lookAt(tmp);
    }
    const flap = Math.sin(t * (6 + sp * 1.2)) * (0.25 + Math.min(sp, 12) * 0.03);
    finL.rotation.z = flap; finR.rotation.z = -flap;
    tail.rotation.y = Math.sin(t * (5 + sp)) * 0.25;
    fins.rotation.z = p.bank;
    core.scale.setScalar(1 + Math.sin(t * 3.1) * 0.06 + p.boost * 0.25);

    // trail
    if (pts[0].distanceToSquared(p.position) > 0.01) {
      for (let i = TRAIL - 1; i > 0; i--) pts[i].copy(pts[i - 1]);
      pts[0].copy(p.position);
    } else {
      for (let i = TRAIL - 1; i > 0; i--) pts[i].lerp(pts[i - 1], 1 - Math.exp(-dt * 3));
    }
    for (let i = 0; i < TRAIL; i++) {
      const a0 = pts[Math.max(0, i - 1)], a1 = pts[Math.min(TRAIL - 1, i + 1)];
      tmp.subVectors(a0, a1);
      tmp2.subVectors(camera.position, pts[i]);
      tmp.cross(tmp2);
      if (tmp.lengthSq() < 1e-8) tmp.set(0, 1, 0);
      tmp.normalize().multiplyScalar(0.075 * (1 - i / TRAIL) * (1 + p.boost * 1.2));
      tpos.set([pts[i].x + tmp.x, pts[i].y + tmp.y, pts[i].z + tmp.z, pts[i].x - tmp.x, pts[i].y - tmp.y, pts[i].z - tmp.z], i * 6);
    }
    tgeo.attributes.position.needsUpdate = true;

    // shared uniforms
    U.player.value.copy(p.position);
    U.playerVel.value.copy(p.velocity);
    U.playerLight.value = 1.0 + p.boost * 0.9 + Math.sin(t * 2.3) * 0.05;
  };

  p.updateCamera = (dt) => {
    forward(fwd);
    const surfacing = p.position.y > -1.6;
    tmp.copy(p.position).addScaledVector(UP, 1.25).addScaledVector(fwd, -p.camDist);
    if (!surfacing) tmp.y = Math.min(tmp.y, -0.7);
    else tmp.y = Math.max(tmp.y, 1.7); // surfaced: look at the world from above the waves
    const floor = heightAt(tmp.x, tmp.z) + 0.8;
    if (tmp.y < floor) tmp.y = floor;
    const stiff = rm ? 10 : 7;
    camPos.lerp(tmp, 1 - Math.exp(-dt * stiff));
    // never park the lens inside the water plane: jump to whichever side the rig is heading for
    if (Math.abs(camPos.y) < 0.3) camPos.y = tmp.y >= 0 ? 0.3 : -0.3;
    const prev = tmp2.copy(camera.position);
    camera.position.copy(camPos);
    look.copy(p.position).addScaledVector(fwd, 2.5).addScaledVector(UP, 0.6);
    camera.up.set(0, 1, 0);
    camera.lookAt(look);
    const wantRoll = rm ? 0 : -p.bank * 0.12;
    roll += (wantRoll - roll) * (1 - Math.exp(-dt * 4));
    camera.rotateZ(roll);
    const wantFov = 60 + (rm ? 0 : p.boost * 11);
    fov += (wantFov - fov) * (1 - Math.exp(-dt * 5));
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    return prev;
  };

  p.setVisible = (v) => { body.visible = v; trail.visible = v; halo.visible = v; };
  p.body = body;
  p.forward = forward;
  return p;
}
