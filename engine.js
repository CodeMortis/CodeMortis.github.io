"use strict";
// Правила турниров. Сетка не хранится: она каждый раз вычисляется из настроек и внесённых счетов (t.res).
// t = {id, name, format, teams, third, reset, draws, rounds, group:{fmt,size,adv,rounds}, po, res}
// res[ключ] = [команда A, команда B, счёт A, счёт B, время]. Счёт действителен, пока в матче те же команды.
// live[ключ] = [команда A, команда B, "010"]: матч идёт, цифра это сторона, взявшая раунд. В таблицы попадает только res.
// bo: до скольких побед играют матч (1, 2, 3), 0 значит счёт очками. Mixer всегда до двух побед.
const FORMATS = { se: "Single Elimination", de: "Double Elimination", rr: "Round Robin", sw: "Swiss", gp: "Группы + плей-офф", mx: "Mixer" };
const SIZES = [8, 16, 32, 64, 128];
const letter = i => i < 26 ? String.fromCharCode(65 + i) : letter(Math.floor(i / 26) - 1) + letter(i % 26);

const BYE = -1; // пустое место в сетке: соперник проходит дальше без игры

function swissMax(n) { return n <= 4 ? n - 1 : Math.floor(Math.min(n / 2, Math.log2(n) + 2)); }
// У турниров, созданных до появления bo, матч идёт до двух побед, а с ничьими счёт вносится очками
const goalOf = t => t.format === "mx" ? 2 : t.bo == null ? (t.draws ? 0 : 2) : t.bo;
const tally = seq => { const n = [0, 0]; for (const c of seq || "") n[+c]++; return n; };

// Допустимое число участников. Пустая строка: число подходит.
function countError(format, n) {
  const range = (lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
  if (format === "mx") return range(6, 999) && n !== 7 && n !== 8 ? "" : "Для Mixer нужно 6 игроков или от 9 до 999: из 7 или 8 неполную группу добрать некем.";
  if (format === "gp") return SIZES.includes(n) ? "" : "Для групп с плей-офф нужно 8, 16, 32, 64 или 128 команд.";
  if (format === "sw") return range(4, 128) && n % 2 === 0 ? "" : "Для Swiss нужно чётное число команд от 4 до 128.";
  const lo = format === "de" ? 3 : 2, hi = format === "rr" ? 999 : 128;
  return range(lo, hi) ? "" : `Число команд должно быть от ${lo} до ${hi}.`;
}

// Места сетки на вылет. Если команд не степень двойки, лишние места первого раунда пустые и достаются в пару сильнейшим.
const bracketSize = n => 2 ** Math.ceil(Math.log2(n));
function bracketSlots(ids) {
  let i = 0;
  return seedOrder(bracketSize(ids.length)).map(seed => seed < ids.length ? ids[i++] : BYE);
}

// Порядок команд по местам в сетке: draw = list | seed | random
function drawTeams(names, cfg, draw) {
  if (cfg.format === "mx") return names.slice(); // посев Mixer задаётся по этапам, см. mixer.js
  if (draw === "random") return shuffle(names);
  if (draw !== "seed" || cfg.format === "rr") return names.slice();
  const n = names.length;
  let order;
  if (cfg.format === "gp") order = snakeOrder(n, cfg.group.size);
  else if (cfg.format === "sw") order = names.map((_, i) => i % 2 ? n / 2 + (i - 1) / 2 : i / 2);
  else order = seedOrder(bracketSize(n)).filter(x => x < n);
  return order.map(i => names[i]);
}

function result(t, m) {
  const x = t.res[m.k];
  if (!x || x[0] !== m.a || x[1] !== m.b) {
    const l = t.live && t.live[m.k];
    if (l && l[0] === m.a && l[1] === m.b) m.live = l[2];
    return m;
  }
  m.sa = x[2]; m.sb = x[3]; m.at = x[4]; m.done = true;
  if (m.sa !== m.sb) { m.w = m.sa > m.sb ? m.a : m.b; m.l = m.sa > m.sb ? m.b : m.a; }
  return m;
}

function emptyRow(i) { return { t: i, p: 0, w: 0, d: 0, l: 0, f: 0, g: 0, pts: 0 }; }
function addScore(row, own, opp) {
  row.p++; row.f += own; row.g += opp;
  if (own > opp) { row.w++; row.pts += 3; } else if (own === opp) { row.d++; row.pts++; } else row.l++;
}
function cmpRows(x, y) { return y.pts - x.pts || (y.f - y.g) - (x.f - x.g) || y.f - x.f; }
function standings(ids, results) {
  const map = new Map(ids.map(i => [i, emptyRow(i)]));
  for (const [a, b, sa, sb] of results) { addScore(map.get(a), sa, sb); addScore(map.get(b), sb, sa); }
  const rows = [...map.values()].sort((x, y) => cmpRows(x, y) || x.t - y.t);
  rows.forEach((r, i) => { r.place = i && !cmpRows(rows[i - 1], r) ? rows[i - 1].place : i + 1; });
  return rows;
}

// ---------- Таблицы: Round Robin и Swiss ----------
const pageOf = (list, i, size) => list.slice(i * size, (i + 1) * size);

function leagueSections(D, L, name) {
  const pre = name ? name + ": " : "";
  const n = L.ids.length, small = L.kind === "rr" && n <= 8, pages = Math.ceil(n / 8);
  D.sections.push({
    title: pre + "таблица", stage: name || "", short: "Таблица", kind: "table", count: pages + small,
    page: i => small && i === 1 ? { type: "cross", title: pre + "результаты", L }
      : { type: "table", title: pre + "таблица", rows: pageOf(L.table, i, 8), adv: L.adv, off: i * 8 }
  });
  for (let r = 0; r < L.nRounds; r++) D.sections.push({
    title: pre + "тур " + (r + 1), stage: name || "", short: "Тур " + (r + 1), kind: "round", count: pages,
    page: i => ({ type: "round", title: pre + "тур " + (r + 1), ms: pageOf(L.round(r), i, 4), rest: i === pages - 1 ? L.rest(r) : null })
  });
}

function roundRobin(t, D, pre, ids, name) {
  const n = ids.length, half = Math.floor(n / 2);
  const nRounds = rrRounds(n), total = n * (n - 1) / 2, base = D.num;
  const res = D.byStage[pre] || [];
  const L = {
    kind: "rr", ids, nRounds, total, played: res.length, res,
    round(r) {
      const out = [];
      for (let i = 0; i < n / 2; i++) {
        const p = rrPair(n, r, i);
        if (p) out.push(result(t, { k: `${pre}_r${r}i${i}`, a: ids[p[0]], b: ids[p[1]], n: base + r * half + out.length + 1, label: (name ? name + ", " : "") + "тур " + (r + 1), draw: t.draws }));
      }
      return out;
    },
    rest(r) { return n % 2 ? ids[r] : null; }
  };
  D.num += total;
  L.table = standings(ids, res);
  L.done = res.length === total;
  D.finders[pre] = k => { const r = +k.match(/_r(\d+)/)[1]; return L.round(r).find(m => m.k === k); };
  D.open.push(limit => {
    const out = [];
    for (let r = 0; r < nRounds && out.length < limit; r++) for (const m of L.round(r)) if (!m.done && out.length < limit) out.push(m);
    return out;
  });
  return L;
}

function pairSwiss(order, met) {
  const left = order.slice(), out = [];
  let steps = 0;
  (function go() {
    if (!left.length) return true;
    if (++steps > 20000) return false;
    const a = left.shift();
    for (let i = 0; i < left.length; i++) {
      const b = left[i];
      if (met.has(a + "-" + b)) continue;
      left.splice(i, 1); out.push([a, b]);
      if (go()) return true;
      out.pop(); left.splice(i, 0, b);
    }
    left.unshift(a);
    return false;
  })();
  if (out.length * 2 === order.length) return out;
  return order.flatMap((x, i) => i % 2 ? [] : [[x, order[i + 1]]]);
}

function swiss(t, D, pre, ids, nRounds, name) {
  const half = ids.length / 2, met = new Set(), valid = [], rounds = [], base = D.num;
  let order = ids, ready = true;
  for (let r = 0; r < nRounds; r++) {
    const pairs = ready ? pairSwiss(order, met) : null, ms = [];
    for (let i = 0; i < half; i++) {
      const [a, b] = pairs ? pairs[i] : [null, null];
      const m = result(t, { k: `${pre}_r${r}i${i}`, a, b, n: base + r * half + i + 1, label: (name ? name + ", " : "") + "тур " + (r + 1), draw: t.draws, ha: "после тура " + r, hb: "после тура " + r });
      if (pairs) { met.add(a + "-" + b); met.add(b + "-" + a); }
      if (m.done) valid.push(t.res[m.k]);
      D.add(m); ms.push(m);
    }
    rounds.push(ms);
    if (ready) { ready = ms.every(m => m.done); order = standings(ids, valid).map(x => x.t); }
  }
  D.num += nRounds * half;
  D.open.push(limit => rounds.flat().filter(m => m.a != null && !m.done).slice(0, limit));
  return { kind: "sw", ids, nRounds, total: nRounds * half, played: valid.length, res: valid, table: standings(ids, valid), done: ready, round: r => rounds[r], rest: () => null };
}

// ---------- Сетки на вылет ----------
function roundName(size, r, K) {
  const left = K - r;
  return left === 1 ? "Финал" : left === 2 ? "Полуфинал" : left === 3 ? "Четвертьфинал" : "1/" + 2 ** (left - 1) + " финала";
}

function elimination(t, D, pre, ent, kind, name) {
  const n = ent.length, K = Math.log2(n), U = [], L = [], all = [], de = kind === "de";
  const cap = name ? name + ": " : "";
  const side = (src, win) => !src ? null : win ? src.w : src.l;
  const make = (k, label, s1, w1, s2, w2, a, b) => {
    const m = { k: `${pre}_${k}`, label: cap + label, s1, w1, s2, w2, a: s1 ? side(s1, w1) : a, b: s2 ? side(s2, w2) : b };
    if (m.a === undefined) m.a = null;
    if (m.b === undefined) m.b = null;
    if (m.a !== BYE && m.b !== BYE) return result(t, m);
    m.bye = true; m.w = m.a === BYE ? m.b : m.a; m.l = BYE; m.done = m.w != null;
    return m;
  };
  for (let r = 0; r < K; r++) {
    U.push([]);
    for (let i = 0; i < n >> (r + 1); i++) {
      const label = de ? (r === K - 1 ? "финал верхней сетки" : "верхняя сетка, раунд " + (r + 1)) : roundName(n, r, K).toLowerCase();
      U[r].push(r ? make(`u${r}i${i}`, label, U[r - 1][2 * i], true, U[r - 1][2 * i + 1], true)
        : make(`u0i${i}`, label, null, 0, null, 0, ent[2 * i], ent[2 * i + 1]));
    }
  }
  let third = null, gf = null, gf2 = null;
  if (de) {
    const R = 2 * (K - 1);
    for (let r = 0; r < R; r++) {
      const j = r >> 1, cnt = n >> (j + 2), label = r === R - 1 ? "финал нижней сетки" : "нижняя сетка, раунд " + (r + 1);
      L.push([]);
      for (let i = 0; i < cnt; i++) {
        if (!r) L[r].push(make(`l0i${i}`, label, U[0][2 * i], false, U[0][2 * i + 1], false));
        else if (r % 2 === 0) L[r].push(make(`l${r}i${i}`, label, L[r - 1][2 * i], true, L[r - 1][2 * i + 1], true));
        else {
          // проигравшие верхней сетки приходят в обратном порядке или со сдвигом, чтобы реже были повторные встречи
          const x = j % 2 ? (i + (cnt >> 1)) % cnt : cnt - 1 - i;
          L[r].push(make(`l${r}i${i}`, label, U[j + 1][x], false, L[r - 1][i], true));
        }
      }
    }
    gf = make("g0", "гранд-финал", U[K - 1][0], true, L[R - 1][0], true);
    if (t.reset && gf.done && gf.w === gf.b) gf2 = make("g1", "повторный гранд-финал", null, 0, null, 0, gf.a, gf.b);
    all.push(...U[0], ...L[0]);
    for (let j = 0; j < K - 1; j++) all.push(...U[j + 1], ...L[2 * j + 1], ...(L[2 * j + 2] || []));
    all.push(gf); if (gf2) all.push(gf2);
  } else {
    if (t.third && K > 1) third = make("t", "матч за третье место", U[K - 2][0], false, U[K - 2][1], false);
    U.forEach((ms, r) => { if (r === K - 1 && third) all.push(third); all.push(...ms); });
  }
  for (const m of all) if (!m.bye) { m.n = ++D.num; D.add(m); }
  // если предыдущий матч пропущен из-за пустого места, подсказка ведёт к матчу до него
  const hint = (s, w) => !s.bye ? (w ? "Победитель М" : "Проигравший М") + s.n : s.a === BYE ? s.s2 && hint(s.s2, s.w2) : s.s1 && hint(s.s1, s.w1);
  for (const m of all) {
    if (m.s1) m.ha = hint(m.s1, m.w1);
    if (m.s2) m.hb = hint(m.s2, m.w2);
    if (!m.s1 && m.a == null) m.ha = m.hb = "Из групп";
  }
  D.open.push(limit => all.filter(m => !m.bye && m.a != null && m.b != null && !m.done).slice(0, limit));

  // Сетки целиком для экрана, без деления на страницы
  const tree = (title, sep, rounds, names, extra) => ({ name: [name, title].filter(Boolean).join(", ").replace(/, (.)/, (_, c) => ", " + c.toLowerCase()), sep: sep || name || "", extra: extra || null,
    cols: rounds.map((ms, r) => ({ ms, title: names(r)[0], short: names(r)[1] })).filter(c => c.ms.some(m => !m.bye)) });
  const nth = (r, last, end) => r === last ? [end, "Финал"] : ["Раунд " + (r + 1), String(r + 1)];
  D.trees = de ? [tree("Верхняя сетка", "Верхняя", U, r => nth(r, K - 1, "Финал верхней")), tree("Нижняя сетка", "Нижняя", L, r => nth(r, L.length - 1, "Финал нижней")),
    tree("Гранд-финал", "", [[gf]].concat(gf2 ? [[gf2]] : []), r => r ? ["Повторный", "Повторный"] : ["Гранд-финал", "Гранд-финал"])]
    : [tree("", "", U, r => [roundName(n, r, K), r === K - 1 ? "Финал" : "1/" + 2 ** (K - r - 1)], third)];

  // Страницы для картинок: не больше 8 команд. Блоки раундов отсчитываются от финала, поэтому последняя страница всегда самая полная.
  const blocks = (rounds, len, teams, title, names) => {
    const first = rounds.length % len || len;
    for (let from = 0; from < rounds.length;) {
      const to = from ? from + len : first, last = to - 1, cols = rounds.slice(from, to);
      const per = Math.max(1, Math.floor(8 / teams(to - from))), roots = rounds[last].length;
      const isEnd = to === rounds.length, f = from;
      D.sections.push({
        title: title(f, last), stage: name || "", short: title(f, last).slice(cap.length).replace("верхняя сетка", "верх").replace("нижняя сетка", "низ"), kind: "tree", count: Math.ceil(roots / per),
        page: p => ({
          type: "tree", title: title(f, last),
          cols: cols.map((ms, c) => {
            const q = ms.length / roots;
            return { title: names(f + c), ms: ms.slice(p * per * q, (p + 1) * per * q) };
          }),
          extra: isEnd && third ? third : null
        })
      });
      from = to;
    }
  };
  if (de) {
    const un = r => r === K - 1 ? "Финал верхней" : "Раунд " + (r + 1), ln = r => r === 2 * K - 3 ? "Финал нижней" : "Раунд " + (r + 1);
    const span = (a, b) => a === b ? "раунд " + (a + 1) : `раунды ${a + 1}–${b + 1}`;
    blocks(U, 3, s => 2 ** s, (a, b) => `${cap}верхняя сетка, ${span(a, b)}`, un);
    blocks(L, 4, s => s === 4 ? 7 : 3, (a, b) => `${cap}нижняя сетка, ${span(a, b)}`, ln);
    D.sections.push({ title: cap + "гранд-финал", stage: name || "", short: "гранд-финал", kind: "tree", count: 1, page: () => ({ type: "tree", title: cap + "гранд-финал", cols: [{ title: "Гранд-финал", ms: [gf] }].concat(gf2 ? [{ title: "Повторный", ms: [gf2] }] : []) }) });
  } else {
    blocks(U, 3, s => 2 ** s, (a, b) => cap + roundName(n, a, K).toLowerCase() + (a === b ? "" : " – " + roundName(n, b, K).toLowerCase()), r => roundName(n, r, K));
  }

  // Места
  const places = [];
  const put = (team, from, to) => { if (team != null && team !== BYE) places.push({ t: team, from, to: to || from }); };
  const last = de ? (gf2 || gf) : U[K - 1][0];
  put(last.w, 1); put(last.l, 2);
  if (de) {
    let at = 3;
    for (let r = L.length - 1; r >= 0; r--) { const c = L[r].filter(m => !m.bye).length; L[r].forEach(m => put(m.l, at, at + c - 1)); at += c; }
  } else {
    if (third) { put(third.w, 3); put(third.l, 4); }
    for (let r = K - 2; r >= 0; r--) if (!(third && r === K - 2)) { const c = U[r].length; U[r].forEach(m => put(m.l, c + 1, c + U[r].filter(x => !x.bye).length)); }
  }
  return { places, done: !!last.done && (!third || !!third.done), champion: last.w };
}

// ---------- Сборка ----------
function derive(t) {
  if (t.format === "mx") return deriveMixer(t);
  const D = { t, sections: [], num: 0, finders: {}, open: [], byStage: {}, keys: new Map() };
  D.add = m => D.keys.set(m.k, m);
  for (const k in t.res) { const s = k.slice(0, k.indexOf("_")); (D.byStage[s] ||= []).push(t.res[k]); }
  const ids = t.teams.map((_, i) => i);
  let places = [], done = false, champions = [];
  const byTable = L => {
    places = L.table.map(r => ({ t: r.t, from: r.place, to: r.place }));
    done = L.done; champions = L.table.filter(r => r.place === 1).map(r => r.t);
  };
  if (t.format === "rr" || t.format === "sw") {
    const L = t.format === "rr" ? roundRobin(t, D, "", ids) : swiss(t, D, "", ids, t.rounds);
    leagueSections(D, L); D.leagues = [L]; byTable(L);
  } else {
    let ent = t.format === "gp" ? ids : bracketSlots(ids), name = "", pre = "", kind = t.format, rest = [];
    if (kind === "gp") {
      const { fmt, size, adv, rounds } = t.group, G = ids.length / size;
      D.leagues = [];
      for (let g = 0; g < G; g++) {
        const part = ids.slice(g * size, (g + 1) * size), nm = "Группа " + letter(g);
        const L = fmt === "rr" ? roundRobin(t, D, "g" + g, part, nm) : swiss(t, D, "g" + g, part, rounds, nm);
        L.adv = adv; L.name = nm; D.leagues.push(L); leagueSections(D, L, nm);
      }
      D.groupsDone = D.leagues.every(L => L.done);
      // adv секций сетки, в каждой по одной команде от группы: A1-B2, C1-D2 | A2-B1, C2-D1
      const T = seedOrderSpread(adv);
      ent = [];
      for (let s = 0; s < adv; s++) for (let g = 0; g < G; g++) {
        const tier = g % 2 ? adv - 1 - T[s] : T[s];
        ent.push(D.groupsDone ? D.leagues[g].table[tier].t : null);
      }
      if (D.groupsDone) for (let j = adv; j < size; j++) for (const L of D.leagues) rest.push({ t: L.table[j].t, from: j * G + 1, to: (j + 1) * G });
      name = "Плей-офф"; pre = "p"; kind = t.po;
    }
    D.playoffAt = D.sections.length;
    const E = elimination(t, D, pre, ent, kind, name);
    places = E.places.concat(rest); done = E.done; if (done) champions = [E.champion];
  }
  D.done = done; D.champions = done ? champions : [];
  D.places = places;
  D.find = k => D.keys.get(k) || (D.finders[k.slice(0, k.indexOf("_"))] || (() => null))(k);
  D.isValid = k => { const m = D.keys.get(k); return m ? !!m.done : !!D.finders[k.slice(0, k.indexOf("_"))]; };
  D.stats = () => {
    const rows = ids.map(emptyRow);
    for (const k in t.res) if (D.isValid(k)) { const [a, b, x, y] = t.res[k]; addScore(rows[a], x, y); addScore(rows[b], y, x); }
    return rows;
  };
  D.played = () => D.stats().reduce((x, r) => x + r.p, 0) / 2;
  D.next = limit => { let out = []; for (const f of D.open) { if (out.length >= limit) break; out = out.concat(f(limit - out.length)); } return out; };
  return D;
}

// Перестановка с разворотом битов: первые и вторые места одной группы попадают в разные половины сетки
function seedOrderSpread(n) {
  let a = [0];
  while (a.length < n) a = a.map(x => x * 2).concat(a.map(x => x * 2 + 1));
  return a;
}

// Внести (score = [a, b]) или убрать (null) счёт. Возвращает новые res, число сбрасываемых матчей и готовый расчёт D, если его можно взять.
// before: расчёт текущего турнира, если он уже есть. Время первого ввода при правке сохраняется.
function applyScore(t, k, score, before) {
  const m = (before || derive(t)).find(k), res = { ...t.res }, old = m.done && res[k];
  if (score) res[k] = [m.a, m.b, score[0], score[1], old ? old[4] : Date.now()]; else delete res[k];
  const D = derive({ ...t, res });
  let lost = 0;
  for (const x in res) if (x !== k && !D.isValid(x)) { delete res[x]; lost++; }
  return { res, lost, D: lost ? null : D };
}

const pageMatches = P => P.ms || (P.cols ? P.cols.flatMap(c => c.ms).concat(P.extra || []) : []);
// Раздел и страница, на которых находится матч
function locate(D, k) {
  for (let s = 0; s < D.sections.length; s++) {
    const S = D.sections[s];
    if (S.kind === "table") continue;
    if (S.kind === "round") {
      const key = k.match(/^(.*)_r(\d+)i/);
      if (!key || S.title !== (key[1] ? "Группа " + letter(+key[1].slice(1)) + ": " : "") + "тур " + (+key[2] + 1)) continue;
    }
    for (let p = 0; p < S.count; p++) {
      if (pageMatches(S.page(p)).some(m => m.k === k)) return [s, p];
    }
  }
  return null;
}
function lastKey(t) { let best = null, at = -1; for (const k in t.res) if (t.res[k][4] >= at) { at = t.res[k][4]; best = k; } return best; }
