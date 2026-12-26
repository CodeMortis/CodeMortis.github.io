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

function backupList(text) {
    let data;
    try {
        data = JSON.parse(text);
    } catch (e) {
        return null;
    }
    if (data === null || typeof data !== "object" || !Array.isArray(data.list)) {
        return null;
    }
    const isObj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
    if (!data.list.every((x) =>
        isObj(x) &&
        typeof x.id === "string" &&
        typeof x.name === "string" &&
        x.format === "mx" &&
        Array.isArray(x.teams) &&
        x.teams.every((t) => typeof t === "string") &&
        isObj(x.res) &&
        isObj(x.mx) &&
        Array.isArray(x.mx.stages) &&
        x.mx.stages.length > 0
    )) {
        return null;
    }
    return data.list;
}

function backupLoad(onReady, onError) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.onchange = async () => {
        const file = input.files[0];
        if (!file) return;
        const text = await file.text();
        const list = backupList(text);
        if (list === null) {
            onError("Это не резервная копия Mixer.");
        } else {
            onReady(list);
        }
    };
    input.click();
}
