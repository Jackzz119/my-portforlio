// Night Shift Block — pitch A. Boot, state machine, intro, interaction, automation hooks.

import * as THREE from 'three/webgpu';
import * as content from '../shared/content.js';
import { buildWorld, LAYER } from './world.js';
import { createRain, RAIN_COUNT } from './rain.js';
import { createPost } from './post.js';
import { Turntable, focusPose, visitPose } from './controls.js';
import { Sound } from './audio.js';
import { createUI } from './ui.js';
import { U, backgroundNode } from './materials.js';

// ------------------------------------------------------------------ flags
const params = new URLSearchParams(location.search);
const flag = (k) => params.has(k) && !['0', 'false', 'no'].includes(params.get(k));
const DEBUG = flag('debug');
const FORCE_WEBGL = flag('forceWebGL');
const SKIP_INTRO = flag('skipIntro');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let quality = params.get('quality') === 'low' ? 'low' : 'high';

const { profile, projects, getProject } = content;
const ui = createUI({ content, reducedMotion: reduced });
const sound = new Sound();

// ------------------------------------------------------------------ automation hook (exists from the first line)
const pending = [];
const pitch = (window.__pitch = {
  id: 'A-night-shift-block',
  backend: null,
  ready: false,
  quality,
  style: 'rain',
  state: 'loading',
  stats: { rain: 0, rainDrawn: 0, splashSlots: 0, collisionMap: '512x512', fps: 0, drawCalls: 0 },
  timing: {},
  open: (slug) => (app ? app.openProject(slug) : new Promise((r) => pending.push(() => r(app.openProject(slug))))),
  close: () => (app ? app.closeAny() : Promise.resolve(false)),
  about: () => app?.openAbout(),
  contact: () => app?.openContact(),
  setStyle: (s) => app?.setStyle(s === 'dawn'),
  setQuality: (q) => app?.setQuality(q === 'low' ? 'low' : 'high'),
  audioState: () => sound.contextState,
});
let app = null;

ui.setQuality(quality);
ui.renderList({ has3D: true });

// ------------------------------------------------------------------ capability check & fallback
function hasWebGL2() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    const ok = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return ok;
  } catch (e) {
    return false;
  }
}

function fallback(note) {
  pitch.backend = 'none';
  pitch.state = 'fallback';
  pitch.ready = true;
  ui.showFallback(note);
}

boot().catch((err) => {
  console.warn('[night-shift] 3D failed, showing the 2D list instead:', err);
  fallback('3D could not start on this device — here is everything as a plain list.');
});

async function boot() {
  const webgpuAvailable = !!navigator.gpu && !FORCE_WEBGL;
  if (!webgpuAvailable && !hasWebGL2()) {
    fallback('This browser has neither WebGPU nor WebGL2, so the 3D street is off. Everything is here as a plain list.');
    return;
  }
  ui.loaderLine(webgpuAvailable ? 'Warming up the block · WebGPU' : 'Warming up the block · WebGL2');

  const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: FORCE_WEBGL });
  await renderer.init();
  pitch.timing.rendererInit = Math.round(performance.now());
  const backend = renderer.backend.isWebGPUBackend ? 'webgpu' : 'webgl2';
  pitch.backend = backend;
  ui.setBackend(backend);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = quality !== 'low';
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const stage = document.getElementById('stage');
  stage.appendChild(renderer.domElement);
  renderer.domElement.setAttribute('aria-label', 'A miniature street corner at 2 AM. Use the dock or the project list to browse.');

  const dprFor = (q) => Math.min(window.devicePixelRatio || 1, q === 'low' ? 1 : 1.5);
  renderer.setPixelRatio(dprFor(quality));
  renderer.setSize(window.innerWidth, window.innerHeight);

  // scene
  const scene = new THREE.Scene();
  scene.backgroundNode = backgroundNode();
  const fogNight = new THREE.Color(0x090c16);
  const fogDawn = new THREE.Color(0x6b5a78);
  scene.fog = new THREE.Fog(fogNight.clone(), 60, 150);
  scene.environment = makeEnvironment();
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(30, window.innerWidth / window.innerHeight, 0.1, 400);
  camera.layers.enable(LAYER.RAIN);

  ui.loaderLine('Building the street…');
  const world = await buildWorld({ scene, content, quality });
  pitch.timing.worldBuilt = Math.round(performance.now());
  const rain = createRain({ renderer, world, count: RAIN_COUNT });
  rain.meshes.forEach((m) => scene.add(m));
  const post = createPost(renderer, scene, camera);
  post.setQuality(quality);
  const controls = new Turntable(camera, renderer.domElement, { reducedMotion: reduced });

  // framing that adapts to the viewport (portrait phones get a wider lens and more distance)
  const frame0 = { dist: 44 };
  function fitCamera() {
    if (!window.innerWidth || !window.innerHeight) return; // hidden / collapsed viewport: keep the last framing
    const aspect = window.innerWidth / window.innerHeight;
    camera.aspect = aspect;
    camera.fov = aspect < 0.85 ? 40 : 30;
    camera.updateProjectionMatrix();
    const vfov = THREE.MathUtils.degToRad(camera.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect);
    frame0.dist = 11.6 / Math.sin(Math.min(vfov, hfov) / 2);
    controls.minDist = frame0.dist * 0.32;
    controls.maxDist = frame0.dist * 1.3;
  }
  fitCamera();
  const defaultPose = () => ({ target: new THREE.Vector3(0.0, 3.3, -0.6), az: 0.66, el: 0.44, dist: frame0.dist });
  controls.setPose(defaultPose());

  ui.loaderLine('Compiling shaders…');
  rain.init();
  try {
    await Promise.race([renderer.compileAsync(scene, camera), new Promise((r) => setTimeout(r, 4000))]);
  } catch (e) {
    // compile on first frame instead
  }
  pitch.timing.compiled = Math.round(performance.now());

  // ---------------------------------------------------------------- state
  let state = 'loading'; // loading · intro · free · flying · card
  let cardKind = null;   // project · about · contact
  let currentSlug = null;
  let savedPose = null;
  let hovered = null;
  let pointer = null;
  let armed = null;
  let dockIndex = -1;
  let dawnTarget = 0;
  let firstFrame = true;
  const setState = (s) => { state = s; pitch.state = s; };
  const hotspotById = (id) => world.hotspots.find((h) => h.id === id);
  const primaryHotspot = (slug) => world.hotspots.find((h) => h.slug === slug && h.id !== 'billboard');
  const raycaster = new THREE.Raycaster();
  raycaster.layers.set(LAYER.PROXY);
  raycaster.layers.enable(LAYER.MAIN);
  const pickables = [...world.clickables, ...world.occluders];
  const ndc = new THREE.Vector2();

  function pick(x, y) {
    ndc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(pickables, false);
    for (const h of hits) {
      if (h.object.userData.info) return h.object;
      return null; // something solid is in front
    }
    return null;
  }

  // ---------------------------------------------------------------- billboard rotation
  const bb = world.billboard;
  const bbState = { t: 0, every: 7.0, trans: 0, transDur: 1.1, a: 0, b: 1 };
  const bbSlugA = () => bb.order[bbState.a];
  const bbSlugB = () => bb.order[bbState.b];
  const currentBillboardSlug = () => (bb.mixU.value < 0.5 ? bbSlugA() : bbSlugB());
  function setBillboardSlot(slot, slug) {
    const p = getProject(slug);
    const u = bb.uni;
    if (slot === 'A') {
      u.mapA.value = world.imgTex[slug];
      u.overlayA.value = bb.overlay[slug];
      u.accentA.value.set(p.accent);
      u.accent2A.value.set(p.accent2);
    } else {
      u.mapB.value = world.imgTex[slug];
      u.overlayB.value = bb.overlay[slug];
      u.accentB.value.set(p.accent);
      u.accent2B.value.set(p.accent2);
    }
  }
  const tintTarget = new THREE.Color();
  function updateBillboard(dt) {
    const paused = (hovered && hovered.userData.info.kind === 'billboard') || (state === 'card' && cardKind === 'project' && savedFrom === 'billboard');
    if (bbState.trans > 0) {
      bbState.trans = Math.min(1, bbState.trans + dt / bbState.transDur);
      bb.mixU.value = bbState.trans;
      if (bbState.trans >= 1) {
        bbState.a = bbState.b;
        bbState.b = (bbState.b + 1) % bb.order.length;
        setBillboardSlot('A', bbSlugA());
        setBillboardSlot('B', bbSlugB());
        bb.mixU.value = 0;
        bbState.trans = 0;
        bbState.t = 0;
      }
    } else if (!paused) {
      bbState.t += dt;
      if (bbState.t > bbState.every) bbState.trans = 0.0001;
    }
    const p = getProject(currentBillboardSlug());
    tintTarget.set(p.accent);
    U.billboardTint.value.lerp(tintTarget, Math.min(1, dt * 3));
    world.lights.billboard.color.copy(U.billboardTint.value);
  }
  let savedFrom = null;

  // ---------------------------------------------------------------- hover & labels
  const labelPos = new THREE.Vector3();
  function infoFor(proxyOrHs) {
    const info = proxyOrHs.userData ? proxyOrHs.userData.info : proxyOrHs;
    if (info.kind === 'billboard') {
      const p = getProject(currentBillboardSlug());
      return { ...info, title: p.title, meta: `${p.category} · ${p.year}`, ch: `CH ${String(ui.chOf(p.slug)).padStart(2, '0')}`, accent: p.accent, where: 'Rooftop billboard · featured' };
    }
    return info;
  }
  let labelQuietUntil = 0;
  function setHover(proxy) {
    if (proxy === hovered) return;
    hovered = proxy;
    stage.classList.toggle('is-hot', !!proxy);
    if (proxy && performance.now() > labelQuietUntil) {
      sound.sfx('hover');
      ui.showLabel(infoFor(proxy));
    } else ui.showLabel(null);
  }
  function quietLabel(ms) {
    labelQuietUntil = performance.now() + ms;
    ui.showLabel(null);
  }
  controls.on('hover', (p) => { pointer = p; });
  controls.on('interact', () => {
    if (state === 'free') ui.nameCard('docked');
  });

  // screens take turns to "wink" (a slow chase around the block) so visitors learn they are clickable
  const winkable = world.clickables.filter((c) => c.userData.hover);
  function hoverWeights(dt) {
    const k = Math.min(1, dt * 8);
    const tt = performance.now() / 1000;
    winkable.forEach((c, i) => {
      const hu = c.userData.hover;
      let on = c === hovered || (armed && armed.mesh === c.userData.object) ? 1 : 0;
      if (!on && state === 'free' && !reduced) {
        const phase = (tt * 0.55 - i * 0.9) % (winkable.length * 0.9 + 2.5);
        on = phase > 0 && phase < 0.9 ? Math.sin((phase / 0.9) * Math.PI) * 0.55 : 0;
      }
      hu.value += (on - hu.value) * k;
    });
    if (bb.hover) {
      const on = (hovered && hovered.userData.info.kind === 'billboard') || (armed && armed.id === 'billboard') ? 1 : 0;
      bb.hover.value += (on - bb.hover.value) * k;
    }
  }

  function project(obj, yOffset = 0) {
    obj.getWorldPosition ? obj.getWorldPosition(labelPos) : labelPos.copy(obj);
    labelPos.y += yOffset;
    labelPos.project(camera);
    return { x: (labelPos.x * 0.5 + 0.5) * window.innerWidth, y: (-labelPos.y * 0.5 + 0.5) * window.innerHeight, behind: labelPos.z > 1 };
  }

  // ---------------------------------------------------------------- tweens (uniforms)
  const tweens = [];
  function tween(u, to, dur) {
    return new Promise((resolve) => {
      const from = u.value;
      for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i].u === u) tweens.splice(i, 1);
      if (dur <= 0) { u.value = to; resolve(); return; }
      tweens.push({ u, from, to, t: 0, dur, resolve });
    });
  }
  function updateTweens(dt) {
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i];
      tw.t = Math.min(1, tw.t + dt / tw.dur);
      const k = tw.t * tw.t * (3 - 2 * tw.t);
      tw.u.value = tw.from + (tw.to - tw.from) * k;
      if (tw.t >= 1) {
        tweens.splice(i, 1);
        tw.resolve();
      }
    }
  }

  // ---------------------------------------------------------------- open / close
  const D = (normal, fast) => (reduced ? fast : normal);

  async function enterCard(hs) {
    if (state === 'intro') finishIntro();
    if (state === 'flying') await waitFor(() => state !== 'flying', 3000);
    if (state === 'card') await closeCard({ keepCamera: true });
    if (state !== 'free') return false;
    if (!savedPose) savedPose = controls.getPose();
    setState('flying');
    setHover(null);
    controls.enabled = false;
    ui.nameCard('docked');
    sound.sfx('tune');
    if (hs) {
      if (hs.tuneU) tween(hs.tuneU, 1, 0.5);
      await controls.flyTo(focusPose(hs, camera), D(1.15, 0.3), { arc: 0.06 });
    }
    tween(post.u.crt, 1, D(0.28, 0.05));
    tween(post.u.dim, 1, D(0.5, 0.1));
    return true;
  }

  async function openProject(slug, hsOverride = null) {
    const p = getProject(slug);
    if (!p) return false;
    if (state === 'card' && cardKind === 'project') {
      // channel surf without leaving the "TV"
      currentSlug = slug;
      sound.sfx('zap');
      ui.zapProject(p);
      const hs = hsOverride || primaryHotspot(slug);
      if (hs) controls.flyTo(focusPose(hs, camera), D(0.8, 0.2));
      return true;
    }
    const hs = hsOverride || primaryHotspot(slug);
    savedFrom = hs ? hs.id : null;
    if (!(await enterCard(hs))) return false;
    cardKind = 'project';
    currentSlug = slug;
    ui.showProject(p);
    setState('card');
    if (hs && hs.tuneU) tween(hs.tuneU, 0, 0.6);
    return true;
  }

  async function openAbout(section = null) {
    const hs = section === 'skills' ? hotspotById('vending') : hotspotById('cafe-sign');
    if (!(await enterCard(hs))) return false;
    cardKind = 'about';
    ui.showAbout(section);
    setState('card');
    return true;
  }

  async function openContact() {
    if (!(await enterCard(hotspotById('post')))) return false;
    sound.sfx('post');
    cardKind = 'contact';
    ui.showContact();
    setState('card');
    return true;
  }

  async function closeCard({ keepCamera = false } = {}) {
    if (state !== 'card') return false;
    setState('flying');
    sound.sfx('off');
    if (cardKind === 'project') await ui.hideCard();
    else if (cardKind === 'about') await ui.hideAbout();
    else if (cardKind === 'contact') await ui.hideContact();
    cardKind = null;
    tween(post.u.crt, 0, D(0.3, 0.05));
    tween(post.u.dim, 0, D(0.6, 0.1));
    for (const h of world.hotspots) if (h.tuneU) h.tuneU.value = 0;
    if (!keepCamera && savedPose) await controls.flyTo(savedPose, D(1.0, 0.25), { arc: 0.04 });
    savedPose = keepCamera ? savedPose : null;
    controls.enabled = true;
    setState('free');
    return true;
  }

  async function closeAny() {
    if (ui.listOpen()) {
      await ui.hideList();
      return true;
    }
    if (state === 'flying') await waitFor(() => state !== 'flying', 3000);
    return closeCard();
  }

  function zap(dir) {
    if (state !== 'card' || cardKind !== 'project') return;
    const i = projects.findIndex((p) => p.slug === currentSlug);
    const next = projects[(i + dir + projects.length) % projects.length];
    openProject(next.slug);
  }

  function waitFor(cond, timeout) {
    return new Promise((resolve) => {
      const t0 = performance.now();
      const tick = () => (cond() || performance.now() - t0 > timeout ? resolve() : requestAnimationFrame(tick));
      tick();
    });
  }

  // ---------------------------------------------------------------- activation of anything clickable
  const monsterLines = [
    'Five more minutes.', 'We\'re open. Technically.', 'The rain is nice tonight.', 'Snacks are free if you don\'t tell anyone.',
    'Clicking me gives you feelings, not coins.', 'Zzz… huh? Oh. Hi.', 'Night shift is the best shift.',
  ];
  let lineIx = 0;
  function activate(info, proxy) {
    switch (info.kind) {
      case 'project': return openProject(info.slug, hotspotById(info.id));
      case 'billboard': return openProject(currentBillboardSlug(), hotspotById('billboard'));
      case 'about': return openAbout(info.section || null);
      case 'contact': return openContact();
      case 'monster': {
        const m = proxy.userData.object;
        m.userData.react = 1;
        quietLabel(2600);
        sound.sfx('monster');
        const s = project(m, 1.0);
        ui.bubble(monsterLines[lineIx++ % monsterLines.length], s.x, s.y);
        bubbleTarget = m;
        return null;
      }
      case 'cat': {
        quietLabel(2600);
        sound.sfx('meow');
        const s = project(proxy.userData.object, 0.5);
        ui.bubble('=^.^=  The night manager is asleep.', s.x, s.y);
        bubbleTarget = proxy.userData.object;
        return null;
      }
      case 'jingle': {
        quietLabel(2600);
        sound.sfx('coin');
        const s = project(proxy.userData.object, 0.5);
        ui.bubble('HIGH SCORE · CZ · 999 999. Insert coin to continue.', s.x, s.y);
        bubbleTarget = proxy.userData.object;
        return null;
      }
      default: return null;
    }
  }
  let bubbleTarget = null;

  controls.on('tap', ({ x, y }) => {
    if (state === 'intro') { finishIntro(); return; }
    if (state !== 'free') return;
    const proxy = pick(x, y);
    if (proxy) activate(proxy.userData.info, proxy);
  });

  // ---------------------------------------------------------------- dock
  function dockGo(dir) {
    if (state === 'intro') finishIntro();
    if (state !== 'free') return;
    const n = world.hotspots.length;
    dockIndex = dockIndex < 0 ? (dir > 0 ? 0 : n - 1) : (dockIndex + dir + n) % n;
    armed = world.hotspots[dockIndex];
    ui.setDock(infoFor(armed), true);
    ui.nameCard('docked');
    sound.sfx('tick');
    controls.flyTo(visitPose(armed, camera), D(1.25, 0.3), { arc: 0.05 });
  }
  function dockActivate() {
    if (state === 'intro') { finishIntro(); return; }
    if (!armed) { dockGo(1); return; }
    const info = armed.kind === 'billboard' ? { kind: 'billboard' } : armed;
    activate(info, null);
  }

  // ---------------------------------------------------------------- style & quality
  function setStyle(dawn) {
    dawnTarget = dawn ? 1 : 0;
    pitch.style = dawn ? 'dawn' : 'rain';
    ui.setStyle(dawn);
    sound.sfx('toggle');
    ui.toast(dawn ? '05:40 · First light · the rain is letting up' : '02:00 · Rain · the block is on shift');
  }
  function setQuality(q) {
    quality = q;
    pitch.quality = q;
    ui.setQuality(q);
    renderer.setPixelRatio(dprFor(q));
    post.setQuality(q);
    world.reflection.reflector.resolutionScale = q === 'low' ? 0.3 : 0.5;
  }

  ui.handlers = {
    sound: async () => {
      if (sound.on) {
        sound.disable();
        ui.setSound(false);
      } else {
        await sound.enable();
        ui.setSound(true);
      }
    },
    style: () => setStyle(dawnTarget === 0),
    quality: () => {
      setQuality(quality === 'high' ? 'low' : 'high');
      ui.toast(quality === 'low' ? 'Quality: low · no depth blur, lighter reflections' : 'Quality: high');
    },
    dock: dockGo,
    dockActivate,
    close: () => closeAny(),
    zap,
    openProject: (slug) => openProject(slug),
    listOpened: () => { if (state === 'intro') finishIntro(); controls.enabled = false; },
    listClosed: () => { controls.enabled = state === 'free'; },
  };

  // ---------------------------------------------------------------- keyboard
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (state === 'intro') { finishIntro(); e.preventDefault(); return; }
    if (ui.listOpen()) {
      if (e.key === 'Escape') ui.hideList();
      return;
    }
    if (state === 'card') {
      if (e.key === 'Escape') closeAny();
      else if (cardKind === 'project' && e.key === 'ArrowRight') zap(1);
      else if (cardKind === 'project' && e.key === 'ArrowLeft') zap(-1);
      return;
    }
    if (state !== 'free') return;
    const tag = document.activeElement && document.activeElement.tagName;
    if ((e.key === 'Enter' || e.key === ' ') && (tag === 'BUTTON' || tag === 'A')) return;
    switch (e.key) {
      case 'ArrowRight': dockGo(1); e.preventDefault(); break;
      case 'ArrowLeft': dockGo(-1); e.preventDefault(); break;
      case 'Enter': dockActivate(); break;
      case 'a': case 'A': controls.hold.az = -1; break;
      case 'd': case 'D': controls.hold.az = 1; break;
      case 'w': case 'W': controls.hold.el = 1; break;
      case 's': case 'S': controls.hold.el = -1; break;
      case '+': case '=': controls.hold.zoom = -1; break;
      case '-': case '_': controls.hold.zoom = 1; break;
      default: break;
    }
  });
  window.addEventListener('keyup', (e) => {
    if ('aAdD'.includes(e.key)) controls.hold.az = 0;
    if ('wWsS'.includes(e.key)) controls.hold.el = 0;
    if ('+=-_'.includes(e.key)) controls.hold.zoom = 0;
  });

  // ---------------------------------------------------------------- intro: the block switches on
  const intro = { t: 0, captions: 0 };
  const lightOrder = reduced
    ? [['street', 0.2], ['cafe', 0.4], ['shop', 0.6], ['arcade', 0.8], ['studio', 1.0], ['city', 1.0], ['billboard', 1.2]]
    : [['street', 2.5], ['cafe', 4.1], ['shop', 4.9], ['arcade', 5.6], ['studio', 6.3], ['city', 6.3], ['billboard', 7.1]];
  const INTRO_END = reduced ? 3.0 : 10.2;
  const stutter = (x) => (x < 0 ? 0 : x < 0.07 ? 0.85 : x < 0.16 ? 0.05 : x < 0.27 ? 0.95 : x < 0.34 ? 0.15 : x < 0.5 ? 1 : x < 0.56 ? 0.6 : 1);

  function startIntro() {
    if (SKIP_INTRO) {
      finishIntro(true);
      return;
    }
    setState('intro');
    ui.introShow();
    for (const k of Object.keys(U.on)) U.on[k].value = 0;
    U.on.city.value = 0.12;
    if (reduced) {
      controls.setPose(defaultPose());
    } else {
      const start = defaultPose();
      start.az -= 2.3;
      start.el = 1.32;
      start.dist = frame0.dist * 0.8;
      start.target = new THREE.Vector3(0, 1.0, 0);
      controls.setPose(start);
      setTimeout(() => {
        if (state === 'intro') controls.flyTo(defaultPose(), 7.4);
      }, 1500);
    }
    document.body.classList.add('is-intro');
  }

  function updateIntro(dt) {
    intro.t += dt;
    const t = intro.t;
    for (const [k, t0] of lightOrder) {
      const v = reduced ? Math.min(1, Math.max(0, (t - t0) / 0.4)) : stutter(t - t0);
      U.on[k].value = k === 'city' ? Math.max(0.12, v) : v;
    }
    const lines = reduced
      ? [[0.1, '<em>02:00</em> AM · one block is still on shift']]
      : [[0.3, '<em>02:00</em> AM'], [2.0, 'The city is asleep.'], [3.9, 'One block is still <em>on shift.</em>'], [6.8, '']];
    while (intro.captions < lines.length && t >= lines[intro.captions][0]) {
      ui.introLine(lines[intro.captions][1]);
      intro.captions++;
    }
    if (!reduced && t >= 7.6 && !intro.named) {
      intro.named = true;
      ui.nameCard('on');
    }
    if (t >= INTRO_END) finishIntro();
  }

  let nameTimer = 0;
  function finishIntro(instant = false) {
    if (state !== 'intro' && !instant) return;
    controls.cancelFlight();
    controls.setPose(defaultPose());
    for (const k of Object.keys(U.on)) U.on[k].value = 1;
    ui.introHide();
    document.body.classList.remove('is-intro');
    ui.live();
    ui.nameCard('on');
    clearTimeout(nameTimer);
    nameTimer = setTimeout(() => ui.nameCard('docked'), 6500);
    setState('free');
    controls.enabled = true;
    controls.lastInteract = performance.now();
    ui.hint(ui.isTouch
      ? 'Drag to turn the block · Pinch to zoom · Tap a glowing screen'
      : 'Drag to turn · Scroll to zoom · ← → visit every screen · Click a glowing screen', 9000);
    ui.setDock(null, false);
    while (pending.length) pending.shift()();
  }

  // ---------------------------------------------------------------- per-frame
  const L = world.lights;
  const base = world.lightBase;
  const fpsWin = { n: 0, t: 0, acc: [] };
  let adaptiveChecked = false;
  let clockMin = 0;
  const clockStart = performance.now();
  const dbg = document.getElementById('debugHud');
  if (DEBUG) dbg.hidden = false;
  const tmpV = new THREE.Vector3();
  let last = performance.now();

  pitch.stats.rain = rain.count;
  pitch.stats.splashSlots = rain.count;

  function frame() {
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;

    // fps
    fpsWin.n++;
    fpsWin.t += dt;
    if (fpsWin.t >= 0.5) {
      pitch.stats.fps = Math.round((fpsWin.n / fpsWin.t) * 10) / 10;
      fpsWin.acc.push(pitch.stats.fps);
      if (fpsWin.acc.length > 8) fpsWin.acc.shift();
      fpsWin.n = 0;
      fpsWin.t = 0;
      // adaptive: if the default quality can't hold ~40 fps, step down once
      if (!adaptiveChecked && state === 'free' && fpsWin.acc.length === 8 && !document.hidden) {
        adaptiveChecked = true;
        const avg = fpsWin.acc.reduce((a, b) => a + b, 0) / fpsWin.acc.length;
        if (quality === 'high' && avg < 38 && !params.has('quality')) {
          setQuality('low');
          ui.toast('Switched to low quality to keep it smooth');
        }
      }
    }

    if (state === 'intro') updateIntro(dt);
    updateTweens(dt);

    // dawn / rain mood
    U.dawn.value += (dawnTarget - U.dawn.value) * Math.min(1, dt * 0.9);
    const dawn = U.dawn.value;
    scene.fog.color.lerpColors(fogNight, fogDawn, dawn);
    L.hemi.color.setRGB(0.13 + dawn * 0.45, 0.19 + dawn * 0.36, 0.31 + dawn * 0.35);
    L.hemi.groundColor.setRGB(0.04 + dawn * 0.25, 0.04 + dawn * 0.18, 0.06 + dawn * 0.2);
    L.hemi.intensity = 0.95 + dawn * 1.0;
    L.moon.color.setRGB(0.56 + dawn * 0.44, 0.69 + dawn * 0.1, 1.0 - dawn * 0.4);
    L.moon.intensity = 1.1 + dawn * 1.5;
    L.moon.position.set(-14 + dawn * 32, 20 - dawn * 9, -12 + dawn * 20);
    rain.uniforms.uDraw.value = 1 - dawn * 0.72;
    rain.uniforms.uSpawn.value = 0.1 - dawn * 0.06;
    rain.uniforms.uAlpha.value = 0.6 - dawn * 0.2;
    U.rain.value = 1 - dawn * 0.6;
    renderer.toneMappingExposure = 1.05 - dawn * 0.1;
    for (const [k, g] of Object.entries(world.lightGroup)) {
      const dawnK = k === 'street' ? 1 - dawn * 0.85 : 1 - dawn * 0.4;
      L[k].intensity = base[k] * U.on[g].value * dawnK;
    }

    // clock: one block minute every 10 seconds
    clockMin = Math.floor((now - clockStart) / 10000);
    const baseMin = dawn > 0.5 ? 5 * 60 + 40 : 2 * 60;
    const m = baseMin + clockMin;
    const hhmm = `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    ui.setClock(`${hhmm} AM`, dawn > 0.5 ? 'Drizzle · 9°C' : 'Rain · 11°C');
    ui.setCardClock(hhmm);

    // world life
    const t = now / 1000;
    for (const fn of world.animators) fn(t);
    updateBillboard(dt);

    // hover
    if (state === 'free' && pointer && !ui.listOpen()) setHover(pick(pointer.x, pointer.y));
    else if (state !== 'free') setHover(null);
    hoverWeights(dt);
    if (hovered) {
      const s = project(hovered.userData.object, hovered.userData.info.kind === 'project' ? 0.55 : 0.9);
      ui.placeLabel(s.x, s.y);
    }
    if (bubbleTarget) {
      const s = project(bubbleTarget, 1.0);
      ui.moveBubble(s.x, s.y);
    }

    controls.update(dt);

    // focus follows the orbit target (cards: the screen itself)
    const focusDist = camera.position.distanceTo(controls.target);
    post.u.focus.value += (focusDist - post.u.focus.value) * Math.min(1, dt * 6);
    post.u.range.value = Math.max(2.2, focusDist * 0.17);

    rain.update(dt);
    post.render();

    // sound mix
    const dArc = camera.position.distanceTo(world.anchors.arcade);
    const arcade = THREE.MathUtils.clamp((38 - dArc) / 20, 0, 1);
    const zoom = THREE.MathUtils.clamp(1 - (controls.dist - controls.minDist) / (controls.maxDist - controls.minDist), 0, 1);
    sound.update({ arcade, zoom, card: state === 'card' ? 1 : 0, dawn });

    if (firstFrame) {
      firstFrame = false;
      pitch.timing.firstFrame = Math.round(performance.now());
      pitch.ready = true;
      ui.hideLoader();
      startIntro();
    }

    if (DEBUG && fpsWin.n === 0) {
      pitch.stats.drawCalls = renderer.info.render.drawCalls;
      dbg.textContent = `FPS ${pitch.stats.fps.toFixed(1)}  ·  ${pitch.backend.toUpperCase()}\nrain ${pitch.stats.rain.toLocaleString()} (compute)  drawn ${Math.round(pitch.stats.rain * rain.uniforms.uDraw.value).toLocaleString()}\nquality ${quality}  dpr ${renderer.getPixelRatio().toFixed(2)}  state ${state}\ncam az ${controls.az.toFixed(2)} el ${controls.el.toFixed(2)} d ${controls.dist.toFixed(1)}`;
    }
    pitch.stats.rainDrawn = Math.round(rain.count * rain.uniforms.uDraw.value);
  }

  // ---------------------------------------------------------------- resize & visibility
  window.addEventListener('resize', () => {
    const before = frame0.dist;
    renderer.setSize(window.innerWidth, window.innerHeight);
    fitCamera();
    if (state === 'free' && !controls.flight) controls.dist = THREE.MathUtils.clamp(controls.dist * (frame0.dist / before), controls.minDist, controls.maxDist);
  });

  app = { openProject, openAbout, openContact, closeAny, setStyle, setQuality };
  if (DEBUG) window.__nsb = { renderer, scene, camera, controls, world, rain, post, sound, frame0, U };
  renderer.setAnimationLoop(frame);
}

// ------------------------------------------------------------------ helpers

function makeEnvironment() {
  // a tiny painted night sky + neon spill, used only for reflections on glass, chrome and paint
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 128);
  grd.addColorStop(0, '#0c1224');
  grd.addColorStop(0.5, '#1b2238');
  grd.addColorStop(0.55, '#120f18');
  grd.addColorStop(1, '#050507');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 128);
  const blob = (x, y, r, col) => {
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, col);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  blob(40, 62, 22, 'rgba(255,93,93,0.9)');
  blob(110, 60, 16, 'rgba(242,177,52,0.9)');
  blob(170, 64, 20, 'rgba(70,224,211,0.8)');
  blob(225, 58, 14, 'rgba(255,63,164,0.7)');
  blob(128, 8, 60, 'rgba(120,140,200,0.35)');
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
