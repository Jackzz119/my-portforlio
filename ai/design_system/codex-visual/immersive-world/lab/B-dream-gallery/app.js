// Dream Gallery — orchestration: renderer, loop, picking, actions and window.__pitch.
import * as THREE from 'three/webgpu';
import { pass, float, int, vec2, vec4, screenUV, smoothstep, length, saturation } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { godrays } from 'three/addons/tsl/display/GodraysNode.js';
import { bilateralBlur } from 'three/addons/tsl/display/BilateralBlurNode.js';
import { depthAwareBlend } from 'three/addons/tsl/display/depthAwareBlend.js';
import { params, PRESETS, initialQuality, reducedMotion, coarsePointer } from './params.js';
import { stations, stationAt, nearestStation, stationBySlug, groundAt, NAMES } from './layout.js';
import { U, STYLES, setStyle, updateStyle, styleName } from './palette.js';
import { fontsReady } from './textures.js';
import { buildWorld } from './world.js';
import { createPortals } from './portals.js';
import { createPetals } from './petals.js';
import { createPlayer } from './player.js';
import { createAudio } from './audio.js';
import { createIntro, INTRO_END } from './intro.js';

export async function start({ ui, mode, setDispatch }) {
  const P = window.__pitch;
  let qName = initialQuality(), Q = PRESETS[qName];
  const t0 = performance.now();

  const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: params.forceWebGL || mode === 'webgl2' });
  let dpr = Math.min(devicePixelRatio, Q.dprCap);
  const vw = () => Math.max(1, innerWidth), vh = () => Math.max(1, innerHeight);
  renderer.setPixelRatio(dpr);
  renderer.setSize(vw(), vh());
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'Dream gallery 3D view');
  document.getElementById('stage').appendChild(canvas);
  await renderer.init();
  const backend = renderer.backend.isWebGPUBackend ? 'webgpu' : 'webgl2';
  Object.assign(P, { backend, quality: qName });

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(coarsePointer && innerWidth < innerHeight ? 76 : 66, innerWidth / innerHeight, 0.05, 1600);
  if (params.style) setStyle(params.style, true);
  ui.setStyle(styleName(), STYLES[styleName()].label, STYLES[styleName()].icon);
  ui.setQuality(qName);

  ui.setLoading(0.35, 'Raising the arcade…');
  await fontsReady();
  const world = await buildWorld({ scene, quality: Q });
  ui.setLoading(0.55, 'Hanging the living paintings…');
  const portals = createPortals({ renderer, scene, frames: world.frames, quality: Q });
  const petalCount = params.petals ?? Q.petals;
  const petals = createPetals({ renderer, scene, count: petalCount });
  const audio = createAudio();
  const player = createPlayer(camera, canvas, { onTap, onHover });
  const intro = createIntro(camera, { reduced: reducedMotion, onTitle: (on) => ui.introTitle(on) });

  // walk-target marker
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.3, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicNodeMaterial({ color: '#ffffff', transparent: true, depthWrite: false }));
  marker.visible = false; scene.add(marker);

  // post: bloom + soft vignette (high); low quality renders straight to the canvas
  let pipeline = null, bloomNode = null, raysNode = null, usePost = Q.post;
  function buildPipeline() {
    pipeline = new THREE.RenderPipeline(renderer);
    const sp = pass(scene, camera);
    let col = sp.getTextureNode('output');
    if (Q.godrays) {
      // volumetric sun shafts: ray-marched through the sun's shadow map (pergola, arches, colonnade)
      const depth = sp.getTextureNode('depth');
      raysNode = godrays(depth, camera, world.sun);
      raysNode.raymarchSteps.value = 44; raysNode.distanceAttenuation.value = 1.4;
      raysNode.density.value = U.rays.value; raysNode.maxDensity.value = U.raysMax.value;
      const blurred = bilateralBlur(raysNode.getTextureNode());
      col = depthAwareBlend(col, blurred.getTextureNode(), depth, camera, { blendColor: U.sun, edgeRadius: int(2), edgeStrength: float(2) });
    }
    bloomNode = bloom(col, U.bloom.value, 0.55, 0.8);
    const vig = float(1).sub(smoothstep(0.55, 1.3, length(screenUV.sub(0.5).mul(vec2(1.7, 1.3)))).mul(0.22));
    pipeline.outputNode = vec4(saturation(col.add(bloomNode).rgb, 1.16).mul(vig), 1.0);
  }
  if (usePost) buildPipeline();

  player.teleport(INTRO_END.x, INTRO_END.z, INTRO_END.yaw, -0.03);
  camera.position.set(INTRO_END.x, 1.62, INTRO_END.z);
  scene.updateMatrixWorld(true);
  ui.setLoading(0.7, 'Warming up the shaders…');
  petals.init();
  await renderer.compileAsync(scene, camera);
  await portals.compile();
  portals.primeAll(0);

  // --- state ------------------------------------------------------------------------
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pickList = [...world.pickables, ...portals.meshes, ...world.floors, ...world.occluders];
  const center = new THREE.Vector3();
  let interactive = false, cur, pendingStation = null, tween = null, lastCard = null, markerT = 0, hoverT = 0;

  function pick(x, y) {
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    raycaster.far = 90;
    const hits = raycaster.intersectObjects(pickList, false);
    return hits[0] || null;
  }
  function onTap(x, y) {
    if (!interactive || ui.dialogOpen || ui.listOpen || tween) return;
    const hit = pick(x, y);
    if (!hit) return;
    const ud = hit.object.userData;
    if (ud.type === 'project') goToProject(ud.slug);
    else if (ud.type === 'about') goToAbout();
    else if (ud.type === 'floor') {
      let px = hit.point.x, pz = hit.point.z;
      for (let i = 0; i < 10 && groundAt(px, pz) === null; i++) { px += (camera.position.x - px) * 0.12; pz += (camera.position.z - pz) * 0.12; }
      if (groundAt(px, pz) === null) return;
      pendingStation = null;
      player.walkTo(px, pz);
      marker.position.set(px, (groundAt(px, pz) ?? 0) + 0.03, pz); marker.visible = true; markerT = 1;
    }
  }
  function onHover(x, y) {
    const now = performance.now();
    if (now - hoverT < 70) return;
    hoverT = now;
    if (!interactive || ui.dialogOpen || ui.listOpen) { ui.tip(null); return; }
    const hit = pick(x, y);
    const ud = hit?.object.userData;
    let text = null;
    if (ud?.type === 'project') text = `Step into ${stationBySlug(ud.slug).project.title}`;
    else if (ud?.type === 'about') text = 'Meet Cheng';
    canvas.classList.toggle('pointing', !!text);
    ui.tip(text, x, y);
  }

  // --- moving around -------------------------------------------------------------------
  const walkToStation = (st, after) => player.walkTo(st.view[0], st.view[1], { yaw: st.viewYaw, pitch: st.viewPitch, onArrive: after });
  function goStation(delta) {
    const ref = cur || nearestStation(player.state.x, player.state.z);
    const base = pendingStation ?? ref.index;
    const target = stations[(base + delta + 7) % 7];
    pendingStation = target.index;
    walkToStation(target, () => { pendingStation = null; });
  }
  function nearPainting(st) {
    if (cur !== st) return false;
    const [, lz] = st.toLocal(player.state.x, player.state.z);
    return lz > 3.5;
  }
  function goToProject(slug) {
    const st = stationBySlug(slug);
    if (nearPainting(st)) openProject(slug, { dolly: true });
    else { pendingStation = st.index; walkToStation(st, () => { pendingStation = null; openProject(slug, { dolly: true }); }); }
  }
  function goToAbout() {
    const st = stations[0];
    if (cur === st) openAbout();
    else { pendingStation = 0; walkToStation(st, () => { pendingStation = null; openAbout(); }); }
  }
  function enterAction() {
    if (cur?.project) goToProject(cur.slug);
    else if (cur?.isLobby) openAbout();
    else walkToStation(nearestStation(player.state.x, player.state.z));
  }

  // --- cards ----------------------------------------------------------------------------
  function startTween(toPos, lookAt, dur, onDone, onStep) {
    const q1 = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(toPos, lookAt, camera.up));
    tween = { p0: camera.position.clone(), q0: camera.quaternion.clone(), p1: toPos.clone(), q1, t: 0, dur, onDone, onStep };
  }
  function stepTween(dt) {
    tween.t = Math.min(1, tween.t + dt / tween.dur);
    const k = tween.t * tween.t * (3 - 2 * tween.t);
    camera.position.lerpVectors(tween.p0, tween.p1, k);
    camera.quaternion.slerpQuaternions(tween.q0, tween.q1, k);
    tween.onStep?.(k);
    if (tween.t >= 1) { const cb = tween.onDone; tween = null; cb?.(); }
  }
  function openProject(slug, { dolly = true } = {}) {
    const st = stationBySlug(slug);
    if (!st?.project) return false;
    const p = portals.bySlug(slug);
    player.stop(); player.enabled = false; ui.tip(null);
    const show = () => {
      player.teleport(st.view[0], st.view[1], st.viewYaw, st.viewPitch);
      const next = stations[(st.index % 6) + 1];
      lastCard = slug;
      ui.openProject(st.project, st.index, next.project.title);
      audio.chime(523.25 * (1 + (st.index % 3) * 0.12));
      ui.flash(false);
      if (p) p.uEnter.value = 0;
    };
    if (dolly && !reducedMotion && p) {
      startTween(p.center.clone().addScaledVector(p.normal, 0.6), p.center, 0.9, show, (k) => { p.uEnter.value = k; if (k > 0.62) ui.flash(true, st.accent); });
    } else show();
    return true;
  }
  function openAbout() {
    player.stop(); player.enabled = false; ui.tip(null);
    const st = stations[0];
    player.teleport(st.view[0], st.view[1], st.viewYaw, st.viewPitch);
    lastCard = 'about';
    ui.openAbout();
    audio.chime(440);
    return true;
  }
  function closeAll() {
    let did = false;
    if (ui.dialogOpen) { ui.closeDialog(); did = true; }
    if (ui.listOpen) { ui.showList(false); did = true; }
    ui.flash(false);
    tween = null;
    for (const p of portals.list) p.uEnter.value = 0;
    if (interactive) player.enabled = true;
    return did;
  }
  function openList() { player.stop(); player.enabled = false; ui.tip(null); ui.showList(true); }

  // --- toggles --------------------------------------------------------------------------
  async function toggleSound() { const on = await audio.toggle(); ui.setSound(on); audio.update(player.state.x, player.state.z); }
  function toggleStyle() {
    const next = styleName() === 'day' ? 'dusk' : 'day';
    setStyle(next);
    ui.setStyle(next, STYLES[next].label, STYLES[next].icon);
  }
  function setQuality(name) {
    qName = name; Q = PRESETS[name]; P.quality = name;
    dpr = Math.min(devicePixelRatio, Q.dprCap); renderer.setPixelRatio(dpr);
    portals.setQuality(Q);
    world.setReflection(Q.reflection);
    usePost = Q.post; if (usePost && !pipeline) buildPipeline();
    ui.setQuality(name);
  }

  setDispatch((a, slug) => {
    switch (a) {
      case 'skip-intro': intro.finish(); break;
      case 'sound': toggleSound(); break;
      case 'style': toggleStyle(); break;
      case 'quality': setQuality(qName === 'high' ? 'low' : 'high'); break;
      case 'list': if (intro.active) intro.finish(); openList(); break;
      case 'list-close': case 'close': closeAll(); break;
      case 'help': player.enabled = false; ui.openHelp(); break;
      case 'prev': goStation(-1); break;
      case 'next': goStation(1); break;
      case 'enter': enterAction(); break;
      case 'about': openAbout(); break;
      case 'next-work': {
        const from = lastCard === 'about' ? 0 : stationBySlug(lastCard)?.index ?? 0;
        closeAll();
        const target = stations[(from % 6) + 1];
        pendingStation = target.index;
        walkToStation(target, () => { pendingStation = null; });
        break;
      }
      case 'visit': {
        closeAll();
        const st = slug === 'about' ? stations[0] : stationBySlug(slug);
        if (st) player.teleport(st.view[0], st.view[1], st.viewYaw, st.viewPitch);
        if (slug === 'about') openAbout(); else ui.hint('Click the painting — or walk into it — to step inside.', 6000);
        break;
      }
      default: break;
    }
  });

  addEventListener('keydown', (e) => {
    if (intro.active) { if (!['Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) intro.finish(); return; }
    if (!interactive || e.metaKey || e.ctrlKey || e.altKey || ui.dialogOpen || ui.listOpen) return;
    const onControl = e.target?.closest?.('button, a, input');
    switch (e.code) {
      case 'KeyE': enterAction(); break;
      case 'Enter': if (!onControl) enterAction(); break;
      case 'KeyN': goStation(1); break;
      case 'KeyB': goStation(-1); break;
      case 'KeyM': toggleSound(); break;
      case 'KeyL': openList(); break;
      case 'Slash': case 'KeyH': player.enabled = false; ui.openHelp(); break;
      default: break;
    }
  });
  const skipIntro = (e) => { if (intro.active) { e.preventDefault?.(); intro.finish(); } };
  ui.el.intro.addEventListener('pointerdown', skipIntro);

  function fit() {
    camera.aspect = vw() / vh();
    camera.fov = coarsePointer && innerWidth < innerHeight ? 76 : 66;
    camera.updateProjectionMatrix();
    renderer.setSize(vw(), vh());
  }
  addEventListener('resize', fit);

  function refreshHUD() {
    const ref = cur || nearestStation(player.state.x, player.state.z);
    const i = ref.index;
    const label = cur ? (cur.project ? `Enter · ${cur.project.title}` : 'Meet Cheng') : `Go to ${NAMES[i]}`;
    ui.setStation(cur, { prev: NAMES[(i + 6) % 7], next: NAMES[(i + 1) % 7] }, label);
  }
  function checkStation() {
    const st = stationAt(player.state.x, player.state.z);
    if (st !== cur) { cur = st; refreshHUD(); }
    ui.setEnterReady(!!cur && (cur.isLobby || nearPainting(cur)));
    // walking into a painting opens it
    if (cur?.project && !tween && !ui.dialogOpen && player.enabled) {
      const [lx, lz] = cur.toLocal(player.state.x, player.state.z);
      if (lz > 10.25 && Math.abs(lx) < 1.2) openProject(cur.slug, { dolly: true });
    }
  }
  function onIntroDone() {
    ui.showIntro(false);
    player.teleport(INTRO_END.x, INTRO_END.z, INTRO_END.yaw, -0.03);
    player.enabled = true; interactive = true; P.introDone = true;
    ui.showHUD(true); cur = undefined; checkStation(); refreshHUD();
    ui.hint(ui.defaultHint(), 9000);
  }

  // --- __pitch automation hooks ---------------------------------------------------------
  P.open = (slug) => {
    if (intro.active) intro.finish();
    closeAll();
    if (slug === 'about') return openAbout();
    const st = stationBySlug(slug);
    if (!st?.project) return false;
    player.teleport(st.view[0], st.view[1], st.viewYaw, st.viewPitch);
    return openProject(slug, { dolly: false });
  };
  P.close = () => closeAll();
  P.tp = (slug) => { const st = slug === 'about' ? stations[0] : stationBySlug(slug); if (!st) return false; if (intro.active) intro.finish(); closeAll(); player.teleport(st.view[0], st.view[1], st.viewYaw, st.viewPitch); return true; };
  P.style = (name) => { if (name !== styleName()) toggleStyle(); return styleName(); };
  P.go = (slug) => { const st = slug === 'about' ? stations[0] : stationBySlug(slug); if (!st) return false; if (intro.active) intro.finish(); closeAll(); walkToStation(st); return true; };
  P.state = () => ({ x: +player.state.x.toFixed(2), z: +player.state.z.toFixed(2), station: cur?.slug ?? null, intro: intro.active, dialog: ui.openKind, list: ui.listOpen, sound: audio.state, style: styleName(), dpr });
  Object.assign(P.stats, { petals: petalCount, petalsBy: 'tsl-compute', portals: portals.list.length, livePortals: 0, fps: 0 });
  P.audio = audio;

  // --- loop -----------------------------------------------------------------------------
  let last = performance.now(), t = 0, frames = 0, acc = 0, lowStreak = 0, first = true;
  function frame() {
    const now = performance.now();
    const raw = (now - last) / 1000;
    const dt = Math.min(0.05, raw);
    last = now; t += dt;
    if (!innerWidth || !innerHeight) return; // hidden / zero-size viewport: nothing to draw
    if (canvas.width !== Math.floor(innerWidth * renderer.getPixelRatio()) && innerWidth > 1) fit();
    renderer.info.reset();
    if (updateStyle(dt)) {
      world.syncLights();
      if (bloomNode) bloomNode.strength.value = U.bloom.value;
      if (raysNode) { raysNode.density.value = U.rays.value; raysNode.maxDensity.value = U.raysMax.value; }
    }
    if (intro.active) intro.update(Math.min(raw, 0.25)); // wall-clock: shader warm-up stalls don't stretch the intro
    else { player.update(dt); if (tween) stepTween(dt); }
    camera.updateMatrixWorld();
    world.update(t, camera);
    if (interactive) checkStation();
    if (markerT > 0) { markerT = Math.max(0, markerT - dt * 0.8); marker.material.opacity = markerT; marker.scale.setScalar(1 + (1 - markerT) * 0.8); marker.visible = markerT > 0; }
    center.set(intro.active ? camera.position.x : player.state.x, intro.active ? camera.position.y - 1.6 : player.state.gy, intro.active ? camera.position.z : player.state.z);
    petals.update(dt, center);
    P.stats.livePortals = portals.update(camera, t, dt);
    if (usePost && pipeline) pipeline.render(); else renderer.render(scene, camera);
    audio.update(player.state.x, player.state.z);

    frames++; acc += raw;
    if (acc >= 0.5) {
      const fps = frames / acc; frames = 0; acc = 0;
      P.stats.fps = Math.round(fps * 10) / 10;
      if (interactive && !document.hidden && fps < 40) { if (++lowStreak >= 4 && dpr > 0.7) { dpr = Math.max(0.7, +(dpr - 0.15).toFixed(2)); renderer.setPixelRatio(dpr); lowStreak = 0; } } else lowStreak = 0;
      if (params.debug) {
        const r = renderer.info.render;
        ui.debug(`FPS ${P.stats.fps.toFixed(1)} · ${backend} · ${qName} · dpr ${dpr.toFixed(2)}\nportals live ${P.stats.livePortals}/${portals.list.length} · petals ${petalCount.toLocaleString()} (TSL compute)\ndraws ${r.drawCalls} · tris ${(r.triangles / 1e6).toFixed(2)}M · ${styleName()}${audio.on ? ' · ♪' : ''}`);
      }
    }
    if (first) {
      first = false;
      ui.setLoading(1, 'Welcome.');
      ui.hideLoading();
      P.ready = true;
      P.stats.firstFrameMs = Math.round(performance.now() - t0);
      if (params.skipIntro) onIntroDone();
      else { ui.showIntro(true); intro.start(onIntroDone); }
    }
  }
  renderer.setAnimationLoop(frame);
}
