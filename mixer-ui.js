"use strict";
// Экраны Mixer: обзор этапа, панель организатора, журнал. Логика в mixer.js.
const mixPts = n => mixNum(n) + " " + (n % 1 ? "балла" : plural(n, "балл", "балла", "баллов"));
const mixWhy = '<label class="f" for="why">Обоснование</label><input id="why" type="text" maxlength="200" placeholder="Обязательно, попадёт в журнал"><p class="err" role="alert"></p>';
const mixActs = yes => `<div class="acts"><button class="btn ghost" data-d="x">Отмена</button><button class="btn" data-d="ok">${yes}</button></div>`;
const mixOption = (input, title, sub) => `<label class="pk"><input ${input}><span><b>${title}</b><small>${sub}</small></span></label>`;
const mixPick = rows => rows.map(r => mixOption(`type="checkbox" name="pk" value="${r.t}"`, esc(T.teams[r.t]), mixPts(r.pts))).join("");
const mixPicked = () => $$("input[name=pk]:checked", dlg).map(i => +i.value);
const mixErr = s => { const e = $(".err", dlg); if (e) { e.textContent = s; e.scrollIntoView({ block: "nearest" }); } else toast(s); };

function mixPodium() {
  const x = D.now.states[0];
  return `<div class="champ"><small>Победители турнира</small><ol class="podium">${x.rows.slice(0, 3).map(r => `<li value="${r.place}"><b>${esc(T.teams[r.t])}</b><span>${mixPts(r.pts)}</span></li>`).join("")}</ol></div>`;
}
const MIX_NEED = { tie: "Нужно решить ничью", wait: "Пора добрать игроков", extra: "Пора собрать дополнительную группу", next: "Можно формировать следующий этап", finish: "Можно объявить победителей" };
function mixStatus(x) {
  if (!x.G.ms) return ["wait", "ждёт добора"];
  return x.tie ? ["tie", "ничья"] : x.ok ? ["ok", "завершена"] : ["go", "идёт"];
}

// Группа в ленте: таблица баллов, решение организатора, если оно нужно, и 10 матчей
function mixBlock(I, x) {
  const [c, l] = mixStatus(x), can = I.last && !D.done;
  return `<p class="gst"><em class="st ${c}">${l}</em>${x.G.ms ? `Сыграно ${x.played} из 10${x.G.kind === "extra" ? ", дополнительная" : ""}` : `Игроков ${x.G.ids.length} из 6`}</p>
    <div class="rank">${x.rows.map((r, i) => `<button data-a="player" data-s="${I.s}" data-g="${x.g}" data-v="${r.t}"><em class="pos${x.ok && i < 3 ? " up" : ""}">${x.played ? r.place : "–"}</em><b>${esc(T.teams[r.t])}</b><strong>${mixNum(r.pts)}</strong></button>`).join("")}</div>
    ${can && x.tie ? mixCard("tie", MIX_NEED.tie, `+0,5 балла: ${x.tie.need} из ${x.tie.ids.length}`, "Решить", I.s, x.g) : ""}${deck(x.ms)}`;
}
const mixCard = (v, title, sub, label, s, g = "") => `<div class="need"><span><b>${title}</b><small>${sub}</small></span><button class="btn" data-a="mix" data-v="${v}" data-s="${s}" data-g="${g}">${label}</button></div>`;
// Чего последний этап ждёт от организатора. Стоит в конце ленты и появляется, только когда без этого не продолжить.
function mixNeed(I) {
  const p = I.pending;
  if (!p || D.done || p.type === "tie") return "";
  const [v, sub, label] = { wait: ["fill", p.type === "wait" ? `В группу ${letter(p.g)} нужно ${p.count} из проигравших` : "", "Добрать"], extra: ["fill", "Групп нечётное число, играют 6 лучших из проигравших", "Собрать"],
    next: ["next", "Все группы этапа завершены", "Дальше"], finish: ["finish", "После этого менять исходы нельзя", "Объявить"] }[p.type];
  return mixCard(v, MIX_NEED[p.type], sub, label, I.s);
}

// Применяет действие. undo только для ввода счёта: записи журнала не отменяются.
function mixRun(act, ok) {
  const r = mixAct(T, act);
  if (r.err) return mixErr(r.err);
  const go = () => {
    const back = snapshot();
    if (dlg.open) dlg.close();
    T.mx = r.mx; if (act.k) dropLive(act.k); setRes(r.res);
    redraw(); if (act.type !== "score") { if (act.type !== "sub" && act.type !== "guest") toNext(true); } else if (act.first) moveOn(act.k);
    const p = act.type === "score" && D.now.pending;
    toast(p ? MIX_NEED[p.type] : ok, act.first && back);
  };
  if (r.lost) ask("Пересобрать следующие группы?", `Из-за правки меняется состав проходящих дальше. Будет сброшен счёт: ${matchesN(r.lost)}.`, "Изменить", go); else go();
}
// За что игрок получил баллы
function mixLedger(s, g, p) {
  const x = D.stages[s].states[g], rows = mixLedgerOf(T, s, g).filter(r => r.t === p), by = new Map();
  rows.forEach(r => { const k = r.src === "manual" ? "m" : r.match; if (!by.has(k)) by.set(k, []); by.get(k).push(r); });
  const total = rows.reduce((a, r) => a + r.pts, 0);
  const can = !D.done && D.stages[s].last && x.G.ms && !x.full && x.G.ids.includes(p);
  dialog(`<h2>${esc(T.teams[p])}</h2><p>${esc(x.title)}, ${mixPts(total)}</p>${by.size ? `<ul class="evs">${[...by].map(([k, l]) => `<li><b>+${mixNum(l.reduce((a, r) => a + r.pts, 0))}</b><span>${k === "m" ? "Добавил организатор при ничьей" : `Раунд турнира ${k + 1}${l[0].round ? `, раунды матча: ${l.map(r => r.round).join(" и ")}` : ""}`}</span></li>`).join("")}</ul>` : "<p>Баллов пока нет.</p>"}<div class="acts">${can ? '<button class="btn ghost" data-d="sub">Заменить</button>' : ""}<button class="btn" data-d="x">Закрыть</button></div>`, () => mixDo("sub", { dataset: { s, g, p } }));
}
function mixJournal() {
  const when = at => new Date(at).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  info(`<h2>Журнал действий</h2>${T.mx.log.length ? `<ul class="evs">${T.mx.log.map(l => `<li><small>${when(l.at)}, ${esc(l.who)}</small><b>${esc(l.type)}</b><span>${esc(l.what)}</span>${l.why ? `<q>${esc(l.why)}</q>` : ""}</li>`).join("")}</ul>` : "<p>Здесь появятся ручные действия: +0,5 балла, замены, доборы и изменения исходов.</p>"}`);
}

function mixDo(v, b) {
  const s = +b.dataset.s, g = b.dataset.g === "" ? null : +b.dataset.g, I = D.stages[s], field = id => { const x = $("#" + id, dlg); return x ? x.value.trim() : ""; }, why = () => field("why");
  const chosen = need => { const ids = mixPicked(); if (ids.length === need) return ids; mixErr(`Выбрано ${ids.length}, а нужно ${need}.`); };
  if (v === "log") return mixJournal();
  if (v === "finish") return ask("Объявить победителей?", "Турнир завершится, исходы матчей больше нельзя будет изменить.", "Объявить", () => mixRun({ type: "finish" }, "Турнир завершён"));
  if (v === "tie") {
    const x = I.states[g];
    return dialog(`<h2>Ничья на границе тройки</h2><p>${x.title}. Свободных мест: ${x.tie.need}. Выбранные игроки получат +0,5 балла и пройдут дальше.</p>${mixPick(x.rows.filter(r => x.tie.ids.includes(r.t)))}${mixWhy}${mixActs("Добавить +0,5")}`, () => {
      const ids = chosen(x.tie.need);
      if (ids) mixRun({ type: "tie", s, g, ids, why: why(), needWhy: true }, "Баллы добавлены");
    });
  }
  if (v === "fill") {
    const p = I.pending, k = p.pick, pts = new Map(p.pool.map(r => [r.t, r]));
    return dialog(`<h2>${p.type === "wait" ? "Добор в группу " + letter(p.g) : "Дополнительная группа"}</h2>${k.sure.length ? `<p>Проходят по баллам: ${esc(k.sure.map(i => `${T.teams[i]} (${mixNum(pts.get(i).pts)})`).join(", "))}.</p>` : ""}
      ${k.need ? `<p>На последние места претендуют игроки с равными баллами. Выберите: ${k.need}.</p>${mixPick(k.tie.map(i => pts.get(i)))}${mixWhy}` : '<p class="err" role="alert"></p>'}${mixActs("Добавить в группу")}`, () => {
      const ids = chosen(k.need);
      if (ids) mixRun({ type: p.type, s, ids, why: why(), needWhy: k.need > 0 }, "Группа собрана");
    });
  }
  if (v === "next") {
    const n = I.states.length * 3, was = T.mx.stages[s].seeding;
    return dialog(`<h2>${n === 6 ? "Финальная группа" : "Этап " + (s + 2)}</h2><p>Проходят игроков: ${n}. ${n === 6 ? "Они сыграют последнюю группу." : "Как распределить их по группам?"}</p>
      ${n === 6 ? "" : [["list", "По списку", "В порядке списка участников"], ["random", "Случайно", "Приложение перемешает игроков"]].map(([k, l, d]) => mixOption(`type="radio" name="sd" value="${k}" ${k === was ? "checked" : ""}`, l, d)).join("")}${mixActs("Сформировать")}`,
      () => mixRun({ type: "next", seeding: n === 6 ? was : $("input[name=sd]:checked", dlg).value }, n === 6 ? "Финальная группа собрана" : "Новый этап собран"));
  }
  if (v === "sub") {
    const list = mixSubs(T), opt = ids => ids.map(i => `<option value="${i}">${esc(T.teams[i])}</option>`).join(""), guest = !list.length;
    return dialog(`<h2>${guest ? "Замена от организатора" : "Замена игрока"}</h2><p>${guest ? "Среди проигравших заменить некем. Ваш игрок выйдет под тем же ником и сохранит баллы места." : "Сыгранные матчи останутся за прежним игроком. Новый начнёт с 0 баллов и сыграет оставшиеся."}</p>
      <label class="f" for="so">Кто не явился</label><select id="so">${opt([+b.dataset.p].concat(I.states[g].G.ids.filter(i => i !== +b.dataset.p)))}</select>
      ${guest ? '<label class="f" for="gw">Кто выходит на замену</label><input id="gw" type="text" maxlength="40">' : `<label class="f" for="si">Кто заменит</label><select id="si">${opt(list)}</select>`}${mixWhy}${mixActs("Заменить")}`, () => {
      const act = { s, g, out: +field("so"), why: why(), needWhy: true };
      if (guest) mixRun({ ...act, type: "guest", who: field("gw") }, "Замена записана в журнал"); else mixRun({ ...act, type: "sub", in: +field("si") }, "Игрок заменён");
    });
  }
}

// Выбор групп для скачивания. Значение отметки: номер раздела группы в D.sections.
function mixSaveBody(kind) {
  const now = picked || (seen.length ? seen : D.now.states.map(x => D.now.at + 1 + x.g));
  return `<div class="stgs">${D.stages.slice().reverse().map(I => `<fieldset class="stgp"><legend>${I.name}</legend>${I.states.length > 1 ? '<button class="all" data-d="stage"></button>' : ""}<div class="gs">${I.states.map(x => {
    const i = I.at + 1 + x.g, off = !pagesOf(D.sections[i], kind).length;
    return `<label class="gchip"><input type="checkbox" name="gs" value="${i}" aria-label="${esc(x.title)}" ${off ? "disabled" : now.includes(i) ? "checked" : ""}><span>${I.final ? "Группа" : letter(x.g)}</span></label>`;
  }).join("")}</div></fieldset>`).join("")}</div>`;
}
const mixSavePicked = () => $$("input[name=gs]:checked", dlg).map(i => +i.value).sort((a, b) => a - b);
const mixSaveBoxes = b => $$("input:not(:disabled)", b.closest("fieldset"));
function mixSaveStage(b) {
  const l = mixSaveBoxes(b), on = l.some(i => !i.checked);
  l.forEach(i => { i.checked = on; }); mixSaveCount();
}
function mixSaveCount() {
  $$(".stgp .all", dlg).forEach(b => { const l = mixSaveBoxes(b); b.hidden = !l.length; b.textContent = l.every(i => i.checked) ? "Снять все" : "Выбрать все"; });
  const n = mixSavePicked().length, b = $("[data-d=mix]", dlg);
  b.disabled = !n; b.textContent = n ? `Скачать: ${n}` : "Выберите группы";
}
