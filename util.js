"use strict";
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
function plural(n, one, few, many) {
  const d = n % 10, teen = n % 100 > 10 && n % 100 < 15;
  return !teen && d === 1 ? one : !teen && d > 1 && d < 5 ? few : many;
}
// Число со словом: «3 матча»
const matchesN = n => n + " " + plural(n, "матч", "матча", "матчей");
const teamsN = n => n + " " + plural(n, "команда", "команды", "команд");
const groupsN = n => n + " " + plural(n, "группа", "группы", "групп");
const upper = s => s[0].toUpperCase() + s.slice(1), lower = s => s[0].toLowerCase() + s.slice(1);
const pct = (w, p) => p ? Math.round(w / p * 100) : 0;
const fileSafe = s => s.replace(/[^\p{L}\d\s\-_]/gu, "").trim().slice(0, 40) || "turnir";

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Места в сетке: сильные номера встречаются как можно позже
function seedOrder(n) {
  let a = [0];
  while (a.length < n) { const last = a.length * 2 - 1; a = a.flatMap(x => [x, last - x]); }
  return a.slice(0, n);
}
// Группы змейкой: 1-2-3-4, затем 4-3-2-1
function snakeOrder(n, size) {
  const groups = n / size, out = Array(n);
  for (let s = 0; s < n; s++) {
    const row = Math.floor(s / groups), c = s % groups;
    out[(row % 2 ? groups - 1 - c : c) * size + row] = s;
  }
  return out;
}

const rrRounds = n => n % 2 ? n : n - 1;
// Пара номер i в туре r. null: сопернику нет места, команда отдыхает
function rrPair(n, r, i) {
  const m = rrRounds(n), a = i ? (r + i) % m : m, b = i ? (r - i + m) % m : r;
  if (a >= n || b >= n) return null;
  return (r + i) % 2 ? [b, a] : [a, b];
}
