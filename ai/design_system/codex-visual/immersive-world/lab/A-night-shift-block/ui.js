// DOM layer over the 3D block: HUD, dock, hover label, project "TV programme", café menu (about),
// postcard (contact), plain 2D list (also the no-3D fallback), toast, intro captions, speech bubble.

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad2 = (n) => String(n).padStart(2, '0');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function linksHTML(links, cls = 'tv__link', emptyNote = 'Anonymized production work · no public links') {
  if (!links || !links.length) return `<span class="${cls} ${cls}--soon">${esc(emptyNote)}</span>`;
  return links.map((l) => (l.href
    ? `<a class="${cls}" href="${esc(l.href)}" target="_blank" rel="noopener">${esc(l.label)} <span aria-hidden="true">↗</span></a>`
    : `<span class="${cls} ${cls}--soon">${esc(l.label)} · Link coming</span>`)).join('');
}

function stackHTML(stack) {
  return `<ul class="tv__stack" aria-label="Tech stack">${stack.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>`;
}

function tags(p) {
  let t = '';
  if (p.visibility === 'tbc') t += '<span class="tv__tag">Scope TBC</span>';
  if (p.visibility === 'nda') t += '<span class="tv__tag">NDA · anonymized</span>';
  return t;
}

export function createUI({ content, reducedMotion }) {
  const { profile, projects, skills, workLoop } = content;
  const chOf = (slug) => projects.findIndex((p) => p.slug === slug) + 1;
  const isTouch = matchMedia('(pointer: coarse)').matches;
  let lastFocus = null;
  let open = null; // 'card' | 'about' | 'contact' | 'list'

  const ui = {
    isTouch,
    chOf,
    get openKind() { return open; },
    handlers: {},
  };

  // ---------------------------------------------------------------- HUD
  const btnSound = $('btnSound');
  const btnStyle = $('btnStyle');
  const btnQuality = $('btnQuality');
  const btnList = $('btnList');
  btnSound.addEventListener('click', () => ui.handlers.sound?.());
  btnStyle.addEventListener('click', () => ui.handlers.style?.());
  btnQuality.addEventListener('click', () => ui.handlers.quality?.());
  btnList.addEventListener('click', () => ui.showList());
  $('skipLink').addEventListener('click', (e) => {
    e.preventDefault();
    ui.showList();
  });

  ui.setSound = (on) => {
    btnSound.setAttribute('aria-pressed', String(on));
    btnSound.querySelector('.chip__text').textContent = on ? 'Sound on' : 'Sound off';
    btnSound.title = on ? 'Mute' : 'Turn sound on';
  };
  ui.setStyle = (dawn) => {
    btnStyle.setAttribute('aria-pressed', String(dawn));
    btnStyle.querySelector('.chip__text').textContent = dawn ? '05:40 First light' : '02:00 Rain';
  };
  ui.setQuality = (q) => {
    btnQuality.querySelector('.chip__text').textContent = q === 'low' ? 'Lo' : 'Hi';
    btnQuality.title = q === 'low' ? 'Low quality (click for high)' : 'High quality (click for low)';
  };
  ui.setClock = (text, wx) => {
    $('hudClock').textContent = text;
    if (wx) $('hudWx').textContent = wx;
  };
  ui.setBackend = (b) => { $('hudBackend').textContent = b === 'webgpu' ? 'WebGPU' : b === 'webgl2' ? 'WebGL2' : ''; };

  // ---------------------------------------------------------------- loader / intro / name card / hint / toast
  ui.loaderLine = (t) => { $('loaderLine').textContent = t; };
  ui.hideLoader = () => {
    $('loader').classList.add('is-gone');
    document.body.classList.remove('is-loading');
    setTimeout(() => { $('loader').hidden = true; }, 1000);
  };
  ui.introShow = () => { $('intro').hidden = false; };
  ui.introLine = (html) => {
    const el = $('introLine');
    if (!html) { el.classList.remove('is-on'); return; }
    el.classList.remove('is-on');
    setTimeout(() => {
      el.innerHTML = html;
      el.classList.add('is-on');
    }, reducedMotion ? 0 : 220);
  };
  ui.introHide = () => {
    $('introLine').classList.remove('is-on');
    $('intro').hidden = true;
  };
  ui.nameCard = (state) => {
    const nc = $('nameCard');
    nc.classList.toggle('is-on', state === 'on');
    nc.classList.toggle('is-docked', state === 'docked');
  };
  ui.live = () => document.body.classList.add('is-live');
  let hintTimer = 0;
  ui.hint = (text, ms = 7000) => {
    const h = $('hint');
    clearTimeout(hintTimer);
    if (!text) { h.classList.remove('is-on'); return; }
    h.textContent = text;
    h.classList.add('is-on');
    hintTimer = setTimeout(() => h.classList.remove('is-on'), ms);
  };
  let toastTimer = 0;
  ui.toast = (text) => {
    const t = $('toast');
    t.textContent = text;
    t.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('is-on'), 2600);
  };
  let bubbleTimer = 0;
  ui.bubble = (text, x, y) => {
    const b = $('bubble');
    b.textContent = text;
    b.style.left = `${x}px`;
    b.style.top = `${y}px`;
    b.classList.add('is-on');
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => b.classList.remove('is-on'), 2600);
  };
  ui.moveBubble = (x, y) => {
    const b = $('bubble');
    if (!b.classList.contains('is-on')) return;
    b.style.left = `${x}px`;
    b.style.top = `${y}px`;
  };

  // ---------------------------------------------------------------- hover label
  const hl = $('hoverLabel');
  ui.showLabel = (info) => {
    if (!info) { hl.classList.remove('is-on'); return; }
    hl.style.setProperty('--accent', info.accent || 'var(--coral)');
    hl.querySelector('.hl__ch').textContent = info.ch || '';
    hl.querySelector('.hl__title').textContent = info.title || '';
    hl.querySelector('.hl__meta').textContent = [info.meta, info.where].filter(Boolean).join(' · ');
    hl.querySelector('.hl__cta').textContent = info.cta || (isTouch ? 'Tap to open' : 'Click to open');
    hl.classList.add('is-on');
  };
  ui.placeLabel = (x, y) => {
    const w = hl.offsetWidth || 220;
    const cx = Math.min(Math.max(x, w / 2 + 10), window.innerWidth - w / 2 - 10);
    hl.style.left = `${cx}px`;
    hl.style.top = `${Math.max(y, 120)}px`;
  };

  // ---------------------------------------------------------------- dock
  const dockLabel = $('dockLabel');
  $('dockPrev').addEventListener('click', () => ui.handlers.dock?.(-1));
  $('dockNext').addEventListener('click', () => ui.handlers.dock?.(1));
  dockLabel.addEventListener('click', () => ui.handlers.dockActivate?.());
  ui.setDock = (info, armed) => {
    dockLabel.style.setProperty('--accent', info?.accent || 'var(--coral)');
    $('dockCh').textContent = info ? info.ch : 'CH —';
    $('dockTitle').textContent = info ? info.title : 'Drag to turn the block';
    $('dockWhere').textContent = info ? (info.where || info.meta || '') : '◀ ▶ visits every screen';
    dockLabel.classList.toggle('is-armed', !!armed);
    dockLabel.setAttribute('aria-label', info ? `${info.ch} ${info.title}. ${armed ? 'Press to open.' : ''}` : 'Screens on the block');
  };

  // ---------------------------------------------------------------- dialogs (shared)
  function openDialog(el, kind) {
    lastFocus = document.activeElement;
    open = kind;
    el.hidden = false;
    const f = el.querySelector('[data-autofocus]') || el.querySelector('button, a');
    setTimeout(() => f && f.focus({ preventScroll: true }), 40);
  }
  async function closeDialog(el, cls, ms) {
    if (el.hidden) return;
    if (cls && !reducedMotion) {
      el.classList.add(cls);
      await wait(ms);
      el.classList.remove(cls);
    }
    el.hidden = true;
    if (open) open = null;
    const lf = lastFocus;
    lastFocus = null;
    if (lf && document.contains(lf) && lf !== document.body) lf.focus({ preventScroll: true });
  }
  // keep keyboard focus inside the open dialog
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || !open) return;
    const el = { card: $('card'), about: $('about'), contact: $('contact'), list: $('list2d') }[open];
    if (!el || el.hidden) return;
    const f = [...el.querySelectorAll('button, a[href], [tabindex="0"]')].filter((n) => n.offsetParent !== null);
    if (!f.length) return;
    const first = f[0];
    const last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  // ---------------------------------------------------------------- project card (Night Shift TV)
  const card = $('card');
  $('cardClose').addEventListener('click', () => ui.handlers.close?.());
  $('cardPrev').addEventListener('click', () => ui.handlers.zap?.(-1));
  $('cardNext').addEventListener('click', () => ui.handlers.zap?.(1));
  card.addEventListener('pointerdown', (e) => {
    if (e.target === card) ui.handlers.close?.();
  });

  function projectHTML(p) {
    const ch = chOf(p.slug);
    return `
      <figure class="tv__fig">
        <div class="tv__img"><img src="${esc(p.image)}" alt="${esc(p.imageAlt)}" decoding="async"></div>
        <figcaption>${esc(p.imageAlt)}</figcaption>
      </figure>
      <div class="tv__copy">
        <p class="tv__kicker">${esc(p.category)} · ${esc(p.year)} · CH ${pad2(ch)}</p>
        <h2 class="tv__title" id="cardTitle">${esc(p.title)}</h2>
        <p class="tv__one">${esc(p.oneLiner)}</p>
        <dl class="tv__meta">
          <div><dt>Role</dt><dd>${esc(p.role)}${tags(p)}</dd></div>
          <div><dt>Year</dt><dd>${esc(p.year)}</dd></div>
          <div><dt>Status</dt><dd>${esc(p.status)}</dd></div>
        </dl>
        ${stackHTML(p.stack)}
        <blockquote class="tv__thesis">${esc(p.thesis)}</blockquote>
        <div class="tv__links">${linksHTML(p.links)}</div>
      </div>`;
  }

  function fillCard(p) {
    const i = projects.indexOf(p);
    const next = projects[(i + 1) % projects.length];
    card.style.setProperty('--accent', p.accent);
    $('cardCh').textContent = `CH ${pad2(i + 1)}`;
    $('cardBody').innerHTML = projectHTML(p);
    $('cardBody').scrollTop = 0;
    const tick = `<b>Now showing</b> ${esc(p.title)} — ${esc(p.oneLiner)} &nbsp;•&nbsp; <b>Next on CH ${pad2(chOf(next.slug))}</b> ${esc(next.title)} &nbsp;•&nbsp; Night Shift TV · broadcasting from the block · rain all night &nbsp;•&nbsp; `;
    $('cardTicker').innerHTML = tick + tick;
  }

  ui.showProject = (p) => {
    fillCard(p);
    card.classList.remove('is-closing');
    if (!reducedMotion) {
      card.classList.add('is-opening');
      setTimeout(() => card.classList.remove('is-opening'), 700);
    }
    openDialog(card, 'card');
    $('cardClose').setAttribute('data-autofocus', '');
  };
  ui.zapProject = (p) => {
    if (!reducedMotion) {
      card.classList.remove('is-zapping');
      void card.offsetWidth;
      card.classList.add('is-zapping');
      setTimeout(() => card.classList.remove('is-zapping'), 420);
    }
    fillCard(p);
  };
  ui.hideCard = () => closeDialog(card, 'is-closing', 420);
  ui.setCardClock = (t) => { $('cardClock').textContent = t; };

  // ---------------------------------------------------------------- about: the café menu board
  const about = $('about');
  about.addEventListener('pointerdown', (e) => { if (e.target === about) ui.handlers.close?.(); });
  function aboutHTML() {
    const items = skills.map((s) => `
      <li class="menu__item">
        <b><span class="menu__swatch" style="color:${esc(s.accent)};background:${esc(s.accent)}"></span>${esc(s.name)}</b><span class="dots"></span>
        <p>${esc(s.blurb)}</p>
        <small>${s.tags.map(esc).join(' · ')}</small>
      </li>`).join('');
    const steps = workLoop.map((w) => `<li><b>${esc(w.title)}</b>${esc(w.detail)}</li>`).join('');
    return `
      <div class="menu__top"><span>${esc(profile.brand)} · late menu</span><span>Open till 6 AM</span></div>
      <p class="menu__brand" aria-hidden="true">${esc(profile.brand)}</p>
      <div class="menu__intro">
        <img class="menu__avatar" src="${esc(profile.avatar)}" alt="Cheng's avatar: a small, warm flame">
        <div>
          <h2 class="menu__name" id="aboutTitle">${esc(profile.name)}</h2>
          <p class="menu__role">${esc(profile.role)}</p>
          <p class="menu__tag">${esc(profile.tagline)}</p>
        </div>
      </div>
      <p class="menu__lede">${esc(profile.lede)}</p>
      <p class="menu__sub">${esc(profile.sub)}</p>
      <h3 class="menu__h" id="aboutSkills">On the menu · skills</h3>
      <ul class="menu__items">${items}</ul>
      <h3 class="menu__h">House method</h3>
      <ol class="menu__steps">${steps}</ol>
      <h3 class="menu__h">Find me</h3>
      <div class="tv__links">${linksHTML(profile.links)}</div>
      <div class="menu__foot">
        <span class="menu__avail">● ${esc(profile.availability)}</span>
        <button type="button" class="btn-ink" data-close data-autofocus>Back to the street · Esc</button>
      </div>`;
  }
  $('aboutBody').innerHTML = aboutHTML();
  $('aboutBody').querySelector('[data-close]').addEventListener('click', () => ui.handlers.close?.());
  ui.showAbout = (section) => {
    openDialog(about, 'about');
    const board = $('aboutBody');
    board.scrollTop = 0;
    if (section === 'skills') {
      setTimeout(() => {
        const h = $('aboutSkills');
        board.scrollTo({ top: h.offsetTop - 20, behavior: reducedMotion ? 'auto' : 'smooth' });
      }, 120);
    }
  };
  ui.hideAbout = () => closeDialog(about, 'is-closing', 240);

  // ---------------------------------------------------------------- contact: the postcard
  const contact = $('contact');
  contact.addEventListener('pointerdown', (e) => { if (e.target === contact) ui.handlers.close?.(); });
  $('contactBody').innerHTML = `
    <div class="post__head">
      <div>
        <p class="list__note" style="color:#8b7d72">Night Shift Block · post box</p>
        <h2 class="post__title" id="contactTitle">Write to ${esc(profile.name.split(' ')[0])}</h2>
      </div>
      <div class="post__stamp" aria-hidden="true">02:00<br>NSB<br>post</div>
    </div>
    <p class="post__sub">${esc(profile.name)} — ${esc(profile.role)}. ${esc(profile.availability)}.</p>
    <ul class="post__lines">
      ${profile.links.map((l) => `<li><b>${esc(l.label)}</b>${l.href ? `<a href="${esc(l.href)}" target="_blank" rel="noopener">${esc(l.href)}</a>` : '<span>Link coming</span>'}</li>`).join('')}
    </ul>
    <div class="post__foot"><span>Collected at first light</span><button type="button" class="btn-ink" data-close data-autofocus>Back to the street · Esc</button></div>`;
  $('contactBody').querySelector('[data-close]').addEventListener('click', () => ui.handlers.close?.());
  ui.showContact = () => openDialog(contact, 'contact');
  ui.hideContact = () => closeDialog(contact, 'is-closing', 240);

  // ---------------------------------------------------------------- 2D list (also the fallback)
  const list = $('list2d');
  ui.renderList = ({ has3D, note }) => {
    const cards = projects.map((p, i) => `
      <article class="pcard" style="--accent:${esc(p.accent)}">
        <div class="pcard__img"><img src="${esc(p.image)}" alt="${esc(p.imageAlt)}" loading="lazy" decoding="async"></div>
        <p class="pcard__meta">CH ${pad2(i + 1)} · ${esc(p.category)} · ${esc(p.year)}</p>
        <h3>${esc(p.title)}</h3>
        <p>${esc(p.oneLiner)}</p>
        <p class="pcard__meta">${esc(p.role)} · ${esc(p.status)}${p.visibility === 'tbc' ? ' · scope TBC' : ''}</p>
        ${stackHTML(p.stack)}
        <div class="pcard__actions">
          ${linksHTML(p.links)}
          ${has3D ? `<button type="button" class="btn-ink btn-ink--accent" data-open="${esc(p.slug)}">Watch on the block ▶</button>` : ''}
        </div>
      </article>`).join('');
    const sk = skills.map((s) => `<div style="border-top-color:${esc(s.accent)}"><b>${esc(s.name)}</b><p>${esc(s.blurb)}</p><p class="pcard__meta">${s.tags.map(esc).join(' · ')}</p></div>`).join('');
    $('listBody').innerHTML = `
      <div class="list__head">
        <div>
          <h1 class="list__title" id="listTitle">Night Shift Block · project list</h1>
          <p class="list__note">All six projects as plain text — no 3D needed</p>
          ${note ? `<p class="list__note list__note--warn">${esc(note)}</p>` : ''}
        </div>
        ${has3D ? '<button type="button" class="btn-ink btn-ink--accent" data-close data-autofocus>Back to the block</button>' : ''}
      </div>
      <section class="list__me" aria-label="About">
        <h2>${esc(profile.name)}</h2>
        <p class="role">${esc(profile.role)}</p>
        <p>${esc(profile.tagline)}</p>
        <p>${esc(profile.lede)} ${esc(profile.sub)}</p>
        <p class="pcard__meta" style="margin-top:8px">${esc(profile.availability)} · ${esc(profile.brand)}</p>
        <div class="list__links">${linksHTML(profile.links)}</div>
      </section>
      <div class="list__grid">${cards}</div>
      <h2 class="list__h">Skills</h2>
      <div class="list__skills">${sk}</div>`;
    $('listBody').querySelector('[data-close]')?.addEventListener('click', () => ui.hideList());
    $('listBody').querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', async () => {
      await ui.hideList();
      ui.handlers.openProject?.(b.getAttribute('data-open'));
    }));
  };
  ui.showList = () => {
    if (open && open !== 'list') return ui.handlers.close?.().then?.(() => ui.showList());
    ui.handlers.listOpened?.();
    openDialog(list, 'list');
    list.scrollTop = 0;
  };
  ui.hideList = async () => {
    await closeDialog(list, null, 0);
    ui.handlers.listClosed?.();
  };
  ui.listOpen = () => !list.hidden;
  ui.showFallback = (note) => {
    ui.renderList({ has3D: false, note });
    document.body.classList.remove('is-loading');
    $('loader').hidden = true;
    $('hud').style.display = 'none';
    $('dock').style.display = 'none';
    list.hidden = false;
    list.style.background = 'var(--ink)';
    open = 'list';
  };

  return ui;
}
