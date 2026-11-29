"use strict";
/* Working with one passage: 默想指引 (read → think → pray → act), 查經單 for a small group,
   and 原文字詞 (a short list of key Hebrew and Greek words). */

/* ---------- a passage: a whole chapter or some of its verses ---------- */
// "約3:1-16" or "詩23" -> {bi, ci, vis}
function passageOf(text) {
  const whole = zh(String(text).replace(/\s/g, "")).match(/^(\D+)(\d+)$/);
  if (!whole) return refOf(text);
  const bi = findBook(whole[1]), ci = +whole[2] - 1;
  return bi >= 0 && BIBLE.books[bi].chapters[ci] ? chapterPassage(bi, ci) : null;
}
const chapterPassage = (bi, ci) => ({ bi, ci, vis: range(0, BIBLE.books[bi].chapters[ci].length - 1) });
const passageName = (r) => (r.vis.length === BIBLE.books[r.bi].chapters[r.ci].length ? `${BIBLE.books[r.bi].name} ${r.ci + 1}` : refStr(r.bi, r.ci, r.vis));
const passageBlock = (r) => h("div", { class: "pt-text" }, ...r.vis.map(v => h("span", {}, h("sup", { text: verseLabel(r.bi, r.ci, v) }), BIBLE.books[r.bi].chapters[r.ci][v][1])));
function passagePicker(key, hint) {
  const inp = h("input", { type: "text", id: "ptRef", placeholder: "經文，例如 約15:1-8 或 詩23", "aria-label": "經文出處" });
  const go = () => { const r = passageOf(inp.value.trim()); if (!r) return toast("看不懂這個出處"); openPage(key, { r }); };
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
  const here = chapterPassage(S.pos.bi, S.pos.ci);
  return [h("p", { class: "muted small", style: "margin:0", text: hint }), inp,
    h("div", { class: "row" }, h("button", { class: "btn primary", id: "ptGo", style: "flex:1", onclick: go, text: "開始" }), h("button", { class: "btn", id: "ptHere", onclick: () => openPage(key, { r: here }), text: `用 ${passageName(here)}` }))];
}

/* ---------- 默想指引 ---------- */
const LECTIO = [
  ["讀", "慢慢讀兩遍。哪個詞、哪一句抓住你？", "抓住我的一句"],
  ["想", "", "我想到的"],
  ["禱", "把想到的告訴神：感謝、認罪或祈求都可以。", "我的禱告"],
  ["行", "今天可以做哪一件小事來回應？", "我要做的"],
];
EXT.pages.lectio = {
  title: (a) => (a.r ? "默想・" + passageName(a.r) : "默想指引"),
  build(body, a) {
    if (!a.r) { body.append(...passagePicker("lectio", "選一段經文，照著「讀、想、禱、行」四步默想。經文短一點比較好。")); return; }
    const i = a.i || 0, [name, tip, label] = LECTIO[i], r = a.r;
    const draft = (n) => `lec:${r.bi}_${r.ci}_${r.vis[0]}:${n}`;
    const ta = h("textarea", { class: "ta", id: "lecText", maxlength: "600", placeholder: "想寫就寫幾句（只有你看得到）", "aria-label": zh(label) });
    ta.value = S.drafts[draft(i)] || "";
    ta.addEventListener("input", () => { S.drafts[draft(i)] = ta.value; });
    const step = (n) => { SH.arg = { r, i: n }; renderSheet(); $("sheet").querySelector(".body").scrollTop = 0; };
    const finish = () => {
      const parts = LECTIO.map(([, , l], n) => (S.drafts[draft(n)] || "").trim() && `${zh(l)}：${S.drafts[draft(n)].trim()}`).filter(Boolean);
      if (!parts.length) { closeSheet(); return toast("願主與你同在"); }
      const k = ck(r.bi, r.ci), old = MARKS.cn[k] ? MARKS.cn[k].text + "\n\n" : "";
      MARKS.cn[k] = { text: (old + passageName(r) + "\n" + parts.join("\n")).slice(-3000), at: new Date().toISOString() };
      LECTIO.forEach((_, n) => delete S.drafts[draft(n)]);
      saveMarks(); closeSheet(); toast("已存到默想回顧");
    };
    body.append(h("div", { class: "steps", "aria-label": `第 ${i + 1} 步，共 ${LECTIO.length} 步` }, ...LECTIO.map((_, n) => h("i", { class: n <= i ? "on" : "" }))),
      h("div", { class: "pt-scroll", tabindex: "0" }, passageBlock(r)),
      h("h2", { style: "font-size:1.4rem", text: name }),
      h("p", { style: "margin:0;color:var(--ink-2)", text: i === 1 ? questionFor(r.bi, r.ci) : zh(tip) }),
      i === 0 ? h("button", { class: "btn sm", style: "align-self:flex-start", onclick: () => silence(1), text: "先安靜一分鐘" }) : null,
      ta,
      h("div", { class: "row" }, i ? h("button", { class: "btn", onclick: () => step(i - 1), text: "上一步" }) : null,
        h("button", { class: "btn primary", id: "lecNext", style: "flex:1", onclick: () => (i < LECTIO.length - 1 ? step(i + 1) : finish()), text: i < LECTIO.length - 1 ? "下一步" : "完成" })));
  },
};

/* ---------- 查經單 ---------- */
const STUDY_STEPS = [
  ["暖身", ["這週有什麼事讓你印象最深？"]],
  ["觀察：經文說了什麼", ["出現了哪些人？他們做了什麼、說了什麼？", "有哪些重複出現的詞或意思？", "有哪些對比、原因或結果（因為、所以、但是）？"]],
  ["解釋：是什麼意思", ["這段話原本是對誰說的？當時的處境是什麼？", "這裡讓我們看見神是怎樣的神？", "哪裡不容易明白？前後文怎麼幫助理解？"]],
  ["應用：與我有什麼關係", ["哪一句話最提醒你？為什麼？", "有什麼要相信、要停止、或要開始做的？", "這週具體要怎樣行出來？"]],
  ["禱告", ["彼此分享需要代禱的事，然後一起禱告。"]],
];
const studySheetText = (r) => [`查經單・${passageName(r)}`, "", ...r.vis.map(v => `${verseLabel(r.bi, r.ci, v)} ${BIBLE.books[r.bi].chapters[r.ci][v][1]}`),
  ...STUDY_STEPS.flatMap(([head, qs]) => ["", `【${zh(head)}】`, ...qs.map((q, i) => `${i + 1}. ${zh(q)}`)])].join("\n");
EXT.pages.studysheet = {
  title: (a) => (a.r ? "查經單・" + passageName(a.r) : "查經單"),
  build(body, a) {
    if (!a.r) { body.append(...passagePicker("studysheet", "選一段經文，產生小組可以一起用的查經單。")); return; }
    const r = a.r, text = studySheetText(r);
    body.append(passageBlock(r),
      ...STUDY_STEPS.map(([head, qs]) => h("div", {}, h("div", { class: "gh", text: zh(head) }), h("ol", { class: "pt-qs" }, ...qs.map(q => h("li", { text: zh(q) }))))),
      h("div", { class: "row" }, h("button", { class: "btn primary", id: "sheetCopy", style: "flex:1", onclick: () => copyText(text, "已複製查經單，可以貼給組員"), text: "複製整份" }),
        navigator.share ? h("button", { class: "btn", onclick: async () => { try { await navigator.share({ text }); } catch (e) { if (!e || e.name !== "AbortError") copyText(text, "已複製查經單"); } }, text: "分享" }) : null),
      h("p", { class: "muted small", style: "margin:0", text: "這些是通用的問題，帶查經的人可以依經文增減。" }));
  },
};

/* ---------- 原文字詞 ---------- */
// [language, word, reading, usual translation, what it carries, references]
const WORDS = [
  ["希臘文", "ἀγάπη", "agapē", "愛", "新約常用來講神的愛：為對方好、願意付出，不只是感覺。", "約3:16 林前13:4-7 約壹4:8"],
  ["希臘文", "λόγος", "logos", "道、話語", "話語，也有道理、緣由的意思；約翰用它指道成肉身的基督。", "約1:1 約1:14"],
  ["希臘文", "χάρις", "charis", "恩典", "白白給予、不是賺來的恩惠。", "弗2:8-9 約1:16"],
  ["希臘文", "πίστις", "pistis", "信、信心", "包含相信、信靠，也可指忠信。", "來11:1 羅1:17"],
  ["希臘文", "εὐαγγέλιον", "euangelion", "福音", "好消息；當時也用來宣告君王的喜訊。", "可1:1 羅1:16"],
  ["希臘文", "μετάνοια", "metanoia", "悔改", "心思意念的轉變，帶出方向的改變。", "林後7:10"],
  ["希臘文", "κοινωνία", "koinōnia", "相交、團契", "彼此分享、一同有份。", "徒2:42 約壹1:3"],
  ["希臘文", "ἐκκλησία", "ekklēsia", "教會", "被召出來聚集的一群人，指人而不是建築。", "太16:18"],
  ["希臘文", "πνεῦμα", "pneuma", "靈、風、氣", "同一個詞可指風、氣息或靈；耶穌用風比喻聖靈的工作。", "約3:8"],
  ["希臘文", "εἰρήνη", "eirēnē", "平安、和平", "新約用它承接舊約「沙龍」的豐富意思。", "約14:27 腓4:7"],
  ["希臘文", "ἐλπίς", "elpis", "盼望", "不是碰運氣的希望，而是因神的應許而有的確信期待。", "羅15:13 來6:19"],
  ["希臘文", "σωτηρία", "sōtēria", "救恩、拯救", "脫離危險、得以保全。", "徒4:12"],
  ["希臘文", "δικαιοσύνη", "dikaiosynē", "義", "與神、與人有正確的關係，也指公義的行為。", "羅3:22 太5:6"],
  ["希臘文", "ζωή", "zōē", "生命", "約翰福音常指從神而來、豐盛永遠的生命。", "約10:10"],
  ["希臘文", "δόξα", "doxa", "榮耀", "原有名聲、光彩之意；在聖經裡常指神同在的榮美。", "約1:14"],
  ["希伯來文", "שָׁלוֹם", "shalom", "平安", "不只是沒有衝突，而是完整、安好。", "民6:26 賽26:3"],
  ["希伯來文", "חֶסֶד", "chesed", "慈愛", "守約的、不離不棄的愛。", "詩136:1 哀3:22"],
  ["希伯來文", "אֱמוּנָה", "emunah", "信、信實", "穩固可靠；用在人身上是忠心信靠。", "哈2:4 哀3:23"],
  ["希伯來文", "רוּחַ", "ruach", "靈、風、氣息", "和希臘文 pneuma 一樣有多重意思。", "創1:2"],
  ["希伯來文", "תּוֹרָה", "torah", "律法、訓誨", "不只是條文，也是父親般的指引教導。", "詩1:2 詩19:7"],
  ["希伯來文", "שְׁמַע", "shema", "聽", "聽而且遵行；猶太人天天誦讀以此開頭的經文。", "申6:4-5"],
  ["希伯來文", "בָּרָא", "bara", "創造", "舊約裡這個動詞的主詞是神。", "創1:1 詩51:10"],
  ["希伯來文", "קָדוֹשׁ", "qadosh", "聖、聖潔", "分別出來、與眾不同。", "賽6:3 利19:2"],
  ["希伯來文", "בְּרִית", "berit", "約", "有承諾、有責任的盟約關係。", "創9:13 耶31:31"],
  ["希伯來文", "נֶפֶשׁ", "nephesh", "魂、性命、人", "指整個活著的人，不只是身體裡的一部分。", "創2:7 詩103:1"],
  ["希伯來文", "אָמֵן", "amen", "阿們", "確實如此、我同意。", "申27:15"],
  ["希伯來文", "הַלְלוּ־יָהּ", "hallelujah", "哈利路亞", "「你們要讚美耶和華」。", "詩150:1"],
];
EXT.pages.words = { title: "原文字詞", build(body, a) {
  const lang = a.lang || "希臘文";
  body.append(h("p", { class: "muted small", style: "margin:0", text: "挑選的常見字詞，不是逐字對照。字義要放回上下文理解，深入研究請查原文工具書。" }),
    h("div", { class: "seg" }, ...["希臘文", "希伯來文"].map(l => h("button", { "aria-pressed": String(lang === l), onclick: () => { SH.arg = { lang: l }; renderSheet(); }, text: zh(l) }))),
    ...WORDS.filter(w => w[0] === lang).map(([l, word, reading, name, about, refs]) => h("section", { class: "passage" },
      h("div", { class: "pt-word" }, h("b", { lang: l === "希臘文" ? "el" : "he", dir: l === "希臘文" ? "ltr" : "rtl", text: word }), h("span", { class: "muted small", text: reading }), h("span", { text: zh(name) })),
      h("div", { style: "line-height:1.8;color:var(--ink-2)", text: zh(about) }), refButtons(refs))));
} };
