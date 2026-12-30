"use strict";
// Рейтинг Эло внутри одного турнира. Нигде не хранится: каждый раз считается заново по счетам из t.res в порядке игры.
// Участник это номер из t.teams (игрок в Mixer, команда в остальных форматах). Матчи замены «от организатора» идут отсутствующему.
const ELO_START = 1000, ELO_K = 32;
const eloNew = t => ({ t, elo: ELO_START, p: 0, w: 0, log: [] });

function eloCalc(matches) {
  const stats = new Map();
  const side = ids => ids.map(id => { if (!stats.has(id)) stats.set(id, eloNew(id)); return stats.get(id); });
  const power = rows => rows.reduce((s, r) => s + r.elo, 0) / rows.length;
  for (const { a, b, sa, sb, k } of matches) {
    const A = side(a), B = side(b), S = sa > sb ? 1 : sa < sb ? 0 : 0.5;
    const d = Math.round(ELO_K * (S - 1 / (1 + 10 ** ((power(B) - power(A)) / 400))));
    const add = (rows, d, won) => rows.forEach(r => { r.elo += d; r.p++; r.w += won; r.log.push({ k, d, elo: r.elo }); });
    add(A, d || 0, +(S === 1)); add(B, -d || 0, +(S === 0)); // || 0 убирает минус ноль
  }
  return stats;
}
// Сыгранные матчи по порядку. Берём их прямо из t.res: искать каждый матч в большом Round Robin долго.
function eloMatches(t, D) {
  const ids = x => String(x).split("-").map(Number); // тройка Mixer записана как «0-3-5»
  return Object.keys(t.res).filter(k => D.isValid(k)).map(k => { const [a, b, sa, sb, at] = t.res[k]; return { a: ids(a), b: ids(b), sa, sb, k, at }; })
    .sort((x, y) => x.at - y.at || D.find(x.k).n - D.find(y.k).n);
}
// Все участники турнира с рейтингом, от сильного к слабому
function eloRows(t, D) {
  const got = eloCalc(eloMatches(t, D));
  return t.teams.map((_, i) => got.get(i) || eloNew(i)).sort((x, y) => y.elo - x.elo || y.w - x.w || x.t - y.t);
}

const eloSign = d => d > 0 ? "+" + d : d < 0 ? "−" + -d : "0";
function eloTable(rows, name, label) {
  let rank = 0;
  return `<div class="sheet"><table class="tb elo"><thead><tr><th>№</th><th>${esc(label)}</th><th>Эло</th><th>±</th><th>И</th><th>%</th></tr></thead><tbody>${rows.map((r, i) => {
    if (!i || rows[i - 1].elo !== r.elo) rank = i + 1;
    const d = r.elo - ELO_START;
    return `<tr data-a="elo" data-t="${r.t}"><td>${rank}</td><td><button>${esc(name(r.t))}</button></td><td><b>${r.elo}</b></td><td${d < 0 ? ' class="down"' : ""}>${eloSign(d)}</td><td>${r.p}</td><td>${r.p ? pct(r.w, r.p) + "%" : "–"}</td></tr>`;
  }).join("")}</tbody></table></div>`;
}
function eloScreen() {
  return `<p class="note">Все начинают турнир с ${ELO_START}. Нажмите на строку, чтобы увидеть изменения по матчам.</p>` + eloTable(eloRows(T, D), id => T.teams[id], unit(T));
}
function eloHistory(id) {
  const r = eloRows(T, D).find(x => String(x.t) === id);
  info(`<h2>${esc(T.teams[r.t])}</h2><p>Рейтинг Эло: ${r.elo}</p>${r.log.length ? `<ul class="evs">${r.log.reverse().map(x => {
    const m = D.find(x.k);
    return `<li><b>${eloSign(x.d)}</b><span>${esc(sideName(m, 0))} против ${esc(sideName(m, 1))}, ${m.sa}:${m.sb}. Стало ${x.elo}</span></li>`;
  }).join("")}</ul>` : "<p>Сыгранных матчей пока нет.</p>"}`);
}
