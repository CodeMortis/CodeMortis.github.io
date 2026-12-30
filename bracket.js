"use strict";
// Экран «Матчи»: одна лента, которую листают. Сверху липкая строка с раундами, других кнопок нет.
// Сетка на вылет листается вбок по раундам: выбранный раунд стоит плотно, следующие выстраиваются от него.
const CARD = 112, STEP = 124, PAIR = 14, HEAD = 40; // высота матча, шаг, просвет между парами, заголовок раунда

// Кто за кем стоит в сетке. Матчи с пустым местом пропускаем: команда сразу стоит в следующем раунде.
function treeModel(X) {
  const col = new Map(), kids = new Map(), up = new Map(), ready = [], last = X.cols.length - 1;
  X.cols.forEach((c, i) => c.ms.forEach(m => col.set(m, i)));
  const below = m => [m.s1, m.s2].filter(s => s && col.has(s)).flatMap(s => s.bye ? below(s) : [s]);
  const list = [...col.keys()].filter(m => !m.bye);
  list.forEach(m => {
    let k = below(m);
    if (!k.length && col.get(m) && X.cols[col.get(m) - 1].ms.length === 1) k = X.cols[col.get(m) - 1].ms.filter(x => !x.bye); // повторный гранд-финал
    kids.set(m, k); k.forEach(x => up.set(x, m));
  });
  if (X.extra && !X.extra.bye) { list.push(X.extra); col.set(X.extra, last); kids.set(X.extra, []); }
  // Высоты всех матчей, когда выбран раунд b
  function layout(b) {
    const y = new Map(); let at = 0, h = 0;
    const put = m => {
      const k = col.get(m) > b ? kids.get(m).filter(x => col.get(x) >= b) : [];
      if (!k.length) { y.set(m, at); at += STEP; return; }
      k.forEach(put); y.set(m, k.reduce((s, x) => s + y.get(x), 0) / k.length);
      if (k.length > 1) at += PAIR;
    };
    for (let c = last; c >= b; c--) list.forEach(m => { if (col.get(m) === c && m !== X.extra && !y.has(m)) put(m); });
    if (kids.has(X.extra)) y.set(X.extra, y.get(X.cols[last].ms[0]) + STEP + PAIR);
    // прошедшие раунды сложены за своими продолжениями
    for (let c = b - 1; c >= 0; c--) list.forEach(m => { if (col.get(m) === c) { const p = up.get(m), k = kids.get(p); y.set(m, y.get(p) + (k.length > 1 ? (k.indexOf(m) ? 0.3 : -0.3) * STEP : 0)); } });
    y.forEach((v, m) => { if (col.get(m) >= b) h = Math.max(h, v + CARD); });
    return { y, h };
  }
  return { list, col, kids, layout: b => ready[b] ||= layout(b) };
}

// ---------- Матч ----------
// Номер в конце названия не отрезаем: «KGZ Brawlers 12» становится «KGZ Br… 12»
const tailName = s => { const t = (s.match(/\s\d{1,4}$/) || [""])[0]; return `<i>${esc(s.slice(0, s.length - t.length))}</i>${t && `<u>${esc(t)}</u>`}`; };
function matchIn(m) {
  const ok = known(m), goal = goalOf(T), n = !ok ? null : m.done ? [m.sa, m.sb] : goal ? tally(m.live) : null;
  const side = i => {
    const id = i ? m.b : m.a, state = !m.done || m.w == null ? "" : m.w === id ? " won" : " lost";
    const who = id == null ? `<span><i>${esc((i ? m.hb : m.ha) || "")}</i></span>` : (m.A ? (i ? m.B : m.A) : [id]).map(p => `<span>${tailName(T.teams[p])}</span>`).join("");
    const say = ok ? `${sideName(m, i)}: ${m.done ? "счёт " + n[i] + ", исправить" : goal ? "раунд за ними, сейчас " + n[i] : "внести счёт"}` : "Соперник ещё не определён";
    return `<button class="side${state}${id == null ? " tbd" : ""}" data-a="hit" data-k="${m.k}" data-v="${i}" ${ok ? "" : "disabled"} aria-label="${esc(say)}"><b>${who}</b>${n ? `<output>${n[i]}</output>` : ""}</button>`;
  };
  return `<small>М${m.n}${m.k.endsWith("_t") ? ", за 3-е место" : m.A ? `, раунд турнира ${m.i + 1}${m.edited ? ", изменён" : ""}` : ""}${m.live ? ", идёт" : ""}</small><div class="duo">${side(0)}${side(1)}</div>`;
}
const matchBox = m => `<article class="mt${m.A ? " trio" : ""}${m.live ? " live" : ""}" data-m="${m.k}">${matchIn(m)}</article>`;
const deck = ms => `<div class="deck">${ms.map(matchBox).join("")}</div>`;
const boxOf = k => page.querySelector(`[data-m="${k}"]`);

// ---------- Из чего состоит лента ----------
// блок = {title, html() | tree, size: примерная высота, ms(): матчи, secs(): разделы для картинок}, кнопка = {b: блок, col, short, title, sep}
function feedOf() {
  const blocks = [], nav = [], all = D.sections, secs = f => () => all.map((s, i) => f(s) ? i : -1).filter(i => i >= 0);
  const add = (b, short, sep) => { blocks.push(b); if (!b.tree) nav.push({ b, short, title: b.title, sep, ms: b.ms, secs: b.secs }); };
  if (solo(T)) {
    D.stages.forEach(I => {
      I.states.forEach(x => add({ title: x.title, html: () => mixBlock(I, x), size: 330 + x.ms.length * 106, ms: () => x.ms, secs: () => [I.at + 1 + x.g] }, I.final ? "Финал" : letter(x.g), x.g || I.final ? "" : I.name));
      if (I.last) blocks.at(-1).after = mixNeed(I);
    });
    return { blocks, nav };
  }
  const LL = D.leagues || [];
  if (LL.length) {
    const many = LL.length > 1, part = (L, html) => many ? `<div><h3>${L.name}</h3>${html}</div>` : html;
    add({ title: many ? "Таблицы групп" : "Таблица", html: () => `<div class="${many ? "tables" : ""}">${LL.map(L => part(L, leagueTable(L))).join("")}</div>`, size: LL[0].ids.length * 42 * LL.length + 60, ms: () => [], secs: secs(s => s.kind === "table") }, many ? "Таблицы" : "Таблица", "");
    for (let r = 0; r < LL[0].nRounds; r++) {
      const ms = () => LL.flatMap(L => L.round(r));
      add({ title: "Тур " + (r + 1), size: LL.length * LL[0].ids.length / 2 * STEP + 50, ms, secs: secs(s => s.kind === "round" && s.short === "Тур " + (r + 1)),
        html: () => LL.map(L => {
          const list = L.round(r), rest = L.rest(r);
          return part(L, known(list[0]) ? deck(list) + (rest == null ? "" : `<p class="note">Отдыхает: ${esc(T.teams[rest])}</p>`) : `<p class="note">Пары появятся после тура ${r}.</p>`);
        }).join("") }, r + 1, r ? "" : "Тур");
    }
  }
  (D.trees || []).forEach(X => {
    const b = { title: X.name, tree: X };
    blocks.push(b);
    X.cols.forEach((c, i) => nav.push({ b, col: i, short: c.short, title: (X.name ? X.name + ": " : "") + c.title, sep: i ? "" : X.sep,
      ms: () => c.ms.concat(i === X.cols.length - 1 && X.extra || []).filter(m => !m.bye),
      secs: () => { const m = c.ms.find(x => !x.bye), at = m && locate(D, m.k); return at ? [at[0]] : []; } }));
  });
  return { blocks, nav };
}
function leagueTable(L) {
  return `<div class="sheet"><table class="tb"><thead><tr><th>№</th><th>Команда</th><th>И</th><th>В–${T.draws ? "Н–" : ""}П</th><th>Счёт</th><th>О</th></tr></thead><tbody>${L.table.map((r, i) => {
    const up = r.p && (L.adv ? i < L.adv : D.done && D.champions.includes(r.t));
    return `<tr><td><em class="pos${up ? " up" : ""}">${r.p ? r.place : "–"}</em></td><td>${esc(T.teams[r.t])}</td><td>${r.p}</td><td>${r.w}–${T.draws ? r.d + "–" : ""}${r.l}</td><td>${r.f}:${r.g}</td><td>${r.pts}</td></tr>`;
  }).join("")}</tbody></table></div>`;
}

// ---------- Экран ----------
let F = null, spyWait = 0; // лента на экране: blocks, nav, trees, now
const TAPS = { rounds: "Нажмите на команду, когда она выиграет раунд. Удерживайте матч, чтобы внести счёт целиком.", points: "Нажмите на матч, чтобы внести счёт." };
function games() {
  const keep = view === "games" && F && F.t === T ? { top: page.scrollTop, cols: F.trees.map(v => v.b) } : null;
  F = { ...feedOf(), t: T, trees: [], now: null };
  put("games", `${head("Матчи", T.name)}${champ()}${D.done && solo(T) ? "" : `<p class="note tip">${goalOf(T) ? TAPS.rounds : TAPS.points}</p>`}
    ${F.nav.length > 1 ? `<nav class="rounds" aria-label="Раунды">${F.nav.map((x, i) => `${x.sep ? `<span>${esc(x.sep)}</span>` : ""}<button data-a="round" data-v="${i}" aria-label="${esc(x.title)}">${esc(x.short)}</button>`).join("")}</nav>` : ""}
    <div id="feed">${F.blocks.map(b => `<section class="blk">${b.title ? `<h2>${esc(b.title)}</h2>` : ""}<div class="in${b.tree ? " tree" : ""}"></div>${b.after || ""}</section>`).join("")}</div>`);
  const els = $$("#feed > .blk > .in", page);
  F.blocks.forEach((b, i) => { b.el = els[i]; if (b.tree) F.trees.push(b.view = mountTree(b.el, b.tree)); else b.el.style.minHeight = b.size / Math.max(1, Math.floor(b.el.clientWidth / 300)) + "px"; });
  // высоты ленты с сеткой меняет сама сетка, поэтому браузеру поправлять прокрутку не нужно, а блоки сразу строим все
  F.whole = F.trees.length > 0; page.style.overflowAnchor = F.whole ? "none" : "";
  if (!page.onscroll) page.onscroll = () => { if (!spyWait) spyWait = requestAnimationFrame(() => { spyWait = 0; if (view === "games") spy(); }); };
  if (keep) { F.trees.forEach((v, i) => v.set(Math.min(keep.cols[i] || 0, v.max))); page.scrollTop = keep.top; spy(); page.scrollTop = keep.top; }
  else { spy(); toNext(); }
  markNext();
}
// Строит блоки рядом с экраном, убирает далёкие и отмечает раунд, который сейчас виден
function spy() {
  const H = page.clientHeight, top = page.getBoundingClientRect().top;
  F.blocks.forEach(b => {
    if (b.tree) return;
    const r = b.el.getBoundingClientRect(), near = F.whole || r.bottom > top - 900 && r.top < top + H + 900;
    if (near && !b.on) fill(b);
    else if (!near && b.on && (r.bottom < top - 2500 || r.top > top + H + 2500)) { b.el.style.minHeight = r.height + "px"; b.el.innerHTML = ""; b.on = false; }
  });
  const line = top + barH() + H * 0.3;
  let b = F.blocks[0];
  for (const x of F.blocks) if (x.el.parentNode.getBoundingClientRect().top <= line) b = x;
  const i = F.nav.findIndex(x => x.b === b && (x.col == null || x.col === b.view.b));
  if (i === F.now) return;
  F.now = i;
  const bar = $(".rounds", page);
  if (!bar) return;
  $$("button", bar).forEach((x, j) => { x.ariaCurrent = j === i ? "true" : null; });
  const on = $$("button", bar)[i];
  if (on) bar.scrollTo({ left: on.offsetLeft - (bar.clientWidth - on.offsetWidth) / 2, behavior: calm.matches ? "auto" : "smooth" });
}
function fill(b) { b.el.innerHTML = b.html(); b.el.style.minHeight = ""; b.on = true; const h = current(), x = h && b.el.querySelector(`[data-m="${h.k}"]`); if (x) x.classList.add("hot"); }
const barH = () => { const b = $(".rounds", page); return b ? b.offsetHeight : 0; };
function markNext() {
  const m = current();
  $$(".mt.hot", page).forEach(x => x.classList.remove("hot"));
  const x = m && boxOf(m.k); if (x) x.classList.add("hot");
}
function glide(el, smooth, gap = 12) {
  const y = page.scrollTop + el.getBoundingClientRect().top - page.getBoundingClientRect().top - barH() - gap;
  page.scrollTo({ top: y < 160 ? 0 : y, behavior: smooth && !calm.matches ? "smooth" : "auto" });
}
function toRound(i, smooth = true) {
  const x = F.nav[i], here = F.nav[F.now];
  if (x.col != null && here && here.b === x.b) return x.b.view.go(x.col, smooth);
  if (x.col != null) x.b.view.set(x.col); else if (!x.b.on) fill(x.b);
  // к далёкому раунду прыгаем сразу, к соседнему едем
  glide(x.b.el.parentNode, smooth && Math.abs(x.b.el.getBoundingClientRect().top) < 4000, 0);
  spy();
}
const roundOf = k => F.nav.find(x => x.ms().some(m => m.k === k));
function toMatch(k, smooth) {
  const x = roundOf(k); if (!x) return;
  const show = () => { const el = boxOf(k); if (el) glide(el, smooth, x.ms()[0].k === k ? HEAD + 12 : 28); };
  if (x.col != null && x.b.view.b !== x.col) {
    if (smooth && F.nav[F.now] && F.nav[F.now].b === x.b) return x.b.view.go(x.col, true, show);
    x.b.view.set(x.col);
  } else if (x.col == null && !x.b.on) { fill(x.b); smooth = false; }
  show(); spy();
}
// К тому, что пора делать: к матчу или к решению организатора
function toNext(smooth) {
  const need = $(".need", page), m = current();
  if (need) glide(need, smooth, 60); else if (m) toMatch(m.k, smooth); else page.scrollTo({ top: 0, behavior: smooth && !calm.matches ? "smooth" : "auto" });
}
// После матча едем дальше, только когда его раунд сыгран целиком
function moveOn(k) {
  if (view !== "games") return;
  const x = roundOf(k), m = current();
  if (D.done || $(".need", page) || x && x.ms().every(y => y.done) && m && roundOf(m.k) !== x) { hitLock = performance.now() + 900; toNext(true); } // пока лента едет, нажатия не считаем
}

// ---------- Сетка на вылет ----------
function mountTree(el, X) {
  const M = treeModel(X), room = el.clientWidth, col = room < 640 ? Math.min(300, room - 52) : 250, gap = 24, W = col + gap, pad = 12, max = X.cols.length - 1;
  const drawn = X.cols.map(c => c.ms.filter(m => !m.bye));
  el.innerHTML = `<div class="lanes" style="width:${pad + max * W + room - pad}px">${X.cols.map((c, i) => `<h3 style="left:${pad + i * W}px;width:${col}px">${esc(c.title)}<small>${drawn[i].filter(m => m.done).length} из ${drawn[i].length}</small></h3>`).join("")}
    <svg aria-hidden="true"><path class="wait"/><path class="way"/></svg>${M.list.map(matchBox).join("")}</div>`;
  const box = el.firstElementChild, [wait, way] = $$("path", box), cards = $$(".mt", box);
  cards.forEach((c, i) => { c.style.left = pad + M.col.get(M.list[i]) * W + "px"; c.style.width = col + "px"; });
  let p = 0, off = 0, off0 = 0, anchor = null, timer = 0, tween = 0, then = null;
  const yAt = m => { const a = M.layout(Math.floor(p)).y.get(m), b = M.layout(Math.ceil(p)).y.get(m); return a + (b - a) * (p % 1) + off; };
  function paint() {
    const lines = ["", ""], y = new Map();
    M.list.forEach((m, i) => {
      const v = yAt(m), c = M.col.get(m), seen = Math.max(0, 1 - Math.max(0, p - c)), s = cards[i].style;
      y.set(m, v); s.transform = `translateY(${v + HEAD}px)`; s.opacity = seen; s.visibility = seen ? "" : "hidden";
    });
    M.list.forEach(m => M.kids.get(m).forEach(k => {
      const c = M.col.get(k); if (c < p - 0.99) return;
      const x1 = pad + c * W + col, x2 = pad + M.col.get(m) * W, xm = x2 - gap / 2, mid = HEAD + 20 + (CARD - 20) / 2, y1 = y.get(k) + mid, y2 = y.get(m) + mid;
      lines[k.done ? 1 : 0] += `M${x1} ${y1}H${xm}V${y2}H${x2}`;
    }));
    wait.setAttribute("d", lines[0]); way.setAttribute("d", lines[1]);
  }
  const V = {
    b: 0, max,
    set(n) { cancelAnimationFrame(tween); clearTimeout(timer); anchor = then = null; off = off0 = 0; V.b = p = n; box.style.height = M.layout(n).h + HEAD + 2 + "px"; el.scrollLeft = n * W; paint(); },
    go(n, smooth, after) { then = after || null; if (n === V.b && p === n) return done(); el.scrollTo({ left: n * W, behavior: smooth && !calm.matches ? "smooth" : "auto" }); }
  };
  const done = () => { const f = then; then = null; if (f) f(); };
  // Пока листают вбок, первый видимый матч держим на месте, остальные съезжаются к нему
  function start() {
    cancelAnimationFrame(tween); off0 = off;
    const top = page.getBoundingClientRect().top + barH() - box.getBoundingClientRect().top - HEAD, y = M.layout(V.b).y, own = M.list.filter(m => M.col.get(m) === V.b);
    anchor = own.find(m => y.get(m) + CARD / 2 >= top) || own.at(-1);
  }
  let held = false;
  el.ontouchstart = () => { held = true; };
  el.ontouchend = el.ontouchcancel = e => { held = e.touches.length > 0; if (!held && anchor) { clearTimeout(timer); timer = setTimeout(settle, 90); } };
  el.onscroll = () => {
    const q = Math.min(max, Math.max(0, el.scrollLeft / W));
    if (q === p && !anchor) return;
    if (!anchor) start();
    p = Math.abs(q - Math.round(q)) < 0.004 ? Math.round(q) : q;
    off = 0; off = off0 + M.layout(V.b).y.get(anchor) - yAt(anchor); paint();
    clearTimeout(timer); timer = setTimeout(settle, 90);
  };
  function settle() {
    if (Math.abs(p - Math.round(p)) > 0.03) { if (!held) el.scrollTo({ left: Math.round(p) * W, behavior: "smooth" }); return; } // браузер сам не довёл до раунда
    const n = p = Math.round(p), was = page.scrollTop, d = M.layout(n).y.get(anchor) - M.layout(V.b).y.get(anchor);
    V.b = n; anchor = null; box.style.height = M.layout(n).h + HEAD + 2 + "px";
    if (d) page.scrollTop = was + d;
    off = off0 + page.scrollTop - was - d;
    const from = off, t0 = performance.now();
    (function step() {
      const k = calm.matches ? 1 : Math.min(1, (performance.now() - t0) / 240);
      off = from * (1 - k) ** 3; paint();
      if (k < 1) tween = requestAnimationFrame(step); else done();
    })();
    if (view === "games") spy();
  }
  V.set(0);
  return V;
}
