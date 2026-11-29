// TEST ONLY: a text picture of screens under fixed situations, to prove a refactor changed nothing.
// Load into a mock test page, then `await snapshot("before")`, change the code, reload, `await snapshot("after")`,
// and `compareSnapshots()`.
(() => {
  const outline = (el, depth = 0) => {
    if (el.nodeType === 3) { const t = el.textContent.trim(); return t ? "  ".repeat(depth) + JSON.stringify(t.slice(0, 60)) + "\n" : ""; }
    if (el.nodeType !== 1 || el.tagName === "svg") return "";
    const attrs = [el.id && "#" + el.id, typeof el.className === "string" && el.className && "." + el.className.trim().split(/\s+/).join("."), el.hidden && "[hidden]", el.open && "[open]", el.getAttribute("aria-pressed") && "[pressed=" + el.getAttribute("aria-pressed") + "]"].filter(Boolean).join("");
    return "  ".repeat(depth) + el.tagName.toLowerCase() + attrs + "\n" + [...el.childNodes].map(c => outline(c, depth + 1)).join("");
  };
  const wait = (n = 150) => new Promise(r => setTimeout(r, n));
  const iso = "2026-01-01T00:00:00.000Z";
  const plan = (id, offset, days, extra) => ({ id, name: "計劃" + id, startDate: addDays(S.today, offset), days, readDays: [0, 1, 2, 3, 4, 5, 6], tracks: [{ name: "a", items: [{ b: 40, from: 1, to: 16 }] }], createdAt: id, ...extra });
  const base = () => {
    if (!$("dialog").hidden) closeDialog();
    for (const k of Object.keys(localStorage)) if (k.startsWith("bp.") && k !== "bp.welcomed") localStorage.removeItem(k);
    store("bp.welcomed", true); store("bp.seenRound", APP_ROUND);
    MARKS = normMarks({}); S.members = {}; S.notes = {}; S.rawPlans = {}; S.legacyPlan = null; S.openThread = {}; S.votdPick = null; S.remindersOpen = false; S.drafts = {};
    plansCache = { raw: null, legacy: null, out: null };
  };
  const member = (plans, nickname) => ({ nickname, plans });
  const joined = (done = {}) => ({ done, joinedAt: iso });
  const SCENARIOS = {
    empty() {},
    single() { S.rawPlans = { a: plan("a", -1, 16) }; S.members = { u_me: member({ a: joined({ 0: iso }) }, "我") }; },
    rich() {
      S.rawPlans = { a: plan("a", -1, 16, { notice: "公告".repeat(40), meet: { wd: wday(addDays(S.today, 1)), info: "8pm" }, extra: { verse: "腓4:13", goal: 50 } }) };
      S.members = { u_me: member({ a: joined({ 0: iso }) }, "我"), u_friend: member({ a: joined({ 0: iso, 1: new Date().toISOString() }) }, "友") };
      S.notes = { u_friend: { prayers: { p: { planId: "a", text: "請代禱", at: iso } }, msgs: { m: { planId: "a", day: 1, text: "分享一下", at: new Date().toISOString() } }, cheers: { u_me: new Date().toISOString() } } };
      store("bp.partner", "u_friend"); store("bp.goal", 7);
      MARKS.hl = { "42_2_15": "y", "42_2_16": "y", "18_22_0": "g" }; MARKS.mem = { "42_2_15": "x" }; MARKS.gr = { [addDays(S.today, -7)]: { text: "感謝" } };
    },
    many() {
      S.rawPlans = { a: plan("a", -1, 16), b: plan("b", -2, 16), c: plan("c", -3, 16), d: plan("d", 5, 16), e: plan("e", -40, 5), f: plan("f", 0, 16) };
      S.members = { u_me: member({ a: joined({ 1: iso }), b: joined(), c: joined({ 3: iso }), d: joined(), e: joined() }, "我") };
      store("bp.planPrefs", { b: { pin: true }, c: {} });
      store("bp.todayTools", true); store("bp.hideCards", ["lookback"]);
    },
  };
  window.snapshot = async function (label) {
    const out = {};
    const keep = [S.rawPlans, S.members, S.notes, S.legacyPlan, MARKS];
    for (const [name, set] of Object.entries(SCENARIOS)) {
      base(); set(); plansCache = { raw: null, legacy: null, out: null };
      S.tab = "today"; render(); await wait(); render();
      out[name] = outline($("view"));
    }
    [S.rawPlans, S.members, S.notes, S.legacyPlan, MARKS] = keep; plansCache = { raw: null, legacy: null, out: null }; render();
    sessionStorage.setItem("snap." + label, JSON.stringify(out));
    return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.split("\n").length]));
  };
  window.compareSnapshots = function () {
    const a = JSON.parse(sessionStorage.getItem("snap.before")), b = JSON.parse(sessionStorage.getItem("snap.after"));
    const diffs = {};
    for (const k of Object.keys(a)) if (a[k] !== b[k]) {
      const x = a[k].split("\n"), y = b[k].split("\n"); let i = 0; while (i < x.length && x[i] === y[i]) i++;
      diffs[k] = { line: i, before: x.slice(i, i + 5), after: y.slice(i, i + 5), sizes: [x.length, y.length] };
    }
    return JSON.stringify(diffs);
  };
})();
