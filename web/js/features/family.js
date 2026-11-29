"use strict";
/* 親子靈修: short stories to read together, a few questions and a prayer. */

// [title, reference, the story in a sentence, questions, prayer]
const STORIES = [
  ["神造天地", "創1:1-5", "起初什麼都沒有，神說有光，就有了光。", ["神第一天造了什麼？", "你最喜歡神造的哪一樣東西？"], "謝謝神造了美麗的世界，也造了我。"],
  ["挪亞方舟", "創7:1-5", "挪亞聽神的話造了大船，一家人和動物都平安。", ["挪亞聽到神的吩咐後怎麼做？", "什麼時候聽話對你來說最難？"], "神啊，幫助我願意聽你的話。"],
  ["約瑟饒恕哥哥", "創45:4-8", "哥哥們曾經傷害約瑟，約瑟後來卻原諒他們。", ["如果你是約瑟，會有什麼感覺？", "有沒有一個人是你想原諒的？"], "神啊，幫助我學會原諒。"],
  ["過紅海", "出14:21-22", "神使海水分開，讓百姓走乾地過去。", ["百姓前面是海、後面是追兵，會怕嗎？", "害怕的時候可以做什麼？"], "神啊，我害怕的時候，提醒我你與我同在。"],
  ["小撒母耳聽見呼喚", "撒上3:8-10", "神在夜裡叫撒母耳，他回答：請說，僕人敬聽。", ["撒母耳起先以為是誰在叫他？", "我們可以怎樣安靜下來聽神說話？"], "神啊，我願意聽你說話。"],
  ["大衛與歌利亞", "撒上17:45-47", "少年大衛靠著神，勝過了巨人。", ["大衛依靠的是什麼？", "你覺得生活裡哪件事像巨人一樣大？"], "神啊，遇到困難時讓我記得你比困難大。"],
  ["但以理在獅子坑", "但6:21-22", "但以理堅持禱告，神保守他在獅子中間平安。", ["但以理為什麼被丟進獅子坑？", "你每天可以在什麼時候禱告？"], "神啊，幫助我天天和你說話。"],
  ["約拿與大魚", "拿2:1-2", "約拿逃跑，在魚肚子裡向神呼求，神聽見了。", ["約拿原本要去哪裡？他做了什麼？", "做錯事之後可以怎麼辦？"], "神啊，我做錯的時候，讓我敢回到你面前。"],
  ["耶穌降生", "路2:10-12", "天使報好消息：救主出生了。", ["天使把消息告訴了誰？", "聖誕節最值得高興的是什麼？"], "謝謝神把耶穌賜給我們。"],
  ["耶穌平靜風浪", "可4:37-41", "風浪很大，耶穌一句話，風就停了。", ["門徒怎麼叫醒耶穌？", "你緊張時，可以對耶穌說什麼？"], "耶穌，我心裡亂的時候，請給我平安。"],
  ["五餅二魚", "約6:9-12", "一個孩子獻出午餐，耶穌讓幾千人吃飽。", ["那個孩子帶了什麼？", "你有什麼可以和別人分享？"], "神啊，讓我樂意分享。"],
  ["好撒瑪利亞人", "路10:33-35", "一個人受了傷，只有撒瑪利亞人停下來幫助他。", ["前面經過的人為什麼不幫忙？你猜呢？", "今天可以幫誰一件事？"], "神啊，讓我看見需要幫助的人。"],
  ["迷失的羊", "路15:4-6", "牧人有一百隻羊，丟了一隻也要找回來。", ["牧人找到羊時心情怎樣？", "知道神這樣在乎你，你有什麼感覺？"], "謝謝神看重我、尋找我。"],
  ["浪子回家", "路15:20-24", "兒子回家，父親遠遠看見就跑去抱他。", ["父親看見兒子時做了什麼？", "你喜歡家人怎樣歡迎你？"], "天父，謝謝你永遠歡迎我回家。"],
  ["耶穌愛小孩子", "可10:13-16", "耶穌抱起小孩子，為他們祝福。", ["門徒起初怎麼做？耶穌怎麼說？", "你想跟耶穌說什麼？"], "耶穌，謝謝你喜歡我靠近你。"],
  ["撒該爬樹", "路19:4-8", "個子小的撒該爬上樹看耶穌，生命從此改變。", ["耶穌對撒該說了什麼？", "認識耶穌以後，撒該有什麼不同？"], "耶穌，請也住在我們家裡。"],
  ["耶穌復活", "太28:5-6", "墳墓空了，耶穌照祂所說的復活了。", ["天使叫婦女不要怎樣？", "這個好消息你想告訴誰？"], "謝謝神，耶穌活著！"],
];
const storiesDone = () => new Set(store("bp.stories") || []);
EXT.pages.family = {
  title: (a) => (a.i == null ? "親子靈修" : zh(STORIES[a.i][0])),
  build(body, a) {
    const done = storiesDone();
    if (a.i == null) {
      const next = STORIES.findIndex((_, i) => !done.has(i));
      body.append(h("p", { class: "muted small", style: "margin:0", text: `和孩子一起讀，五到十分鐘。讀過 ${done.size} / ${STORIES.length} 個。` }),
        next >= 0 ? h("button", { class: "btn primary", id: "storyNext", onclick: () => openPage("family", { i: next }), text: zh("讀下一個：" + STORIES[next][0]) }) : null,
        pageList(STORIES.map(([title, ref], i) => h("button", { class: "item", onclick: () => openPage("family", { i }) }, h("span", { class: "grow" }, h("div", { class: "t", text: zh(title) }), h("div", { class: "s", text: zh(ref) })), h("span", { class: "muted", text: done.has(i) ? "✓" : "›" })))));
      return;
    }
    const [, ref, story, questions, prayer] = STORIES[a.i], r = refOf(ref);
    body.append(h("button", { class: "btn ghost sm", style: "align-self:flex-start;padding-left:0", onclick: () => openPage("family"), text: "← 所有故事" }),
      h("p", { class: "intro", style: "margin:0", text: zh(story) }),
      r ? passageCard(r) : null,
      h("div", {}, h("div", { class: "gh", text: "聊一聊" }), h("ol", { class: "pt-qs" }, ...questions.map(q => h("li", { text: zh(q) })))),
      h("div", {}, h("div", { class: "gh", text: "一起禱告" }), h("p", { class: "pt-text", style: "margin:0", text: zh(prayer) + "奉耶穌的名，阿們。" })),
      h("button", { class: "btn primary", id: "storyDone", onclick: () => { done.add(a.i); store("bp.stories", [...done]); openPage("family"); }, text: "讀完了" }));
  },
};

/* ---------- where these tools are found ---------- */
addTools("靈修", [["默想指引", () => openPage("lectio"), "讀、想、禱、行"], ["親子靈修", () => openPage("family"), "和孩子一起讀"]]);
addTools("查經", [["聖經地圖", () => openPage("atlas"), "路線與地點"], ["查經單", () => openPage("studysheet"), "小組一起用"], ["原文字詞", () => openPage("words"), "希伯來、希臘文"]]);
HELP.push(["默想指引與查經單", "讀經時打開「本章工具」，或點選經文後按「默想」。查經單可以整份複製給組員。"]);
HELP.push(["聖經地圖", "工具裡打開，或讀到有路線的章節時，從「本章工具」看地圖。"]);
NEWS.unshift("新增默想指引、親子靈修、聖經地圖、查經單、原文字詞");
