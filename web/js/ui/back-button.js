"use strict";
/* The phone's back button. Loaded before boot.js. */

/* ---------- the phone's back button closes what is on top ----------
   Only when the app is the whole page (own server or local); inside another site's frame history is left alone. */
const layerOpen = () => !$("dialog").hidden || !$("sheet").hidden || !$("reader").hidden || SEL.set.size > 0;
function closeTop() {
  if (!$("dialog").hidden) { if (typeof mayClose !== "function" || mayClose()) closeDialog(); }
  else if (SEL.set.size) clearSel();
  else if (!$("sheet").hidden) {
    if (SH.kind === "designer") closeDesigner();
    else if (EXT.pages[SH.kind] && SH.arg && SH.arg.i != null) openPage(SH.kind, {});   // detail → its list
    else closeSheet();
  } else if (!$("reader").hidden) closeReader();
}
function watchBackButton() {
  let armed = false;
  const arm = () => { if (!armed && layerOpen()) { history.pushState({ layer: true }, ""); armed = true; } };
  new MutationObserver(() => setTimeout(arm, 0)).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["hidden"] });
  window.addEventListener("popstate", () => { armed = false; if (layerOpen()) { closeTop(); setTimeout(arm, 0); } });
}
if (window.self === window.top) watchBackButton();
