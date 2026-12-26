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
let db = { list: [], active: null }, view = "", T = null, D = null, page = null, mode = "grid", sec = 0, pg = 0, shown = 50, draft = null, prevActive = null, step = 0, fit = false;

try { db = JSON.parse((native ? native.load() : localStorage.getItem("mixer")) || "") || db; } catch (e) {}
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
  t.classList.add("on"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("on"), undo ? 6000 : 3200);
}
const AUTO_NAME = "KGZ Brawlers "; // названия для незаполненных строк списка
const teamsN = n => n + " " + plural(n, "команда", "команды", "команд");
const solo = t => t.format === "mx", sizeN = (t, n) => solo(t) ? n + " " + plural(n, "игрок", "игрока", "игроков") : teamsN(n);
// Название стороны матча: команда, а в Mixer трое игроков
const sideName = (m, i) => m.A ? mixNames(T, i ? m.B : m.A) : T.teams[i ? m.b : m.a];
const formatName = t => t.format === "gp" ? `Группы (${FORMATS[t.group.fmt]}) + плей-офф (${FORMATS[t.po]})` : FORMATS[t.format];

function dialog(html, on, cls) {
  dlg.className = cls || ""; dlg.innerHTML = html;
  dlg.onclick = e => {
    if (e.target === dlg) { const r = dlg.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) dlg.close(); return; }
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
    const d = t === T ? D : derive(t), all = d.num, n = d.played();
    return [d.done, `<button class="cupcard" data-a="open" data-id="${t.id}" ${t === T ? 'aria-current="true"' : ""}><b>${esc(t.name)}</b><small>${esc(formatName(t))}, ${sizeN(t, t.teams.length)}</small>${d.done
      ? `<span class="cnt">${d.champions.length > 1 ? "Победители" : "Победитель"}: ${esc(d.champions.map(i => t.teams[i]).join(", "))}</span>`
      : `<i class="bar"><i style="width:${n / all * 100}%"></i></i><span class="cnt">${solo(t) ? d.now.name + ", сыграно" : "Сыграно"} ${n} из ${all}</span>`}</button>`];
  };
  const cards = db.list.map(card), part = (done, title) => { const l = cards.filter(c => c[0] === done); return l.length ? `<h2 class="sub">${title}</h2>${l.map(c => c[1]).join("")}` : ""; };
  const add = '<button class="btn wide" data-a="new">Создать турнир</button>';
  put("list", head("Турниры", "", '<button class="fit" data-a="backup">Копия</button>' + ico("help", "help", "Справка")) + (cards.length ? add + part(false, "Идут") + part(true, "Завершены")
    : `<div class="hello">${art("mx")}<h2>Пока нет турниров</h2><p>Впишите игроков. Группы и составы на матчи соберутся сами.</p></div>${add}`));
}

// ---------- Настройки турнира ----------
function setup() {
  const out = T.format === "gp" ? T.po : T.format, rules = [];
  if (out === "se") rules.push(check("third", T.third, "Матч за третье место"));
  if (out === "de") rules.push(check("reset", T.reset, "Повторный гранд-финал, если победит команда из нижней сетки"));
  if (solo(T)) rules.push(`<p>Имя организатора попадает в журнал действий.</p><input id="org" type="text" maxlength="40" value="${esc(T.mx.org)}" aria-label="Имя организатора">`);
  else if (T.format !== "se" && T.format !== "de") rules.push(check("draws", T.draws, T.format === "gp" ? "В группах возможны ничьи" : "Возможны ничьи"));
  put("setup", head("Настройки", T.name) + `
    <section class="set"><h2><label for="tn">Название</label></h2><input id="tn" type="text" maxlength="60" value="${esc(T.name)}"></section>
    <section class="set"><h2>Формат</h2><p>${esc(formatName(T))}, ${sizeN(T, T.teams.length)}</p><button class="btn ghost wide" data-a="reform">Изменить</button></section>
    <section class="set"><h2>${solo(T) ? "Организатор" : "Правила"}</h2>${rules.join("")}</section>
    <section class="set"><h2><label for="nt">${solo(T) ? "Игроки" : "Команды"}</label></h2><p>Меняйте названия, но не порядок строк: счета привязаны к строкам.</p><textarea id="nt">${esc(T.teams.join("\n"))}</textarea><p class="err" id="nerr" role="alert"></p><button class="btn wide" data-a="names">Сохранить названия</button></section>
    <section class="set"><button class="btn bad wide" data-a="del">Удалить турнир</button></section>`);
}
function setRule(key, on, box) {
  const t = Object.assign({}, T, { [key]: on }), d = derive(t);
  if (key === "draws" && !on && Object.keys(T.res).some(k => /_r\d/.test(k) && T.res[k][2] === T.res[k][3])) { box.checked = true; return toast("В турнире уже есть ничьи. Сначала исправьте их счёт."); }
  const lost = Object.keys(T.res).filter(k => !d.isValid(k)), go = () => { lost.forEach(k => delete T.res[k]); T[key] = on; setRes(T.res); toast("Правила сохранены"); };
  if (!lost.length) return go();
  box.checked = !on;
  ask("Изменить правила?", `Будет сброшен счёт: ${lost.length} ${plural(lost.length, "матч", "матча", "матчей")}.`, "Изменить", () => { box.checked = on; go(); });
}
function names() {
  const l = lines($("#nt").value), e = l.length !== T.teams.length ? `Строк ${l.length}, а ${solo(T) ? "игроков" : "команд"} ${T.teams.length}.` : badNames(l);
  $("#nerr").textContent = e;
  if (!e) { T.teams = l; setRes(T.res); toast("Названия сохранены"); }
}
function reform() {
  const g = T.group || { fmt: "rr", size: 4, adv: 2, rounds: 3 }, n = T.teams.length;
  draft = { edit: T.id, name: T.name, format: T.format, n: SIZES.includes(n) ? n : 8, rrn: n, third: T.third, reset: T.reset, draws: T.draws, rounds: T.rounds, g: Object.assign({}, g), po: T.po, org: T.mx ? T.mx.org : "", draw: "list", teams: T.teams.join("\n") };
  step = 1; form(48);
}
function del() {
  ask("Удалить турнир?", `«${T.name}» и все его счета удалятся без возможности вернуть.`, "Удалить", () => { db.list = db.list.filter(x => x !== T); T = D = null; db.active = null; store(); home(); });
}

// ---------- Создание ----------
function startNew() {
  prevActive = db.active; db.active = null; store();
  if (!draft || draft.edit) {
    draft = { name: "", format: "mx", n: 8, rrn: 6, third: false, reset: true, draws: false, rounds: 3, g: { fmt: "rr", size: 4, adv: 2, rounds: 3 }, po: "se", org: "", draw: "list", teams: "" };
    step = 1;
  }
  form(48);
}
const seg = (key, opts, cur) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button type="button" data-a="set" data-k="${key}" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${l}</button>`).join("")}</div>`;
const check = (key, on, label) => `<label class="check"><input type="checkbox" data-c="${key}" ${on ? "checked" : ""}>${label}</label>`;
const groupSizes = n => [4, 8, 16, 32, 64].filter(s => s <= n / 2);
const advOptions = (n, s) => [1, 2, 4, 8].filter(a => a < s && a * n / s >= 4);
const roundOptions = n => { const lo = Math.min(3, n - 1, Math.max(2, n / 2)), out = []; for (let r = lo; r <= swissMax(n); r++) out.push([r, r]); return out; };
const need = () => draft.format === "rr" || draft.format === "mx" ? draft.rrn : draft.n;
const lines = s => s.split("\n").map(x => x.trim()).filter(Boolean);

function fixDraft() {
  const d = draft, fit = (v, list) => list.includes(v) ? v : list.includes(2) ? 2 : list[0];
  if (!groupSizes(d.n).includes(d.g.size)) d.g.size = 4;
  d.g.adv = fit(d.g.adv, advOptions(d.n, d.g.size));
  const r = roundOptions(d.n).map(x => x[0]), gr = roundOptions(d.g.size).map(x => x[0]);
  if (!r.includes(d.rounds)) d.rounds = Math.min(Math.log2(d.n), r[r.length - 1]);
  if (!gr.includes(d.g.rounds)) d.g.rounds = Math.max(gr[0], Math.min(Math.log2(d.g.size), gr[gr.length - 1]));
}
function form(dx) {
  fixDraft();
  put("new", head(draft.edit ? "Изменение" : "Новый турнир", draft.edit ? T.name : "", "", true) + `
    <ol class="steps">${["Настройки", "Игроки"].map((x, i) => `<li class="${i + 1 < step ? "ok" : i + 1 === step ? "now" : ""}" ${i + 1 === step ? 'aria-current="step"' : ""}>${x}</li>`).join("")}</ol>${[stepFormat, stepSetup, stepTeams][step]()}`, dx);
  counts();
}
function stepFormat() {
  return Object.keys(FORMATS).map(f => `<button class="fmt" data-a="format" data-v="${f}" aria-pressed="${f === draft.format}">${art(f)}<span><b>${FORMATS[f]}</b><small>${ABOUT[f]}</small></span></button>`).join("");
}
function stepSetup() {
  const d = draft, f = d.format;
  let o = `<label class="f" for="nm">Название</label><input id="nm" type="text" maxlength="60" value="${esc(d.name)}" placeholder="Например, Зимний кубок">`;
  if (f === "mx") o += `<label class="f" for="rrn">Число игроков, 6 или от 9 до 999</label><input id="rrn" type="number" inputmode="numeric" min="6" max="999" value="${d.rrn || ""}"><p class="note" id="rrinfo"></p><label class="f" for="orgn">Имя организатора</label><input id="orgn" type="text" maxlength="40" value="${esc(d.org)}" placeholder="Организатор"><p class="note">Попадёт в журнал ручных действий.</p>`;
  else if (f === "rr") o += `<label class="f" for="rrn">Число команд, от 2 до 999</label><input id="rrn" type="number" inputmode="numeric" min="2" max="999" value="${d.rrn || ""}"><p class="note" id="rrinfo"></p>`;
  else o += `<label class="f">Число команд</label>${seg("n", SIZES.map(x => [x, x]), d.n)}`;
  if (f === "sw") o += `<label class="f">Туров</label>${seg("rounds", roundOptions(d.n), d.rounds)}`;
  if (f === "gp") {
    const G = d.n / d.g.size;
    o += `<label class="f">Формат групп</label>${seg("g.fmt", [["rr", "Round Robin"], ["sw", "Swiss"]], d.g.fmt)}
      <label class="f">Команд в группе</label>${seg("g.size", groupSizes(d.n).map(x => [x, x]), d.g.size)}
      ${d.g.fmt === "sw" ? `<label class="f">Туров в группе</label>${seg("g.rounds", roundOptions(d.g.size), d.g.rounds)}` : ""}
      <label class="f">Из группы выходят</label>${seg("g.adv", advOptions(d.n, d.g.size).map(x => [x, x]), d.g.adv)}
      <p class="note">${G} ${plural(G, "группа", "группы", "групп")} по ${d.g.size}, в плей-офф ${teamsN(d.g.adv * G)}.</p>
      <label class="f">Формат плей-офф</label>${seg("po", [["se", "Single Elimination"], ["de", "Double Elimination"]], d.po)}`;
  }
  const out = f === "gp" ? d.po : f;
  if (out === "se") o += check("third", d.third, "Добавить матч за третье место");
  if (out === "de") o += check("reset", d.reset, "Повторный гранд-финал, если победит команда из нижней сетки");
  if (f === "rr" || f === "sw" || f === "gp") o += check("draws", d.draws, f === "gp" ? "В группах возможны ничьи" : "Возможны ничьи");
  return o + `<p class="err" id="err" role="alert"></p><div class="dock"><button class="btn wide" data-a="toteams">Дальше</button></div>`;
}
function stepTeams() {
  const d = draft, f = d.format, strong = "Первая команда списка встретится с последней, сильные сойдутся только в конце.";
  const seedNote = { se: strong, de: strong, sw: "В первом туре верхняя половина списка играет с нижней.", gp: "Команды расходятся по группам змейкой, поэтому силы групп близки." }[f];
  const listNote = f === "gp" ? `Первые ${d.g.size} ${plural(d.g.size, "команда", "команды", "команд")} списка попадут в группу A, следующие в группу B и так далее.` : "Соседние в списке команды встретятся в первом матче.";
  const recap = [["Название", d.name.trim() || "Турнир " + (db.list.length + 1)], ["Формат", formatName({ format: f, group: d.g, po: d.po })], [solo(d) ? "Игроков" : "Команд", need()]];
  return `<label class="f" for="tm">${solo(d) ? "Игроки, по одному в строке" : "Команды, по одной в строке"}</label><textarea id="tm" placeholder="Пустые места станут «${AUTO_NAME}1», «${AUTO_NAME}2» и так далее. Названия можно поменять позже.">${esc(d.teams)}</textarea><p class="note" id="cnt"></p>
    ${f === "rr" ? "" : solo(d) ? `<label class="f">Посев первого этапа</label>${seg("draw", [["list", "По списку"], ["random", "Случайно"]], d.draw === "random" ? "random" : "list")}<p class="note">${d.draw === "random" ? "Приложение перемешает игроков и разобьёт на группы по 6." : "Первые 6 игроков списка попадут в группу A, следующие в группу B и так далее."} Для следующих этапов посев выбирается отдельно.</p>` : `<label class="f">Расстановка</label>${seg("draw", [["list", "По списку"], ["seed", "По силе"], ["random", "Случайно"]], d.draw)}<p class="note">${d.draw === "seed" ? "Впишите команды от сильной к слабой. " + seedNote : d.draw === "list" ? listNote : "Приложение перемешает команды при создании."}</p>`}
    <dl class="recap" style="margin-top:24px">${recap.map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join("")}</dl>
    <p class="err" id="err" role="alert"></p><div class="dock"><button class="btn wide" data-a="create">${d.edit ? "Построить заново" : "Построить сетку"}</button></div>`;
}
function toTeams() {
  const n = need();
  if (!Number.isInteger(n) || n < 2 || n > 999) { $("#err").textContent = "Число команд должно быть от 2 до 999."; return; }
  if (solo(draft) && !mixCount(n)) { $("#err").textContent = MIX_COUNT_ERR; return; }
  step = 2; form(48);
}
function counts() {
  const c = $("#cnt"); if (c) c.textContent = `Вписано ${lines(draft.teams).length} из ${need() || 0}`;
  const i = $("#rrinfo"); if (i && solo(draft)) { const n = draft.rrn, G = Math.ceil(n / 6); i.textContent = mixCount(n) && n <= 999 ? `${G} ${plural(G, "группа", "группы", "групп")} на первом этапе${n % 6 ? `, в последней ${n % 6} из 6` : ""}` : ""; }
  else if (i) { const n = draft.rrn; i.textContent = n >= 2 && n <= 999 ? `${rrRounds(n)} ${plural(rrRounds(n), "тур", "тура", "туров")}, ${n * (n - 1) / 2} ${plural(n * (n - 1) / 2, "матч", "матча", "матчей")}` : ""; }
}
function badNames(names) {
  const seen = new Set();
  for (const x of names) { const k = x.toLowerCase(); if (seen.has(k)) return `«${x}» в списке дважды.`; seen.add(k); if (x.length > 40) return `Название «${x.slice(0, 20)}…» длиннее 40 символов.`; }
  return "";
}
function create() {
  const d = draft, n = need(), names = lines(d.teams);
  let err = "";
  if (!Number.isInteger(n) || n < 2 || n > 999) err = "Число команд должно быть от 2 до 999.";
  else if (solo(d) && !mixCount(n)) err = MIX_COUNT_ERR;
  else if (names.length > n) err = `Вписано ${sizeN(d, names.length)}, а мест ${n}. Уберите лишние строки или увеличьте число.`;
  else {
    const used = new Set(names.map(x => x.toLowerCase()));
    for (let i = names.length + 1; names.length < n; i++) if (!used.has((AUTO_NAME + i).toLowerCase())) names.push(AUTO_NAME + i);
    err = badNames(names);
  }
  if (err) { $("#err").textContent = err; $("#err").scrollIntoView({ block: "center" }); return; }
  const t = {
    id: Date.now().toString(36), name: d.name.trim() || "Турнир " + (db.list.length + 1), format: d.format, third: d.third, reset: d.reset, draws: d.draws && d.format !== "se" && d.format !== "de",
    rounds: d.rounds, group: d.format === "gp" ? Object.assign({}, d.g) : null, po: d.po, res: {}
  };
  t.teams = drawTeams(names, t, d.draw);
  if (solo(t)) t.mx = mixStart(t, d.draw === "random" ? "random" : "list", d.org.trim());
  if (!d.edit) { db.list.unshift(t); draft = null; return openCup(t.id); }
  const n0 = Object.keys(T.res).length, go = () => { t.id = d.edit; db.list[db.list.indexOf(T)] = t; draft = null; openCup(t.id); };
  if (n0) ask("Построить заново?", `Внесённые счета сбросятся: ${n0} ${plural(n0, "матч", "матча", "матчей")}.`, "Построить", go); else go();
}

// ---------- Турнир ----------
function pick(id) {
  T = db.list.find(x => x.id === id) || null; D = T && derive(T); sec = pg = 0; shown = 50; fit = false;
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
  const box = $(".scroll", page), m = D.next(1)[0], h = box && !fit && m && box.hits.find(h => h.k === m.k);
  if (h) box.scrollLeft = Math.max(0, h.x - 12);
}
function games() {
  const next = D.next(1)[0];
  put("games", head("Матчи", T.name) + champ() + `<div class="two">${[["grid", "Сетка"], ["log", "Список"]].map(([k, l]) => `<button data-a="mode" data-v="${k}" aria-pressed="${k === mode}">${l}</button>`).join("")}</div>
    ${mode === "grid" && next ? `<div class="nextup"><span><small>Далее, матч ${next.n}</small><b${next.A ? ' style="font-size:13px"' : ""}>${esc(sideName(next, 0))} – ${esc(sideName(next, 1))}</b></span><button class="btn" data-a="score" data-k="${next.k}" data-jump="1">Счёт</button></div>` : solo(T) && mode === "grid" ? mixWaits() : ""}<div id="body"></div>`);
  if (mode === "grid") { grid(); toNext(); } else log();
}
function slide(dx) { if (!matchMedia("(prefers-reduced-motion: reduce)").matches) $("#body").animate([{ opacity: 0, transform: `translateX(${dx}px)` }, { opacity: 1, transform: "none" }], { duration: 220, easing: "ease-out" }); }
const cap = s => s[0].toUpperCase() + s.slice(1);
function grid() {
  const S = D.sections[sec], all = D.sections, stages = [...new Set(all.map(s => s.stage))], mine = all.map((s, i) => [s, i]).filter(x => x[0].stage === S.stage);
  const chip = (act, v, on, label) => `<button data-a="${act}" data-v="${v}" aria-pressed="${on}">${esc(cap(label))}</button>`;
  $("#body").innerHTML = `${stages.length > 1 ? `<div class="chips">${stages.map((x, i) => chip("stage", i, x === S.stage, x)).join("")}</div>` : ""}
    ${mine.length < 2 ? "" : mine.length > 14 ? `<select id="sec" aria-label="Тур" style="margin-top:12px">${mine.map(([s, i]) => `<option value="${i}" ${i === sec ? "selected" : ""}>${esc(cap(s.short))}</option>`).join("")}</select>`
      : `<div class="chips">${mine.map(([s, i]) => chip("sec", i, i === sec, s.short)).join("")}</div>`}
    ${S.count > 1 ? `<div class="pager">${ico("back", "prev", "Предыдущая часть")}<span>Часть ${pg + 1} из ${S.count}</span>${ico("next", "next", "Следующая часть")}</div>` : ""}
    ${S.kind === "stage" ? '<div id="mix"></div>' : `<div class="scroll"><canvas id="cv" role="img" aria-label="${esc(S.title)}. Список матчей есть на виде «Список»."></canvas></div>
    <div class="under"><p class="note">${S.kind === "table" ? "Счёт вносится в турах." : S.kind === "mix" ? "Нажмите на матч, чтобы внести счёт, на игрока, чтобы увидеть его баллы. Двойное нажатие по составу: победа 2:0, ещё раз 2:1." : "Нажатие открывает счёт. Двойное по команде: победа 2:0, ещё раз 2:1. Долгое сбрасывает."}</p><button class="fit" data-a="fit" hidden></button></div>${S.kind === "mix" ? '<div id="mix"></div>' : ""}`}`;
  if (S.count > 1) { $("[data-a=prev]", page).disabled = !pg; $("[data-a=next]", page).disabled = pg === S.count - 1; }
  $$(".chips", page).forEach(c => { const b = $("[aria-pressed=true]", c); if (b) c.scrollLeft = b.offsetLeft - (c.clientWidth - b.offsetWidth) / 2; });
  if (S.kind === "stage") { mixStage(S.info); return; }
  if (S.kind === "mix") mixPanel(S.info, S.state.g);
  const cv = $("#cv"), box = $(".scroll", page), room = box.clientWidth, L = layoutPage(S.page(pg), T, D, "screen", null, room);
  const c = sizeCanvas(cv, L.w, L.h, Math.max(2, devicePixelRatio || 1)), k = fit && L.w > room ? room / L.w : 1;
  cv.style.width = L.w * k + "px"; cv.style.height = L.h * k + "px";
  L.paint(c); box.hits = L.hits;
  const fb = $("[data-a=fit]", page); fb.hidden = L.w <= room; fb.textContent = fit ? "Крупнее" : "Вся сетка";
  const at = (x, y) => { x /= k; y /= k; const h = L.hits.find(h => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h); return h && { k: h.k, p: h.p, side: (h.split ? x > h.x + h.w / 2 : y > h.y + h.h / 2) ? 1 : 0 }; };
  bindTaps(cv, {
    tap(x, y) { const h = at(x, y); if (h && h.p != null) mixLedger(S.info.s, S.state.g, h.p); else if (h) score(h.k); },
    double(x, y) { const h = at(x, y); if (h && h.k) quickWin(h.k, h.side); },
    hold(x, y) { const h = at(x, y), m = h && h.k && D.find(h.k); if (m && m.done && solo(T)) return toast("В Mixer матч нельзя переиграть. Нажмите на него, чтобы изменить исход."); if (m && m.done) { buzz(); commit(h.k, null, "quick"); } }
  });
}
function log() {
  const next = D.next(shown + 1), done = Object.keys(T.res).sort((a, b) => T.res[b][4] - T.res[a][4]);
  const row = m => {
    const flip = m.w != null && m.w === m.b, A = esc(sideName(m, flip ? 1 : 0)), B = esc(sideName(m, flip ? 0 : 1));
    const two = !m.done ? `<b>${A}</b><b>${B}</b>` : m.w == null ? `<b>${A}</b><b>${B}</b><em>Ничья</em>` : `<b>${A}</b><em>${B}</em>`;
    return `<button class="game" data-a="score" data-k="${m.k}"><span>${two}<small>Матч ${m.n}, ${esc(m.label)}${m.edited ? ", изменён организатором" : ""}</small></span>${m.done ? `<strong>${flip ? m.sb + ":" + m.sa : m.sa + ":" + m.sb}</strong>` : '<em class="go">Внести счёт</em>'}</button>`;
  };
  $("#body").innerHTML = (next.length ? `<h2 class="sub">Можно играть</h2>${next.slice(0, shown).map(row).join("")}` : "") +
    (done.length ? `<h2 class="sub">Сыграно: ${done.length}</h2>${done.slice(0, shown).map(k => row(D.find(k))).join("")}` : "") +
    (next.length > shown || done.length > shown ? '<button class="btn ghost wide" data-a="moregames">Показать ещё</button>' : "");
}
function sum() {
  const st = D.stats(), place = new Map(D.places.map(p => [p.t, p]));
  const rows = st.slice().sort((x, y) => {
    const a = place.get(x.t), b = place.get(y.t);
    return (a ? a.from : 1e4) - (b ? b.from : 1e4) || y.w - x.w || (y.f - y.g) - (x.f - x.g) || x.t - y.t;
  });
  const league = T.format === "rr" || T.format === "sw", pl = p => !p ? "" : p.from === p.to ? p.from : p.from + "–" + p.to;
  put("sum", head("Итоги", T.name) + champ() + `${D.done ? "" : '<p class="note">Турнир ещё идёт, цифры промежуточные.</p>'}
    <div class="sheet"><table class="tb"><thead><tr><th>${league && !D.done ? "№" : "№"}</th><th>${solo(T) ? "Игрок" : "Команда"}</th><th>И</th><th>В–${T.draws ? "Н–" : ""}П</th><th>Счёт</th><th>%</th></tr></thead><tbody>
    ${rows.map(r => `<tr><td>${pl(place.get(r.t))}</td><td>${esc(T.teams[r.t])}</td><td>${r.p}</td><td>${r.w}–${T.draws ? r.d + "–" : ""}${r.l}</td><td>${r.f}:${r.g}</td><td>${r.p ? pct(r.w, r.p) + "%" : "–"}</td></tr>`).join("")}</tbody></table></div>`);
}

// ---------- Счёт ----------
function score(k, jump) {
  const m = D.find(k);
  if (!m || m.a == null || m.b == null) return;
  if (solo(T)) return mixScore(m, jump);
  const v = m.done ? [m.sa, m.sb] : [0, 0], ids = [m.a, m.b];
  let typed = Math.max(...v) > 30;
  const half = (t, i) => typed ? `<div class="half"><label class="type"><b>${esc(T.teams[t])}</b><input type="number" inputmode="numeric" min="0" max="999" data-i="${i}"></label></div>`
    : `<div class="half"><button class="plus" data-d="+${i}" aria-label="${esc(T.teams[t])}: добавить очко"><b>${esc(T.teams[t])}</b><output></output></button><button class="minus" data-d="-${i}" aria-label="${esc(T.teams[t])}: убрать очко">−1</button></div>`;
  const show = () => {
    dialog(`<p class="lab">Матч ${m.n}, ${esc(m.label)}</p><div class="field ${typed ? "typed" : ""}">${ids.map(half).join("")}</div>
      <p class="lab hint">${typed ? "Впишите счёт цифрами." : "Нажмите на команду, чтобы добавить очко."} <button class="fit" data-d="mode">${typed ? "Нажатиями" : "Цифрами"}</button></p><p class="err" role="alert"></p>
      <div class="acts">${m.done ? '<button class="btn ghost" data-d="clear">Убрать счёт</button>' : '<button class="btn ghost" data-d="x">Отмена</button>'}<button class="btn" data-d="ok">Сохранить</button></div>`, act, "duel");
    $$("input", dlg).forEach(i => { i.value = v[i.dataset.i]; i.onfocus = () => i.select(); i.oninput = () => { v[i.dataset.i] = i.value === "" ? NaN : Number(i.value); }; });
    paint();
  };
  const paint = () => { $$(".half", dlg).forEach((h, i) => { h.classList.toggle("win", v[i] > v[1 - i]); const o = $("output", h); if (o) { o.textContent = v[i]; o.classList.toggle("two", v[i] > 9 && v[i] < 100); o.classList.toggle("long", v[i] > 99); } }); $(".err", dlg).textContent = ""; };
  const act = a => {
    if (a === "mix") return mixDo(v, b);
  if (a === "mode") { typed = !typed; v.forEach((x, i) => { if (!Number.isInteger(x) || x < 0) v[i] = 0; }); return show(); }
    if (a === "clear") return commit(k, null, jump);
    if (a !== "ok") { const i = +a[1]; v[i] = Math.min(999, Math.max(0, v[i] + (a[0] === "+" ? 1 : -1))); return paint(); }
    if (v.some(x => !Number.isInteger(x) || x < 0 || x > 999)) $(".err", dlg).textContent = "Впишите целые числа от 0 до 999.";
    else if (v[0] === v[1] && !m.draw) $(".err", dlg).textContent = "Нужен победитель: счёт не может быть равным.";
    else commit(k, v, jump);
  };
  show();
}
function setRes(res) { T.res = res; D = derive(T); store(); if (sec >= D.sections.length) sec = 0; if (pg >= D.sections[sec].count) pg = 0; }
function redraw() {
  const x = $(".scroll", page) ? $(".scroll", page).scrollLeft : 0;
  go(view); if ($(".scroll", page)) $(".scroll", page).scrollLeft = x;
}
const buzz = () => { if (native) native.buzz(); };
// Двойное нажатие: победа 2:0, у того же победителя 2:0 меняется на 2:1 и обратно
function quickWin(k, side) {
  const m = D.find(k), won = m.done && m.w === [m.a, m.b][side], lose = won && Math.max(m.sa, m.sb) === 2 && Math.min(m.sa, m.sb) === 0 ? 1 : 0;
  buzz();
  if (solo(T)) return mixQuick(m, side ? [lose, 2] : [2, lose]);
  commit(k, side ? [lose, 2] : [2, lose], "quick");
}
function commit(k, v, how) {
  const r = applyScore(T, k, v), go = () => {
    const had = D.groupsDone, was = D.done, old = T.res, id = T.id, at = sec + "/" + pg, m = D.find(k);
    dlg.close(); setRes(r.res);
    const back = () => { if (!T || T.id !== id) return toast("Выберите этот турнир, чтобы отменить счёт"); setRes(old); if (view !== "new") redraw(); };
    if (how !== "quick") {
      if (D.groupsDone && !had && mode === "grid") { sec = D.playoffAt; pg = 0; }
      else if (how && D.find(k)) [sec, pg] = locate(D, k) || [sec, pg];
    }
    redraw();
    if (at !== sec + "/" + pg) { toNext(); slide(24); }
    toast(D.groupsDone && !had ? "Группы сыграны, плей-офф заполнен" : D.done && !was ? "Турнир завершён" : !v ? "Счёт сброшен" : v[0] === v[1] ? "Счёт сохранён" : `${T.teams[v[0] > v[1] ? m.a : m.b]} ${Math.max(...v)}:${Math.min(...v)}`, back);
  };
  if (r.lost) ask("Изменить пары?", `Из-за правки сменятся участники следующих матчей. Будет сброшен счёт: ${r.lost} ${plural(r.lost, "матч", "матча", "матчей")}.`, "Изменить", go); else go();
}

// ---------- Картинки ----------
// Страницы раздела, из которых получится картинка. В «Списке» нет таблиц и страниц, где соперники ещё не определены.
function pagesOf(S, kind) {
  const all = Array.from({ length: S.count }, (_, i) => i);
  if (kind !== "list") return all;
  if (S.kind === "table" || !S.count) return [];
  return S.kind === "round" ? (listed(S.page(0)).length ? all : []) : all.filter(i => listed(S.page(i)).length);
}
const pics = n => n + " " + plural(n, "картинка", "картинки", "картинок");
let picked = null; // отмеченные группы Mixer, пока окно открыто
function saveMenu() { picked = null; saveDialog(mode === "log" && view === "games" ? "list" : "grid"); }
function saveDialog(kind) {
  const S = D.sections[sec], here = view === "games" && mode === "grid", mine = here ? pagesOf(S, kind) : [], n = D.sections.reduce((s, x) => s + pagesOf(x, kind).length, 0);
  const item = (d, title, sub, k) => `<button class="item" data-d="${d}"><span><b>${title}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</span><em>${pics(k)}</em></button>`;
  const note = kind === "grid" ? "Сетка или таблица. Следующий матч обведён и подписан." : "Только матчи, где уже известны обе стороны.";
  const body = solo(T) ? mixSaveBody(kind) : (mine.includes(pg) ? item("one", "То, что на экране", S.title + (S.count > 1 ? ", часть " + (pg + 1) : ""), 1) : "") + (mine.length > 1 ? item("sec", "Весь раздел", S.title, mine.length) : "")
    + (!n ? '<p class="note">Пока нет матчей, где известны обе стороны.</p>' : n <= 300 ? item("all", "Весь турнир", "", n) : `<p class="note">Весь турнир занял бы ${pics(n)}. Скачивайте его по разделам: откройте нужный в разделе «Матчи».</p>`);
  dialog(`<h2>Скачать картинки</h2><div class="two">${[["grid", "Сетка"], ["list", "Список"]].map(([k, l]) => `<button data-d="kind-${k}" aria-pressed="${k === kind}">${l}</button>`).join("")}</div><p class="note">${note}</p>${body}
    <div class="acts"><button class="btn ghost" data-d="x">Отмена</button>${solo(T) ? '<button class="btn" data-d="mix"></button>' : ""}</div>`, (act, b) => {
    if (act.startsWith("kind-")) { if (solo(T)) picked = mixSavePicked(); return saveDialog(act.slice(5)); }
    if (act === "stage") return mixSaveStage(b);
    const list = act === "one" ? [[S, pg]] : (act === "mix" ? mixSavePicked().map(i => D.sections[i]) : act === "sec" ? [S] : D.sections).flatMap(s => pagesOf(s, kind).map(i => [s, i]));
    if (!list.length) return;
    dlg.close(); saveImages(list, kind);
  });
  if (solo(T)) { $$("input", dlg).forEach(i => { i.onchange = mixSaveCount; }); mixSaveCount(); }
}
let saving = false;
async function saveImages(list, kind) {
  if (saving) return;
  saving = true;
  const t = T, d = D, stamp = Date.now().toString(36);
  try {
    for (let i = 0; i < list.length; i++) {
      if (list.length > 1) toast(`Сохраняю ${i + 1} из ${list.length}`);
      await new Promise(r => setTimeout(r, 30));
      const url = pageImage(t, d, list[i][0], list[i][1], kind).toDataURL("image/png");
      const file = `${fileSafe(t.name)} ${fileSafe(list[i][0].title)} ${stamp}-${String(i + 1).padStart(3, "0")}.png`;
      if (native) {
        const r = native.png(file, url.slice(url.indexOf(",") + 1));
        if (r === "ask") return toast("Разрешите доступ к памяти и нажмите ещё раз");
        if (r !== "ok") return toast("Не удалось сохранить картинку. Проверьте свободное место.");
      } else { const a = document.createElement("a"); a.href = url; a.download = file; a.click(); }
    }
    toast(native ? "" : "Картинки скачаны");
  } finally { saving = false; }
}

function help() { dialog(`<h2>Справка</h2>${HELP}<div class="acts"><button class="btn" data-d="x">Закрыть</button></div>`, () => {}); }
function backup() {
  dialog(`<h2>Резервная копия</h2><p>Турниры хранятся только в этом браузере.</p><button class="item" data-d="save"><span><b>Сохранить в файл</b><small>Турниров: ${db.list.length}</small></span></button><button class="item" data-d="load"><span><b>Загрузить из файла</b><small>Турниры добавятся к списку</small></span></button><div class="acts"><button class="btn ghost" data-d="x">Закрыть</button></div>`, a => {
    dlg.close();
    if (a === "save") return backupSave(db);
    backupLoad(list => {
      const ids = new Set(list.map(t => t.id));
      db.list = list.concat(db.list.filter(t => !ids.has(t.id))); pick(db.active); store(); home(); toast("Загружено турниров: " + list.length);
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
    if (k === "n") draft.rounds = Math.log2(val);
    if (k === "g.size") draft.g.rounds = 0;
    return form();
  }
  if (a === "format") { draft.format = v; step = 1; return form(48); }
  if (a === "stage") {
    const S = D.sections[sec], st = [...new Set(D.sections.map(s => s.stage))][v], same = D.sections.findIndex(s => s.stage === st && s.short === S.short);
    sec = same < 0 ? D.sections.findIndex(s => s.stage === st) : same; pg = 0; games(); return slide(24);
  }
  if (a === "sec") { const d = Number(v) > sec ? 24 : -24; sec = Number(v); pg = 0; games(); return slide(d); }
  if (a === "fit") { fit = !fit; grid(); return toNext(); }
  if (a === "go") return go(v);
  if (a === "mix") return mixDo(v, b);
  if (a === "mode") { mode = v; shown = 50; games(); return slide(v === "log" ? 24 : -24); }
  if (a === "prev" || a === "next") { pg += a === "next" ? 1 : -1; grid(); toNext(); return slide(a === "next" ? 24 : -24); }
  ({ backup, new: startNew, create, open: () => openCup(b.dataset.id), back: goBack, help, pip, save: saveMenu, reform, names, del, score: () => score(b.dataset.k, !!b.dataset.jump), toteams: toTeams, moregames: () => { shown += 100; log(); } })[a]();
});
app.addEventListener("input", e => {
  const x = e.target;
  if (x.id === "orgn") draft.org = x.value;
  if (x.id === "nm") draft.name = x.value;
  if (x.id === "tm") { draft.teams = x.value; counts(); }
  if (x.id === "rrn") { draft.rrn = Number(x.value); counts(); }
  if (x.dataset.c) { if (view === "new") draft[x.dataset.c] = x.checked; else setRule(x.dataset.c, x.checked, x); }
});
app.addEventListener("change", e => {
  if (e.target.id === "org") { T.mx.org = e.target.value.trim() || "Организатор"; e.target.value = T.mx.org; store(); toast("Имя сохранено"); }
  if (e.target.id === "tn") { T.name = e.target.value.trim() || T.name; e.target.value = T.name; store(); $("small", page).textContent = T.name; toast("Название сохранено"); }
  if (e.target.id === "sec") { sec = Number(e.target.value); pg = 0; grid(); slide(24); }
});
function goBack() {
  if (dlg.open) { dlg.close(); return true; }
  if (view === "new" && step > 1) { step--; form(-48); return true; }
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
