/**
 * Keyframe track utilities for the hero cinema.
 * Every scene property is a pure function of scroll progress p ∈ [0,1],
 * so scrolling up rewinds the show for free.
 */
import * as THREE from "three";

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Progress within a beat window [a, b], clamped to 0..1. */
export const seg = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));

/** smoothstep easing — the default "film" feel */
export const smooth = (t: number) => t * t * (3 - 2 * t);

/** ease-out cubic — snappy start, soft landing (mechanical moves) */
export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

/** ease-in-out cubic — heavier, camera dolly feel */
export const easeInOut = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

export interface NumKey {
  at: number;
  v: number;
  ease?: (t: number) => number;
}

export interface Vec3Key {
  at: number;
  v: [number, number, number];
  ease?: (t: number) => number;
}

/** Piecewise scalar track: keys sorted by `at`, segment easing per key-to-key span. */
export function track(keys: NumKey[], p: number): number {
  if (p <= keys[0].at) return keys[0].v;
  const last = keys[keys.length - 1];
  if (p >= last.at) return last.v;
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (p >= a.at && p <= b.at) {
      const t = (p - a.at) / (b.at - a.at);
      return THREE.MathUtils.lerp(a.v, b.v, (b.ease ?? smooth)(t));
    }
  }
  return last.v;
}

/** Piecewise vec3 track, writes into `out` (no per-frame allocation). */
export function trackV3(keys: Vec3Key[], p: number, out: THREE.Vector3): THREE.Vector3 {
  if (p <= keys[0].at) return out.set(...keys[0].v);
  const last = keys[keys.length - 1];
  if (p >= last.at) return out.set(...last.v);
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (p >= a.at && p <= b.at) {
      const t = (p - a.at) / (b.at - a.at);
      const e = (b.ease ?? smooth)(t);
      return out.set(
        THREE.MathUtils.lerp(a.v[0], b.v[0], e),
        THREE.MathUtils.lerp(a.v[1], b.v[1], e),
        THREE.MathUtils.lerp(a.v[2], b.v[2], e),
      );
    }
  }
  return out.set(...last.v);
}
