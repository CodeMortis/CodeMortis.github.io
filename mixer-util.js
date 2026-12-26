"use strict";
// Все 10 разбиений шести номеров на две команды по 3. Номер 0 всегда в первой команде, поэтому повторов нет.
function mixSplits() {
  const out = [];
  for (let i = 1; i < 5; i++) for (let j = i + 1; j < 6; j++) out.push([[0, i, j], [1, 2, 3, 4, 5].filter(x => x !== i && x !== j)]);
  return out;
}

function mixMatches(ids) {
  return shuffle(mixSplits()).map(pair => {
    const [a, b] = pair.map(team => team.map(i => ids[i]));
    return Math.random() < 0.5 ? [b, a] : [a, b];
  });
}

function mixRank(rows) {
  const sorted = [...rows].sort((a, b) => {
    if (b.pts !== a.pts) return b.pts - a.pts;
    return a.t - b.t;
  });
  
  const result = sorted.map(item => ({ ...item }));
  let i = 0;
  while (i < result.length) {
    let j = i;
    while (j < result.length && result[j].pts === result[i].pts) {
      j++;
    }
    const place = i + 1;
    for (let k = i; k < j; k++) {
      result[k].place = place;
    }
    i = j;
  }
  return result;
}

function mixTie(ranked) {
  if (ranked[2].pts !== ranked[3].pts) {
    return null;
  }
  const targetPts = ranked[2].pts;
  const ids = [];
  let countAbove = 0;
  
  ranked.forEach(item => {
    if (item.pts === targetPts) {
      ids.push(item.t);
    } else if (item.pts > targetPts) {
      countAbove++;
    }
  });
  
  return {
    ids: ids,
    need: 3 - countAbove
  };
}

// Кто добирается по баллам: sure проходят сразу, среди tie (равные баллы) организатор выбирает need игроков
function mixTop(pool, count) {
  if (pool.length < count) return null;
  const ranked = mixRank(pool), edge = ranked[count - 1].pts;
  if (pool.length === count || ranked[count].pts < edge) return { sure: ranked.slice(0, count).map(r => r.t), tie: [], need: 0 };
  const sure = ranked.filter(r => r.pts > edge).map(r => r.t);
  return { sure, tie: ranked.filter(r => r.pts === edge).map(r => r.t), need: count - sure.length };
}
