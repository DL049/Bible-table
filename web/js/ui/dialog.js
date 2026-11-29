"use strict";
/* How every dialog behaves, in one place: swipe down to close, a close button when it is long,
   action buttons that stay in view, keyboard focus kept inside, and typed text protected. */

let typed = [], dirtyWarned = 0;
const hasUnsaved = () => typed.some(([t, v]) => t.isConnected && t.value !== v && t.value.trim().length > 3);
// the first attempt to close over unsaved text only warns; a second one within a few seconds discards it
function mayClose() {
  if (!hasUnsaved() || Date.now() - dirtyWarned < 4000) return true;
  dirtyWarned = Date.now(); toast("還沒儲存。再做一次就放棄剛打的字"); return false;
}

function swipeToClose(box) {
  let y0 = null;
  box.addEventListener("touchstart", (e) => { y0 = box.scrollTop <= 0 && !/TEXTAREA|INPUT/.test(e.target.tagName) ? e.touches[0].clientY : null; }, { passive: true });
  box.addEventListener("touchend", (e) => { if (y0 != null && e.changedTouches[0].clientY - y0 > 110 && box.scrollTop <= 0 && mayClose()) closeDialog(); y0 = null; }, { passive: true });
}
function addCloseButton(box) {
  const x = h("button", { class: "dlg-x", "aria-label": "關閉", onclick: () => { if (mayClose()) closeDialog(); }, hidden: true }, svg(ICON.close));
  box.prepend(x);
  requestAnimationFrame(() => { x.hidden = box.scrollHeight <= box.clientHeight + 4; });   // only when there is something to scroll
}

const baseOpenDialog = openDialog;
openDialog = function (...kids) {
  baseOpenDialog(...kids);
  const box = $("dialog").querySelector(".dialog"), last = box.lastElementChild;
  swipeToClose(box);
  typed = [...box.querySelectorAll("textarea:not([readonly])")].map(t => [t, t.value]);
  if (last && last.classList.contains("row") && last.querySelector(".btn")) last.classList.add("actions");
  addCloseButton(box);
};

// tapping outside or pressing Escape must not lose typed text
$("dialog").addEventListener("click", (e) => { if (e.target.classList.contains("scrim") && !mayClose()) e.stopPropagation(); }, true);
window.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("dialog").hidden && !mayClose()) e.stopImmediatePropagation(); }, true);
// Tab stays inside the open dialog
document.addEventListener("keydown", (e) => {
  if (e.key !== "Tab" || $("dialog").hidden) return;
  const box = $("dialog").querySelector(".dialog"); if (!box) return;
  const f = [...box.querySelectorAll("button, input, textarea, select, [tabindex='0']")].filter(x => !x.disabled && !x.hidden);
  if (!f.length) return;
  const first = f[0], last = f[f.length - 1], inside = box.contains(document.activeElement);
  if (e.shiftKey && (!inside || document.activeElement === first || document.activeElement === box)) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && (!inside || document.activeElement === last)) { e.preventDefault(); first.focus(); }
});
