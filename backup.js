"use strict";
function backupSave(db) {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const filename = `mixer-${year}-${month}-${day}.json`;
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Разбирает файл копии. Возвращает {list, skipped} или null, если это не копия Mixer или в ней нет ни одного целого турнира.
function backupList(text) {
    let data;
    try {
        data = JSON.parse(text);
    } catch (e) {
        return null;
    }
    if (!data || !Array.isArray(data.list)) return null;
    const list = data.list.filter(backupValid);
    return list.length || !data.list.length ? { list, skipped: data.list.length - list.length } : null;
}

// Турнир годится, если у него верные поля и по нему строится сетка
function backupValid(t) {
    const isObj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
    const isScore = (x) => Array.isArray(x) && Number.isInteger(x[2]) && Number.isInteger(x[3]);
    if (!isObj(t) || typeof t.id !== "string" || typeof t.name !== "string" || !Object.hasOwn(FORMATS, t.format)) return false;
    if (!Array.isArray(t.teams) || !t.teams.every((x) => typeof x === "string") || countError(t.format, t.teams.length)) return false;
    if (!isObj(t.res) || !Object.values(t.res).every(isScore)) return false;
    if (t.format === "mx" && !(isObj(t.mx) && Array.isArray(t.mx.stages) && t.mx.stages.length && Array.isArray(t.mx.log))) return false;
    if (t.live != null && !(isObj(t.live) && Object.values(t.live).every((x) => Array.isArray(x) && /^[01]+$/.test(x[2])))) return false;
    try {
        const D = derive(t);
        D.stats();
        D.next(1);
        return true;
    } catch (e) {
        return false;
    }
}

function backupLoad(onReady, onError) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.onchange = async () => {
        const file = input.files[0];
        if (!file) return;
        const text = await file.text();
        const found = backupList(text);
        if (found === null) {
            onError("Это не резервная копия Mixer.");
        } else {
            onReady(found.list, found.skipped);
        }
    };
    input.click();
}
