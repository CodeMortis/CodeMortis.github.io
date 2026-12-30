// Расположение матчей в сетке на экране. Запуск: node tests/bracket.test.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const X = new Function(["util.js", "engine.js", "bracket.js"].map(f => fs.readFileSync(path.join(__dirname, "..", f), "utf8")).join("\n") + "; return {derive,applyScore,treeModel,CARD};")();
for (const format of ["se", "de"]) for (let n = format === "de" ? 3 : 2; n <= 128; n += n < 34 ? 1 : 13) {
  const t = { format, teams: Array.from({ length: n }, (_, i) => "T" + i), third: true, reset: true, bo: 2, res: {}, live: {} };
  let D = X.derive(t);
  if (n < 20) for (let m; (m = D.next(1)[0]);) { const r = X.applyScore(t, m.k, [0, 2], D); t.res = r.res; D = r.D; } // вторая сторона побеждает: будет повторный гранд-финал
  const shown = new Set();
  for (const tree of D.trees) {
    const M = X.treeModel(tree);
    M.list.forEach(m => shown.add(m.k));
    tree.cols.forEach((_, b) => {
      const { y, h } = M.layout(b);
      M.list.forEach(m => { assert(Number.isFinite(y.get(m)), `${format}${n} ${m.k}`); if (M.col.get(m) >= b) assert(y.get(m) >= 0 && y.get(m) + X.CARD <= h); });
      for (let c = b; c < tree.cols.length; c++) {
        const ys = M.list.filter(m => M.col.get(m) === c).map(m => y.get(m)).sort((p, q) => p - q);
        ys.forEach((v, i) => assert(!i || v - ys[i - 1] >= X.CARD, `${format}${n}: матчи раунда ${c} налезают`));
      }
    });
  }
  assert.strictEqual(shown.size, D.num); // каждый матч стоит на экране
}
console.log("Сетка на экране: проверки пройдены");
