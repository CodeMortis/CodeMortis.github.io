"use strict";
// Копия всех турниров в файле. В приложении файлы открывает и сохраняет сам телефон.
function backupSave(db) {
  const d = new Date(), two = n => String(n).padStart(2, "0"), name = `mixer-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.json`, text = JSON.stringify(db, null, 2);
  if (window.Bridge) return Bridge.saveText(name, text);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "application/json" })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function backupLoad(onReady, onError) {
  const input = document.createElement("input");
  input.type = "file"; input.accept = ".json,application/json";
  input.onchange = async () => {
    if (!input.files[0]) return;
    const found = backupList(await input.files[0].text());
    if (found) onReady(found.list, found.skipped); else onError("Это не резервная копия Mixer.");
  };
  input.click();
}

// Разбирает файл копии. Возвращает {list, skipped} или null, если это не копия Mixer или в ней нет ни одного целого турнира.
function backupList(text) {
  let all;
  try { all = JSON.parse(text).list; } catch (e) { return null; }
  if (!Array.isArray(all)) return null;
  const list = all.filter(backupValid);
  return list.length || !all.length ? { list, skipped: all.length - list.length } : null;
}
// Турнир годится, если у него верные поля и по нему строится сетка
function backupValid(t) {
  const isObj = x => x !== null && typeof x === "object" && !Array.isArray(x), isText = x => typeof x === "string", all = (x, ok) => isObj(x) && Object.values(x).every(ok);
  if (!isObj(t) || !isText(t.id) || !isText(t.name) || !Object.hasOwn(FORMATS, t.format)) return false;
  if (!Array.isArray(t.teams) || !t.teams.every(isText) || countError(t.format, t.teams.length)) return false;
  if (!all(t.res, x => Array.isArray(x) && Number.isInteger(x[2]) && Number.isInteger(x[3]))) return false;
  if (t.format === "mx" && !(isObj(t.mx) && Array.isArray(t.mx.stages) && t.mx.stages.length && Array.isArray(t.mx.log))) return false;
  if (t.live != null && !all(t.live, x => Array.isArray(x) && /^[01]+$/.test(x[2]))) return false;
  try { const D = derive(t); D.stats(); D.next(1); return true; } catch (e) { return false; }
}
