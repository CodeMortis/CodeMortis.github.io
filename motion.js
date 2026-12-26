"use strict";
let lastTap = null;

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

function bindTaps(el, on) {
  let start = null;
  let holdTimer = null;

  el.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary) return;
    start = { x: e.offsetX, y: e.offsetY, cx: e.clientX, cy: e.clientY, held: false };
    
    clearTimeout(holdTimer);
    // второе нажатие рядом с первым: одиночное уже не сработает
    start.second = !!lastTap && performance.now() - lastTap.at < 300 && Math.abs(start.x - lastTap.x) < 30 && Math.abs(start.y - lastTap.y) < 30;
    if (start.second) clearTimeout(lastTap.timer);

    holdTimer = setTimeout(() => {
      start.held = true;
      lastTap = null;
      on.hold(start.x, start.y);
    }, 500);
  });

  el.addEventListener("pointermove", (e) => {
    if (!start) return;
    if (Math.abs(e.clientX - start.cx) > 10 || Math.abs(e.clientY - start.cy) > 10) {
      clearTimeout(holdTimer);
      start = null;
    }
  });

  el.addEventListener("pointercancel", () => {
    clearTimeout(holdTimer);
    start = null;
  });

  el.addEventListener("pointerleave", () => {
    clearTimeout(holdTimer);
    start = null;
  });

  el.addEventListener("pointerup", (e) => {
    clearTimeout(holdTimer);
    if (!start || start.held) {
      start = null;
      return;
    }

    const { x, y, second } = start;
    if (second) {
      lastTap = null;
      on.double(x, y);
    } else {
      lastTap = {
        x, y, at: performance.now(),
        timer: setTimeout(() => {
          lastTap = null;
          if (el.isConnected && !el.closest("[inert]")) on.tap(x, y);
        }, 300)
      };
    }
    start = null;
  });

  el.addEventListener("contextmenu", (e) => e.preventDefault());
}
