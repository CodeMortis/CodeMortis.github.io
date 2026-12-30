"use strict";
const calm = matchMedia("(prefers-reduced-motion: reduce)");
function swapPage(oldEl, newEl, dx, dy) {
  if (calm.matches) dx = dy = 0;
  const at = k => `translate(${dx * k}px, ${dy * k}px)`;
  newEl.animate([{ opacity: 0, transform: at(1) }, { opacity: 1, transform: "none" }], { duration: 280, easing: "cubic-bezier(.2,.8,.2,1)" });
  if (!oldEl) return;
  oldEl.querySelectorAll("[id]").forEach(el => el.removeAttribute("id"));
  oldEl.inert = true;
  const a = oldEl.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: at(-0.5) }], { duration: 180, easing: "ease-in", fill: "forwards" });
  a.onfinish = a.oncancel = () => oldEl.remove();
}

// Нажатие срабатывает по click, удержание через полсекунды. Сдвиг пальца отменяет и то и другое.
// Именно click, а не pointerup: иначе click придёт уже в окно, открытое нажатием, и закроет его.
function bindTaps(el, on) {
  let start = null, timer = null, ready = null;
  const stop = () => { clearTimeout(timer); start = null; };
  const events = {
    pointerdown(e) {
      if (!e.isPrimary || e.button) return;
      const s = { x: e.offsetX, y: e.offsetY, cx: e.clientX, cy: e.clientY };
      stop(); start = s; ready = null;
      timer = setTimeout(() => { start = null; on.hold(s.x, s.y); }, 500);
    },
    pointermove(e) { if (start && Math.hypot(e.clientX - start.cx, e.clientY - start.cy) > 10) stop(); },
    pointercancel: stop, pointerleave: stop,
    pointerup() { ready = start; stop(); },
    click() { const s = ready; ready = null; if (s) on.tap(s.x, s.y); },
    contextmenu(e) { e.preventDefault(); }
  };
  for (const k in events) el.addEventListener(k, events[k]);
}
