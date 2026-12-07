// Deep Dive — boot, intro, the swim loop and the automation hooks (window.__pitch).
import { profile, projects, skills } from '../../shared/content.js';
import { FLAGS, COUNTS, IS_TOUCH, IS_PHONE, BUOY, BIOMES, PALETTES, heightAt, WORLD } from './config.js';
import { createHud } from './hud.js';

const pitch = (window.__pitch = {
  id: 'C-deep-dive',
  backend: 'none',
  ready: false,
  phase: 'loading',
  quality: FLAGS.quality,
  style: FLAGS.style,
  stats: { boids: 0, snow: 0 },
  open: () => false,
  close: () => false,
});

// Biome descriptors exist before 3D so the 2D list, compass and cards share one source.
const biomeInfo = BIOMES.map((b) => ({ ...b, project: projects.find((p) => p.slug === b.slug), center: { x: b.x, y: 0, z: b.z } }));
const hud = createHud({ profile, projects, skills, biomes: biomeInfo });
pitch.open = (slug) => (slug === 'about' ? (hud.openAbout(), true) : hud.openCard(slug));
pitch.close = () => !!hud.closeAll();

function fallback(reason) {
  pitch.backend = 'none';
  pitch.phase = 'fallback';
  pitch.ready = true;
  hud.showFallback(reason);
}

function webgl2Available() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}

async function boot() {
  const hasGPU = 'gpu' in navigator;
  if (!webgl2Available() && (!hasGPU || FLAGS.forceWebGL)) {
    fallback('This browser can’t run WebGPU or WebGL2, so here is the whole sea as a list.');
    return;
  }
  let world;
  try {
    const mod = await import('./world.js');
    world = await mod.startWorld({ hud, pitch, profile, projects, biomeInfo });
  } catch (err) {
    console.warn('[deep-dive] 3D unavailable:', err);
    fallback('3D could not start on this device, so here is the whole sea as a list.');
    return;
  }
  return world;
}

boot();
