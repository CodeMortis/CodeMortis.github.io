"use strict";
function swapPage(oldEl, newEl, dx, dy) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const moveX = calm ? 0 : dx;
  const moveY = calm ? 0 : dy;

  newEl.animate(
    [{ opacity: 0, transform: `translate(${moveX}px, ${moveY}px)` }, { opacity: 1, transform: "none" }],
    { duration: 280, easing: "cubic-bezier(.2,.8,.2,1)" }
  );

  if (oldEl) {
    oldEl.querySelectorAll("[id]").forEach(el => el.removeAttribute("id"));
    oldEl.inert = true;
    oldEl.style.pointerEvents = "none";

    const oldAnim = oldEl.animate(
      [{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translate(${-moveX / 2}px, ${-moveY / 2}px)` }],
      { duration: 180, easing: "ease-in", fill: "forwards" }
    );

    const remove = () => oldEl.remove();

    oldAnim.onfinish = remove;
    oldAnim.oncancel = remove;
  }
}

// Нажатие срабатывает по click, удержание через полсекунды. Сдвиг пальца отменяет и то и другое.
// Именно click, а не pointerup: иначе click придёт уже в окно, открытое нажатием, и закроет его.
function bindTaps(el, on) {
  let start = null, timer = null, ready = null;
  const stop = () => { clearTimeout(timer); start = null; };
  el.addEventListener("pointerdown", e => {
    if (!e.isPrimary || e.button) return;
    const s = start = { x: e.offsetX, y: e.offsetY, cx: e.clientX, cy: e.clientY };
    ready = null;
    clearTimeout(timer);
    timer = setTimeout(() => { start = null; on.hold(s.x, s.y); }, 500);
  });
  el.addEventListener("pointermove", e => { if (start && Math.hypot(e.clientX - start.cx, e.clientY - start.cy) > 10) stop(); });
  el.addEventListener("pointercancel", stop);
  el.addEventListener("pointerleave", stop);
  el.addEventListener("pointerup", () => { ready = start; stop(); });
  el.addEventListener("click", () => { const s = ready; ready = null; if (s) on.tap(s.x, s.y); });
  el.addEventListener("contextmenu", e => e.preventDefault());
}
