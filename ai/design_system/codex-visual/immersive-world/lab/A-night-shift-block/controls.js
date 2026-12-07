// Turntable camera: drag to spin the block (with inertia), wheel / pinch to zoom inside limits,
// tap detection for clicking screens, and eased flights between poses (orbit ⇄ screen close-up).

import * as THREE from 'three/webgpu';

const TAU = Math.PI * 2;
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const wrapAngle = (a) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;

export class Turntable {
  constructor(camera, dom, { reducedMotion = false } = {}) {
    this.camera = camera;
    this.dom = dom;
    this.reduced = reducedMotion;
    this.target = new THREE.Vector3(0, 3.4, -0.6);
    this.az = 0.68;
    this.el = 0.46;
    this.dist = 44;
    this.minEl = 0.05;
    this.maxEl = 1.3;
    this.minDist = 14;
    this.maxDist = 64;
    this.vAz = 0;
    this.vEl = 0;
    this.enabled = true;     // drag/zoom allowed
    this.flight = null;
    this.pointers = new Map();
    this.pinch = null;
    this.drag = null;
    this.lastInteract = performance.now();
    this.listeners = { tap: [], hover: [], interact: [] };
    this.hold = { az: 0, el: 0, zoom: 0 };

    dom.addEventListener('pointerdown', (e) => this._down(e));
    dom.addEventListener('pointermove', (e) => this._move(e));
    dom.addEventListener('pointerup', (e) => this._up(e));
    dom.addEventListener('pointercancel', (e) => this._up(e, true));
    dom.addEventListener('pointerleave', () => this._emit('hover', null));
    dom.addEventListener('wheel', (e) => this._wheel(e), { passive: false });
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  on(type, fn) { this.listeners[type].push(fn); }
  _emit(type, arg) { for (const fn of this.listeners[type]) fn(arg); }

  getPose() {
    return { target: this.target.clone(), az: this.az, el: this.el, dist: this.dist };
  }

  setPose(p) {
    this.target.copy(p.target);
    this.az = p.az;
    this.el = p.el;
    this.dist = p.dist;
    this.vAz = this.vEl = 0;
    this.flight = null;
  }

  flyTo(pose, duration = 1.0, { arc = 0 } = {}) {
    if (this.flight && this.flight.resolve) this.flight.resolve(false);
    const from = this.getPose();
    let toAz = pose.az;
    // shortest way round
    toAz = from.az + wrapAngle(toAz - from.az);
    if (pose.spin) toAz += pose.spin;
    this.vAz = this.vEl = 0;
    return new Promise((resolve) => {
      if (duration <= 0.01) {
        this.setPose({ ...pose, az: toAz });
        resolve(true);
        return;
      }
      this.flight = { from, to: { ...pose, az: toAz }, t: 0, dur: duration, arc, resolve };
    });
  }

  cancelFlight() {
    if (this.flight) {
      const r = this.flight.resolve;
      this.flight = null;
      r && r(false);
    }
  }

  nudge(dAz, dEl, dZoom) {
    this.vAz += dAz;
    this.vEl += dEl;
    if (dZoom) this.dist = THREE.MathUtils.clamp(this.dist * Math.exp(dZoom), this.minDist, this.maxDist);
    this._touch();
  }

  _touch() {
    this.lastInteract = performance.now();
    this._emit('interact');
  }

  _down(e) {
    this.dom.setPointerCapture?.(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 1) {
      this.drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), moved: false, vx: 0, vy: 0, lt: performance.now() };
      this.vAz = this.vEl = 0;
    } else if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y), dist0: this.dist };
      if (this.drag) this.drag.moved = true;
    }
  }

  _move(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) {
      if (e.pointerType !== 'touch') this._emit('hover', { x: e.clientX, y: e.clientY });
      return;
    }
    p.x = e.clientX;
    p.y = e.clientY;
    if (this.pinch && this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (this.enabled && !this.flight) this.dist = THREE.MathUtils.clamp(this.pinch.dist0 * (this.pinch.d0 / Math.max(d, 1)), this.minDist, this.maxDist);
      this._touch();
      return;
    }
    const d = this.drag;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    d.x = e.clientX;
    d.y = e.clientY;
    if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 6) d.moved = true;
    if (!d.moved || !this.enabled || this.flight) return;
    this.dom.classList.add('is-dragging');
    const k = 0.0052;
    this.az -= dx * k;
    this.el = THREE.MathUtils.clamp(this.el + dy * k * 0.7, this.minEl, this.maxEl);
    const now = performance.now();
    const dt = Math.max((now - d.lt) / 1000, 1 / 240);
    d.lt = now;
    d.vx = THREE.MathUtils.lerp(d.vx, (-dx * k) / dt, 0.35);
    d.vy = THREE.MathUtils.lerp(d.vy, (dy * k * 0.7) / dt, 0.35);
    this._touch();
  }

  _up(e, cancelled = false) {
    this.dom.releasePointerCapture?.(e.pointerId);
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = null;
    const d = this.drag;
    if (d && d.id === e.pointerId) {
      this.dom.classList.remove('is-dragging');
      const dur = performance.now() - d.t0;
      if (!cancelled && !d.moved && dur < 600) {
        this._emit('tap', { x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' });
      } else if (d.moved && this.enabled && !this.flight) {
        this.vAz = THREE.MathUtils.clamp(d.vx, -4, 4);
        this.vEl = THREE.MathUtils.clamp(d.vy, -2, 2);
      }
      this.drag = null;
    }
  }

  _wheel(e) {
    e.preventDefault();
    if (!this.enabled || this.flight) return;
    const delta = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
    this.dist = THREE.MathUtils.clamp(this.dist * Math.exp(delta * 0.0011), this.minDist, this.maxDist);
    this._touch();
  }

  update(dt) {
    if (this.flight) {
      const f = this.flight;
      f.t = Math.min(1, f.t + dt / f.dur);
      const k = this.reduced ? f.t : easeInOut(f.t);
      this.target.lerpVectors(f.from.target, f.to.target, k);
      this.az = THREE.MathUtils.lerp(f.from.az, f.to.az, k);
      this.el = THREE.MathUtils.lerp(f.from.el, f.to.el, k);
      this.dist = Math.exp(THREE.MathUtils.lerp(Math.log(f.from.dist), Math.log(f.to.dist), k)) * (1 + Math.sin(k * Math.PI) * f.arc);
      if (f.t >= 1) {
        this.flight = null;
        this.az = wrapAngle(this.az);
        f.resolve(true);
      }
    } else {
      // keyboard holds
      if (this.hold.az || this.hold.el || this.hold.zoom) {
        this.az += this.hold.az * dt * 1.2;
        this.el = THREE.MathUtils.clamp(this.el + this.hold.el * dt * 0.8, this.minEl, this.maxEl);
        this.dist = THREE.MathUtils.clamp(this.dist * Math.exp(this.hold.zoom * dt * 0.9), this.minDist, this.maxDist);
        this._touch();
      }
      // inertia
      this.az += this.vAz * dt;
      this.el = THREE.MathUtils.clamp(this.el + this.vEl * dt, this.minEl, this.maxEl);
      const damp = Math.exp(-dt * 3.2);
      this.vAz *= damp;
      this.vEl *= damp;
      // idle drift: the turntable keeps turning, very slowly
      const idle = (performance.now() - this.lastInteract) / 1000;
      if (this.enabled && !this.reduced && idle > 9 && !this.drag) this.az += dt * 0.035 * Math.min(1, (idle - 9) / 3);
    }
    const ce = Math.cos(this.el);
    this.camera.position.set(
      this.target.x + this.dist * Math.sin(this.az) * ce,
      this.target.y + this.dist * Math.sin(this.el),
      this.target.z + this.dist * Math.cos(this.az) * ce,
    );
    this.camera.lookAt(this.target);
  }
}

// Pose that frames a screen head-on so it fills ~60% of the view height.
export function focusPose(hs, camera) {
  const n = hs.normal;
  const vfov = THREE.MathUtils.degToRad(camera.fov);
  const t = 2 * Math.tan(vfov / 2);
  const [w, h] = hs.size;
  const dist = Math.max(h / 0.6 / t, w / 0.72 / (t * camera.aspect));
  const az = Math.atan2(n.x, n.z);
  const el = Math.max(Math.asin(THREE.MathUtils.clamp(n.y, -1, 1)) + 0.04, 0.03);
  return { target: hs.target.clone(), az, el, dist: Math.max(dist, 0.9) };
}

// Pose for "visiting" a stop from the dock: the screen in context, still part of the street.
export function visitPose(hs, camera) {
  const f = focusPose(hs, camera);
  if (hs.visit) {
    // screens behind glass: a low, closer angle so the line of sight passes through the window
    return { target: hs.target.clone(), az: hs.visit.az ?? f.az, el: hs.visit.el, dist: hs.visit.dist };
  }
  const dist = THREE.MathUtils.clamp(f.dist * 3.4, 9, 24);
  const el = hs.id === 'billboard' ? 0.22 : hs.id === 'vending' ? 0.3 : 0.34;
  const target = hs.target.clone();
  target.y = Math.max(target.y, 1.4);
  return { target, az: f.az, el, dist };
}
