"use strict";
// Скачивание картинок сетки и списка матчей.
// Страницы раздела, из которых получится картинка. В «Списке» нет таблиц и страниц, где соперники ещё не определены.
function pagesOf(S, kind) {
  const all = Array.from({ length: S.count }, (_, i) => i);
  if (kind !== "list") return all;
  if (S.kind === "table" || !S.count) return [];
  return S.kind === "round" ? (listed(S.page(0)).length ? all : []) : all.filter(i => listed(S.page(i)).length);
}
const pics = n => n + " " + plural(n, "картинка", "картинки", "картинок");
let picked = null; // отмеченные группы Mixer, пока окно открыто
function saveMenu() { picked = null; saveDialog(mode === "log" && view === "games" ? "list" : "grid"); }
function saveDialog(kind) {
  const S = D.sections[sec], here = view === "games" && mode === "grid", mine = here ? pagesOf(S, kind) : [], n = D.sections.reduce((s, x) => s + pagesOf(x, kind).length, 0);
  const item = (d, title, sub, k) => `<button class="item" data-d="${d}"><span><b>${title}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</span><em>${pics(k)}</em></button>`;
  const note = kind === "grid" ? "Сетка или таблица. Следующий матч обведён и подписан." : "Только матчи, где уже известны обе стороны.";
  const body = solo(T) ? mixSaveBody(kind) : (mine.includes(pg) ? item("one", "То, что на экране", S.title + (S.count > 1 ? ", часть " + (pg + 1) : ""), 1) : "") + (mine.length > 1 ? item("sec", "Весь раздел", S.title, mine.length) : "")
    + (!n ? '<p class="note">Пока нет матчей, где известны обе стороны.</p>' : n <= 300 ? item("all", "Весь турнир", "", n) : `<p class="note">Весь турнир занял бы ${pics(n)}. Скачивайте его по разделам: откройте нужный в разделе «Матчи».</p>`);
  dialog(`<h2>Скачать картинки</h2><div class="two">${[["grid", "Сетка"], ["list", "Список"]].map(([k, l]) => `<button data-d="kind-${k}" aria-pressed="${k === kind}">${l}</button>`).join("")}</div><p class="note">${note}</p>${body}
    <div class="acts"><button class="btn ghost" data-d="x">Отмена</button>${solo(T) ? '<button class="btn" data-d="mix"></button>' : ""}</div>`, (act, b) => {
    if (act.startsWith("kind-")) { if (solo(T)) picked = mixSavePicked(); return saveDialog(act.slice(5)); }
    if (act === "stage") return mixSaveStage(b);
    const list = act === "one" ? [[S, pg]] : (act === "mix" ? mixSavePicked().map(i => D.sections[i]) : act === "sec" ? [S] : D.sections).flatMap(s => pagesOf(s, kind).map(i => [s, i]));
    if (!list.length) return;
    dlg.close(); saveImages(list, kind);
  });
  if (solo(T)) { $$("input", dlg).forEach(i => { i.onchange = mixSaveCount; }); mixSaveCount(); }
}
let saving = false;
async function saveImages(list, kind) {
  if (saving) return;
  saving = true;
  const t = T, d = D, stamp = Date.now().toString(36);
  try {
    for (let i = 0; i < list.length; i++) {
      if (list.length > 1) toast(`Сохраняю ${i + 1} из ${list.length}`);
      await new Promise(r => setTimeout(r, 30));
      const url = pageImage(t, d, list[i][0], list[i][1], kind).toDataURL("image/png");
      const file = `${fileSafe(t.name)} ${fileSafe(list[i][0].title)} ${stamp}-${String(i + 1).padStart(3, "0")}.png`;
      if (native) {
        const r = native.png(file, url.slice(url.indexOf(",") + 1));
        if (r === "ask") return toast("Разрешите доступ к памяти и нажмите ещё раз");
        if (r !== "ok") return toast("Не удалось сохранить картинку. Проверьте свободное место.");
      } else { const a = document.createElement("a"); a.href = url; a.download = file; a.click(); }
    }
    toast(native ? "" : "Картинки скачаны");
  } finally { saving = false; }
}
