// First-person wandering: drag to look (no pointer lock), WASD / arrows to walk,
// click or tap the floor to stroll there along the ring.
import { groundAt, planPath, EYE } from './layout.js';
import { reducedMotion } from './params.js';

const KEYS = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', KeyD: 'r', ArrowLeft: 'tl', ArrowRight: 'tr', ShiftLeft: 'run', ShiftRight: 'run' };

export function createPlayer(camera, canvas, { onTap, onHover }) {
  const s = {
    x: 0, z: 18.2, gy: 0, yaw: 0, pitch: -0.04, tYaw: 0, tPitch: -0.04,
    vx: 0, vz: 0, walked: 0, enabled: false, path: null, onArrive: null, finalYaw: null, finalPitch: null, walkSpeed: 5.4,
    dragging: false, lastLook: -10, moving: false,
  };
  const held = new Set();
  let down = null;

  function setLook(yaw, pitch = s.tPitch) { s.yaw = s.tYaw = yaw; s.pitch = s.tPitch = pitch; }

  canvas.addEventListener('pointerdown', (e) => {
    if (down || (e.pointerType === 'mouse' && e.button !== 0)) return;
    down = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now(), type: e.pointerType };
    canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!down || e.pointerId !== down.id) { if (!down && e.pointerType === 'mouse') onHover?.(e.clientX, e.clientY); return; }
    const dx = e.clientX - down.lx, dy = e.clientY - down.ly;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    if (!s.dragging && moved > (down.type === 'mouse' ? 5 : 9)) { s.dragging = true; canvas.classList.add('dragging'); }
    if (s.dragging && s.enabled) {
      const k = down.type === 'mouse' ? 0.0034 : 0.0058;
      s.tYaw += dx * k; s.tPitch = Math.max(-1.1, Math.min(0.95, s.tPitch + dy * k));
      s.lastLook = performance.now();
    }
    down.lx = e.clientX; down.ly = e.clientY;
  });
  const end = (e) => {
    if (!down || e.pointerId !== down.id) return;
    const wasDrag = s.dragging;
    s.dragging = false; canvas.classList.remove('dragging');
    const quick = performance.now() - down.t < 700;
    down = null;
    if (!wasDrag && quick && e.type === 'pointerup') onTap?.(e.clientX, e.clientY);
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  addEventListener('keydown', (e) => {
    const k = KEYS[e.code];
    if (!k || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    held.add(k);
    if (k !== 'run' && s.enabled) { s.path = null; s.onArrive = null; if (e.code.startsWith('Arrow')) e.preventDefault(); }
  });
  addEventListener('keyup', (e) => { const k = KEYS[e.code]; if (k) held.delete(k); });
  addEventListener('blur', () => held.clear());

  function tryMove(dx, dz) {
    const h0 = groundAt(s.x, s.z) ?? s.gy;
    const ok = (x, z) => { const h = groundAt(x, z); return h !== null && Math.abs(h - h0) < 0.5; };
    if (ok(s.x + dx, s.z + dz)) { s.x += dx; s.z += dz; return true; }
    if (ok(s.x + dx, s.z)) { s.x += dx; return true; }
    if (ok(s.x, s.z + dz)) { s.z += dz; return true; }
    return false;
  }

  function walkTo(x, z, { yaw = null, pitch = null, onArrive = null } = {}) {
    const path = planPath(s.x, s.z, x, z);
    let len = 0, px = s.x, pz = s.z;
    for (const [qx, qz] of path) { len += Math.hypot(qx - px, qz - pz); px = qx; pz = qz; }
    s.path = path; s.finalYaw = yaw; s.finalPitch = pitch; s.onArrive = onArrive;
    s.walkSpeed = Math.min(11, Math.max(5.4, len / 4.2)); // long trips glide faster (≤ ~5 s)
  }

  function update(dt) {
    // look easing (a little floaty — it's a dream)
    const ease = 1 - Math.exp(-dt * (reducedMotion ? 30 : 14));
    if (s.enabled) {
      if (held.has('tl')) s.tYaw += dt * 1.9;
      if (held.has('tr')) s.tYaw -= dt * 1.9;
    }
    s.yaw += (s.tYaw - s.yaw) * ease;
    s.pitch += (s.tPitch - s.pitch) * ease;

    let wx = 0, wz = 0;
    const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
    if (s.enabled) {
      const f = (held.has('f') ? 1 : 0) - (held.has('b') ? 1 : 0);
      const r = (held.has('r') ? 1 : 0) - (held.has('l') ? 1 : 0);
      if (f || r) {
        const sp = held.has('run') ? 7.2 : 4.2;
        const len = Math.hypot(f, r);
        wx = ((fx * f - fz * r) / len) * sp; wz = ((fz * f + fx * r) / len) * sp;
      } else if (s.path && s.path.length) {
        const [tx, tz] = s.path[0];
        const dx = tx - s.x, dz = tz - s.z, d = Math.hypot(dx, dz);
        const sp = reducedMotion ? Math.max(9, s.walkSpeed) : s.walkSpeed;
        if (d < 0.28 || (s.path.length > 1 && d < 0.9)) {
          s.path.shift();
          if (!s.path.length) {
            s.path = null;
            if (s.finalYaw !== null) s.tYaw = s.yaw + Math.atan2(Math.sin(s.finalYaw - s.yaw), Math.cos(s.finalYaw - s.yaw));
            if (s.finalPitch !== null) s.tPitch = s.finalPitch;
            const cb = s.onArrive; s.onArrive = null; cb?.();
          }
        } else {
          const k = Math.min(1, d / 1.2);
          wx = (dx / d) * sp * Math.max(0.35, k); wz = (dz / d) * sp * Math.max(0.35, k);
          // face where we're going unless the visitor is looking around
          if (performance.now() - s.lastLook > 1200) {
            const want = Math.atan2(-dx, -dz);
            s.tYaw = s.yaw + Math.atan2(Math.sin(want - s.yaw), Math.cos(want - s.yaw)) * Math.min(1, dt * 5);
            s.tPitch += (-0.04 - s.tPitch) * Math.min(1, dt * 2);
          }
        }
      }
    }
    const acc = 1 - Math.exp(-dt * 9);
    s.vx += (wx - s.vx) * acc; s.vz += (wz - s.vz) * acc;
    const sp = Math.hypot(s.vx, s.vz);
    s.moving = sp > 0.15;
    if (s.moving) { tryMove(s.vx * dt, s.vz * dt); s.walked += sp * dt; }

    const g = groundAt(s.x, s.z);
    if (g !== null) s.gy += (g - s.gy) * (1 - Math.exp(-dt * 10));
    const bob = reducedMotion ? 0 : Math.sin(s.walked * 2.1) * 0.035 * Math.min(1, sp / 4);
    camera.position.set(s.x, s.gy + EYE + bob, s.z);
    camera.rotation.set(s.pitch, s.yaw, 0, 'YXZ');
  }

  return {
    state: s, update, walkTo, setLook,
    teleport(x, z, yaw, pitch = -0.04) { s.x = x; s.z = z; s.gy = groundAt(x, z) ?? 0; s.vx = s.vz = 0; s.path = null; s.onArrive = null; setLook(yaw, pitch); },
    stop() { s.path = null; s.onArrive = null; s.vx = s.vz = 0; },
    get enabled() { return s.enabled; },
    set enabled(v) { s.enabled = v; if (!v) { held.clear(); s.path = null; } },
  };
}
