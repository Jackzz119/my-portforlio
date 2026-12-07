// Entering the dream (≤ 11 s): from high above the cloud sea, glide down to the lobby gate,
// pass the host's portrait and arrive at the arcade facing the mirror pool.
// Click / any key skips; ?skipIntro=1 never starts it; reduced motion gets a 3 s version.
import { CatmullRomCurve3, Vector3 } from 'three/webgpu';

const KEYS = [
  // t, position, look-at
  [0.0, [0, 44, 112], [0, 3, 0]],
  [3.0, [9, 25, 76], [0, 3, 8]],
  [5.6, [1.5, 9.5, 47], [0, 3, 22]],
  [7.5, [0, 2.6, 34.5], [0, 2.4, 22]],
  [9.0, [0.4, 1.8, 26.8], [5, 2.6, 25.4]],
  [10.8, [0, 1.62, 18.2], [0, 1.5, 0]],
];
const REDUCED = [[0, [0, 1.62, 21.5], [0, 1.6, 0]], [3.0, [0, 1.62, 18.2], [0, 1.5, 0]]];

export const INTRO_END = { x: 0, z: 18.2, yaw: 0 };

export function createIntro(camera, { reduced, onTitle }) {
  const keys = reduced ? REDUCED : KEYS;
  const dur = keys[keys.length - 1][0];
  const pos = new CatmullRomCurve3(keys.map((k) => new Vector3(...k[1])), false, 'centripetal');
  const look = keys.map((k) => new Vector3(...k[2]));
  const tmpL = new Vector3();
  let t = 0, active = false, done = null, titleShown = false;

  function sample(time) {
    // map time → curve parameter piecewise so each key lands on its timestamp
    let i = 0;
    while (i < keys.length - 2 && time > keys[i + 1][0]) i++;
    const t0 = keys[i][0], t1 = keys[i + 1][0];
    const f = Math.min(1, Math.max(0, (time - t0) / (t1 - t0)));
    const e = f * f * (3 - 2 * f);
    const u = (i + (i === 0 ? f * 0.6 + e * 0.4 : e)) / (keys.length - 1);
    camera.position.copy(pos.getPoint(Math.min(1, u)));
    tmpL.copy(look[i]).lerp(look[i + 1], e);
    camera.lookAt(tmpL);
  }

  return {
    get active() { return active; },
    duration: dur,
    start(onDone) { t = 0; active = true; done = onDone; sample(0); },
    update(dt) {
      if (!active) return;
      t += dt;
      if (!titleShown && t > 0.3) { titleShown = true; onTitle?.(true); }
      if (titleShown && t > (reduced ? 2.2 : 5.4)) onTitle?.(false);
      if (t >= dur) { this.finish(); return; }
      sample(t);
    },
    finish() {
      if (!active) return;
      active = false; onTitle?.(false);
      const cb = done; done = null; cb?.();
    },
  };
}
