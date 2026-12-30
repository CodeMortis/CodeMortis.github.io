"use strict";
// Плавающее окно с сеткой. Возвращает false, если открыть его не удалось. Повторный вызов закрывает окно.
let floatWin = null;
async function floatToggle() {
  if (window.Bridge) return Bridge.pip() !== "no";
  if (floatWin && !floatWin.closed) { floatWin.close(); floatWin = null; return true; }
  if (!window.documentPictureInPicture) return !!(floatWin = open("pip.html", "mixerFloat", "popup,width=400,height=250"));
  try {
    floatWin = await documentPictureInPicture.requestWindow({ width: 400, height: 250 });
    floatWin.document.body.style.margin = "0";
    floatWin.document.body.innerHTML = `<iframe src="${new URL("pip.html", location.href)}" title="Сетка" style="border:0;width:100vw;height:100vh;display:block"></iframe>`;
    floatWin.addEventListener("pagehide", () => { floatWin = null; });
    return true;
  } catch (e) { return false; }
}
