// Keyboard, mouse and touch. Drag to look, click/tap to act; on touch a left-thumb
// joystick swims, the right side looks, and buttons sprint / rise / dive.
const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyR', 'KeyF', 'Space', 'ShiftLeft', 'ShiftRight']);

export function createInput(canvas, handlers) {
  const keys = new Set();
  let lookX = 0, lookY = 0, zoom = 0;
  let drag = null;
  const joy = { id: null, x: 0, y: 0, el: document.getElementById('joy'), knob: document.getElementById('joyKnob') };
  const touch = { sprint: false, rise: 0 };
  const state = { blocked: false, lastInput: performance.now() };

  const isTyping = (e) => {
    const t = e.target;
    return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
  };

  addEventListener('keydown', (e) => {
    if (isTyping(e)) return;
    state.lastInput = performance.now();
    if (handlers.onAnyKey?.(e)) { e.preventDefault(); return; }
    if (e.code === 'Escape') { handlers.onEscape?.(); return; }
    if (state.blocked) return;
    const onButton = e.target && (e.target.tagName === 'BUTTON' || e.target.tagName === 'A');
    if ((e.code === 'KeyE' || (e.code === 'Enter' && !onButton))) { handlers.onInteract?.(); e.preventDefault(); return; }
    if (/^Digit[1-6]$/.test(e.code)) { handlers.onNumber?.(+e.code.slice(5) - 1); return; }
    if (e.code === 'KeyN') { handlers.onNext?.(); return; }
    if (e.code === 'KeyU') { handlers.onSurface?.(); return; }
    if (MOVE_KEYS.has(e.code)) {
      if (onButton && (e.code === 'Space')) return;
      keys.add(e.code);
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    }
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); drag = null; joyEnd(); });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    state.lastInput = performance.now();
    if (handlers.onAnyPointer?.(e)) return;
    if (e.pointerType === 'touch' && joy.id === null && inJoyZone(e)) { joyStart(e); return; }
    if (drag) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, t: performance.now() };
    canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId === joy.id) { joyMove(e); return; }
    if (!drag || e.pointerId !== drag.id) {
      handlers.onHover?.(e.clientX, e.clientY);
      return;
    }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 7) drag.moved = true;
    if (drag.moved && !state.blocked) {
      const k = e.pointerType === 'touch' ? 1.5 : 1;
      lookX += dx * k; lookY += dy * k;
    }
  });
  const up = (e) => {
    if (e.pointerId === joy.id) { joyEnd(); return; }
    if (!drag || e.pointerId !== drag.id) return;
    const quick = performance.now() - drag.t < 450;
    if (!drag.moved && quick && !state.blocked) handlers.onClick?.(e.clientX, e.clientY, e.pointerType);
    drag = null;
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', (e) => { if (e.pointerId === joy.id) joyEnd(); drag = null; });
  canvas.addEventListener('wheel', (e) => { if (!state.blocked) zoom += e.deltaY; }, { passive: true });

  // ---- touch joystick ----
  function inJoyZone(e) {
    return e.clientX < innerWidth * 0.45 && e.clientY > innerHeight * 0.45;
  }
  function joyStart(e) {
    joy.id = e.pointerId;
    canvas.setPointerCapture?.(e.pointerId);
    const r = joy.el?.getBoundingClientRect();
    joy.cx = r ? r.left + r.width / 2 : e.clientX;
    joy.cy = r ? r.top + r.height / 2 : e.clientY;
    joy.el?.classList.add('active');
    joyMove(e);
  }
  function joyMove(e) {
    const R = 52;
    let dx = e.clientX - joy.cx, dy = e.clientY - joy.cy;
    const d = Math.hypot(dx, dy);
    if (d > R) { dx *= R / d; dy *= R / d; }
    joy.x = dx / R; joy.y = dy / R;
    if (joy.knob) joy.knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }
  function joyEnd() {
    joy.id = null; joy.x = 0; joy.y = 0;
    joy.el?.classList.remove('active');
    if (joy.knob) joy.knob.style.transform = '';
  }
  const hold = (id, on, off) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture?.(e.pointerId); on(); });
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('lostpointercapture', off);
  };
  hold('tSprint', () => { touch.sprint = true; }, () => { touch.sprint = false; });
  hold('tRise', () => { touch.rise = 1; }, () => { touch.rise = 0; });
  hold('tDive', () => { touch.rise = -1; }, () => { touch.rise = 0; });

  const k = (...codes) => codes.some((c) => keys.has(c));
  return {
    state,
    get anyMove() { return keys.size > 0 || joy.id !== null || touch.rise !== 0; },
    setBlocked(b) { state.blocked = b; if (b) { keys.clear(); joyEnd(); } },
    read() {
      const dead = (v) => (Math.abs(v) < 0.12 ? 0 : v);
      const out = {
        forward: (k('KeyW', 'ArrowUp') ? 1 : 0) - (k('KeyS', 'ArrowDown') ? 1 : 0) - dead(joy.y),
        turn: (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0) + dead(joy.x) * 0.9,
        rise: (k('KeyR') ? 1 : 0) - (k('KeyF') ? 1 : 0) + touch.rise,
        sprint: k('Space', 'ShiftLeft', 'ShiftRight') || touch.sprint || Math.hypot(joy.x, joy.y) > 0.97,
        lookX, lookY, zoom,
      };
      out.forward = Math.max(-1, Math.min(1, out.forward));
      out.turn = Math.max(-1, Math.min(1, out.turn));
      lookX = 0; lookY = 0; zoom = 0;
      if (state.blocked) { out.forward = out.turn = out.rise = 0; out.sprint = false; out.lookX = out.lookY = 0; }
      return out;
    },
  };
}
