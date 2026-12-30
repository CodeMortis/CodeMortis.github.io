// Рейтинг Эло: формула, порядок матчей, замены, полные турниры. Запуск: node tests/elo.test.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const X = new Function(["util.js", "engine.js", "mixer-util.js", "mixer.js", "elo.js", "backup.js"].map(f => fs.readFileSync(path.join(__dirname, "..", f), "utf8")).join("\n") +
  "; return {derive,applyScore,mixStart,mixAct,mixPending,backupList,eloCalc,eloMatches,eloRows,eloTable,eloName};")();
const mk = (format, n, o = {}) => Object.assign({ id: "x", name: "T", format, teams: Array.from({ length: n }, (_, i) => "T" + i), third: false, reset: true, draws: false, bo: 2, rounds: 3, group: null, po: "se", res: {}, live: {} }, o);
const rnd = () => [[2, 0], [2, 1], [1, 2], [0, 2]][Math.floor(Math.random() * 4)];
const calc = l => X.eloCalc(l), g = (a, b, sa, sb) => ({ a, b, sa, sb, k: "x" });

// формула
{
  let r = calc([g([0], [1], 2, 0)]);
  assert.deepStrictEqual([...r.values()], [{ t: 0, elo: 1016, p: 1, w: 1, log: [{ k: "x", d: 16, elo: 1016 }] }, { t: 1, elo: 984, p: 1, w: 0, log: [{ k: "x", d: -16, elo: 984 }] }]);
  r = calc([g([0], [1], 0, 2)]); assert.deepStrictEqual([r.get(0).w, r.get(1).w, r.get(0).elo, r.get(1).elo], [0, 1, 984, 1016]);
  r = calc([g([0], [1], 1, 1)]);
  for (const x of r.values()) { assert.strictEqual(x.w, 0); assert(Object.is(x.log[0].d, 0)); assert.strictEqual(x.elo, 1000); }
  // 1016 против 984: ожидание 0.546, победа слабого даёт 17
  r = calc([g([0], [1], 2, 0), g([0], [1], 0, 2)]); assert.deepStrictEqual([r.get(0).elo, r.get(1).elo], [999, 1001]);
  // тройка: средний рейтинг, у всех одинаковое изменение
  r = calc([g([0], [1], 2, 0), g([0, 2, 3], [1, 4, 5], 1, 2)]);
  assert.deepStrictEqual([0, 2, 3, 1, 4, 5].map(i => r.get(i).log.at(-1).d), [-16, -16, -16, 16, 16, 16]);
  assert.strictEqual(calc([]).size, 0);
}
function check(t) {
  const D = X.derive(t), rows = X.eloRows(t, D), n = Object.keys(t.res).length, per = t.format === "mx" ? 6 : 2;
  assert.strictEqual(rows.reduce((s, r) => s + r.elo - 1000, 0), 0);
  assert.strictEqual(rows.reduce((s, r) => s + r.p, 0), n * per);
  for (const r of rows) { assert.strictEqual(r.elo, 1000 + r.log.reduce((s, x) => s + x.d, 0)); r.log.forEach(x => assert(D.find(x.k) && Math.abs(x.d) <= 32)); }
  const html = X.eloTable(rows, id => X.eloName(t, id), "Игрок"); assert(!/NaN|undefined|null/.test(html)); assert.strictEqual(html.split("<tr data-a").length - 1, rows.length);
  return rows;
}
// все командные форматы до конца
for (const t of [mk("se", 11, { third: true }), mk("de", 7), mk("rr", 7), mk("sw", 10), mk("gp", 16, { group: { fmt: "rr", size: 4, adv: 2, rounds: 3 } })]) {
  check(t);
  for (let D = X.derive(t), i = 0, m; (m = D.next(1)[0]); i++) { const r = X.applyScore(t, m.k, rnd(), D); t.res = r.res; D = r.D; t.res[m.k][4] = i >> 1; }
  assert.strictEqual(check(t).length, t.teams.length);
  // порядок: по времени, при равном времени по номеру
  const D = X.derive(t), o = X.eloMatches(t, D).map(x => D.find(x.k));
  o.forEach((m, i) => i && assert(m.at > o[i - 1].at || m.at === o[i - 1].at && m.n > o[i - 1].n));
  // лишний счёт не считается
  assert.strictEqual(X.eloMatches(Object.assign({}, t, { res: Object.assign({ _zz: [0, 1, 2, 0, 1] }, t.res) }), Object.assign({}, D, { isValid: k => k !== "_zz" })).length, o.length);
}
// Mixer: полный турнир с заменой от организатора
const act = (t, a) => { const r = X.mixAct(t, a); assert(!r.err, r.err); t.res = r.res; t.mx = r.mx; };
for (const n of [6, 9, 12, 18]) {
  const t = mk("mx", n); t.mx = X.mixStart(t, "list", "Орг");
  let guest = false, clock = 1; const real = Date.now; Date.now = () => clock++;
  for (let i = 0; i < 999; i++) {
    const D = X.derive(t), m = D.next(1)[0];
    if (D.done) break;
    if (m) {
      const lost = t.mx.stages.length === 1 && !guest && D.played() === 4;
      if (lost) {
        const before = X.eloRows(t, D).find(r => r.t === 0);
        act(t, { type: "guest", s: 0, g: 0, out: 0, who: "<Аза>", why: "не пришёл", needWhy: true }); guest = before;
      }
      act(t, { type: "score", s: m.s, g: m.g, i: m.i, v: rnd() }); continue;
    }
    const s = t.mx.stages.length - 1, p = X.mixPending(t, s);
    const need = p.type === "tie" ? p.ids.slice(0, p.need) : p.pick ? p.pick.tie.slice(0, p.pick.need) : [];
    act(t, { type: p.type, s, g: p.g, ids: need, why: "жребий", seeding: "random" });
  }
  Date.now = real;
  assert(X.derive(t).done);
  const rows = check(t), old = rows.find(r => r.t === 0), g0 = rows.find(r => r.t === "g0");
  assert.deepStrictEqual(old, guest); assert(g0.p > 0); assert.strictEqual(X.eloName(t, "g0"), "<Аза> (замена)");
  assert(!X.eloTable(rows, id => X.eloName(t, id), "Игрок").includes("<Аза>"));
  assert.strictEqual(X.backupList(JSON.stringify({ list: [t] })).list.length, 1);
  delete t.mx.guests; assert.strictEqual(check(t).length, n); // сохранение без записей о заменах
}
console.log("Проверки Эло пройдены");
