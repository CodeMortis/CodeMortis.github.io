"use strict";
// Все 10 разбиений шести номеров на две команды по 3. Номер 0 всегда в первой команде, поэтому повторов нет.
function mixSplits() {
  const out = [];
  for (let i = 1; i < 5; i++) for (let j = i + 1; j < 6; j++) out.push([[0, i, j], [1, 2, 3, 4, 5].filter(x => x !== i && x !== j)]);
  return out;
}
const mixMatches = ids => shuffle(mixSplits()).map(pair => {
  const [a, b] = pair.map(team => team.map(i => ids[i]));
  return Math.random() < 0.5 ? [b, a] : [a, b];
});

// Таблица по баллам, у равных одно место
function mixRank(rows) {
  const out = rows.map(r => ({ ...r })).sort((x, y) => y.pts - x.pts || x.t - y.t);
  out.forEach((r, i) => { r.place = i && out[i - 1].pts === r.pts ? out[i - 1].place : i + 1; });
  return out;
}
// Кто добирается по баллам: sure проходят сразу, среди tie (равные баллы) организатор выбирает need игроков
function mixTop(pool, count) {
  if (pool.length < count) return null;
  const ranked = mixRank(pool), edge = ranked[count - 1].pts, ids = f => ranked.filter(f).map(r => r.t);
  if (pool.length === count || ranked[count].pts < edge) return { sure: ranked.slice(0, count).map(r => r.t), tie: [], need: 0 };
  const sure = ids(r => r.pts > edge);
  return { sure, tie: ids(r => r.pts === edge), need: count - sure.length };
}
// Ничья на границе тройки: кто спорит и за сколько мест
function mixTie(ranked) {
  const { tie, need } = mixTop(ranked, 3);
  return need ? { ids: tie, need } : null;
}
