// TEST ONLY: press every button on every screen and report errors. Load into a mock test page, then `await monkey()`.
window.monkey = async function () {
  const problems = [], seen = new Set();
  let current = "", clicks = 0;
  const note = (what) => { const k = current + " | " + String(what).slice(0, 160); if (!seen.has(k)) { seen.add(k); problems.push(k); } };
  const onErr = (e) => note("error " + e.message), onRej = (e) => note("rejection " + ((e.reason && (e.reason.message || e.reason.code)) || e.reason));
  addEventListener("error", onErr); addEventListener("unhandledrejection", onRej);
  const origError = console.error; console.error = (...a) => { note("console " + a.map(x => (x && x.message) || x).join(" ")); };
  const wait = (n = 5) => new Promise(r => setTimeout(r, n));
  // leave the page alone: no reloads, no file pickers, no real clipboard
  const origClick = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function () { if (this.type !== "file") origClick.call(this); };
  try { navigator.clipboard.writeText = async () => {}; } catch {}
  const SKIP = /重新整理|重新連線|重設$|重新下載經文|永久清除/;
  const reset = () => { if (!$("dialog").hidden) closeDialog(); if (SEL.set.size) clearSel(); if (!$("sheet").hidden) { if (SH.kind === "designer") closeDesigner(); else closeSheet(); } if (!$("reader").hidden) closeReader(); if (typeof stopAuto === "function") stopAuto(); S.confirm = null; S.editing = null; };
  const data = new Map(window.__data);
  const restore = async () => { window.__data.clear(); for (const [k, v] of data) window.__data.set(k, JSON.parse(JSON.stringify(v))); await db.doc("plans/zz").set({}); await db.doc("plans/zz").delete(); await wait(40); };
  const press = async (name, open, rootOf, limit = 60) => {
    for (let i = 0; i < limit; i++) {
      current = name; reset();
      try { await open(); } catch (e) { note("open " + e.message); return; }
      await wait();
      const root = rootOf(); if (!root) return;
      const buttons = [...root.querySelectorAll("button, summary, [role=button]")].filter(b => !b.disabled);
      if (i >= buttons.length) return;
      const b = buttons[i], label = (b.getAttribute("aria-label") || b.textContent || b.className).trim().slice(0, 24);
      if (SKIP.test(label)) continue;
      current = name + " › " + label;
      try { b.click(); clicks++; } catch (e) { note("click " + e.message); }
      await wait(8);
      // one level deeper: whatever just opened gets its first few buttons pressed
      if (!$("dialog").hidden) for (const inner of [...$("dialog").querySelectorAll("button")].filter(x => !x.disabled && !SKIP.test(x.textContent)).slice(0, 8)) {
        if (!inner.isConnected) break;
        current = name + " › " + label + " › " + inner.textContent.slice(0, 16);
        try { inner.click(); clicks++; } catch (e) { note("click " + e.message); }
        await wait(4);
      }
      if (document.body.textContent.includes("畫面出了點問題")) note("error card shown");
    }
    await restore();
  };
  const pid = () => sortedPlans()[0] && sortedPlans()[0].id;
  const view = () => $("view"), sheet = () => $("sheet"), reader = () => $("reader");
  for (const tab of ["today", "bible", "tools", "friends"]) await press(tab, () => switchTab(tab), view);
  await press("plans", () => { switchTab("plan"); S.detail = null; render(); }, view, 20);
  for (const pane of ["progress", "group", "pray", "more"]) await press("plan " + pane, () => { switchTab("plan"); S.detail = pid(); render(); const b = document.querySelector(`[data-k=${pane}]`); if (b) b.click(); }, () => document.querySelectorAll(".pane")[["progress", "group", "pray", "more"].indexOf(pane)], 40);
  await press("reader", () => openReader(pid(), 0, 0), reader, 30);
  await press("reader end", () => openReader(pid(), 0, dayFlat(allPlans()[pid()], 0).length - 1), reader, 30);
  await press("selbar", () => { switchTab("bible"); toggleSel(S.pos.bi, S.pos.ci, 1); }, () => $("selbar"), 20);
  for (const key of Object.keys(EXT.pages)) await press("page " + key, () => openPage(key, key === "meeting" ? { pid: pid() } : key === "focusread" ? { bi: 42, ci: 2 } : {}), sheet, 25);
  for (const k of ["topics", "people", "harmony"]) await press(k + " detail", () => openPage(k, { i: 0 }), sheet, 8);
  for (const t of ["books", "hl", "bm", "nt", "mem"]) await press("picker " + t, () => openPicker(t), sheet, 20);
  await press("record", () => openRecord(), sheet, 20);
  await press("help", () => openHelp(), sheet, 6);
  await press("designer", () => openDesigner(), sheet, 60);
  await press("designer edit", () => openDesigner(allPlans()[pid()]), sheet, 20);
  await press("search", () => { openSearch(); SH.q = "平安"; renderResults($("results")); }, sheet, 12);
  await press("display", () => openDisplay(), () => $("dialog"), 50);
  await press("header", () => switchTab("bible"), () => $("top"), 8);
  reset(); console.error = origError; HTMLInputElement.prototype.click = origClick;
  removeEventListener("error", onErr); removeEventListener("unhandledrejection", onRej);
  return JSON.stringify({ clicks, problems: problems.slice(0, 30), total: problems.length });
};
