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
const icon = id => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[id]}</svg>`;
const ico = (id, act, label, cls = "ico") => `<button class="${cls}" data-a="${act}" aria-label="${label}" title="${label}">${icon(id)}</button>`;
// Переключатель: list = [[значение, подпись]], attr = имя действия
const pair = (list, cur, attr) => `<div class="two">${list.map(([k, l]) => `<button ${attr} data-v="${k}" aria-pressed="${k === cur}">${l}</button>`).join("")}</div>`;
const item = (attrs, title, sub, right) => `<button class="item" ${attrs}><span><b>${title}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</span>${right ? `<em>${right}</em>` : ""}</button>`;
let db = { list: [], active: null }, T = null, D = null; // все турниры, открытый турнир и его расчёт
let page = null, view = "", tab = "places"; // что на экране
let draft = null, prevActive = null, step = 0; // создание турнира

try { db = JSON.parse((native ? native.load() : localStorage.getItem("mixer")) || "") || db; } catch (e) {}
const cache = new WeakMap(); // готовые расчёты турниров, обновляются в setRes
function derived(t) { if (!cache.has(t)) cache.set(t, derive(t)); return cache.get(t); }
// Все изменения счёта идут отсюда. ready: расчёт из applyScore, чтобы не считать второй раз.
function setRes(res, ready) {
  T.res = res; D = ready || derive(T);
  T.live = Object.fromEntries(Object.entries(T.live || {}).filter(([k]) => (D.find(k) || {}).live)); // начатые матчи, которых больше нет, убираем
  D.t.live = T.live; cache.set(T, D);
  store();
}
const redraw = () => go(view);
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
const solo = t => t.format === "mx", unit = t => solo(t) ? "Игрок" : "Команда", sizeN = (t, n) => solo(t) ? n + " " + plural(n, "игрок", "игрока", "игроков") : teamsN(n);
const sideName = (m, i) => sideOf(T, m, i);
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
const info = html => dialog(html + '<div class="acts"><button class="btn" data-d="x">Закрыть</button></div>');
function ask(title, text, yes, fn) {
  dialog(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="acts"><button class="btn ghost" data-d="x">Отмена</button><button class="btn" data-d="y">${esc(yes)}</button></div>`, () => { dlg.close(); fn(); });
}

// ---------- Разделы ----------
const SECTIONS = [["list", "Турниры"], ["setup", "Настройки"], ["games", "Матчи"], ["sum", "Итоги"]];
const place = v => Math.max(0, SECTIONS.findIndex(x => x[0] === v));
$(".rail").innerHTML = '<i class="mark"></i>' + SECTIONS.map(([k, l]) => `<button data-a="go" data-v="${k}">${icon(k)}<span>${l}</span></button>`).join("");
$(".fabs").innerHTML = ico("pip", "pip", "Плавающее окно", "fab") + ico("save", "save", "Скачать картинки", "fab main");

// Рисует экран. Другой раздел въезжает снизу или сверху, шаг создания сбоку, тот же экран обновляется на месте.
function put(v, html, dx = 0) {
  const same = v === view && !dx && page, old = page, dy = same || dx ? 0 : (place(v) - place(view) || (v === "new" ? 1 : -1)) > 0 ? 48 : -48;
  if (same) { const y = page.scrollTop; page.innerHTML = html; page.scrollTop = y; }
  else {
    page = document.createElement("div"); page.className = "page"; page.dataset.v = v; page.innerHTML = html;
    stage.append(page);
    $$(".page").forEach(p => { if (p !== page && p !== old) p.remove(); });
    swapPage(old, page, dx, dy);
  }
  view = v;
  $(".mark").style.transform = `translateY(${(place(v) - SECTIONS.length / 2) * 72 + 4}px)`;
  $$(".rail button").forEach((b, i) => { b.ariaCurrent = i === place(v) ? "page" : null; });
  $(".fab").hidden = v === "new" || v === "games"; $(".fab.main").hidden = $(".fab").hidden || !T;
}
function go(v) {
  if (v !== view && draft && draft.edit) draft = null;
  if (draft && db.active === null && prevActive) { db.active = prevActive; store(); }
  if (!T && v !== "list") return put(v, head(SECTIONS[place(v)][1]) + `<div class="nocup"><h2>Турнир не выбран</h2><p>${db.list.length ? "Выберите его в списке, и здесь появятся его данные." : "Создайте первый турнир, и здесь появятся его данные."}</p><button class="btn" data-a="go" data-v="list">К турнирам</button></div>`);
  ({ list: home, setup, games, sum })[v]();
}
const head = (title, sub, right, back) => `<header class="top">${back ? ico("back", "back", "Назад", "ico back") : ""}<div><h1>${title}</h1>${sub ? `<small>${esc(sub)}</small>` : ""}</div>${right || ""}</header>`;
const champ = () => !D.done ? "" : solo(T) ? mixPodium() : `<div class="champ"><small>${D.champions.length > 1 ? "Поровну по всем показателям" : "Победитель турнира"}</small><b>${esc(D.champions.map(i => T.teams[i]).join(", "))}</b></div>`;

// ---------- Список турниров ----------
function home() {
  const card = t => {
    const d = derived(t), all = d.num, n = d.played();
    return [d.done, `<button class="cupcard" data-a="open" data-id="${esc(t.id)}" ${t === T ? 'aria-current="true"' : ""}><b>${esc(t.name)}</b><small>${esc(formatName(t))}, ${sizeN(t, t.teams.length)}</small>${d.done
      ? `<span class="cnt">${esc(winners(t, d))}</span>`
      : `<i class="bar"><i style="width:${n / all * 100}%"></i></i><span class="cnt">${solo(t) ? d.now.name + ", сыграно" : "Сыграно"} ${n} из ${all}</span>`}</button>`];
  };
  const cards = db.list.map(card), part = (done, title) => { const l = cards.filter(c => c[0] === done); return l.length ? `<h2 class="sub">${title}</h2>${l.map(c => c[1]).join("")}` : ""; };
  const add = '<button class="btn wide" data-a="new">Создать турнир</button>';
  put("list", head("Турниры", "", '<button class="fit" data-a="backup">Копия</button>' + ico("help", "help", "Справка")) + (cards.length ? add + part(false, "Идут") + part(true, "Завершены")
    : `<div class="hello">${art("se")}<h2>Пока нет турниров</h2><p>Выберите формат и впишите участников. Сетка построится сама.</p></div>${add}`));
}

// ---------- Турнир ----------
function pick(id) {
  T = db.list.find(x => x.id === id) || null; D = T && derived(T); F = null;
}
function openCup(id) { pick(id); db.active = id; store(); games(); }
function sum() {
  const top = head("Итоги", T.name) + champ() + pair([["places", "Места"], ["elo", "Рейтинг Эло"]], tab, 'data-a="tab"');
  if (tab === "elo") return put("sum", top + eloScreen());
  const place = new Map(D.places.map(p => [p.t, p]));
  const rows = D.stats().sort((x, y) => {
    const a = place.get(x.t), b = place.get(y.t);
    return (a ? a.from : 1e4) - (b ? b.from : 1e4) || y.w - x.w || (y.f - y.g) - (x.f - x.g) || x.t - y.t;
  });
  const pl = p => !p ? "" : p.from === p.to ? p.from : p.from + "–" + p.to;
  put("sum", top + `${D.done ? "" : '<p class="note">Турнир ещё идёт, цифры промежуточные.</p>'}
    <div class="sheet"><table class="tb"><thead><tr><th>№</th><th>${unit(T)}</th><th>И</th><th>В–${T.draws ? "Н–" : ""}П</th><th>Счёт</th><th>%</th></tr></thead><tbody>
    ${rows.map(r => `<tr><td>${pl(place.get(r.t))}</td><td>${esc(T.teams[r.t])}</td><td>${r.p}</td><td>${r.w}–${T.draws ? r.d + "–" : ""}${r.l}</td><td>${r.f}:${r.g}</td><td>${r.p ? pct(r.w, r.p) + "%" : "–"}</td></tr>`).join("")}</tbody></table></div>`);
}
const help = () => info(`<h2>Справка</h2>${HELP}`);
function backup() {
  dialog(`<h2>Резервная копия</h2><p>Турниры хранятся только в этом ${native ? "приложении" : "браузере"}.</p>${item('data-d="save"', "Сохранить в файл", "Турниров: " + db.list.length)}${item('data-d="load"', "Загрузить из файла", "Турниры добавятся к списку")}<div class="acts"><button class="btn ghost" data-d="x">Закрыть</button></div>`, a => {
    dlg.close();
    if (a === "save") return backupSave(db);
    backupLoad((list, skipped) => {
      const ids = new Set(list.map(t => t.id));
      db.list = list.concat(db.list.filter(t => !ids.has(t.id))); pick(db.active); store(); home(); toast(`Загружено турниров: ${list.length}` + (skipped ? `, пропущено повреждённых: ${skipped}` : ""));
    }, toast);
  });
}
function pip() {
  floatToggle().then(ok => { if (!ok) toast(native ? "На этом устройстве нет режима «картинка в картинке»." : "Браузер не дал открыть окно. Разрешите всплывающие окна для этой страницы."); });
}

// ---------- Нажатия ----------
// data-a: имя действия, data-v: его значение
const ACTIONS = {
  backup, create, help, pip, reform, names, del, back: goBack, new: startNew, save: saveMenu, toteams: toTeams, format: pickFormat, mix: mixDo,
  go(v) { if (v === "games" && view === v && T) toNext(true); else go(v); }, round: v => toRound(+v), player: (v, b) => mixLedger(+b.dataset.s, +b.dataset.g, +v),
  open: (v, b) => openCup(b.dataset.id),
  hit: (v, b) => hit(b.dataset.k, +v),
  goal: v => setGoal(+v), elo: (v, b) => eloHistory(b.dataset.t), tab: v => { tab = v; sum(); },
  set(v, b) {
    const k = b.dataset.k, val = isNaN(v) ? v : +v;
    if (k.startsWith("g.")) draft.g[k.slice(2)] = val; else draft[k] = val;
    if (k === "g.size") draft.g.rounds = 0;
    form();
  }
};
document.body.addEventListener("click", e => {
  const b = e.target.closest("[data-a]");
  if (b && !dlg.contains(b) && !b.closest("[inert]")) ACTIONS[b.dataset.a](b.dataset.v, b);
});
// Поля: что записать, пока пишут (TYPED) и когда закончили (SAVED)
const TYPED = { orgn: v => { draft.org = v; }, nm: v => { draft.name = v; }, tm: v => { draft.teams = v; counts(); }, cn: v => { draft.n = +v; counts(); } };
const SAVED = {
  org: x => { x.value = T.mx.org = x.value.trim() || "Организатор"; store(); toast("Имя сохранено"); },
  tn: x => { x.value = T.name = x.value.trim() || T.name; store(); $("small", page).textContent = T.name; toast("Название сохранено"); }
};
app.addEventListener("input", ({ target: x }) => {
  if (TYPED[x.id]) TYPED[x.id](x.value);
  if (x.dataset.c) { if (view === "new") draft[x.dataset.c] = x.checked; else setRule(x.dataset.c, x.checked, x); }
});
app.addEventListener("change", ({ target: x }) => { if (SAVED[x.id]) SAVED[x.id](x); });
function goBack() {
  if (dlg.open) dlg.close();
  else if (view === "new" && step) { step--; form(-48); }
  else if (view === "new") go(draft && draft.edit ? "setup" : "list");
  else if (view === "list") return false;
  else go("list");
  return true;
}
const darkMode = matchMedia("(prefers-color-scheme: dark)");
function applyTheme() {
  const dark = native ? native.dark() : darkMode.matches;
  document.documentElement.dataset.theme = dark ? "dark" : "light"; setInk(dark);
}
darkMode.addEventListener("change", applyTheme);
let wide = innerWidth;
addEventListener("resize", () => { if (innerWidth !== wide) { wide = innerWidth; if (view === "games" && T) games(); } });
bindHold(stage, k => score(k));
applyTheme(); pick(db.active); home();
