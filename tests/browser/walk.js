// TEST ONLY: walk every screen and report stray text or errors
window.walk = async function () {
  const o = { stray: [], errs: [], where: [] };
  const scan = (w) => { for (const root of ["view", "sheet", "dialog", "reader"]) { const it = document.createTreeWalker($(root), NodeFilter.SHOW_TEXT); let n; while ((n = it.nextNode())) if (/^(null|undefined|false|NaN|\[object .*\])$/.test(n.textContent.trim()) || /\bundefined\b|\[object /.test(n.textContent)) o.stray.push(w + ":" + root + ":" + n.textContent.slice(0, 40)); } };
  if (!$("dialog").hidden) closeDialog();
  const pid = sortedPlans()[0] && sortedPlans()[0].id;
  for (const tab of ["today", "bible", "plan", "tools", "friends"]) { switchTab(tab); scan(tab); }
  if (pid) { switchTab("plan"); S.detail = pid; render(); scan("detail"); openReader(pid, 0, 0); scan("reader0"); openReader(pid, 0, dayFlat(allPlans()[pid], 0).length - 1); scan("readerLast"); closeReader(); }
  for (const t of TOOLS) { try { t[1](); scan(t[0]); if (!$("dialog").hidden) closeDialog(); if (!$("sheet").hidden) closeSheet(); } catch (e) { o.errs.push(t[0] + " " + e.message); } }
  for (const k of ["topics", "people", "harmony"]) { openPage(k, { i: 2 }); scan(k + 2); }
  if (pid) { openPage("meeting", { pid }); scan("meeting"); SH.kind = "comments"; SH.cPlan = pid; renderSheet(true); scan("comments"); openDesigner(allPlans()[pid]); scan("designer"); closeDesigner(); }
  openSearch(); SH.q = "平安"; renderResults($("results")); scan("search"); closeSheet();
  switchTab("bible"); toggleSel(S.pos.bi, S.pos.ci, 0); scan("sel"); openNote(S.pos.bi, S.pos.ci, [0]); scan("note"); closeDialog(); openCard(S.pos.bi, S.pos.ci, [0]); scan("card"); closeDialog(); clearSel();
  if (S.members && pid) for (const id of Object.keys(S.members)) { openFriend(id); scan("friend"); closeDialog(); }
  openDisplay(); scan("display"); closeDialog(); switchTab("today");
  o.errs.push(...ERRORS); return JSON.stringify(o);
};
