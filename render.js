"use strict";
// Рисование одной страницы сетки на canvas. Один и тот же код для экрана, картинок и картинки в картинке.
// panel табличка, line линия к несыгранному матчу, text и dim на табличке, soft на фоне, win победа, red путь и выделение
const INKS = {
  dark: { bg: "#171311", panel: "#26201C", line: "#6B5C50", edge: "#40362F", text: "#F7F0E8", dim: "#B3A598", soft: "#B3A598", deep: "#332B25", win: "#FFC629", on: "#1E1814", red: "#E8372C" },
  light: { bg: "#FAF5EC", panel: "#FFFFFF", line: "#B3A390", edge: "#E0D5C4", text: "#1E1814", dim: "#6E6156", soft: "#6E6156", deep: "#EFE6D8", win: "#FFC629", on: "#1E1814", red: "#D3261D" }
};
let INK = INKS.light;
function setInk(dark) { INK = dark ? INKS.dark : INKS.light; }
const VIEW = {
  screen: { col: 156, gap: 26, row: 32, v: 14, num: 16, head: 30, pad: 12, fs: 14, small: 11 },
  image: { col: 190, gap: 32, row: 34, v: 14, num: 18, head: 32, pad: 14, fs: 16, small: 12 },
  pip: { col: 136, gap: 14, row: 27, v: 8, num: 0, head: 0, pad: 6, fs: 16, small: 12 }
};
const FACE = 'system-ui, Roboto, sans-serif';

function brush(c, V) {
  const B = {
    rect(x, y, w, h, color, r) {
      c.fillStyle = color; c.beginPath();
      r = Math.min(r || 0, h / 2, w / 2);
      c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
      c.closePath(); c.fill();
    },
    plate(x, y, w, h, r) { B.rect(x, y, w, h, INK.edge, r); B.rect(x + 1, y + 1, w - 2, h - 2, INK.panel, r - 1); },
    line(pts, color, w) { c.strokeStyle = color; c.lineWidth = w || 1; c.lineJoin = "round"; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); },
    text(s, x, y, o) {
      o = o || {};
      c.font = `${o.w || (o.b ? 700 : 500)} ${o.fs || V.fs}px ${FACE}`; c.fillStyle = o.color || INK.text; c.textAlign = o.al || "left"; c.textBaseline = "middle";
      s = String(s);
      if (o.max && c.measureText(s).width > o.max) {
        // номер в конце названия не отрезаем: «KGZ Brawlers 12» становится «KGZ Br… 12»
        const tail = (s.match(/\s\d{1,4}$/) || [""])[0], cut = n => s.slice(0, n).trimEnd() + "…" + tail;
        let lo = 0, hi = s.length - tail.length;
        while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (c.measureText(cut(mid)).width <= o.max) lo = mid; else hi = mid - 1; }
        s = cut(lo);
      }
      c.fillText(s, x, y + 1);
    }
  };
  return B;
}

function layoutPage(P, t, D, mode, hot, room) {
  const V = VIEW[mode] || VIEW.screen, name = i => t.teams[i], hits = [];
  if (P.type === "tree") return layoutTree();
  if (P.type === "round") return layoutRound();
  if (P.type === "cross") return layoutCross();
  if (P.type === "mix") return layoutMix();
  if (P.type === "list") return layoutList();
  return layoutTable();

  function layoutTree() {
    const mh = V.row * 2, step = mh + V.v + V.num, pos = new Map(), boxes = [];
    let bottom = 0;
    P.cols.forEach((c, ci) => c.ms.forEach((m, i) => {
      const from = [m.s1, m.s2].filter(s => s && pos.has(s)).map(s => pos.get(s).y);
      const y = ci && from.length ? from.reduce((a, b) => a + b, 0) / from.length : i * step;
      const b = { m, x: V.pad + ci * (V.col + V.gap), y };
      pos.set(m, b); boxes.push(b); bottom = Math.max(bottom, y + mh);
    }));
    const top = V.pad + V.head + V.num;
    if (P.extra) {
      const f = boxes[boxes.length - 1], y = f.y + mh + V.v + (V.num ? V.num + V.head : 16);
      if (!P.extra.bye) boxes.push({ m: P.extra, x: f.x, y, tag: "За 3-е место" });
      if (!P.extra.bye) bottom = Math.max(bottom, y + mh);
    }
    // матчи с пустым местом не рисуем: команда сразу стоит в следующем раунде
    const seen = boxes.filter(b => !b.m.bye);
    seen.forEach(b => { if (b.m.a != null && b.m.b != null) hits.push({ x: b.x, y: b.y + top, w: V.col, h: mh, k: b.m.k }); });
    return {
      w: V.pad * 2 + P.cols.length * V.col + (P.cols.length - 1) * V.gap, h: top + bottom + V.pad, hits,
      paint(c) {
        const B = brush(c, V);
        c.save(); c.translate(0, top);
        if (V.head) P.cols.forEach((col, i) => B.text(col.title, V.pad + i * (V.col + V.gap), -V.num - V.head / 2 - 2, { b: 1, fs: V.fs + 1, color: INK.text, max: V.col }));
        // сначала серые линии, поверх них путь победителей
        for (const pass of [false, true]) for (const b of seen) for (const [s, w] of [[b.m.s1, b.m.w1], [b.m.s2, b.m.w2]]) {
          const f = s && pos.get(s);
          if (!f || !w || s.bye || !!s.done !== pass) continue;
          const x1 = f.x + V.col, y1 = f.y + V.row, x2 = b.x, y2 = b.y + V.row, xm = (x1 + x2) / 2;
          B.line([[x1, y1], [xm, y1], [xm, y2], [x2, y2]], pass ? INK.red : INK.line, pass ? 3 : 1.5);
        }
        for (const b of seen) box(B, b);
        c.restore();
      }
    };
    function box(B, b) {
      const m = b.m, sw = 30;
      if (m.k === hot) B.rect(b.x - 2.5, b.y - 2.5, V.col + 5, mh + 5, INK.red, 11);
      B.plate(b.x, b.y, V.col, mh, 9);
      if (V.num) B.text("М" + m.n, b.x + 2, b.y - 8, { fs: V.small + 1, color: INK.soft });
      if (b.tag) B.text(b.tag, b.x + (V.num ? 34 : 0), b.y - (V.num ? 8 : 11), { fs: V.small + 1, color: INK.text, b: 1, max: V.col - 34 });
      const now = m.live ? tally(m.live) : null;
      [[m.a, m.sa, m.ha], [m.b, m.sb, m.hb]].forEach(([team, score, hint], i) => {
        const y = b.y + i * V.row, won = m.done && m.w === team;
        if (won) B.rect(b.x + V.col - sw, y + 4, sw - 4, V.row - 8, INK.win, 6);
        B.text(team != null ? name(team) : mode === "pip" ? "" : hint || "", b.x + 9, y + V.row / 2,
          { b: won, color: team == null || (m.done && !won) ? INK.dim : INK.text, max: V.col - sw - 14, fs: team == null ? V.fs - 2 : V.fs });
        if (m.done) B.text(score, b.x + V.col - sw / 2 - 2, y + V.row / 2, { al: "center", b: 1, color: won ? INK.on : INK.dim });
        else if (now) { B.rect(b.x + V.col - sw, y + 4, sw - 4, V.row - 8, INK.deep, 6); B.text(now[i], b.x + V.col - sw / 2 - 2, y + V.row / 2, { al: "center", b: 1 }); }
      });
      B.line([[b.x + 1, b.y + V.row], [b.x + V.col - 1, b.y + V.row]], INK.edge, 1);
    }
  }

  function layoutRound() {
    const w = mode === "pip" ? 330 : Math.max(280, room || 400), rh = 46, gap = 8, side = (w - V.pad * 2 - 64) / 2;
    P.ms.forEach((m, i) => { if (m.a != null) hits.push({ x: V.pad, y: V.pad + i * (rh + gap), w: w - V.pad * 2, h: rh, k: m.k, split: true }); });
    return {
      w, h: V.pad * 2 + P.ms.length * (rh + gap) - gap + (P.rest != null ? 30 : 0), hits,
      paint(c) {
        const B = brush(c, V), mid = w / 2;
        P.ms.forEach((m, i) => {
          const y = V.pad + i * (rh + gap), cy = y + rh / 2;
          if (m.k === hot) B.rect(V.pad - 2.5, y - 2.5, w - V.pad * 2 + 5, rh + 5, INK.red, 13);
          B.plate(V.pad, y, w - V.pad * 2, rh, 11);
          const st = x => ({ b: m.done && m.w === x && x != null, color: m.done && m.w !== x && m.w != null || x == null ? INK.dim : INK.text, max: side - 14 });
          B.text(m.a != null ? name(m.a) : "", V.pad + 11, cy, st(m.a));
          B.text(m.b != null ? name(m.b) : "", w - V.pad - 11, cy, Object.assign(st(m.b), { al: "right" }));
          if (m.done) { B.rect(mid - 28, y + 9, 56, rh - 18, INK.win, 8); B.text(m.sa + " : " + m.sb, mid, cy, { al: "center", b: 1, color: INK.on }); }
          else if (m.live) live(B, m, mid, cy);
          else B.text(m.a == null ? "ждём тур" : "М" + m.n, mid, cy, { al: "center", color: INK.dim, fs: V.small + 1 });
        });
        if (P.rest != null) B.text("Отдыхает: " + name(P.rest), V.pad + 2, V.pad + P.ms.length * (rh + gap) + 12, { color: INK.soft, max: w - V.pad * 2 });
      }
    };
  }

  function layoutTable() {
    const pip = mode === "pip", wide = mode === "image", n = wide ? 36 : 24, rh = pip ? 28 : 38, cols = [["И", n, r => r.p], ["В", n, r => r.w]];
    if (t.draws) cols.push(["Н", n, r => r.d]);
    cols.push(["П", n, r => r.l]);
    if (!pip) cols.push(["Счёт", wide ? 80 : 46, r => r.f + ":" + r.g]);
    cols.push(["О", wide ? 44 : 28, r => r.pts]);
    const rest = V.pad * 2 + 40 + cols.reduce((s, c) => s + c[1], 0), nameW = pip ? 160 : wide ? 220 : Math.max(84, (room || 0) - rest), w = rest + nameW;
    return {
      w, h: V.pad * 2 + rh * (P.rows.length + 1), hits,
      paint(c) {
        const B = brush(c, V);
        let y = V.pad;
        const cells = (cy, f, o) => { let x = V.pad + 40 + nameW; cols.forEach((col, i) => { B.text(f(col), x + col[1] / 2, cy, Object.assign({ al: "center" }, o(i))); x += col[1]; }); };
        B.text("Команда", V.pad + 40, y + rh / 2, { fs: V.small + 2, color: INK.soft });
        cells(y + rh / 2, col => col[0], () => ({ fs: V.small + 2, color: INK.soft }));
        P.rows.forEach((r, i) => {
          y += rh;
          const cy = y + rh / 2, adv = P.adv && r.p && P.off + i < P.adv, first = D.done && D.champions.includes(r.t) && !P.adv;
          B.plate(V.pad, y + 1, w - V.pad * 2, rh - 2, 8);
          if (adv || first) B.rect(V.pad + 5, y + 6, 26, rh - 12, INK.win, 6);
          B.text(r.p ? r.place : "–", V.pad + 18, cy, { al: "center", color: adv || first ? INK.on : INK.dim, b: 1 });
          B.text(name(r.t), V.pad + 40, cy, { b: adv || first, max: nameW - 8 });
          cells(cy, col => col[2](r), k => k === cols.length - 1 ? { b: 1 } : {});
        });
      }
    };
  }

  // Табличка матча: слева и справа название команды или трое игроков, в центре счёт
  function duel(B, m, y, w, mh, lh) {
    const inner = w - V.pad * 2, mid = w / 2, side = (inner - 72) / 2, cy = y + mh / 2;
    if (m.k === hot) B.rect(V.pad - 3, y - 3, inner + 6, mh + 6, INK.red, 13);
    B.plate(V.pad, y, inner, mh, 11);
    [[m.A || [m.a], m.a, V.pad + 11, "left"], [m.B || [m.b], m.b, w - V.pad - 11, "right"]].forEach(([team, id, x, al]) => team.forEach((p, j) =>
      B.text(name(p), x, cy + lh * (j - (team.length - 1) / 2), { al, max: side - 8, b: m.done && m.w === id, color: m.done && m.w != null && m.w !== id ? INK.dim : INK.text })));
    if (m.done) { B.rect(mid - 28, cy - 15, 56, 30, INK.win, 8); B.text(m.sa + " : " + m.sb, mid, cy, { al: "center", b: 1, color: INK.on }); }
    else if (m.live) live(B, m, mid, cy);
    else B.text("М" + m.n, mid, cy, { al: "center", color: INK.dim, fs: V.small + 1 });
  }
  // Счёт матча, который ещё идёт
  function live(B, m, mid, cy) { B.rect(mid - 28, cy - 14, 56, 28, INK.deep, 8); B.text(tally(m.live).join(" : "), mid, cy, { al: "center", b: 1 }); }

  // Вид «Список» для картинок: только матчи, где известны обе стороны
  function layoutList() {
    const w = 460, lh = V.fs + 6, gap = 30, mh = P.ms[0].A ? lh * 3 + 14 : 46;
    return {
      w, h: V.pad * 2 + P.ms.length * (mh + gap) - 8, hits,
      paint(c) {
        const B = brush(c, V);
        P.ms.forEach((m, i) => {
          const y = V.pad + i * (mh + gap) + 18, label = m.A ? `Раунд турнира ${m.i + 1}` + (m.edited ? ", изменён организатором" : "") : m.label[0].toUpperCase() + m.label.slice(1);
          B.text((m.done ? `М${m.n}, ` + label[0].toLowerCase() + label.slice(1) : label), V.pad + 2, y - 9, { fs: V.small + 1, color: INK.soft, max: w - V.pad * 2 });
          duel(B, m, y, w, mh, lh);
        });
      }
    };
  }

  // Группа Mixer: таблица баллов и 10 матчей с составами. В картинке в картинке только таблица.
  function layoutMix() {
    const pip = mode === "pip", x = P.x, w = pip ? 330 : mode === "image" ? 460 : Math.max(280, room || 400), rh = pip ? 28 : 38, lh = V.fs + 6, mh = lh * 3 + 14, gap = 30;
    const top = V.pad + (pip ? 26 : 22), low = top + x.rows.length * rh + (P.ms.length ? 40 : 0), inner = w - V.pad * 2;
    if (!pip) {
      x.rows.forEach((r, i) => hits.push({ x: V.pad, y: top + i * rh, w: inner, h: rh, p: r.t }));
      P.ms.forEach((m, i) => hits.push({ x: V.pad, y: low + i * (mh + gap) + 18, w: inner, h: mh, k: m.k, split: true }));
    }
    return {
      w, h: pip ? top + x.rows.length * rh + V.pad : low + P.ms.length * (mh + gap) + V.pad, hits,
      paint(c) {
        const B = brush(c, V);
        B.text(pip ? P.title : "Игрок", V.pad + (pip ? 2 : 42), V.pad + 9, { fs: V.small + 1, color: INK.soft });
        B.text("Баллы", w - V.pad - 10, V.pad + 9, { fs: V.small + 1, color: INK.soft, al: "right" });
        x.rows.forEach((r, i) => {
          const y = top + i * rh, cy = y + rh / 2, up = x.ok && i < 3;
          B.plate(V.pad, y + 1, inner, rh - 2, 8);
          if (up) B.rect(V.pad + 5, y + 5, 26, rh - 10, INK.win, 6);
          B.text(x.played ? r.place : "–", V.pad + 18, cy, { al: "center", b: 1, color: up ? INK.on : INK.dim });
          B.text(name(r.t), V.pad + 42, cy, { b: up, max: inner - 100 });
          B.text(mixNum(r.pts), w - V.pad - 10, cy, { al: "right", b: 1 });
        });
        if (pip) return;
        if (P.ms.length) B.text(`Разбиения составов: сыграно ${x.played} из 10`, V.pad + 2, low - 14, { b: 1, max: inner });
        P.ms.forEach((m, i) => {
          const y = low + i * (mh + gap) + 18;
          B.text(`Раунд турнира ${i + 1}` + (m.edited ? ", изменён организатором" : ""), V.pad + 2, y - 9, { fs: V.small + 1, color: INK.soft, max: inner });
          duel(B, m, y, w, mh, lh);
        });
      }
    };
  }

  function layoutCross() {
    const ids = P.L.ids, cw = 48, rh = 38, nw = 150, w = V.pad * 2 + nw + 28 + cw * ids.length, cell = {};
    P.L.res.forEach(([a, b, x, y]) => { cell[a + "-" + b] = [x, y]; cell[b + "-" + a] = [y, x]; });
    return {
      w, h: V.pad * 2 + rh * (ids.length + 1), hits,
      paint(c) {
        const B = brush(c, V);
        ids.forEach((id, i) => {
          const y = V.pad + rh * (i + 1), x0 = V.pad + 28 + nw;
          B.text(i + 1, x0 + cw * i + cw / 2, V.pad + rh / 2, { al: "center", color: INK.soft });
          B.text(i + 1, V.pad + 10, y + rh / 2, { al: "center", color: INK.soft });
          B.text(name(id), V.pad + 28, y + rh / 2, { max: nw - 8, b: 1 });
          ids.forEach((o, j) => {
            const s = cell[id + "-" + o], x = x0 + cw * j, won = s && s[0] > s[1];
            B.rect(x + 1.5, y + 1.5, cw - 3, rh - 3, i === j ? INK.deep : won ? INK.win : INK.panel, 6);
            if (s) B.text(s[0] + ":" + s[1], x + cw / 2, y + rh / 2, { al: "center", b: won, color: won ? INK.on : s[0] === s[1] ? INK.text : INK.dim });
          });
        });
      }
    };
  }
}

function sizeCanvas(cv, w, h, scale) {
  cv.width = Math.round(w * scale); cv.height = Math.round(h * scale);
  const c = cv.getContext("2d"); c.setTransform(scale, 0, 0, scale, 0, 0);
  return c;
}

const pageMatches = P => P.ms || (P.cols ? P.cols.flatMap(c => c.ms).concat(P.extra || []) : []);
const listed = P => pageMatches(P).filter(m => !m.bye && m.a != null && m.b != null);

// Картинка для галереи: заголовок и одна страница (не больше 8 команд).
// kind: grid (сетка или таблица, следующий матч обведён и подписан) либо list (только матчи с известными соперниками)
function pageImage(t, D, S, i, kind) {
  const P = S.page(i), list = kind === "list", next = !list && !D.done ? listed(P).find(m => !m.done) || D.next(1)[0] : null;
  const L = layoutPage(list ? { type: "list", ms: listed(P) } : P, t, D, "image", next && next.k), M = 22, w = Math.max(L.w, 460) + M * 2, x = M + 14, max = w - x * 2;
  const side = (m, b) => m.A ? mixNames(t, b ? m.B : m.A) : t.teams[b ? m.b : m.a], win = D.done && !list;
  const top = 84 + (win ? 30 : next ? 78 : 0), h = top + L.h + M;
  const cv = document.createElement("canvas");
  // шрифт выбирает русские формы букв по языку страницы, поэтому холст на время рисования стоит в документе
  cv.style.cssText = "position:fixed;left:-9999px;top:0"; document.body.append(cv);
  const c = sizeCanvas(cv, w, h, 2.5), B = brush(c, VIEW.screen);
  B.rect(0, 0, w, h, INK.bg);
  B.text(t.name, x, 38, { b: 1, fs: 28, max });
  const sub = P.title[0].toUpperCase() + P.title.slice(1) + (S.count > 1 ? `, часть ${i + 1} из ${S.count}` : "");
  B.text(sub, x, 66, { fs: 18, color: INK.soft, max });
  if (win) B.text((D.champions.length > 1 ? "Победители: " : "Победитель: ") + D.champions.map(x => t.teams[x]).join(", "), x, 98, { b: 1, fs: 20, color: INK.red, max });
  if (next) {
    B.rect(x, 86, 4, 64, INK.red, 2);
    B.text(`Следующий матч: М${next.n}, ${next.label}`, x + 14, 95, { fs: 14, color: INK.soft, max: max - 14 });
    B.text(side(next, 0), x + 14, 117, { b: 1, fs: 17, max: max - 14 });
    B.text(side(next, 1), x + 14, 140, { b: 1, fs: 17, max: max - 14 });
  }
  c.translate((w - L.w) / 2, top);
  L.paint(c);
  cv.remove();
  return cv;
}
