"use strict";
const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const app = $("#app"), stage = $("#stage"), dlg = $("#dlg"), native = window.Bridge;
const ICON = {
  back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>', pip: '<rect x="3" y="5" width="18" height="14" rx="2"/><rect x="12" y="12" width="6" height="4" fill="currentColor"/>',
  save: '<path d="M12 4v11m-5-5l5 5 5-5M5 20h14"/>', more: '<path d="M12 5v.01M12 12v.01M12 19v.01" stroke-width="3.5"/>', help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.8M12 16.5v.01"/>',
  list: '<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 5H4v1a3 3 0 0 0 3 3M17 5h3v1a3 3 0 0 1-3 3M12 14v4M8 20h8"/>', setup: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  grid: '<path d="M3 5h6v5h6M3 15h6v-5M15 10h6"/>', games: '<path d="M4 6h16M4 12h16M4 18h10"/>', sum: '<path d="M4 20V12h5v8M9 20V5h6v15M15 20v-6h5v6M2 20h20"/>'
};
const ABOUT = { se: "Проиграл один раз и выбыл", de: "Выбывают после двух поражений", rr: "Каждый играет с каждым", sw: "Несколько туров с равными по силе, никто не выбывает", gp: "Сначала группы, затем лучшие играют на вылет", mx: "Игроки по 6 в группе, 3 на 3 в разных составах, трое лучших проходят" };
const art = f => `<svg viewBox="0 0 64 48" aria-hidden="true">${ART[f]}</svg>`;
const ico = (id, act, label, cls) => `<button class="ico ${cls || ""}" data-a="${act}" aria-label="${label}" title="${label}"><svg viewBox="0 0 24 24">${ICON[id]}</svg></button>`;
let db = { list: [], active: null }, view = "", T = null, D = null, page = null, mode = "grid", sec = 0, pg = 0, shown = 50, draft = null, prevActive = null, step = 0, fit = false, repaint = null, tab = "places";

try { db = JSON.parse((native ? native.load() : localStorage.getItem("mixer")) || "") || db; } catch (e) {}
const cache = new WeakMap(); // готовые расчёты турниров, обновляются в setRes
function derived(t) { if (!cache.has(t)) cache.set(t, derive(t)); return cache.get(t); }
// Все изменения счёта идут отсюда. ready: расчёт из applyScore, чтобы не считать второй раз.
function setRes(res, ready) {
  T.res = res; D = ready || derive(T);
  T.live = Object.fromEntries(Object.entries(T.live || {}).filter(([k]) => (D.find(k) || {}).live)); // начатые матчи, которых больше нет, убираем
  D.t.live = T.live; cache.set(T, D);
  store();
  if (sec >= D.sections.length) sec = 0;
  if (pg >= D.sections[sec].count) pg = 0;
}
function redraw() {
  const x = $(".scroll", page) ? $(".scroll", page).scrollLeft : 0;
  go(view); if ($(".scroll", page)) $(".scroll", page).scrollLeft = x;
}
const buzz = () => { if (native) native.buzz(); };
function store() {
  const s = JSON.stringify(db);
  let ok = true;
  if (native) ok = native.save(s); else try { localStorage.setItem("mixer", s); } catch (e) { ok = false; }
  if (!ok) toast("Не удалось сохранить данные. Проверьте свободное место.");
}
let toastTimer;
function toast(s, undo) {
  const t = $("#toast");
  t.innerHTML = `<span>${esc(s)}</span>${undo ? "<button>Отменить</button>" : ""}`;
  if (undo) $("button", t).onclick = () => { t.classList.remove("on"); undo(); };
  t.classList.add("on"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("on"), undo ? 8000 : 3200);
}
const AUTO_NAME = "KGZ Brawlers "; // названия для незаполненных строк списка
const teamsN = n => n + " " + plural(n, "команда", "команды", "команд");
const solo = t => t.format === "mx", sizeN = (t, n) => solo(t) ? n + " " + plural(n, "игрок", "игрока", "игроков") : teamsN(n);
// Название стороны матча: команда, а в Mixer трое игроков
const sideName = (m, i) => m.A ? mixNames(T, i ? m.B : m.A) : T.teams[i ? m.b : m.a];
const formatName = t => t.format === "gp" ? `Группы (${FORMATS[t.group.fmt]}) + плей-офф (${FORMATS[t.po]})` : FORMATS[t.format];

function dialog(html, on, cls) {
  dlg.className = cls || ""; dlg.innerHTML = html;
  // нажатие мимо окна закрывает его, только если и началось мимо уже открытого окна
  const outside = e => { const r = dlg.getBoundingClientRect(); return e.target === dlg && (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right); };
  let away = false;
  dlg.onpointerdown = e => { away = outside(e); };
  dlg.onclick = e => {
    if (e.target === dlg) { if (away && outside(e)) dlg.close(); return; }
    const b = e.target.closest("[data-d]"); if (!b) return;
    if (b.dataset.d === "x") dlg.close(); else on(b.dataset.d, b);
  };
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}
function ask(title, text, yes, fn) {
  dialog(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="acts"><button class="btn ghost" data-d="x">Отмена</button><button class="btn" data-d="y">${esc(yes)}</button></div>`, () => { dlg.close(); fn(); });
}

// ---------- Разделы ----------
const SECTIONS = [["list", "Турниры"], ["setup", "Настройки"], ["games", "Матчи"], ["sum", "Итоги"]];
const place = v => Math.max(0, SECTIONS.findIndex(x => x[0] === v));
$(".rail").innerHTML = '<i class="mark"></i>' + SECTIONS.map(([k, l]) => `<button data-a="go" data-v="${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg><span>${l}</span></button>`).join("");
$(".fabs").innerHTML = [["pip", "Плавающее окно", ""], ["save", "Скачать картинки", "main"]].map(([k, l, c]) => `<button class="fab ${c}" data-a="${k}" aria-label="${l}" title="${l}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg></button>`).join("");

// Рисует экран. Другой раздел въезжает снизу или сверху, шаг создания сбоку, тот же экран обновляется на месте.
function put(v, html, dx) {
  const same = v === view && !dx && page, old = page, dy = same || dx ? 0 : (place(v) - place(view) || (v === "new" ? 1 : -1)) > 0 ? 48 : -48;
  if (same) { const y = page.scrollTop; page.innerHTML = html; page.scrollTop = y; }
  else {
    page = document.createElement("div"); page.className = "page"; page.innerHTML = html;
    stage.append(page);
    $$(".page", stage).forEach(p => { if (p !== page && p !== old) p.remove(); });
    swapPage(old, page, dx || 0, dy);
  }
  view = v;
  $(".mark").style.transform = `translateY(${(place(v) - SECTIONS.length / 2) * 72 + 4}px)`;
  $$(".rail button").forEach((b, i) => { if (i === place(v)) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
  $("[data-a=pip]", $(".fabs")).hidden = v === "new";
  $("[data-a=save]", $(".fabs")).hidden = v === "new" || !T;
}
function go(v) {
  if (v !== view && draft && draft.edit) draft = null;
  if (draft && db.active === null && prevActive) { db.active = prevActive; store(); }
  if (!T && v !== "list") return put(v, head(SECTIONS[place(v)][1]) + `<div class="nocup"><h2>Турнир не выбран</h2><p>${db.list.length ? "Выберите его в списке, и здесь появятся его данные." : "Создайте первый турнир, и здесь появятся его данные."}</p><button class="btn" data-a="go" data-v="list">К турнирам</button></div>`);
  ({ list: home, setup, games, sum })[v]();
}
const head = (title, sub, right, back) => `<header class="top">${back ? ico("back", "back", "Назад", "back") : ""}<div><h1>${title}</h1>${sub ? `<small>${esc(sub)}</small>` : ""}</div>${right || ""}</header>`;
const champ = () => D.done && solo(T) ? mixPodium() : D.done ? `<div class="champ"><small>${D.champions.length > 1 ? "Поровну по всем показателям" : "Победитель турнира"}</small><b>${esc(D.champions.map(i => T.teams[i]).join(", "))}</b></div>` : "";

// ---------- Список турниров ----------
function home() {
  const card = t => {
    const d = derived(t), all = d.num, n = d.played();
    return [d.done, `<button class="cupcard" data-a="open" data-id="${esc(t.id)}" ${t === T ? 'aria-current="true"' : ""}><b>${esc(t.name)}</b><small>${esc(formatName(t))}, ${sizeN(t, t.teams.length)}</small>${d.done
      ? `<span class="cnt">${d.champions.length > 1 ? "Победители" : "Победитель"}: ${esc(d.champions.map(i => t.teams[i]).join(", "))}</span>`
      : `<i class="bar"><i style="width:${n / all * 100}%"></i></i><span class="cnt">${solo(t) ? d.now.name + ", сыграно" : "Сыграно"} ${n} из ${all}</span>`}</button>`];
  };
  const cards = db.list.map(card), part = (done, title) => { const l = cards.filter(c => c[0] === done); return l.length ? `<h2 class="sub">${title}</h2>${l.map(c => c[1]).join("")}` : ""; };
  const add = '<button class="btn wide" data-a="new">Создать турнир</button>';
  put("list", head("Турниры", "", '<button class="fit" data-a="backup">Копия</button>' + ico("help", "help", "Справка")) + (cards.length ? add + part(false, "Идут") + part(true, "Завершены")
    : `<div class="hello">${art("se")}<h2>Пока нет турниров</h2><p>Выберите формат и впишите участников. Сетка построится сама.</p></div>${add}`));
}

// ---------- Турнир ----------
function pick(id) {
  T = db.list.find(x => x.id === id) || null; D = T && derived(T); sec = pg = 0; shown = 50; fit = false;
  if (T) goNext();
}
function openCup(id) { pick(id); db.active = id; store(); mode = "grid"; games(); }
function goNext() {
  const m = D.next(1)[0], k = m ? m.k : D.playoffAt != null || T.format === "sw" ? lastKey(T) : null;
  if (solo(T) && !m) { sec = D.now.at; pg = 0; return; }
  [sec, pg] = (T.format === "rr" && !m ? null : k && locate(D, k)) || [0, 0];
}
// Прокручивает сетку к колонке ближайшего матча
function toNext() {
  const box = $(".scroll", page), m = current(), h = box && !fit && m && box.hits.find(h => h.k === m.k);
  if (h) box.scrollLeft = Math.max(0, h.x - 12);
}
function games() {
  put("games", head("Матчи", T.name) + champ() + `<div class="two">${[["grid", "Сетка"], ["log", "Список"]].map(([k, l]) => `<button data-a="mode" data-v="${k}" aria-pressed="${k === mode}">${l}</button>`).join("")}</div>
    ${mode === "grid" ? `<div id="next">${nextCard()}</div>` : ""}<div id="body"></div>`);
  if (mode === "grid") { grid(); toNext(); } else log();
}
function slide(dx) { if (!matchMedia("(prefers-reduced-motion: reduce)").matches) $("#body").animate([{ opacity: 0, transform: `translateX(${dx}px)` }, { opacity: 1, transform: "none" }], { duration: 220, easing: "ease-out" }); }
const cap = s => s[0].toUpperCase() + s.slice(1);
function grid() {
  const S = D.sections[sec], all = D.sections, stages = [...new Set(all.map(s => s.stage))], mine = all.map((s, i) => [s, i]).filter(x => x[0].stage === S.stage);
  const chip = (act, v, on, label) => `<button data-a="${act}" data-v="${v}" aria-pressed="${on}">${esc(cap(label))}</button>`;
  repaint = null;
  $("#body").innerHTML = `${stages.length > 1 ? `<div class="chips">${stages.map((x, i) => chip("stage", i, x === S.stage, x)).join("")}</div>` : ""}
    ${mine.length < 2 ? "" : mine.length > 14 ? `<select id="sec" aria-label="Тур" style="margin-top:12px">${mine.map(([s, i]) => `<option value="${i}" ${i === sec ? "selected" : ""}>${esc(cap(s.short))}</option>`).join("")}</select>`
      : `<div class="chips">${mine.map(([s, i]) => chip("sec", i, i === sec, s.short)).join("")}</div>`}
    ${S.count > 1 ? `<div class="pager">${ico("back", "prev", "Предыдущая часть")}<span>Часть ${pg + 1} из ${S.count}</span>${ico("next", "next", "Следующая часть")}</div>` : ""}
    ${S.kind === "stage" ? '<div id="mix"></div>' : `<div class="scroll"><canvas id="cv" role="img" aria-label="${esc(S.title)}. Список матчей есть на виде «Список»."></canvas></div>
    <div class="under"><p class="note">${S.kind === "table" ? "Счёт вносится в турах." : S.kind === "mix" ? "Нажмите на состав, когда он выиграет раунд. Удержание сбрасывает начатый матч. Нажмите на игрока, чтобы увидеть его баллы." : goalOf(T) ? "Нажмите на команду, когда она выиграет раунд. Удержание сбрасывает матч. Нажатие на сыгранный матч исправляет счёт." : "Нажмите на матч, чтобы внести счёт. Удержание сбрасывает."}</p><button class="fit" data-a="fit" hidden></button></div>${S.kind === "mix" ? '<div id="mix"></div>' : ""}`}`;
  if (S.count > 1) { $("[data-a=prev]", page).disabled = !pg; $("[data-a=next]", page).disabled = pg === S.count - 1; }
  $$(".chips", page).forEach(c => { const b = $("[aria-pressed=true]", c); if (b) c.scrollLeft = b.offsetLeft - (c.clientWidth - b.offsetWidth) / 2; });
  if (S.kind === "stage") { mixStage(S.info); return; }
  if (S.kind === "mix") mixPanel(S.info, S.state.g);
  const cv = $("#cv"), box = $(".scroll", page), room = box.clientWidth, build = () => layoutPage(S.page(pg), T, D, "screen", (current() || {}).k, room), L = build();
  const c = sizeCanvas(cv, L.w, L.h, Math.max(2, devicePixelRatio || 1)), k = fit && L.w > room ? room / L.w : 1;
  cv.style.width = L.w * k + "px"; cv.style.height = L.h * k + "px";
  L.paint(c); box.hits = L.hits;
  repaint = () => { c.clearRect(0, 0, L.w, L.h); build().paint(c); };
  const fb = $("[data-a=fit]", page); fb.hidden = L.w <= room; fb.textContent = fit ? "Крупнее" : "Вся сетка";
  const at = (x, y) => { x /= k; y /= k; const h = L.hits.find(h => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h); return h && { k: h.k, p: h.p, side: (h.split ? x > h.x + h.w / 2 : y > h.y + h.h / 2) ? 1 : 0 }; };
  bindTaps(cv, {
    tap(x, y) { const h = at(x, y); if (h && h.p != null) mixLedger(S.info.s, S.state.g, h.p); else if (h) hit(h.k, h.side); },
    hold(x, y) { const h = at(x, y); if (h && h.k) wipe(h.k); }
  });
}
function log() {
  const next = D.next(shown + 1).sort((a, b) => !!b.live - !!a.live), done = Object.keys(T.res).sort((a, b) => T.res[b][4] - T.res[a][4]);
  const row = m => {
    const flip = m.w != null && m.w === m.b, A = esc(sideName(m, flip ? 1 : 0)), B = esc(sideName(m, flip ? 0 : 1));
    const two = m.w == null ? `<b>${A}</b><b>${B}</b><em>Ничья</em>` : `<b>${A}</b><em>${B}</em>`;
    return `<button class="game" data-a="score" data-k="${m.k}"><span>${two}<small>Матч ${m.n}, ${esc(m.label)}${m.edited ? ", изменён организатором" : ""}</small></span><strong>${flip ? m.sb + ":" + m.sa : m.sa + ":" + m.sb}</strong></button>`;
  };
  $("#body").innerHTML = (next.length ? `<h2 class="sub">Можно играть</h2>${next.slice(0, shown).map(m => matchCard(m)).join("")}` : "") +
    (done.length ? `<h2 class="sub">Сыграно: ${done.length}</h2>${done.slice(0, shown).map(k => row(D.find(k))).join("")}` : "") +
    (next.length > shown || done.length > shown ? '<button class="btn ghost wide" data-a="moregames">Показать ещё</button>' : "");
}
function sum() {
  if (tab === "elo") return put("sum", head("Итоги", T.name) + champ() + sumTabs() + eloScreen());
  const st = D.stats(), place = new Map(D.places.map(p => [p.t, p]));
  const rows = st.slice().sort((x, y) => {
    const a = place.get(x.t), b = place.get(y.t);
    return (a ? a.from : 1e4) - (b ? b.from : 1e4) || y.w - x.w || (y.f - y.g) - (x.f - x.g) || x.t - y.t;
  });
  const pl = p => !p ? "" : p.from === p.to ? p.from : p.from + "–" + p.to;
  put("sum", head("Итоги", T.name) + champ() + sumTabs() + `${D.done ? "" : '<p class="note">Турнир ещё идёт, цифры промежуточные.</p>'}
    <div class="sheet"><table class="tb"><thead><tr><th>№</th><th>${solo(T) ? "Игрок" : "Команда"}</th><th>И</th><th>В–${T.draws ? "Н–" : ""}П</th><th>Счёт</th><th>%</th></tr></thead><tbody>
    ${rows.map(r => `<tr><td>${pl(place.get(r.t))}</td><td>${esc(T.teams[r.t])}</td><td>${r.p}</td><td>${r.w}–${T.draws ? r.d + "–" : ""}${r.l}</td><td>${r.f}:${r.g}</td><td>${r.p ? pct(r.w, r.p) + "%" : "–"}</td></tr>`).join("")}</tbody></table></div>`);
}
const sumTabs = () => `<div class="two">${[["places", "Места"], ["elo", "Рейтинг Эло"]].map(([k, l]) => `<button data-a="tab" data-v="${k}" aria-pressed="${k === tab}">${l}</button>`).join("")}</div>`;

function help() { dialog(`<h2>Справка</h2>${HELP}<div class="acts"><button class="btn" data-d="x">Закрыть</button></div>`, () => {}); }
function backup() {
  dialog(`<h2>Резервная копия</h2><p>Турниры хранятся только в этом браузере.</p><button class="item" data-d="save"><span><b>Сохранить в файл</b><small>Турниров: ${db.list.length}</small></span></button><button class="item" data-d="load"><span><b>Загрузить из файла</b><small>Турниры добавятся к списку</small></span></button><div class="acts"><button class="btn ghost" data-d="x">Закрыть</button></div>`, a => {
    dlg.close();
    if (a === "save") return backupSave(db);
    backupLoad((list, skipped) => {
      const ids = new Set(list.map(t => t.id));
      db.list = list.concat(db.list.filter(t => !ids.has(t.id))); pick(db.active); store(); home(); toast(`Загружено турниров: ${list.length}` + (skipped ? `, пропущено повреждённых: ${skipped}` : ""));
    }, toast);
  });
}
function pip() {
  floatToggle().then(r => { if (r === "blocked") toast("Браузер не дал открыть окно. Разрешите всплывающие окна для этой страницы."); });
}

// ---------- Нажатия ----------
document.body.addEventListener("click", e => {
  const b = e.target.closest("[data-a]"); if (!b || dlg.contains(b) || b.closest("[inert]")) return;
  const a = b.dataset.a, v = b.dataset.v;
  if (a === "set") {
    const k = b.dataset.k, val = isNaN(v) ? v : Number(v);
    if (k.startsWith("g.")) draft.g[k.slice(2)] = val; else draft[k] = val;
    if (k === "g.size") draft.g.rounds = 0;
    return form();
  }
  if (a === "format") return pickFormat(v);
  if (a === "goal") return setGoal(Number(v));
  if (a === "hit") return hit(b.dataset.k, Number(v), !!b.closest("[data-jump]"));
  if (a === "wipe") return wipe(b.dataset.k);
  if (a === "stage") {
    const S = D.sections[sec], st = [...new Set(D.sections.map(s => s.stage))][v], same = D.sections.findIndex(s => s.stage === st && s.short === S.short);
    sec = same < 0 ? D.sections.findIndex(s => s.stage === st) : same; pg = 0; games(); return slide(24);
  }
  if (a === "sec") { const d = Number(v) > sec ? 24 : -24; sec = Number(v); pg = 0; games(); return slide(d); }
  if (a === "fit") { fit = !fit; grid(); return toNext(); }
  if (a === "go") return go(v);
  if (a === "tab") { tab = v; return sum(); }
  if (a === "elo") return eloHistory(b.dataset.t);
  if (a === "mix") return mixDo(v, b);
  if (a === "mode") { mode = v; shown = 50; games(); return slide(v === "log" ? 24 : -24); }
  if (a === "prev" || a === "next") { pg += a === "next" ? 1 : -1; grid(); toNext(); return slide(a === "next" ? 24 : -24); }
  ({ backup, new: startNew, create, open: () => openCup(b.dataset.id), back: goBack, help, pip, save: saveMenu, reform, names, del, score: () => score(b.dataset.k, !!b.closest("[data-jump]")), toteams: toTeams, moregames: () => { shown += 100; log(); } })[a]();
});
app.addEventListener("input", e => {
  const x = e.target;
  if (x.id === "orgn") draft.org = x.value;
  if (x.id === "nm") draft.name = x.value;
  if (x.id === "tm") { draft.teams = x.value; counts(); }
  if (x.id === "cn") { draft.n = Number(x.value); counts(); }
  if (x.dataset.c) { if (view === "new") draft[x.dataset.c] = x.checked; else setRule(x.dataset.c, x.checked, x); }
});
app.addEventListener("change", e => {
  if (e.target.id === "org") { T.mx.org = e.target.value.trim() || "Организатор"; e.target.value = T.mx.org; store(); toast("Имя сохранено"); }
  if (e.target.id === "tn") { T.name = e.target.value.trim() || T.name; e.target.value = T.name; store(); $("small", page).textContent = T.name; toast("Название сохранено"); }
  if (e.target.id === "sec") { sec = Number(e.target.value); pg = 0; grid(); slide(24); }
});
function goBack() {
  if (dlg.open) { dlg.close(); return true; }
  if (view === "new" && step) { step--; form(-48); return true; }
  if (view === "new") { go(draft && draft.edit ? "setup" : "list"); return true; }
  if (view === "list") return false;
  go("list"); return true;
}
function applyTheme() {
  const dark = native ? native.dark() : matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.dataset.theme = dark ? "dark" : "light"; setInk(dark);
  if (view === "games" && mode === "grid" && T) grid();
}
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);
let wide = innerWidth;
addEventListener("resize", () => { if (innerWidth !== wide) { wide = innerWidth; if (view === "games" && mode === "grid" && T) grid(); } });
applyTheme(); pick(db.active); home();
