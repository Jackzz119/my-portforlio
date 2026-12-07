// Deep Dive — runtime flags, counts, world layout and the two palettes.
const qs = new URLSearchParams(location.search);
const flag = (k) => qs.has(k) && !['0', 'false', 'no'].includes(qs.get(k));

const coarse = matchMedia('(pointer: coarse)').matches;
export const IS_TOUCH = coarse || navigator.maxTouchPoints > 0 && 'ontouchstart' in window;
export const IS_PHONE = IS_TOUCH && Math.min(innerWidth, innerHeight) < 620;

export const FLAGS = {
  debug: flag('debug'),
  forceWebGL: flag('forceWebGL'),
  skipIntro: flag('skipIntro'),
  // phones start on the light preset; ?quality=high|low overrides
  quality: qs.get('quality') === 'low' ? 'low' : qs.get('quality') === 'high' ? 'high' : IS_PHONE ? 'low' : 'high',
  style: qs.get('style') === 'dawn' ? 'dawn' : 'midnight',
  reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
};

// GPU simulation sizes. Fish: 6 biome schools x 4096 + one free school of 8192 = 32,768.
export const COUNTS = {
  school: 4096,
  biomeSchools: 6,
  freeFish: 8192,
  snow: 1 << 20, // 1,048,576 marine-snow particles
};
COUNTS.fish = COUNTS.school * COUNTS.biomeSchools + COUNTS.freeFish;

export const WORLD = {
  surfaceY: 0,
  plateauY: -24, // moonlit seamount where the dive lands
  basinY: -46, // the glowing deep where the biomes live
  radius: 150, // soft current pushes you back past this
  snowBox: 72, // marine snow wraps in a camera-centred box this wide
};

// Terrain height: a plateau (r < 18) that slopes into a basin, plus slow dunes.
export function heightAt(x, z) {
  const r = Math.hypot(x, z);
  const t = Math.min(1, Math.max(0, (r - 16) / 24));
  const s = t * t * (3 - 2 * t);
  let h = WORLD.plateauY + (WORLD.basinY - WORLD.plateauY) * s;
  h += 2.4 * Math.sin(x * 0.043 + 1.3) * Math.cos(z * 0.037 - 0.4);
  h += 1.1 * Math.sin(x * 0.11 + z * 0.07) + 0.5 * Math.sin(x * 0.23 - z * 0.19 + 2.1);
  const edge = Math.min(1, Math.max(0, (r - 110) / 50));
  h -= edge * edge * 30; // the world falls away into the abyss at its rim
  return h;
}

export const BUOY = { x: 15, z: -12 };

// Palettes: every colour the scene reads goes through these, so the style switch is one lerp.
export const PALETTES = {
  midnight: {
    label: 'Midnight',
    fog: '#051a2d', fogDensity: 0.028, fogAbove: '#0b1628', fogDensityAbove: 0.0065,
    bgTop: '#0c3450', bgBottom: '#010509',
    ambient: '#173d57', caustic: '#a8dcff', causticK: 0.5, shaft: '#8cc8ff', shaftK: 0.34,
    snow: '#9fc4ef', snowK: 0.055, plankton: '#38f6e6',
    bio: 1.0, exposure: 1.0,
    skyTop: '#03060f', skyHorizon: '#18294a', moon: '#e8f0ff', moonDir: [-0.33, 0.42, -0.85],
    waterDeep: '#020a14', waterTint: '#0d2a48', player: '#c8fbff',
  },
  dawn: {
    label: 'Dawn shallows',
    fog: '#0d5a6c', fogDensity: 0.021, fogAbove: '#f2c2a6', fogDensityAbove: 0.0042,
    bgTop: '#56c1cb', bgBottom: '#05283a',
    ambient: '#4e9fb0', caustic: '#fff0c2', causticK: 1.5, shaft: '#ffe9b8', shaftK: 0.8,
    snow: '#fff2d6', snowK: 0.1, plankton: '#86fbff',
    bio: 0.6, exposure: 1.06,
    skyTop: '#3f72ad', skyHorizon: '#ffb48c', moon: '#fff0c4', moonDir: [0.52, 0.26, -0.81],
    waterDeep: '#0c3d56', waterTint: '#2f93a3', player: '#fff6dc',
  },
};

// Each biome: where it lives (x, z on the basin floor), how high it floats,
// where its fish spell the title, and the shape of its motif in the score.
export const BIOMES = [
  { slug: 'sugar-spire', x: -14, z: -60, lift: 0, textY: 21, name: 'Candy coral spire', short: 'Sugar Spire' },
  { slug: 'night-shift-monsters', x: 46, z: -40, lift: 0, textY: 13, name: 'Sunken night shop', short: 'Night Shift' },
  { slug: 'realtime-game-platform', x: 66, z: 26, lift: 21, textY: 12, name: 'Whale-sized machine', short: 'Platform' },
  { slug: 'operator-portal', x: 8, z: 64, lift: 0, textY: 15, name: 'Console reef', short: 'Ops' },
  { slug: 'orbital-visualizer', x: -58, z: 34, lift: 17, textY: 12, name: 'Orbital jelly cloud', short: 'Orbital' },
  { slug: 'double-shot-lab', x: -56, z: -24, lift: 0, textY: 16, name: 'Hydrothermal lab', short: 'Lab' },
];
