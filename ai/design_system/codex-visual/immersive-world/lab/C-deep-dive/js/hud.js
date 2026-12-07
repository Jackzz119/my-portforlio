// Everything drawn in HTML over the sea: compass, prompts, toasts, project cards,
// the lighthouse logbook (About) and the plain 2D project list (also the no-3D fallback).
import { IS_TOUCH } from './config.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function linksHTML(links) {
  if (!links || !links.length) return '<span class="link-coming">Links coming</span>';
  return links.map((l) => (l.href
    ? `<a class="link" href="${esc(l.href)}" target="_blank" rel="noopener">${esc(l.label)} <span aria-hidden="true">↗</span></a>`
    : `<span class="link-coming">${esc(l.label)} · Link coming</span>`)).join('');
}
function badges(p) {
  if (p.visibility === 'nda') return '<span class="badge">Anonymized · NDA</span>';
  if (p.visibility === 'tbc') return '<span class="badge">Contribution scope TBC</span>';
  return '';
}

export function createHud({ profile, projects, skills, biomes }) {
  const hud = {};
  const handlers = {};
  // the 2D list works while the sea is still loading: whatever it fires before the sea listens
  // (latest per event) is delivered the moment the sea subscribes
  const early = {};
  hud.on = (name, fn) => {
    handlers[name] = fn;
    if (early[name]) { const a = early[name]; delete early[name]; fn(...a); }
  };
  const fire = (name, ...a) => (handlers[name] ? handlers[name](...a) : void (early[name] = a));
  let lastFocus = null;

  // ---------------- 2D list (works with or without 3D) ----------------
  const list = $('list');
  list.innerHTML = `
    <div class="list-inner">
      <header class="list-head">
        <div><p class="kicker">Deep Dive · plain view</p><h2 id="listTitle">Cheng Zheng — projects</h2></div>
        <button class="btn" id="listClose" data-3d>Back to the sea</button>
      </header>
      <p class="list-note" id="listNote" hidden></p>
      <section class="list-about" aria-labelledby="listAboutTitle">
        <img src="${esc(profile.avatar)}" alt="" width="72" height="72" loading="lazy">
        <div>
          <h3 id="listAboutTitle">${esc(profile.name)}</h3>
          <p class="role">${esc(profile.role)}</p>
          <p class="tag">${esc(profile.tagline)}</p>
          <p>${esc(profile.lede)}</p>
          <p class="muted">${esc(profile.availability)} · ${esc(profile.brand)}</p>
          <div class="links">${linksHTML(profile.links)}</div>
        </div>
      </section>
      <ol class="list-items">
        ${projects.map((p) => `
        <li class="list-item" id="li-${esc(p.slug)}" style="--accent:${esc(p.accent)}">
          <img src="${esc(p.image)}" alt="${esc(p.imageAlt)}" loading="lazy">
          <div class="li-body">
            <p class="kicker">${esc(p.category)} · ${esc(p.year)} ${badges(p)}</p>
            <h3>${esc(p.title)}</h3>
            <p>${esc(p.oneLiner)}</p>
            <p class="muted"><strong>Role</strong> ${esc(p.role)} · <strong>Status</strong> ${esc(p.status)}</p>
            <ul class="chips">${p.stack.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
            <div class="links">${linksHTML(p.links)}</div>
            <button class="btn ghost" data-3d data-find="${esc(p.slug)}">Find it in the sea →</button>
          </div>
        </li>`).join('')}
      </ol>
    </div>`;
  $('listClose').addEventListener('click', () => hud.closeList());
  list.querySelectorAll('[data-find]').forEach((b) => b.addEventListener('click', () => { hud.closeList(); fire('find', b.dataset.find); }));

  hud.openList = () => {
    lastFocus = document.activeElement;
    list.hidden = false;
    document.body.classList.add('modal-open');
    fire('modal', true);
    requestAnimationFrame(() => (list.querySelector('#listClose:not([hidden])') || list.querySelector('h2')).focus?.());
  };
  hud.closeList = () => {
    if (hud.fallback) return;
    list.hidden = true;
    document.body.classList.remove('modal-open');
    fire('modal', false);
    lastFocus?.focus?.();
  };
  hud.showFallback = (reason) => {
    hud.fallback = true;
    list.hidden = false;
    list.classList.add('fallback');
    list.querySelectorAll('[data-3d]').forEach((el) => { el.hidden = true; });
    const note = $('listNote');
    note.hidden = false;
    note.textContent = reason;
    for (const id of ['loader', 'intro', 'hud', 'touch', 'actions', 'hint', 'found']) { const el = $(id); if (el) el.hidden = true; }
    $('scene').hidden = true;
  };
  $('skipLink').addEventListener('click', (e) => { e.preventDefault(); hud.openList(); });

  // ---------------- project card ----------------
  const card = $('card');
  let cardIx = -1;
  // fills the card with project i; no open, focus or events (the warm-up uses it too)
  const renderCard = (i) => {
    cardIx = i;
    const p = projects[i];
    const b = biomes.find((x) => x.slug === p.slug);
    card.style.setProperty('--accent', p.accent);
    card.style.setProperty('--accent2', p.accent2);
    card.innerHTML = `
      <div class="sheet-inner">
        <button class="sheet-close" id="cardClose" aria-label="Close and return to the sea">×</button>
        <figure class="card-media"><img src="${esc(p.image)}" alt="${esc(p.imageAlt)}"></figure>
        <div class="card-body">
          <p class="kicker">${esc(p.category)} · ${esc(p.year)}${b ? ` · <span class="biome">${esc(b.name)}</span>` : ''} ${badges(p)}</p>
          <h2 id="cardTitle">${esc(p.title)}</h2>
          <p class="one">${esc(p.oneLiner)}</p>
          <dl class="meta">
            <div><dt>Role</dt><dd>${esc(p.role)}</dd></div>
            <div><dt>Year</dt><dd>${esc(p.year)}</dd></div>
            <div><dt>Status</dt><dd>${esc(p.status)}</dd></div>
          </dl>
          <p class="thesis">${esc(p.thesis)}</p>
          <ul class="chips" aria-label="Tech stack">${p.stack.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
          <div class="links">${linksHTML(p.links)}</div>
          <div class="card-nav">
            <button class="btn ghost" id="cardPrev">← Previous</button>
            <button class="btn" id="cardBack">Back to the sea</button>
            <button class="btn ghost" id="cardNext">Swim to next →</button>
          </div>
        </div>
      </div>`;
    $('cardClose').addEventListener('click', () => hud.closeCard());
    $('cardBack').addEventListener('click', () => hud.closeCard());
    $('cardPrev').addEventListener('click', () => hud.openCard(projects[(cardIx + projects.length - 1) % projects.length].slug));
    $('cardNext').addEventListener('click', () => { const n = projects[(cardIx + 1) % projects.length]; hud.closeCard(); fire('find', n.slug); });
    return p;
  };
  hud.openCard = (slug) => {
    const i = projects.findIndex((p) => p.slug === slug);
    if (i < 0) return false;
    const p = renderCard(i);
    if (card.hidden) lastFocus = document.activeElement;
    card.hidden = false;
    document.body.classList.add('modal-open');
    requestAnimationFrame(() => $('cardClose')?.focus());
    fire('modal', true);
    fire('opened', p.slug);
    return true;
  };
  hud.closeCard = () => {
    if (card.hidden) return false;
    card.hidden = true;
    document.body.classList.remove('modal-open');
    fire('modal', false);
    fire('closed');
    lastFocus?.focus?.();
    return true;
  };
  card.addEventListener('click', (e) => { if (e.target === card) hud.closeCard(); });

  // ---------------- About (the lighthouse logbook) ----------------
  const about = $('about');
  about.innerHTML = `
    <div class="sheet-inner about-inner">
      <button class="sheet-close" id="aboutClose" aria-label="Close the logbook">×</button>
      <div class="about-head">
        <img src="${esc(profile.avatar)}" alt="Cheng's workshop companion sprite" width="96" height="96">
        <div>
          <p class="kicker">The lighthouse logbook · About</p>
          <h2 id="aboutName">${esc(profile.name)}</h2>
          <p class="role">${esc(profile.role)}</p>
        </div>
      </div>
      <p class="tag">${esc(profile.tagline)}</p>
      <p>${esc(profile.lede)}</p>
      <p class="muted">${esc(profile.sub)}</p>
      <p class="avail"><span class="dot"></span>${esc(profile.availability)} · ${esc(profile.brand)}</p>
      <h3>What I work on</h3>
      <div class="skills">${skills.map((s) => `
        <div class="skill" style="--accent:${esc(s.accent)}"><h4>${esc(s.name)}</h4><p>${esc(s.blurb)}</p>
          <ul class="chips">${s.tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>`).join('')}</div>
      <h3>Contact</h3>
      <div class="links contact">${linksHTML(profile.links)}</div>
      <div class="card-nav"><button class="btn" id="aboutBack">Back to the sea</button></div>
    </div>`;
  hud.openAbout = () => {
    if (about.hidden) lastFocus = document.activeElement;
    about.hidden = false;
    document.body.classList.add('modal-open');
    requestAnimationFrame(() => $('aboutClose')?.focus());
    fire('modal', true);
    fire('opened', 'about');
  };
  hud.closeAbout = () => {
    if (about.hidden) return false;
    about.hidden = true;
    document.body.classList.remove('modal-open');
    fire('modal', false);
    fire('closed');
    lastFocus?.focus?.();
    return true;
  };
  $('aboutClose').addEventListener('click', () => hud.closeAbout());
  $('aboutBack').addEventListener('click', () => hud.closeAbout());
  about.addEventListener('click', (e) => { if (e.target === about) hud.closeAbout(); });
  hud.anyModal = () => !card.hidden || !about.hidden || !list.hidden;
  hud.closeAll = () => hud.closeCard() | hud.closeAbout() | (!list.hidden && !hud.fallback ? (hud.closeList(), 1) : 0);

  // Paint every card and the logbook once, invisibly, under the loader, so the first real open
  // doesn't hitch the 3D frame. Not an open: `hidden` stays set (closeAll / anyModal ignore them),
  // nothing takes focus, no modal event fires and the 2D list is left alone — a visitor may
  // already be reading it.
  hud.warmSheets = async (nextFrame) => {
    for (const el of [card, about]) el.inert = true;
    card.classList.add('warming');
    for (let i = 0; i < projects.length; i++) { renderCard(i); await nextFrame(); await nextFrame(); }
    card.classList.remove('warming');
    about.classList.add('warming');
    await nextFrame(); await nextFrame();
    about.classList.remove('warming');
    for (const el of [card, about]) el.inert = false;
  };

  // ---------------- compass ----------------
  const track = $('compassTrack');
  const markers = biomes.map((b) => {
    const el = document.createElement('button');
    el.className = 'cmark';
    el.style.setProperty('--accent', b.project.accent);
    el.innerHTML = `<span class="cdot"></span><span class="clabel">${esc(b.short)}</span><span class="cdist"></span>`;
    el.setAttribute('aria-label', `Swim to ${b.project.title}`);
    el.addEventListener('click', () => fire('find', b.slug));
    track.appendChild(el);
    return { el, dist: el.querySelector('.cdist'), b };
  });
  const buoyMark = document.createElement('button');
  buoyMark.className = 'cmark buoy';
  buoyMark.innerHTML = '<span class="cdot"></span><span class="clabel">About ↑</span><span class="cdist"></span>';
  buoyMark.setAttribute('aria-label', 'Surface to the lighthouse buoy (About)');
  buoyMark.addEventListener('click', () => fire('surface'));
  track.appendChild(buoyMark);
  const buoyEntry = { el: buoyMark, dist: buoyMark.querySelector('.cdist') };

  hud.updateCompass = (yaw, from, buoyPos) => {
    const half = track.clientWidth / 2;
    const place = (m, x, z, d) => {
      let rel = Math.atan2(-(x - from.x), -(z - from.z)) - yaw;
      rel = Math.atan2(Math.sin(rel), Math.cos(rel));
      const lim = Math.PI * 0.5;
      const edge = Math.abs(rel) > lim;
      const off = Math.max(-1, Math.min(1, -rel / lim)) * (half - 18);
      m.el.style.transform = `translate(${off.toFixed(1)}px, 0)`;
      m.el.classList.toggle('is-edge', edge);
      m.el.classList.toggle('is-left', edge && rel > 0);
      m.off = off;
      const txt = `${Math.round(d)}m`;
      if (m.dist.textContent !== txt) m.dist.textContent = txt;
    };
    for (const m of markers) {
      place(m, m.b.center.x, m.b.center.z, from.distanceTo(m.b.center));
      m.el.classList.toggle('is-found', !!m.b.discovered);
      m.el.classList.toggle('is-awake', !!m.b.awake);
    }
    place(buoyEntry, buoyPos.x, buoyPos.z, Math.hypot(buoyPos.x - from.x, buoyPos.z - from.z, from.y));
    buoyEntry.d = Math.hypot(buoyPos.x - from.x, buoyPos.z - from.z, from.y);
    for (const m of markers) m.d = from.distanceTo(m.b.center);
    const all = [...markers, buoyEntry].sort((a, b) => a.d - b.d);
    const shown = [];
    for (const m of all) {
      const crowded = shown.some((o) => Math.abs(o.off - m.off) < 62);
      m.el.classList.toggle('crowded', crowded);
      if (!crowded) shown.push(m);
    }
  };

  // ---------------- prompt / toast / counters ----------------
  const prompt = $('prompt'), promptBtn = $('promptBtn');
  let promptKey = '';
  promptBtn.addEventListener('click', () => fire('interact'));
  hud.setPrompt = (key, text) => {
    if (key === promptKey) return;
    promptKey = key;
    prompt.hidden = !key;
    document.body.classList.toggle('has-prompt', !!key);
    if (key) promptBtn.textContent = (IS_TOUCH ? 'Tap · ' : 'E · ') + text;
  };
  const toast = $('toast');
  let toastT = 0;
  hud.toast = (msg, ms = 2600) => {
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => toast.classList.remove('show'), ms);
  };
  hud.setFound = (n, total) => { $('found').textContent = `${n}/${total} biomes found`; };
  let depthTxt = '';
  hud.setDepth = (y) => {
    const t = y > -0.6 ? 'surface' : `${Math.round(-y)}`;
    if (t !== depthTxt) { depthTxt = t; $('depthVal').textContent = t; $('depthUnit').hidden = t === 'surface'; }
  };
  $('hint').textContent = IS_TOUCH
    ? 'Left thumb swims · drag right side to look · tap a glow to swim there'
    : 'W / ↑ swim · A D turn · drag to look · Space sprint · R F up/down · click a glow to swim there';
  hud.fadeHint = () => $('hint').classList.add('faded');

  // ---------------- buttons ----------------
  const bind = (id, name) => $(id)?.addEventListener('click', () => fire(name));
  bind('btnSound', 'sound'); bind('btnStyle', 'style'); bind('btnQuality', 'quality');
  bind('btnList', 'list'); bind('btnHelp', 'help'); bind('btnNext', 'next'); bind('btnSurface', 'surface');
  bind('introSound', 'sound'); bind('introDive', 'dive'); bind('introList', 'list');
  hud.setSoundLabel = (on) => {
    for (const id of ['btnSound', 'introSound']) {
      const el = $(id);
      if (!el) continue;
      el.setAttribute('aria-pressed', String(on));
      el.textContent = id === 'introSound' ? (on ? 'Sound on ♪' : 'Turn sound on ♪') : (on ? 'Sound: On' : 'Sound: Off');
    }
  };
  hud.setStyleLabel = (label) => { $('btnStyle').textContent = label; };
  hud.setQualityLabel = (q) => { $('btnQuality').textContent = q === 'low' ? 'Quality: Low' : 'Quality: High'; };
  hud.showHelp = () => hud.toast(IS_TOUCH
    ? 'Left thumb: swim & turn · drag right: look · ▲▼ rise/dive · Sprint button · tap any glow or compass mark to auto-swim'
    : 'W/↑ swim · S back · A/D turn · drag: look · Space: sprint dash · R/F: up/down · E: open · 1–6 / N: travel · U: surface · Esc: close', 6500);

  hud.setDebug = (txt) => { const d = $('debug'); d.hidden = false; d.textContent = txt; };
  return hud;
}
