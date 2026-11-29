// TEST ONLY: text pictures of the chapter page, the plan reader and the chapter menu (see snapshot.js).
(() => {
  const outline = (el, depth = 0) => {
    if (el.nodeType === 3) { const t = el.textContent.trim(); return t ? "  ".repeat(depth) + JSON.stringify(t.slice(0, 40)) + "\n" : ""; }
    if (el.nodeType !== 1 || el.tagName === "svg") return "";
    if (el.classList.contains("scripture")) return "  ".repeat(depth) + "scripture\n";
    const attrs = [el.id && "#" + el.id, typeof el.className === "string" && el.className && "." + el.className.trim().split(/\s+/).join("."), el.hidden && "[hidden]", el.open && "[open]", el.disabled && "[disabled]", el.getAttribute("aria-label") && "[label=" + el.getAttribute("aria-label") + "]"].filter(Boolean).join("");
    return "  ".repeat(depth) + el.tagName.toLowerCase() + attrs + "\n" + [...el.childNodes].map(c => outline(c, depth + 1)).join("");
  };
  const wait = (n = 150) => new Promise(r => setTimeout(r, n));
  const fake = { speak: async () => {}, stop: async () => {}, onState() {}, onLine() {} };
  window.snapChapter = async function (label) {
    const out = {};
    const keep = ttsCap;
    if (!$("dialog").hidden) closeDialog();
    store("bp.script", null); store("bp.recent", []); S.drafts = {};
    const pid = sortedPlans()[0].id;
    saveMe(m => { m.plans[pid] = { done: {}, joinedAt: "x" }; return m; });
    await wait(300);
    const grab = async (name, fn, root) => { fn(); await wait(); out[name] = outline(root()); };
    for (const [name, marks] of [["plain", {}], ["noted", { cn: { "42_2": { text: "筆記", at: "2026-01-01" } }, rd: { "42_0": "2026-01-01T00:00:00Z", "42_2": "2026-01-01T00:00:00Z" } }]]) {
      MARKS = normMarks(marks); S.back = null;
      await grab("bible " + name, () => { closeSheet(); S.tab = "bible"; S.pos = { bi: 42, ci: 2 }; render(); }, () => $("view"));
      await grab("reader first " + name, () => openReader(pid, 0, 0), () => $("reader"));
      await grab("reader last " + name, () => openReader(pid, 0, dayFlat(allPlans()[pid], 0).length - 1), () => $("reader"));
      closeReader();
    }
    MARKS = normMarks({});
    ttsCap = fake;
    S.tab = "bible"; S.pos = { bi: 42, ci: 2 }; render();
    await grab("menu with voice", () => $("chapMenu").click(), () => $("dialog"));
    closeDialog(); ttsCap = null; render();
    await grab("menu without voice", () => $("chapMenu").click(), () => $("dialog"));
    closeDialog(); ttsCap = keep; render();
    sessionStorage.setItem("chap." + label, JSON.stringify(out));
    return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.split("\n").length]));
  };
  window.compareChapter = function () {
    const a = JSON.parse(sessionStorage.getItem("chap.before")), b = JSON.parse(sessionStorage.getItem("chap.after"));
    const diffs = {};
    for (const k of Object.keys(a)) if (a[k] !== b[k]) {
      const x = a[k].split("\n"), y = b[k].split("\n"); let i = 0; while (i < x.length && x[i] === y[i]) i++;
      diffs[k] = { line: i, before: x.slice(i, i + 6), after: y.slice(i, i + 6), sizes: [x.length, y.length] };
    }
    return JSON.stringify(diffs);
  };
})();
