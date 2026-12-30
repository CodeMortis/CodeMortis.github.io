// Проигрывает турниры всех форматов случайными счетами и проверяет сетку. Запуск: node tests/engine.test.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const dir = path.join(__dirname, "../");
const api = new Function(["util.js", "engine.js", "mixer-util.js", "mixer.js"].map(f => fs.readFileSync(dir + f, "utf8")).join("\n") +
  "; return {derive,applyScore,drawTeams,locate,swissMax,seedOrder,snakeOrder,rrRounds,rrPair,plural,pct,esc,fileSafe,shuffle,SIZES};")();
const { derive, applyScore, SIZES } = api;
const mk = (format, n, o = {}) => Object.assign({ id: "x", name: "T", format, teams: Array.from({ length: n }, (_, i) => "T" + i), third: false, reset: true, draws: false, rounds: 3, group: null, po: "se", res: {} }, o);

function checkPages(D) {
  let pages = 0;
  for (const S of D.sections) for (let p = 0; p < S.count; p++) {
    const P = S.page(p); pages++;
    let teams;
    if (P.type === "table") teams = P.rows.length;
    else if (P.type === "cross") teams = P.L.ids.length;
    else if (P.type === "round") teams = P.ms.length * 2 + (P.rest != null ? 1 : 0);
    else {
      const ms = P.cols.flatMap(c => c.ms).concat(P.extra || []), on = new Set(ms);
      assert(ms.length && ms.every(Boolean), "пустая страница " + P.title);
      const slots = new Set(), named = new Set();
      ms.forEach(m => [[m.s1, m.w1, m.a, 1], [m.s2, m.w2, m.b, 2]].forEach(([s, w, t, x]) => { if (t != null) named.add(t); if (!s || !on.has(s)) slots.add(s ? s.k + w : m.k.replace("g1", "g0") + x); }));
      if (!P.cols.some(c => c.title === "Повторный")) assert(slots.size <= 8, P.title + ": " + slots.size);
      teams = named.size;
    }
    assert(teams <= 8, P.title + ": команд " + teams);
  }
  return pages;
}
function play(t, rnd = Math.random) {
  checkPages(derive(t));
  for (let g = 0; g < 100000; g++) {
    const D = derive(t), next = D.next(1000);
    if (!next.length) break;
    for (const m of next) {
      let a = Math.floor(rnd() * 5), b = Math.floor(rnd() * 5);
      if (a === b && !m.draw) a++;
      t.res[m.k] = [m.a, m.b, a, b, g];
    }
  }
  const D = derive(t);
  assert(D.done && D.champions.length, "не завершён " + t.format + t.teams.length);
  assert.strictEqual(Object.keys(t.res).filter(k => !D.isValid(k)).length, 0);
  assert.strictEqual(new Set(D.places.map(p => p.t)).size, t.teams.length, "места");
  assert.strictEqual(D.places.length, t.teams.length);
  checkPages(D);
  for (const k of Object.keys(t.res).slice(0, 300)) { const at = api.locate(D, k); assert(at, "не найден " + k); assert.strictEqual(D.find(k).k, k); }
  return D;
}
const cnt = t => Object.keys(t.res).length;

// функции из util.js
assert.deepStrictEqual(api.seedOrder(8), [0, 7, 3, 4, 1, 6, 2, 5]);
assert.deepStrictEqual(api.snakeOrder(8, 4), [0, 3, 4, 7, 1, 2, 5, 6]);
assert.deepStrictEqual([1, 2, 5, 11, 21, 112, 104].map(n => api.plural(n, "a", "b", "c")), ["a", "b", "c", "c", "a", "c", "b"]);
assert.strictEqual(api.pct(0, 0), 0); assert.strictEqual(api.pct(2, 3), 67);
assert.strictEqual(api.esc(`<a b="1">&'`).includes("<"), false);
assert.strictEqual(api.fileSafe("///"), "turnir"); assert.strictEqual(api.fileSafe("Кубок №1/2"), "Кубок 12");
{ const a = [1, 2, 3, 4]; assert.deepStrictEqual(api.shuffle(a).sort(), [1, 2, 3, 4]); assert.deepStrictEqual(a, [1, 2, 3, 4]); }

for (const n of SIZES) for (const third of [false, true]) {
  const t = mk("se", n, { third }), D = play(t);
  assert.strictEqual(cnt(t), n - 1 + (third ? 1 : 0));
  assert.strictEqual(D.places.filter(p => p.from === 3).length, third ? 1 : 2);
}
for (const n of SIZES) for (let k = 0; k < 6; k++) {
  const t = mk("de", n, { reset: k % 2 === 0 }), D = play(t);
  assert([2 * n - 2, 2 * n - 1].includes(cnt(t)));
  const s = D.stats();
  s.forEach((r, i) => { if (!D.champions.includes(i) && t.reset) assert.strictEqual(r.l, 2, "вылет после двух поражений"); });
  assert.strictEqual(D.places.filter(p => p.from === 3).length, 1);
}
for (const n of [2, 3, 4, 5, 7, 8, 9, 16, 33, 60]) {
  const t = mk("rr", n, { draws: n % 2 === 0 }); play(t);
  assert.strictEqual(new Set(Object.values(t.res).map(x => [x[0], x[1]].sort((a, b) => a - b).join())).size, n * (n - 1) / 2);
}
for (const n of SIZES) for (let r = Math.min(3, n / 2); r <= api.swissMax(n); r++) for (let k = 0; k < 4; k++) {
  const t = mk("sw", n, { rounds: r, draws: k % 2 === 0 }); play(t);
  assert.strictEqual(new Set(Object.values(t.res).map(x => [x[0], x[1]].sort((a, b) => a - b).join())).size, n * r / 2, "повторная пара в Swiss " + n + "/" + r);
}
let combos = 0;
for (const n of SIZES) for (let size = 4; size <= n / 2; size *= 2) for (let adv = 1; adv < size && adv <= 8; adv *= 2) {
  const G = n / size; if (adv * G < 4) continue;
  for (const fmt of ["rr", "sw"]) for (const po of ["se", "de"]) {
    const t = mk("gp", n, { group: { fmt, size, adv, rounds: Math.min(3, api.swissMax(size)) }, po, third: true }), D = play(t);
    combos++;
    const first = [...D.keys.values()].filter(m => m.k.startsWith("p_u0"));
    assert.strictEqual(first.length, adv * G / 2);
    first.forEach(m => assert.notStrictEqual(Math.floor(m.a / size), Math.floor(m.b / size), "одна группа в первом матче плей-офф"));
    if (adv === 2) for (let g = 0; g < G; g++) { // обе команды группы в разных половинах
      const at = first.flatMap((m, i) => [m.a, m.b].filter(x => Math.floor(x / size) === g).map(() => i < first.length / 2));
      assert.deepStrictEqual(at.sort(), [false, true]);
    }
  }
}
// правка раннего результата сбрасывает только зависимые матчи
{
  const t = mk("se", 8); play(t);
  const [a, b, x, y] = t.res["_u0i0"], r = applyScore(t, "_u0i0", [y, x]);
  assert(r.lost >= 1 && r.lost <= 2);
  assert.strictEqual(applyScore(t, "_u0i0", [x + 1, y + (x > y ? 0 : 2)]).lost, 0);
}
// 999 команд
{
  const t0 = Date.now(), t = mk("rr", 999);
  for (let r = 0; r < 999; r += 50) for (let i = 1; i < 500; i++) { const p = api.rrPair(999, r, i); t.res[`_r${r}i${i}`] = [p[0], p[1], i % 3 + 1, 0, 1]; }
  const D = derive(t); assert.strictEqual(D.num, 498501); D.sections[500].page(0); D.next(30); D.stats();
  console.log("999 команд:", Date.now() - t0, "мс");
  assert(Date.now() - t0 < 1500);
}
console.log("Все проверки пройдены, вариантов групп с плей-офф:", combos);
