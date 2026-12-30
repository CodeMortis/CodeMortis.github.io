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

// Удержание матча полсекунды. Сдвиг пальца отменяет его, а нажатие после удержания не срабатывает.
function bindHold(el, fn) {
  let at = null, timer = 0, held = false;
  const stop = () => { clearTimeout(timer); at = null; };
  el.addEventListener("pointerdown", e => {
    const m = e.target.closest("[data-m]"); stop(); held = false;
    if (!m || !e.isPrimary || e.button) return;
    at = [e.clientX, e.clientY]; timer = setTimeout(() => { held = true; fn(m.dataset.m); }, 500);
  });
  el.addEventListener("pointermove", e => { if (at && Math.hypot(e.clientX - at[0], e.clientY - at[1]) > 10) stop(); });
  ["pointerup", "pointercancel", "pointerleave"].forEach(k => el.addEventListener(k, stop));
  el.addEventListener("click", e => { if (held) { held = false; e.stopPropagation(); e.preventDefault(); } }, true);
  el.addEventListener("contextmenu", e => { if (e.target.closest("[data-m]")) e.preventDefault(); });
}
