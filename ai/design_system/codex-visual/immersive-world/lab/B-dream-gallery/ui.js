// DOM layer over the 3D: HUD, work cards, About, the 2D list (also the no-GPU fallback).
// Imports content only — never three.js — so it works when the 3D cannot start.
import { profile, projects, skills, workLoop } from '../shared/content.js';
import { coarsePointer } from './params.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];

function linksHTML(links, nda) {
  if (!links.length) return `<p class="pill soft">${nda ? 'Commercial work under NDA — no public links' : 'No public links yet'}</p>`;
  return links.map((l) => (l.href
    ? `<a class="link" href="${esc(l.href)}" target="_blank" rel="noopener">${esc(l.label)} ↗</a>`
    : `<span class="link coming" aria-disabled="true">${esc(l.label)} <small>· Link coming</small></span>`)).join('');
}
function badges(p) {
  let b = `<span class="pill">${esc(p.category)}</span><span class="pill soft">${esc(p.year)}</span>`;
  if (p.visibility === 'nda') b += '<span class="pill warn">Anonymized · NDA</span>';
  if (p.visibility === 'tbc') b += '<span class="pill warn">Contribution scope TBC</span>';
  return b;
}
const stackHTML = (s) => `<ul class="stack">${s.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`;

function cardHTML(p, idx, nextTitle) {
  return `
  <button type="button" class="close" data-action="close" aria-label="Close and return to the gallery">×</button>
  <div class="card" style="--accent:${p.accent}">
    <div class="card-media"><img src="${esc(p.image)}" alt="${esc(p.imageAlt)}"><span class="hall-tag">Hall ${ROMAN[idx]}</span></div>
    <div class="card-body">
      <div class="card-kicker">${badges(p)}</div>
      <h2 id="cardTitle">${esc(p.title)}</h2>
      <p class="card-one">${esc(p.oneLiner)}</p>
      <blockquote class="card-thesis">${esc(p.thesis)}</blockquote>
      <dl class="meta">
        <dt>Role</dt><dd>${esc(p.role)}</dd>
        <dt>Year</dt><dd>${esc(p.year)}</dd>
        <dt>Status</dt><dd>${esc(p.status)}</dd>
      </dl>
      <p class="section-h">Stack</p>
      ${stackHTML(p.stack)}
      <div class="links">${linksHTML(p.links, p.visibility === 'nda')}</div>
      <div class="card-actions">
        <button type="button" class="btn" data-action="close">← Back into the dream</button>
        <button type="button" class="btn primary" data-action="next-work">Next hall · ${esc(nextTitle)} →</button>
      </div>
    </div>
  </div>`;
}

function aboutHTML() {
  return `
  <button type="button" class="close" data-action="close" aria-label="Close and return to the gallery">×</button>
  <div class="about">
    <div class="about-head">
      <img src="${esc(profile.avatar)}" alt="Cheng’s companion sprite — a small warm flame">
      <div>
        <h2 id="cardTitle">${esc(profile.name)}</h2>
        <p class="about-role">${esc(profile.role)}</p>
        <p class="about-tag">“${esc(profile.tagline)}”</p>
      </div>
    </div>
    <div class="card-kicker"><span class="pill">${esc(profile.availability)}</span><span class="pill soft">Studio · ${esc(profile.brand)}</span></div>
    <p class="lede">${esc(profile.lede)}</p>
    <p class="sub">${esc(profile.sub)}</p>
    <p class="section-h">Contact</p>
    <div class="links">${linksHTML(profile.links, false)}</div>
    <p class="section-h">What I bring</p>
    <div class="skills">${skills.map((s) => `<section class="skill" style="--sk:${s.accent}"><h3>${esc(s.name)}</h3><p>${esc(s.blurb)}</p>${stackHTML(s.tags)}</section>`).join('')}</div>
    <p class="section-h">How I work</p>
    <ol class="loop">${workLoop.map((w) => `<li title="${esc(w.detail)}">${esc(w.title)}</li>`).join('')}</ol>
    <div class="card-actions">
      <button type="button" class="btn" data-action="close">← Back into the dream</button>
      <button type="button" class="btn primary" data-action="next-work">Visit Hall I · ${esc(projects[0].title)} →</button>
    </div>
  </div>`;
}

function listHTML(fallback) {
  const rows = projects.map((p, i) => `
    <article class="row" style="--accent:${p.accent}">
      <img src="${esc(p.image)}" alt="${esc(p.imageAlt)}" loading="lazy">
      <div>
        <div class="card-kicker">${badges(p)}<span class="pill soft">Hall ${ROMAN[i + 1]}</span></div>
        <h2>${esc(p.title)}</h2>
        <p>${esc(p.oneLiner)}</p>
        <dl class="meta"><dt>Role</dt><dd>${esc(p.role)}</dd><dt>Status</dt><dd>${esc(p.status)}</dd></dl>
        ${stackHTML(p.stack)}
        <div class="row-actions">${linksHTML(p.links, p.visibility === 'nda')}${fallback ? '' : `<button type="button" class="btn primary" data-action="visit" data-slug="${p.slug}">Visit in the gallery →</button>`}</div>
      </div>
    </article>`).join('');
  return `
    <div class="list-top">
      <h1 id="listTitle">All works · 2D</h1>
      ${fallback ? '' : '<button type="button" class="btn primary" data-action="list-close">Back to the 3D gallery</button>'}
    </div>
    ${fallback ? `<p class="notice">${esc(fallback)}</p>` : ''}
    <div class="list-grid">
      <article class="row row-about">
        <img src="${esc(profile.avatar)}" alt="Cheng’s companion sprite">
        <div>
          <div class="card-kicker"><span class="pill">${esc(profile.availability)}</span><span class="pill soft">${esc(profile.brand)}</span></div>
          <h2>${esc(profile.name)}</h2>
          <p><b>${esc(profile.role)}</b> — ${esc(profile.tagline)}</p>
          <p>${esc(profile.sub)}</p>
          <div class="row-actions">${linksHTML(profile.links, false)}${fallback ? '' : '<button type="button" class="btn" data-action="visit" data-slug="about">Meet Cheng in the lobby →</button>'}</div>
        </div>
      </article>
      ${rows}
    </div>`;
}

export function createUI(onAction) {
  const el = {
    loading: $('loading'), loadingBar: $('loadingBar'), loadingText: $('loadingText'), intro: $('intro'),
    top: $('hud-top'), bottom: $('hud-bottom'), about: $('btnAbout'), hall: $('hallLabel'), hint: $('hint'), tip: $('tip'),
    card: $('card'), cardPanel: $('cardPanel'), help: $('help'), list: $('list'), listInner: $('listInner'), debug: $('debug'), flash: $('flash'),
  };
  $('aboutAvatar').src = profile.avatar;
  let openDialog = null, returnFocus = null, hintTimer = 0;

  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-action]');
    if (!t) return;
    const a = t.dataset.action;
    if (a === 'list' && t.tagName === 'A') e.preventDefault();
    onAction(a, t.dataset.slug, e);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && (openDialog || !el.list.hidden)) { e.preventDefault(); onAction(openDialog ? 'close' : 'list-close'); return; }
    if (e.key === 'Tab' && openDialog) trapTab(e);
  });

  function trapTab(e) {
    const f = [...openDialog.querySelectorAll('button, a[href], [tabindex]:not([tabindex="-1"])')].filter((n) => !n.disabled && n.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  function show(dlg) {
    returnFocus = document.activeElement;
    openDialog = dlg; dlg.hidden = false;
    requestAnimationFrame(() => dlg.querySelector('.close')?.focus());
  }

  return {
    el,
    setLoading(p, text) { el.loadingBar.style.width = `${Math.round(8 + p * 92)}%`; if (text) el.loadingText.textContent = text; },
    hideLoading() { el.loading.classList.add('done'); setTimeout(() => (el.loading.hidden = true), 900); },
    showIntro(on) { el.intro.classList.toggle('on', on); el.intro.setAttribute('aria-hidden', String(!on)); if (on) setTimeout(() => el.intro.querySelector('.intro-title').classList.add('show'), 400); },
    introTitle(on) { el.intro.querySelector('.intro-title').classList.toggle('show', on); },
    showHUD(on = true) { for (const n of [el.top, el.bottom, el.about, el.hall]) n.hidden = !on; },
    setStation(st, nav, enterLabel) {
      const p = st && st.project;
      document.documentElement.style.setProperty('--accent', st ? st.accent : '#ff8a7a');
      $('hallNum').textContent = st ? (p ? `Hall ${ROMAN[st.index]}` : 'Lobby') : 'The arcade';
      $('hallTitle').textContent = st ? (p ? p.title : profile.name) : 'Mirror pool';
      $('hallMeta').textContent = st ? (p ? `${p.category} · ${p.year}` : 'About · Guestbook') : 'walk the ring';
      el.hall.classList.remove('pulse'); void el.hall.offsetWidth; el.hall.classList.add('pulse');
      $('prevTxt').textContent = nav.prev; $('nextTxt').textContent = nav.next;
      $('enterTxt').textContent = enterLabel;
    },
    setEnterReady(on) { $('btnEnter').classList.toggle('ready', on); },
    openProject(p, idx, nextTitle) { el.cardPanel.innerHTML = cardHTML(p, idx, nextTitle); el.card.style.setProperty('--accent', p.accent); show(el.card); },
    openAbout() { el.cardPanel.innerHTML = aboutHTML(); el.card.style.setProperty('--accent', '#ff8a7a'); show(el.card); },
    openHelp() { show(el.help); },
    closeDialog() {
      if (!openDialog) return false;
      openDialog.hidden = true; openDialog = null;
      (returnFocus && document.contains(returnFocus) ? returnFocus : document.querySelector('#stage canvas'))?.focus?.({ preventScroll: true });
      return true;
    },
    get dialogOpen() { return !!openDialog; },
    get openKind() { return openDialog === el.card ? (el.cardPanel.querySelector('.about') ? 'about' : 'project') : openDialog ? 'help' : null; },
    showList(on, fallback = null) {
      if (on) { el.listInner.innerHTML = listHTML(fallback); el.list.hidden = false; el.list.focus({ preventScroll: true }); }
      else el.list.hidden = true;
    },
    get listOpen() { return !el.list.hidden; },
    setSound(on) { const b = $('btnSound'); b.setAttribute('aria-pressed', String(on)); b.querySelector('.lbl').textContent = on ? 'Sound on' : 'Sound off'; b.querySelector('.ico').textContent = on ? '♫' : '♪'; },
    setStyle(name, label, icon) { const b = $('btnStyle'); b.querySelector('.lbl').textContent = label; b.querySelector('.ico').textContent = icon; b.setAttribute('aria-label', `Atmosphere: ${label}. Switch`); },
    setQuality(name) { const b = $('btnQuality'); b.querySelector('.lbl').textContent = name === 'low' ? 'Low' : 'High'; b.classList.toggle('low', name === 'low'); b.setAttribute('aria-label', `Quality: ${name}. Switch`); },
    hint(text, ms = 7000) {
      clearTimeout(hintTimer);
      el.hint.textContent = text; el.hint.hidden = false; el.hint.classList.remove('fade');
      if (ms) hintTimer = setTimeout(() => el.hint.classList.add('fade'), ms);
    },
    defaultHint() { return coarsePointer ? 'Drag to look · tap the floor to walk · › next hall · tap a painting to step in' : 'Drag to look · WASD to walk · click the floor to go · click a painting to step in'; },
    tip(text, x, y) { if (!text) { el.tip.hidden = true; return; } el.tip.textContent = text; el.tip.hidden = false; el.tip.style.left = `${x}px`; el.tip.style.top = `${y}px`; },
    flash(on, accent) { if (accent) document.documentElement.style.setProperty('--accent', accent); el.flash.style.opacity = on ? '1' : '0'; },
    debug(text) { if (text === null) { el.debug.hidden = true; return; } el.debug.hidden = false; el.debug.textContent = text; },
  };
}
