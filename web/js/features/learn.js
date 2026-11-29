"use strict";
/* Round 13 — 認識聖經與安靜時刻: quizzes, glossary, measures, feasts, timeline, well-known lists,
   psalm guides, quiet time, silence timer, church calendar, sermon notes, faith milestones, sharing the gospel. */

const shuffle = (a) => { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
const refButtons = (refs) => h("div", { class: "quick" }, ...refs.split(" ").map(s => h("button", { onclick: () => previewRef(zh(s)), text: zh(s) })));
const pageList = (rows) => h("div", { class: "list" }, ...rows);
const infoRow = (title, sub, extra) => h("div", { class: "item", style: "align-items:flex-start" }, h("div", { class: "grow" }, h("div", { class: "t", text: zh(title) }), sub ? h("div", { class: "s", style: "line-height:1.7", text: zh(sub) }) : null, extra || null));

/* ---------- 174–177: little quizzes ---------- */
const QUIZ = { kind: "book", right: 0, total: 0, q: null, picked: null, order: [] };
function newQuestion() {
  QUIZ.picked = null; QUIZ.order = [];
  if (QUIZ.kind === "order") { const start = Math.floor(Math.random() * 60), books = range(start, start + 5); QUIZ.q = { answer: books, options: shuffle(books) }; return; }
  const [b, c, v] = randomVerse(), text = BIBLE.books[b].chapters[c][v][1].replace(/（[^）]*）/g, "");
  if (QUIZ.kind === "book") {
    const others = shuffle(range(0, 65).filter(x => x !== b && (x < OT_END) === (b < OT_END))).slice(0, 3);
    QUIZ.q = { text, answer: b, options: shuffle([b, ...others]), ref: [b, c, v] };
    return;
  }
  // fill the blank: take one clause out
  const parts = text.split(/([，。；：！？、「」『』])/), idx = shuffle(parts.map((p, i) => (p.length >= 3 && p.length <= 9 ? i : -1)).filter(i => i >= 0))[0];
  if (idx == null) return newQuestion();
  const answer = parts[idx], pool = [];
  for (const [bb, cc, vv] of shuffle(VOTD)) {
    const vi = findVi(bb, cc - 1, vv); if (vi < 0) continue;
    const other = BIBLE.books[bb].chapters[cc - 1][vi][1].split(/[，。；：！？、「」『』（）]/).find(p => p !== answer && Math.abs(p.length - answer.length) <= 2 && p.length >= 3);
    if (other && !pool.includes(other)) pool.push(other);
    if (pool.length === 3) break;
  }
  parts[idx] = "＿＿＿＿";
  QUIZ.q = { text: parts.join(""), answer, options: shuffle([answer, ...pool]), ref: [b, c, v] };
}
function answer(option) {
  if (QUIZ.picked != null) return;
  QUIZ.picked = option; QUIZ.total++; if (option === QUIZ.q.answer) QUIZ.right++;
  renderSheet();
}
function tapOrder(b) {
  if (QUIZ.picked != null || QUIZ.order.includes(b)) return;
  QUIZ.order.push(b);
  if (QUIZ.order.length === QUIZ.q.answer.length) { QUIZ.picked = true; QUIZ.total++; if (QUIZ.order.every((x, i) => x === QUIZ.q.answer[i])) QUIZ.right++; }
  renderSheet();
}
EXT.pages.quiz = {
  title: "小問答",
  build(body) {
    const seg = h("div", { class: "seg" }, ...[["book", "哪一卷？"], ["blank", "填空"], ["order", "書卷排序"]].map(([k, label]) => h("button", { "aria-pressed": String(QUIZ.kind === k), onclick: () => { QUIZ.kind = k; newQuestion(); renderSheet(); }, text: label })));
    if (!QUIZ.q) newQuestion();
    const q = QUIZ.q, done = QUIZ.picked != null;
    body.append(seg, h("div", { class: "muted small", text: QUIZ.total ? `答對 ${QUIZ.right} / ${QUIZ.total}` : "輕鬆玩，沒有分數壓力。" }));
    if (QUIZ.kind === "order") {
      body.append(h("div", { text: "照聖經裡的先後順序點：" }), h("div", { class: "quizopts" }, ...q.options.map(b => { const n = QUIZ.order.indexOf(b); return h("button", { "data-b": b, class: n >= 0 ? (done ? (q.answer[n] === b ? "right" : "wrong") : "picked") : "", onclick: () => tapOrder(b), text: (n >= 0 ? `${n + 1}. ` : "") + BIBLE.books[b].name }); })));
      if (done) body.append(h("div", { class: "nudge", text: "正確順序：" + q.answer.map(b => BIBLE.books[b].name).join(" → ") }));
    } else {
      body.append(h("div", { class: "memtext", style: "cursor:default", text: q.text }),
        h("div", { class: "quizopts" }, ...q.options.map(o => h("button", { class: done ? (o === q.answer ? "right" : o === QUIZ.picked ? "wrong" : "") : "", onclick: () => answer(o), text: typeof o === "number" ? BIBLE.books[o].name : o }))));
      if (done) body.append(h("div", { class: "toprow" }, h("span", { text: QUIZ.picked === q.answer ? "答對了！" : "差一點。" }), h("button", { class: "btn ghost sm", onclick: () => goTo(...q.ref), text: refStr(q.ref[0], q.ref[1], [q.ref[2]]) + " ›" })));
    }
    if (done) body.append(h("button", { class: "btn primary", id: "quizNext", onclick: () => { newQuestion(); renderSheet(); }, text: "下一題" }));
  },
};

/* ---------- 178: glossary ---------- */
const GLOSSARY = [
  ["稱義", "神因耶穌基督的緣故，宣告信的人為義。", "羅3:24 羅5:1"], ["成聖", "信主以後，靠聖靈逐漸活得像基督。", "帖前4:3 來12:14"],
  ["救贖", "付上代價把人贖回；基督用寶血贖了我們。", "弗1:7 彼前1:18-19"], ["恩典", "不配得的人白白領受神的好意。", "弗2:8-9"],
  ["悔改", "心思回轉，離開罪、轉向神。", "徒3:19"], ["重生", "聖靈賜下的新生命。", "約3:3 彼前1:23"],
  ["和好", "人與神之間因罪的隔絕被修復。", "羅5:10 林後5:18"], ["約", "神與人立定的關係和應許。", "創9:13 耶31:31"],
  ["彌賽亞", "希伯來文「受膏者」，希臘文就是「基督」。", "約1:41"], ["以馬內利", "意思是「神與我們同在」。", "太1:23"],
  ["哈利路亞", "「你們要讚美耶和華」。", "啟19:1"], ["阿們", "「實在如此」「誠心所願」。", "林後1:20"],
  ["和散那", "原意「求你拯救」，後來也是歡呼讚美。", "太21:9"], ["安息日", "第七日，分別為聖歸給神的日子。", "出20:8-10"],
  ["會幕", "曠野中神與百姓同在的帳幕。", "出25:8"], ["約櫃", "放法版的櫃子，代表神的同在。", "出25:10"],
  ["燔祭", "整隻獻上焚燒的祭，表示全然奉獻。", "利1:9"], ["逾越節", "記念神越過以色列家、救他們出埃及。", "出12:13"],
  ["法利賽人", "嚴守律法和傳統的猶太教派。", "太23:23"], ["撒都該人", "多為祭司貴族，不信復活。", "太22:23"],
  ["文士", "抄寫並教導律法的專家。", "可1:22"], ["稅吏", "替羅馬收稅的人，常被視為罪人。", "路19:2"],
  ["撒瑪利亞人", "與猶太人有歷史恩怨的鄰族。", "約4:9"], ["外邦人", "猶太人以外的各民族。", "弗3:6"],
  ["使徒", "「奉差遣者」，耶穌親自設立的見證人。", "路6:13"], ["門徒", "跟隨老師學習並效法的人。", "約8:31"],
  ["長老", "教會中牧養和治理的同工。", "多1:5"], ["執事", "教會中服事、管理事務的同工。", "提前3:8"],
  ["聖餐", "記念主的身體和血。", "林前11:23-26"], ["受洗", "公開表明歸入基督、與主同死同活。", "羅6:3-4"],
  ["聖靈", "三位一體的神，住在信徒裡面的保惠師。", "約14:26"], ["教會", "蒙召出來屬神的群體，基督的身體。", "弗1:22-23"],
];
EXT.pages.glossary = {
  title: "信仰詞彙",
  build(body) {
    const q = h("input", { type: "search", id: "glossQ", placeholder: "找詞彙", "aria-label": "找詞彙" });
    const rows = GLOSSARY.map(([t, d, refs]) => infoRow(t, d, refButtons(refs)));
    q.addEventListener("input", () => { const s = zh(q.value.trim()); rows.forEach(r => { r.hidden = !!s && !r.querySelector(".t").textContent.includes(s) && !r.querySelector(".s").textContent.includes(s); }); });
    body.append(q, pageList(rows));
  },
};

/* ---------- 180–182: measures, feasts, timeline ---------- */
const MEASURES = [
  ["長度", [["一指", "約 2 公分"], ["一掌", "約 7.5 公分"], ["一虎口", "約 22 公分"], ["一肘", "約 45 公分"], ["安息日可走的路程", "約 1 公里"]]],
  ["重量與錢幣", [["季拉", "約 0.6 公克"], ["比加", "半舍客勒，約 6 公克"], ["舍客勒", "約 11 公克"], ["彌拿", "約 0.6 公斤"], ["他連得", "約 34 公斤，是極大的數目"], ["一錢銀子", "當時一個工人一天的工資"]]],
  ["容量", [["俄梅珥", "約 2 公升"], ["欣", "約 3.7 公升"], ["伊法／罷特", "約 22 公升"], ["賀梅珥／歌珥", "約 220 公升"]]],
];
EXT.pages.measures = { title: "度量衡", build(body) { body.append(h("p", { class: "muted small", style: "margin:0", text: "都是大約值，古代各地略有出入。" })); for (const [g, rows] of MEASURES) body.append(h("div", { class: "gh", text: zh(g) }), pageList(rows.map(([a, b]) => h("div", { class: "item" }, h("span", { class: "grow", text: zh(a) }), h("span", { class: "muted", text: zh(b) }))))); } };
const FEASTS = [
  ["逾越節", "記念出埃及；耶穌在這節期受難。", "出12:11-13 林前5:7"], ["除酵節", "逾越節後七天吃無酵餅。", "出12:17"], ["初熟節", "獻上收成的初熟果子。", "利23:10 林前15:20"],
  ["五旬節", "又稱七七節；聖靈在這天降臨。", "利23:16 徒2:1-4"], ["吹角節", "七月初一，聚會記念。", "利23:24"], ["贖罪日", "一年一次為全民贖罪。", "利16:30 來9:12"],
  ["住棚節", "住在棚裡，記念曠野歲月。", "利23:42-43 約7:37"], ["普珥節", "記念以斯帖時代猶太人蒙拯救。", "斯9:26"], ["修殿節", "記念聖殿重新奉獻（光明節）。", "約10:22"],
];
EXT.pages.feasts = { title: "聖經節期", build(body) { body.append(pageList(FEASTS.map(([t, d, refs]) => infoRow(t, d, refButtons(refs))))); } };
const TIMELINE = [
  ["起初", "創造、墮落、洪水、巴別塔", "創1:1 創6:9 創11:9"], ["約主前 2000–1700", "先祖：亞伯拉罕、以撒、雅各、約瑟", "創12:1 創37:3"],
  ["約主前 1450–1400", "出埃及、西奈立約、曠野漂流（年代另有主前十三世紀的看法）", "出12:41 出19:5"], ["約主前 1400–1050", "進迦南與士師時代", "書1:2 士2:16"],
  ["約主前 1050–930", "聯合王國：掃羅、大衛、所羅門", "撒上10:1 撒下7:16"], ["主前 930–722", "王國分裂；北國以色列亡於亞述", "王上12:19 王下17:6"],
  ["主前 722–586", "南國猶大與先知；耶路撒冷陷落", "王下25:9"], ["主前 586–538", "被擄巴比倫", "但1:1 詩137:1"],
  ["主前 538–約 430", "歸回、重建聖殿與城牆", "拉1:3 尼6:15"], ["約主前 430–5", "兩約之間", "瑪4:5-6"],
  ["約主前 5–主後 30", "耶穌降生、傳道、受死、復活", "路2:11 林前15:3-4"], ["約主後 30–100", "聖靈降臨、教會擴展、新約寫成", "徒1:8 啟1:11"],
];
EXT.pages.timeline = { title: "聖經年表", build(body) { body.append(h("p", { class: "muted small", style: "margin:0", text: "年代是大約值，學者之間有不同看法。" }), h("div", { class: "timeline" }, ...TIMELINE.map(([when, what, refs]) => h("div", {}, h("div", { class: "eyebrow", text: zh(when) }), h("div", { style: "margin:2px 0 6px", text: zh(what) }), refButtons(refs))))); } };

/* ---------- 183: lists people often look for ---------- */
const LISTS = [
  ["十誡", "出20:3-17"], ["主禱文", "太6:9-13"], ["八福", "太5:3-12"], ["最大的誡命", "太22:37-40"], ["大使命", "太28:19-20"], ["聖靈的果子", "加5:22-23"],
  ["愛的真諦", "林前13:4-8"], ["全副軍裝", "弗6:14-17"], ["信心偉人", "來11:4-12"], ["屬靈恩賜", "林前12:8-10"], ["牧人詩篇", "詩23:1-6"], ["才德婦人", "箴31:10-31"],
];
EXT.pages.lists = { title: "常找的經文", build(body) { body.append(chipGrid(LISTS.map(([name, ref]) => [zh(name), () => { const r = refOf(ref); if (r) openDialog(h("h3", { text: zh(name) + "・" + refStr(r.bi, r.ci, r.vis) }), h("div", { class: "quote", style: "max-height:50vh;color:var(--ink)" }, ...r.vis.map(v => h("div", {}, h("sup", { text: BIBLE.books[r.bi].chapters[r.ci][v][0] + " " }), BIBLE.books[r.bi].chapters[r.ci][v][1]))), h("div", { class: "row" }, h("button", { class: "btn primary", style: "flex:1", onclick: () => { closeDialog(); goTo(r.bi, r.ci, r.vis[0]); }, text: "打開" }), h("button", { class: "btn", onclick: () => copyText(selText(r.bi, r.ci, r.vis), "已複製"), text: "複製" }), h("button", { class: "btn", onclick: closeDialog, text: "關閉" }))); }, zh(ref)]))); } };

/* ---------- 184–187: psalms by mood, psalms and proverbs of the day, night psalms ---------- */
const PSALM_KINDS = [["讚美", [8, 19, 100, 103, 145, 150]], ["感恩", [30, 107, 116, 118, 136, 138]], ["哀傷時", [6, 13, 42, 77, 88, 142]], ["認罪", [32, 38, 51, 130]], ["信靠", [23, 27, 46, 62, 91, 121]], ["智慧", [1, 15, 37, 90, 119]], ["君王與彌賽亞", [2, 22, 45, 72, 110]], ["睡前", [4, 63, 91, 121, 131, 139]]];
EXT.pages.psalms = { title: "詩篇指南", build(body) {
  const day = +S.today.slice(8), five = range(0, 4).map(i => day + i * 30).filter(n => n <= 150);
  const go = (n) => h("button", { onclick: () => goTo(18, n - 1), text: `詩 ${n}` });
  body.append(h("section", { class: "card", style: "gap:8px" }, h("div", { class: "eyebrow", text: `今天 ${day} 號` }), h("div", { class: "muted small", text: "按日期讀：一個月讀完詩篇與箴言。" }), h("div", { class: "quick" }, ...five.map(go), h("button", { onclick: () => goTo(19, day - 1), text: `箴 ${day}` }))));
  for (const [name, list] of PSALM_KINDS) body.append(h("div", {}, h("div", { class: "gh", text: zh(name) }), h("div", { class: "quick" }, ...list.map(go))));
} };
EXT.today.push((v) => {
  const hour = new Date().getHours();
  if (hour < 22 && hour >= 4) return;
  const n = PSALM_KINDS[7][1][Math.floor(parseYmd(S.today) / 864e5) % 6];
  v.append(h("button", { class: "nudge nudge-btn", id: "nightPsalm", onclick: () => goTo(18, n - 1) }, "睡前讀一篇：", h("b", { text: `詩篇 ${n} 篇` }), " ›"));
});

/* ---------- 188–190: quiet time and silence ---------- */
function silence(minutes) {
  let left = minutes * 60;
  const time = h("div", { class: "timer", role: "timer" }), circle = h("div", { class: "breath", "aria-hidden": "true" });
  const show = () => { time.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`; };
  show();
  openDialog(h("h3", { text: "安靜片刻" }), circle, time, h("p", { class: "muted small", style: "margin:0;text-align:center", text: "跟著圓圈慢慢呼吸。「你們要休息，要知道我是神。」（詩 46:10）" }),
    h("div", { class: "row" }, h("button", { class: "btn", style: "flex:1", onclick: closeDialog, text: "結束" })));
  const t = setInterval(() => {
    if (!time.isConnected) return clearInterval(t);
    if (--left <= 0) { clearInterval(t); left = 0; time.textContent = "阿們"; return; }
    show();
  }, 1000);
}
const QUIET = [
  ["安靜", "放下手邊的事，求聖靈開你的心。", () => h("div", { class: "row" }, ...[1, 3, 5].map(m => h("button", { class: "btn sm", onclick: () => silence(m), text: `靜默 ${m} 分鐘` })))],
  ["讀經", "讀今天的經文，讀慢一點。", () => {
    const due = sortedPlans().find(p => (isJoined(p.id) || S.mode === "local") && planStatus(p).phase === "read");
    return h("button", { class: "btn primary", onclick: () => { closeSheet(); if (due) openReader(due.id, planStatus(due).t); else switchTab("bible"); }, text: due ? `讀 ${refLabel(dayFlat(due, planStatus(due).t))}` : "打開聖經" });
  }],
  ["默想", "", () => h("p", { class: "intro", style: "margin:0", text: zh(QUESTIONS[Math.floor(parseYmd(S.today) / 864e5) % QUESTIONS.length]) })],
  ["禱告", "用四步向神說話。", () => h("div", {}, ...[["敬拜", "神是誰，為此讚美祂"], ["認罪", "誠實地承認虧欠"], ["感恩", "數算今天的恩典"], ["祈求", "為自己和別人代求"]].map(([a, b]) => h("div", { class: "toprow", style: "padding:6px 0" }, h("b", { style: "font-weight:500", text: zh(a) }), h("span", { class: "muted small", text: zh(b) }))), h("button", { class: "btn sm", style: "margin-top:8px", onclick: () => openPage("journal"), text: "寫進禱告簿" }))],
  ["回應", "寫一件今天要感謝或要行出來的事。", () => h("button", { class: "btn sm", onclick: () => openPage("thanks"), text: "寫感恩日記" })],
];
EXT.pages.quiet = {
  title: "靈修時間",
  build(body, a) {
    const i = a.i || 0, [name, tip, make] = QUIET[i];
    body.append(h("div", { class: "steps", "aria-label": `第 ${i + 1} 步，共 ${QUIET.length} 步` }, ...QUIET.map((_, k) => h("i", { class: k <= i ? "on" : "" }))),
      h("h2", { style: "font-size:1.5rem", text: zh(name) }), tip ? h("p", { style: "margin:0;color:var(--ink-2)", text: zh(tip) }) : null, make(),
      h("div", { class: "row", style: "margin-top:20px" },
        i ? h("button", { class: "btn", onclick: () => openPage("quiet", { i: i - 1 }), text: "上一步" }) : null,
        h("button", { class: "btn primary", id: "quietNext", style: "flex:1", onclick: () => { if (i < QUIET.length - 1) openPage("quiet", { i: i + 1 }); else { closeSheet(); toast("願主與你同在"); } }, text: i < QUIET.length - 1 ? "下一步" : "完成" })));
  },
};

/* ---------- 191, 192: church year ---------- */
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
    hh = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - hh - k) % 7, m = Math.floor((a + 11 * hh + 22 * l) / 451),
    month = Math.floor((hh + l - 7 * m + 114) / 31), day = ((hh + l - 7 * m + 114) % 31) + 1;
  return `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
function churchDays(y) {
  const e = easter(y), dec25 = `${y}-12-25`, advent = addDays(dec25, -(wday(dec25) || 7) - 21);
  return [
    ["大齋期開始（聖灰日）", addDays(e, -46), "太4:1-4"], ["棕枝主日", addDays(e, -7), "太21:8-9"], ["最後晚餐（濯足節）", addDays(e, -3), "約13:14-15"],
    ["受難日", addDays(e, -2), "賽53:5"], ["復活節", e, "太28:5-6"], ["升天節", addDays(e, 39), "徒1:9-11"], ["聖靈降臨節", addDays(e, 49), "徒2:1-4"],
    ["降臨期第一主日", advent, "賽9:2"], ["聖誕節", dec25, "路2:10-11"],
  ];
}
EXT.pages.church = { title: "教會節期", build(body) {
  const y = +S.today.slice(0, 4), list = [...churchDays(y), ...churchDays(y + 1)].filter(([, d]) => d >= S.today).slice(0, 9);
  body.append(pageList(list.map(([name, d, ref]) => h("button", { class: "item", onclick: () => previewRef(zh(ref)) }, h("span", { class: "grow" }, h("div", { class: "t", text: zh(name) }), h("div", { class: "s", text: `${fmtFull(d)}（${WD[wday(d)]}）・${zh(ref)}` })), h("span", { class: "muted small", text: diffDays(S.today, d) ? `${diffDays(S.today, d)} 天後` : "今天" })))));
} };
EXT.today.push((v) => {
  const hit = churchDays(+S.today.slice(0, 4)).find(([, d]) => d === S.today);
  if (hit) { const r = refOf(hit[2]); v.prepend(h("button", { class: "nudge nudge-btn", id: "feastDay", onclick: () => previewRef(zh(hit[2])) }, "今天是 ", h("b", { text: zh(hit[0]) }), r ? "：" + verseText(r).slice(0, 40) + "… ›" : " ›")); }
});

/* ---------- 193–195: sermon notes ---------- */
const sermons = () => Object.entries(MARKS.sn).filter(([, x]) => x && typeof x.title === "string").sort((a, b) => String(b[1].date).localeCompare(String(a[1].date)));
const sermonText = (x) => [`${x.date}　${x.title}`, [x.speaker, x.ref].filter(Boolean).join("・"), "", x.body].filter((l, i) => i !== 1 || l).join("\n");
function editSermon(id) {
  const x = (id && MARKS.sn[id]) || { date: S.today, title: "", speaker: "", ref: "", body: "" };
  const f = (name, type, ph, max) => { const el = type === "textarea" ? h("textarea", { class: "ta", maxlength: max, placeholder: ph, style: "min-height:150px" }) : h("input", { type, maxlength: max, placeholder: ph }); el.id = "sn-" + name; el.value = x[name] || ""; el.setAttribute("aria-label", ph); return el; };
  const date = f("date", "date", "日期"), title = f("title", "text", "講題", "60"), speaker = f("speaker", "text", "講員", "30"), ref = f("ref", "text", "經文，例如 約15:1-8", "40"), bodyIn = f("body", "textarea", "重點、感動、要行出來的事…", "4000");
  openDialog(h("h3", { text: id ? "編輯講道筆記" : "新的講道筆記" }), date, title, speaker, ref, bodyIn,
    h("div", { class: "row" }, h("button", { class: "btn primary", id: "snSave", style: "flex:1", onclick: () => {
      if (!title.value.trim() && !bodyIn.value.trim()) return toast("寫個講題或內容吧");
      MARKS.sn[id || newId()] = { date: date.value || S.today, title: title.value.trim() || "（沒有講題）", speaker: speaker.value.trim(), ref: ref.value.trim(), body: bodyIn.value.trim() };
      closeDialog(); saveMarks(); toast("已儲存");
    }, text: "儲存" }), h("button", { class: "btn", onclick: closeDialog, text: "取消" })));
}
EXT.pages.sermons = { title: "講道筆記", build(body) {
  body.append(h("button", { class: "btn primary", id: "snNew", onclick: () => editSermon(null), text: "＋ 記一篇" }));
  const list = sermons();
  if (!list.length) { body.append(h("p", { class: "hint", text: "主日或聚會時記下重點，只有你自己看得到。" })); return; }
  const q = h("input", { type: "search", placeholder: "搜尋筆記", "aria-label": "搜尋講道筆記" });
  const rows = list.map(([id, x]) => {
    const row = h("div", { class: "item", style: "align-items:flex-start" }, h("div", { class: "grow" }, h("div", { class: "t", text: x.title }), h("div", { class: "s", text: [fmtMD(x.date), x.speaker].filter(Boolean).join("・") }),
      x.ref ? h("div", { class: "s ref-in", text: x.ref }) : null, x.body ? h("div", { style: "white-space:pre-wrap;margin-top:4px;color:var(--ink-2)", class: "ref-in", text: x.body }) : null,
      h("div", { class: "row", style: "gap:6px;margin-top:6px" }, h("button", { class: "amen", onclick: () => editSermon(id), text: "編輯" }), h("button", { class: "amen", onclick: () => copyText(sermonText(x), "已複製"), text: "複製" }),
        h("button", { class: "amen", onclick: () => { delete MARKS.sn[id]; saveMarks(); toast("已刪除", { label: "復原", run: () => { MARKS.sn[id] = x; saveMarks(); } }); }, text: "刪除" }))));
    return linkRefs(row, ".ref-in");
  });
  q.addEventListener("input", () => { const s = q.value.trim(); rows.forEach((r, i) => { r.hidden = !!s && !sermonText(list[i][1]).includes(s); }); });
  if (list.length > 3) body.append(q);
  body.append(pageList(rows));
  if (list.length > 1) body.append(h("button", { class: "btn", onclick: () => offerFile(`講道筆記-${S.today}.txt`, list.map(([, x]) => sermonText(x)).join("\n\n——————\n\n"), "講道筆記"), text: "匯出全部" }));
} };

/* ---------- 196: faith milestones ---------- */
EXT.pages.journey = { title: "信仰足跡", build(body) {
  const date = h("input", { type: "date", id: "jyDate", value: S.today, "aria-label": "日期" }), what = h("input", { type: "text", id: "jyWhat", maxlength: "60", placeholder: "例如：受洗、第一次帶查經", "aria-label": "發生了什麼" });
  body.append(h("p", { class: "muted small", style: "margin:0", text: "記下神帶你走過的重要日子，週年時「今天」會提醒你。" }), date, what,
    h("button", { class: "btn primary", id: "jyAdd", onclick: () => { if (!what.value.trim() || !date.value) return toast("填上日期和事件"); MARKS.ms[newId()] = { date: date.value, text: what.value.trim() }; saveMarks(); }, text: "記下" }));
  const list = Object.entries(MARKS.ms).filter(([, x]) => x && x.date).sort((a, b) => a[1].date.localeCompare(b[1].date));
  body.append(pageList(list.map(([id, x]) => h("div", { class: "item" }, h("div", { class: "grow" }, h("div", { class: "t", text: x.text }), h("div", { class: "s", text: fmtFull(x.date) })),
    h("button", { class: "icon", "aria-label": "刪除", onclick: () => { delete MARKS.ms[id]; saveMarks(); toast("已刪除", { label: "復原", run: () => { MARKS.ms[id] = x; saveMarks(); } }); } }, svg(ICON.close))))));
} };
EXT.today.push((v) => {
  for (const x of Object.values(MARKS.ms)) if (x && x.date && x.date.slice(5) === S.today.slice(5) && x.date < S.today)
    v.prepend(h("button", { class: "nudge nudge-btn", onclick: () => openPage("journey") }, `${+S.today.slice(0, 4) - +x.date.slice(0, 4)} 年前的今天：`, h("b", { text: x.text })));
});

/* ---------- 197: ice-breakers for small groups ---------- */
const ICEBREAKERS = ["這週最讓你開心的一件小事是什麼？", "如果可以和一位聖經人物吃飯，你想找誰？為什麼？", "小時候最喜歡的一個聖經故事或故事書是什麼？", "最近學會或正在學什麼？", "用一種天氣形容你這週的心情。", "哪一首詩歌最近常在你心裡？", "有誰最近幫了你，讓你想感謝？", "如果多出一天假期，你想怎麼過？", "你是怎麼認識耶穌的？用一分鐘分享。", "今年有什麼事讓你看見神的帶領？", "最近一次被經文安慰是什麼時候？", "你最希望大家為你的哪一件事禱告？"];
let iceAt = Math.floor(Math.random() * 12);
EXT.pages.ice = { title: "破冰問題", build(body) {
  body.append(h("div", { class: "memtext", style: "cursor:default;text-align:center", text: zh(ICEBREAKERS[iceAt % ICEBREAKERS.length]) }),
    h("button", { class: "btn primary", id: "iceNext", onclick: () => { iceAt++; renderSheet(); }, text: "換一題" }),
    h("button", { class: "btn", onclick: () => copyText(zh(ICEBREAKERS[iceAt % ICEBREAKERS.length]), "已複製"), text: "複製這一題" }));
} };

/* ---------- 198: the good news in four steps ---------- */
const GOSPEL4 = [["神愛你", "神創造你，也愛你，盼望你得著豐盛的生命。", "約3:16 約10:10"], ["人的難處", "人犯了罪，與神隔絕，自己無法回去。", "羅3:23 羅6:23"], ["神的預備", "耶穌為我們的罪死了，又復活，是回到神那裡的路。", "羅5:8 約14:6"], ["你的回應", "悔改，相信並接受耶穌作你的救主和主。", "約1:12 羅10:9"]];
EXT.pages.gospel = { title: "認識福音", build(body) {
  body.append(...GOSPEL4.map(([t, d, refs], i) => h("section", { class: "card", style: "gap:8px" }, h("div", { class: "eyebrow", text: `${i + 1}` }), h("h3", { text: zh(t) }), h("p", { style: "margin:0;line-height:1.8", text: zh(d) }), ...refs.split(" ").map(s => { const r = refOf(s); return r ? h("div", { class: "quote-re", style: "color:var(--ink-2);font-size:.9rem" }, verseText(r) + "（" + refStr(r.bi, r.ci, r.vis) + "）") : null; }))),
    h("button", { class: "btn", onclick: () => copyText(GOSPEL4.map(([t, d, refs], i) => `${i + 1}. ${t}：${d}（${refs.replace(" ", "、")}）`).join("\n"), "已複製"), text: "複製這四點" }));
} };

TOOLS.splice(0, 0, ["靈修時間", () => openPage("quiet"), "五步帶你親近神"]);
TOOLS.push(["講道筆記", () => openPage("sermons"), "記下聚會重點"], ["詩篇指南", () => openPage("psalms"), "依心情與日期"], ["小問答", () => openPage("quiz"), "認識聖經"], ["更多資料", () => openPage("library"), "詞彙、年表、節期…"]);
EXT.pages.library = { title: "更多資料", build(body) {
  body.append(chipGrid([["常找的經文", () => openPage("lists"), "十誡、八福…"], ["信仰詞彙", () => openPage("glossary"), "稱義是什麼？"], ["聖經年表", () => openPage("timeline"), "大事順序"], ["聖經節期", () => openPage("feasts"), "逾越節等"],
    ["度量衡", () => openPage("measures"), "一肘有多長"], ["教會節期", () => openPage("church"), "復活節是哪天"], ["信仰足跡", () => openPage("journey"), "重要的日子"], ["破冰問題", () => openPage("ice"), "小組開場"], ["認識福音", () => openPage("gospel"), "分享給朋友"]].map(([a, b, c]) => [zh(a), b, zh(c)])));
} };
// 179: searching a glossary word shows what it means above the verses
EXT.results.push((out, q) => {
  const g = GLOSSARY.find(([t]) => zh(t) === zh(q));
  if (g) out.prepend(h("div", { class: "intro", style: "margin:0 0 6px" }, h("b", { style: "font-weight:500", text: zh(g[0]) + "：" }), zh(g[1])));
});
