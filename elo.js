"use strict";
// Рейтинг Эло внутри одного турнира. Нигде не хранится: каждый раз считается заново по счетам из t.res в порядке игры.
// Участник это номер из t.teams (игрок в Mixer, команда в остальных форматах) или "g0", "g1": замена из t.mx.guests.
const ELO_START = 1000, ELO_K = 32;

function eloCalc(matches) {
  const ratings = new Map();
  const stats = new Map();

  const getRating = (id) => {
    if (!ratings.has(id)) {
      ratings.set(id, ELO_START);
      stats.set(id, { t: id, elo: ELO_START, p: 0, w: 0, log: [] });
    }
    return ratings.get(id);
  };

  matches.forEach(match => {
    const teamA_ids = match.a;
    const teamB_ids = match.b;

    let sumA = 0;
    teamA_ids.forEach(id => {
      getRating(id);
      sumA += ratings.get(id);
    });
    const ratingA = sumA / teamA_ids.length;

    let sumB = 0;
    teamB_ids.forEach(id => {
      getRating(id);
      sumB += ratings.get(id);
    });
    const ratingB = sumB / teamB_ids.length;

    const E = 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
    let S = 0;
    if (match.sa > match.sb) S = 1;
    else if (match.sa === match.sb) S = 0.5;
    else S = 0;

    let d = Math.round(ELO_K * (S - E));
    if (d === -0) d = 0;

    teamA_ids.forEach(id => {
      const s = stats.get(id);
      const oldElo = ratings.get(id);
      const newElo = oldElo + d;
      ratings.set(id, newElo);
      s.elo = newElo;
      s.p += 1;
      if (S === 1) s.w += 1;
      s.log.push({ k: match.k, d: d, elo: newElo });
    });

    teamB_ids.forEach(id => {
      const s = stats.get(id);
      const oldElo = ratings.get(id);
      const newElo = oldElo - d;
      ratings.set(id, newElo);
      s.elo = newElo;
      s.p += 1;
      if (S === 0) s.w += 1;
      s.log.push({ k: match.k, d: -d === -0 ? 0 : -d, elo: newElo });
    });
  });

  return stats;
}

function eloMatches(t, D) {
  const matches = [];
  const keys = Object.keys(t.res);

  for (const k of keys) {
    if (D.isValid(k)) {
      const m = D.find(k);
      let a = m.A ? [...m.A] : [m.a];
      let b = m.B ? [...m.B] : [m.b];

      if (m.A) {
        const guests = t.mx?.guests || [];
        const swap = (p) => {
          let lastIdx = -1;
          for (let i = 0; i < guests.length; i++) {
            if (guests[i].p === p && guests[i].at <= m.at) {
              lastIdx = i;
            }
          }
          return lastIdx !== -1 ? "g" + lastIdx : p;
        };
        a = a.map(swap);
        b = b.map(swap);
      }

      matches.push({
        a: a,
        b: b,
        sa: m.sa,
        sb: m.sb,
        k: k
      });
    }
  }

  matches.sort((x, y) => {
    const mX = D.find(x.k);
    const mY = D.find(y.k);
    if (mX.at !== mY.at) {
      return mX.at - mY.at;
    }
    return mX.n - mY.n;
  });

  return matches;
}

function eloTable(rows, name, label) {
  const header = `<div class="sheet"><table class="tb elo"><thead><tr><th>№</th><th>${esc(label)}</th><th>Эло</th><th>±</th><th>И</th><th>%</th></tr></thead><tbody>`;
  
  let html = "";
  let lastElo = null;
  let rank = 0;

  rows.forEach((row, index) => {
    if (row.elo !== lastElo) {
      rank = index + 1;
    }
    lastElo = row.elo;

    const diff = row.elo - ELO_START;
    let diffStr = "0";
    let diffClass = "";
    if (diff > 0) {
      diffStr = `+${diff}`;
      diffClass = "up";
    } else if (diff < 0) {
      diffStr = `\u2212${Math.abs(diff)}`;
      diffClass = "down";
    }

    const share = row.p === 0 ? "–" : `${pct(row.w, row.p)}%`;
    html += `<tr data-a="elo" data-t="${esc(row.t)}"><td>${rank}</td><td><button>${esc(name(row.t))}</button></td><td><b>${row.elo}</b></td><td class="${diffClass}">${diffStr}</td><td>${row.p}</td><td>${share}</td></tr>`;
  });

  return `${header}${html}</tbody></table></div>`;
}

// Все участники турнира с рейтингом, от сильного к слабому. Замены от организатора идут отдельными строками.
const eloName = (t, id) => typeof id === "string" ? t.mx.guests[+id.slice(1)].who + " (замена)" : t.teams[id];
function eloRows(t, D) {
  const got = eloCalc(eloMatches(t, D));
  t.teams.forEach((_, i) => { if (!got.has(i)) got.set(i, { t: i, elo: ELO_START, p: 0, w: 0, log: [] }); });
  return [...got.values()].sort((x, y) => y.elo - x.elo || y.w - x.w || String(x.t).localeCompare(String(y.t), "ru", { numeric: true }));
}
function eloScreen() {
  return `<p class="note">Все начинают турнир с ${ELO_START}. Нажмите на строку, чтобы увидеть изменения по матчам.</p>` + eloTable(eloRows(T, D), id => eloName(T, id), solo(T) ? "Игрок" : "Команда");
}
function eloHistory(id) {
  const r = eloRows(T, D).find(x => String(x.t) === id), sign = d => d > 0 ? "+" + d : d < 0 ? "−" + -d : "0";
  dialog(`<h2>${esc(eloName(T, r.t))}</h2><p>Рейтинг Эло: ${r.elo}</p>${r.log.length ? `<ul class="evs">${r.log.slice().reverse().map(x => {
    const m = D.find(x.k);
    return `<li><b>${sign(x.d)}</b><span>${esc(sideName(m, 0))} против ${esc(sideName(m, 1))}, ${m.sa}:${m.sb}. Стало ${x.elo}</span></li>`;
  }).join("")}</ul>` : "<p>Сыгранных матчей пока нет.</p>"}<div class="acts"><button class="btn" data-d="x">Закрыть</button></div>`, () => {});
}
