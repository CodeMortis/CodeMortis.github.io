"use strict";
let floatWin = null;
async function floatToggle() {
    if (floatWin && !floatWin.closed) {
        floatWin.close();
        floatWin = null;
        return "closed";
    }
    if (window.documentPictureInPicture) {
        try {
            floatWin = await window.documentPictureInPicture.requestWindow({ width: 400, height: 250 });
            const doc = floatWin.document;
            doc.body.style.margin = "0";
            const iframe = doc.createElement("iframe");
            iframe.src = new URL("pip.html", location.href).href;
            iframe.style.cssText = "border:0;width:100vw;height:100vh;display:block";
            iframe.title = "Сетка";
            doc.body.appendChild(iframe);
            floatWin.addEventListener("pagehide", () => { floatWin = null; });
            return "open";
        } catch (e) {
            return "blocked";
        }
    }
    const win = window.open("pip.html", "mixerFloat", "popup,width=400,height=250");
    if (!win) return "blocked";
    floatWin = win;
    return "popup";
}
