// TEST ONLY: text pictures of dialogs, the verse toolbar and the plan list, plus the dialog behaviours.
(() => {
  const outline = (el, depth = 0) => {
    if (el.nodeType === 3) { const t = el.textContent.trim(); return t ? "  ".repeat(depth) + JSON.stringify(t.slice(0, 40)) + "\n" : ""; }
    if (el.nodeType !== 1 || el.tagName === "svg") return "";
    const attrs = [el.id && "#" + el.id, typeof el.className === "string" && el.className && "." + el.className.trim().split(/\s+/).join("."), el.hidden && "[hidden]", el.disabled && "[disabled]"].filter(Boolean).join("");
    return "  ".repeat(depth) + el.tagName.toLowerCase() + attrs + "\n" + [...el.childNodes].map(c => outline(c, depth + 1)).join("");
  };
  const wait = (n = 150) => new Promise(r => setTimeout(r, n));
  window.snapMisc = async function (label) {
    const out = {}, keep = [S.rawPlans, S.members, S.legacyPlan, ttsCap, navigator.share];
    if (!$("dialog").hidden) closeDialog();
    const grab = async (name, fn, root) => { await fn(); await wait(); out[name] = outline(root()); };
    // dialogs
    await grab("confirm dialog", () => resetPrefs(), () => $("dialog")); closeDialog();
    await grab("note dialog", () => openNote(42, 2, [0]), () => $("dialog"));
    // behaviours: unsaved text guard, then discard on the second try
    $("noteText").value = "還沒儲存的長長筆記"; $("dialog").querySelector(".scrim").click();
    out["guard first tap keeps"] = String(!$("dialog").hidden);
    $("dialog").querySelector(".scrim").click();
    out["guard second tap closes"] = String($("dialog").hidden);
    await grab("long dialog", () => openDisplay(), () => $("dialog"));
    const tab = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    $("dialog").querySelector(".dialog").focus(); document.dispatchEvent(tab);
    out["tab kept inside"] = String($("dialog").contains(document.activeElement));
    closeDialog();
    // verse toolbar
    ttsCap = { speak: async () => {}, stop: async () => {}, onState() {}, onLine() {} }; navigator.share = async () => {};
    S.tab = "bible"; S.pos = { bi: 42, ci: 2 }; render();
    await grab("selbar one verse", () => { clearSel(); toggleSel(42, 2, 15); }, () => $("selbar"));
    await grab("selbar two verses", () => toggleSel(42, 2, 16), () => $("selbar"));
    clearSel(); ttsCap = keep[3];
    // plan list
    const plan = (id, extra) => ({ id, name: "計劃" + id, startDate: "2026-11-01", days: 90, readDays: [0, 1, 2, 3, 4, 5, 6], tracks: [{ name: "a", items: [{ b: 40, from: 1, to: 16 }] }], createdAt: id, ...extra });
    S.legacyPlan = null; S.members = {};
    S.rawPlans = {}; plansCache = { raw: null, legacy: null, out: null };
    await grab("plans none", () => { S.tab = "plan"; S.detail = null; render(); }, () => $("view"));
    S.rawPlans = Object.fromEntries("abcdefg".split("").map(k => [k, plan(k, k === "g" ? { startDate: "2020-01-01", days: 3 } : {})]));
    S.members = { u_me: { nickname: "我", plans: { a: { done: {}, joinedAt: "x" }, b: { done: {}, joinedAt: "x" }, g: { done: { 0: "x", 1: "x", 2: "x" }, joinedAt: "x" } } } };
    plansCache = { raw: null, legacy: null, out: null };
    await grab("plans many", () => { S.tab = "plan"; S.detail = null; render(); }, () => $("view"));
    [S.rawPlans, S.members, S.legacyPlan] = keep; navigator.share = keep[4]; plansCache = { raw: null, legacy: null, out: null }; S.tab = "today"; render();
    sessionStorage.setItem("misc." + label, JSON.stringify(out));
    return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.length > 6 ? v.split("\n").length : v]));
  };
  window.compareMisc = function () {
    const a = JSON.parse(sessionStorage.getItem("misc.before")), b = JSON.parse(sessionStorage.getItem("misc.after"));
    const diffs = {};
    for (const k of Object.keys(a)) if (a[k] !== b[k]) {
      const x = a[k].split("\n"), y = b[k].split("\n"); let i = 0; while (i < x.length && x[i] === y[i]) i++;
      diffs[k] = { line: i, before: x.slice(i, i + 6), after: y.slice(i, i + 6), sizes: [x.length, y.length] };
    }
    return JSON.stringify(diffs);
  };
})();
