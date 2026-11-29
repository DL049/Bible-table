"use strict";
/* Round 10 — 查經與靈修: toolbox, topics, people, gospel harmony, book map, memory review,
   prayer journal, gratitude diary, reflection questions, chapter tools, focus mode, year review. */

/* ---------- small shared helpers ---------- */
function copyText(text, msg) {
  try { navigator.clipboard.writeText(text).then(() => toast(msg || "已複製"), () => showCopyDialog(text)); }
  catch { showCopyDialog(text); }
}
// "詩23:1-3" -> {bi, ci, vis}
function refOf(s) {
  const m = zh(String(s).replace(/\s/g, "").replace("：", ":")).match(/^(\D+)(\d+):(\d+)(?:-(\d+))?$/);
  if (!m) return null;
  const bi = findBook(m[1]), ci = +m[2] - 1;
  if (bi < 0 || !BIBLE.books[bi].chapters[ci]) return null;
  const vis = [];
  for (let v = +m[3]; v <= +(m[4] || m[3]); v++) { const i = findVi(bi, ci, v); if (i >= 0 && !vis.includes(i)) vis.push(i); }
  return vis.length ? { bi, ci, vis } : null;
}
const verseText = (r) => r.vis.map(v => BIBLE.books[r.bi].chapters[r.ci][v][1]).join("").replace(/^（[^）]*）/, "");
function passageCard(r, extra) {
  return h("section", { class: "passage" },
    h("button", { class: "passage-ref", onclick: () => goTo(r.bi, r.ci, r.vis[0]), text: refStr(r.bi, r.ci, r.vis) + " ›" }),
    h("div", { class: "votd-text", text: verseText(r) }),
    h("div", { class: "row", style: "gap:6px" },
      h("button", { class: "amen", onclick: () => copyText(selText(r.bi, r.ci, r.vis), "已複製經文"), text: "複製" }),
      h("button", { class: "amen", onclick: () => addMemory(r), text: r.vis.every(v => MARKS.mem[mk(r.bi, r.ci, v)]) ? "已在背經 ✓" : "加入背經" }),
      h("button", { class: "amen", onclick: () => openCard(r.bi, r.ci, r.vis), text: "圖卡" }), extra || null));
}
function addMemory(r) {
  const now = new Date().toISOString();
  for (const v of r.vis) MARKS.mem[mk(r.bi, r.ci, v)] = MARKS.mem[mk(r.bi, r.ci, v)] || now;
  saveMarks(); toast("已加入背經");
}
const chipGrid = (items) => h("div", { class: "bgrid" }, ...items.map(([label, run, sub]) => h("button", { onclick: run }, label, sub ? h("small", { class: "muted", style: "display:block;font-size:.72rem", text: sub }) : null)));

/* ---------- 99: toolbox on Today ---------- */
const TOOLS = [
  ["主題經文", () => openPage("topics"), "焦慮、盼望…"],
  ["聖經人物", () => openPage("people"), "認識他們的故事"],
  ["四福音對照", () => openPage("harmony"), "同一件事四個角度"],
  ["全本地圖", () => openPage("map"), "66 卷一眼看"],
  ["背經", () => openPage("memory"), "複習與默寫"],
  ["禱告簿", () => openPage("journal"), "只有你看得到"],
  ["感恩日記", () => openPage("thanks"), "每天一句"],
  ["年度回顧", () => openPage("year"), "今年讀了多少"],
];
function toolbox() {
  return h("section", { class: "card", id: "toolbox", style: "gap:10px" }, h("div", { class: "eyebrow", text: "靈修工具" }), chipGrid(TOOLS));
}

/* ---------- 100: verses by topic ---------- */
const TOPICS = [
  ["焦慮擔心", ["腓4:6-7", "彼前5:7", "太6:33-34", "賽41:10", "詩55:22", "約14:27"]],
  ["懼怕", ["賽43:1-2", "詩23:4", "提後1:7", "書1:9", "詩27:1", "詩56:3-4"]],
  ["疲倦", ["太11:28-30", "賽40:29-31", "詩62:1-2", "林後12:9", "加6:9"]],
  ["憂傷難過", ["詩34:18", "太5:4", "啟21:4", "詩147:3", "林後1:3-4", "詩30:5"]],
  ["盼望", ["耶29:11", "羅15:13", "哀3:22-24", "來6:19", "彼前1:3", "詩42:11"]],
  ["平安", ["約14:27", "約16:33", "賽26:3", "民6:24-26", "西3:15", "詩4:8"]],
  ["神的愛", ["約3:16", "羅5:8", "羅8:38-39", "約壹4:9-10", "耶31:3", "詩103:11-13"]],
  ["饒恕", ["約壹1:9", "弗4:32", "西3:13", "詩103:12", "太6:14-15", "賽1:18"]],
  ["彼此相愛", ["約13:34-35", "林前13:4-7", "約壹4:19-21", "羅12:9-10", "彼前4:8"]],
  ["智慧與抉擇", ["雅1:5", "箴3:5-6", "詩32:8", "箴16:9", "賽30:21", "詩119:105"]],
  ["信心", ["來11:1", "羅10:17", "可9:23-24", "弗2:8-9", "林後5:7"]],
  ["喜樂", ["腓4:4", "尼8:10", "詩16:11", "約15:11", "帖前5:16-18", "哈3:17-18"]],
  ["感恩", ["詩100:4-5", "帖前5:18", "西3:17", "詩103:1-5", "詩118:1"]],
  ["禱告", ["太7:7-8", "耶33:3", "約壹5:14", "詩145:18", "羅8:26", "太6:9-13"]],
  ["試探與爭戰", ["林前10:13", "雅4:7", "弗6:10-11", "詩119:11", "來4:15-16"]],
  ["工作與服事", ["西3:23-24", "林前15:58", "可10:45", "太5:16", "彼前4:10"]],
  ["供應與知足", ["腓4:19", "太6:26", "詩23:1", "來13:5", "提前6:6-8"]],
  ["孤單", ["來13:5", "詩139:7-10", "太28:20", "詩68:5-6", "申31:8"]],
  ["生病與醫治", ["詩41:3", "雅5:14-15", "賽53:4-5", "出15:26", "詩103:2-3"]],
  ["悔改與重新開始", ["林後5:17", "詩51:10-12", "賽43:18-19", "路15:20", "哀3:22-23"]],
];
EXT.pages.topics = {
  title: (a) => (a.i == null ? "主題經文" : TOPICS[a.i][0]),
  build(body, a) {
    if (a.i == null) { body.append(h("p", { class: "muted small", style: "margin:0", text: "心裡有什麼，就從那裡開始讀。" }), chipGrid(TOPICS.map(([name], i) => [zh(name), () => openPage("topics", { i })]))); return; }
    body.append(h("button", { class: "btn ghost sm", style: "align-self:flex-start;padding-left:0", onclick: () => openPage("topics"), text: "← 所有主題" }));
    for (const ref of TOPICS[a.i][1]) { const r = refOf(ref); if (r) body.append(passageCard(r)); }
  },
};

/* ---------- people of the Bible ---------- */
const PEOPLE = [
  ["亞當與夏娃", "最初的人，受造、犯罪，神仍預備救贖。", ["創2:7", "創3:15"]],
  ["挪亞", "在敗壞的世代與神同行，造方舟。", ["創6:8-9", "創9:13"]],
  ["亞伯拉罕", "信心之父，蒙召離開本地。", ["創12:1-3", "創15:6", "創22:8"]],
  ["雅各", "抓奪的人被神改名為以色列。", ["創28:15", "創32:28"]],
  ["約瑟", "從坑到王宮，看見神使惡變為好。", ["創39:2", "創50:20"]],
  ["摩西", "帶領以色列出埃及、領受律法。", ["出3:11-12", "出14:14", "申34:10"]],
  ["約書亞", "接續摩西，進入應許地。", ["書1:9", "書24:15"]],
  ["路得", "忠誠的外邦女子，大衛的曾祖母。", ["得1:16", "得2:12"]],
  ["撒母耳", "從小聽見神呼喚的先知。", ["撒上3:10", "撒上16:7"]],
  ["大衛", "合神心意的王，也是會悔改的人。", ["撒上17:45", "詩23:1", "詩51:10"]],
  ["以利亞", "在迦密山呼求獨一真神。", ["王上18:21", "王上19:12"]],
  ["以斯帖", "冒死為同胞進見王。", ["斯4:14", "斯4:16"]],
  ["約伯", "在苦難中仍持守。", ["伯1:21", "伯42:5"]],
  ["以賽亞", "看見聖潔的主並回應差遣。", ["賽6:8", "賽53:5"]],
  ["但以理", "在異鄉持守信仰。", ["但1:8", "但6:10"]],
  ["馬利亞", "謙卑順服，成為耶穌的母親。", ["路1:38", "路1:46-47"]],
  ["施洗約翰", "預備主的道路。", ["約1:29", "約3:30"]],
  ["彼得", "三次不認主，又被主挽回。", ["太16:16", "約21:17"]],
  ["約翰", "耶穌所愛的門徒。", ["約13:23", "約壹4:7"]],
  ["保羅", "逼迫教會的人成為外邦人的使徒。", ["徒9:15", "腓3:13-14", "提後4:7"]],
  ["抹大拉的馬利亞", "最早看見復活的主。", ["約20:16", "約20:18"]],
];
EXT.pages.people = {
  title: (a) => (a.i == null ? "聖經人物" : PEOPLE[a.i][0]),
  build(body, a) {
    if (a.i == null) {
      const list = h("div", { class: "list" });
      PEOPLE.forEach(([name, d], i) => list.append(h("button", { class: "item", onclick: () => openPage("people", { i }) }, h("span", { class: "grow" }, h("div", { class: "t", text: zh(name) }), h("div", { class: "s", text: zh(d) })), h("span", { class: "muted", text: "›" }))));
      body.append(list); return;
    }
    const [, d, refs] = PEOPLE[a.i];
    body.append(h("button", { class: "btn ghost sm", style: "align-self:flex-start;padding-left:0", onclick: () => openPage("people"), text: "← 所有人物" }), h("p", { class: "intro", style: "margin:0", text: zh(d) }));
    for (const ref of refs) { const r = refOf(ref); if (r) body.append(passageCard(r)); }
  },
};

/* ---------- 101: gospel harmony ---------- */
const HARMONY = [
  ["耶穌降生", "太1:18-25", "", "路2:1-20", "約1:14"],
  ["受洗", "太3:13-17", "可1:9-11", "路3:21-22", "約1:32-34"],
  ["曠野受試探", "太4:1-11", "可1:12-13", "路4:1-13", ""],
  ["呼召門徒", "太4:18-22", "可1:16-20", "路5:1-11", "約1:35-51"],
  ["迦拿婚筵", "", "", "", "約2:1-11"],
  ["重生之道", "", "", "", "約3:1-21"],
  ["撒瑪利亞婦人", "", "", "", "約4:7-26"],
  ["醫治癱子", "太9:1-8", "可2:1-12", "路5:17-26", ""],
  ["八福", "太5:3-12", "", "路6:20-23", ""],
  ["主禱文", "太6:9-13", "", "路11:2-4", ""],
  ["撒種的比喻", "太13:3-9", "可4:3-9", "路8:5-8", ""],
  ["平靜風浪", "太8:23-27", "可4:35-41", "路8:22-25", ""],
  ["餵飽五千人", "太14:13-21", "可6:30-44", "路9:10-17", "約6:1-14"],
  ["海面行走", "太14:22-33", "可6:45-52", "", "約6:16-21"],
  ["彼得認耶穌是基督", "太16:13-20", "可8:27-30", "路9:18-21", "約6:67-69"],
  ["登山變像", "太17:1-8", "可9:2-8", "路9:28-36", ""],
  ["好撒瑪利亞人", "", "", "路10:25-37", ""],
  ["浪子的比喻", "", "", "路15:11-32", ""],
  ["好牧人", "", "", "", "約10:11-18"],
  ["拉撒路復活", "", "", "", "約11:32-44"],
  ["祝福小孩子", "太19:13-15", "可10:13-16", "路18:15-17", ""],
  ["撒該", "", "", "路19:1-10", ""],
  ["榮入耶路撒冷", "太21:1-11", "可11:1-11", "路19:28-40", "約12:12-19"],
  ["潔淨聖殿", "太21:12-13", "可11:15-17", "路19:45-46", "約2:13-17"],
  ["最大的誡命", "太22:34-40", "可12:28-34", "路10:25-28", ""],
  ["最後的晚餐", "太26:26-29", "可14:22-25", "路22:14-20", "約13:1-17"],
  ["客西馬尼禱告", "太26:36-46", "可14:32-42", "路22:39-46", ""],
  ["被捕", "太26:47-56", "可14:43-50", "路22:47-53", "約18:1-11"],
  ["彼得三次不認主", "太26:69-75", "可14:66-72", "路22:54-62", "約18:15-27"],
  ["釘十字架", "太27:33-50", "可15:22-37", "路23:33-46", "約19:17-30"],
  ["復活", "太28:1-10", "可16:1-8", "路24:1-12", "約20:1-18"],
  ["大使命與升天", "太28:16-20", "可16:15-20", "路24:44-53", ""],
];
const GOSPEL = ["太", "可", "路", "約"];
EXT.pages.harmony = {
  title: (a) => (a.i == null ? "四福音對照" : HARMONY[a.i][0]),
  build(body, a) {
    if (a.i == null) {
      const list = h("div", { class: "list" });
      HARMONY.forEach(([name, ...refs], i) => list.append(h("button", { class: "item", onclick: () => openPage("harmony", { i }) },
        h("span", { class: "grow" }, h("div", { class: "t", text: zh(name) })),
        h("span", { class: "gdots", "aria-label": "記載於 " + refs.map((r, g) => (r ? GOSPEL[g] : "")).filter(Boolean).join("、") }, ...refs.map((r, g) => h("i", { class: r ? "on" : "", text: GOSPEL[g] }))))));
      body.append(list); return;
    }
    body.append(h("div", { class: "toprow" },
      h("button", { class: "btn ghost sm", style: "padding-left:0", onclick: () => openPage("harmony"), text: "← 全部事件" }),
      h("button", { class: "btn ghost sm", disabled: a.i >= HARMONY.length - 1, onclick: () => openPage("harmony", { i: a.i + 1 }), text: "下一件 →" })));
    HARMONY[a.i].slice(1).forEach((ref) => { const r = ref && refOf(ref); if (r) body.append(passageCard(r)); });
  },
};

/* ---------- 114: the whole Bible at a glance ---------- */
EXT.pages.map = {
  title: "全本地圖",
  build(body) {
    const all = range(0, 65).flatMap(b => range(0, nCh(b) - 1).map(ci => ({ bi: b, ci })));
    body.append(h("p", { class: "muted small", style: "margin:0", text: `1189 章，專心讀大約 ${Math.round(readMinutes(all) / 60)} 小時。條的長度是各卷的份量，深色是讀過的部分。` }));
    const size = range(0, 65).map(b => range(0, nCh(b) - 1).reduce((n, ci) => n + chapChars(b, ci), 0)), max = Math.max(...size);
    for (const g of GROUPS) {
      const sec = h("section", {}, h("div", { class: "gh", text: g.name }));
      for (const b of range(g.from, g.to)) {
        const mins = Math.max(1, Math.round(size[b] / readSpeed()));
        sec.append(h("button", { class: "maprow", onclick: () => goTo(b, 0) },
          h("span", { class: "nm", text: BIBLE.books[b].name }),
          h("span", { class: "track-line" }, h("span", { class: "len", style: `width:${Math.max(4, size[b] / max * 100)}%` }, h("i", { style: `width:${readCount(b) / nCh(b) * 100}%` }))),
          h("span", { class: "muted", text: mins >= 90 ? (mins / 60).toFixed(1) + " 時" : mins + " 分" })));
      }
      body.append(sec);
    }
  },
};

/* ---------- 102–105: memory — sets, spaced review, typing practice ---------- */
const MEM_SETS = [
  ["福音五節", ["羅3:23", "羅6:23", "羅5:8", "約3:16", "羅10:9"]],
  ["得勝焦慮", ["腓4:6-7", "彼前5:7", "賽41:10", "太6:33"]],
  ["詩篇 23 篇", ["詩23:1-6"]],
  ["主禱文", ["太6:9-13"]],
  ["愛的真諦", ["林前13:4-8"]],
  ["聖靈的果子", ["加5:22-23"]],
];
const REVIEW_STEPS = [1, 2, 4, 7, 15, 30, 60];   // days until the next review at each level
const groupKey = (g) => mk(g.b, g.c, g.vs[0]);
const reviewState = (g) => MARKS.sr[groupKey(g)] || null;
const isDue = (g) => { const s = reviewState(g); return !s || s.due <= S.today; };
function gradeReview(g, ok) {
  const cur = reviewState(g), lv = ok ? Math.min(REVIEW_STEPS.length - 1, cur ? cur.lv + 1 : 0) : 0;
  const days = ok ? REVIEW_STEPS[lv] : 1;
  MARKS.sr[groupKey(g)] = { lv, due: addDays(S.today, days), last: S.today };
  saveMarks();
  toast(ok ? `很好！${days} 天後再複習` : "沒關係，明天再練一次");
}
const normZh = (s) => String(s).replace(/（[^）]*）/g, "").replace(/[^㐀-鿿]/g, "");   // characters only
// longest common subsequence, to show which characters were remembered
function lcsMarks(want, got) {
  const n = want.length, m = got.length, t = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = want[i] === got[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const hit = Array(n).fill(false);
  for (let i = 0, j = 0; i < n && j < m;) { if (want[i] === got[j]) { hit[i] = true; i++; j++; } else if (t[i + 1][j] >= t[i][j + 1]) i++; else j++; }
  return hit;
}
function typePractice(g) {
  const want = normZh(g.vs.map(v => BIBLE.books[g.b].chapters[g.c][v][1]).join(""));
  const ta = h("textarea", { class: "ta", id: "memType", placeholder: "憑記憶打出經文（標點不用打）", style: "min-height:110px" });
  const out = h("div", { id: "memResult" });
  const check = () => {
    const got = normZh(ta.value); if (!got) { toast("先打幾個字"); return; }
    const hit = lcsMarks(want, got), score = Math.round(hit.filter(Boolean).length / want.length * 100);
    out.replaceChildren(h("div", { class: "memtext", style: "cursor:default" }, ...[...want].map((c, i) => (hit[i] ? c : h("span", { class: "miss-ch", text: c })))),
      h("p", { class: "muted small", style: "margin:8px 0 0", text: score === 100 ? "一字不差！" : `記得 ${score}%，有顏色的是漏掉或打錯的字。` }),
      h("div", { class: "row" }, h("button", { class: "btn primary", onclick: () => { closeDialog(); gradeReview(g, score >= 90); renderSheet(); }, text: "記下這次結果" })));
  };
  openDialog(h("h3", { text: "默寫・" + refStr(g.b, g.c, g.vs) }), ta,
    h("div", { class: "row" }, h("button", { class: "btn primary", id: "memCheck", style: "flex:1", onclick: check, text: "對答案" }), h("button", { class: "btn", onclick: closeDialog, text: "關閉" })), out);
  setTimeout(() => ta.focus(), 50);
}
EXT.pages.memory = {
  title: "背經",
  build(body) {
    const groups = memGroups(), due = groups.filter(isDue);
    if (!groups.length) body.append(h("p", { class: "hint", text: "還沒有背經的經文。可以從下面的套組開始，或在聖經裡點經文按「背經」。" }));
    else body.append(h("div", { class: "stats" },
      h("div", {}, h("b", { text: groups.length }), h("span", { text: "段經文" })),
      h("div", {}, h("b", { text: due.length }), h("span", { text: "今天要複習" })),
      h("div", {}, h("b", { text: groups.filter(g => (reviewState(g) || {}).lv >= 4).length }), h("span", { text: "已經很熟" }))));
    const list = h("div", { class: "list" });
    const ordered = [...groups].sort((a, b) => isDue(b) - isDue(a)), shown = SH.memAll ? ordered : ordered.slice(0, 30);
    for (const g of shown) {
      const s = reviewState(g);
      list.append(h("div", { class: "item", style: "flex-wrap:wrap" },
        h("button", { class: "grow plain", onclick: () => goTo(g.b, g.c, g.vs[0]) },
          h("div", { class: "t" }, refStr(g.b, g.c, g.vs), h("span", { class: "chip" + (isDue(g) ? " warn" : ""), style: "margin-left:8px", text: isDue(g) ? "待複習" : fmtMD(s.due) + " 再練" })),
          h("div", { class: "s clip", style: "font-family:var(--font-scripture)", text: g.vs.map(v => BIBLE.books[g.b].chapters[g.c][v][1]).join("") })),
        h("div", { class: "row", style: "gap:6px;width:100%" },
          h("button", { class: "amen", onclick: () => practise(g), text: "遮字" }),
          h("button", { class: "amen", onclick: () => typePractice(g), text: "默寫" }),
          h("button", { class: "amen", onclick: () => { gradeReview(g, true); renderSheet(); }, text: "記得 ✓" }),
          h("button", { class: "amen", onclick: () => { gradeReview(g, false); renderSheet(); }, text: "再練" }))));
    }
    body.append(list);
    if (ordered.length > shown.length) body.append(h("button", { class: "btn", id: "memMore", onclick: () => { SH.memAll = true; renderSheet(); }, text: `顯示全部 ${ordered.length} 段` }));
    body.append(h("div", { class: "gh", text: "背經套組" }), chipGrid(MEM_SETS.map(([name, refs]) => {
      const rs = refs.map(refOf).filter(Boolean), have = rs.every(r => r.vis.every(v => MARKS.mem[mk(r.bi, r.ci, v)]));
      return [zh(name), () => { for (const r of rs) for (const v of r.vis) MARKS.mem[mk(r.bi, r.ci, v)] = MARKS.mem[mk(r.bi, r.ci, v)] || new Date().toISOString(); saveMarks(); toast(`已加入「${name}」`); }, have ? "已加入 ✓" : `${refs.length} 段・點一下加入`];
    })));
  },
};
EXT.today.push((v) => {
  const due = memGroups().filter(isDue);
  if (due.length) v.append(h("button", { class: "nudge nudge-btn", id: "memDue", onclick: () => openPage("memory") }, "背經：今天有 ", h("b", { text: due.length }), " 段等你複習 ›"));
});

/* ---------- 107: private prayer journal ---------- */
EXT.pages.journal = {
  title: "禱告簿",
  build(body) {
    const ta = h("textarea", { class: "ta", id: "pjNew", maxlength: "500", placeholder: "想向神說的事…", style: "min-height:80px" });
    ta.value = S.drafts.pj || "";
    ta.addEventListener("input", () => { S.drafts.pj = ta.value; });
    body.append(ta, h("div", { class: "row", style: "justify-content:space-between;align-items:center" }, h("span", { class: "muted small", text: "只有你自己看得到" }),
      h("button", { class: "btn primary", id: "pjAdd", onclick: () => { const t = ta.value.trim(); if (!t) return; MARKS.pj[newId()] = { text: t.slice(0, 500), at: new Date().toISOString() }; S.drafts.pj = ""; saveMarks(); }, text: "記下" })));
    const all = Object.entries(MARKS.pj).filter(([, x]) => x && typeof x.text === "string").sort((a, b) => String(b[1].at).localeCompare(String(a[1].at)));
    const open = all.filter(([, x]) => !x.answered), done = all.filter(([, x]) => x.answered);
    const row = ([id, x]) => h("div", { class: "item", style: "align-items:flex-start" },
      h("div", { class: "grow" }, h("div", { style: "white-space:pre-wrap;line-height:1.7", text: x.text }),
        h("div", { class: "s", text: `${fmtMD(ymd(new Date(x.at)))} 記下` + (x.answered ? `・${fmtMD(ymd(new Date(x.answered)))} 蒙應允（等了 ${Math.max(0, diffDays(ymd(new Date(x.at)), ymd(new Date(x.answered))))} 天）` : "") }),
        h("div", { class: "row", style: "gap:6px;margin-top:6px" },
          h("button", { class: "amen", onclick: () => { MARKS.pj[id] = { ...x, answered: x.answered ? null : new Date().toISOString() }; saveMarks(); }, text: x.answered ? "改回禱告中" : "蒙應允了" }),
          h("button", { class: "amen", onclick: () => { delete MARKS.pj[id]; saveMarks(); toast("已刪除", { label: "復原", run: () => { MARKS.pj[id] = x; saveMarks(); } }); }, text: "刪除" }))));
    if (!all.length) body.append(h("p", { class: "hint", text: "把掛心的事寫下來。之後回頭看，會發現神怎麼一路帶領。" }));
    if (open.length) body.append(h("div", { class: "gh", text: `禱告中（${open.length}）` }), h("div", { class: "list" }, ...open.map(row)));
    if (done.length) body.append(h("div", { class: "gh", text: `蒙應允（${done.length}）` }), h("div", { class: "list" }, ...done.map(row)));
  },
};

/* ---------- 108: gratitude diary, one line a day ---------- */
EXT.pages.thanks = {
  title: "感恩日記",
  build(body) {
    const cur = MARKS.gr[S.today];
    const inp = h("textarea", { class: "ta", id: "grToday", maxlength: "200", placeholder: "今天有什麼值得感謝的？", style: "min-height:70px" });
    inp.value = cur ? cur.text : "";
    body.append(h("div", { class: "eyebrow", text: fmtLong(S.today) }), inp,
      h("div", { class: "row", style: "justify-content:flex-end" }, h("button", { class: "btn primary", id: "grSave", onclick: () => { const t = inp.value.trim(); if (t) MARKS.gr[S.today] = { text: t.slice(0, 200) }; else delete MARKS.gr[S.today]; saveMarks(); toast(t ? "感謝主，已記下" : "已清除今天的記錄"); }, text: "儲存" })));
    const days = Object.keys(MARKS.gr).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && d !== S.today).sort().reverse();
    if (days.length) body.append(h("div", { class: "gh", text: `之前的感恩（${days.length}）` }), h("div", { class: "list" }, ...days.slice(0, 120).map(d => h("div", { class: "item" }, h("span", { class: "daynum", text: fmtMD(d) }), h("div", { class: "grow", style: "white-space:pre-wrap", text: MARKS.gr[d].text })))));
  },
};
// on the same date in an earlier week, look back at what you thanked God for
EXT.today.push((v) => {
  const old = [7, 30, 365].map(n => [n, addDays(S.today, -n)]).find(([, d]) => MARKS.gr[d]);
  if (old) v.append(h("button", { class: "nudge nudge-btn", onclick: () => openPage("thanks") }, `${old[0] === 7 ? "一週前" : old[0] === 30 ? "一個月前" : "一年前"}的今天，你感謝：`, h("b", { text: MARKS.gr[old[1]].text.slice(0, 40) })));
});

/* ---------- 109: a question to take away from the chapter ---------- */
const QUESTIONS = [
  "這段經文讓你看見神是怎樣的神？", "有沒有一句話特別抓住你？為什麼？", "有什麼應許可以抓住？", "有什麼需要順服或改變的地方？",
  "裡面的人哪裡像你？", "讀完最想向神禱告什麼？", "今天可以為誰做一件事，來回應這段話？", "有哪裡看不明白、想和朋友討論？",
  "這段話怎樣指向耶穌？", "如果用一句話分享給朋友，你會怎麼說？", "有什麼值得感謝的？", "有什麼警戒需要放在心上？",
];
const questionFor = (bi, ci) => zh(QUESTIONS[(bi * 7 + ci) % QUESTIONS.length]);
function questionLine(bi, ci, write) {
  return h("div", { class: "reflect" }, h("div", { class: "eyebrow", text: "默想" }), h("div", { text: questionFor(bi, ci) }), h("button", { class: "btn ghost sm", style: "align-self:flex-start;padding-left:0", onclick: write, text: "寫下回應 ›" }));
}
function noteWithQuestion(bi, ci) {
  const k = ck(bi, ci), cur = MARKS.cn[k], q = questionFor(bi, ci);
  const ta = h("textarea", { class: "ta", id: "qNote", maxlength: "3000", style: "min-height:150px" });
  ta.value = (cur ? cur.text + "\n\n" : "") + q + "\n";
  openDialog(h("h3", { text: `${BIBLE.books[bi].name} ${ci + 1}・默想` }), ta, h("p", { class: "muted small", style: "margin:0", text: "會存成本章筆記，只有你自己看得到。" }),
    h("div", { class: "row" }, h("button", { class: "btn primary", id: "qSave", onclick: () => { MARKS.cn[k] = { text: ta.value.trim().slice(0, 3000), at: new Date().toISOString() }; closeDialog(); saveMarks(); toast("已存到本章筆記"); }, text: "儲存" }), h("button", { class: "btn", onclick: closeDialog, text: "取消" })));
  setTimeout(() => { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }, 50);
}

/* ---------- 116, 119, 121: chapter tools — jump to a verse, auto-scroll, chapter facts ---------- */
const AUTO = { on: false, speed: +store("bp.autoSpeed") || 3, el: null, raf: 0, acc: 0, t: 0 };
function stopAuto() { AUTO.on = false; cancelAnimationFrame(AUTO.raf); const b = $("autoBar"); if (b) b.remove(); }
function startAuto() {
  stopAuto(); AUTO.on = true; AUTO.t = 0; AUTO.acc = 0;
  const label = h("span", { class: "muted small", text: `速度 ${AUTO.speed}` });
  const step = (d) => { AUTO.speed = Math.max(1, Math.min(10, AUTO.speed + d)); store("bp.autoSpeed", AUTO.speed); label.textContent = `速度 ${AUTO.speed}`; };
  document.body.append(h("div", { id: "autoBar", class: "autobar", role: "toolbar", "aria-label": "自動捲動" },
    h("button", { class: "mini", "aria-label": "慢一點", onclick: () => step(-1), text: "－" }), label,
    h("button", { class: "mini", "aria-label": "快一點", onclick: () => step(1), text: "＋" }),
    h("button", { class: "btn sm", id: "autoStop", onclick: stopAuto, text: "停止" })));
  const tick = (now) => {
    if (!AUTO.on) return;
    const reader = !$("reader").hidden && $("reader").querySelector(".body");
    if (!reader && S.tab !== "bible") return stopAuto();
    if (AUTO.t && $("dialog").hidden && $("sheet").hidden && !SEL.set.size) {
      AUTO.acc += (now - AUTO.t) / 1000 * (6 + AUTO.speed * 6);   // pixels
      const px = Math.floor(AUTO.acc);
      if (px) {
        AUTO.acc -= px;
        const box = reader || document.documentElement, before = box.scrollTop;
        if (reader) reader.scrollTop += px; else window.scrollBy(0, px);
        if (box.scrollTop === before && before > 0) return stopAuto();
      }
    }
    AUTO.t = now; AUTO.raf = requestAnimationFrame(tick);
  };
  AUTO.raf = requestAnimationFrame(tick);
}
for (const type of ["wheel", "touchstart"]) window.addEventListener(type, (e) => { if (AUTO.on && !(e.target.closest && e.target.closest("#autoBar"))) AUTO.t = 0; }, { passive: true });
function jumpVerse(bi, ci, root) {
  const grid = h("div", { class: "cgrid" }, ...BIBLE.books[bi].chapters[ci].map(([n], vi) => h("button", { onclick: () => {
    closeDialog();
    const el = root.querySelector(`.v[data-vi="${vi}"]`);
    if (el) { el.scrollIntoView({ block: "center" }); el.classList.add("flash"); setTimeout(() => el.classList.remove("flash"), 2300); }
  }, text: n })));
  openDialog(h("h3", { text: "跳到第幾節" }), grid, h("div", { class: "row" }, h("button", { class: "btn", style: "flex:1", onclick: closeDialog, text: "取消" })));
}
function chapterFacts(bi, ci) {
  const verses = BIBLE.books[bi].chapters[ci], keys = verses.map((_, vi) => mk(bi, ci, vi));
  const n = (obj) => keys.filter(k => obj[k]).length, readAt = MARKS.rd[ck(bi, ci)];
  const row = (a, b) => h("div", { class: "toprow" }, h("span", { class: "muted", text: a }), h("span", { text: b }));
  openDialog(h("h3", { text: `${BIBLE.books[bi].name} ${ci + 1}` }),
    row("節數", `${verses.length} 節`), row("字數", `約 ${chapChars(bi, ci)} 字`), row("閱讀時間", `約 ${readMinutes([{ bi, ci }])} 分鐘`),
    row("上次讀完", readAt && !isNaN(new Date(readAt)) ? fmtFull(ymd(new Date(readAt))) : "還沒標記"),
    row("我的記號", `重點 ${n(MARKS.hl)}・書籤 ${n(MARKS.bm)}・筆記 ${n(MARKS.nt)}`),
    h("div", { class: "row" }, readAt ? h("button", { class: "btn", onclick: () => { MARKS.rd[ck(bi, ci)] = new Date().toISOString(); closeDialog(); saveMarks(); toast("已記錄今天又讀了一次"); }, text: "今天又讀了一次" }) : null,
      h("button", { class: "btn primary", style: "flex:1", onclick: closeDialog, text: "關閉" })));
}
/* ---------- 117, 118, 120: reading speed, focus mode, side-by-side 中英 ---------- */
EXT.display.push((seg) => seg("閱讀速度（影響預估時間）", [["slow", "慢讀"], ["std", "一般"], ["fast", "快讀"]], () => store("bp.speed") || "std", (k) => { store("bp.speed", k); rerenderScripture(); }));
EXT.display.push((seg) => seg("專注模式（往下讀時收起工具列）", [["off", "關"], ["on", "開"]], () => (store("bp.focus") ? "on" : "off"), (k) => { store("bp.focus", k === "on"); document.body.classList.remove("focus"); }));
EXT.display.push((seg) => seg("寬螢幕中英左右並排", [["off", "上下"], ["on", "左右"]], () => (store("bp.parallel") ? "on" : "off"), (k) => { store("bp.parallel", k === "on"); applyParallel(); }));
function applyParallel() { document.body.classList.toggle("parallel", !!store("bp.parallel")); }
applyParallel();
let lastY = 0;
window.addEventListener("scroll", () => {
  const y = window.scrollY, down = y > lastY + 6, up = y < lastY - 6;
  if (store("bp.focus") && S.tab === "bible") { if (down && y > 160) document.body.classList.add("focus"); else if (up || y < 80) document.body.classList.remove("focus"); }
  if (down || up) lastY = y;
}, { passive: true });
for (const b of document.querySelectorAll("nav.tabs button")) b.addEventListener("click", () => { document.body.classList.remove("focus"); stopAuto(); });

/* ---------- 122: the year in review ---------- */
function yearStats(year) {
  const days = new Map(), books = new Map(), months = Array(12).fill(0);
  let chapters = 0;
  for (const [k, iso] of Object.entries(MARKS.rd)) {
    const d = new Date(iso); if (isNaN(d)) continue;
    const day = ymd(d); if (!day.startsWith(year + "-")) continue;
    const [b, c] = k.split("_").map(Number); if (!BIBLE.books[b] || c >= nCh(b)) continue;
    chapters++; days.set(day, (days.get(day) || 0) + 1); books.set(b, (books.get(b) || 0) + 1); months[+day.slice(5, 7) - 1]++;
  }
  let longest = 0, run = 0, prev = "";
  for (const d of [...days.keys()].sort()) { run = prev && addDays(prev, 1) === d ? run + 1 : 1; longest = Math.max(longest, run); prev = d; }
  const top = [...books].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const finished = [...books.keys()].filter(b => readCount(b) === nCh(b)).sort((a, b) => a - b);
  const notes = [...Object.values(MARKS.nt), ...Object.values(MARKS.cn)].filter(x => x && String(x.at || "").startsWith(year)).length;
  return { year, chapters, days: days.size, longest, months, top, finished, notes, thanks: Object.keys(MARKS.gr).filter(d => d.startsWith(year)).length };
}
function yearCard(y) {
  const canvas = document.createElement("canvas"), W = 1080, H = 1350, P = 110, st = CARD_STYLES[store("bp.cardStyle")] || CARD_STYLES.paper;
  const img = h("img", { alt: `${y.year} 年度回顧圖卡`, style: "width:100%;border-radius:14px;display:block;aspect-ratio:4/5;background:var(--accent-soft)" });
  const draw = async () => {
    try { await document.fonts.load('80px "LXGW WenKai TC"', "我的讀經回顧天章最長連續卷" + (y.top.map(([b]) => BIBLE.books[b].name).join(""))); } catch {}
    canvas.width = W; canvas.height = H;
    const x = canvas.getContext("2d"), g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, st.bg[0]); g.addColorStop(1, st.bg[1]);
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.textBaseline = "top"; x.fillStyle = st.soft; x.font = '400 36px "LXGW WenKai TC", serif'; x.fillText("我的讀經回顧", P, P);
    x.fillStyle = st.ink; x.font = '400 120px "Cormorant Garamond", Georgia, serif'; x.fillText(String(y.year), P, P + 60);
    let top = 360;
    for (const [n, label] of [[y.chapters, "章經文"], [y.days, "天打開聖經"], [y.longest, "天最長連續"]]) {
      x.fillStyle = st.accent; x.font = '300 150px "Cormorant Garamond", Georgia, serif'; x.fillText(String(n), P, top);
      const w = x.measureText(String(n)).width; x.fillStyle = st.ink; x.font = '400 44px "LXGW WenKai TC", serif'; x.fillText(label, P + w + 30, top + 80);
      top += 200;
    }
    if (y.top.length) { x.fillStyle = st.soft; x.font = '400 34px "LXGW WenKai TC", serif'; x.fillText("讀得最多：" + y.top.map(([b]) => BIBLE.books[b].name).join("、"), P, top + 30); }
    x.fillStyle = st.soft; x.font = '400 30px "LXGW WenKai TC", serif'; x.fillText("同讀聖經", P, H - P - 30);
    try { img.src = canvas.toDataURL("image/png"); } catch {}
  };
  openDialog(h("h3", { text: "年度回顧圖卡" }), img, h("p", { class: "muted small", style: "margin:0", text: "長按圖片就能儲存或分享。" }), h("div", { class: "row" }, h("button", { class: "btn primary", style: "flex:1", onclick: closeDialog, text: "完成" })));
  draw();
}
EXT.pages.year = {
  title: "年度回顧",
  build(body, a) {
    const now = +S.today.slice(0, 4), year = a.year || now, y = yearStats(String(year));
    body.append(h("div", { class: "toprow" },
      h("button", { class: "icon", "aria-label": "前一年", onclick: () => openPage("year", { year: year - 1 }) }, svg(ICON.back)),
      h("h2", { style: "font-size:1.4rem", text: `${year} 年` }),
      h("button", { class: "icon", "aria-label": "後一年", disabled: year >= now, onclick: () => openPage("year", { year: year + 1 }) }, svg(ICON.chev))));
    if (!y.chapters) { body.append(h("p", { class: "hint", text: "這一年還沒有閱讀紀錄。讀完一章按「標記已讀」，就會出現在這裡。" })); return; }
    body.append(h("div", { class: "stats" },
      h("div", {}, h("b", { text: y.chapters }), h("span", { text: "章" })),
      h("div", {}, h("b", { text: y.days }), h("span", { text: "天" })),
      h("div", {}, h("b", { text: y.longest }), h("span", { text: "最長連續（天）" }))));
    const max = Math.max(...y.months);
    body.append(h("div", { class: "months", role: "img", "aria-label": "每月章數：" + y.months.map((n, i) => `${i + 1}月${n}章`).join("，") },
      ...y.months.map((n, i) => h("div", {}, h("span", { class: "n", text: n || "" }), h("i", { style: `height:${max ? Math.round(n / max * 70) : 0}px` }), h("span", { text: i + 1 })))));
    body.append(h("p", { style: "margin:0;line-height:1.9", text: "讀得最多：" + y.top.map(([b, n]) => `${BIBLE.books[b].name}（${n} 章）`).join("、") }));
    if (y.finished.length) body.append(h("p", { style: "margin:0;line-height:1.9", text: `整卷讀完：${y.finished.map(b => BIBLE.books[b].name).join("、")}` }));
    if (y.notes || y.thanks) body.append(h("p", { class: "muted", style: "margin:0", text: `寫了 ${y.notes} 則筆記、${y.thanks} 天感恩日記。` }));
    body.append(h("button", { class: "btn primary", id: "yearCard", onclick: () => yearCard(y), text: "做成分享圖卡" }));
  },
};

EXT.today.push((v) => v.append(toolbox()));
