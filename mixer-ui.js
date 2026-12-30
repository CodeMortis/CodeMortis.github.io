"use strict";
// Экраны Mixer: обзор этапа, панель организатора, журнал. Логика в mixer.js.
const mixPts = n => mixNum(n) + " " + (n % 1 ? "балла" : plural(n, "балл", "балла", "баллов"));
const mixWhy = '<label class="f" for="why">Обоснование</label><input id="why" type="text" maxlength="200" placeholder="Обязательно, попадёт в журнал"><p class="err" role="alert"></p>';
const mixActs = (yes, no) => `<div class="acts"><button class="btn ghost" data-d="x">${no || "Отмена"}</button>${yes ? `<button class="btn" data-d="ok">${yes}</button>` : ""}</div>`;
const mixPick = (rows, type) => rows.map(r => `<label class="pk"><input type="${type || "checkbox"}" name="pk" value="${r.t}"><span><b>${esc(T.teams[r.t])}</b>${r.pts != null ? `<small>${mixPts(r.pts)}</small>` : ""}</span></label>`).join("");
const mixPicked = () => $$("input[name=pk]:checked", dlg).map(i => +i.value);
const mixErr = s => { const e = $(".err", dlg); if (e) { e.textContent = s; e.scrollIntoView({ block: "nearest" }); } else toast(s); };

function mixPodium() {
  const x = D.now.states[0];
  return `<div class="champ"><small>Победители турнира</small><ol class="podium">${x.rows.slice(0, 3).map(r => `<li value="${r.place}"><b>${esc(T.teams[r.t])}</b><span>${mixPts(r.pts)}</span></li>`).join("")}</ol></div>`;
}
const MIX_NEED = { tie: "Нужно решить ничью", wait: "Пора добрать игроков", extra: "Пора собрать дополнительную группу", next: "Можно формировать следующий этап", finish: "Можно объявить победителей" };
// Играть нечего: подсказываем, что ждёт организатора. В самом обзоре этапа действие и так на экране.
function mixWaits() {
  const p = D.now.pending;
  return p && sec !== D.now.at ? `<div class="nextup"><span><small>Организатору</small><b>${MIX_NEED[p.type]}</b></span><button class="btn" data-a="sec" data-v="${D.now.at}">К обзору</button></div>` : "";
}
function mixStatus(x) {
  if (!x.G.ms) return ["wait", "ждёт добора"];
  return x.tie ? ["tie", "ничья"] : x.ok ? ["ok", "завершена"] : ["go", "идёт"];
}

// Экран этапа: группы, их статусы и действия организатора
function mixStage(I) {
  const st = !I.last ? "завершён" : D.done ? "турнир завершён" : I.states.some(x => !x.G.ms) || I.pending && I.pending.type === "extra" ? "ожидает добора" : I.states.every(x => x.ok) ? "завершён" : "идёт";
  $("#mix").innerHTML = `<p class="note" style="margin:12px 0 4px">Статус: ${st}. ${I.final ? "" : `Посев: ${T.mx.stages[I.s].seeding === "random" ? "случайный" : "по списку"}. `}Игроков: ${T.mx.stages[I.s].start.length}.</p>
    ${I.states.map(x => { const [c, l] = mixStatus(x); return `<button class="grp" data-a="sec" data-v="${I.at + 1 + x.g}"><span><b>${I.final ? "Финальная группа" : "Группа " + letter(x.g)}</b><small>${x.G.ms ? `Сыграно ${x.played} из 10${x.G.kind === "extra" ? ", дополнительная" : ""}` : `Игроков ${x.G.ids.length} из 6`}${x.ok ? (I.final ? ". Победители: " : ". Проходят: ") + esc(mixNames(T, x.top)) : ""}</small></span><em class="st ${c}">${l}</em></button>`; }).join("")}<div id="mixorg"></div>`;
  mixPanel(I);
}
function mixPanel(I, g) {
  const p = I.last || g == null ? I.pending : null, one = g != null, out = [], item = (v, title, sub) => out.push(`<button class="item" data-a="mix" data-v="${v}" data-s="${I.s}" data-g="${g == null ? "" : g}"><span><b>${title}</b><small>${sub}</small></span></button>`);
  if (!D.done) {
    const ties = I.states.filter(x => x.tie && (!one || x.g === g));
    ties.forEach(x => out.push(`<button class="item" data-a="mix" data-v="tie" data-s="${I.s}" data-g="${x.g}"><span><b>Решить ничью${one || I.final ? "" : ", группа " + letter(x.g)}</b><small>Добавить +0,5 балла: ${x.tie.need} из ${x.tie.ids.length}</small></span></button>`));
    if (!one && I.last && p) {
      if (p.type === "wait") item("fill", "Добрать игроков", `В группу ${letter(p.g)} нужно ${p.count} из проигравших`);
      if (p.type === "extra") item("fill", "Собрать дополнительную группу", "Групп нечётное число, играют 6 лучших из проигравших");
      if (p.type === "next") item("next", "Сформировать следующий этап", "Все группы этапа завершены");
      if (p.type === "finish") item("finish", "Объявить победителей", "После этого менять исходы нельзя");
    }
    if (one && I.last && I.states[g].G.ms && !I.states[g].full) item("sub", "Заменить игрока", "Если игрок не явился");
  }
  item("log", "Журнал действий", T.mx.log.length ? `Записей: ${T.mx.log.length}` : "Пока пусто");
  if (one && !D.done) item("how", "Изменить исход матча", "Нажмите на сыгранный матч выше");
  $(one ? "#mix" : "#mixorg").innerHTML = `<section class="org"><h2>Организатор</h2>${out.join("")}</section>`;
}

// Применяет действие. undo только для ввода счёта: записи журнала не отменяются.
function mixRun(act, ok, how) {
  const r = mixAct(T, act);
  if (r.err) return mixErr(r.err);
  const go = () => {
    const back = snapshot(), was = D.stages.length;
    if (dlg.open) dlg.close();
    T.mx = r.mx; if (act.k) dropLive(act.k); setRes(r.res);
    if (D.stages.length !== was || act.type === "finish") { sec = D.now.at; pg = 0; }
    else if (how === "jump" && mode === "grid") follow(act.k);
    redraw(); if (D.stages.length !== was) slide(24);
    const p = act.type === "score" && D.now.pending;
    toast(p ? MIX_NEED[p.type] : ok,
      act.first ? back : null);
  };
  if (r.lost) ask("Пересобрать следующие группы?", `Из-за правки меняется состав проходящих дальше. Будет сброшен счёт: ${r.lost} ${plural(r.lost, "матч", "матча", "матчей")}.`, "Изменить", go); else go();
}
// За что игрок получил баллы
function mixLedger(s, g, p) {
  const x = D.stages[s].states[g], rows = mixLedgerOf(T, s, g).filter(r => r.t === p), by = new Map();
  rows.forEach(r => { const k = r.src === "manual" ? "m" : r.match; if (!by.has(k)) by.set(k, []); by.get(k).push(r); });
  const total = rows.reduce((a, r) => a + r.pts, 0);
  dialog(`<h2>${esc(T.teams[p])}</h2><p>${esc(x.title)}, ${mixPts(total)}</p>${by.size ? `<ul class="evs">${[...by].map(([k, l]) => `<li><b>+${mixNum(l.reduce((a, r) => a + r.pts, 0))}</b><span>${k === "m" ? "Добавил организатор при ничьей" : `Раунд турнира ${k + 1}${l[0].round ? `, раунды матча: ${l.map(r => r.round).join(" и ")}` : ""}`}</span></li>`).join("")}</ul>` : "<p>Баллов пока нет.</p>"}${mixActs("", "Закрыть")}`, () => {});
}
function mixJournal() {
  const when = at => new Date(at).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  dialog(`<h2>Журнал действий</h2>${T.mx.log.length ? `<ul class="evs">${T.mx.log.map(l => `<li><small>${when(l.at)}, ${esc(l.who)}</small><b>${esc(l.type)}</b><span>${esc(l.what)}</span>${l.why ? `<q>${esc(l.why)}</q>` : ""}</li>`).join("")}</ul>` : "<p>Здесь появятся ручные действия: +0,5 балла, замены, доборы и изменения исходов.</p>"}${mixActs("", "Закрыть")}`, () => {});
}

function mixDo(v, b) {
  const s = Number(b.dataset.s), g = b.dataset.g === "" ? null : Number(b.dataset.g), I = D.stages[s], why = () => $("#why", dlg) ? $("#why", dlg).value.trim() : "";
  if (v === "log") return mixJournal();
  if (v === "how") return toast("Нажмите на сыгранный матч в списке, выберите новый исход и напишите обоснование");
  if (v === "finish") return ask("Объявить победителей?", "Турнир завершится, исходы матчей больше нельзя будет изменить.", "Объявить", () => mixRun({ type: "finish" }, "Турнир завершён"));
  if (v === "tie") {
    const x = I.states[g];
    return dialog(`<h2>Ничья на границе тройки</h2><p>${x.title}. Свободных мест: ${x.tie.need}. Выбранные игроки получат +0,5 балла и пройдут дальше.</p>${mixPick(x.rows.filter(r => x.tie.ids.includes(r.t)))}${mixWhy}${mixActs("Добавить +0,5")}`, () => {
      const ids = mixPicked();
      if (ids.length !== x.tie.need) return mixErr(`Выбрано ${ids.length}, а нужно ${x.tie.need}.`);
      mixRun({ type: "tie", s, g, ids, why: why(), needWhy: true }, "Баллы добавлены");
    });
  }
  if (v === "fill") {
    const p = I.pending, k = p.pick, pts = new Map(p.pool.map(r => [r.t, r]));
    return dialog(`<h2>${p.type === "wait" ? "Добор в группу " + letter(p.g) : "Дополнительная группа"}</h2>${k.sure.length ? `<p>Проходят по баллам: ${esc(k.sure.map(i => `${T.teams[i]} (${mixNum(pts.get(i).pts)})`).join(", "))}.</p>` : ""}
      ${k.need ? `<p>На последние места претендуют игроки с равными баллами. Выберите: ${k.need}.</p>${mixPick(k.tie.map(i => pts.get(i)))}${mixWhy}` : '<p class="err" role="alert"></p>'}${mixActs("Добавить в группу")}`, () => {
      const ids = k.need ? mixPicked() : [];
      if (ids.length !== k.need) return mixErr(`Выбрано ${ids.length}, а нужно ${k.need}.`);
      mixRun({ type: p.type, s, ids, why: why(), needWhy: k.need > 0 }, "Группа собрана");
    });
  }
  if (v === "next") {
    const n = I.states.length * 3, was = T.mx.stages[s].seeding;
    return dialog(`<h2>${n === 6 ? "Финальная группа" : "Этап " + (s + 2)}</h2><p>Проходят игроков: ${n}. ${n === 6 ? "Они сыграют последнюю группу." : "Как распределить их по группам?"}</p>
      ${n === 6 ? "" : [["list", "По списку", "В порядке списка участников"], ["random", "Случайно", "Приложение перемешает игроков"]].map(([k, l, d]) => `<label class="pk"><input type="radio" name="sd" value="${k}" ${k === was ? "checked" : ""}><span><b>${l}</b><small>${d}</small></span></label>`).join("")}${mixActs("Сформировать")}`,
      () => mixRun({ type: "next", seeding: n === 6 ? was : $("input[name=sd]:checked", dlg).value }, n === 6 ? "Финальная группа собрана" : "Новый этап собран"));
  }
  if (v === "sub") {
    const list = mixSubs(T), x = I.states[g];
    const opt = ids => ids.map(i => `<option value="${i}">${esc(T.teams[i])}</option>`).join("");
    if (!list.length) return dialog(`<h2>Замена от организатора</h2><p>Среди проигравших заменить некем. Ваш игрок выйдет под тем же ником и сохранит баллы места.</p><label class="f" for="so">Кто не явился</label><select id="so">${opt(x.G.ids)}</select><label class="f" for="gw">Кто выходит на замену</label><input id="gw" type="text" maxlength="40">${mixWhy}${mixActs("Заменить")}`,
      () => mixRun({ type: "guest", s, g, out: +$("#so", dlg).value, who: $("#gw", dlg).value, why: why(), needWhy: true }, "Замена записана в журнал"));
    return dialog(`<h2>Замена игрока</h2><p>Сыгранные матчи останутся за прежним игроком. Новый начнёт с 0 баллов и сыграет оставшиеся.</p><label class="f" for="so">Кто не явился</label><select id="so">${opt(x.G.ids)}</select><label class="f" for="si">Кто заменит</label><select id="si">${opt(list)}</select>${mixWhy}${mixActs("Заменить")}`,
      () => mixRun({ type: "sub", s, g, out: +$("#so", dlg).value, in: +$("#si", dlg).value, why: why(), needWhy: true }, "Игрок заменён"));
  }
}

// Выбор групп для скачивания. Значение отметки: номер раздела группы в D.sections.
function mixSaveBody(kind) {
  const S = D.sections[sec], now = picked || (S.kind === "mix" && view === "games" ? [sec] : D.now.states.map(x => D.now.at + 1 + x.g));
  return `<div class="stgs">${D.stages.slice().reverse().map(I => `<fieldset class="stgp"><legend>${I.name}</legend>${I.states.length > 1 ? '<button class="all" data-d="stage"></button>' : ""}<div class="gs">${I.states.map(x => {
    const i = I.at + 1 + x.g, off = !pagesOf(D.sections[i], kind).length;
    return `<label class="gchip"><input type="checkbox" name="gs" value="${i}" aria-label="${esc(x.title)}" ${off ? "disabled" : now.includes(i) ? "checked" : ""}><span>${I.final ? "Группа" : letter(x.g)}</span></label>`;
  }).join("")}</div></fieldset>`).join("")}</div>`;
}
const mixSavePicked = () => $$("input[name=gs]:checked", dlg).map(i => +i.value).sort((a, b) => a - b);
function mixSaveStage(b) {
  const l = $$("input:not(:disabled)", b.closest("fieldset")), on = l.some(i => !i.checked);
  l.forEach(i => { i.checked = on; }); mixSaveCount();
}
function mixSaveCount() {
  $$(".stgp .all", dlg).forEach(b => { const l = $$("input:not(:disabled)", b.closest("fieldset")); b.hidden = !l.length; b.textContent = l.every(i => i.checked) ? "Снять все" : "Выбрать все"; });
  const n = mixSavePicked().length, b = $("[data-d=mix]", dlg);
  b.disabled = !n; b.textContent = n ? `Скачать: ${n}` : "Выберите группы";
}
