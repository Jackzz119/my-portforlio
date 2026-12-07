// URL flags, device hints and quality presets. No three.js import here, so the
// 2D fallback can use it even when the CDN is unreachable.
const q = new URLSearchParams(location.search);
const num = (k) => (q.has(k) ? Number(q.get(k)) : NaN);

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const coarsePointer = matchMedia('(pointer: coarse)').matches;
export const smallScreen = Math.min(innerWidth, innerHeight) < 620;

export const store = {
  get(k, d = null) { try { const v = localStorage.getItem('dreamGallery.' + k); return v === null ? d : v; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('dreamGallery.' + k, String(v)); } catch { /* private mode */ } },
};

export const params = {
  debug: q.get('debug') === '1',
  forceWebGL: q.get('forceWebGL') === '1',
  skipIntro: q.get('skipIntro') === '1',
  quality: q.get('quality') === 'low' || q.get('quality') === 'high' ? q.get('quality') : null,
  style: q.get('style') === 'dusk' || q.get('style') === 'day' ? q.get('style') : null,
  petals: Number.isFinite(num('petals')) ? Math.round(Math.min(1e6, Math.max(1000, num('petals')))) : null,
};

// Everything that costs GPU time lives here, so a quality switch is one object swap.
export const PRESETS = {
  high: { name: 'high', dprCap: 1.5, petals: 200000, livePortals: 3, portalRes: [640, 836], portalSamples: 4, reflection: 0.5, shadowMap: 2048, post: true, godrays: true },
  low: { name: 'low', dprCap: 1, petals: 120000, livePortals: 2, portalRes: [400, 522], portalSamples: 0, reflection: 0.35, shadowMap: 1024, post: false, godrays: false },
};

// Not persisted on purpose: every fresh visit (and every test run) starts on the documented default.
export function initialQuality() {
  if (params.quality) return params.quality;
  return coarsePointer && smallScreen ? 'low' : 'high';
}
