// Boot: capability check → load the 3D app; anything fails → the 2D list (never a white screen).
import { params } from './params.js';
import { createUI } from './ui.js';

let dispatch = (a) => {
  if (a === 'list') ui.showList(true);
  if (a === 'list-close') ui.showList(false);
};
const ui = createUI((a, slug, e) => dispatch(a, slug, e));

window.__pitch = {
  id: 'B-dream-gallery', backend: null, ready: false, quality: null,
  stats: { livePortals: 0, petals: 0, fps: 0 },
  open: () => false, close: () => false,
};

function hasWebGL2() {
  try { const c = document.createElement('canvas'); const gl = c.getContext('webgl2'); gl?.getExtension('WEBGL_lose_context')?.loseContext(); return !!gl; } catch { return false; }
}
async function detect() {
  if (!params.forceWebGL && navigator.gpu) {
    try { if (await navigator.gpu.requestAdapter()) return 'webgpu'; } catch { /* fall through */ }
  }
  return hasWebGL2() ? 'webgl2' : null;
}
function fallback(msg) {
  ui.hideLoading();
  ui.showList(true, msg);
  Object.assign(window.__pitch, { backend: 'none', ready: true });
}

(async () => {
  ui.setLoading(0.08, 'Checking your graphics…');
  const mode = await detect();
  if (!mode) { fallback('This browser can’t open the 3D gallery (no WebGPU or WebGL2), so here is everything as a 2D list.'); return; }
  try {
    ui.setLoading(0.2, 'Fetching the dream…');
    const app = await import('./app.js');
    await app.start({ ui, mode, setDispatch: (fn) => (dispatch = fn) });
  } catch (err) {
    console.warn('[dream] 3D could not start, showing the 2D list instead:', err);
    fallback('The 3D gallery could not start on this device, so here is everything as a 2D list.');
  }
})();
