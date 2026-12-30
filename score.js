"use strict";
// Ввод счёта. Нажатие на сторону матча даёт ей раунд, набравшая нужное число побед выигрывает матч.
// Начатые матчи лежат в T.live и в таблицы не попадают, пока матч не закончен.
let hitLock = 0;

const sideHtml = (m, i) => m.A ? (i ? m.B : m.A).map(p => `<span>${esc(T.teams[p])}</span>`).join("") : esc(T.teams[i ? m.b : m.a]);
// Матч, который показываем крупно: последний начатый или ближайший
function current() {
  const k = Object.keys(T.live || {}).pop();
  return k && D.find(k) || D.next(1)[0];
}
// Открывает часть сетки с этим матчем, а если играть больше нечего, с только что сыгранным
function follow(k) {
  const m = current();
  [sec, pg] = locate(D, m ? m.k : k) || [sec, pg];
}
function nextCard() {
  const m = current();
  return m ? matchCard(m, true) : solo(T) ? mixWaits() : "";
}
function matchCard(m, jump) {
  const n = tally(m.live), byRounds = goalOf(T) > 0;
  const half = i => `<button data-a="hit" data-k="${m.k}" data-v="${i}" aria-label="${esc(sideName(m, i))}: ${byRounds ? "раунд за ними, сейчас " + n[i] : "внести счёт"}"><b>${sideHtml(m, i)}</b>${byRounds ? `<output>${n[i]}</output>` : ""}</button>`;
  return `<section class="mcard" data-card="${m.k}"${jump ? " data-jump" : ""}><div class="mhead"><small>${m.live ? "Идёт матч" : jump ? "Далее, матч" : "Матч"} ${m.n}, ${esc(m.label)}</small>${m.live ? `<button class="fit" data-a="wipe" data-k="${m.k}">Сбросить</button>` : byRounds ? `<button class="fit" data-a="score" data-k="${m.k}">Счёт сразу</button>` : ""}</div><div class="hits${m.A ? " trio" : ""}">${half(0)}${half(1)}</div></section>`;
}

// Состояние до изменения: возвращает функцию для кнопки «Отменить»
function snapshot() {
  const t = T, { res, mx, live } = T;
  return () => {
    if (T !== t) return toast("Выберите этот турнир, чтобы отменить счёт");
    if (mx) T.mx = mx;
    T.live = live; setRes(res);
    if (view !== "new") redraw();
  };
}
function dropLive(k) { const live = Object.assign({}, T.live); delete live[k]; T.live = live; }
// Меняет счёт начатого матча. Таблицы от него не зависят, поэтому перерисовываем только сам матч.
function setLive(m, seq) {
  dropLive(m.k);
  if (seq) T.live[m.k] = [m.a, m.b, seq]; // последним в списке стоит матч, которого коснулись последним
  D.t.live = T.live; m.live = seq; store();
  const f = document.activeElement, side = f && f.dataset.a === "hit" && f.dataset.k === m.k ? f.dataset.v : null;
  if ($("#next", page)) $("#next", page).innerHTML = nextCard();
  $$("#body [data-card]", page).forEach(x => { if (x.dataset.card === m.k) x.outerHTML = matchCard(m); });
  if (repaint) repaint();
  if (side != null) { const b = $(`[data-a=hit][data-k="${m.k}"][data-v="${side}"]`, page); if (b) b.focus(); }
}

const known = m => m && m.a != null && m.b != null;
const closed = () => solo(T) && D.done && (toast("Турнир завершён, исходы менять нельзя"), true);
function hit(k, side, jump) {
  // сразу после конца матча на том же месте появляется следующий: лишнее нажатие в него не попадёт
  if (performance.now() < hitLock) return;
  const m = D.find(k), goal = goalOf(T);
  if (!known(m) || closed()) return;
  if (m.done || !goal) return score(k, jump);
  const seq = (m.live || "") + side, n = tally(seq);
  buzz();
  if (n[side] >= goal) { hitLock = performance.now() + 450; return enter(m, n, jump ? "jump" : "tap", seq); }
  const back = snapshot();
  setLive(m, seq);
  toast(`${sideName(m, side)}: раунд, счёт ${n.join(":")}`, back);
}
function wipe(k) {
  const m = D.find(k);
  if (!m || !m.done && !m.live) return;
  if (m.done && solo(T)) return toast("В Mixer матч нельзя переиграть. Нажмите на него, чтобы изменить исход.");
  buzz();
  if (m.done) return commit(k, null, "tap");
  const back = snapshot();
  setLive(m, ""); toast("Счёт сброшен", back);
}

const winText = (m, v) => v[0] === v[1] ? "Счёт сохранён" : `${sideName(m, v[0] > v[1] ? 0 : 1)} ${Math.max(...v)}:${Math.min(...v)}`;
// Записывает законченный матч
function enter(m, v, how, seq, why) {
  if (!solo(T)) return commit(m.k, v, how);
  mixRun({ type: "score", k: m.k, s: m.s, g: m.g, i: m.i, v, rounds: seq || (Math.min(...v) ? "" : v[0] ? "00" : "11"), why, needWhy: !!m.done, first: !m.done },
    m.done ? "Исход изменён, баллы пересчитаны" : winText(m, v), how);
}
function commit(k, v, how) {
  const r = applyScore(T, k, v, D), go = () => {
    const had = D.groupsDone, was = D.done, at = sec + "/" + pg, m = D.find(k), back = snapshot();
    if (dlg.open) dlg.close();
    dropLive(k); setRes(r.res, r.D);
    if (how !== "tap") {
      if (D.groupsDone && !had && mode === "grid") { sec = D.playoffAt; pg = 0; }
      else if (how) follow(k);
    }
    redraw();
    if (at !== sec + "/" + pg && mode === "grid") { toNext(); slide(24); }
    toast(D.groupsDone && !had ? "Группы сыграны, плей-офф заполнен" : D.done && !was ? "Турнир завершён" : v ? winText(m, v) : "Счёт сброшен", back);
  };
  if (r.lost) ask("Изменить пары?", `Из-за правки сменятся участники следующих матчей. Будет сброшен счёт: ${r.lost} ${plural(r.lost, "матч", "матча", "матчей")}.`, "Изменить", go); else go();
}

// ---------- Окна счёта ----------
function score(k, jump) {
  const m = D.find(k);
  if (!known(m) || closed()) return;
  if (goalOf(T)) pickScore(m, jump ? "jump" : ""); else pointScore(m, jump ? "jump" : "");
}
const WHYS = ["Ошибка при вводе", "Решение организатора"];
// Готовый счёт одним нажатием: под каждой стороной её варианты победы. В сыгранном матче Mixer нужно обоснование.
function pickScore(m, how) {
  const goal = goalOf(T), fix = m.done && solo(T), lose = Array.from({ length: goal }, (_, i) => i);
  let v = m.done ? [m.sa, m.sb] : null;
  const half = i => `<div><b>${sideHtml(m, i)}</b>${lose.map(x => { const s = i ? x + ":" + goal : goal + ":" + x; return `<button data-d="${s}" aria-pressed="${!!v && v.join(":") === s}">${s}</button>`; }).join("")}</div>`;
  dialog(`<p class="lab">Матч ${m.n}, ${esc(m.label)}</p><div class="picks">${half(0)}${half(1)}</div>
    ${fix ? `<p class="note">Нажмите на верный счёт и укажите причину. Баллы, проходящие и Эло пересчитаются.</p>${mixWhy}<div class="seg whys">${WHYS.map(x => `<button type="button" data-d="why" data-v="${x}">${x}</button>`).join("")}</div>` + mixActs("Изменить исход") : `<div class="acts">${m.done ? '<button class="btn ghost" data-d="clear">Убрать счёт</button>' : ""}<button class="btn ghost" data-d="x">Отмена</button></div>`}`, (a, b) => {
    if (a === "clear") return commit(m.k, null, how);
    if (a === "why") { $("#why", dlg).value = b.dataset.v; $(".err", dlg).textContent = ""; return; }
    if (a !== "ok") {
      v = a.split(":").map(Number);
      if (!fix) return enter(m, v, how);
      return $$(".picks button", dlg).forEach(b => b.setAttribute("aria-pressed", b.dataset.d === a));
    }
    if (v[0] === m.sa && v[1] === m.sb) return mixErr("Исход тот же. Выберите другой или закройте окно.");
    enter(m, v, how, "", $("#why", dlg).value.trim());
  });
}
// Счёт очками: нажатиями или цифрами
function pointScore(m, how) {
  const v = m.done ? [m.sa, m.sb] : [0, 0];
  let typed = Math.max(...v) > 30;
  const half = i => typed ? `<div class="half"><label class="type"><b>${sideHtml(m, i)}</b><input type="number" inputmode="numeric" min="0" max="999" data-i="${i}"></label></div>`
    : `<div class="half"><button class="plus" data-d="+${i}" aria-label="${esc(sideName(m, i))}: добавить очко"><b>${sideHtml(m, i)}</b><output></output></button><button class="minus" data-d="-${i}" aria-label="${esc(sideName(m, i))}: убрать очко">−1</button></div>`;
  const paint = () => {
    $$(".half", dlg).forEach((h, i) => {
      const o = $("output", h);
      h.classList.toggle("win", v[i] > v[1 - i]);
      if (o) { o.textContent = v[i]; o.classList.toggle("two", v[i] > 9 && v[i] < 100); o.classList.toggle("long", v[i] > 99); }
    });
    $(".err", dlg).textContent = "";
  };
  const show = () => {
    dialog(`<p class="lab">Матч ${m.n}, ${esc(m.label)}</p><div class="field">${half(0)}${half(1)}</div>
      <p class="lab hint">${typed ? "Впишите счёт цифрами." : "Нажмите на команду, чтобы добавить очко."} <button class="fit" data-d="mode">${typed ? "Нажатиями" : "Цифрами"}</button></p><p class="err" role="alert"></p>
      <div class="acts">${m.done ? '<button class="btn ghost" data-d="clear">Убрать счёт</button>' : '<button class="btn ghost" data-d="x">Отмена</button>'}<button class="btn" data-d="ok">Сохранить</button></div>`, act, "duel");
    $$("input", dlg).forEach(i => { i.value = v[i.dataset.i]; i.onfocus = () => i.select(); i.oninput = () => { v[i.dataset.i] = i.value === "" ? NaN : Number(i.value); }; });
    paint();
  };
  const act = a => {
    if (a === "mode") { typed = !typed; v.forEach((x, i) => { if (!Number.isInteger(x) || x < 0) v[i] = 0; }); return show(); }
    if (a === "clear") return commit(m.k, null, how);
    if (a !== "ok") { const i = +a[1]; v[i] = Math.min(999, Math.max(0, v[i] + (a[0] === "+" ? 1 : -1))); return paint(); }
    if (v.some(x => !Number.isInteger(x) || x < 0 || x > 999)) $(".err", dlg).textContent = "Впишите целые числа от 0 до 999.";
    else if (v[0] === v[1] && !m.draw) $(".err", dlg).textContent = "Нужен победитель: счёт не может быть равным.";
    else commit(m.k, v, how);
  };
  show();
}
