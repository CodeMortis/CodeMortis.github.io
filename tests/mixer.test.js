// Проигрывает турниры Mixer со случайными счетами, правками и заменами. Запуск: node tests/mixer.test.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const dir = path.join(__dirname, "../");
const M = new Function(["util.js", "mixer-util.js", "engine.js", "mixer.js"].map(f => fs.readFileSync(dir + f, "utf8")).join("\n") +
  "; return {derive,locate,mixStart,mixAct,mixSplits,mixMatches,mixRank,mixTie,mixTop,countError,mixSubs,mixGroup,mixPending,mixLedgerOf,lastKey};")();
const rnd = n => Math.floor(Math.random() * n), pick = (a, n) => a.slice().sort(() => Math.random() - 0.5).slice(0, n);
const WINS = [[2, 0], [2, 1], [1, 2], [0, 2]];
const mk = (n, seeding = "list") => { const t = { id: "x", name: "T", format: "mx", teams: Array.from({ length: n }, (_, i) => "P" + i), res: {} }; t.mx = M.mixStart(t, seeding, "Орг"); return t; };
const act = (t, a) => { const r = M.mixAct(t, a); if (r.err) return r; t.res = r.res; t.mx = r.mx; return r; };

// разбиения
const canon = m => m.map(x => x.slice().sort((a, b) => a - b).join()).sort().join("|");
assert.strictEqual(new Set(M.mixSplits().map(canon)).size, 10);
for (let i = 0; i < 50; i++) assert.strictEqual(new Set(M.mixMatches([4, 9, 11, 20, 3, 7]).map(canon)).size, 10);
// ранжирование и ничьи
const R = a => M.mixRank(a.map((pts, t) => ({ t, pts })));
assert.deepStrictEqual(R([5, 9, 9, 1, 0, 0]).map(r => r.place), [1, 1, 3, 4, 5, 5]);
assert.strictEqual(M.mixTie(R([9, 9, 8, 7, 7, 7])), null);
assert.deepStrictEqual(M.mixTie(R([12, 10, 10, 10, 10, 1])), { ids: [1, 2, 3, 4], need: 2 });
assert.deepStrictEqual(M.mixTie(R([10, 10, 10, 10, 10, 10])).need, 3);
const P = a => a.map((pts, t) => ({ t, pts }));
assert.deepStrictEqual(M.mixTop(P([3, 9, 5]), 2), { sure: [1, 2], tie: [], need: 0 });
assert.deepStrictEqual(M.mixTop(P([5, 9, 5, 5]), 3), { sure: [1], tie: [0, 2, 3], need: 2 });
assert.strictEqual(M.mixTop(P([1]), 2), null);
assert.deepStrictEqual(M.mixTop(P([4, 4]), 2).need, 0);
// очки: 0:2 -> 0, 1:2 -> 1, 2:1 и 2:0 -> 2
for (const v of WINS) {
  const t = mk(6); act(t, { type: "score", s: 0, g: 0, i: 0, v });
  const [a, b] = t.mx.stages[0].groups[0].ms[0], pts = Object.fromEntries(M.mixGroup(t, 0, 0).rows.map(r => [r.t, r.pts]));
  a.forEach(p => assert.strictEqual(pts[p], v[0])); b.forEach(p => assert.strictEqual(pts[p], v[1]));
}
assert(M.mixAct(mk(6), { type: "score", s: 0, g: 0, i: 0, v: [3, 1] }).err);
assert.deepStrictEqual([5, 6, 7, 8, 9, 13, 999].map(n => !M.countError("mx", n)), [false, true, false, false, true, true, true]);

function check(t) {
  const D = M.derive(t);
  t.mx.stages.forEach((S, s) => {
    const st = D.stages[s].states, active = {};
    st.forEach(x => {
      assert.strictEqual(new Set(x.G.ids).size, x.G.ids.length);
      if (x.G.ms) { assert.strictEqual(x.G.ids.length, 6); assert.strictEqual(x.G.ms.length, 10); if (!(x.G.subs || []).length) assert.strictEqual(new Set(x.G.ms.map(canon)).size, 10); assert(x.rows.every(r => r.pts <= 20.5)); }
      (x.ok ? x.top : x.G.ids).forEach(p => { assert(!active[p], "игрок в двух группах"); active[p] = 1; });
    });
    if (t.mx.stages[s + 1]) assert.deepStrictEqual(t.mx.stages[s + 1].start.slice().sort((a, b) => a - b), st.flatMap(x => x.top).sort((a, b) => a - b));
  });
  for (const k in t.res) { assert(D.isValid(k), "лишний счёт " + k); }
  Object.keys(t.res).slice(-5).forEach(k => assert(M.locate(D, k)));
  return D;
}
const seen = {};
function run(n, chaos) {
  const t = mk(n, rnd(2) ? "list" : "random");
  for (let step = 0; step < 100000; step++) {
    const D = M.derive(t), p = D.now.pending;
    if (D.done) break;
    if (chaos && Math.random() < 0.04) { // правка любого сыгранного матча
      const ks = Object.keys(t.res), k = ks[rnd(ks.length)], m = k && D.find(k);
      if (m) { const log = t.mx.log.length, r = act(t, { type: "score", s: m.s, g: m.g, i: m.i, v: WINS[rnd(4)], why: "ошибка", needWhy: true }); if (r.err) { assert(/уже играет/.test(r.err), r.err); seen.conflict = 1; } else { if (r.lost) seen.lost = 1; if (t.mx.log.length > log) seen.edit = 1; } check(t); continue; }
    }
    if (chaos && Math.random() < 0.02) {
      const list = M.mixSubs(t), x = D.now.states.find(x => x.G.ms && !x.full);
      if (list.length && x) { assert(M.mixAct(t, { type: "sub", s: x.s, g: x.g, out: x.G.ids[0], in: list[0], why: " ", needWhy: true }).err); assert(!act(t, { type: "sub", s: x.s, g: x.g, out: x.G.ids[rnd(6)], in: list[rnd(list.length)], why: "неявка", needWhy: true }).err); seen.sub = 1; check(t); continue; }
    }
    if (p) {
      seen[p.type] = 1; let r;
      if (p.type === "tie") r = act(t, { type: "tie", s: p.s, g: p.g, ids: pick(p.ids, p.need), why: "решение", needWhy: true });
      else if (p.type === "wait" || p.type === "extra") { assert(p.pick, "некем добрать " + n); r = act(t, { type: p.type, s: p.s, ids: pick(p.pick.tie, p.pick.need), why: "добор", needWhy: true }); }
      else r = act(t, { type: p.type, seeding: rnd(2) ? "list" : "random" });
      assert(!r.err, r.err); check(t); continue;
    }
    const open = D.next(chaos ? 3 : 1000); assert(open.length, "тупик, игроков " + n);
    for (const m of open) act(t, { type: "score", s: m.s, g: m.g, i: m.i, v: WINS[rnd(4)] });
  }
  const D = check(t);
  assert(D.done); assert.strictEqual(D.champions.length, 3);
  assert(M.mixAct(t, { type: "score", s: 0, g: 0, i: 0, v: [2, 0] }).err);
  assert.strictEqual(new Set(D.places.map(p => p.t)).size, n); assert.strictEqual(D.places.length, n);
  D.stages.forEach(x => { if (x.states.length > 1 && x.states.length % 2) seen.odd = (seen.odd || new Set()).add(n); });
  return t;
}
for (let n = 6; n <= 100; n++) if (!M.countError("mx", n)) for (let k = 0; k < 3; k++) run(n, false);
for (let k = 0; k < 250; k++) { let n; do n = 6 + rnd(45); while (M.countError("mx", n)); run(n, true); }
{ const t0 = Date.now(), t = mk(999); M.derive(t); console.log("999 игроков:", Date.now() - t0, "мс"); }
console.log("Mixer: все проверки пройдены. Встретились:", Object.keys(seen).join(", "), "| нечётное число групп осталось при игроков:", [...(seen.odd || [])].join(", ") || "нет");
// правка исхода: +0,5 остаётся, если спорят те же игроки, и снимается, если ничья изменилась
{
  let kept = 0, dropped = 0;
  for (let n = 0; n < 4000 && (kept < 20 || dropped < 20); n++) {
    const t = mk(6);
    for (let i = 0; i < 10; i++) act(t, { type: "score", s: 0, g: 0, i, v: WINS[rnd(4)] });
    const tie = M.mixGroup(t, 0, 0).tie; if (!tie) continue;
    act(t, { type: "tie", s: 0, g: 0, ids: tie.ids.slice(0, tie.need), why: "x" });
    const top = M.mixGroup(t, 0, 0).top.join(); act(t, { type: "score", s: 0, g: 0, i: rnd(10), v: WINS[rnd(4)], why: "x", needWhy: true });
    const G = t.mx.stages[0].groups[0], adj = G.adj; G.adj = {};
    const raw = JSON.stringify(M.mixGroup(t, 0, 0).tie); G.adj = adj;
    if (Object.keys(adj).length) { kept++; assert.strictEqual(raw, JSON.stringify(tie)); assert(M.mixGroup(t, 0, 0).ok); }
    else { dropped++; assert.notStrictEqual(raw, JSON.stringify(tie)); }
  }
  assert(kept >= 20 && dropped >= 20, kept + " " + dropped);
}
console.log("Правка исхода: проверки пройдены");
