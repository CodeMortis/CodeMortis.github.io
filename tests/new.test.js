// Любое число команд, начатые матчи, старые сохранения и копии. Запуск: node tests/new.test.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const X = new Function(["util.js", "engine.js", "mixer-util.js", "mixer.js", "backup.js"].map(f => fs.readFileSync(path.join(__dirname, "..", f), "utf8")).join("\n") +
  "; return {derive,applyScore,drawTeams,locate,mixStart,mixAct,countError,goalOf,tally,bracketSize,backupList,BYE,swissMax,FORMATS};")();
const mk = (format, n, o = {}) => Object.assign({ id: "x", name: "T", format, teams: Array.from({ length: n }, (_, i) => "T" + i), third: false, reset: true, draws: false, bo: 2, rounds: 3, group: null, po: "se", res: {}, live: {} }, o);
const rnd = () => [[2, 0], [2, 1], [1, 2], [0, 2]][Math.floor(Math.random() * 4)];
function play(t) {
  for (let D = X.derive(t), i = 0; ; i++) {
    const m = D.next(1)[0];
    if (!m) { assert(D.done, `не завершён ${t.format} ${t.teams.length}`); return D; }
    assert(m.a >= 0 && m.b >= 0 && !m.bye && m.n > 0);
    assert(!/undefined|null|NaN/.test([m.ha, m.hb].join()), "подсказка " + m.ha + m.hb);
    const r = X.applyScore(t, m.k, rnd(), D);
    assert.strictEqual(r.lost, 0); t.res = r.res; D = r.D; assert(i < 9000);
  }
}
for (let n = 2; n <= 128; n += n < 40 ? 1 : 11) {
  for (const third of [false, true]) {
    const t = mk("se", n, { third }), D = play(t), real = Object.keys(t.res).length;
    assert.strictEqual(real, D.num);
    // при трёх командах третье место получает единственный проигравший полуфинала
    assert.strictEqual(real, n - 1 + (third && n > 3 ? 1 : 0));
    ranks(D, n);
  }
  if (n >= 3) for (const reset of [false, true]) for (let k = 0; k < 3; k++) {
    const t = mk("de", n, { reset }), D = play(t);
    assert([2 * n - 2, 2 * n - 1].includes(Object.keys(t.res).length));
    if (reset) D.stats().forEach((r, i) => { if (!D.champions.includes(i)) assert.strictEqual(r.l, 2); });
    ranks(D, n);
  }
}
// у каждого одно место, и диапазоны вместе покрывают ровно места с 1 по n
function ranks(D, n) {
  assert.strictEqual(new Set(D.places.map(p => p.t)).size, n); assert.strictEqual(D.places.length, n);
  const by = {}; D.places.forEach(p => { (by[p.from] = by[p.from] || []).push(p); });
  let at = 1;
  while (at <= n) { const l = by[at]; assert(l, "нет места " + at + " из " + n); l.forEach(p => assert.strictEqual(p.to, at + l.length - 1, `${D.t.format} ${n}`)); at += l.length; }
  for (const S of D.sections) for (let p = 0; p < S.count; p++) assert(S.page(p));
  for (const k in D.t.res) assert(X.locate(D, k));
}
// по силе: без игры проходят первые в списке, первый и второй в разных половинах
for (const n of [5, 6, 7, 11, 12, 13, 24, 100]) {
  const names = Array.from({ length: n }, (_, i) => "S" + (i + 1)), t = mk("se", n);
  t.teams = X.drawTeams(names, t, "seed");
  assert.deepStrictEqual(t.teams.slice().sort(), names.slice().sort());
  const D = X.derive(t), busy = new Set(D.next(500).filter(m => m.k.startsWith("_u0")).flatMap(m => [t.teams[m.a], t.teams[m.b]])), free = X.bracketSize(n) - n;
  assert.deepStrictEqual(names.filter(x => !busy.has(x)), names.slice(0, free));
}
for (let n = 4; n <= 128; n += 2) for (let r = Math.min(3, n / 2); r <= X.swissMax(n); r++) {
  const t = mk("sw", n, { rounds: r }), D = play(t);
  if (n <= 60) assert.strictEqual(new Set(Object.values(t.res).map(x => [x[0], x[1]].sort((a, b) => a - b).join())).size, n * r / 2, `повтор пары ${n}/${r}`);
}
// начатый матч не влияет на таблицы и пропадает, если сменились команды
{
  const t = mk("se", 4); t.live = { _u0i0: [0, 1, "01"], _u1i0: [0, 2, "0"] };
  let D = X.derive(t);
  assert.strictEqual(D.find("_u0i0").live, "01"); assert(!D.find("_u0i0").done); assert.strictEqual(D.played(), 0); assert(!D.find("_u1i0").live);
  t.res = X.applyScore(t, "_u0i0", [2, 1]).res; assert(!X.derive(t).find("_u0i0").live);
  assert.deepStrictEqual(X.tally("010"), [2, 1]);
}
// правка не меняет время первого ввода
{
  const t = mk("rr", 4), k = X.derive(t).next(1)[0].k;
  t.res = X.applyScore(t, k, [2, 0]).res; t.res[k][4] = 7;
  assert.strictEqual(X.applyScore(t, k, [0, 2]).res[k][4], 7);
}
// старые сохранения без bo и live
{ const t = mk("se", 8); delete t.bo; delete t.live; assert.strictEqual(X.goalOf(t), 2); play(t); t.draws = true; assert.strictEqual(X.goalOf(t), 0); }
// копия со всеми форматами и с одним повреждённым турниром
{
  const gp = mk("gp", 16, { group: { fmt: "rr", size: 4, adv: 2, rounds: 3 } }), mx = mk("mx", 9); mx.mx = X.mixStart(mx, "list", "");
  const list = [mk("se", 6), mk("de", 5), mk("rr", 5), mk("sw", 6), gp, mx], load = l => X.backupList(JSON.stringify({ list: l }));
  assert.strictEqual(load(list).list.length, 6);
  assert.deepStrictEqual([load(list.concat({ id: "z", name: "z", format: "se" })).skipped, load([{ id: 1 }]), X.backupList("{"), X.backupList("null")], [1, null, null, null]);
  assert.strictEqual(load([mk("se", 6, { res: { _u0i0: [0, 1, "<b>", 0, 1] } })]), null);
  assert.strictEqual(load([Object.assign(mk("mx", 9), { mx: { stages: [{}], log: [] } })]), null);
}
console.log("Новые проверки пройдены");
