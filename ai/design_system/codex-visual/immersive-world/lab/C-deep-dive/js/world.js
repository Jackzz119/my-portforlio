// The 3D world: renderer + scene assembly, the intro dive, picking, and the frame loop.
import * as THREE from 'three/webgpu';
import { pass, screenUV, screenCoordinate, vec2, vec3, vec4, float, smoothstep, length, mix, hash, uniform, floor } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { FLAGS, COUNTS, IS_TOUCH, IS_PHONE, BUOY, PALETTES, heightAt, WORLD } from './config.js';
import { U, setPalette, updatePalette, paletteState } from './shared.js';
import { createEnvironment } from './env.js';
import { createSnow } from './snow.js';
import { createFish } from './fish.js';
import { sampleText } from './text.js';
import { createBiomes, OPEN_R } from './biomes.js';
import { createBuoy, createNameText, createBubbles } from './surface.js';
import { createPlayer } from './player.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const $ = (id) => document.getElementById(id);

export async function startWorld({ hud, pitch, profile, projects, biomeInfo }) {
  const t0 = performance.now();
  const canvas = $('scene');
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: false, forceWebGL: FLAGS.forceWebGL });
  await renderer.init();
  const isWebGPU = !!renderer.backend.isWebGPUBackend;
  pitch.backend = isWebGPU ? 'webgpu' : 'webgl2';
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setClearColor(0x000000, 1);
  let quality = FLAGS.quality;
  const applyDPR = () => {
    const base = Math.min(devicePixelRatio || 1, 2);
    renderer.setPixelRatio(quality === 'low' ? Math.min(base, 1) * 0.72 : Math.min(base, 1.5));
    renderer.setSize(innerWidth, innerHeight, false);
  };
  applyDPR();

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 900);
  setPalette(FLAGS.style, true);
  updatePalette(1, 0, 1);

  // fonts first: the fish spell titles sampled from canvas text
  await Promise.race([
    Promise.all([document.fonts.load('800 100px Inter'), document.fonts.load('700 60px "JetBrains Mono"')]).catch(() => {}),
    sleep(1800),
  ]);

  const env = createEnvironment(scene, { quality });
  const biomes = createBiomes(scene, projects);
  const buoy = createBuoy(scene);
  const nameText = createNameText(scene, profile.name);
  const bubbles = createBubbles(scene);

  // GPU fish: titles sampled into per-fish target points
  const S = COUNTS.school;
  const targets = new Float32Array(COUNTS.fish * 4);
  biomes.list.forEach((b, k) => targets.set(sampleText(b.project.title, S, { width: 16, seed: 3 + k }).data, k * S * 4));
  const colors = biomes.list.map((b) => new THREE.Color(b.project.accent).multiplyScalar(1.0)).concat([new THREE.Color('#5ff4ff')]);
  const fish = createFish({ useGrid: isWebGPU, targets, colors });
  scene.add(fish.mesh);
  biomes.list.forEach((b, k) => {
    const floating = b.lift > 0;
    fish.setHome(k, b.center.x, b.center.y + (floating ? 0 : 4), b.center.z, b.radius + 5, k % 2 ? 1 : -1, floating ? 4 : 3);
    fish.setText(k, b.textAnchor, b.textRight, b.textUp, 1);
  });
  fish.setHome(COUNTS.biomeSchools, 0, -21, 0, 10, 1, 4);

  const snowCount = isWebGPU ? COUNTS.snow : COUNTS.snow >> 1;
  const snow = createSnow(snowCount);
  scene.add(snow.mesh);

  const player = createPlayer(scene, camera);
  const audio = createAudio();

  // ---- post: bloom, a little chromatic split when sprinting, vignette, grain ----
  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scene, camera, { samples: quality === 'high' ? 4 : 0 });
  const sceneColor = scenePass.getTextureNode('output');
  const uBoost = uniform(0);
  const ca = screenUV.sub(0.5).mul(uBoost.mul(0.007));
  const split = vec3(sceneColor.sample(screenUV.add(ca)).r, sceneColor.g, sceneColor.sample(screenUV.sub(ca)).b);
  const glow = bloom(sceneColor, 0.9, 0.5, 0.28);
  const vig = smoothstep(1.2, 0.32, length(screenUV.sub(0.5).mul(vec2(1.25, 1.0))));
  const grain = hash(screenCoordinate.x.add(screenCoordinate.y.mul(2131.0)).add(floor(U.time.mul(48.0)).mul(7919.0)));
  pipeline.outputNode = vec4(split.add(glow.rgb).mul(mix(0.5, 1.0, vig)).add(grain.sub(0.5).mul(0.018)), 1.0);

  // ---- GPU init + warm-up so the first frames don't hitch ----
  fish.init(renderer);
  snow.init(renderer);
  player.snapCamera();
  if (!FLAGS.skipIntro) camera.position.set(2, 3.4, 30);
  // compile every pipeline now, including biomes outside the opening view (otherwise the first
  // turn toward them stalls while WebGPU builds their pipelines)
  const culled = [];
  scene.traverse((o) => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
  // compile against the pass's own target (RGBA16F, MSAA) — pipelines built for the canvas format would be rebuilt later
  renderer.setRenderTarget(scenePass.renderTarget);
  try { await Promise.race([renderer.compileAsync(scene, camera), sleep(8000)]); } catch (e) { console.warn('[deep-dive] precompile skipped', e); }
  renderer.setRenderTarget(null);
  for (const o of culled) o.frustumCulled = true;

  const stats = {
    boids: fish.count,
    snow: snow.count,
    textTargets: S * COUNTS.biomeSchools,
    schools: COUNTS.biomeSchools + 1,
    neighbourSearch: isWebGPU ? 'spatial hash grid (65,536 cells × 8, atomics)' : 'none (WebGL2: school-field steering)',
    computePerFrame: fish.passes + 1,
    orbitalCloud: 36000,
    nameParticles: nameText.count,
    tubeWorms: env.stats.worms,
  };
  pitch.stats = stats;

  // ---- state ----
  const state = { phase: 'intro', t: 0, introT: 0, found: 0, pendingOpen: null, lastWakeSfx: -9, emit: 0, nameScatter: FLAGS.skipIntro ? 1 : 0 };
  const raycaster = new THREE.Raycaster();
  const v2 = new THREE.Vector2();
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  const buoyApproach = new THREE.Vector3(BUOY.x - 4, 0.05, BUOY.z + 8);
  const buoyFace = new THREE.Vector3(BUOY.x, -1.2, BUOY.z);
  const free = biomeInfo;
  biomes.list.forEach((b, i) => { free[i].center = b.center; });

  // ---- actions ----
  // distance from the title that keeps ~19 m of width in view at the current aspect ratio
  function viewDistance(width = 19) {
    const hfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(60) / 2) * camera.aspect);
    return THREE.MathUtils.clamp(width / 2 / Math.tan(hfov / 2) - player.camDist, 16, 30); // stays inside WAKE_R (34)
  }
  function travelTo(slug) {
    const b = biomes.list.find((x) => x.slug === slug);
    if (!b) return;
    b.approach.copy(b.textAnchor).addScaledVector(b.hubDir, viewDistance()).add(tmp2.set(0, -1.2, 0));
    hud.closeAll();
    state.pendingOpen = null;
    player.goTo(b.approach, { arrive: 4, onArrive: () => { player.face(b.textAnchor, 3.5); state.pendingOpen = { slug, at: state.t + 3.8 }; } });
    hud.toast(`Swimming to ${b.project.title}…`);
  }
  function surface() {
    hud.closeAll();
    state.pendingOpen = null;
    player.goTo(buoyApproach, { arrive: 1.6, sprint: true, onArrive: () => { player.face(buoyFace, 2.5); state.pendingOpen = { slug: 'about', at: state.t + 2.0 }; } });
    hud.toast('Surfacing to the lighthouse…');
  }
  function nextBiome() {
    const order = biomes.list;
    const next = order.find((b) => !b.discovered) || order[(order.findIndex((b) => b.near === Math.min(...order.map((x) => x.near))) + 1) % order.length];
    travelTo(next.slug);
  }
  function interact() {
    if (state.phase !== 'swim') return;
    if (state.promptSlug === 'about') hud.openAbout();
    else if (state.promptSlug) hud.openCard(state.promptSlug);
  }
  function pick(x, y) {
    v2.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    raycaster.setFromCamera(v2, camera);
    const ray = raycaster.ray;
    let best = null;
    const test = (center, r, hit) => {
      const d = ray.distanceSqToPoint(center);
      if (d > r * r) return;
      const along = tmp.subVectors(center, ray.origin).dot(ray.direction);
      if (along < 0) return;
      if (!best || along < best.along) best = { along, ...hit };
    };
    for (const b of biomes.list) {
      test(b.center, b.radius + 3, { biome: b });
      if (b.formation > 0.3) test(b.textAnchor, 8, { biome: b });
    }
    test(tmp2.set(BUOY.x, 2.5, BUOY.z), 5, { buoy: true });
    if (best?.biome) {
      const b = best.biome;
      if (b.awake && b.near < OPEN_R) hud.openCard(b.slug);
      else travelTo(b.slug);
      return;
    }
    if (best?.buoy) {
      if (player.position.distanceTo(buoyApproach) < 14) hud.openAbout(); else surface();
      return;
    }
    // terrain: march the ray
    let hitP = null;
    for (let s = 1; s < 140; s += 1.5) {
      tmp.copy(ray.origin).addScaledVector(ray.direction, s);
      if (tmp.y < heightAt(tmp.x, tmp.z)) { hitP = tmp.clone(); break; }
      if (tmp.y > 0 && ray.direction.y > 0) break;
    }
    if (!hitP) hitP = tmp.copy(ray.origin).addScaledVector(ray.direction, 30).clone();
    hitP.y = Math.min(-1, Math.max(heightAt(hitP.x, hitP.z) + 2.5, hitP.y + 2.5));
    state.pendingOpen = null;
    player.goTo(hitP, { arrive: 2.5 });
    marker(hitP);
  }
  const markerEl = $('tapMark');
  function marker(p) {
    tmp2.copy(p).project(camera);
    if (!markerEl || tmp2.z > 1) return;
    markerEl.style.left = `${(tmp2.x * 0.5 + 0.5) * innerWidth}px`;
    markerEl.style.top = `${(-tmp2.y * 0.5 + 0.5) * innerHeight}px`;
    markerEl.classList.remove('ping'); void markerEl.offsetWidth; markerEl.classList.add('ping');
  }

  // ---- intro ----
  const startPose = () => {
    player.position.set(0, -16, 14); player.velocity.set(0, 0, 0); player.yaw = 0; player.pitch = -0.1;
  };
  startPose();
  const W = [ // time, camera position, look target
    [0.0, [2.5, 3.6, 31], [0, 2.4, -4]],
    [4.8, [0.4, 2.7, 16], [0, 2.1, -4]],
    [6.2, [0, 1.1, 8.5], [0, -5, -5]],
    [6.9, [0, -1.4, 5.8], [0, -11, -1]],
    [9.0, [0, -9.5, 16], [0, -16, 6]],
    [11.0, null, null],
  ];
  const endCam = new THREE.Vector3(), endLook = new THREE.Vector3();
  {
    const f = player.forward(new THREE.Vector3());
    endCam.copy(player.position).add(new THREE.Vector3(0, 1.25, 0)).addScaledVector(f, -player.camDist);
    endLook.copy(player.position).addScaledVector(f, 2.5).add(new THREE.Vector3(0, 0.6, 0));
  }
  {
    const hfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(60) / 2) * camera.aspect);
    const fit = Math.max(1, 8.2 / Math.tan(hfov / 2) / 20);
    for (const w of W.slice(0, 2)) { w[1][2] = -4 + (w[1][2] + 4) * fit; w[1][1] *= Math.min(fit, 1.4); }
  }
  const camCurve = new THREE.CatmullRomCurve3(W.map((w) => (w[1] ? new THREE.Vector3(...w[1]) : endCam)));
  const lookCurve = new THREE.CatmullRomCurve3(W.map((w) => (w[2] ? new THREE.Vector3(...w[2]) : endLook)));
  const introDur = FLAGS.reducedMotion ? 3.0 : 11.0;
  const timeToU = (t) => {
    for (let i = 0; i < W.length - 1; i++) {
      if (t <= W[i + 1][0]) {
        const k = (t - W[i][0]) / (W[i + 1][0] - W[i][0]);
        const s = k * k * (3 - 2 * k);
        return (i + s * 0.98 + k * 0.02) / (W.length - 1);
      }
    }
    return 1;
  };
  let splashed = false;
  function introUpdate(dt) {
    state.introT += dt;
    const t = state.introT;
    if (FLAGS.reducedMotion) {
      camera.position.set(0.4, 2.7, 16);
      camera.lookAt(0, 2.1, -4);
      if (t > 2.2 && !state.fading) { state.fading = true; flashTo(() => endIntro(true)); }
      return;
    }
    const u = timeToU(Math.min(t, introDur));
    camera.position.copy(camCurve.getPointAt(Math.min(1, u)));
    camera.lookAt(lookCurve.getPointAt(Math.min(1, u)));
    state.nameScatter = THREE.MathUtils.clamp((t - 4.9) / 2.2, 0, 1);
    $('intro').classList.toggle('gone', t > 4.6);
    if (!splashed && camera.position.y < 0) {
      splashed = true;
      audio.sfx('splash');
      for (let i = 0; i < 90; i++) bubbles.emit(camera.position.x + (Math.random() - 0.5) * 3, camera.position.y - 0.6 - Math.random() * 2.5, camera.position.z - 1 - Math.random() * 3, (Math.random() - 0.5) * 2, 0.5 + Math.random() * 2, (Math.random() - 0.5) * 2, 0.05 + Math.random() * 0.13, 3);
    }
    player.setVisible(t > 8.6);
    if (t > 8.6 && t < 9.4) U.playerLight.value = 1 + (9.4 - t) * 4;
    if (t >= introDur) endIntro(false);
  }
  function flashTo(cb) {
    const f = $('flash');
    f.classList.add('on');
    setTimeout(() => { cb(); requestAnimationFrame(() => f.classList.remove('on')); }, 260);
  }
  function endIntro(cut) {
    if (state.phase !== 'intro') return;
    state.phase = 'swim';
    pitch.phase = 'swim';
    startPose();
    player.setVisible(true);
    player.enabled = true;
    player.snapCamera();
    state.nameScatter = 1;
    $('intro').hidden = true;
    for (const id of ['hud', 'actions', 'found', 'hint']) $(id).hidden = false;
    if (IS_TOUCH) $('touch').hidden = false;
    if (cut) for (let i = 0; i < 40; i++) bubbles.emit(camera.position.x + (Math.random() - 0.5) * 4, camera.position.y - Math.random() * 2, camera.position.z - 2 - Math.random() * 4, 0, 1 + Math.random(), 0, 0.06 + Math.random() * 0.1, 2.5);
    hud.setFound(state.found, biomes.list.length);
    setTimeout(() => hud.fadeHint(), 14000);
  }
  function skipIntro() {
    if (state.phase !== 'intro' || state.fading) return;
    state.fading = true;
    flashTo(() => { if (!splashed) audio.sfx('splash'); endIntro(true); });
  }

  // ---- input ----
  const input = createInput(canvas, {
    onAnyKey: (e) => {
      if (state.phase !== 'intro') return false;
      if (['Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return false;
      skipIntro();
      return true;
    },
    onAnyPointer: () => { if (state.phase === 'intro') { skipIntro(); return true; } return false; },
    onEscape: () => { if (!hud.closeAll()) player.cancelAutopilot(); },
    onInteract: interact,
    onClick: (x, y) => { if (state.phase === 'swim') pick(x, y); },
    onNumber: (k) => travelTo(biomes.list[k].slug),
    onNext: nextBiome,
    onSurface: surface,
  });
  player.onDash = () => {
    audio.sfx('dash');
    for (let i = 0; i < 14; i++) bubbles.emit(player.position.x + (Math.random() - 0.5) * 0.6, player.position.y + (Math.random() - 0.5) * 0.6, player.position.z + (Math.random() - 0.5) * 0.6, -player.velocity.x * 0.15, 0.3, -player.velocity.z * 0.15, 0.04 + Math.random() * 0.06, 2);
  };

  hud.on('modal', (open) => {
    input.setBlocked(open);
    player.enabled = !open && state.phase === 'swim';
    if (open) player.cancelAutopilot();
    pitch.phase = open ? 'card' : state.phase;
  });
  hud.on('opened', () => audio.sfx('open'));
  hud.on('closed', () => audio.sfx('close'));
  hud.on('find', (slug) => { if (state.phase === 'intro') endIntro(true); travelTo(slug); });
  hud.on('interact', interact);
  hud.on('surface', surface);
  hud.on('next', nextBiome);
  hud.on('list', () => hud.openList());
  hud.on('help', () => hud.showHelp());
  hud.on('dive', () => skipIntro());
  hud.on('sound', async () => { const on = await audio.toggle(); hud.setSoundLabel(on); });
  hud.on('style', () => {
    const next = paletteState.name === 'midnight' ? 'dawn' : 'midnight';
    setPalette(next);
    pitch.style = next;
    hud.setStyleLabel(`Style: ${PALETTES[next].label}`);
  });
  hud.on('quality', () => {
    quality = quality === 'high' ? 'low' : 'high';
    pitch.quality = quality;
    applyDPR();
    hud.setQualityLabel(quality);
  });
  hud.setStyleLabel(`Style: ${PALETTES[FLAGS.style].label}`);
  hud.setQualityLabel(quality);
  hud.setSoundLabel(false);

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    applyDPR();
  });

  // ---- frame loop ----
  const timer = new THREE.Timer();
  timer.connect?.(document);
  const prevCam = new THREE.Vector3().copy(camera.position);
  const dists = new Float32Array(6), wakes = new Float32Array(6), pans = new Float32Array(6);
  const camR = new THREE.Vector3(), camUp = new THREE.Vector3();
  let fpsFrames = 0, fpsT = 0, fps = 0;
  const colliders = [];
  for (const b of biomes.list) for (const c of b.collide) colliders.push({ b, c, center: new THREE.Vector3(), r: c.r });
  player.colliders = colliders;

  const prof = new URLSearchParams(location.search).get('debug') === '2' ? (pitch._frames = []) : null;
  function frame() {
    const fs = prof ? performance.now() : 0;
    timer.update();
    const dt = Math.min(timer.getDelta(), 1 / 20);
    state.t += dt;
    const t = state.t;
    U.time.value = t;
    U.dt.value = Math.max(dt, 1 / 240);

    for (const c of colliders) c.center.copy(c.c.local).applyMatrix4(c.b.group.matrixWorld);
    if (state.phase === 'intro') {
      introUpdate(dt);
      player.update(dt, input, t);
    } else {
      player.update(dt, input, t);
      player.updateCamera(dt);
      if (input.anyMove) { state.pendingOpen = null; hud.fadeHint(); }
    }
    camera.updateMatrixWorld();

    // camera-derived uniforms
    camR.setFromMatrixColumn(camera.matrixWorld, 0);
    camUp.setFromMatrixColumn(camera.matrixWorld, 1);
    U.camRight.value.copy(camR);
    U.camUp.value.copy(camUp);
    U.camVel.value.subVectors(camera.position, prevCam).divideScalar(Math.max(dt, 1e-4));
    if (U.camVel.value.length() > 60) U.camVel.value.setLength(60);
    prevCam.copy(camera.position);
    U.pixelAngle.value = THREE.MathUtils.degToRad(camera.fov) / Math.max(1, innerHeight * renderer.getPixelRatio());
    const uw = camera.position.y < 0 ? 1 : 0;
    U.underwater.value += (uw - U.underwater.value) * (1 - Math.exp(-dt * 14));
    updatePalette(dt, U.underwater.value);
    renderer.toneMappingExposure = paletteState.exposure;
    uBoost.value = player.boost;

    // biomes and their schools
    biomes.update(dt, t, player, camera);
    let prompt = null;
    biomes.list.forEach((b, k) => {
      fish.setMode(k, b.formation, b.wakeV);
      fish.setText(k, b.textAnchor, b.textRight, b.textUp, 1);
      free[k].awake = b.awake;
      if (b.awake && !b.wasAwake && state.phase === 'swim') {
        if (!b.discovered) {
          b.discovered = true;
          free[k].discovered = true;
          state.found++;
          hud.setFound(state.found, biomes.list.length);
          hud.toast(`Discovered · ${b.project.title}  (${state.found}/${biomes.list.length})`);
          audio.sfx('discover');
        } else if (t - state.lastWakeSfx > 3) { audio.sfx('wake'); state.lastWakeSfx = t; }
      }
      b.wasAwake = b.awake;
      if (b.awake && b.near < OPEN_R && (!prompt || b.near < prompt.near)) prompt = b;
      dists[k] = b.near; wakes[k] = b.wakeV;
      tmp.subVectors(b.center, camera.position).normalize();
      pans[k] = tmp.dot(camR);
    });
    const fsa = t * 0.045;
    fish.setHome(COUNTS.biomeSchools, Math.cos(fsa) * 22, -20 + Math.sin(t * 0.13) * 3, Math.sin(fsa) * 22, 9, 1, 4);

    const nearBuoy = Math.hypot(player.position.x - BUOY.x, player.position.z - BUOY.z) < 14 && player.position.y > -7;
    if (state.phase === 'swim' && !hud.anyModal()) {
      if (prompt) { state.promptSlug = prompt.slug; hud.setPrompt(prompt.slug, `Open ${prompt.project.title}`); }
      else if (nearBuoy) { state.promptSlug = 'about'; hud.setPrompt('about', 'Read the logbook · About'); }
      else { state.promptSlug = null; hud.setPrompt('', ''); }
      if (state.pendingOpen && t >= state.pendingOpen.at) {
        const slug = state.pendingOpen.slug;
        state.pendingOpen = null;
        if (slug === 'about') hud.openAbout(); else hud.openCard(slug);
      }
    } else hud.setPrompt('', '');

    // surface bits
    buoy.update(t);
    const surfaced = camera.position.y > 0;
    const nameTarget = state.phase === 'intro' ? state.nameScatter : surfaced ? 0 : 1;
    nameText.scatter.value += (nameTarget - nameText.scatter.value) * (state.phase === 'intro' ? 1 : 1 - Math.exp(-dt * 0.8));
    nameText.mesh.visible = nameText.scatter.value < 0.995;

    // bubbles
    state.emit += dt;
    if (state.emit > 0.1) {
      state.emit = 0;
      const lab = biomes.list.find((b) => b.slug === 'double-shot-lab');
      for (const v of lab.vents) { tmp.copy(v).applyMatrix4(lab.group.matrixWorld); bubbles.emit(tmp.x + (Math.random() - 0.5) * 0.8, tmp.y + 0.3, tmp.z + (Math.random() - 0.5) * 0.8, 0, 1.2, 0, 0.06 + Math.random() * 0.12, 9); }
      if (Math.random() < 0.5) for (const c of lab.cups) { tmp.copy(c).applyMatrix4(lab.group.matrixWorld); bubbles.emit(tmp.x, tmp.y, tmp.z, 0, 0.4, 0, 0.03 + Math.random() * 0.03, 4); }
      const shop = biomes.list.find((b) => b.slug === 'night-shift-monsters');
      if (Math.random() < 0.6) { tmp.copy(shop.chimney).applyMatrix4(shop.group.matrixWorld); bubbles.emit(tmp.x, tmp.y, tmp.z, 0, 0.8, 0, 0.08 + Math.random() * 0.1, 10); }
      if (player.boost > 0.4) bubbles.emit(player.position.x, player.position.y, player.position.z, 0, 0.2, 0, 0.03 + Math.random() * 0.05, 2.5);
    }
    bubbles.update(dt, t);
    env.update(camera);

    const f1 = prof ? performance.now() : 0;
    // GPU simulation
    snow.update(renderer);
    fish.update(renderer);
    const f2 = prof ? performance.now() : 0;

    // HUD + sound
    if (state.phase === 'swim') {
      hud.updateCompass(player.yaw, player.position, buoy.position);
      hud.setDepth(player.position.y);
    }
    audio.update(dists, wakes, pans, U.underwater.value);

    const f3 = prof ? performance.now() : 0;
    pipeline.render();
    if (prof) { const e = performance.now(); prof.push([+(fs / 1000).toFixed(2), +(f1 - fs).toFixed(1), +(f2 - f1).toFixed(1), +(f3 - f2).toFixed(1), +(e - f3).toFixed(1)]); if (prof.length > 4000) prof.shift(); }

    fpsFrames++; fpsT += dt;
    if (fpsT >= 1) {
      fps = fpsFrames / fpsT; fpsFrames = 0; fpsT = 0;
      pitch.fps = Math.round(fps * 10) / 10;
      if (FLAGS.debug) hud.setDebug(`${fps.toFixed(1)} fps · ${pitch.backend} · ${quality} · dpr ${renderer.getPixelRatio().toFixed(2)}\nboids ${stats.boids.toLocaleString()} · snow ${stats.snow.toLocaleString()} · ${isWebGPU ? 'hash grid' : 'no grid'}\n${state.phase} · y ${player.position.y.toFixed(1)}`);
    }
  }

  // first frame, then reveal — but only once frames are smooth: on Windows/D3D12 the GPU
  // process finishes compiling the big kernels a few hundred ms after the first frame, and
  // those stalls should happen behind the loader, not in front of the visitor.
  renderer.setAnimationLoop(frame);
  const raf = () => new Promise((r) => requestAnimationFrame(r));
  await raf(); await raf();
  // warm the sheets once, invisibly, so the first real card/About open doesn't hitch
  for (const el of [$('card'), $('about')]) el.style.opacity = '0.01'; // painted (opacity 0 would skip raster), still invisible under the loader
  for (const p of projects) { hud.openCard(p.slug); await raf(); await raf(); }
  hud.closeAll();
  hud.openAbout(); await raf(); await raf();
  hud.closeAll();
  for (const el of [$('card'), $('about')]) el.style.opacity = '';
  {
    const tStart = performance.now();
    let last = tStart, smooth = 0;
    while (smooth < 12 && performance.now() - tStart < 2600) {
      const t = await raf();
      smooth = t - last < 34 ? smooth + 1 : 0;
      last = t;
    }
  }
  $('loader').classList.add('done');
  setTimeout(() => { $('loader').hidden = true; }, 700);
  pitch.firstFrameMs = Math.round(performance.now() - t0);
  // decode card images while the visitor is still on the surface, so opening a card never hitches
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 300));
  idle(() => [profile.avatar, ...projects.map((p) => p.image)].forEach((src) => { const im = new Image(); im.src = src; im.decode?.().catch(() => {}); }));
  pitch.ready = true;
  if (FLAGS.skipIntro) endIntro(false);
  else { pitch.phase = 'intro'; $('intro').hidden = false; }

  // automation helpers beyond the required open/close
  pitch.goto = (slug) => (slug === 'about' ? surface() : travelTo(slug));
  pitch.skipIntro = skipIntro;
  pitch.project = (slug) => {
    const b = biomes.list.find((x) => x.slug === slug);
    const v = (b ? (b.formation > 0.3 ? b.textAnchor : b.center) : tmp2.set(BUOY.x, 2.5, BUOY.z)).clone().project(camera);
    return { x: Math.round((v.x * 0.5 + 0.5) * innerWidth), y: Math.round((-v.y * 0.5 + 0.5) * innerHeight), visible: v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 };
  };
  pitch.state = () => ({
    phase: state.phase, found: state.found, player: player.position.toArray().map((v) => +v.toFixed(2)),
    camera: camera.position.toArray().map((v) => +v.toFixed(2)), underwater: +U.underwater.value.toFixed(2),
    awake: biomes.list.filter((b) => b.awake).map((b) => b.slug), audio: audio.state, music: audio.levels, fps,
  });
  return { renderer, scene, camera };
}
