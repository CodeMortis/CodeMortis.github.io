"use strict";
// Создание турнира и раздел «Настройки».

// ---------- Настройки турнира ----------
function setup() {
  const out = T.format === "gp" ? T.po : T.format, rules = [];
  if (out === "se") rules.push(check("third", T.third, "Матч за третье место"));
  if (out === "de") rules.push(check("reset", T.reset, "Повторный гранд-финал, если победит команда из нижней сетки"));
  if (solo(T)) rules.push(`<p>Имя организатора попадает в журнал действий.</p><input id="org" type="text" maxlength="40" value="${esc(T.mx.org)}" aria-label="Имя организатора">`);
  else {
    rules.unshift(`<p>Матч играют</p>${seg("bo", GOALS, goalOf(T), "goal")}`);
    if (goalOf(T) === 0 && canDraw(T.format)) rules.push(check("draws", T.draws, T.format === "gp" ? "В группах возможны ничьи" : "Возможны ничьи"));
  }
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
// Меняет длину матча. Внесённые счета остаются, начатые матчи сбрасываются, только если уже не подходят.
function setGoal(v) {
  if (v && T.draws) {
    if (Object.values(T.res).some(x => x[2] === x[3])) return toast("В турнире уже есть ничьи. Сначала исправьте их счёт.");
    T.draws = false;
  }
  const live = {};
  for (const k in T.live) if (Math.max(...tally(T.live[k][2])) < v) live[k] = T.live[k];
  T.bo = v; T.live = live;
  setRes(T.res); setup(); toast("Правила сохранены");
}
function names() {
  const l = lines($("#nt").value), e = l.length !== T.teams.length ? `Строк ${l.length}, а ${solo(T) ? "игроков" : "команд"} ${T.teams.length}.` : badNames(l);
  $("#nerr").textContent = e;
  if (!e) { T.teams = l; setRes(T.res); toast("Названия сохранены"); }
}
function reform() {
  const g = T.group || { fmt: "rr", size: 4, adv: 2, rounds: 3 };
  draft = { edit: T.id, name: T.name, format: T.format, n: T.teams.length, bo: solo(T) ? 2 : goalOf(T), third: T.third, reset: T.reset, draws: T.draws, rounds: T.rounds, g: Object.assign({}, g), po: T.po, org: T.mx ? T.mx.org : "", draw: "list", teams: T.teams.join("\n") };
  step = 0; form(48);
}
function del() {
  ask("Удалить турнир?", `«${T.name}» и все его счета удалятся без возможности вернуть.`, "Удалить", () => { db.list = db.list.filter(x => x !== T); T = D = null; db.active = null; store(); home(); });
}

// ---------- Создание ----------
function startNew() {
  prevActive = db.active; db.active = null; store();
  if (!draft || draft.edit) {
    draft = { name: "", format: "mx", n: 12, bo: 2, third: false, reset: true, draws: false, rounds: 3, g: { fmt: "rr", size: 4, adv: 2, rounds: 3 }, po: "se", org: "", draw: "list", teams: "" };
    step = 0;
  }
  form(48);
}
const seg = (key, opts, cur, act) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button type="button" data-a="${act || "set"}" data-k="${key}" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${l}</button>`).join("")}</div>`;
const check = (key, on, label) => `<label class="check"><input type="checkbox" data-c="${key}" ${on ? "checked" : ""}>${label}</label>`;
const groupSizes = n => [4, 8, 16, 32, 64].filter(s => s <= n / 2);
const advOptions = (n, s) => [1, 2, 4, 8].filter(a => a < s && a * n / s >= 4);
const roundOptions = n => { const lo = Math.min(3, n - 1, Math.max(2, n / 2)), out = []; for (let r = lo; r <= swissMax(n); r++) out.push([r, r]); return out; };
const GOALS = [[1, "До 1 победы"], [2, "До 2 побед"], [3, "До 3 побед"], [0, "Счёт очками"]];
const canDraw = f => f === "rr" || f === "sw" || f === "gp";
const isTree = f => f === "se" || f === "de";
const lines = s => s.split("\n").map(x => x.trim()).filter(Boolean);

function fixDraft() {
  const d = draft, fit = (v, list) => list.includes(v) ? v : list.includes(2) ? 2 : list[0];
  if (d.format === "sw" && !countError("sw", d.n)) {
    const r = roundOptions(d.n).map(x => x[0]);
    if (!r.includes(d.rounds)) d.rounds = Math.max(r[0], Math.min(Math.ceil(Math.log2(d.n)), r[r.length - 1]));
  }
  if (d.format !== "gp" || countError("gp", d.n)) return;
  if (!groupSizes(d.n).includes(d.g.size)) d.g.size = 4;
  d.g.adv = fit(d.g.adv, advOptions(d.n, d.g.size));
  const gr = roundOptions(d.g.size).map(x => x[0]);
  if (!gr.includes(d.g.rounds)) d.g.rounds = Math.max(gr[0], Math.min(Math.log2(d.g.size), gr[gr.length - 1]));
}
function form(dx) {
  fixDraft();
  put("new", head(draft.edit ? "Изменение" : "Новый турнир", draft.edit ? T.name : "", "", true) + `
    <ol class="steps">${["Формат", "Настройки", solo(draft) ? "Игроки" : "Команды"].map((x, i) => `<li class="${i < step ? "ok" : i === step ? "now" : ""}" ${i === step ? 'aria-current="step"' : ""}>${x}</li>`).join("")}</ol>${[stepFormat, stepSetup, stepTeams][step]()}`, dx);
  counts();
}
// Число участников берём из уже вписанного списка, если оно подходит формату
function pickFormat(f) {
  const d = draft, typed = lines(d.teams).length;
  d.format = f;
  d.n = [typed, d.n, 8, 12].find(n => !countError(f, n));
  step = 1; form(48);
}
function stepFormat() {
  return Object.keys(FORMATS).map(f => `<button class="fmt" data-a="format" data-v="${f}" aria-pressed="${f === draft.format}">${art(f)}<span><b>${FORMATS[f]}</b><small>${ABOUT[f]}</small></span></button>`).join("");
}
function stepSetup() {
  const d = draft, f = d.format;
  let o = `<label class="f" for="nm">Название</label><input id="nm" type="text" maxlength="60" value="${esc(d.name)}" placeholder="Например, Зимний кубок">`;
  if (f === "gp") o += `<label class="f">Число команд</label>${seg("n", SIZES.map(x => [x, x]), d.n)}`;
  else o += `<label class="f" for="cn">${{ mx: "Число игроков, 6 или от 9 до 999", se: "Число команд, от 2 до 128", de: "Число команд, от 3 до 128", rr: "Число команд, от 2 до 999", sw: "Число команд, чётное от 4 до 128" }[f]}</label><input id="cn" type="number" inputmode="numeric" value="${d.n || ""}"><p class="note" id="cninfo"></p>`;
  if (f === "mx") o += `<label class="f" for="orgn">Имя организатора</label><input id="orgn" type="text" maxlength="40" value="${esc(d.org)}" placeholder="Организатор"><p class="note">Попадёт в журнал ручных действий.</p>`;
  else o += `<label class="f">Матч играют</label>${seg("bo", GOALS, d.bo)}`;
  if (f === "sw") o += '<div id="rds"></div>';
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
  if (d.bo === 0 && canDraw(f)) o += check("draws", d.draws, f === "gp" ? "В группах возможны ничьи" : "Возможны ничьи");
  return o + `<p class="err" id="err" role="alert"></p><div class="dock"><button class="btn wide" data-a="toteams">Дальше</button></div>`;
}
function stepTeams() {
  const d = draft, f = d.format, free = isTree(f) ? bracketSize(d.n) - d.n : 0, strong = "Первая команда списка встретится с последней, сильные сойдутся только в конце." + (free ? " Первый раунд без игры пройдут самые сильные." : "");
  const seedNote = { se: strong, de: strong, sw: "В первом туре верхняя половина списка играет с нижней.", gp: "Команды расходятся по группам змейкой, поэтому силы групп близки." }[f];
  const listNote = f === "gp" ? `Первые ${d.g.size} ${plural(d.g.size, "команда", "команды", "команд")} списка попадут в группу A, следующие в группу B и так далее.` : "Соседние в списке команды встретятся в первом матче" + (free ? ", кроме тех, кто проходит первый раунд без игры." : ".");
  const recap = [["Название", d.name.trim() || "Турнир " + (db.list.length + 1)], ["Формат", formatName({ format: f, group: d.g, po: d.po })], [solo(d) ? "Игроков" : "Команд", d.n]];
  return `<label class="f" for="tm">${solo(d) ? "Игроки, по одному в строке" : "Команды, по одной в строке"}</label><textarea id="tm" placeholder="Пустые места станут «${AUTO_NAME}1», «${AUTO_NAME}2» и так далее. Названия можно поменять позже.">${esc(d.teams)}</textarea><p class="note" id="cnt"></p>
    ${f === "rr" ? "" : solo(d) ? `<label class="f">Посев первого этапа</label>${seg("draw", [["list", "По списку"], ["random", "Случайно"]], d.draw === "random" ? "random" : "list")}<p class="note">${d.draw === "random" ? "Приложение перемешает игроков и разобьёт на группы по 6." : "Первые 6 игроков списка попадут в группу A, следующие в группу B и так далее."} Для следующих этапов посев выбирается отдельно.</p>` : `<label class="f">Расстановка</label>${seg("draw", [["list", "По списку"], ["seed", "По силе"], ["random", "Случайно"]], d.draw)}<p class="note">${d.draw === "seed" ? "Впишите команды от сильной к слабой. " + seedNote : d.draw === "list" ? listNote : "Приложение перемешает команды при создании."}</p>`}
    <dl class="recap" style="margin-top:24px">${recap.map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join("")}</dl>
    <p class="err" id="err" role="alert"></p><div class="dock"><button class="btn wide" data-a="create">${d.edit ? "Построить заново" : "Построить сетку"}</button></div>`;
}
function toTeams() {
  const err = countError(draft.format, draft.n);
  if (err) { $("#err").textContent = err; return; }
  step = 2; form(48);
}
function counts() {
  const d = draft, n = d.n, f = d.format, c = $("#cnt"), info = $("#cninfo"), rounds = $("#rds"), ok = !countError(f, n);
  if (c) c.textContent = `Вписано ${lines(d.teams).length} из ${n || 0}`;
  if (info) info.textContent = ok ? countNote(f, n) : "";
  if (rounds) { fixDraft(); rounds.innerHTML = ok ? `<label class="f">Туров</label>${seg("rounds", roundOptions(n), d.rounds)}` : ""; }
}
// Что получится при таком числе участников
function countNote(f, n) {
  if (f === "mx") { const G = Math.ceil(n / 6); return `${G} ${plural(G, "группа", "группы", "групп")} на первом этапе${n % 6 ? `, в последней ${n % 6} из 6` : ""}`; }
  if (f === "rr") { const r = rrRounds(n), m = n * (n - 1) / 2; return `${r} ${plural(r, "тур", "тура", "туров")}, ${m} ${plural(m, "матч", "матча", "матчей")}`; }
  if (isTree(f)) { const free = bracketSize(n) - n; return free ? `Без игры в первом раунде: ${teamsN(free)}` : "Все команды играют с первого раунда"; }
  return "";
}
function badNames(names) {
  const seen = new Set();
  for (const x of names) { const k = x.toLowerCase(); if (seen.has(k)) return `«${x}» в списке дважды.`; seen.add(k); if (x.length > 40) return `Название «${x.slice(0, 20)}…» длиннее 40 символов.`; }
  return "";
}
function create() {
  const d = draft, n = d.n, names = lines(d.teams);
  let err = countError(d.format, n);
  if (!err && names.length > n) err = `Вписано ${sizeN(d, names.length)}, а мест ${n}. Уберите лишние строки или увеличьте число.`;
  if (!err) {
    const used = new Set(names.map(x => x.toLowerCase()));
    for (let i = names.length + 1; names.length < n; i++) if (!used.has((AUTO_NAME + i).toLowerCase())) names.push(AUTO_NAME + i);
    err = badNames(names);
  }
  if (err) { $("#err").textContent = err; $("#err").scrollIntoView({ block: "center" }); return; }
  const t = {
    id: Date.now().toString(36), name: d.name.trim() || "Турнир " + (db.list.length + 1), format: d.format, third: d.third, reset: d.reset, draws: d.draws && d.bo === 0 && canDraw(d.format), bo: d.bo,
    rounds: d.rounds, group: d.format === "gp" ? Object.assign({}, d.g) : null, po: d.po, res: {}, live: {}
  };
  t.teams = drawTeams(names, t, d.draw);
  if (solo(t)) t.mx = mixStart(t, d.draw === "random" ? "random" : "list", d.org.trim());
  if (!d.edit) { db.list.unshift(t); draft = null; return openCup(t.id); }
  const n0 = Object.keys(T.res).length + Object.keys(T.live || {}).length, go = () => { t.id = d.edit; db.list[db.list.indexOf(T)] = t; draft = null; openCup(t.id); };
  if (n0) ask("Построить заново?", `Внесённые счета сбросятся: ${n0} ${plural(n0, "матч", "матча", "матчей")}.`, "Построить", go); else go();
}
