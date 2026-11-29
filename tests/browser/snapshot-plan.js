// TEST ONLY: text pictures of the plan page in several situations (see snapshot.js).
(() => {
  const outline = (el, depth = 0) => {
    if (el.nodeType === 3) { const t = el.textContent.trim(); return t ? "  ".repeat(depth) + JSON.stringify(t.slice(0, 40)) + "\n" : ""; }
    if (el.nodeType !== 1 || el.tagName === "svg") return "";
    const attrs = [el.id && "#" + el.id, typeof el.className === "string" && el.className && "." + el.className.trim().split(/\s+/).join("."), el.hidden && "[hidden]", el.disabled && "[disabled]", el.getAttribute("aria-pressed") && "[pressed=" + el.getAttribute("aria-pressed") + "]", el.getAttribute("style") && "[style]", el.tagName === "SELECT" && "[value=" + el.value + "]"].filter(Boolean).join("");
    return "  ".repeat(depth) + el.tagName.toLowerCase() + attrs + "\n" + [...el.childNodes].map(c => outline(c, depth + 1)).join("");
  };
  const wait = (n = 120) => new Promise(r => setTimeout(r, n));
  const iso = "2026-01-01T00:00:00.000Z";
  window.snapPlan = async function (label) {
    const out = {};
    if (!$("dialog").hidden) closeDialog();
    const keep = [S.rawPlans, S.members, S.notes, S.legacyPlan];
    const plan = (extra) => ({ id: "a", name: "甲", startDate: addDays(S.today, -12), days: 30, readDays: [0, 1, 2, 3, 4, 5, 6], tracks: [{ name: "a", items: [{ b: 0, from: 1, to: 30 }] }], createdBy: "u_me", ...extra });
    const m = (done, nickname) => ({ nickname, plans: { a: { done, joinedAt: iso } } });
    const run = async (name, setup) => {
      S.rawPlans = { a: plan() }; S.members = {}; S.notes = {}; S.legacyPlan = null; S.confirm = null; S.allDays = {}; S.cal = {}; S.drafts = {};
      store("bp.memberSort", null); store("bp.planPrefs", null);
      setup(); plansCache = { raw: null, legacy: null, out: null };
      S.tab = "plan"; S.detail = "a"; render(); await wait(); render();
      out[name] = outline($("view"));
    };
    await run("not joined", () => {});
    await run("behind in a group", () => {
      S.rawPlans = { a: plan({ desc: "說明", notice: "公告", meet: { wd: 2, info: "8" }, extra: { verse: "腓4:13", goal: 40 } }) };
      S.members = { u_me: m({ 0: iso, 1: iso, 2: iso, 5: iso }, "我"), u_b: m({ 0: new Date().toISOString() }, "乙"), u_c: m({}, "丙") };
      S.notes = { u_b: { msgs: { x: { planId: "a", day: 0, text: "hi", at: iso } }, prayers: { p: { planId: "a", text: "禱", at: iso } } } };
    });
    await run("deleting", () => { S.members = { u_me: m({}, "我"), u_b: m({}, "乙") }; S.confirm = "del:a"; });
    await run("leaving", () => { S.members = { u_me: m({ 0: iso }, "我") }; S.confirm = "leave:a"; });
    [S.rawPlans, S.members, S.notes, S.legacyPlan] = keep; S.confirm = null; S.detail = null; plansCache = { raw: null, legacy: null, out: null }; S.tab = "today"; render();
    sessionStorage.setItem("plan." + label, JSON.stringify(out));
    return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.split("\n").length]));
  };
  window.comparePlan = function () {
    const a = JSON.parse(sessionStorage.getItem("plan.before")), b = JSON.parse(sessionStorage.getItem("plan.after"));
    const diffs = {};
    for (const k of Object.keys(a)) if (a[k] !== b[k]) {
      const x = a[k].split("\n"), y = b[k].split("\n"); let i = 0; while (i < x.length && x[i] === y[i]) i++;
      diffs[k] = { line: i, before: x.slice(i, i + 6), after: y.slice(i, i + 6), sizes: [x.length, y.length] };
    }
    return JSON.stringify(diffs);
  };
})();
