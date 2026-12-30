"use strict";
// Формат Mixer: игроки, группы по 6, в группе 10 матчей 3 на 3 со всеми разбиениями, трое лучших проходят дальше.
// t.mx = {org, finished, out:[заменённые], stages:[{seeding, start, groups}], log}
// группа = {start, ids, kind: main | wait | extra, add, src, ms:[[a,b] x 10] | null, adj:{игрок: +0,5}}
// Счета лежат в t.res, как у остальных форматов: [A, B, раунды A, раунды B, время, порядок раундов, изменён].
// Баллы нигде не хранятся: они каждый раз считаются из счетов и adj.
const MIX = 6, MIX_TOP = 3;
const mixKey = (s, g, i) => `m${s}g${g}_r${i}`;
const mixNum = x => String(x).replace(".", ",");
const mixNames = (t, ids) => ids.map(i => t.teams[i]).join(", ");

function mixSplitGroups(ids, seeding) {
  const list = seeding === "random" ? shuffle(ids) : ids.slice().sort((a, b) => a - b), out = [];
  for (let i = 0; i < list.length; i += MIX) {
    const part = list.slice(i, i + MIX), full = part.length === MIX;
    out.push({ start: part, ids: part.slice(), kind: full ? "main" : "wait", add: [], src: [], ms: full ? mixMatches(part) : null, adj: {} });
  }
  return { seeding, start: ids.slice(), groups: out };
}
function mixStart(t, seeding, org) {
  return { org: org || "Организатор", finished: false, out: [], log: [], stages: [mixSplitGroups(t.teams.map((_, i) => i), seeding)] };
}

// Начисления группы: по одному баллу каждому игроку команды за выигранный раунд матча
function mixLedgerOf(t, s, g) {
  const G = t.mx.stages[s].groups[g], out = [];
  (G.ms || []).forEach(([a, b], i) => {
    const r = t.res[mixKey(s, g, i)];
    if (!r) return;
    [[a, r[2], "0"], [b, r[3], "1"]].forEach(([team, won, mark]) => {
      const at = r[5] ? [...r[5]].map((c, j) => c === mark ? j + 1 : 0).filter(Boolean) : Array(won).fill(null);
      at.forEach(round => team.forEach(p => out.push({ t: p, match: i, round, pts: 1, src: "auto" })));
    });
  });
  for (const p in G.adj) out.push({ t: +p, match: null, round: null, pts: G.adj[p], src: "manual" });
  return out;
}
function mixGroup(t, s, g) {
  const G = t.mx.stages[s].groups[g], pts = new Map(G.ids.map(p => [p, 0]));
  for (const x of mixLedgerOf(t, s, g)) if (pts.has(x.t)) pts.set(x.t, pts.get(x.t) + x.pts);
  const played = G.ms ? G.ms.filter((_, i) => t.res[mixKey(s, g, i)]).length : 0;
  const rows = mixRank([...pts].map(([p, n]) => ({ t: p, pts: n }))), full = !!G.ms && played === 10, tie = full ? mixTie(rows) : null;
  return { G, s, g, rows, played, full, tie, ok: full && !tie, top: full && !tie ? rows.slice(0, MIX_TOP).map(r => r.t) : [], losers: full && !tie ? rows.slice(MIX_TOP) : [] };
}
// Ничья на границе тройки без учёта +0,5: кто спорит и за сколько мест
function mixRawTie(t, s, g) {
  const G = t.mx.stages[s].groups[g], stages = [];
  stages[s] = { groups: [] }; stages[s].groups[g] = Object.assign({}, G, { adj: {} });
  return JSON.stringify(mixGroup({ res: t.res, mx: { stages } }, s, g).tie);
}
// Проигравшие групп src, которые сейчас никуда не проходят и нигде не играют
function mixPool(t, states, src, skip) {
  const pool = new Map(), busy = new Set(t.mx.out);
  states.forEach(x => { if (x.g !== skip) (x.ok ? x.top : x.G.ids).forEach(p => busy.add(p)); });
  src.forEach(g => states[g].losers.forEach(r => pool.set(r.t, r)));
  return [...pool.values()].filter(r => !busy.has(r.t));
}

// Что этапу нужно от организатора: ничья, добор, дополнительная группа, следующий этап, завершение. null: группы ещё играют
function mixPending(t, s, states) {
  states = states || t.mx.stages[s].groups.map((_, g) => mixGroup(t, s, g));
  const tie = states.find(x => x.tie);
  if (tie) return { type: "tie", s, g: tie.g, ids: tie.tie.ids, need: tie.tie.need };
  const main = states.filter(x => x.G.kind === "main"), wait = states.find(x => x.G.kind === "wait"), ready = states.filter(x => x.ok).map(x => x.g);
  if (!main.every(x => x.ok)) return null;
  if (wait && !wait.G.ms) {
    const need = MIX - wait.G.ids.length, pool = mixPool(t, states, ready);
    return { type: "wait", s, g: wait.g, count: need, src: ready, pool, pick: mixTop(pool, need) };
  }
  if (states.length > 1 && states.length % 2 && !states.some(x => x.G.kind === "extra")) {
    const pool = mixPool(t, states, ready), pick = mixTop(pool, MIX);
    if (pick) return { type: "extra", s, g: states.length, count: MIX, src: ready, pool, pick };
  }
  if (!states.every(x => x.ok)) return null;
  return { type: states.length === 1 ? "finish" : "next", s };
}

// После правки счёта: убрать доборы и этапы, которые больше не следуют из результатов
function mixPrune(t) {
  const mx = t.mx, wipe = (s, g) => { let n = 0; for (let i = 0; i < 10; i++) if (t.res[mixKey(s, g, i)]) { delete t.res[mixKey(s, g, i)]; n++; } return n; };
  let lost = 0;
  for (let s = 0; s < mx.stages.length; s++) {
    const S = mx.stages[s];
    for (let g = 0; g < S.groups.length; g++) {
      const G = S.groups[g];
      if (!G.add.length) continue;
      const states = S.groups.map((_, i) => mixGroup(t, s, i)), all = new Map();
      G.src.forEach(i => { if (states[i]) states[i].losers.forEach(r => all.set(r.t, r.pts)); });
      // выбранных раньше и ушедших на замену не считаем
      const gone = new Set(mx.out);
      S.groups.forEach((X, i) => { if (i !== g && !G.src.includes(i)) X.ids.concat(X.add).forEach(p => gone.add(p)); (X.subs || []).forEach(p => gone.add(p)); });
      G.src.forEach(i => { if (states[i]) states[i].top.forEach(p => { gone.add(p); all.delete(p); }); });
      const rest = [...all].filter(([p]) => !G.add.includes(p) && !gone.has(p)).map(x => x[1]);
      const good = G.src.every(i => states[i] && states[i].ok) && G.add.every(p => all.has(p)) && Math.max(-1, ...rest) <= Math.min(...G.add.map(p => all.get(p)));
      if (good) continue;
      lost += wipe(s, g);
      if (G.kind === "extra") S.groups.splice(g--, 1); else Object.assign(G, { ids: G.start.slice(), add: [], src: [], ms: null, adj: {}, subs: [] });
    }
    if (mx.stages[s + 1]) {
      const states = S.groups.map((_, g) => mixGroup(t, s, g)), p = mixPending(t, s, states), sort = a => a.slice().sort((x, y) => x - y).join();
      if (!p || p.type !== "next" || sort(states.flatMap(x => x.top)) !== sort(mx.stages[s + 1].start)) {
        for (let q = s + 1; q < mx.stages.length; q++) mx.stages[q].groups.forEach((_, g) => { lost += wipe(q, g); });
        mx.stages.length = s + 1;
      }
    }
    const active = {};
    S.groups.forEach((_, g) => { const x = mixGroup(t, s, g); (x.ok ? x.top : x.G.ids).forEach(p => { active[p] = (active[p] || 0) + 1; }); });
    const twice = Object.keys(active).find(p => active[p] > 1);
    if (twice) return { err: `${t.teams[twice]} уже играет в другой группе этого этапа, и с такой правкой окажется в двух сразу.` };
  }
  return { lost };
}

// Все изменения турнира идут отсюда. Исходный t не меняется: возвращаются новые res и mx, число сброшенных матчей или err.
function mixAct(t0, act) {
  const t = Object.assign({}, t0, { res: Object.assign({}, t0.res), mx: JSON.parse(JSON.stringify(t0.mx)) }), mx = t.mx, now = Date.now();
  const log = (type, what, why) => mx.log.unshift({ at: now, who: mx.org, type, what, why: why || "" });
  const where = (s, g) => mx.stages[s].start.length === MIX ? "Финальная группа" : `Этап ${s + 1}, группа ${letter(g)}`, S = act.s != null ? mx.stages[act.s] : null, G = S && S.groups[act.g];
  if (mx.finished) return { err: "Турнир завершён, менять его уже нельзя." };
  if (act.needWhy && !(act.why || "").trim()) return { err: "Напишите обоснование." };
  let lost = 0;
  if (act.type === "score") {
    const [a, b] = G.ms[act.i], k = mixKey(act.s, act.g, act.i), old = t.res[k], [x, y] = act.v;
    if (Math.max(x, y) !== 2 || Math.min(x, y) > 1 || Math.min(x, y) < 0) return { err: "В матче до двух побед возможен счёт 2:0, 2:1, 1:2 или 0:2." };
    if (old && old[2] === x && old[3] === y && !act.rounds) return { res: t0.res, mx: t0.mx, lost: 0 };
    t.res[k] = [a.join("-"), b.join("-"), x, y, old ? old[4] : now, act.rounds || "", !!old]; // время первого ввода при правке сохраняется
    if (old && (old[2] !== x || old[3] !== y)) {
      log("Изменён исход матча", `${where(act.s, act.g)}, раунд турнира ${act.i + 1}: ${mixNames(t, a)} против ${mixNames(t, b)}, было ${old[2]}:${old[3]}, стало ${x}:${y}`, act.why);
      // решение по ничьей остаётся в силе, если после правки спорят те же игроки за те же места
      if (Object.keys(G.adj).length && mixRawTie(t0, act.s, act.g) !== mixRawTie(t, act.s, act.g)) { G.adj = {}; log("Сняты +0,5 балла", `${where(act.s, act.g)}: исход матча изменился, баллы пересчитаны`); }
      const r = mixPrune(t); if (r.err) return r; lost = r.lost;
    }
  } else if (act.type === "tie") {
    const p = mixGroup(t, act.s, act.g).tie;
    if (!p || act.ids.length !== p.need || !act.ids.every(i => p.ids.includes(i))) return { err: "Выберите ровно столько игроков, сколько мест осталось." };
    act.ids.forEach(i => { G.adj[i] = (G.adj[i] || 0) + 0.5; });
    log("+0,5 балла", `${where(act.s, act.g)}: ${mixNames(t, act.ids)}`, act.why);
  } else if (act.type === "wait" || act.type === "extra") {
    const p = mixPending(t, act.s);
    if (!p || p.type !== act.type || !p.pick) return { err: "Добор сейчас недоступен." };
    if (act.ids.length !== p.pick.need || !act.ids.every(i => p.pick.tie.includes(i))) return { err: "Выберите ровно столько игроков, сколько мест осталось." };
    if (p.pick.need && !(act.why || "").trim()) return { err: "Напишите обоснование." };
    const add = p.pick.sure.concat(act.ids);
    if (act.type === "wait") Object.assign(S.groups[p.g], { ids: S.groups[p.g].start.concat(add), add, src: p.src });
    else S.groups.push({ start: [], ids: add.slice(), kind: "extra", add, src: p.src, ms: null, adj: {} });
    S.groups[p.g].ms = mixMatches(S.groups[p.g].ids);
    log(act.type === "wait" ? "Добор в группу" : "Дополнительная группа", `${where(act.s, p.g)}: ${mixNames(t, add)}`, act.why || "По наибольшему числу баллов");
  } else if (act.type === "next") {
    const s = mx.stages.length - 1, p = mixPending(t, s);
    if (!p || p.type !== "next") return { err: "Этап ещё не закончен." };
    mx.stages.push(mixSplitGroups(mx.stages[s].groups.flatMap((_, g) => mixGroup(t, s, g).top), act.seeding));
    log("Новый этап", mx.stages[s + 1].start.length === MIX ? "Финальная группа" : `Этап ${s + 2}, посев ${act.seeding === "random" ? "случайный" : "по списку"}`);
  } else if (act.type === "sub") {
    if (!mixSubs(t).includes(act.in) || !G.ids.includes(act.out)) return { err: "Этого игрока нельзя поставить на замену." };
    const x = mixGroup(t, act.s, act.g); if (!G.ms || x.full) return { err: "В этой группе уже сыграны все матчи." };
    G.ids[G.ids.indexOf(act.out)] = act.in; (G.subs = G.subs || []).push(act.in); mx.out.push(act.out);
    G.ms.forEach((m, i) => { if (!t.res[mixKey(act.s, act.g, i)]) m.forEach(team => { const j = team.indexOf(act.out); if (j >= 0) team[j] = act.in; }); });
    log("Замена игрока", `${where(act.s, act.g)}: вместо ${t.teams[act.out]} играет ${t.teams[act.in]}`, act.why);
  } else if (act.type === "guest") {
    if (!G.ids.includes(act.out)) return { err: "Этого игрока нет в группе." };
    if (G.ms === null || mixGroup(t, act.s, act.g).full) return { err: "В этой группе уже сыграны все матчи." };
    if (mixSubs(t).length > 0) return { err: "Сначала выберите замену среди проигравших." };
    if (!act.who.trim()) return { err: "Напишите, кто выходит на замену." };
    log("Замена от организатора", where(act.s, act.g) + ": под ником " + t.teams[act.out] + " играет " + act.who.trim(), act.why);
  } else if (act.type === "finish") {
    const s = mx.stages.length - 1, p = mixPending(t, s);
    if (!p || p.type !== "finish") return { err: "Финальная группа ещё не закончена." };
    mx.finished = true; log("Турнир завершён", `Победители: ${mixNames(t, mixGroup(t, s, 0).top)}`);
  }
  return { res: t.res, mx, lost };
}

// Кого можно поставить на замену: проигравшие, которые сейчас нигде не играют
function mixSubs(t) {
  const lost = new Set(), last = t.mx.stages.length - 1;
  t.mx.stages.forEach((S, s) => S.groups.forEach((_, g) => mixGroup(t, s, g).losers.forEach(r => lost.add(r.t))));
  t.mx.stages[last].groups.forEach((_, g) => { const x = mixGroup(t, last, g); (x.ok ? x.top : x.G.ids).forEach(p => lost.delete(p)); });
  t.mx.out.forEach(p => lost.delete(p));
  return [...lost];
}

function deriveMixer(t) {
  const mx = t.mx, D = { t, sections: [], num: 0, keys: new Map(), done: mx.finished, champions: [], places: [], stages: [] }, open = [];
  mx.stages.forEach((S, s) => {
    const states = S.groups.map((_, g) => mixGroup(t, s, g)), final = S.start.length === MIX, name = final ? "Финал" : "Этап " + (s + 1);
    const info = { s, name, final, states, pending: mixPending(t, s, states), last: s === mx.stages.length - 1 };
    D.stages.push(info);
    info.at = D.sections.length;
    D.sections.push({ title: name + ": обзор", stage: name, short: "Обзор", kind: "stage", count: 0, info });
    states.forEach((x, g) => {
      const title = final ? "Финальная группа" : `${name}, группа ${letter(g)}`;
      const ms = (x.G.ms || []).map(([a, b], i) => {
        const m = result(t, { k: mixKey(s, g, i), a: a.join("-"), b: b.join("-"), A: a, B: b, i, s, g, n: ++D.num, label: `${title[0].toLowerCase() + title.slice(1)}, раунд турнира ${i + 1}`, draw: false });
        const r = t.res[m.k]; if (r) { m.rounds = r[5] || ""; m.edited = !!r[6]; }
        D.keys.set(m.k, m); if (!m.done) open.push(m);
        return m;
      });
      x.ms = ms; x.title = title;
      D.sections.push({ title, stage: name, short: final ? "Группа" : "Группа " + letter(g), kind: "mix", count: 1, state: x, info, page: () => ({ type: "mix", title, x, ms }) });
    });
  });
  D.now = D.stages[D.stages.length - 1];
  D.find = k => D.keys.get(k) || null;
  D.isValid = k => !!(D.keys.get(k) || {}).done;
  D.next = limit => open.slice(0, limit);
  D.played = () => D.num - open.length;
  D.stats = () => {
    const rows = t.teams.map((_, i) => emptyRow(i));
    D.keys.forEach(m => { if (m.done) { m.A.forEach(p => addScore(rows[p], m.sa, m.sb)); m.B.forEach(p => addScore(rows[p], m.sb, m.sa)); } });
    return rows;
  };
  // Места: победители по баллам финала, остальные по этапу, на котором выбыли
  const seen = new Map();
  mx.stages.forEach((S, s) => S.groups.forEach(G => G.start.concat(G.ids, G.add).forEach(p => seen.set(p, s))));
  let from = 1;
  for (let s = mx.stages.length - 1; s >= 0; s--) {
    const who = [...seen].filter(x => x[1] === s).map(x => x[0]), x = D.stages[s];
    if (x.final) {
      if (D.done) {
        x.states[0].rows.forEach(r => { const same = x.states[0].rows.filter(q => q.place === r.place).length; D.places.push({ t: r.t, from: r.place, to: r.place + (r.place > MIX_TOP ? same - 1 : 0) }); });
        const out = who.filter(p => !x.states[0].G.ids.includes(p));
        out.forEach(p => D.places.push({ t: p, from: MIX + 1, to: MIX + out.length }));
        D.champions = x.states[0].top;
      }
    } else if (s < mx.stages.length - 1) who.forEach(p => D.places.push({ t: p, from, to: from + who.length - 1 }));
    from += who.length;
  }
  return D;
}
