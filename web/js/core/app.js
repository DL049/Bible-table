"use strict";
/* 同讀聖經 — Bible reader + shared reading plans.
   Data: bible.json (和合本 1919), kjv.json (KJV, loaded only when 中英對照 is on).
   Shared store (window.backend, provided by the server): plans/<id>, members/<uid>, notes/<uid>; private: data/users/<uid>/marks.
   Without a backend (static hosting, local file) everything is kept in localStorage on this device. */

/* extension points used by the feature files loaded after this one */
const EXT = { today: [], chapterEnd: [], readerEnd: [], planDetail: [], friends: [], pages: {}, display: [], results: [], rendered: [] };

/* ---------- tiny DOM helper (all text via textContent) ---------- */
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "text") el.textContent = v;
    else if (k === "value") el.value = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "style") el.style.cssText = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}
const $ = (id) => document.getElementById(id);
// native append() would print "null" or "false" for a skipped child; views build children conditionally, so drop those
for (const name of ["append", "prepend", "before", "after"]) {
  const native = Element.prototype[name];
  Element.prototype[name] = function (...kids) { return native.apply(this, kids.filter(k => k != null && k !== false)); };
}
let storeWarned = false;
function store(k, v) {
  try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); }
  catch {
    if (v !== undefined && !storeWarned && (k === "bp.marks" || k === "bp.plans" || k === "bp.me" || k === "bp.notes")) { storeWarned = true; setTimeout(() => toast("這台裝置的儲存空間不足，資料可能沒存到，請先備份"), 0); }
    return null;
  }
}
const clone = (o) => JSON.parse(JSON.stringify(o));
function svg(d, box = "0 0 24 24") { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", box); s.setAttribute("fill", "none"); s.setAttribute("stroke", "currentColor"); s.setAttribute("stroke-width", "2"); s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round"); s.innerHTML = d; return s; }
const ICON = {
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>', down: '<path d="M6 9l6 6 6-6"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', back: '<path d="M15 5l-7 7 7 7"/>',
  bookmark: '<path d="M7 4h10v16l-5-3.5L7 20z"/>', note: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>', erase: '<path d="M5 5l14 14"/><circle cx="12" cy="12" r="8"/>',
  up: '<path d="M6 15l6-6 6 6"/>', dn: '<path d="M6 9l6 6 6-6"/>', plus: '<path d="M12 5v14M5 12h14"/>', trash: '<path d="M5 7h14M10 11v6M14 11v6M7 7l1 13h8l1-13M9 7V4h6v3"/>',
  chev: '<path d="M9 6l6 6-6 6"/>',
  image: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9.5" r="1.6"/><path d="M5 18l5-5 3 3 2-2 4 4"/>',
};

/* ---------- dates ---------- */
function todayStr() { return ymd(new Date()); }
function ymd(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
function parseYmd(s) { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); }
function diffDays(a, b) { return Math.round((parseYmd(b) - parseYmd(a)) / 864e5); }
function addDays(s, n) { const t = new Date(parseYmd(s) + n * 864e5); return t.getUTCFullYear() + "-" + String(t.getUTCMonth() + 1).padStart(2, "0") + "-" + String(t.getUTCDate()).padStart(2, "0"); }
const wday = (s) => new Date(parseYmd(s)).getUTCDay();
const WD = "日一二三四五六";
function fmtMD(s) { const [, m, d] = s.split("-").map(Number); return m + "/" + d; }
function fmtMDW(s) { return fmtMD(s) + "（" + WD[wday(s)] + "）"; }
function fmtLong(s) { const [, m, d] = s.split("-").map(Number); return `${m} 月 ${d} 日（${WD[wday(s)]}）`; }
function fmtFull(s) { const [y, m, d] = s.split("-").map(Number); return `${y} 年 ${m} 月 ${d} 日`; }

/* ---------- Bible data ---------- */
let BIBLE = null, KJV = null, kjvLoading = false;
const OT_END = 39;
const GROUPS = [
  { name: "摩西五經", from: 0, to: 4 }, { name: "歷史書", from: 5, to: 16 }, { name: "詩歌智慧書", from: 17, to: 21 },
  { name: "大先知書", from: 22, to: 26 }, { name: "小先知書", from: 27, to: 38 }, { name: "四福音", from: 39, to: 42 },
  { name: "使徒行傳", from: 43, to: 43 }, { name: "保羅書信", from: 44, to: 56 }, { name: "一般書信", from: 57, to: 64 }, { name: "啟示錄", from: 65, to: 65 },
];
const range = (a, b) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);
const nCh = (b) => BIBLE.books[b].chapters.length;
const unitOf = (b) => b === 18 ? "篇" : "章";
function verseLabel(bi, ci, vi) { return String(BIBLE.books[bi].chapters[ci][vi][0]); }
function refStr(bi, ci, vis) {
  const s = [...vis].sort((a, b) => a - b), parts = [];
  for (let i = 0; i < s.length; i++) {
    let j = i; while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    const a = verseLabel(bi, ci, s[i]).split("-")[0], b = verseLabel(bi, ci, s[j]).split("-").pop();
    parts.push(a === b ? a : a + "-" + b); i = j;
  }
  return `${BIBLE.books[bi].name} ${ci + 1}:${parts.join(",")}`;
}
const mk = (bi, ci, vi) => `${bi}_${ci}_${vi}`;
const unmk = (k) => k.split("_").map(Number);
function refLabel(list) {
  const groups = [];
  for (const c of list) {
    const g = groups[groups.length - 1];
    if (g && g.bi === c.bi && g.last === c.ci - 1) g.last = c.ci; else groups.push({ bi: c.bi, first: c.ci, last: c.ci });
  }
  return groups.map(g => BIBLE.books[g.bi].name + " " + (g.first + 1) + (g.last > g.first ? "–" + (g.last + 1) : "")).join("、");
}
// one- or two-sentence introductions, by book index (traditional authorship stated as tradition)
const INTRO = [
  "起初的書：神創造天地與人，人墮落，神揀選亞伯拉罕，經以撒、雅各到約瑟，應許一路延續。傳統認為是摩西所寫。",
  "神拯救以色列人出埃及，在西奈山與他們立約、頒布十誡，並吩咐建造會幕，與百姓同住。",
  "聖潔的生活與敬拜：獻祭、祭司、潔淨條例與節期。核心是「你們要聖潔，因為我是聖潔的」。",
  "以色列人在曠野四十年：兩次數點百姓、不信與悖逆，以及神始終如一的帶領。",
  "摩西在進迦南前的臨別講論，重述律法，呼召百姓盡心、盡性、盡力愛神。",
  "約書亞帶領以色列人過約旦河、得迦南地並分地，見證神應許的信實。",
  "以色列人反覆離棄神、受欺壓、呼求、蒙拯救的循環，神興起眾士師施行拯救。",
  "摩押女子路得忠於拿俄米，在伯利恆遇見至近親屬波阿斯；她成了大衛的曾祖母。",
  "撒母耳興起，以色列要求立王，掃羅作王又失敗，少年大衛被膏立。",
  "大衛作王的一生：建立王國、神與大衛立約，也記下他的跌倒、悔改與家中的苦難。",
  "所羅門的智慧與聖殿，王國分裂為南北，以利亞在北國為神發聲。",
  "南北兩國諸王的興衰，以利沙的事奉，北國亡於亞述，南國亡於巴比倫。",
  "從亞當到大衛的家譜與大衛作王，從祭司的角度重述歷史，重視聖殿與敬拜。",
  "從所羅門到被擄的猶大諸王，著重敬虔的王與屬靈復興，以居魯士准許歸回作結。",
  "被擄的百姓歸回耶路撒冷、重建聖殿，以斯拉教導律法、帶領百姓悔改。",
  "尼希米帶領重建耶路撒冷城牆，在反對中禱告做工，並帶領百姓重新立約。",
  "波斯宮中的猶太女子以斯帖冒死進見王，拯救同胞；書中雖未提神的名，卻處處看見神的護理。",
  "義人約伯遭受極大苦難，與朋友爭辯苦難的原因，最後在神的顯現中得著回答。",
  "一百五十篇詩歌與禱告：讚美、哀歌、感恩、認罪與信靠，是神百姓的禱告書。",
  "所羅門等人的智慧言語，教導在日常生活中敬畏耶和華，「敬畏耶和華是知識的開端」。",
  "傳道者省察日光之下的人生，「虛空的虛空」，結論是敬畏神、謹守祂的誡命。",
  "又稱所羅門之歌，以優美的情詩讚頌婚姻中的愛，也常被讀為神與祂子民之愛。",
  "以賽亞宣告審判與安慰，預言受苦的僕人與將來的新天新地，「以馬內利」的應許在此。",
  "流淚的先知耶利米在猶大滅亡前後呼籲悔改，並應許神將與百姓立新約。",
  "為耶路撒冷被毀所寫的五首哀歌，在極深的悲傷中仍說「祂的憐憫不至斷絕」。",
  "被擄的祭司以西結看見神的榮耀異象，宣告審判，也應許枯骨復活、新心與新靈。",
  "但以理在巴比倫忠心事神：獅子坑、火窯，以及關於列國與神永遠國度的異象。",
  "何西阿娶不忠的妻子並把她贖回，描繪神對背約百姓不止息的愛。",
  "蝗災是警告，約珥呼召人撕裂心腸歸向神，並應許神要將祂的靈澆灌凡有血氣的。",
  "牧人阿摩司責備以色列的不公義與虛假敬拜，「惟願公平如大水滾滾」。",
  "舊約最短的書，宣告以東因欺凌兄弟猶大而受審判。",
  "約拿逃避神的差遣、在魚腹中禱告，最後看見神對外邦尼尼微城的憐憫。",
  "彌迦宣告審判與盼望，預言彌賽亞生在伯利恆，並說明神所要的：行公義、好憐憫、存謙卑的心。",
  "那鴻宣告亞述首都尼尼微的傾覆，安慰受壓迫的猶大。",
  "哈巴谷向神提出「為何惡人亨通」的疑問，學會「義人必因信得生」，並在缺乏中仍要喜樂。",
  "西番雅宣告耶和華的大日，也應許神要因祂的百姓歡欣喜樂。",
  "歸回的百姓忙於自己的房屋，哈該催促他們重建聖殿。",
  "撒迦利亞以一連串異象鼓勵重建聖殿，並預言謙謙和和騎驢的王與將來的榮耀。",
  "舊約最後一卷，責備敷衍的敬拜，應許以利亞先來、公義的日頭出現。",
  "向猶太讀者介紹耶穌是應驗舊約的君王彌賽亞，收錄登山寶訓與大使命。傳統認為作者是稅吏馬太。",
  "最短、節奏最快的福音書，強調耶穌是來服事人、捨命作多人贖價的神子。",
  "醫生路加詳細考查後寫成，描繪耶穌關懷貧窮、婦女與罪人，包括浪子的比喻。",
  "使徒約翰見證耶穌是道成肉身的神兒子，記錄七個神蹟與「我是」的宣告，叫人信而得生命。",
  "路加續寫福音的第二卷：聖靈降臨，教會誕生，福音從耶路撒冷傳到羅馬。",
  "保羅最有系統的書信：人都犯了罪，因信稱義，在基督裡活出新生命。",
  "保羅回應哥林多教會的分裂與各種問題，包括「愛的真諦」（第 13 章）與復活。",
  "保羅坦露事奉的軟弱與安慰，講論新約的職事、和好的福音與奉獻。",
  "人稱義是因信基督，不是靠行律法；在基督裡得自由，並結出聖靈的果子。",
  "信徒在基督裡蒙的福分、教會的合一，以及穿戴神所賜的全副軍裝。",
  "保羅在獄中寫的喜樂書信，「我靠著那加給我力量的，凡事都能做」。",
  "基督是首先的、超乎萬有，信徒在祂裡面已經完全，要思念上面的事。",
  "保羅鼓勵年輕的帖撒羅尼迦教會，講論主再來與聖潔的生活。",
  "澄清關於主再來的誤解，勸勉信徒持守真道、安靜做工。",
  "保羅給年輕同工提摩太的牧養指引：純正的教導、敬虔與教會的同工。",
  "保羅最後的書信，臨終前勉勵提摩太傳道、持守真道，「那美好的仗我已經打過了」。",
  "保羅指示提多在克里特建立教會，強調純正的教導帶出美好的行為。",
  "保羅為逃跑的奴隸阿尼西母向主人腓利門求情，請他以弟兄相待。",
  "耶穌超越天使、摩西與舊約的祭司，是更美之約的大祭司；第 11 章是信心的名人堂。",
  "實際的信心生活：忍受試煉、控制舌頭、行道不只聽道，「信心沒有行為是死的」。",
  "彼得鼓勵在苦難中的信徒持守活潑的盼望，效法基督的腳蹤。",
  "彼得提醒信徒長進、提防假教師，並確信主必再來。",
  "「神就是愛」：約翰幫助信徒確知自己有永生，在光中行、彼此相愛。",
  "約翰寫給「蒙揀選的太太」的短信，勸勉在真理與愛中行，提防迷惑人的。",
  "約翰稱讚該猶接待傳福音的弟兄，並責備好為首的丟特腓。",
  "猶大勸勉信徒為一次交付聖徒的真道竭力爭辯，提防混進來的假教師。",
  "約翰在拔摩海島看見的異象：寫給七教會的信、羔羊得勝，以及新天新地。",
];

// index of the verse whose label covers verse number v ("6-8" covers 7)
function findVi(bi, ci, v) {
  const ch = BIBLE.books[bi] && BIBLE.books[bi].chapters[ci]; if (!ch) return -1;
  return ch.findIndex(([n]) => { const [a, b] = String(n).split("-").map(Number); return v >= a && v <= (b || a); });
}
// [book index, chapter number, verse number] — rotated one per day
const VOTD = [
  [42, 3, 16], [18, 23, 1], [19, 3, 5], [22, 40, 31], [49, 4, 6], [49, 4, 13], [44, 8, 28], [23, 29, 11], [5, 1, 9], [39, 11, 28],
  [18, 46, 1], [54, 1, 7], [57, 11, 1], [47, 5, 22], [48, 2, 8], [45, 13, 4], [18, 119, 105], [24, 3, 22], [39, 6, 33], [44, 12, 2],
  [59, 5, 7], [18, 37, 4], [22, 41, 10], [42, 14, 6], [42, 14, 27], [46, 5, 17], [57, 4, 12], [58, 1, 5], [61, 4, 19], [32, 6, 8],
  [18, 139, 14], [19, 16, 3], [35, 3, 17], [44, 15, 13], [50, 3, 23], [51, 5, 16], [18, 121, 1], [22, 26, 3], [39, 5, 14], [65, 21, 4],
  [0, 1, 1], [3, 6, 24], [4, 31, 6], [18, 51, 10], [34, 3, 18], [42, 1, 14], [44, 5, 8], [48, 3, 20], [57, 13, 8], [18, 103, 2],
  [18, 27, 1], [18, 34, 8], [18, 42, 1], [18, 62, 1], [18, 84, 10], [18, 90, 12], [18, 91, 1], [18, 100, 4], [18, 118, 24], [18, 145, 18],
  [19, 4, 23], [19, 18, 10], [22, 9, 6], [22, 43, 2], [22, 53, 5], [22, 55, 8], [23, 31, 3], [25, 36, 26], [26, 2, 22], [38, 3, 10],
  [39, 5, 16], [39, 7, 7], [39, 22, 37], [39, 28, 20], [40, 10, 45], [41, 1, 37], [41, 19, 10], [42, 8, 12], [42, 10, 10], [42, 11, 25],
  [42, 15, 5], [42, 16, 33], [43, 1, 8], [44, 10, 17], [45, 10, 13], [45, 16, 14], [46, 12, 9], [47, 2, 20], [48, 4, 32], [49, 4, 4],
  [50, 3, 15], [51, 5, 18], [53, 4, 12], [54, 3, 16], [57, 12, 2], [59, 2, 9], [61, 1, 9], [61, 3, 1], [65, 3, 20], [18, 16, 11],
];
function randomVerse(not) {
  for (let i = 0; i < 20; i++) {
    const [b, c, v] = VOTD[Math.floor(Math.random() * VOTD.length)], vi = findVi(b, c - 1, v);
    if (vi >= 0 && !(not && not[0] === b && not[1] === c - 1 && not[2] === vi)) return [b, c - 1, vi];
  }
  return verseOfDay();
}
function verseOfDay() {
  const n = Math.floor(parseYmd(S.today) / 864e5);
  for (let i = 0; i < VOTD.length; i++) {
    const [b, c, v] = VOTD[(n + i) % VOTD.length], vi = findVi(b, c - 1, v);
    if (vi >= 0) return [b, c - 1, vi];
  }
  return null;
}
function kjvFor(bi, ci, label) {
  if (!KJV) return null;
  const ch = KJV.books[bi] && KJV.books[bi][ci]; if (!ch) return null;
  const [a, b] = String(label).split("-").map(Number);
  const out = [];
  for (let v = a; v <= (b || a); v++) if (ch[v - 1]) out.push([v, ch[v - 1]]);
  return out;
}

/* ---------- plans: model, schedule ---------- */
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const TONES = { lake: "湖藍", sage: "鼠尾草", sand: "沙", rose: "玫瑰" };
function legacyBooks(r) {
  if (r.type === "ot") return range(0, OT_END - 1);
  if (r.type === "all") return range(0, 65);
  if (r.type === "custom") return [...new Set(r.books || [])].sort((a, b) => a - b);
  return range(OT_END, 65);
}
function legacyName(r) { return { ot: "舊約", all: "整本聖經", custom: "自訂書卷" }[r.type] || "新約"; }
const normExtra = (x) => ({ verse: x && typeof x.verse === "string" ? x.verse.slice(0, 30) : "", goal: x && Number.isInteger(x.goal) && x.goal > 0 ? Math.min(20000, x.goal) : 0, agenda: x && typeof x.agenda === "string" ? x.agenda.slice(0, 500) : "" });
// Turn any stored plan (new format, or the single plan/current from earlier versions) into one shape.
function normPlan(raw, fallbackId) {
  if (!raw) return null;
  // Shared data is written by many people (and older app versions): accept only well-formed values.
  const validDate = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
  if (!validDate(raw.startDate)) return null;
  if (Array.isArray(raw.tracks)) {
    const rd = Array.isArray(raw.readDays) ? [...new Set(raw.readDays.filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : [];
    const tracks = raw.tracks.filter(t => t && typeof t === "object").map(t => ({
      name: typeof t.name === "string" ? t.name.slice(0, 20) : "",
      items: (Array.isArray(t.items) ? t.items : []).filter(it => it && Number.isInteger(it.b) && it.b >= 0 && it.b <= 65)
        .map(it => ({ b: it.b, from: Number.isInteger(it.from) ? it.from : 1, to: Number.isInteger(it.to) ? it.to : 999 })) }));
    const overrides = {};
    if (raw.overrides && typeof raw.overrides === "object") for (const [k, v] of Object.entries(raw.overrides)) {
      if (/^\d+$/.test(k) && Array.isArray(v)) overrides[k] = v.filter(c => Array.isArray(c) && Number.isInteger(c[0]) && Number.isInteger(c[1]) && c[0] >= 0 && c[0] <= 65 && c[1] >= 0);
    }
    return { id: typeof raw.id === "string" && raw.id ? raw.id : fallbackId, name: typeof raw.name === "string" && raw.name.trim() ? raw.name.slice(0, 40) : "讀經計劃",
      startDate: raw.startDate, days: Math.max(1, Math.min(3650, raw.days | 0)), readDays: rd.length ? rd : ALL_DAYS, tracks: tracks.length ? tracks : [{ name: "", items: [] }],
      overrides, createdBy: typeof raw.createdBy === "string" ? raw.createdBy : null, createdAt: typeof raw.createdAt === "string" ? raw.createdAt : "",
      desc: typeof raw.desc === "string" ? raw.desc.slice(0, 300) : "", tone: TONES[raw.tone] ? raw.tone : "lake",
      balance: raw.balance === "time" ? "time" : "chapters",
      notice: typeof raw.notice === "string" ? raw.notice.slice(0, 300) : "",
      extra: normExtra(raw.extra),
      meet: raw.meet && Number.isInteger(raw.meet.wd) && raw.meet.wd >= 0 && raw.meet.wd <= 6 ? { wd: raw.meet.wd, info: typeof raw.meet.info === "string" ? raw.meet.info.slice(0, 40) : "" } : null,
      skip: Array.isArray(raw.skip) ? [...new Set(raw.skip.filter(validDate))].sort().slice(0, 200) : [] };
  }
  const r = raw.range && typeof raw.range === "object" ? raw.range : { type: "nt" }, books = legacyBooks(r).filter(b => Number.isInteger(b) && b >= 0 && b <= 65);
  const perDay = Math.max(1, Math.min(50, raw.perDay | 0 || 3));
  if (!books.length) return null;
  const total = books.reduce((n, b) => n + nCh(b), 0);
  return { id: raw.id || fallbackId, name: legacyName(r) + "讀經", startDate: raw.startDate, days: Math.max(1, Math.ceil(total / perDay)), readDays: ALL_DAYS,
    tracks: [{ name: legacyName(r), items: books.map(b => ({ b, from: 1, to: nCh(b) })) }], overrides: {}, perDay, legacy: true, createdBy: null, createdAt: raw.createdAt || "" };
}
const memo = new Map();
function memoize(key, fn) { if (memo.size > 400) memo.clear(); if (!memo.has(key)) memo.set(key, fn()); return memo.get(key); }
function trackChapters(t) {
  const out = [];
  for (const it of t.items || []) {
    if (!BIBLE.books[it.b]) continue;
    const n = nCh(it.b), a = Math.max(1, Math.min(n, it.from || 1)), z = Math.max(a, Math.min(n, it.to || n));
    for (let c = a; c <= z; c++) out.push({ bi: it.b, ci: c - 1 });
  }
  return out;
}
// schedules are asked for thousands of times per redraw, so they are also cached on the plan object itself
// (stored plans are never edited in place; the designer makes a fresh object every time)
let planCache = new WeakMap();
function cached(p) { let c = planCache.get(p); if (!c) { c = { days: new Map() }; planCache.set(p, c); } return c; }
let planOrder = (list) => list;   // which plans Today shows first; a feature file may change this
function planTracks(p) { const c = cached(p); return c.tracks || (c.tracks = memoize("t" + JSON.stringify([p.tracks]), () => p.tracks.map(t => ({ name: t.name || "", list: trackChapters(t) })))); }
function planDates(p) {
  const c = cached(p);
  return c.dates || (c.dates = memoize("d" + JSON.stringify([p.startDate, p.days, p.readDays, p.skip || []]), () => {
    const rs = new Set(p.readDays), skip = new Set(p.skip || []), out = []; let d = p.startDate, guard = 0;
    while (out.length < p.days && guard < p.days * 7 + 14 + skip.size) { if (rs.has(wday(d)) && !skip.has(d)) out.push(d); d = addDays(d, 1); guard++; }
    return out;
  }));
}
function countReadDays(start, end, readDays, skipList) {
  const rs = new Set(readDays), skip = new Set(skipList || []); let n = 0;
  for (let d = start, g = 0; d <= end && g < 5000; d = addDays(d, 1), g++) if (rs.has(wday(d)) && !skip.has(d)) n++;
  return n;
}
// The chapters of reading day d, grouped by track: [{name, list:[{bi,ci}]}]
function dayParts(p, d) {
  const ov = p.overrides && p.overrides[d];
  if (ov) return [{ name: "", list: ov.map(([bi, ci]) => ({ bi, ci })).filter(c => BIBLE.books[c.bi] && c.ci < nCh(c.bi)), adjusted: true }];
  const tracks = planTracks(p);
  if (p.perDay) return [{ name: tracks[0].name, list: tracks[0].list.slice(d * p.perDay, (d + 1) * p.perDay) }];
  if (p.balance === "time") return tracks.map((t, ti) => ({ name: t.name, list: t.list.filter((_, i) => balancedDay(p, ti)[i] === d) })).filter(x => x.list.length);
  return tracks.map(t => {
    const n = t.list.length, D = p.days;
    return { name: t.name, list: t.list.slice(Math.ceil(d * n / D), Math.ceil((d + 1) * n / D)) };
  }).filter(x => x.list.length);
}
function dayFlat(p, d) {
  const c = cached(p).days; let list = c.get(d);
  if (!list) { list = dayParts(p, d).flatMap(x => x.list); c.set(d, list); }
  return list;
}
// balance by reading time: each chapter goes to the day where the middle of its text falls
function balancedDay(p, ti) {
  return memoize("bal" + JSON.stringify([p.tracks[ti], p.days, S.script]), () => {
    const list = planTracks(p)[ti].list, lens = list.map(c => chapChars(c.bi, c.ci)), total = lens.reduce((a, b) => a + b, 0) || 1;
    let before = 0;
    const day = lens.map(len => { const mid = before + len / 2; before += len; return Math.min(p.days - 1, Math.floor(mid * p.days / total)); });
    // a very long chapter can leave neighbouring days empty: pull a chapter over from a busier neighbour (order is kept)
    if (list.length >= p.days) for (let pass = 0; pass < 6; pass++) {
      const count = Array(p.days).fill(0); day.forEach(x => count[x]++);
      let moved = false;
      for (let d = 0; d < p.days; d++) {
        if (count[d]) continue;
        const nxt = day.findIndex(x => x > d), prev = nxt > 0 ? nxt - 1 : day.length - 1;
        if (nxt >= 0 && count[day[nxt]] > 1) { count[day[nxt]]--; day[nxt] = d; count[d]++; moved = true; }
        else if (prev >= 0 && day[prev] < d && count[day[prev]] > 1) { count[day[prev]]--; day[prev] = d; count[d]++; moved = true; }
      }
      if (!moved) break;
    }
    // Borrowing from a neighbour cannot fix every case (e.g. several long chapters in a row). Only if a day is
    // still empty, re-fit the whole line: keep order, never skip a day, and leave enough chapters for the days left.
    if (list.length >= p.days && new Set(day).size < p.days) {
      let prev = -1;
      for (let i = 0; i < day.length; i++) {
        day[i] = Math.min(prev + 1, Math.max(day[i], prev, p.days - (day.length - i), 0));
        prev = day[i];
      }
    }
    return day;
  });
}
function dayLines(p, d) {
  const parts = dayParts(p, d), multi = p.tracks.length > 1 && !parts[0]?.adjusted;
  if (!parts.length) return [{ tag: "", text: "（這天沒有排章節）" }];
  return parts.map(x => ({ tag: multi ? x.name : "", text: refLabel(x.list) }));
}
function planStatus(p) {
  const dates = planDates(p), N = dates.length, t0 = S.today;
  if (!N) return { phase: "ended", past: 0, N };
  if (t0 < dates[0]) return { phase: "before", next: 0, past: 0, N, wait: diffDays(t0, dates[0]) };
  let past = 0; while (past < N && dates[past] < t0) past++;
  if (past < N && dates[past] === t0) return { phase: "read", t: past, past, N };
  if (past >= N) return { phase: "ended", past: N, N };
  return { phase: "rest", next: past, past, N };
}
function planSummary(p) {
  const tr = planTracks(p), total = tr.reduce((n, t) => n + t.list.length, 0);
  const names = p.tracks.map(t => t.name).filter(Boolean);
  return `${names.join("＋") || "自訂"}・${total} 章・${p.days} 天`;
}
function readDaysText(rd) {
  if (rd.length === 7) return "每天";
  const s = new Set(rd);
  if (s.size === 5 && [1, 2, 3, 4, 5].every(d => s.has(d))) return "週一到週五";
  if (s.size === 6 && !s.has(0)) return "週日休息";
  return "每週" + [1, 2, 3, 4, 5, 6, 0].filter(d => s.has(d)).map(d => WD[d]).join("、");
}

/* ---------- state ---------- */
const S = {
  tab: "today", today: todayStr(), mode: "loading",
  rawPlans: {}, legacyPlan: null, plansLoaded: false,
  members: {}, meId: null, canWrite: true, profiles: {}, isOwner: false,
  notes: {}, drafts: {}, confirmDel: null, confirm: null, stale: false,
  detail: null, openThread: {},
  pos: store("bp.pos") || { bi: 42, ci: 2 }, flash: null,
  en: !!store("bp.en"),
  theme: ["auto", "light", "dark", "sepia", "time"].includes(store("bp.theme")) ? store("bp.theme") : "auto",
};
const MARK_KEYS = ["hl", "bm", "nt", "rd", "mem", "cn", "sr", "pj", "gr", "sn", "ms"];   // private data kept per person
let MARKS = Object.fromEntries(MARK_KEYS.map(k => [k, {}]));
const HL_DEFAULT = { y: "黃", g: "綠", b: "藍", p: "粉紅" };
const hlName = (c) => ({ ...HL_DEFAULT, ...objOr(store("bp.hlNames")) })[c] || HL_DEFAULT[c] || "";
const SEL = { bi: -1, ci: -1, set: new Set() };
let db = null, user = null;

let plansCache = { raw: null, legacy: null, out: null };
function allPlans() {
  if (!BIBLE) return {};   // plans can't be scheduled until the Bible text has loaded
  if (plansCache.out && plansCache.raw === S.rawPlans && plansCache.legacy === S.legacyPlan) return plansCache.out;
  const out = {};
  plansCache = { raw: S.rawPlans, legacy: S.legacyPlan, out };
  for (const [id, raw] of Object.entries(S.rawPlans)) { const p = normPlan(raw, id); if (p && p.startDate) out[p.id] = p; }
  if (S.legacyPlan) { const p = normPlan(S.legacyPlan, "legacy"); if (p && p.startDate && !out[p.id]) out[p.id] = p; }
  return out;
}
function sortedPlans() { return Object.values(allPlans()).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)) || a.name.localeCompare(b.name)); }
function normMember(doc) {
  if (!doc || typeof doc !== "object") return null;
  const plans = {};
  if (doc.plans && typeof doc.plans === "object") for (const [pid, v] of Object.entries(doc.plans)) {
    if (v && typeof v === "object") plans[pid] = { done: v.done && typeof v.done === "object" ? v.done : {}, joinedAt: v.joinedAt || "", ...(Number.isInteger(v.from) && v.from > 0 ? { from: v.from } : {}) };
  }
  if (typeof doc.planId === "string" && !plans[doc.planId]) plans[doc.planId] = { done: doc.done && typeof doc.done === "object" ? doc.done : {}, joinedAt: doc.joinedAt || "" };
  return { nickname: typeof doc.nickname === "string" ? doc.nickname.slice(0, 20) : "", plans };
}
const memberCache = new WeakMap();   // normalised member docs, reused until the doc object changes
const M = (id) => { const raw = S.members[id]; if (!raw || typeof raw !== "object") return null; let m = memberCache.get(raw); if (!m) { m = normMember(raw); memberCache.set(raw, m); } return m; };
const isJoined = (pid, id = S.meId) => !!(M(id) && M(id).plans[pid]);
const doneOf = (pid, id = S.meId) => ((M(id) && M(id).plans[pid]) || {}).done || {};
// someone who joined late and chose to keep pace starts counting at day `from`
const fromOf = (pid, id = S.meId) => ((M(id) && M(id).plans[pid]) || {}).from || 0;
const membersOf = (pid) => Object.keys(S.members).filter(id => isJoined(pid, id));
function stats(p, id = S.meId) {
  const done = doneOf(p.id, id), st = planStatus(p), N = st.N;
  const count = Object.keys(done).filter(k => +k < N).length;
  let d = st.phase === "read" ? (done[st.t] ? st.t : st.t - 1) : st.past - 1, streak = 0;
  while (d >= 0 && done[d]) { streak++; d--; }
  const from = fromOf(p.id, id);
  let behind = 0; for (let i = from; i < st.past; i++) if (!done[i]) behind++;
  const goal = Math.max(1, N - from);   // days this person is reading
  return { count, N, goal, pct: Math.min(100, Math.round(count / goal * 100)), streak, behind, todayDone: st.phase === "read" && !!done[st.t], st };
}
function displayName(id) { const m = M(id), p = S.profiles[id]; return (m && m.nickname) || (p && p.name) || (id === S.meId ? "你" : "朋友"); }
function avatar(id, size) {
  const p = S.profiles[id], st = size ? `width:${size}px;height:${size}px;` : "";
  if (p && p.avatarUrl) return h("img", { class: "avatar", src: p.avatarUrl, alt: "", style: st || null });
  return h("span", { class: "avatar", style: st + "display:grid;place-items:center;font-weight:600;color:var(--muted)", text: displayName(id).slice(0, 1) });
}
const canManage = (p) => S.canWrite && (S.isOwner || (p.createdBy && p.createdBy === S.meId));

/* ---------- persistence ---------- */
let writeChain = Promise.resolve();
function queueWrite(fn) { writeChain = writeChain.then(fn).catch(e => { handleWriteError(e); }); return writeChain; }
// personal documents are always written whole, so after a network failure the newest copy can simply be sent again
const FAILED = {}, LATEST = {};
function writeDoc(path, body) {
  LATEST[path] = body;
  return queueWrite(async () => {
    const send = LATEST[path];
    try { await db.doc(path).set(send); delete FAILED[path]; }
    catch (e) {
      if (e && e.code === "invalid_argument" && byteSize(send) > 255 * 1024) throw { code: e.code, tooBig: true };
      if (!e || (e.code !== "invalid_argument" && e.code !== "quota_exceeded")) FAILED[path] = send;
      throw e;
    }
    finally { if (typeof netBar === "function") setTimeout(netBar, 0); }
  });
}
function handleWriteError(e) {
  if (e && e.tooBig) toast("這份資料太大，存不下了。請到「裝置與回報」看看用量");
  else if (e && e.code === "resource_exhausted") { toast("存得太頻繁，稍後自動再試"); setTimeout(() => { if (typeof retryFailed === "function" && Object.keys(FAILED).length) retryFailed(); }, 5000); }
  else if (e && e.code === "invalid_argument") { S.canWrite = false; toast("你目前只有檢視權限，請聯絡管理員"); }
  else if (e && e.code === "quota_exceeded") toast("儲存空間已滿，無法存檔");
  else toast("沒存到，請檢查網路後再試一次");
  render();
}
function savePlanDoc(p) {
  const body = clone({ id: p.id, name: p.name, notice: p.notice || "", meet: p.meet || null, extra: p.extra || null, desc: p.desc || "", tone: p.tone || "lake", balance: p.balance || "chapters", skip: p.skip || [], startDate: p.startDate, days: p.days, readDays: p.readDays, tracks: p.tracks, overrides: p.overrides || {}, createdBy: p.createdBy || null, createdAt: p.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() });
  const wasLegacy = S.legacyPlan && (S.legacyPlan.id || "legacy") === p.id;
  S.rawPlans = { ...S.rawPlans, [p.id]: body };
  if (wasLegacy) S.legacyPlan = null;
  render();
  if (S.mode === "local") { store("bp.plans", S.rawPlans); if (wasLegacy) store("bp.plan", null); return Promise.resolve(); }
  return queueWrite(async () => { await db.doc("plans/" + p.id).set(body); if (wasLegacy) await db.doc("plan/current").delete(); });
}
function deletePlan(p) {
  const raw = { ...S.rawPlans }; delete raw[p.id]; S.rawPlans = raw;
  const wasLegacy = S.legacyPlan && (S.legacyPlan.id || "legacy") === p.id; if (wasLegacy) S.legacyPlan = null;
  S.detail = null; S.confirm = null; render(); toast("計劃已刪除");
  if (S.mode === "local") { store("bp.plans", S.rawPlans); if (wasLegacy) store("bp.plan", null); return; }
  queueWrite(async () => { await db.doc("plans/" + p.id).delete(); if (wasLegacy) await db.doc("plan/current").delete(); });
}
const notYet = () => { toast("還在連線中，請稍等幾秒再試"); };
function saveMe(mutate) {
  if (S.mode === "shared" && !S.gotMembers) return notYet();
  const next = mutate(clone(M(S.meId) || { nickname: "", plans: {} }));
  S.members = { ...S.members, [S.meId]: next };
  render();
  if (S.mode === "local") { store("bp.me", next); return; }
  const body = clone(next);
  return writeDoc("members/" + S.meId, body);
}
function joinPlan(pid, from) {
  const p = allPlans()[pid], past = p ? planStatus(p).past : 0;
  if (from === undefined && past > 0) {
    openDialog(h("h3", { text: `加入「${p.name}」` }),
      h("p", { class: "muted", style: "margin:0", text: `這個計劃已經進行到第 ${Math.min(past + 1, p.days)} 天了。你想怎麼開始？` }),
      h("button", { class: "btn primary", id: "joinKeepPace", onclick: () => { closeDialog(); joinPlan(pid, past); }, text: "跟上大家，從今天開始" }),
      h("button", { class: "btn", id: "joinFromStart", onclick: () => { closeDialog(); joinPlan(pid, 0); }, text: `從第 1 天開始（之前的 ${past} 天之後再補）` }),
      h("button", { class: "btn ghost", onclick: closeDialog, text: "取消" }));
    return;
  }
  saveMe(m => { m.plans[pid] = { done: {}, joinedAt: new Date().toISOString(), ...(from > 0 ? { from } : {}) }; return m; });
  toast("已加入計劃");
}
function leavePlan(pid) { S.confirm = null; saveMe(m => { delete m.plans[pid]; return m; }); toast("已退出計劃"); }
function toggleDone(pid, d, value) {
  saveMe(m => {
    if (!m.plans[pid]) m.plans[pid] = { done: {}, joinedAt: new Date().toISOString() };
    if (value) m.plans[pid].done[d] = new Date().toISOString(); else delete m.plans[pid].done[d];
    return m;
  });
  if (value) {
    toast(`第 ${d + 1} 天完成 ✓`);
    const p = allPlans()[pid]; if (p) setRead(dayFlat(p, d), true);
    if (p) { const s = stats(p); if (s.count >= s.goal && Object.keys(doneOf(p.id)).filter(k => +k >= fromOf(p.id) && +k < s.N).length >= s.goal) setTimeout(() => celebrate(p), 350); }
  }
}
function shareCheckin(p, d) {
  const s = stats(p), mine = Object.values(objOr((S.notes[S.meId] || {}).msgs)).filter(m => m && m.planId === p.id && m.day === d).sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
  const t = [`✓ 讀完了「${p.name}」第 ${d + 1} 天：${refLabel(dayFlat(p, d))}`, s.streak > 1 ? `已經連續 ${s.streak} 天，完成 ${s.pct}%` : `完成 ${s.pct}%`, mine ? "" : null, mine ? `我的心得：${mine.text}` : null, "", "——同讀聖經"].filter(x => x !== null).join("\n");
  try { navigator.clipboard.writeText(t).then(() => toast("已複製，可以貼到群組"), () => showCopyDialog(t)); } catch { showCopyDialog(t); }
}
function celebrate(p) {
  const chapters = planTracks(p).reduce((n, t) => n + t.list.length, 0);
  openDialog(
    h("div", { class: "celebrate" }, h("div", { class: "eyebrow", text: "恭喜" }), h("h2", { text: `讀完「${p.name}」了` }),
      h("p", { class: "muted", style: "margin:0", text: `${p.days} 天・${chapters} 章。「你的言語一解開就發出亮光，使愚人通達。」（詩篇 119:130）` })),
    h("div", { class: "row" },
      h("button", { class: "btn primary", style: "flex:1", onclick: () => { closeDialog(); openProgressCard(p); }, text: "做成分享圖卡" }),
      h("button", { class: "btn", onclick: closeDialog, text: "完成" })));
}
async function drawProgressCard(canvas, p, styleKey) {
  const st = CARD_STYLES[styleKey] || CARD_STYLES.paper, W = 1080, H = 1350, P = 110, s = stats(p), dates = planDates(p);
  const chapters = planTracks(p).reduce((n, t) => n + t.list.length, 0);
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  try { await Promise.all([document.fonts.load('80px "LXGW WenKai TC"', p.name + "同讀聖經已讀天章"), document.fonts.load('400 150px "Noto Serif TC"', "0123456789%")]); } catch {}
  const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, st.bg[0]); g.addColorStop(1, st.bg[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = st.accent; ctx.globalAlpha = .35; ctx.lineWidth = 2; ctx.strokeRect(46, 46, W - 92, H - 92); ctx.globalAlpha = 1;
  ctx.textBaseline = "top"; ctx.fillStyle = st.soft; ctx.font = `400 34px "LXGW WenKai TC", serif`; ctx.fillText("讀經計劃", P, P + 20);
  ctx.fillStyle = st.ink; ctx.font = `400 76px "LXGW WenKai TC", serif`;
  const nameLines = wrapLines(ctx, p.name, W - P * 2).slice(0, 2); let y = P + 80;
  for (const l of nameLines) { ctx.fillText(l, P, y); y += 96; }
  // ring
  const cx = W / 2, cy = 760, r = 230;
  ctx.lineWidth = 14; ctx.strokeStyle = st.soft; ctx.globalAlpha = .25; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
  ctx.strokeStyle = st.accent; ctx.lineCap = "round"; ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * s.pct / 100); ctx.stroke();
  ctx.fillStyle = st.ink; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = `400 150px "Noto Serif TC", Georgia, serif`; const pw = ctx.measureText(String(s.pct)).width; ctx.fillText(String(s.pct), cx - 22, cy);
  ctx.font = `400 56px "Noto Serif TC", Georgia, serif`; ctx.fillText("%", cx - 22 + pw / 2 + 36, cy + 30);
  ctx.textAlign = "left"; ctx.textBaseline = "top";
  ctx.fillStyle = st.ink; ctx.font = `400 44px "LXGW WenKai TC", serif`; ctx.fillText(`已讀 ${s.count} / ${s.goal} 天・共 ${chapters} 章`, P, H - P - 190);
  ctx.fillStyle = st.soft; ctx.font = `400 32px "LXGW WenKai TC", serif`;
  ctx.fillText(`${fmtFull(dates[0])} – ${fmtFull(dates[dates.length - 1])}` + (s.streak ? `・連續 ${s.streak} 天` : ""), P, H - P - 126);
  ctx.fillText("同讀聖經", P, H - P - 40);
}
function openProgressCard(p) {
  let styleKey = store("bp.cardStyle") || "paper";
  const canvas = document.createElement("canvas");
  const img = h("img", { alt: `「${p.name}」進度圖卡`, style: "width:100%;border-radius:14px;display:block;box-shadow:0 10px 30px -14px rgba(0,0,0,.3);aspect-ratio:4/5;background:var(--accent-soft)" });
  const redraw = async () => { await drawProgressCard(canvas, p, styleKey); try { img.src = canvas.toDataURL("image/png"); } catch {} };
  const seg = h("div", { class: "seg", style: "grid-template-columns:repeat(4,1fr)" }, ...Object.entries(CARD_STYLES).map(([k, st]) =>
    h("button", { "aria-pressed": String(k === styleKey), onclick: (e) => { styleKey = k; store("bp.cardStyle", k); for (const b of seg.children) b.setAttribute("aria-pressed", String(b === e.currentTarget)); redraw(); }, text: st.name })));
  openDialog(h("h3", { text: "進度圖卡" }), img, seg, h("p", { class: "muted small", style: "margin:0", text: "長按圖片就能儲存或分享。" }),
    h("div", { class: "row" }, h("button", { class: "btn primary", style: "flex:1", onclick: closeDialog, text: "完成" })));
  redraw();
}
// The store accepts documents up to 256 KiB. Marks that outgrow DOC_LIMIT keep their largest collections in
// extra documents (marks_<key>_<n>) listed in the main document's `split`.
const DOC_LIMIT = 200 * 1024;
const byteSize = (x) => new TextEncoder().encode(JSON.stringify(x)).length;
function packMarks(marks) {
  const main = { ...marks }, split = {}, parts = [];
  while (byteSize(main) > DOC_LIMIT) {
    const key = MARK_KEYS.filter(k => !split[k] && Object.keys(main[k]).length).sort((a, b) => byteSize(main[b]) - byteSize(main[a]))[0];
    if (!key) break;
    let items = {}, size = 0, n = 0;
    for (const [id, value] of Object.entries(main[key])) {
      const add = byteSize(value) + id.length + 8;
      if (size + add > DOC_LIMIT && size) { parts.push([`${key}_${n++}`, { items }]); items = {}; size = 0; }
      items[id] = value; size += add;
    }
    parts.push([`${key}_${n++}`, { items }]);
    split[key] = n; main[key] = {};
  }
  if (Object.keys(split).length) main.split = split;
  return { main, parts };
}
let marksReady = false, marksDirty = false, marksSeq = 0, savedSplit = {};
async function receiveMarks(data) {
  const seq = ++marksSeq, base = "data/users/" + S.meId + "/marks";
  const full = data ? { ...data } : null;
  if (full && full.split) {
    for (const [key, count] of Object.entries(full.split)) {
      const items = { ...(full[key] || {}) };
      for (let i = 0; i < count; i++) {
        const part = await db.doc(`${base}_${key}_${i}`).get();
        if (!part.exists) throw new Error("missing part");
        Object.assign(items, part.data().items);
      }
      full[key] = items;
    }
  }
  if (seq !== marksSeq) return;   // a newer snapshot arrived while the parts were loading
  savedSplit = (data && data.split) || {};
  const loaded = normMarks(full);
  if (!marksReady && marksDirty) {
    // changes made before the first load are laid over what was stored, never instead of it
    for (const k of MARK_KEYS) Object.assign(loaded[k], MARKS[k]);
    MARKS = loaded; marksReady = true; marksDirty = false; saveMarks(); return;
  }
  MARKS = loaded; marksReady = true; rerenderScripture();
}
function saveMarks() {
  rerenderScripture();
  if (S.mode === "local") { store("bp.marks", MARKS); return; }
  if (!S.meId) return;
  if (!marksReady) { marksDirty = true; return; }
  const base = "data/users/" + S.meId + "/marks", { main, parts } = packMarks(clone(MARKS));
  for (const [name, body] of parts) writeDoc(`${base}_${name}`, body);
  const done = writeDoc(base, main);
  // extra documents that are no longer listed are removed, so erased data does not linger
  for (const [key, count] of Object.entries(savedSplit)) for (let i = (main.split && main.split[key]) || 0; i < count; i++) queueWrite(() => db.doc(`${base}_${key}_${i}`).delete());
  savedSplit = main.split || {};
  return done;
}
function normMarks(d) {
  const obj = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : {});
  const out = Object.fromEntries(MARK_KEYS.map(k => [k, { ...obj(d && d[k]) }]));
  // entries that carry text must be objects with a string in it
  for (const [k, field] of [["nt", "text"], ["cn", "text"], ["pj", "text"], ["gr", "text"], ["sn", "title"], ["ms", "text"]])
    for (const [id, v] of Object.entries(out[k])) if (!v || typeof v !== "object" || typeof v[field] !== "string") delete out[k][id];
  for (const [id, v] of Object.entries(out.hl)) if (!["y", "g", "b", "p"].includes(v)) delete out.hl[id];
  for (const [id, v] of Object.entries(out.sr)) if (!v || typeof v.due !== "string") delete out.sr[id];
  return out;
}
/* chapters this viewer has read (free reading or plan days), kept with the private marks */
const ck = (bi, ci) => bi + "_" + ci;
const isRead = (bi, ci) => !!MARKS.rd[ck(bi, ci)];
function setRead(list, value) {
  const now = new Date().toISOString(); let changed = false;
  for (const c of list) { const k = ck(c.bi, c.ci); if (value && !MARKS.rd[k]) { MARKS.rd[k] = now; changed = true; } else if (!value && MARKS.rd[k]) { delete MARKS.rd[k]; changed = true; } }
  if (changed) saveMarks();
}
function readCount(b) { let n = 0; for (let c = 0; c < nCh(b); c++) if (MARKS.rd[ck(b, c)]) n++; return n; }
function readTotal() { return Object.keys(MARKS.rd).filter(k => { const [b, c] = k.split("_").map(Number); return BIBLE.books[b] && c < nCh(b); }).length; }

async function connect() {
  try { if (window.backend) [db, user] = await Promise.all([window.backend.use("db"), window.backend.use("user")]); } catch { db = null; }
  const id = user ? await user.id() : null;
  if (!db || !id) return startLocal();
  S.mode = "shared"; S.meId = id;
  try { const c = await user.can("data.write"); if (c === false) S.canWrite = false; } catch {}
  try { S.isOwner = await user.isOwner(); } catch {}
  const got = { plans: false, legacy: false, members: false };
  const settle = (k) => { got[k] = true; if (got.plans && got.legacy && got.members) { clearTimeout(timer); S.stale = false; S.plansLoaded = true; } };
  // a self-hosted app without a connection shows its saved copy at once, marked as possibly old
  const saved = {};
  const offline = (k) => { saved[k] = true; if (window.__selfhost && saved.plans && saved.members && !S.plansLoaded) { S.stale = true; S.plansLoaded = true; } };
  const timer = setTimeout(() => { if (!S.plansLoaded) { S.stale = true; S.plansLoaded = true; scheduleRender(); } }, 10000);
  db.collection("plans").onSnapshot(snap => {
    const m = {}; for (const d of snap.docs) m[d.id] = d.data();
    S.rawPlans = m; if (!snap.metadata.fromCache) settle("plans"); else offline("plans"); scheduleRender();
  }, () => { S.stale = true; S.plansLoaded = true; scheduleRender(); });
  db.doc("plan/current").onSnapshot(snap => {
    S.legacyPlan = snap.exists ? snap.data() : null; if (!snap.metadata.fromCache) settle("legacy"); scheduleRender();
  }, () => { settle("legacy"); scheduleRender(); });
  db.collection("members").onSnapshot(snap => {
    const m = {}; for (const d of snap.docs) m[d.id] = d.data();
    S.members = m; if (!snap.metadata.fromCache) { S.gotMembers = true; settle("members"); } else offline("members"); refreshProfiles(); scheduleRender();
  }, () => { S.stale = true; scheduleRender(); });
  db.collection("notes").onSnapshot(snap => {
    const n = {}; for (const d of snap.docs) n[d.id] = d.data();
    S.notes = n; if (!snap.metadata.fromCache) S.gotNotes = true; refreshProfiles(); scheduleRender();
  }, () => {});
  db.doc("data/users/" + id + "/marks").onSnapshot(snap => {
    if (snap.metadata.hasPendingWrites) return;
    if (!snap.exists && snap.metadata.fromCache) return;
    receiveMarks(snap.exists ? snap.data() : null).catch(() => { marksReady = false; toast("私人筆記暫時載入不完整，先不會覆蓋雲端資料"); });
  }, () => {});
}
async function refreshProfiles() {
  if (!user) return;
  const ids = [...new Set([S.meId, ...Object.keys(S.members), ...Object.keys(S.notes)])].filter(Boolean);
  try { S.profiles = await user.profiles(ids); render(); } catch {}
}
function startLocal() {
  S.mode = "local"; S.meId = "me"; S.isOwner = true; S.plansLoaded = true;
  S.rawPlans = store("bp.plans") || {};
  S.legacyPlan = store("bp.plan");
  const me = store("bp.me"); if (me) S.members = { me };
  const notes = store("bp.notes"); if (notes) S.notes = { me: notes };
  MARKS = normMarks(store("bp.marks"));
  render();
}

/* ---------- daily thread (per plan, per day) ---------- */
function notesForDay(pid, d) {
  const out = [];
  for (const [author, doc] of Object.entries(S.notes)) {
    for (const [id, m] of Object.entries((doc && doc.msgs) || {})) {
      if (m && m.planId === pid && m.day === d && typeof m.text === "string") out.push({ id, author, ...m });
    }
  }
  return out.sort((a, b) => String(a.at).localeCompare(String(b.at)));
}
// notes/<uid> is one person's own social data:
//   msgs    {msgId: {planId, day, text, at, re?: {a, id}}}   their daily comments (re = the comment they replied to)
//   amen    {"author:msgId": iso}                            comments they said 阿們 to
//   prayers {prayerId: {planId, text, at, answered?}}        their prayer requests
//   prayed  {"author:prayerId": iso}                         requests they prayed for
const objOr = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
function writeNotes(author, patch) {
  if (S.mode === "shared" && !S.gotNotes) return notYet();
  const cur = S.notes[author] || {};
  const body = { msgs: objOr(cur.msgs), amen: objOr(cur.amen), prayers: objOr(cur.prayers), prayed: objOr(cur.prayed), cheers: objOr(cur.cheers), rsvp: objOr(cur.rsvp), ...patch };
  S.notes = { ...S.notes, [author]: body };
  render();
  if (S.mode === "local") { store("bp.notes", body); return; }
  const copy = clone(body);
  return writeDoc("notes/" + author, copy);
}
const myNotes = (field) => ({ ...objOr((S.notes[S.meId] || {})[field]) });
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function addNote(pid, d, text) {
  text = text.trim().slice(0, 500); if (!text) return;
  const dk = pid + ":" + d, msgs = myNotes("msgs"), re = S.replyTo[dk];
  msgs[newId()] = { planId: pid, day: d, text, at: new Date().toISOString(), ...(re ? { re: { a: re.a, id: re.id } } : {}) };
  S.drafts[dk] = ""; delete S.replyTo[dk];
  writeNotes(S.meId, { msgs });
}
function whoMarked(field, author, id) {
  const key = author + ":" + id, who = [];
  for (const [uid, doc] of Object.entries(S.notes)) if (doc && objOr(doc[field])[key]) who.push(uid);
  return who;
}
const amenOf = (author, id) => whoMarked("amen", author, id);
function toggleMark(field, author, id) {
  const m = myNotes(field), key = author + ":" + id;
  if (m[key]) delete m[key]; else m[key] = new Date().toISOString();
  writeNotes(S.meId, { [field]: m });
}
const toggleAmen = (author, id) => toggleMark("amen", author, id);
function deleteNote(author, id) {
  const msgs = { ...objOr((S.notes[author] || {}).msgs) }, gone = msgs[id];
  delete msgs[id]; S.confirmDel = null;
  writeNotes(author, { msgs });
  toast("已刪除留言", { label: "復原", run: () => { const back = { ...objOr((S.notes[author] || {}).msgs) }; back[id] = gone; writeNotes(author, { msgs: back }); toast("已復原"); } });
}
// 45: edit your own comment in place
S.editing = null;
function saveEdit(author, id, text) {
  text = text.trim().slice(0, 500); if (!text) return;
  const msgs = { ...objOr((S.notes[author] || {}).msgs) };
  if (!msgs[id]) return;
  msgs[id] = { ...msgs[id], text, edited: new Date().toISOString() };
  S.editing = null; writeNotes(author, { msgs }); toast("已更新留言");
}
function fmtTime(iso) {
  const d = new Date(iso); if (isNaN(d)) return "";
  const t = String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  return ymd(d) === S.today ? "今天 " + t : fmtMD(ymd(d)) + " " + t;
}
/* unread comments: anything by someone else newer than when you last looked at that plan */
const SEEN0 = objOr(store("bp.seen"));            // baseline at page load, used to mark "新" during this visit
function planMsgs(pid) {
  const out = [];
  for (const [author, doc] of Object.entries(S.notes)) for (const m of Object.values(objOr(doc && doc.msgs))) if (m && m.planId === pid && typeof m.at === "string") out.push({ author, at: m.at });
  return out;
}
function unreadCount(pid) { const seen = objOr(store("bp.seen"))[pid] || ""; return planMsgs(pid).filter(m => m.author !== S.meId && m.at > seen).length; }
function markSeen(pid) {
  const latest = planMsgs(pid).reduce((a, m) => (m.at > a ? m.at : a), "");
  const seen = objOr(store("bp.seen"));
  if (latest && seen[pid] !== latest && latest > (seen[pid] || "")) { seen[pid] = latest; store("bp.seen", seen); }
}
S.replyTo = {};
const SOAP = "經文：\n觀察：\n應用：\n禱告：";
function threadCard(p, d, opts = {}) {
  const list = notesForDay(p.id, d), dk = p.id + ":" + d, idp = (opts.bare ? "r-" : "") + p.id + "-" + d;
  const byId = new Map(list.map(m => [m.author + ":" + m.id, m]));
  const box = h("section", { class: (opts.bare || opts.flat ? "" : "card ") + "thread" },
    h("div", { class: "head" }, h("h3", { text: opts.title || `第 ${d + 1} 天的分享` }), h("span", { class: "muted small", text: list.length ? `${list.length} 則` : "" })));
  const msgs = h("div", { class: "msgs" });
  if (!list.length) msgs.append(h("p", { class: "empty", text: "還沒有人留言。讀完有什麼感動、問題或禱告，寫下來跟大家分享。" }));
  const baseline = SEEN0[p.id] || "";
  for (const m of list) {
    const mine = m.author === S.meId, canDel = (mine || S.isOwner) && S.canWrite, key = m.author + "/" + m.id;
    const isNew = !mine && baseline && m.at > baseline;
    const re = m.re && typeof m.re === "object" ? byId.get(m.re.a + ":" + m.re.id) : null;
    const who = amenOf(m.author, m.id), mineA = who.includes(S.meId), names = who.map(u => u === S.meId ? "你" : displayName(u)).join("、");
    msgs.append(h("div", { class: "msg" + (isNew ? " new" : "") }, avatar(m.author),
      h("div", { class: "grow" },
        h("div", { class: "who" }, h("b", { text: mine ? "你" : displayName(m.author) }), h("time", { text: fmtTime(m.at) }), isNew ? h("span", { class: "chip", text: "新" }) : null,
          mine && S.canWrite && S.editing !== key ? h("button", { class: "del", style: "margin-left:auto", onclick: () => { S.editing = key; rerenderAll(); }, text: "編輯" }) : null,
          canDel && S.confirmDel !== key && h("button", { class: "del", style: mine ? "margin-left:0" : null, onclick: () => { S.confirmDel = key; rerenderAll(); }, text: "刪除" })),
        re ? h("div", { class: "quote-re" }, h("b", { text: (re.author === S.meId ? "你" : displayName(re.author)) + "：" }), re.text.slice(0, 60) + (re.text.length > 60 ? "…" : "")) : null,
        S.editing === key ? (() => {
          const et = h("textarea", { class: "ta", id: "edit-" + idp, maxlength: "500", style: "min-height:70px;margin-top:4px" }); et.value = m.text;
          setTimeout(() => et.focus(), 30);
          return h("div", { class: "compose", style: "margin-top:4px" }, et, h("div", { class: "row", style: "justify-content:flex-end" },
            h("button", { class: "btn sm", onclick: () => { S.editing = null; rerenderAll(); }, text: "取消" }),
            h("button", { class: "btn primary sm", onclick: () => saveEdit(m.author, m.id, et.value), text: "儲存" })));
        })() : h("div", { class: "txt" }, m.text, m.edited ? h("span", { class: "muted", style: "font-size:.72rem;margin-left:6px", text: "（已編輯）" }) : null),
        h("div", { class: "amen-row" },
          h("button", { class: "amen" + (mineA ? " on" : ""), "aria-pressed": String(mineA), disabled: !S.canWrite || mine, title: names || null,
            "aria-label": `阿們${who.length ? "，" + names : ""}`, onclick: () => toggleAmen(m.author, m.id) }, "阿們", who.length ? h("b", { text: who.length }) : null),
          S.canWrite ? h("button", { class: "amen", onclick: () => { S.replyTo[dk] = { a: m.author, id: m.id }; rerenderAll(); setTimeout(() => { const t = $("compose-" + idp); if (t) t.focus(); }, 30); }, text: "回覆" }) : null,
          who.length ? h("span", { class: "muted small", style: "font-size:.76rem", text: names }) : null),
        S.confirmDel === key && h("div", { class: "row", style: "margin-top:6px" },
          h("button", { class: "btn danger sm", onclick: () => deleteNote(m.author, m.id), text: "確定刪除" }),
          h("button", { class: "btn sm", onclick: () => { S.confirmDel = null; rerenderAll(); }, text: "取消" })))));
  }
  box.append(msgs);
  if (S.canWrite) {
    const reTo = S.replyTo[dk] && byId.get(S.replyTo[dk].a + ":" + S.replyTo[dk].id);
    const ta = h("textarea", { class: "ta", id: "compose-" + idp, maxlength: "500", placeholder: reTo ? `回覆 ${reTo.author === S.meId ? "自己" : displayName(reTo.author)}…` : "寫下你的心得…", "aria-label": `第 ${d + 1} 天留言`, style: "min-height:76px" });
    ta.value = S.drafts[dk] || "";
    const count = h("span", { class: "muted small", text: ta.value.length ? `${ta.value.length} / 500` : "" });
    const send = h("button", { class: "btn primary", id: "send-" + idp, disabled: !ta.value.trim(), text: "送出" });
    ta.addEventListener("input", () => { S.drafts[dk] = ta.value; send.disabled = !ta.value.trim(); count.textContent = ta.value.length ? `${ta.value.length} / 500` : ""; });
    send.addEventListener("click", () => addNote(p.id, d, ta.value));
    box.append(h("div", { class: "compose" },
      reTo ? h("div", { class: "quote-re", style: "display:flex;justify-content:space-between;gap:8px;align-items:center" },
        h("span", {}, h("b", { text: "回覆 " + (reTo.author === S.meId ? "你" : displayName(reTo.author)) + "：" }), reTo.text.slice(0, 40) + (reTo.text.length > 40 ? "…" : "")),
        h("button", { class: "mini", "aria-label": "取消回覆", onclick: () => { delete S.replyTo[dk]; rerenderAll(); } }, svg(ICON.close))) : null,
      ta, h("div", { class: "row" }, h("span", { class: "row", style: "gap:6px;align-items:center" }, count,
        !ta.value.trim() ? h("button", { class: "amen", title: "Scripture・Observation・Application・Prayer", onclick: () => { S.drafts[dk] = SOAP; rerenderAll(); setTimeout(() => { const t = $("compose-" + idp); if (t) { t.focus(); t.setSelectionRange(4, 4); } }, 30); }, text: "用 SOAP 寫" }) : null), send)));
  }
  setTimeout(() => markSeen(p.id), 0);
  return box;
}

// the latest check-in or comment, as "2 小時前打卡"
function lastActive(id) {
  let last = "", what = "";
  const m = M(id);
  if (m) for (const pl of Object.values(m.plans)) for (const v of Object.values(objOr(pl.done))) if (typeof v === "string" && v > last && !isNaN(new Date(v))) { last = v; what = "打卡"; }
  for (const msg of Object.values(objOr((S.notes[id] || {}).msgs))) if (msg && typeof msg.at === "string" && msg.at > last) { last = msg.at; what = "留言"; }
  if (!last) return "";
  const mins = Math.max(0, Math.round((Date.now() - new Date(last)) / 60000));
  const ago = mins < 2 ? "剛剛" : mins < 60 ? `${mins} 分鐘前` : mins < 1440 ? `${Math.round(mins / 60)} 小時前` : `${Math.round(mins / 1440)} 天前`;
  return ago + what;
}
function openFriend(id) {
  const plans = sortedPlans().filter(p => isJoined(p.id, id));
  const recent = [];
  for (const m of Object.values(objOr((S.notes[id] || {}).msgs))) if (m && typeof m.text === "string") { const p = allPlans()[m.planId]; if (p) recent.push({ ...m, p }); }
  recent.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const prayers = Object.values(objOr((S.notes[id] || {}).prayers)).filter(x => x && !x.answered && allPlans()[x.planId]).length;
  openDialog(
    h("div", { style: "display:flex;align-items:center;gap:14px" }, avatar(id, 52), h("div", {}, h("h3", { text: displayName(id) + (id === S.meId ? "（你）" : "") }),
      h("div", { class: "muted small", text: `參加 ${plans.length} 個計劃` + (prayers ? `・${prayers} 項代禱中` : "") }))),
    ...plans.map(p => { const s = stats(p, id); return h("div", {}, h("div", { class: "toprow small" }, h("span", {}, h("i", { class: "tdot tone-" + p.tone }), p.name), h("span", { class: "muted", text: `${s.pct}%` + (s.streak ? `・連續 ${s.streak} 天` : "") })),
      h("div", { class: "bar", style: "margin-top:6px" }, h("i", { style: `width:${s.pct}%` }))); }),
    recent.length ? h("div", { class: "setrow" }, h("span", { text: "最近的分享" }),
      ...recent.slice(0, 5).map(m => h("div", { class: "quote-re", style: "font-size:.86rem;color:var(--ink-2);white-space:pre-wrap" }, h("b", { text: `${m.p.name}・第 ${m.day + 1} 天：` }), m.text.slice(0, 120)))) : null,
    h("div", { class: "row" }, h("button", { class: "btn primary", style: "flex:1", onclick: closeDialog, text: "關閉" })));
}
/* 44: what the group read this week (Monday to today) */
function weekSummary() {
  const now = new Date(parseYmd(S.today)), monday = addDays(S.today, -((now.getUTCDay() + 6) % 7));
  let chapters = 0, checks = 0; const people = new Set();
  for (const p of sortedPlans()) for (const id of membersOf(p.id)) for (const [k, iso] of Object.entries(doneOf(p.id, id))) {
    if (typeof iso !== "string" || +k >= p.days) continue;
    const day = ymd(new Date(iso)); if (day < monday || day > S.today) continue;
    checks++; people.add(id); chapters += dayFlat(p, +k).length;
  }
  return { chapters, checks, people: people.size, monday };
}
/* 51: my reading record — every chapter of the Bible, editable, with what I've never read */
function openRecord(filter) { clearSel(); SH.kind = "record"; SH.recFilter = filter || SH.recFilter || "all"; SH.recOpen = SH.recOpen || {}; renderSheet(true); }
function recordSheet(enter) {
  const total = readTotal(), ot = range(0, OT_END - 1).reduce((n, b) => n + readCount(b), 0), nt = total - ot;
  const never = range(0, 65).filter(b => readCount(b) === 0), partly = range(0, 65).filter(b => readCount(b) > 0 && readCount(b) < nCh(b));
  const body = h("div", { class: "wrap", style: "display:flex;flex-direction:column;gap:16px" });
  body.append(h("section", { class: "card", style: "gap:10px" },
    h("div", { class: "toprow" }, h("div", {}, h("div", { class: "eyebrow", text: "整本聖經" }), h("div", { style: "font-family:var(--font-latin);font-size:2.2rem;line-height:1.1;font-variant-numeric:lining-nums" }, String(total), h("span", { class: "muted", style: "font-size:1.1rem", text: " / 1189 章" }))),
      h("div", { style: "text-align:right", class: "muted small" }, h("div", { text: `舊約 ${ot} / 929` }), h("div", { text: `新約 ${nt} / 260` }))),
    h("div", { class: "bar" }, h("i", { style: `width:${(total / 11.89).toFixed(1)}%` })),
    h("div", { class: "muted small", text: never.length ? `還有 ${never.length} 卷從來沒讀過、${partly.length} 卷讀了一部分。` : partly.length ? `每卷都讀過了！還有 ${partly.length} 卷沒讀完。` : "整本聖經都讀過了！" }),
    (never.length || partly.length) && S.canWrite ? h("button", { class: "btn sm", id: "planFromUnread", style: "align-self:flex-start", onclick: () => planFromUnread(never, partly), text: never.length ? `用這 ${never.length} 卷沒讀過的書建立計劃` : "用還沒讀完的章節建立計劃" }) : null),
    heatMap());
  { const mon = S.today.slice(0, 7), n = Object.values(MARKS.rd).filter(v => typeof v === "string" && !isNaN(new Date(v)) && ymd(new Date(v)).startsWith(mon)).length;
    if (n) body.children[0].append(h("div", { class: "muted small", text: `這個月讀了 ${n} 章。` })); }
  const f = SH.recFilter;
  body.append(h("div", { class: "seg", role: "group", "aria-label": "篩選", style: "grid-template-columns:repeat(3,1fr)" },
    ...[["all", "全部"], ["partial", "還沒讀完"], ["never", "從沒讀過"]].map(([k, label]) => h("button", { "aria-pressed": String(f === k), onclick: () => { SH.recFilter = k; SH.keepScroll = false; renderSheet(); }, text: label }))));
  body.append(h("p", { class: "muted small", style: "margin:0", text: "點書名展開，再點章數就能標記「讀過 / 沒讀過」。這份紀錄只有你自己看得到，讀經計劃打卡時也會自動記上。" }));
  let shown = 0;
  for (const g of GROUPS) {
    const books = range(g.from, g.to).filter(b => f === "all" || (f === "never" ? readCount(b) === 0 : readCount(b) < nCh(b)));
    if (!books.length) continue;
    const sec = h("section", { style: "display:flex;flex-direction:column;gap:8px" }, h("div", { class: "gh", style: "margin:4px 0 0", text: (g.from < OT_END ? "舊約・" : "新約・") + g.name }));
    for (const b of books) {
      shown++;
      const rc = readCount(b), n = nCh(b), open = !!SH.recOpen[b];
      const row = h("div", { class: "rec" + (open ? " open" : "") },
        h("button", { class: "rec-h", "aria-expanded": String(open), onclick: () => { SH.recOpen[b] = !open; renderSheet(); } },
          h("span", { class: "nm", text: BIBLE.books[b].name }),
          h("span", { class: "bar", style: "flex:1;max-width:120px" }, h("i", { style: `width:${Math.round(rc / n * 100)}%` })),
          h("span", { class: "muted small", style: "min-width:4.2em;text-align:right;font-variant-numeric:tabular-nums", text: rc === n ? "讀完 ✓" : `${rc} / ${n}` })));
      if (open) {
        const grid = h("div", { class: "cgrid rec-grid" });
        for (let c = 0; c < n; c++) {
          const on = isRead(b, c);
          grid.append(h("button", { class: on ? "rd" : "", "aria-pressed": String(on), "aria-label": `${BIBLE.books[b].name} 第 ${c + 1} ${unitOf(b)}${on ? "，讀過" : "，沒讀過"}`, onclick: () => setRead([{ bi: b, ci: c }], !on), text: c + 1 }));
        }
        row.append(grid, h("div", { class: "row", style: "gap:6px" },
          rc < n ? h("button", { class: "btn sm", onclick: () => setRead(range(0, n - 1).map(c => ({ bi: b, ci: c })), true), text: "整卷標記讀過" }) : null,
          rc ? h("button", { class: "btn ghost sm", onclick: () => { SH.recConfirm = b; renderSheet(); }, text: "清除這卷" }) : null,
          h("button", { class: "btn ghost sm", onclick: () => goTo(b, Math.max(0, range(0, n - 1).find(c => !isRead(b, c)) ?? 0)), text: rc < n ? "去讀還沒讀的 →" : "打開 →" })));
        if (SH.recConfirm === b) row.append(h("div", { class: "confirm" }, h("div", { text: `把「${BIBLE.books[b].name}」的閱讀紀錄全部清除？` }),
          h("div", { class: "row" }, h("button", { class: "btn danger sm", onclick: () => { SH.recConfirm = null; setRead(range(0, n - 1).map(c => ({ bi: b, ci: c })), false); }, text: "清除" }),
            h("button", { class: "btn sm", onclick: () => { SH.recConfirm = null; renderSheet(); }, text: "取消" }))));
      }
      sec.append(row);
    }
    body.append(sec);
  }
  if (!shown) body.append(h("p", { class: "hint", text: f === "never" ? "沒有從沒讀過的書卷了！" : "全部讀完了！" }));
  return sheetShell("我的閱讀紀錄", h("div", { class: "body" }, body), { enter });
}

// 62: at the current pace, when will I finish?
function paceForecast(p) {
  const s = stats(p), st = s.st, from = fromOf(p.id), elapsed = (st.phase === "read" ? st.t + 1 : st.past) - from;
  if (s.count >= s.goal || elapsed < 5 || s.count < 2) return "";
  const rate = s.count / elapsed;                       // reading days covered per scheduled day
  if (rate >= 0.97) return "照目前的速度，會準時讀完。";
  const daysLeft = Math.ceil((s.goal - s.count) / rate), perWeek = Math.max(1, p.readDays.length);
  const est = addDays(S.today, Math.ceil(daysLeft * 7 / perWeek));
  return `照目前的速度，預計 ${fmtFull(est)} 讀完（每天多讀一點就能追上）。`;
}
// 61: every comment of a plan, newest day first
function commentsSheet(enter) {
  const p = allPlans()[SH.cPlan]; if (!p) return sheetShell("全部留言", h("div", { class: "body" }), { enter });
  const byDay = new Map();
  for (const [author, doc] of Object.entries(S.notes)) for (const [id, m] of Object.entries(objOr(doc && doc.msgs)))
    if (m && m.planId === p.id && typeof m.text === "string") { if (!byDay.has(m.day)) byDay.set(m.day, []); byDay.get(m.day).push({ id, author, ...m }); }
  const body = h("div", { class: "wrap", style: "display:flex;flex-direction:column;gap:18px" });
  if (!byDay.size) body.append(h("p", { class: "hint", text: "還沒有留言。" }));
  for (const d of [...byDay.keys()].sort((a, b) => b - a)) {
    const list = byDay.get(d).sort((a, b) => String(a.at).localeCompare(String(b.at)));
    const date = planDates(p)[d];
    body.append(h("section", { style: "display:flex;flex-direction:column;gap:10px" },
      h("button", { class: "threadbtn", style: "padding:0", onclick: () => { closeSheet(); openReader(p.id, d, Math.max(0, dayFlat(p, d).length - 1)); setTimeout(() => { const t = $("readerThread"); if (t) t.scrollIntoView({ block: "start" }); }, 120); } },
        h("span", {}, h("b", { style: "font-weight:500;color:var(--ink)", text: `第 ${d + 1} 天` }), h("span", { class: "muted", text: `・${date ? fmtMDW(date) : ""}・${refLabel(dayFlat(p, d))}` })), h("span", { text: "›" })),
      ...list.map(m => h("div", { class: "msg" }, avatar(m.author, 28), h("div", { class: "grow" },
        h("div", { class: "who" }, h("b", { text: m.author === S.meId ? "你" : displayName(m.author) }), h("time", { text: fmtTime(m.at) })),
        h("div", { class: "txt", text: m.text }))))));
  }
  return sheetShell(`全部留言・${p.name}`, h("div", { class: "body" }, body), { enter });
}
// 63: chapters marked read per day over the last 26 weeks
function heatMap() {
  const per = {};
  for (const iso of Object.values(MARKS.rd)) { if (typeof iso !== "string") continue; const d = new Date(iso); if (isNaN(d)) continue; const k = ymd(d); per[k] = (per[k] || 0) + 1; }
  const weeks = 26, todayW = (new Date(parseYmd(S.today)).getUTCDay() + 6) % 7, start = addDays(S.today, -(weeks - 1) * 7 - todayW);
  const grid = h("div", { class: "heat", role: "img" });
  let days = 0, chapters = 0, max = 1;
  for (const v of Object.values(per)) max = Math.max(max, v);
  for (let i = 0; i < weeks * 7; i++) {
    const d = addDays(start, i);
    if (d > S.today) { grid.append(h("i", { class: "future" })); continue; }
    const n = per[d] || 0; if (n) { days++; chapters += n; }
    const lv = n === 0 ? 0 : n >= max * .75 ? 4 : n >= max * .5 ? 3 : n >= max * .25 ? 2 : 1;
    grid.append(h("i", { class: "l" + lv, title: `${fmtMD(d)}：${n} 章` }));
  }
  grid.setAttribute("aria-label", `最近半年有 ${days} 天讀經，共 ${chapters} 章`);
  return h("section", { class: "card", style: "gap:10px" },
    h("div", { class: "toprow" }, h("div", { class: "eyebrow", text: "最近半年" }), h("div", { class: "muted small", text: `${days} 天・${chapters} 章` + (readingStreak() ? `・連續 ${readingStreak()} 天` : "") })),
    h("div", { style: "overflow-x:auto" }, grid),
    h("div", { class: "muted small", style: "display:flex;align-items:center;gap:4px;justify-content:flex-end" }, "少", ...[0, 1, 2, 3, 4].map(l => h("i", { class: "heat-key l" + l })), "多"));
}
// 65: share a plan as a code; import a code into the designer
function planCode(p) {
  const data = { v: 1, name: p.name, desc: p.desc || "", tone: p.tone, balance: p.balance, skip: p.skip || [], days: p.days, readDays: p.readDays, tracks: p.tracks, overrides: p.overrides || {} };
  return "同讀聖經計劃:" + btoa(unescape(encodeURIComponent(JSON.stringify(data))));
}
function sharePlanCode(p) {
  const t = planCode(p);
  try { navigator.clipboard.writeText(t).then(() => toast("已複製計劃代碼，貼給朋友就能匯入"), () => showCopyDialog(t)); } catch { showCopyDialog(t); }
}
function importPlanCode() {
  const ta = h("textarea", { class: "ta", id: "codeIn", placeholder: "貼上「同讀聖經計劃:」開頭的代碼", style: "min-height:110px;font-size:.8rem" });
  const err = h("p", { class: "muted small", style: "margin:0;color:var(--warn)" });
  openDialog(h("h3", { text: "匯入計劃代碼" }), h("p", { class: "muted small", style: "margin:0", text: "朋友在他的計劃頁按「分享計劃代碼」，把代碼貼到這裡，就能用同樣的內容建立新計劃。" }), ta, err,
    h("div", { class: "row" }, h("button", { class: "btn primary", style: "flex:1", onclick: () => {
      try {
        const raw = ta.value.trim().replace(/^同讀聖經計劃:/, "");
        const d = JSON.parse(decodeURIComponent(escape(atob(raw))));
        const p = normPlan({ ...d, id: "import", startDate: S.today });
        if (!p || !planTracks(p).some(t => t.list.length)) throw new Error("empty");
        closeDialog(); openDesigner({ ...p, name: p.name }, { copy: true }); DZ.name = p.name; renderSheet();
      } catch { err.textContent = "這段代碼看不懂，請確認有完整複製。"; }
    }, text: "匯入" }), h("button", { class: "btn", onclick: closeDialog, text: "取消" })));
  setTimeout(() => ta.focus(), 50);
}
function chapterNoteCard(bi, ci) {
  const k = ck(bi, ci), cur = MARKS.cn && MARKS.cn[k];
  const edit = () => {
    const ta = h("textarea", { class: "ta", id: "chapNote", maxlength: "3000", placeholder: "這一章給你的感動、問題、想記住的事…", style: "min-height:160px" });
    ta.value = cur ? cur.text : "";
    const save = () => { const t = ta.value.trim(); if (t) MARKS.cn[k] = { text: t.slice(0, 3000), at: new Date().toISOString() }; else delete MARKS.cn[k]; closeDialog(); saveMarks(); toast(t ? "本章筆記已儲存" : "本章筆記已刪除"); };
    openDialog(h("h3", { text: `本${unitOf(bi)}筆記・${BIBLE.books[bi].name} ${ci + 1}` }), ta, h("p", { class: "muted small", style: "margin:0", text: "只有你自己看得到。" }),
      h("div", { class: "row" }, h("button", { class: "btn primary", id: "saveChapNote", onclick: save, text: "儲存" }), h("button", { class: "btn", onclick: closeDialog, text: "取消" })));
    setTimeout(() => ta.focus(), 50);
  };
  if (!cur) return h("button", { class: "dashed", id: "chapNoteBtn", style: "margin-top:14px", onclick: edit, text: `＋ 寫本${unitOf(bi)}筆記` });
  return h("section", { class: "card", style: "margin-top:16px;gap:6px" },
    h("div", { class: "toprow" }, h("div", { class: "eyebrow", text: `本${unitOf(bi)}筆記` }), h("button", { class: "btn ghost sm", onclick: edit, text: "編輯" })),
    h("div", { style: "white-space:pre-wrap;line-height:1.8;color:var(--ink-2)", text: cur.text }));
}
function planFromUnread(never, partly) {
  const items = never.length ? never.map(fullItem) : [];
  if (!never.length) for (const b of partly) { const first = range(0, nCh(b) - 1).find(c => !isRead(b, c)); if (first != null) items.push({ b, from: first + 1, to: nCh(b) }); }
  const chapters = items.reduce((n, it) => n + it.to - it.from + 1, 0);
  closeSheet();
  openDesigner();
  Object.assign(DZ, { name: never.length ? "讀完還沒讀過的書卷" : "把沒讀完的讀完", tpl: null, days: Math.max(7, Math.ceil(chapters / 3)), balance: "time", tracks: [{ name: "未讀", items }], overrides: {} });
  renderSheet();
}
// 69: days in a row with at least one chapter read
function readingStreak() {
  const days = new Set(Object.values(MARKS.rd).filter(v => typeof v === "string").map(v => { const d = new Date(v); return isNaN(d) ? "" : ymd(d); }));
  let d = days.has(S.today) ? S.today : addDays(S.today, -1), n = 0;
  while (days.has(d)) { n++; d = addDays(d, -1); }
  return n;
}
/* invite message and help page */
function inviteText() {
  const plans = sortedPlans().filter(p => isJoined(p.id)).map(p => "「" + p.name + "」").join("、");
  if (window.__selfhost) return ["邀請你一起用「同讀聖經」讀經" + (plans ? "：" + plans : "") + "！", "", "1. 打開 " + location.origin + location.pathname, "2. 輸入我另外傳給你的邀請碼和你的名字。", "3. 到「計劃」按「加入」，每天在「今天」讀經打卡。"].join("\n");
  return [
    "邀請你一起用「同讀聖經」讀經" + (plans ? "：" + plans : "") + "！",
    "",
    "1. 打開我傳給你的網址。",
    "2. 到「計劃」選一個計劃，按「加入」。",
    "3. 每天在「今天」讀經，讀完按「標記完成」，也可以在下面留下心得、為彼此說阿們。",
    "4. 手機可以「加到主畫面」，用起來就像一個 app。",
  ].join(String.fromCharCode(10));
}
const HELP = [
  ["今天", "打開就是今天要讀的章節。按「開始讀經」一章一章讀，讀完按「完成」就打卡了。下面可以留言分享心得，對朋友的留言說「阿們」或回覆。"],
  ["聖經", "自由讀 66 卷。點上方書名換書卷和章，左右滑動換章；放大鏡可以搜尋出處（例如 約3:16）或關鍵字，英文會搜 KJV。"],
  ["點經文", "點一節（可以連點好幾節）會出現工具列：畫重點、書籤、私人筆記、複製，或做成「圖卡」長按儲存分享。"],
  ["閱讀設定", "右上角「Aa」：日間 / 夜間、字體、字體大小、行距、逐節換行、顯示節數，還有中文 / 中英對照 / English。"],
  ["靈修工具", "「今天」最下面：主題經文、聖經人物、四福音對照、全本地圖、背經（間隔複習與默寫）、只有自己看得到的禱告簿與感恩日記、年度回顧。"],
  ["小組", "計劃頁的「小組」：聚會模式（本週經文、討論問題、分享、代禱，可複製摘要）、公告與聚會時間、全組順延、最近 14 天打卡表。朋友頁看最近動態，也能為朋友加油。"],
  ["閱讀紀錄", "在聖經分頁的書卷選單點「閱讀紀錄」：可以自己標記哪些章讀過、哪些沒讀過，也能篩選「從沒讀過」的書卷。讀經計劃打卡時會自動記上。"],
  ["計劃", "可以同時有好幾個計劃。「設計新計劃」能從範本開始，設定天數或結束日期、哪幾天讀、分幾條讀經線、只讀部分章節，也能逐天手動調整。計劃頁有月曆和代禱事項。"],
  ["朋友", "看大家的進度、改你的顯示名字、複製邀請訊息。"],
  ["電腦快捷鍵", "← → 換章（讀經畫面裡換章節）、/ 搜尋、g 選書卷、t 今天、r 聖經、? 說明、Esc 關閉。選了經文後：1–4 畫重點、0 清除、b 書籤、n 筆記、c 複製。"],
  ["小技巧", "長按一節就能複製。留言和筆記裡寫「約3:16」會變成可以點的連結。搜尋也認得 John 3:16。"],
  ["加到主畫面", "iPhone：Safari 分享按鈕 →「加入主畫面」。Android：Chrome 選單 →「加到主畫面」。"],
];
function openHelp() { clearSel(); SH.kind = "help"; renderSheet(true); }
function helpSheet(enter) {
  const body = h("div", { class: "wrap", style: "display:flex;flex-direction:column;gap:22px" });
  for (const [t, d] of HELP) body.append(h("section", { style: "display:flex;flex-direction:column;gap:6px" }, h("h3", { text: t }), h("p", { style: "margin:0;line-height:1.85;color:var(--ink-2)", text: d })));
  body.append(h("p", { class: "source", text: "經文：和合本（1919）、King James Version，皆為公有領域。" }));
  return sheetShell("使用說明", h("div", { class: "body" }, body), { enter });
}

/* prayer requests per plan (代禱事項) */
function prayersOf(pid) {
  const out = [];
  for (const [author, doc] of Object.entries(S.notes)) for (const [id, pr] of Object.entries(objOr(doc && doc.prayers)))
    if (pr && pr.planId === pid && typeof pr.text === "string") out.push({ id, author, ...pr });
  return out.sort((a, b) => (!!a.answered - !!b.answered) || String(b.at).localeCompare(String(a.at)));
}
function addPrayer(pid, text) {
  text = text.trim().slice(0, 300); if (!text) return;
  const prayers = myNotes("prayers"); prayers[newId()] = { planId: pid, text, at: new Date().toISOString() };
  S.drafts["pr:" + pid] = ""; writeNotes(S.meId, { prayers }); toast("已加入代禱事項");
}
function updatePrayer(author, id, change) {
  const prayers = { ...objOr((S.notes[author] || {}).prayers) };
  if (change === null) delete prayers[id]; else prayers[id] = { ...prayers[id], ...change };
  writeNotes(author, { prayers });
}
function prayerCard(p) {
  const list = prayersOf(p.id), box = h("section", { class: "card thread" },
    h("div", { class: "head" }, h("h3", { text: "代禱事項" }), h("span", { class: "muted small", text: list.length ? `${list.filter(x => !x.answered).length} 項代禱中` : "" })));
  const items = h("div", { class: "msgs" });
  if (!list.length) items.append(h("p", { class: "empty", text: "把需要禱告的事寫在這裡，一起讀經的朋友會為你禱告。" }));
  for (const pr of list) {
    const mine = pr.author === S.meId, who = whoMarked("prayed", pr.author, pr.id), me = who.includes(S.meId);
    items.append(h("div", { class: "msg" + (pr.answered ? " answered" : "") }, avatar(pr.author),
      h("div", { class: "grow" },
        h("div", { class: "who" }, h("b", { text: mine ? "你" : displayName(pr.author) }), h("time", { text: fmtTime(pr.at) }), pr.answered ? h("span", { class: "chip", text: "已蒙應允" }) : null),
        h("div", { class: "txt", text: pr.text }),
        h("div", { class: "amen-row" },
          h("button", { class: "amen" + (me ? " on" : ""), "aria-pressed": String(me), disabled: !S.canWrite, onclick: () => toggleMark("prayed", pr.author, pr.id) }, me ? "已為此禱告" : "為此禱告", who.length ? h("b", { text: who.length }) : null),
          mine && S.canWrite ? h("button", { class: "amen", onclick: () => updatePrayer(pr.author, pr.id, { answered: !pr.answered }), text: pr.answered ? "改回代禱中" : "標記已蒙應允" }) : null,
          (mine || S.isOwner) && S.canWrite ? h("button", { class: "amen", onclick: () => { const gone = { ...objOr((S.notes[pr.author] || {}).prayers)[pr.id] }; updatePrayer(pr.author, pr.id, null); toast("已刪除代禱事項", { label: "復原", run: () => updatePrayer(pr.author, pr.id, gone) }); }, text: "刪除" }) : null))));
  }
  box.append(items);
  if (S.canWrite && (isJoined(p.id) || S.mode === "local")) {
    const ta = h("textarea", { class: "ta", id: "pr-" + p.id, maxlength: "300", placeholder: "寫下代禱事項…", style: "min-height:64px" });
    ta.value = S.drafts["pr:" + p.id] || "";
    const add = h("button", { class: "btn", disabled: !ta.value.trim(), onclick: () => addPrayer(p.id, ta.value), text: "加入代禱" });
    ta.addEventListener("input", () => { S.drafts["pr:" + p.id] = ta.value; add.disabled = !ta.value.trim(); });
    box.append(h("div", { class: "compose" }, ta, h("div", { class: "row", style: "justify-content:flex-end" }, add)));
  }
  return box;
}

/* ---------- scripture: verses, English, selection, highlights, bookmarks, notes ---------- */
/* reading preferences (this device only) */
const RP_DEFAULT = { face: "song", lh: "std", nums: true, layout: "flow" };
S.rp = { ...RP_DEFAULT, ...(store("bp.rp") || {}) };
S.lang = ["zh", "bi", "en"].includes(store("bp.lang")) ? store("bp.lang") : (store("bp.en") ? "bi" : "zh");
S.en = S.lang !== "zh";
function setRP(patch) { S.rp = { ...S.rp, ...patch }; store("bp.rp", S.rp); rerenderScripture(); }
const langMode = () => (S.en && KJV ? S.lang : "zh");
/* 繁體 / 简体: the Bible text, book names and introductions are converted in memory with a character map (simp.json) */
S.script = store("bp.script") === "simp" ? "simp" : "trad";
let BIBLE_T = null, INTRO_T = null, SIMP = null;
const toSimp = (t) => (SIMP ? t.replace(/[㐀-鿿]/g, c => SIMP[c] || c) : t);
const zh = (t) => (S.script === "simp" ? toSimp(t) : t);
async function applyScript() {
  if (!BIBLE_T) return;
  if (S.script === "simp") {
    if (!SIMP) { try { const r = await fetch("simp.json"); if (!r.ok) throw 0; SIMP = await r.json(); } catch { S.script = "trad"; store("bp.script", "trad"); toast("简体字表載入失敗"); return; } }
    BIBLE = { ...BIBLE_T, books: BIBLE_T.books.map(b => ({ ...b, name: toSimp(b.name), abbr: toSimp(b.abbr), chapters: b.chapters.map(ch => ch.map(([n, t]) => [n, toSimp(t)])) })) };
    INTRO.splice(0, INTRO.length, ...INTRO_T.map(toSimp));
  } else { BIBLE = BIBLE_T; INTRO.splice(0, INTRO.length, ...INTRO_T); }
  memo.clear(); plansCache = { raw: null, legacy: null, out: null }; planCache = new WeakMap();
  rerenderScripture();
}
function setScript(k) { S.script = k; store("bp.script", k); applyScript(); }
function chapterEl(bi, ci) {
  const mode = langMode(), lines = mode !== "zh" || S.rp.layout === "lines";
  const wrap = h("div", { class: `scripture face-${S.rp.face} lh-${S.rp.lh}` + (mode === "bi" ? " bi" : "") + (lines ? " lines" : "") + (S.rp.nums ? "" : " nonum") + (mode === "en" ? " en-only" : ""), lang: mode === "en" ? "en" : null });
  BIBLE.books[bi].chapters[ci].forEach(([n, t], vi) => {
    const k = mk(bi, ci, vi), hl = MARKS.hl[k], note = MARKS.nt[k];
    const selected = SEL.bi === bi && SEL.ci === ci && SEL.set.has(vi);
    let en = null;
    if (mode !== "zh") {
      const vs = kjvFor(bi, ci, n);
      if (vs && vs.length) en = h("span", { class: "en" + (mode === "en" ? " main" : ""), lang: "en" }, ...vs.flatMap(([v, txt], i) => [vs.length > 1 && mode !== "en" ? h("sup", { text: v }) : null, txt, i < vs.length - 1 ? " " : null]));
    }
    const label = mode === "en" && en ? String(n) : n;
    const zhPart = [h("sup", { text: label }), MARKS.bm[k] ? h("span", { class: "bmk", title: "書籤" }) : null, mode === "en" && en ? null : withNotes(t),
      mode === "en" ? en : null,
      note ? h("button", { class: "nic", "aria-label": "看筆記", onclick: (e) => { e.stopPropagation(); openNote(bi, ci, [vi]); }, text: "✎" }) : null];
    wrap.append(h("span", { class: "v" + (hl ? " hl-" + hl : "") + (selected ? " sel" : ""), "data-k": k, "data-vi": vi, onclick: () => toggleSel(bi, ci, vi) },
      ...(mode === "bi" ? [h("span", { class: "zhc" }, ...zhPart), en] : zhPart.filter(Boolean))));
    if (!lines) wrap.append(" ");
  });
  return wrap;
}
// psalm headings and translators' notes such as （或作：…） in smaller, quieter type
function withNotes(t) {
  if (!t.includes("（")) return t;
  const frag = document.createDocumentFragment();
  for (const part of t.split(/(（[^）]*）)/)) if (part) frag.append(part.startsWith("（") ? h("span", { class: "tn", text: part }) : part);
  return frag;
}
function chapHead(bi, ci) {
  return h("h2", { class: "chap-h" }, h("span", { class: "num", text: ci + 1 }),
    h("span", { class: "bk" }, h("small", { text: (bi < OT_END ? "舊約" : "新約") + "・第 " + (ci + 1) + " " + unitOf(bi) + ({ bi: "・中英對照", en: "・KJV" }[langMode()] || "") }), h("b", { text: BIBLE.books[bi].name })));
}
function ringSvg(pct) {
  const r = 28, c = 2 * Math.PI * r;
  return svg(`<circle cx="32" cy="32" r="${r}" style="stroke:var(--line)" stroke-width="2.5"/><circle cx="32" cy="32" r="${r}" stroke="currentColor" stroke-width="2.5" stroke-linecap="${pct > 0 ? "round" : "butt"}" stroke-dasharray="${(c * pct / 100).toFixed(1)} ${c.toFixed(1)}"/>`, "0 0 64 64");
}

/* ---------- appearance: day / night / follow the system ---------- */
const hostTheme = { value: document.documentElement.getAttribute("data-theme") };
let applyingTheme = false;
function applyTheme() {
  const hr = new Date().getHours(), night = hr >= 19 || hr < 6;
  const root = document.documentElement, want = S.theme === "auto" ? hostTheme.value : S.theme === "sepia" ? "light" : S.theme === "time" ? (night ? "dark" : "light") : S.theme;
  applyingTheme = true;
  root.classList.toggle("sepia", S.theme === "sepia");
  if (want) { if (root.getAttribute("data-theme") !== want) root.setAttribute("data-theme", want); }
  else if (root.hasAttribute("data-theme")) root.removeAttribute("data-theme");
  applyingTheme = false;
}
// A page that embeds the app may set data-theme itself; remember its choice for "auto" and keep the viewer's explicit choice in this app.
new MutationObserver(() => {
  if (applyingTheme) return;
  hostTheme.value = document.documentElement.getAttribute("data-theme");
  if (S.theme !== "auto") applyTheme();
}).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
function setTheme(t) { S.theme = t; store("bp.theme", t); applyTheme(); if (t === "time") toast("晚上 7 點到早上 6 點自動用夜間模式"); }
setInterval(() => { if (S.theme === "time") applyTheme(); }, 5 * 60 * 1000);
const THEME_ICON = {
  time: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
  sepia: '<path d="M4 6.5C4 5.7 4.7 5 5.5 5H11v14H5.5c-.8 0-1.5-.7-1.5-1.5z"/><path d="M20 6.5c0-.8-.7-1.5-1.5-1.5H13v14h5.5c.8 0 1.5-.7 1.5-1.5z"/>',
  light: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  dark: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
  auto: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" stroke="none"/>',
};
function openDisplay() {
  const fs = () => (store("bp.fs") || 1.12);
  const sizeOut = h("output", { text: "" });
  const showSize = () => { sizeOut.textContent = Math.round(fs() / 1.12 * 100) + "%"; };
  showSize();
  const themeSeg = h("div", { class: "seg", role: "group", "aria-label": "外觀" },
    ...[["auto", "系統"], ["light", "日間"], ["sepia", "護眼"], ["dark", "夜間"], ["time", "定時"]].map(([k, label]) =>
      h("button", { "aria-pressed": String(S.theme === k), onclick: (e) => { setTheme(k); for (const b of themeSeg.children) b.setAttribute("aria-pressed", String(b === e.currentTarget)); render(); }, text: label })));
  const seg = (label, options, cur, onPick) => {
    const g = h("div", { class: "seg", role: "group", "aria-label": label, style: `grid-template-columns:repeat(${options.length},1fr)` },
      ...options.map(([k, text]) => h("button", { "aria-pressed": String(cur() === k), onclick: (e) => { onPick(k); for (const b of g.children) b.setAttribute("aria-pressed", String(b === e.currentTarget)); }, text })));
    return h("div", { class: "setrow" }, h("span", { text: label }), g);
  };
  const numSw = h("button", { class: "switch", role: "switch", "aria-checked": String(S.rp.nums), onclick: () => { setRP({ nums: !S.rp.nums }); numSw.setAttribute("aria-checked", String(S.rp.nums)); } },
    h("span", { text: "顯示節數" }), h("i"));
  openDialog(
    h("h3", { text: "閱讀設定" }),
    h("div", { class: "setrow" }, h("span", { text: "外觀" }), themeSeg),
    seg("語言", [["zh", "中文"], ["bi", "中英對照"], ["en", "English"]], () => S.lang, (k) => setLang(k)),
    seg("經文用字", [["trad", "繁體"], ["simp", "简体"]], () => S.script, (k) => setScript(k)),
    h("div", { class: "setrow" }, h("span", { text: "經文字體大小" }),
      h("div", { class: "sizer" },
        h("button", { "aria-label": "字小一點", onclick: () => { fontStep(-.08); showSize(); }, text: "A" }),
        sizeOut,
        h("button", { "aria-label": "字大一點", style: "font-size:1.5rem", onclick: () => { fontStep(.08); showSize(); }, text: "A" }))),
    seg("字體", [["song", "宋體"], ["kai", "楷體"], ["hei", "黑體"]], () => S.rp.face, (k) => setRP({ face: k })),
    seg("行距", [["tight", "緊"], ["std", "標準"], ["wide", "寬"]], () => S.rp.lh, (k) => setRP({ lh: k })),
    seg("版面", [["flow", "段落"], ["lines", "逐節換行"]], () => S.rp.layout, (k) => setRP({ layout: k })),
    seg("介面文字", [["1", "標準"], ["1.1", "大"], ["1.22", "特大"]], () => String(store("bp.ui") || "1"), (k) => { store("bp.ui", k); applyUiScale(); }),
    seg("月曆每週從", [["mon", "星期一"], ["sun", "星期日"]], () => store("bp.weekStart") === "sun" ? "sun" : "mon", (k) => { store("bp.weekStart", k); render(); }),
    numSw,
    ...EXT.display.map(f => f(seg)),
    h("div", { class: "setrow" }, h("span", { text: "我的資料" }),
      h("div", { class: "row", style: "gap:8px" },
        h("button", { class: "btn sm", id: "exportNotes", onclick: exportNotes, text: "匯出筆記與重點" }),
        h("button", { class: "btn sm", id: "backupBtn", onclick: backupData, text: "備份" }),
        h("button", { class: "btn sm", id: "restoreBtn", onclick: restoreData, text: "從備份還原" }),
        h("button", { class: "btn ghost sm", id: "resetPrefs", onclick: resetPrefs, text: "重設閱讀設定" }))),
    h("div", { class: "row" }, h("button", { class: "btn primary", style: "flex:1", onclick: closeDialog, text: "完成" })));
}

/* ---------- keep & export: files, calendar, read aloud ---------- */
let downloadsCap = null, ttsCap = null, ttsState = "idle";
async function initExtras() {
  try { if (window.backend) downloadsCap = await window.backend.use("downloads"); } catch {}
}
// Save a file when the viewer's app allows it; otherwise show the text to copy.
async function offerFile(filename, text, label) {
  if (downloadsCap) {
    try { await downloadsCap.save({ filename, data: text }); toast("已儲存 " + filename); return; }
    catch (e) { if (e && e.code === "declined") return; if (e && e.code === "rate_limited") { toast("請稍後再試"); return; } }
  }
  const ta = h("textarea", { class: "ta", readonly: true, style: "min-height:200px;font-size:.82rem" }); ta.value = text;
  openDialog(h("h3", { text: label }), h("p", { class: "muted small", style: "margin:0", text: "這裡沒辦法直接存檔，已幫你選好文字，長按就能複製，貼到備忘錄或寄給自己。" }), ta,
    h("div", { class: "row" }, h("button", { class: "btn primary", style: "flex:1", onclick: closeDialog, text: "完成" })));
  setTimeout(() => { ta.focus(); ta.select(); }, 50);
}
function resetPrefs() {
  const keys = ["bp.rp", "bp.lang", "bp.en", "bp.lastEn", "bp.theme", "bp.fs", "bp.ui", "bp.script", "bp.weekStart", "bp.hlNames", "bp.cardStyle", "bp.friendSort", "bp.searches", "bp.recent", "bp.speed", "bp.focus", "bp.parallel", "bp.autoSpeed", "bp.goal", "bp.hideCards", "bp.accent", "bp.bold", "bp.margin", "bp.fav", "bp.planPrefs", "bp.todayTools", "bp.folded", "bp.toolRecent", "bp.afterOpen", "bp.dim", "bp.copyFmt", "bp.votdSrc", "bp.cardTall", "bp.cardKai", "bp.rate", "bp.continuous", "bp.awake", "bp.easy", "bp.easyBefore", "bp.deviceVoice", "bp.keepAsk", "bp.hints", "bp.newestFirst", "bp.memberSort", "bp.partner", "bp.contrast", "bp.verseTab"];
  openDialog(h("h3", { text: "重設閱讀設定？" }), h("p", { class: "muted", style: "margin:0", text: "外觀、字體、語言、最近搜尋等這台裝置上的設定會回到預設。你的重點、筆記、讀經紀錄和計劃都不會受影響。" }),
    h("div", { class: "row" }, h("button", { class: "btn danger", onclick: () => { for (const k of keys) { try { localStorage.removeItem(k); } catch {} } location.reload(); }, text: "重設" }), h("button", { class: "btn", onclick: closeDialog, text: "取消" })));
}
function exportNotes() {
  const keys = new Set([...Object.keys(MARKS.hl), ...Object.keys(MARKS.bm), ...Object.keys(MARKS.nt)]);
  const items = [...keys].map(unmk).filter(([b, c, v]) => BIBLE.books[b] && BIBLE.books[b].chapters[c] && BIBLE.books[b].chapters[c][v])
    .sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2]);
  const cnKeys = Object.keys(MARKS.cn || {}).map(k => k.split("_").map(Number)).filter(([b, c]) => BIBLE.books[b] && c < nCh(b)).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  if (!items.length && !cnKeys.length) { toast("還沒有重點、書籤或筆記"); return; }
  const COLOR = { y: "黃", g: "綠", b: "藍", p: "粉紅" }, lines = ["# 我的經文筆記", "", `匯出於 ${fmtFull(S.today)}・同讀聖經・和合本`, ""];
  let lastBook = -1;
  for (const [b, c, v] of items) {
    const k = mk(b, c, v), verse = BIBLE.books[b].chapters[c][v];
    if (b !== lastBook) { lines.push("## " + BIBLE.books[b].name, ""); lastBook = b; }
    const tags = [MARKS.hl[k] ? `重點：${COLOR[MARKS.hl[k]] || "有"}` : "", MARKS.bm[k] ? "書籤" : ""].filter(Boolean).join("・");
    lines.push(`**${refStr(b, c, [v])}**${tags ? "　" + tags : ""}`, `> ${verse[1]}`);
    if (MARKS.nt[k] && MARKS.nt[k].text) lines.push("", MARKS.nt[k].text);
    lines.push("");
  }
  if (cnKeys.length) { lines.push("## 整章筆記", ""); for (const [b, c] of cnKeys) lines.push(`**${BIBLE.books[b].name} ${c + 1}**`, "", MARKS.cn[ck(b, c)].text, ""); }
  offerFile(`同讀聖經-筆記-${S.today}.md`, lines.join("\n"), "匯出筆記與重點");
}
const PREF_KEYS = ["bp.rp", "bp.lang", "bp.theme", "bp.fs", "bp.ui", "bp.script", "bp.weekStart", "bp.hlNames", "bp.speed", "bp.focus", "bp.parallel", "bp.goal", "bp.hideCards", "bp.accent", "bp.bold", "bp.margin", "bp.fav", "bp.planPrefs", "bp.todayTools", "bp.folded", "bp.dim", "bp.copyFmt", "bp.votdSrc", "bp.cardTall", "bp.cardKai", "bp.rate", "bp.continuous", "bp.awake", "bp.easy", "bp.hints", "bp.newestFirst", "bp.memberSort", "bp.contrast"];
function backupData() {
  const data = { app: "同讀聖經", version: 1, at: new Date().toISOString(), marks: MARKS, prefs: Object.fromEntries(PREF_KEYS.map(k => [k, store(k)]).filter(([, v]) => v != null)) };
  if (S.mode === "local") Object.assign(data, { plans: S.rawPlans, me: M(S.meId), notes: S.notes[S.meId] || null });
  offerFile(`同讀聖經-備份-${S.today}.json`, JSON.stringify(data, null, 1), "備份");
}
function restoreData() {
  const input = h("input", { type: "file", accept: "application/json,.json", style: "display:none" });
  input.addEventListener("change", () => {
    const f = input.files && input.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      let d; try { d = JSON.parse(String(r.result)); } catch { toast("這不是備份檔"); return; }
      if (!d || d.app !== "同讀聖經" || !d.marks) { toast("這不是同讀聖經的備份檔"); return; }
      const m = normMarks(d.marks);
      for (const f2 of MARK_KEYS) for (const [k, v] of Object.entries(m[f2])) if (/^[\w-]{1,40}$/.test(k) && !MARKS[f2][k]) MARKS[f2][k] = v;
      if (S.mode === "local" && d.plans && typeof d.plans === "object") {
        S.rawPlans = { ...d.plans, ...S.rawPlans }; store("bp.plans", S.rawPlans);
        if (d.me && typeof d.me === "object") { const me = normMember(d.me); const cur = M(S.meId) || { nickname: "", plans: {} }; S.members = { me: { nickname: cur.nickname || me.nickname, plans: { ...me.plans, ...cur.plans } } }; store("bp.me", S.members.me); }
      }
      // settings only fill gaps: anything already chosen on this device stays
      for (const k of PREF_KEYS) if (d.prefs && d.prefs[k] != null && store(k) == null) store(k, d.prefs[k]);
      saveMarks(); closeDialog(); render(); toast("已從備份還原（不會覆蓋現有資料）");
    };
    r.readAsText(f);
  });
  document.body.append(input); input.click(); setTimeout(() => input.remove(), 60000);
}
// Plan days as a CSV that Google Calendar can import (Settings → Import), one all-day event per reading day.
function exportCalendar(p) {
  const dates = planDates(p), q = (s) => '"' + String(s).replace(/"/g, '""') + '"';
  const rows = [["Subject", "Start Date", "All Day Event", "Description"].join(",")];
  dates.forEach((d, i) => { const [y, m, dd] = d.split("-"); rows.push([q(`讀經：${refLabel(dayFlat(p, i))}`), `${m}/${dd}/${y}`, "True", q(`${p.name}・第 ${i + 1} 天`)].join(",")); });
  offerFile(`${p.name}-讀經日曆.csv`, rows.join("\r\n"), "讀經日曆（CSV）");
}
// read the chapter on screen aloud, in paragraph-sized lines
function chapterLines(bi, ci) {
  const mode = langMode(), out = []; let buf = "";
  const push = () => { if (buf.trim()) out.push(buf.trim()); buf = ""; };
  for (const [n, t] of BIBLE.books[bi].chapters[ci]) {
    const text = mode === "en" ? (kjvFor(bi, ci, n) || []).map(x => x[1]).join(" ") : t.replace(/（[^）]*）/g, "");
    if ((buf + text).length > 500) push();
    buf += text + (mode === "en" ? " " : "");
  }
  push();
  return { lines: out.map(text => ({ text, language: mode === "en" ? "en" : "zh" })), title: mode === "en" ? "" : `${BIBLE.books[bi].name}第${ci + 1}${unitOf(bi)}。` };
}
async function speakChapter(bi, ci) {
  if (!ttsCap) return;
  if (ttsState !== "idle") { try { await ttsCap.stop(); } catch {} return; }
  const { lines, title } = chapterLines(bi, ci);
  if (title) lines.unshift({ text: title, language: "zh" });
  try { await ttsCap.speak(lines); }
  catch (e) {
    if (e && e.code !== "stopped") toast("朗讀中斷了");
  }
}
function speakBtn(id) {
  if (!ttsCap) return null;
  const on = ttsState !== "idle";
  const target = () => { if (!$("reader").hidden) { const p = readerPlan(), c = p && dayFlat(p, R.day)[R.idx]; return c ? [c.bi, c.ci] : null; } return [S.pos.bi, S.pos.ci]; };
  return h("button", { class: "icon" + (on ? " on" : ""), id, "aria-label": on ? "停止朗讀" : "朗讀這一章", title: on ? "停止朗讀" : "朗讀", onclick: () => { const t = target(); if (t) speakChapter(t[0], t[1]); } },
    svg(on ? '<rect x="7" y="7" width="10" height="10" rx="2"/>' : '<path d="M5 9.5h3l4-3.5v12l-4-3.5H5z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'));
}
const displayBtn =() => h("button", { class: "icon", id: "displayBtn", "aria-label": "閱讀設定（外觀、字體、中英對照）", title: "閱讀設定", onclick: openDisplay, style: "font-family:var(--font-latin);font-size:1.15rem" }, "Aa");
const themeBtn = () => h("button", { class: "icon", id: "themeBtn", "aria-label": "外觀與閱讀設定", title: "外觀", onclick: openDisplay }, svg(THEME_ICON[S.theme] || THEME_ICON.auto));
let kjvPromise = null;
function loadKJV() {
  if (KJV) return Promise.resolve(KJV);
  if (!kjvPromise) {
    kjvLoading = true;
    kjvPromise = cachedJSON("kjv.json")
      .then(d => { KJV = d; kjvLoading = false; return d; })
      .catch(e => { kjvLoading = false; kjvPromise = null; throw e; });
  }
  return kjvPromise;
}
function setLang(l) {
  S.lang = l; S.en = l !== "zh"; store("bp.lang", l); store("bp.en", S.en);
  if (S.en && !KJV) {
    toast("載入英文經文中…");
    loadKJV().then(() => { rerenderScripture(); toast(l === "en" ? "已切換為英文（KJV）" : "已開啟中英對照（KJV）"); })
      .catch(() => { S.lang = "zh"; S.en = false; store("bp.lang", "zh"); store("bp.en", false); toast("英文經文載入失敗，請稍後再試"); rerenderScripture(); });
  }
  rerenderScripture();
}
// the 中英 header button switches between Chinese only and the last mode that included English
function toggleEn() { setLang(S.en ? "zh" : (store("bp.lastEn") || "bi")); if (S.en) store("bp.lastEn", S.lang); }
const langBtn = () => h("button", { class: "icon lang" + (S.en ? " on" : ""), "aria-pressed": String(S.en), "aria-label": "中英對照", title: "中英對照", onclick: toggleEn, text: "中英" });
function toggleSel(bi, ci, vi) {
  if (SEL.bi !== bi || SEL.ci !== ci) { clearSel(true); SEL.bi = bi; SEL.ci = ci; }
  if (SEL.range && SEL.set.size && !SEL.set.has(vi)) {
    // "選到這裡": fill everything between the selection and this verse
    const all = [...SEL.set, vi], a = Math.min(...all), b = Math.max(...all);
    for (let i = a; i <= b; i++) SEL.set.add(i);
    SEL.range = false;
    for (let i = a; i <= b; i++) for (const el of document.querySelectorAll(`.v[data-k="${mk(bi, ci, i)}"]`)) el.classList.add("sel");
    renderSelbar(); return;
  }
  if (SEL.set.has(vi)) SEL.set.delete(vi); else SEL.set.add(vi);
  for (const el of document.querySelectorAll(`.v[data-k="${mk(bi, ci, vi)}"]`)) el.classList.toggle("sel", SEL.set.has(vi));
  renderSelbar();
}
function clearSel(quiet) {
  for (const el of document.querySelectorAll(".v.sel")) el.classList.remove("sel");
  SEL.set = new Set(); SEL.bi = -1; SEL.ci = -1; SEL.range = false;
  if (!quiet) renderSelbar();
}
function selKeys() { return [...SEL.set].sort((a, b) => a - b).map(vi => mk(SEL.bi, SEL.ci, vi)); }
function renderSelbar() {
  const bar = $("selbar");
  if (!SEL.set.size) { bar.hidden = true; bar.replaceChildren(); return; }
  const keys = selKeys(), allBm = keys.every(k => MARKS.bm[k]);
  const curHl = keys.every(k => MARKS.hl[k] === MARKS.hl[keys[0]]) ? MARKS.hl[keys[0]] : null;
  const sw = (c, label) => h("button", { class: "swatch " + c + (curHl === c ? " on" : ""), "aria-label": label, "aria-pressed": String(curHl === c), onclick: () => applyHL(c) });
  bar.replaceChildren(h("div", { class: "in", role: "toolbar", "aria-label": "經文工具" },
    h("div", { class: "ref" }, h("span", { text: refStr(SEL.bi, SEL.ci, SEL.set) }),
      h("span", { class: "row", style: "gap:4px;align-items:center" },
        !$("reader").hidden && readerPlan() ? h("button", { class: "amen", id: "quoteBtn", onclick: () => {
          const dk = R.pid + ":" + R.day, q = selText(SEL.bi, SEL.ci, SEL.set);
          S.drafts[dk] = (S.drafts[dk] ? S.drafts[dk].trimEnd() + "\n\n" : "") + q + "\n";
          clearSel(); const last = dayFlat(readerPlan(), R.day).length - 1;
          if (R.idx !== last) { R.idx = last; renderReader(); } else refreshReaderThread();
          setTimeout(() => { const t = document.querySelector("#readerThread textarea"); if (t) { t.scrollIntoView({ block: "center" }); t.focus(); t.setSelectionRange(t.value.length, t.value.length); } }, 60);
        }, text: "引用到留言" }) : null,
        !S.en ? h("button", { class: "amen", id: "peekEn", onclick: peekEnglish, text: "英文" }) : null,
        h("button", { class: "amen" + (SEL.range ? " on" : ""), id: "rangeBtn", "aria-pressed": String(!!SEL.range), onclick: () => { SEL.range = !SEL.range; renderSelbar(); }, text: SEL.range ? "點最後一節…" : "連選" }),
        h("button", { class: "icon", style: "width:34px;height:34px", "aria-label": "取消選取", onclick: () => clearSel() }, svg(ICON.close)))),
    h("div", { class: "swatches" },
      ...["y", "g", "b", "p"].map(c => { const b = sw(c, hlName(c) + "重點"); b.title = hlName(c); return b; }),
      h("button", { class: "swatch none", "aria-label": "清除重點", onclick: () => applyHL(null) }, svg(ICON.erase))),
    h("div", { class: "acts" },
      h("button", { class: "act", id: "actBm", onclick: toggleBM }, svg(ICON.bookmark), allBm ? "移除書籤" : "書籤"),
      h("button", { class: "act", id: "actNote", onclick: () => openNote(SEL.bi, SEL.ci, [...SEL.set]) }, svg(ICON.note), MARKS.nt[keys[0]] ? "看筆記" : "筆記"),
      h("button", { class: "act", id: "actCopy", onclick: copySel }, svg(ICON.copy), "複製"),
      h("button", { class: "act", id: "actCard", onclick: () => { const b = SEL.bi, c = SEL.ci, s = [...SEL.set]; clearSel(); openCard(b, c, s); } }, svg(ICON.image), "圖卡"),
      h("button", { class: "act", id: "actMem", onclick: toggleMem }, svg('<path d="M12 4l2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 16.4 7.2 18.9l.9-5.4L4.2 9.7l5.4-.8z"/>'), keys.every(k => MARKS.mem[k]) ? "取消背經" : "背經"))));
  bar.hidden = false;
}
function applyHL(color) {
  const keys = selKeys(), before = Object.fromEntries(keys.map(k => [k, MARKS.hl[k] || null]));
  for (const k of keys) { if (color) MARKS.hl[k] = color; else delete MARKS.hl[k]; }
  clearSel(); saveMarks();
  toast(color ? `已畫上「${hlName(color)}」重點` : "已清除重點", { label: "復原", run: () => { for (const [k, v] of Object.entries(before)) { if (v) MARKS.hl[k] = v; else delete MARKS.hl[k]; } saveMarks(); } });
}
function nameColors() {
  const cur = { ...HL_DEFAULT, ...objOr(store("bp.hlNames")) };
  const inputs = ["y", "g", "b", "p"].map(c => [c, h("input", { type: "text", maxlength: "8", value: cur[c], "aria-label": HL_DEFAULT[c] + "色的名稱" })]);
  openDialog(h("h3", { text: "替重點顏色命名" }), h("p", { class: "muted small", style: "margin:0", text: "例如：黃＝應許、綠＝命令、藍＝禱告、粉紅＝感動。" }),
    ...inputs.map(([c, i]) => h("label", { style: "display:flex;align-items:center;gap:12px" }, h("span", { class: "swatch " + c, style: "flex:none" }), i)),
    h("div", { class: "row" }, h("button", { class: "btn primary", style: "flex:1", onclick: () => { const v = {}; for (const [c, i] of inputs) v[c] = i.value.trim().slice(0, 8) || HL_DEFAULT[c]; store("bp.hlNames", v); closeDialog(); rerenderScripture(); toast("已更新顏色名稱"); }, text: "儲存" }),
      h("button", { class: "btn", onclick: () => { store("bp.hlNames", null); closeDialog(); rerenderScripture(); }, text: "還原" })));
}
function peekEnglish() {
  const b = SEL.bi, c = SEL.ci, s2 = [...SEL.set].sort((x, y) => x - y);
  const show = () => {
    const verses = BIBLE.books[b].chapters[c], en = s2.flatMap(vi => kjvFor(b, c, verses[vi][0]) || []);
    openDialog(h("h3", { text: refStr(b, c, s2) + "・KJV" }),
      h("div", { class: "quote", style: "font-family:var(--font-latin);font-size:1.1rem;color:var(--ink)", lang: "en" }, ...en.flatMap(([v, t]) => [h("sup", { style: "color:var(--accent);margin-right:3px", text: v }), t, " "])),
      h("div", { class: "row" }, h("button", { class: "btn primary", style: "flex:1", onclick: closeDialog, text: "關閉" }), h("button", { class: "btn", onclick: () => { closeDialog(); setLang("bi"); }, text: "整頁中英對照" })));
  };
  clearSel();
  if (KJV) show(); else { toast("載入英文經文中…"); loadKJV().then(show).catch(() => toast("英文經文載入失敗")); }
}
function toggleMem() {
  const keys = selKeys(), all = keys.every(k => MARKS.mem[k]), now = new Date().toISOString();
  for (const k of keys) { if (all) delete MARKS.mem[k]; else MARKS.mem[k] = now; }
  toast(all ? "已從背經移除" : "已加入背經，可到選單的「背經」練習"); clearSel(); saveMarks();
}
function memGroups() {
  const keys = Object.keys(MARKS.mem || {}).map(unmk).filter(([b, c, v]) => BIBLE.books[b] && BIBLE.books[b].chapters[c] && BIBLE.books[b].chapters[c][v])
    .sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2]);
  const groups = [];
  for (const [b, c, v] of keys) { const g = groups[groups.length - 1]; if (g && g.b === b && g.c === c && g.vs[g.vs.length - 1] === v - 1) g.vs.push(v); else groups.push({ b, c, vs: [v] }); }
  return groups;
}
// practise a memory verse: hide more and more characters; tap the text to peek
function practise(g) {
  const text = g.vs.map(v => BIBLE.books[g.b].chapters[g.c][v][1]).join("").replace(/（[^）]*）/g, "");
  let level = 1, peek = false;
  const box = h("div", { class: "memtext", role: "button", tabindex: "0", "aria-label": "點一下看答案" });
  const isWord = (ch) => /[\u3400-\u9fff]/.test(ch);
  const draw = () => {
    box.replaceChildren();
    let k = 0, clauseStart = true;
    for (const ch of text) {
      if (!isWord(ch)) { box.append(ch); clauseStart = true; continue; }
      const hide = !peek && (level === 3 || (level === 2 && !clauseStart) || (level === 1 && k % 2 === 1));
      box.append(hide ? h("span", { class: "blank", text: "　" }) : ch);
      k++; clauseStart = false;
    }
  };
  box.addEventListener("click", () => { peek = !peek; draw(); });
  const seg = h("div", { class: "seg", style: "grid-template-columns:repeat(4,1fr)" }, ...[[0, "全文"], [1, "遮一半"], [2, "只留首字"], [3, "全遮"]].map(([lv, label]) =>
    h("button", { "aria-pressed": String(lv === level), onclick: (e) => { level = lv; peek = false; for (const b of seg.children) b.setAttribute("aria-pressed", String(b === e.currentTarget)); draw(); }, text: label })));
  draw();
  openDialog(h("h3", { text: "背經・" + refStr(g.b, g.c, g.vs) }), seg, box, h("p", { class: "muted small", style: "margin:0", text: "先在心裡默背，再點經文看答案。" }),
    h("div", { class: "row" }, h("button", { class: "btn primary", style: "flex:1", onclick: closeDialog, text: "完成" })));
}
function toggleBM() {
  const keys = selKeys(), all = keys.every(k => MARKS.bm[k]), now = new Date().toISOString();
  for (const k of keys) { if (all) delete MARKS.bm[k]; else MARKS.bm[k] = now; }
  toast(all ? "已移除書籤" : "已加入書籤"); clearSel(); saveMarks();
}
function selText(bi, ci, vis) {
  const s = [...vis].sort((a, b) => a - b), verses = BIBLE.books[bi].chapters[ci], multi = s.length > 1;
  let body = multi ? s.map(vi => verses[vi][0] + " " + verses[vi][1]).join(" ") : verses[s[0]][1];
  let src = "和合本";
  if (S.en && KJV) {
    const en = s.flatMap(vi => kjvFor(bi, ci, verses[vi][0]) || []);
    if (en.length) { body += "\n" + en.map(([v, t]) => (multi || en.length > 1 ? v + " " : "") + t).join(" "); src = "和合本 / KJV"; }
  }
  return body + "\n——" + refStr(bi, ci, s) + "（" + src + "）";
}
function copySel() {
  const text = selText(SEL.bi, SEL.ci, SEL.set);
  try { navigator.clipboard.writeText(text).then(() => { toast("已複製，可以貼到 LINE / WhatsApp"); clearSel(); }, () => showCopyDialog(text)); }
  catch { showCopyDialog(text); }
}
/* ---------- verse image card: a picture to long-press and share (LINE, WhatsApp, IG) ---------- */
const CARD_STYLES = {
  paper: { name: "素白", bg: ["#f7f6f2", "#efeee8"], ink: "#26282a", soft: "#7d8286", accent: "#557583" },
  mist: { name: "霧藍", bg: ["#dfe8ec", "#c9d7de"], ink: "#22313a", soft: "#55707d", accent: "#3f6476" },
  night: { name: "夜色", bg: ["#1b1d20", "#101113"], ink: "#efede8", soft: "#9a9da1", accent: "#a9c1cb" },
  dawn: { name: "晨光", bg: ["#f6ece6", "#ead9d2"], ink: "#3a2c28", soft: "#8a726a", accent: "#a0675a" },
};
function wrapLines(ctx, text, maxW) {
  // CJK breaks between any characters; Latin text breaks between words. Never start a line with closing punctuation.
  const tokens = text.match(/[A-Za-z0-9'’,.;:!?()\-]+\s*|\s+|[\s\S]/g) || [];
  const lines = []; let line = "";
  for (const t of tokens) {
    const tryLine = line + t;
    if (ctx.measureText(tryLine.trimEnd()).width > maxW && line) {
      if (/^[，。、；：！？」』）,.;:!?]/.test(t)) { line += t; continue; }
      lines.push(line.trimEnd()); line = t.trimStart();
    } else line = tryLine;
  }
  if (line.trim()) lines.push(line.trimEnd());
  return lines;
}
async function drawCard(canvas, bi, ci, vis, styleKey, withEn) {
  const st = CARD_STYLES[styleKey] || CARD_STYLES.paper, W = 1080, H = store("bp.cardTall") ? 1920 : 1350, P = 110;
  const face = store("bp.cardKai") ? '"LXGW WenKai TC", "Kaiti TC", serif' : '"Noto Serif TC", "Songti TC", serif';
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  const verses = BIBLE.books[bi].chapters[ci], s = [...vis].sort((a, b) => a - b);
  // the card drops psalm headings and translators' notes such as （或作：…）
  const zh = s.map(vi => verses[vi][1]).join("").replace(/^（[^）]*）/, "").replace(/（(?:或作|或譯|原文|就是|又作|下同)[^）]*）/g, "");
  const en = withEn && KJV ? s.flatMap(vi => kjvFor(bi, ci, verses[vi][0]) || []).map(x => x[1]).join(" ") : "";
  try { await Promise.all([document.fonts.load('64px "Noto Serif TC"', zh), document.fonts.load('40px "LXGW WenKai TC"', "同讀聖經" + BIBLE.books[bi].name), document.fonts.load('40px "Cormorant Garamond"', en || "a")]); } catch {}
  const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, st.bg[0]); g.addColorStop(1, st.bg[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = st.accent; ctx.globalAlpha = .35; ctx.lineWidth = 2; ctx.strokeRect(46, 46, W - 92, H - 92); ctx.globalAlpha = 1;
  // fit the Chinese text: shrink until it fits the space above the reference
  let size = 64, lines, enLines = [], enSize = 34;
  const maxH = H - P * 2 - 210;
  for (; size >= 34; size -= 2) {
    ctx.font = `400 ${size}px ${face}`;
    lines = wrapLines(ctx, zh, W - P * 2);
    enSize = Math.round(size * .56);
    if (en) { ctx.font = `400 ${enSize}px "Cormorant Garamond", Georgia, serif`; enLines = wrapLines(ctx, en, W - P * 2); }
    const total = lines.length * size * 1.75 + (en ? 36 + enLines.length * enSize * 1.45 : 0);
    if (total <= maxH) break;
  }
  const blockH = lines.length * size * 1.75 + (en ? 36 + enLines.length * enSize * 1.45 : 0);
  let y = Math.max(P + 70, (H - 210 - blockH) / 2 + 20);
  ctx.fillStyle = st.accent; ctx.font = `300 150px "Cormorant Garamond", Georgia, serif`; ctx.textBaseline = "alphabetic";
  ctx.globalAlpha = .5; ctx.fillText("“", P - 18, y + 40); ctx.globalAlpha = 1;
  ctx.fillStyle = st.ink; ctx.font = `400 ${size}px ${face}`; ctx.textBaseline = "top";
  for (const l of lines) { ctx.fillText(l, P, y); y += size * 1.75; }
  if (en) {
    y += 36; ctx.fillStyle = st.soft; ctx.font = `400 ${enSize}px "Cormorant Garamond", Georgia, serif`;
    for (const l of enLines) { ctx.fillText(l, P, y); y += enSize * 1.45; }
  }
  ctx.fillStyle = st.accent; ctx.fillRect(P, H - P - 118, 56, 2);
  ctx.fillStyle = st.ink; ctx.font = `400 44px "LXGW WenKai TC", serif`; ctx.fillText(refStr(bi, ci, s), P, H - P - 92);
  ctx.fillStyle = st.soft; ctx.font = `400 28px "LXGW WenKai TC", serif`;
  ctx.fillText("和合本" + (en ? " · KJV" : "") + "　·　同讀聖經", P, H - P - 30);
}
function openCard(bi, ci, vis) {
  let styleKey = store("bp.cardStyle") || "paper", withEn = S.en && !!KJV;
  const canvas = document.createElement("canvas");
  const img = h("img", { alt: "經文圖卡：" + refStr(bi, ci, vis), style: "width:100%;border-radius:14px;display:block;box-shadow:0 10px 30px -14px rgba(0,0,0,.3);aspect-ratio:4/5;background:var(--accent-soft)" });
  const redraw = async () => { await drawCard(canvas, bi, ci, vis, styleKey, withEn); try { img.src = canvas.toDataURL("image/png"); } catch {} };
  const seg = h("div", { class: "seg", style: "grid-template-columns:repeat(4,1fr)" }, ...Object.entries(CARD_STYLES).map(([k, s]) =>
    h("button", { "aria-pressed": String(k === styleKey), onclick: (e) => { styleKey = k; store("bp.cardStyle", k); for (const b of seg.children) b.setAttribute("aria-pressed", String(b === e.currentTarget)); redraw(); }, text: s.name })));
  const enSw = KJV ? h("button", { class: "switch", role: "switch", "aria-checked": String(withEn), onclick: () => { withEn = !withEn; enSw.setAttribute("aria-checked", String(withEn)); redraw(); } }, h("span", { text: "加上英文（KJV）" }), h("i")) : null;
  openDialog(h("h3", { text: "經文圖卡" }), img, seg, enSw,
    h("p", { class: "muted small", style: "margin:0", text: "長按圖片就能儲存或分享。" }),
    h("div", { class: "row" }, h("button", { class: "btn primary", style: "flex:1", onclick: closeDialog, text: "完成" })));
  redraw();
}
function showCopyDialog(text) {
  const ta = h("textarea", { class: "ta", id: "copyText", readonly: true, style: "min-height:140px" }); ta.value = text;
  openDialog(h("h3", { text: "複製經文" }), h("p", { class: "muted small", style: "margin:0", text: "已幫你選好文字，長按就能複製。" }), ta,
    h("div", { class: "row" }, h("button", { class: "btn", onclick: closeDialog, text: "關閉" })));
  setTimeout(() => { ta.focus(); ta.select(); }, 50);
  clearSel();
}
function openNote(bi, ci, vis) {
  const s = [...vis].sort((a, b) => a - b), k = mk(bi, ci, s[0]), cur = MARKS.nt[k];
  const ta = h("textarea", { class: "ta", id: "noteText", maxlength: "2000", placeholder: "寫下你對這段經文的想法…", style: "min-height:130px" });
  ta.value = cur ? cur.text : "";
  const verses = BIBLE.books[bi].chapters[ci];
  const noteVis = cur && cur.end != null ? range(s[0], cur.end) : s;
  const save = () => {
    const t = ta.value.trim();
    if (t) MARKS.nt[k] = { text: t.slice(0, 2000), at: new Date().toISOString(), end: noteVis.length > 1 ? noteVis[noteVis.length - 1] : null };
    else delete MARKS.nt[k];
    closeDialog(); clearSel(); saveMarks(); toast(t ? "筆記已儲存" : "筆記已刪除");
  };
  openDialog(
    h("h3", { text: "筆記・" + refStr(bi, ci, noteVis) }),
    h("div", { class: "quote", text: noteVis.map(vi => verses[vi][1]).join(" ") }),
    ta,
    h("p", { class: "muted small", style: "margin:0", text: "筆記只有你自己看得到。" }),
    h("div", { class: "row" },
      h("button", { class: "btn primary", id: "saveNote", onclick: save, text: "儲存" }),
      cur && h("button", { class: "btn danger", onclick: () => { ta.value = ""; save(); }, text: "刪除筆記" }),
      h("button", { class: "btn", onclick: closeDialog, text: "取消" })));
  setTimeout(() => ta.focus(), 50);
}
function openDialog(...kids) {
  const d = $("dialog");
  d.replaceChildren(h("div", { class: "scrim", onclick: (e) => { if (e.target === e.currentTarget) closeDialog(); } },
    h("div", { class: "dialog", role: "dialog", "aria-modal": "true", tabindex: "-1" }, ...kids)));
  d.hidden = false; lockScroll();
  dialogReturn = document.activeElement;
  setTimeout(() => { const box = d.querySelector(".dialog"); if (box && !box.contains(document.activeElement)) box.focus({ preventScroll: true }); }, 80);
}
let dialogReturn = null;
function closeDialog() { $("dialog").hidden = true; $("dialog").replaceChildren(); lockScroll(); if (dialogReturn && dialogReturn.isConnected) try { dialogReturn.focus({ preventScroll: true }); } catch {} dialogReturn = null; }
function lockScroll() { document.body.style.overflow = (!$("reader").hidden || !$("sheet").hidden || !$("dialog").hidden) ? "hidden" : ""; }
function rerenderScripture() {
  render();
  if (!$("reader").hidden) renderReader(true);
  if (!$("sheet").hidden && ((SH.kind === "picker" && SH.tab !== "books") || SH.kind === "record" || EXT.pages[SH.kind])) renderSheet();
  renderSelbar();
}
function rerenderAll() { render(); if (!$("reader").hidden) renderReader(true); }

/* ---------- Bible tab ---------- */
// reading time: about 300 Chinese characters a minute when reading attentively
const chapChars = (bi, ci) => memoize("cc" + bi + "_" + ci, () => BIBLE.books[bi].chapters[ci].reduce((n, v) => n + v[1].length, 0));
const readSpeed = () => ({ slow: 200, fast: 450 }[store("bp.speed")] || 300);
const readMinutes = (list) => Math.max(1, Math.round(list.reduce((n, c) => n + chapChars(c.bi, c.ci), 0) / readSpeed()));
function pushRecent(bi, ci) {
  const list = (store("bp.recent") || []).filter(x => Array.isArray(x) && !(x[0] === bi && x[1] === ci));
  list.unshift([bi, ci]); store("bp.recent", list.slice(0, 12));
}
function goTo(bi, ci, vi) {
  S.pos = { bi, ci }; store("bp.pos", S.pos); pushRecent(bi, ci);
  S.flash = vi == null ? null : vi;
  clearSel(); closeSheet();
  if (!$("reader").hidden) closeReader(true);
  S.tab = "bible"; S.bibleY = 0; store("bp.posY", 0); render();
  if (S.flash == null) window.scrollTo(0, 0);
}
function stepChapter(dir) {
  let { bi, ci } = S.pos; ci += dir;
  if (ci < 0) { if (bi === 0) return; bi--; ci = nCh(bi) - 1; }
  else if (ci >= nCh(bi)) { if (bi === 65) return; bi++; ci = 0; }
  goTo(bi, ci);
}
function fontStep(n) { const cur = store("bp.fs") || 1.12; const next = Math.max(.9, Math.min(1.8, +(cur + n).toFixed(2))); store("bp.fs", next); document.documentElement.style.setProperty("--rs", next + "rem"); }
function viewBible(v) {
  const { bi, ci } = S.pos;
  const due = sortedPlans().filter(p => (isJoined(p.id) || S.mode === "local")).map(p => ({ p, st: planStatus(p) })).filter(x => x.st.phase === "read" && !doneOf(x.p.id)[x.st.t]);
  if (due.length) v.append(h("button", { class: "planchip", onclick: () => openReader(due[0].p.id, due[0].st.t) },
    h("span", { class: "muted", text: "今日計劃" }), h("b", { text: refLabel(dayFlat(due[0].p, due[0].st.t)) }), due.length > 1 ? h("span", { class: "muted", text: `等 ${due.length} 個` }) : null, h("span", { class: "go", text: "開始 →" })));
  const head = chapHead(bi, ci);
  head.setAttribute("role", "button"); head.tabIndex = 0; head.style.cursor = "pointer"; head.title = "換章";
  head.addEventListener("click", () => { clearSel(); SH.kind = "picker"; SH.tab = "books"; SH.book = nCh(bi) > 1 ? bi : null; renderSheet(true); });
  const art = h("article", {}, head, ci === 0 && INTRO[bi] ? h("p", { class: "intro", text: INTRO[bi] }) : null, chapterEl(bi, ci));
  swipeable(art, () => stepChapter(1), () => stepChapter(-1));
  const read = isRead(bi, ci);
  v.append(art,
    h("button", { class: "btn " + (read ? "done" : "primary"), id: "markRead", style: "margin-top:28px;width:100%", onclick: () => {
      setRead([{ bi, ci }], !read);
      if (!read) { toast(`已讀 ${BIBLE.books[bi].name} ${ci + 1} ✓`); }
    }, text: read ? `本${unitOf(bi)}已讀 ✓` : `✓ 標記本${unitOf(bi)}已讀` }),
    readCount(bi) ? h("div", { class: "muted small", style: "text-align:center;margin-top:8px" }, `${BIBLE.books[bi].name}已讀 ${readCount(bi)} / ${nCh(bi)} ${unitOf(bi)}`,
      h("div", { class: "bar", style: "max-width:200px;margin:6px auto 0" }, h("i", { style: `width:${Math.round(readCount(bi) / nCh(bi) * 100)}%` }))) : null,
    h("div", { class: "chapnav", style: "margin-top:10px" },
    h("button", { class: "btn", id: "prevChap", disabled: bi === 0 && ci === 0, onclick: () => stepChapter(-1), text: bi === 0 && ci === 0 ? "← 上一章" : `← ${ci ? BIBLE.books[bi].abbr + " " + ci : BIBLE.books[bi - 1].abbr + " " + nCh(bi - 1)}` }),
    h("button", { class: "btn", id: "nextChapB", disabled: bi === 65 && ci === nCh(bi) - 1, onclick: () => stepChapter(1), text: bi === 65 && ci === nCh(bi) - 1 ? "下一章 →" : `${ci + 1 < nCh(bi) ? BIBLE.books[bi].abbr + " " + (ci + 2) : BIBLE.books[bi + 1].abbr + " 1"} →` })),
    chapterNoteCard(bi, ci),
    h("div", { class: "row", style: "justify-content:center;margin-top:14px" },
      h("button", { class: "btn ghost sm", id: "copyChap", onclick: () => { const t = selText(bi, ci, range(0, BIBLE.books[bi].chapters[ci].length - 1)); try { navigator.clipboard.writeText(t).then(() => toast(`已複製 ${BIBLE.books[bi].name} ${ci + 1} 全${unitOf(bi)}`), () => showCopyDialog(t)); } catch { showCopyDialog(t); } }, text: `複製整${unitOf(bi)}` })),
    h("p", { class: "source", text: "經文：和合本（1919）" + (S.en && KJV ? "、King James Version" : "") + "，皆為公有領域・點經文可以畫重點、加書籤、寫筆記或複製；左右滑動換章。" }));
  for (const f of EXT.chapterEnd) f(v, bi, ci, art);
  if (S.flash != null) {
    const vi = S.flash; S.flash = null;
    requestAnimationFrame(() => { const el = v.querySelector(`.v[data-vi="${vi}"]`); if (el) { el.scrollIntoView({ block: "center" }); el.classList.add("flash"); } });
  }
}
function renderHeader() {
  const top = $("top"), inn = $("topIn");
  if (S.tab === "bible" && BIBLE) {
    const { bi, ci } = S.pos;
    top.classList.add("line");
    inn.replaceChildren(
      h("button", { class: "pick", id: "pickBtn", onclick: () => openPicker("books"), "aria-label": "選擇書卷和章" }, h("span", { text: `${BIBLE.books[bi].name} ${ci + 1}` }), svg(ICON.down)),
      h("div", { class: "tools" },
        h("button", { class: "icon", id: "searchBtn", "aria-label": "搜尋", onclick: openSearch }, svg(ICON.search)),
        speakBtn("speakBtn"), langBtn(), displayBtn()));
  } else {
    top.classList.remove("line");
    inn.replaceChildren(h("div", { class: "hgroup" }, h("span", { class: "date", id: "hdrDate", text: fmtLong(S.today) }), h("h1", { text: "同讀聖經" })), themeBtn());
  }
}

/* ---------- sheets: picker, search, plan designer ---------- */
const SH = { kind: null, tab: "books", book: null, q: "", filter: "all" };
function openPicker(tab) { clearSel(); SH.kind = "picker"; SH.tab = tab; SH.book = null; renderSheet(true); }
function openSearch() { clearSel(); SH.kind = "search"; renderSheet(true); setTimeout(() => { const i = $("q"); if (i) i.focus(); }, 60); }
function closeSheet() { $("sheet").hidden = true; $("sheet").replaceChildren(); SH.kind = null; lockScroll(); }
function sheetShell(title, content, opts = {}) {
  return h("div", { class: "layer sheet" + (opts.enter ? " enter" : ""), role: "dialog", "aria-label": title },
    h("div", { class: "rh" }, h("div", { class: "wrap" },
      opts.back ? h("button", { class: "icon", "aria-label": "返回", onclick: opts.back }, svg(ICON.back)) : null,
      opts.head || h("div", { class: "ttl" }, h("b", { text: title })),
      h("button", { class: "icon", "aria-label": "關閉", id: "closeSheet", onclick: opts.onClose || closeSheet }, svg(ICON.close)))),
    content, opts.foot || null);
}
// full-screen pages added by feature files: {title, build(body, arg), back?}
function openPage(kind, arg) { clearSel(); if (!$("dialog").hidden) closeDialog(); SH.kind = kind; SH.arg = arg || {}; renderSheet(true); const b = $("sheet").querySelector(".body"); if (b) b.scrollTop = 0; }
function pageSheet(enter) {
  const pg = EXT.pages[SH.kind], body = h("div", { class: "wrap", style: "display:flex;flex-direction:column;gap:14px" });
  pg.build(body, SH.arg);
  const title = typeof pg.title === "function" ? pg.title(SH.arg) : pg.title;
  return sheetShell(title, h("div", { class: "body" }, body), { enter, back: pg.back ? () => openPage(pg.back, {}) : null });
}
function renderSheet(enter) {
  const el = $("sheet"), old = el.querySelector(".body"), y = old && !enter ? old.scrollTop : 0;
  if (SH.kind === "picker") el.replaceChildren(pickerSheet(enter));
  else if (SH.kind === "search") el.replaceChildren(searchSheet(enter));
  else if (SH.kind === "designer") el.replaceChildren(designerSheet(enter));
  else if (SH.kind === "help") el.replaceChildren(helpSheet(enter));
  else if (SH.kind === "record") el.replaceChildren(recordSheet(enter));
  else if (SH.kind === "comments") el.replaceChildren(commentsSheet(enter));
  else if (EXT.pages[SH.kind]) {
    try { el.replaceChildren(pageSheet(enter)); }
    catch (e) { console.error(e); el.replaceChildren(sheetShell("出了點問題", h("div", { class: "body" }, h("div", { class: "wrap" }, h("p", { class: "hint", text: "這一頁暫時打不開，你的資料沒有遺失。" }))), { enter })); }
  }
  const nb = el.querySelector(".body"); if (nb && SH.keepScroll !== false) nb.scrollTop = y;
  SH.keepScroll = true;
  el.hidden = false; lockScroll();
}
function pickerSheet(enter) {
  const body = h("div", { class: "wrap", style: "display:flex;flex-direction:column;gap:14px" });
  body.append(h("div", { class: "subtabs", role: "tablist" },
    ...[["books", "書卷"], ["hl", "重點"], ["bm", "書籤"], ["nt", "筆記"], ["mem", "背經"]].map(([k, label]) => h("button", { role: "tab", "aria-selected": String(SH.tab === k), onclick: () => { SH.tab = k; SH.book = null; SH.keepScroll = false; renderSheet(); }, text: label }))));
  if (SH.tab === "books" && SH.book != null) {
    const b = SH.book, grid = h("div", { class: "cgrid" });
    range(0, nCh(b) - 1).forEach(ci => grid.append(h("button", { class: S.pos.bi === b && S.pos.ci === ci ? "cur" : isRead(b, ci) ? "rd" : "", "aria-label": `第 ${ci + 1} ${unitOf(b)}${isRead(b, ci) ? "，已讀" : ""}`, onclick: () => goTo(b, ci), text: ci + 1 })));
    if (INTRO[b]) body.append(h("p", { class: "intro", text: INTRO[b] }));
    body.append(h("div", { class: "gh", text: `${BIBLE.books[b].name}・選擇${unitOf(b)}・已讀 ${readCount(b)} / ${nCh(b)}` }), grid);
    return sheetShell(BIBLE.books[b].name, h("div", { class: "body" }, body), { enter, back: () => { SH.book = null; renderSheet(); } });
  }
  if (SH.tab === "books") {
    const tot = readTotal();
    body.append(h("button", { class: "planchip", style: "margin-top:0", id: "openRecord", onclick: () => openRecord() },
      h("span", { class: "muted", text: "閱讀紀錄" }), h("b", { text: tot ? `已讀 ${tot} / 1189 章（${(tot / 11.89).toFixed(1)}%）` : "標記你讀過哪些章" }), h("span", { class: "go", text: "查看 →" })));
    const bq = h("input", { type: "search", id: "bookQ", placeholder: "找書卷，例如 羅馬、詩、啟", "aria-label": "找書卷", value: SH.bookQ || "" });
    bq.addEventListener("input", () => { SH.bookQ = bq.value; const t = zh(bq.value.trim());
      for (const btn of document.querySelectorAll("#sheet .bgrid button")) { const hit = !t || btn.dataset.name.includes(t) || btn.dataset.abbr === t; btn.hidden = !hit; }
      for (const sec of document.querySelectorAll("#sheet .bgrid")) sec.parentElement.hidden = ![...sec.children].some(b => !b.hidden); });
    bq.addEventListener("keydown", (e) => { if (e.key === "Enter") { const first = [...document.querySelectorAll("#sheet .bgrid button")].find(b => !b.hidden); if (first) first.click(); } });
    body.append(bq);
    if (SH.bookQ) setTimeout(() => bq.dispatchEvent(new Event("input")), 0);
    const recent = (store("bp.recent") || []).filter(x => Array.isArray(x) && BIBLE.books[x[0]] && x[1] < nCh(x[0])).slice(0, 8);
    if (recent.length) body.append(h("div", {}, h("div", { class: "gh", text: "最近讀過" }),
      h("div", { class: "quick" }, ...recent.map(([b, c]) => h("button", { onclick: () => goTo(b, c), text: `${BIBLE.books[b].name} ${c + 1}` })))));
    for (const g of GROUPS) {
      if (g.from === 0 || g.from === OT_END) body.append(h("h3", { style: "margin-top:6px", text: g.from === 0 ? "舊約" : "新約" }));
      const grid = h("div", { class: "bgrid" });
      for (const b of range(g.from, g.to)) {
        const rc = readCount(b), pct = Math.round(rc / nCh(b) * 100);
        grid.append(h("button", { "data-name": BIBLE.books[b].name, "data-abbr": BIBLE.books[b].abbr, class: (S.pos.bi === b ? "cur " : "") + (rc ? "prog" : ""), style: rc ? `--p:${pct}%` : null, "aria-label": `${BIBLE.books[b].name}${rc ? `，已讀 ${rc} / ${nCh(b)}` : ""}`,
          onclick: () => { if (nCh(b) === 1) goTo(b, 0); else { SH.book = b; SH.keepScroll = false; renderSheet(); } }, text: (rc === nCh(b) ? "✓ " : "") + BIBLE.books[b].name }));
      }
      body.append(h("div", {}, h("div", { class: "gh", text: g.name }), grid));
    }
  } else if (SH.tab === "mem") {
    const groups = memGroups();
    if (!groups.length) body.append(h("p", { class: "hint", text: "還沒有背經的經文。在經文上點一下（可連選幾節），按「背經」就會加到這裡，之後可以用遮字練習。" }));
    body.append(h("button", { class: "btn", id: "openMemory", onclick: () => openPage("memory"), text: "複習、默寫與背經套組 ›" }));
    const list = h("div", { class: "list" });
    for (const g of groups) list.append(h("div", { class: "item" },
      h("button", { class: "grow", style: "text-align:left;background:none;border:none;padding:0", onclick: () => goTo(g.b, g.c, g.vs[0]) },
        h("div", { class: "t", text: refStr(g.b, g.c, g.vs) }), h("div", { class: "s clip", style: "font-family:var(--font-scripture)", text: g.vs.map(v => BIBLE.books[g.b].chapters[g.c][v][1]).join("") })),
      h("button", { class: "btn sm", onclick: () => practise(g), text: "練習" })));
    body.append(list);
  } else if (SH.tab === "hl") {
    // group neighbouring verses with the same colour into one passage
    const keys = Object.keys(MARKS.hl).map(unmk).filter(([b, c, v]) => BIBLE.books[b] && BIBLE.books[b].chapters[c] && BIBLE.books[b].chapters[c][v])
      .sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2]);
    const groups = [];
    for (const [b, c, v] of keys) {
      const col = MARKS.hl[mk(b, c, v)], g = groups[groups.length - 1];
      if (g && g.b === b && g.c === c && g.col === col && g.vs[g.vs.length - 1] === v - 1) g.vs.push(v); else groups.push({ b, c, col, vs: [v] });
    }
    const f = SH.hlFilter || "all", COLORS = [["all", "全部"], ...["y", "g", "b", "p"].map(c => [c, hlName(c)])];
    body.append(h("div", { class: "row", style: "justify-content:flex-end;margin-bottom:-6px" }, h("button", { class: "btn ghost sm", id: "nameColors", onclick: nameColors, text: "替顏色命名" })));
    body.append(h("div", { class: "filters" }, ...COLORS.map(([k, label]) => {
      const n = k === "all" ? groups.length : groups.filter(g => g.col === k).length;
      return h("button", { "aria-pressed": String(f === k), onclick: () => { SH.hlFilter = k; renderSheet(); } },
        k !== "all" ? h("span", { class: "swatch " + k, style: "display:inline-block;width:10px;height:10px;border:none;margin-right:6px;vertical-align:0" }) : null, `${label} ${n}`);
    })));
    const shown = groups.filter(g => f === "all" || g.col === f);
    if (!shown.length) body.append(h("p", { class: "hint", text: groups.length ? "這個顏色還沒有重點。" : "還沒有畫重點。在經文上點一下，選一個顏色就會出現在這裡。" }));
    const list = h("div", { class: "list" });
    for (const g of shown) {
      const verses = BIBLE.books[g.b].chapters[g.c];
      list.append(h("button", { class: "item", onclick: () => goTo(g.b, g.c, g.vs[0]) },
        h("span", { class: "swatch " + g.col, style: "width:10px;height:36px;border-radius:5px;border:none;flex:none" }),
        h("span", { class: "grow" }, h("div", { class: "t", text: refStr(g.b, g.c, g.vs) }), h("div", { class: "s clip", style: "font-family:var(--font-scripture)", text: g.vs.map(v => verses[v][1]).join(" ") }))));
    }
    body.append(list);
  } else {
    const isBm = SH.tab === "bm", src = isBm ? MARKS.bm : MARKS.nt, nq = (SH.noteQ || "").trim();
    if (!isBm && Object.keys(src).length > 3) {
      const ni = h("input", { type: "search", id: "noteQ", placeholder: "搜尋我的筆記", value: SH.noteQ || "", "aria-label": "搜尋我的筆記" });
      ni.addEventListener("input", () => { SH.noteQ = ni.value; clearTimeout(searchTimer); searchTimer = setTimeout(() => { renderSheet(); const n = $("noteQ"); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250); });
      body.append(ni);
    }
    if (!isBm) {
      const tags = new Map();
      for (const x of [...Object.values(MARKS.nt), ...Object.values(MARKS.cn)]) for (const t of String((x && x.text) || "").match(/[#＃][^\s#＃，。、！？,.!?]{1,12}/g) || []) tags.set(t, (tags.get(t) || 0) + 1);
      if (tags.size) body.append(h("div", { class: "filters", id: "tagChips" }, ...[...tags].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([t, n]) => h("button", { "aria-pressed": String(nq === t), onclick: () => { SH.noteQ = nq === t ? "" : t; renderSheet(); }, text: `${t} ${n}` }))));
      else if (Object.keys(src).length) body.append(h("p", { class: "muted small", style: "margin:0", text: "小技巧：在筆記裡寫 #禱告、#應許，就能用標籤整理。" }));
    }
    const keys = Object.keys(src).filter(k => { const [b, c, v] = unmk(k); return BIBLE.books[b] && BIBLE.books[b].chapters[c] && BIBLE.books[b].chapters[c][v]; })
      .filter(k => isBm || !nq || String((src[k] || {}).text || "").includes(nq) || BIBLE.books[unmk(k)[0]].chapters[unmk(k)[1]][unmk(k)[2]][1].includes(nq))
      .sort((a, b) => {
        if (store("bp.noteSort") === "new") { const t = (k) => { const v = src[k]; return typeof v === "string" ? v : (v && v.at) || ""; }; return String(t(b)).localeCompare(String(t(a))); }
        const x = unmk(a), y = unmk(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
      });
    if (keys.length > 1) body.append(h("div", { class: "filters", style: "justify-content:flex-end" }, h("span", { class: "muted small", style: "align-self:center", text: "排序" }),
      ...[["book", "照書卷"], ["new", "最新"]].map(([k2, label]) => h("button", { "aria-pressed": String((store("bp.noteSort") || "book") === k2), onclick: () => { store("bp.noteSort", k2); renderSheet(); }, text: label }))));
    const cnList = isBm ? [] : Object.keys(MARKS.cn || {}).map(k => k.split("_").map(Number)).filter(([b, c]) => BIBLE.books[b] && c < nCh(b))
      .filter(([b, c]) => !nq || MARKS.cn[ck(b, c)].text.includes(nq)).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
    if (cnList.length) {
      const cl = h("div", { class: "list" });
      for (const [b, c] of cnList) cl.append(h("button", { class: "item", onclick: () => goTo(b, c) },
        h("span", { class: "grow" }, h("div", { class: "t", text: `${BIBLE.books[b].name} ${c + 1}（整${unitOf(b)}）` }), h("div", { class: "s clip", text: MARKS.cn[ck(b, c)].text }))));
      body.append(h("div", { class: "gh", text: "整章筆記" }), cl);
      if (keys.length) body.append(h("div", { class: "gh", text: "經文筆記" }));
    }
    if (!keys.length && !cnList.length) body.append(h("p", { class: "hint", text: isBm ? "還沒有書籤。在經文上點一下，選「書籤」就會出現在這裡。" : "還沒有筆記。在經文上點一下，選「筆記」就能寫下你的想法；每章最後也能寫整章筆記。" }));
    const list = h("div", { class: "list" });
    for (const k of keys) {
      const [b, c, v] = unmk(k), verse = BIBLE.books[b].chapters[c][v][1];
      list.append(h("div", { class: "item" },
        h("button", { class: "grow", style: "text-align:left;background:none;border:none;padding:0", onclick: () => goTo(b, c, v) },
          h("div", { class: "t" }, refStr(b, c, [v]), typeof src[k] === "object" && src[k].at || typeof src[k] === "string" ? h("span", { class: "muted", style: "font-weight:400;font-size:.76rem;margin-left:8px", text: (() => { const d = new Date(typeof src[k] === "string" ? src[k] : src[k].at); return isNaN(d) ? "" : fmtMD(ymd(d)); })() }) : null),
          h("div", { class: "s clip", text: isBm ? verse : src[k].text })),
        isBm ? h("button", { class: "icon", "aria-label": "移除書籤", onclick: () => { delete MARKS.bm[k]; saveMarks(); } }, svg(ICON.close))
             : h("button", { class: "btn sm", onclick: () => openNote(b, c, [v]), text: "編輯" })));
    }
    body.append(list);
  }
  return sheetShell("選擇經文", h("div", { class: "body" }, body), { enter });
}

function findBook(s) {
  const B = BIBLE.books;
  let i = B.findIndex(b => b.name === s || b.abbr === s);
  if (i < 0) i = B.findIndex(b => b.name.startsWith(s));
  if (i < 0 && s.length >= 2) i = B.findIndex(b => b.name.replace(/[書記篇]$/, "") === s);
  return i;
}
function parseRef(q) {
  const s = zh(q).replace(/\s+/g, "").replace(/第/g, "").replace(/[：︰]/g, ":").replace(/(\d)[章篇](?=\d)/, "$1:").replace(/(\d)[章篇節]$/, "$1");
  const m = s.match(/^(\D+?)(\d+)?(?::(\d+))?$/);
  if (!m) return null;
  const bi = findBook(m[1]); if (bi < 0) return null;
  const chs = BIBLE.books[bi].chapters;
  let ci = m[2] ? +m[2] - 1 : 0, vnum = m[3] ? +m[3] : null;
  if (chs.length === 1 && m[2] && !m[3]) { vnum = +m[2]; ci = 0; }
  if (ci < 0 || ci >= chs.length) return null;
  let vi = null;
  if (vnum != null) {
    vi = chs[ci].findIndex(([n]) => { const [a, b] = String(n).split("-").map(Number); return vnum >= a && vnum <= (b || a); });
    if (vi < 0) return null;
  }
  return { bi, ci, vi };
}
let searchTimer;
function searchSheet(enter) {
  const input = h("input", { type: "search", id: "q", placeholder: "關鍵字，或 約3:16、詩23", value: SH.q, enterkeyhint: "search", autocomplete: "off", "aria-label": "搜尋聖經" });
  const out = h("div", { id: "results" });
  input.addEventListener("input", () => { SH.q = input.value; SH.scope = "all"; SH.limit = 200; clearTimeout(searchTimer); searchTimer = setTimeout(() => renderResults(out), 220); });
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") { const r = parseRef(input.value.trim()); if (r) goTo(r.bi, r.ci, r.vi); else renderResults(out); input.blur(); } });
  renderResults(out);
  return sheetShell("搜尋", h("div", { class: "body" }, h("div", { class: "wrap", style: "display:flex;flex-direction:column;gap:12px" }, out)),
    { enter, head: h("form", { class: "searchrow", onsubmit: (e) => e.preventDefault() }, input) });
}
function rememberSearch(t) {
  t = String(t || "").trim(); if (!t) return;
  store("bp.searches", [t, ...(store("bp.searches") || []).filter(x => x !== t)].slice(0, 12));
}
function renderResults(out) {
  let q = SH.q.trim();
  out.replaceChildren();
  if (!q) {
    const recent = (store("bp.searches") || []).filter(x => typeof x === "string").slice(0, 8);
    if (recent.length) out.append(h("div", {}, h("div", { class: "gh", text: "最近搜尋" }),
      h("div", { class: "quick" }, ...recent.map(t => h("button", { onclick: () => { SH.q = t; const i = $("q"); if (i) i.value = t; renderResults(out); }, text: t })),
        h("button", { class: "btn ghost sm", onclick: () => { store("bp.searches", []); renderResults(out); }, text: "清除" }))));
    out.append(h("div", { class: "hint" }, "輸入出處直接跳過去，例如 ", h("code", { text: "約3:16" }), "、", h("code", { text: "詩23" }), "、", h("code", { text: "創1" }), "、", h("code", { text: "羅馬書8" }), "。", h("br"), "輸入其他字就搜尋全本聖經，例如 ", h("code", { text: "平安" }), "；輸入英文會搜尋 KJV，例如 ", h("code", { text: "grace" }), "。", h("br"), "多個詞用空格分開；加 - 排除，例如 ", h("code", { text: "平安 -平安祭" }), "。"));
    return;
  }
  const ref = parseRef(q);
  if (ref) {
    const label = ref.vi != null ? refStr(ref.bi, ref.ci, [ref.vi]) : `${BIBLE.books[ref.bi].name} ${ref.ci + 1}`;
    out.append(h("button", { class: "btn primary", id: "jumpRef", style: "align-self:flex-start", onclick: () => { rememberSearch(SH.q); goTo(ref.bi, ref.ci, ref.vi); }, text: `前往 ${label} →` }));
  }
  // a word starting with "-" leaves out verses that contain it
  const words = q.split(/\s+/).filter(Boolean), minus = words.filter(w => w.length > 1 && w[0] === "-").map(w => w.slice(1));
  q = words.filter(w => w[0] !== "-").join(" ");
  if (!q) { out.append(h("p", { class: "hint", text: "再加一個要找的詞，例如「平安 -平安祭」。" })); return; }
  const english = /[A-Za-z]/.test(q) && !ref;
  if (english && !KJV) {
    out.append(h("p", { class: "hint", text: "載入英文經文（KJV）中…" }));
    loadKJV().then(() => { if (SH.kind === "search") renderResults(out); })
      .catch(() => { out.replaceChildren(h("p", { class: "hint", text: "英文經文載入失敗，請稍後再試。" })); });
    return;
  }
  const hits = [], ql = q.toLowerCase(), no = minus.map(w => (english ? w.toLowerCase() : zh(w)));
  q = zh(q);
  if (english) {
    KJV.books.forEach((b, bi) => b.forEach((ch, ci) => ch.forEach((t, i) => {
      const tl = t.toLowerCase(); if (ql.split(/\s+/).filter(Boolean).every(w => tl.includes(w)) && !no.some(w => tl.includes(w))) { const vi = findVi(bi, ci, i + 1); if (vi >= 0 && !(hits.length && hits[hits.length - 1][0] === bi && hits[hits.length - 1][1] === ci && hits[hits.length - 1][2] === vi)) hits.push([bi, ci, vi, i + 1]); }
    })));
  } else {
    const terms = q.split(/\s+/).filter(Boolean);
    BIBLE.books.forEach((b, bi) => b.chapters.forEach((ch, ci) => ch.forEach(([, t], vi) => { if (terms.every(w => t.includes(w)) && !no.some(w => t.includes(w))) hits.push([bi, ci, vi]); })));
  }
  const ot = hits.filter(x => x[0] < OT_END).length, nt = hits.length - ot;
  if (!hits.length) { if (!ref) out.append(h("p", { class: "hint", text: `找不到「${q}」。試試較短的詞${english ? "，或檢查英文拼字" : ""}。` })); return; }
  // search range: everything, one group of books, or one book
  const sc = SH.scope || "all", inScope = (b) => sc === "all" || (sc[0] === "g" ? b >= GROUPS[+sc.slice(2)].from && b <= GROUPS[+sc.slice(2)].to : b === +sc.slice(2));
  const scopeSel = h("select", { id: "scope", "aria-label": "搜尋範圍" }, h("option", { value: "all", text: "全部書卷", selected: sc === "all" }),
    h("optgroup", { label: "分類" }, ...GROUPS.map((g, i) => { const n = hits.filter(x => x[0] >= g.from && x[0] <= g.to).length; return h("option", { value: "g:" + i, text: `${g.name}（${n}）`, selected: sc === "g:" + i, disabled: !n }); })),
    h("optgroup", { label: "書卷" }, ...BIBLE.books.map((b, i) => { const n = hits.filter(x => x[0] === i).length; return n ? h("option", { value: "b:" + i, text: `${b.name}（${n}）`, selected: sc === "b:" + i }) : null; })));
  scopeSel.addEventListener("change", () => { SH.scope = scopeSel.value; SH.filter = "all"; renderResults(out); });
  out.append(h("label", { class: "f", style: "flex-direction:row;align-items:center;gap:10px" }, "範圍", scopeSel));
  const f = SH.filter, scoped = hits.filter(x => inScope(x[0])), shown = scoped.filter(x => f === "all" || (f === "ot" ? x[0] < OT_END : x[0] >= OT_END));
  if (sc !== "all") { out.append(h("p", { class: "muted small", style: "margin:0", text: `在${scopeSel.selectedOptions[0] ? scopeSel.selectedOptions[0].text.replace(/（\d+）$/, "") : "此範圍"}找到 ${scoped.length} 筆` })); }
  if (sc === "all") out.append(h("div", { class: "filters" },
    ...[["all", `全部 ${hits.length}`], ["ot", `舊約 ${ot}`], ["nt", `新約 ${nt}`]].map(([k, label]) =>
      h("button", { "aria-pressed": String(f === k), onclick: () => { SH.filter = k; renderResults(out); }, text: label }))));
  const limit = SH.limit || 200;
  if (scoped.length > 1) out.append(h("div", { class: "row", style: "gap:6px" },
    h("button", { class: "amen", id: "distBtn", "aria-expanded": String(!!SH.dist), onclick: () => { SH.dist = !SH.dist; renderResults(out); }, text: SH.dist ? "收起分佈" : "看各卷分佈" }),
    h("button", { class: "amen", id: "copyHits", onclick: () => copyText(shown.slice(0, 100).map(([bi, ci, vi]) => `${refStr(bi, ci, [vi])}　${BIBLE.books[bi].chapters[ci][vi][1]}`).join("\n"), `已複製 ${Math.min(100, shown.length)} 節`), text: "複製結果" })));
  if (SH.dist && scoped.length > 1) {
    const per = new Map(); for (const [bi] of scoped) per.set(bi, (per.get(bi) || 0) + 1);
    const max = Math.max(...per.values());
    out.append(h("div", { class: "dist" }, ...[...per].map(([bi, n]) => h("button", { onclick: () => { SH.scope = "b:" + bi; SH.filter = "all"; SH.dist = false; renderResults(out); } },
      h("span", { text: BIBLE.books[bi].name }), h("span", { class: "d-bar" }, h("i", { style: `width:${n / max * 100}%` })), h("span", { class: "muted", text: n })))));
  }
  const list = h("div", {});
  const marked = (text, needle, ci_) => {
    const span = h("span", {}), re = new RegExp(needle.split(/\s+/).filter(Boolean).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") || "$^", ci_ ? "gi" : "g");
    let last = 0;
    for (const m of text.matchAll(re)) { span.append(text.slice(last, m.index), h("mark", { text: m[0] })); last = m.index + m[0].length; }
    span.append(text.slice(last));
    return span;
  };
  let lastBook = -1;
  for (const [bi, ci, vi, ev] of shown.slice(0, limit)) {
    if (bi !== lastBook) { lastBook = bi; list.append(h("div", { class: "gh res-h", text: `${BIBLE.books[bi].name}・${shown.filter(x => x[0] === bi).length} 節` })); }
    const zh = BIBLE.books[bi].chapters[ci][vi][1];
    if (english) {
      const en = KJV.books[bi][ci][ev - 1];
      list.append(h("button", { class: "res", onclick: () => { rememberSearch(SH.q); goTo(bi, ci, vi); } }, h("b", { text: `${BIBLE.books[bi].name} ${ci + 1}:${ev}` }),
        h("span", { class: "en", lang: "en", style: "font-size:.95rem;color:var(--ink)" }, marked(en, q, true)), h("span", { class: "muted small", style: "display:block;margin-top:2px", text: zh })));
    } else {
      list.append(h("button", { class: "res", onclick: () => { rememberSearch(SH.q); goTo(bi, ci, vi); } }, h("b", { text: refStr(bi, ci, [vi]) }), marked(zh, q, false)));
    }
  }
  out.append(list);
  for (const f of EXT.results) f(out, q);
  if (shown.length > limit) out.append(h("button", { class: "btn", id: "moreHits", style: "width:100%;margin-top:10px", onclick: () => { SH.limit = limit + 200; renderResults(out); }, text: `再顯示 ${Math.min(200, shown.length - limit)} 筆（共 ${shown.length} 筆）` }));
}

/* ----- plan designer ----- */
const fullItem = (b) => ({ b, from: 1, to: nCh(b) });
const itemsOf = (from, to, skip = []) => range(from, to).filter(b => !skip.includes(b)).map(fullItem);
const TEMPLATES = [
  { key: "blank", name: "空白", sub: "從頭自己排", make: () => ({ name: "", days: 30, tracks: [{ name: "讀經", items: [] }] }) },
  { key: "nt90", name: "新約 90 天", sub: "每天約 3 章", make: () => ({ name: "新約 90 天", days: 90, tracks: [{ name: "新約", items: itemsOf(OT_END, 65) }] }) },
  { key: "gos30", name: "四福音 30 天", sub: "耶穌的生平", make: () => ({ name: "四福音 30 天", days: 30, tracks: [{ name: "福音書", items: itemsOf(39, 42) }] }) },
  { key: "ps30", name: "詩篇 30 天", sub: "每天 5 篇", make: () => ({ name: "詩篇 30 天", days: 30, tracks: [{ name: "詩篇", items: [fullItem(18)] }] }) },
  { key: "year", name: "整本聖經一年", sub: "舊約＋新約＋詩箴", make: () => ({ name: "一年讀完聖經", days: 365, tracks: [
    { name: "舊約", items: itemsOf(0, OT_END - 1, [18, 19]) }, { name: "新約", items: itemsOf(OT_END, 65) }, { name: "詩篇箴言", items: [fullItem(18), fullItem(19)] }] }) },
  { key: "ot", name: "舊約一年", sub: "每天約 3 章", make: () => ({ name: "舊約一年", days: 365, tracks: [{ name: "舊約", items: itemsOf(0, OT_END - 1) }] }) },
  { key: "prov31", name: "箴言 31 天", sub: "每天一章", make: () => ({ name: "箴言 31 天", days: 31, tracks: [{ name: "箴言", items: [fullItem(19)] }] }) },
  { key: "pspr", name: "詩篇＋箴言", sub: "五個月", make: () => ({ name: "詩篇與箴言", days: 150, tracks: [{ name: "詩篇", items: [fullItem(18)] }, { name: "箴言", items: [fullItem(19)] }] }) },
  { key: "ntps", name: "新約＋詩篇一年", sub: "兩條讀經線", make: () => ({ name: "一年讀新約與詩篇", days: 365, tracks: [{ name: "新約", items: itemsOf(OT_END, 65) }, { name: "詩篇", items: [fullItem(18)] }] }) },
];
let DZ = null;
function openDesigner(p, opts = {}) {
  clearSel();
  if (p && opts.copy) DZ = { editId: null, name: (p.name + "（副本）").slice(0, 30), startDate: S.today, days: p.days, readDays: [...p.readDays], tracks: clone(p.tracks), overrides: clone(p.overrides || {}), tpl: null, desc: p.desc || "", tone: p.tone, balance: p.balance, skip: [...(p.skip || [])] };
  else if (p) DZ = { desc: p.desc || "", tone: p.tone, balance: p.balance, skip: [...(p.skip || [])], editId: p.id, legacy: !!p.legacy, createdBy: p.createdBy, createdAt: p.createdAt, name: p.name, startDate: p.startDate, days: p.days, readDays: [...p.readDays], tracks: clone(p.tracks), overrides: clone(p.overrides || {}), tpl: null };
  else { DZ = { editId: null, startDate: S.today, readDays: [...ALL_DAYS], overrides: {}, tpl: "nt90", ...TEMPLATES[1].make() }; }
  DZ.view = "main"; DZ.addTo = null; DZ.editDay = null; DZ.openItem = null; DZ.showAll = false; DZ.confirmSave = false;
  SH.kind = "designer"; renderSheet(true);
}
function dzPlan() { return { id: DZ.editId || "draft", name: DZ.name, desc: (DZ.desc || "").trim().slice(0, 300), tone: TONES[DZ.tone] ? DZ.tone : "lake", balance: DZ.balance === "time" ? "time" : "chapters", skip: [...new Set(DZ.skip || [])].sort(), startDate: DZ.startDate, days: Math.max(1, DZ.days | 0), readDays: DZ.readDays, tracks: DZ.tracks, overrides: DZ.overrides }; }
function dzRerender() { renderSheet(); }
function closeDesigner() { DZ = null; closeSheet(); }
function designerSheet(enter) {
  if (DZ.view === "add") return dzAddBooks(enter);
  if (DZ.view === "day") return dzEditDay(enter);
  const p = dzPlan(), dates = planDates(p), end = dates[dates.length - 1] || DZ.startDate;
  const body = h("div", { class: "wrap dz" });

  if (!DZ.editId) {
    const tpl = h("div", { class: "tpl", role: "group", "aria-label": "範本" });
    for (const t of TEMPLATES) tpl.append(h("button", { "aria-pressed": String(DZ.tpl === t.key), onclick: () => { Object.assign(DZ, t.make(), { tpl: t.key, overrides: {} }); dzRerender(); } }, h("b", { text: t.name }), h("small", { text: t.sub })));
    body.append(h("section", { class: "dz-sec" }, h("h3", {}, "從範本開始", h("small", { text: "選了之後都還能改" })), tpl));
  }

  const nameIn = h("input", { type: "text", id: "dzName", maxlength: "30", placeholder: "例如：小組一起讀新約", value: DZ.name || "" });
  nameIn.addEventListener("input", () => { DZ.name = nameIn.value; });
  const descIn = h("textarea", { class: "ta", id: "dzDesc", maxlength: "300", placeholder: "例如：每週六小組一起分享；讀不完也沒關係，重要的是一起讀。", style: "min-height:70px" });
  descIn.value = DZ.desc || "";
  descIn.addEventListener("input", () => { DZ.desc = descIn.value; });
  const tones = h("div", { class: "row", style: "gap:10px", role: "group", "aria-label": "顏色" },
    ...Object.entries(TONES).map(([k, label]) => h("button", { class: "tone-dot tone-" + k + ((DZ.tone || "lake") === k ? " on" : ""), "aria-pressed": String((DZ.tone || "lake") === k), "aria-label": label, title: label, onclick: () => { DZ.tone = k; dzRerender(); } })));
  body.append(h("section", { class: "dz-sec" }, h("h3", { text: "計劃名稱" }), nameIn,
    h("label", { class: "f" }, "計劃說明（可留空）", descIn),
    h("div", { class: "f muted small", style: "display:flex;align-items:center;gap:12px" }, "顏色", tones)));

  const startIn = h("input", { type: "date", id: "dzStart", value: DZ.startDate });
  startIn.addEventListener("change", () => { if (startIn.value) { DZ.startDate = startIn.value; dzRerender(); } });
  const daysIn = h("input", { type: "number", id: "dzDays", min: "1", max: "2000", inputmode: "numeric", value: String(DZ.days), style: "border:1px solid var(--line);background:var(--bg);border-radius:10px;padding:10px 12px;min-height:44px;width:100%" });
  daysIn.addEventListener("change", () => { const n = Math.max(1, Math.min(2000, parseInt(daysIn.value, 10) || 1)); DZ.days = n; dzRerender(); });
  const endIn = h("input", { type: "date", id: "dzEnd", value: end, min: DZ.startDate });
  endIn.addEventListener("change", () => { if (endIn.value && endIn.value >= DZ.startDate) { DZ.days = Math.max(1, countReadDays(DZ.startDate, endIn.value, DZ.readDays, DZ.skip)); dzRerender(); } });
  body.append(h("section", { class: "dz-sec" }, h("h3", {}, "日期與長度", h("small", { text: "天數和結束日期改一個就好" })),
    h("label", { class: "f" }, "開始日期", startIn),
    h("div", { class: "two" }, h("label", { class: "f" }, "讀經天數", daysIn), h("label", { class: "f" }, "結束日期", endIn))));

  const wd = h("div", { class: "wd", role: "group", "aria-label": "讀經日" });
  for (const d of [1, 2, 3, 4, 5, 6, 0]) {
    const on = DZ.readDays.includes(d);
    wd.append(h("button", { "aria-pressed": String(on), "aria-label": "週" + WD[d], onclick: () => {
      if (on && DZ.readDays.length === 1) { toast("至少要留一天讀經"); return; }
      DZ.readDays = on ? DZ.readDays.filter(x => x !== d) : [...DZ.readDays, d].sort(); dzRerender();
    }, text: WD[d] }));
  }
  body.append(h("section", { class: "dz-sec" }, h("h3", {}, "讀經日", h("small", { text: readDaysText(DZ.readDays) + "・沒選的日子休息" })), wd));
  const skipIn = h("input", { type: "date", id: "dzSkip", min: DZ.startDate, "aria-label": "加入要跳過的日期" });
  const skips = (DZ.skip || []);
  body.append(h("section", { class: "dz-sec" }, h("h3", {}, "跳過的日期", h("small", { text: "例如連假、營會，這些天不排進度" })),
    skips.length ? h("div", { class: "chiplist" }, ...skips.map(d => h("span", {}, fmtMDW(d), h("button", { "aria-label": "移除", onclick: () => { DZ.skip = skips.filter(x => x !== d); dzRerender(); } }, "×")))) : null,
    h("div", { class: "addrow" }, skipIn, h("button", { class: "btn", id: "dzSkipAdd", onclick: () => { if (skipIn.value && !skips.includes(skipIn.value)) { DZ.skip = [...skips, skipIn.value].sort(); dzRerender(); } }, text: "加入" }))));
  const balSeg = h("div", { class: "seg", role: "group", "aria-label": "平均方式" }, ...[["chapters", "依章數"], ["time", "依閱讀時間"]].map(([k, label]) =>
    h("button", { "aria-pressed": String((DZ.balance || "chapters") === k), onclick: () => { DZ.balance = k; dzRerender(); }, text: label })));
  body.append(h("section", { class: "dz-sec" }, h("h3", {}, "每天怎麼分", h("small", { text: "依閱讀時間：長章節（如詩篇 119）會單獨一天" })), balSeg));

  const tsec = h("section", { class: "dz-sec" }, h("h3", {}, "讀經線", h("small", { text: "每條線每天各讀一段" })));
  const tr = planTracks(p);
  DZ.tracks.forEach((t, ti) => {
    const box = h("div", { class: "track" });
    const tn = h("input", { type: "text", maxlength: "12", value: t.name || "", placeholder: "線的名稱，例如：舊約", "aria-label": "讀經線名稱" });
    tn.addEventListener("input", () => { t.name = tn.value; });
    tn.addEventListener("change", dzRerender);
    box.append(h("div", { class: "th" }, tn,
      DZ.tracks.length > 1 && h("button", { class: "mini", "aria-label": "刪除這條讀經線", onclick: () => { DZ.tracks.splice(ti, 1); dzRerender(); } }, svg(ICON.trash))));
    const n = tr[ti] ? tr[ti].list.length : 0;
    box.append(h("div", { class: "stat", text: n ? `${t.items.length} 卷・${n} 章・平均每天 ${(n / p.days).toFixed(n / p.days >= 10 ? 0 : 1)} 章` : "還沒有書卷" }));
    const LIMIT = 5, expanded = DZ.expand && DZ.expand[ti];
    t.items.forEach((it, ii) => {
      const b = BIBLE.books[it.b]; if (!b) return;
      if (!expanded && t.items.length > LIMIT + 1 && ii >= LIMIT && DZ.openItem !== ti + ":" + ii) return;
      const whole = it.from <= 1 && it.to >= nCh(it.b), open = DZ.openItem === ti + ":" + ii;
      box.append(h("div", { class: "bitem" },
        h("button", { class: "nm", "aria-expanded": String(open), onclick: () => { DZ.openItem = open ? null : ti + ":" + ii; dzRerender(); } },
          b.name, h("small", { text: whole ? `全卷 ${nCh(it.b)} ${unitOf(it.b)}` : `第 ${it.from}–${it.to} ${unitOf(it.b)}` })),
        h("button", { class: "mini", "aria-label": "往上移", disabled: ii === 0, onclick: () => { [t.items[ii - 1], t.items[ii]] = [t.items[ii], t.items[ii - 1]]; DZ.openItem = null; dzRerender(); } }, svg(ICON.up)),
        h("button", { class: "mini", "aria-label": "往下移", disabled: ii === t.items.length - 1, onclick: () => { [t.items[ii + 1], t.items[ii]] = [t.items[ii], t.items[ii + 1]]; DZ.openItem = null; dzRerender(); } }, svg(ICON.dn)),
        h("button", { class: "mini", "aria-label": "移除", onclick: () => { t.items.splice(ii, 1); DZ.openItem = null; dzRerender(); } }, svg(ICON.close))));
      if (open) {
        const mkSel = (val, onch) => { const s = h("select", {}); for (let c = 1; c <= nCh(it.b); c++) s.append(h("option", { value: String(c), text: String(c), selected: c === val })); s.addEventListener("change", () => onch(+s.value)); return s; };
        box.append(h("div", { class: "rng" }, "從第", mkSel(it.from, (v) => { it.from = v; if (it.to < v) it.to = v; dzRerender(); }), unitOf(it.b) + "到第",
          mkSel(it.to, (v) => { it.to = v; if (it.from > v) it.from = v; dzRerender(); }), unitOf(it.b),
          !whole && h("button", { class: "btn ghost sm", onclick: () => { it.from = 1; it.to = nCh(it.b); dzRerender(); }, text: "全卷" })));
      }
    });
    if (t.items.length > LIMIT + 1) box.append(h("button", { class: "btn ghost sm", style: "align-self:flex-start", onclick: () => { DZ.expand = { ...(DZ.expand || {}), [ti]: !expanded }; dzRerender(); },
      text: expanded ? "收起" : `展開全部 ${t.items.length} 卷（可調整順序和章節）` }));
    box.append(h("button", { class: "dashed", onclick: () => { DZ.view = "add"; DZ.addTo = ti; SH.keepScroll = false; dzRerender(); } }, "＋ 加入書卷"));
    tsec.append(box);
  });
  tsec.append(h("button", { class: "btn", onclick: () => { DZ.tracks.push({ name: "", items: [] }); dzRerender(); } }, "＋ 再加一條讀經線"));
  body.append(tsec);

  // preview
  const pv = h("div", { class: "pv" }), N = dates.length, show = DZ.showAll ? N : Math.min(N, 10);
  for (let d = 0; d < show; d++) {
    const lines = dayLines(p, d), adjusted = !!DZ.overrides[d];
    pv.append(h("button", { onclick: () => { DZ.view = "day"; DZ.editDay = d; SH.keepScroll = false; dzRerender(); } },
      h("span", { class: "d" }, `第 ${d + 1} 天`, h("br"), fmtMDW(dates[d]), h("br"), h("span", { style: "opacity:.8", text: `約 ${readMinutes(dayFlat(p, d))} 分` })),
      h("span", { class: "c" }, ...lines.map((l, i) => h("div", {}, l.tag ? h("small", { text: l.tag }) : null, l.text, i === 0 && adjusted ? h("span", { class: "adj", text: "已調整" }) : null))),
      h("span", { class: "muted", style: "flex:none" }, svg(ICON.chev))));
  }
  const nAdj = Object.keys(DZ.overrides).filter(k => +k < N).length;
  body.append(h("section", { class: "dz-sec" },
    h("h3", {}, "預覽與逐天調整", h("small", { text: `${fmtMD(DZ.startDate)} – ${fmtMD(end)}・共 ${N} 天` })),
    h("p", { class: "muted small", style: "margin:0", text: "點任何一天可以手動改那天要讀的章節。" }),
    nAdj ? h("div", { class: "row", style: "align-items:center" }, h("span", { class: "small", text: `已手動調整 ${nAdj} 天` }), h("button", { class: "btn ghost sm", onclick: () => { DZ.overrides = {}; dzRerender(); }, text: "全部還原" })) : null,
    h("div", { class: "card", style: "padding:6px 16px" }, pv),
    N > 10 && h("button", { class: "btn ghost", onclick: () => { DZ.showAll = !DZ.showAll; dzRerender(); }, text: DZ.showAll ? "收起" : `顯示全部 ${N} 天` })));

  const total = tr.reduce((n, t) => n + t.list.length, 0);
  const existing = DZ.editId && allPlans()[DZ.editId];
  const checked = existing ? membersOf(DZ.editId).filter(id => Object.keys(doneOf(DZ.editId, id)).length).length : 0;
  const save = () => {
    if (!total) { toast("請至少加入一卷書"); return; }
    if (existing && checked && !DZ.confirmSave) { DZ.confirmSave = true; dzRerender(); return; }
    commitDesigner();
  };
  const foot = h("div", { class: "rf" }, h("div", { class: "wrap", style: "flex-direction:column;align-items:stretch" },
    DZ.confirmSave ? h("div", { class: "confirm" },
      h("div", { text: `已經有 ${checked} 人在這個計劃打過卡。修改後每天的內容會改變，打卡紀錄會照「第幾天」保留。` }),
      h("div", { class: "row" }, h("button", { class: "btn danger", id: "dzConfirm", onclick: commitDesigner, text: "確定修改" }), h("button", { class: "btn", onclick: () => { DZ.confirmSave = false; dzRerender(); }, text: "再想想" }))) : null,
    h("div", { style: "display:flex;gap:10px" },
      h("button", { class: "btn", onclick: closeDesigner, text: "取消" }),
      h("button", { class: "btn primary", id: "dzSave", style: "flex:1", disabled: !total || !S.canWrite, onclick: save, text: DZ.editId ? "儲存修改" : `建立計劃・${N} 天` }))));
  return sheetShell(DZ.editId ? "編輯計劃" : "設計讀經計劃", h("div", { class: "body" }, body), { enter, foot, onClose: closeDesigner });
}
function dzAddBooks(enter) {
  const t = DZ.tracks[DZ.addTo];
  const has = (b) => t.items.some(it => it.b === b);
  const body = h("div", { class: "wrap", style: "display:flex;flex-direction:column;gap:14px" });
  body.append(h("p", { class: "muted small", style: "margin:0", text: `加到「${t.name || "這條讀經線"}」・點書卷加入，再點一次移除。會照你點的順序排，之後也能調整。` }));
  const quick = h("div", { class: "quick" });
  for (const g of GROUPS) {
    const ids = range(g.from, g.to), on = ids.every(has);
    quick.append(h("button", { "aria-pressed": String(on), onclick: () => { if (on) t.items = t.items.filter(it => !ids.includes(it.b)); else for (const b of ids) if (!has(b)) t.items.push(fullItem(b)); dzRerender(); }, text: g.name }));
  }
  body.append(h("div", {}, h("div", { class: "gh", text: "整組加入" }), quick));
  for (const g of GROUPS) {
    if (g.from === 0 || g.from === OT_END) body.append(h("h3", { style: "margin-top:4px", text: g.from === 0 ? "舊約" : "新約" }));
    const grid = h("div", { class: "bgrid" });
    for (const b of range(g.from, g.to)) grid.append(h("button", { "aria-pressed": String(has(b)), onclick: () => { if (has(b)) t.items = t.items.filter(it => it.b !== b); else t.items.push(fullItem(b)); dzRerender(); }, text: BIBLE.books[b].name }));
    body.append(h("div", {}, h("div", { class: "gh", text: g.name }), grid));
  }
  const back = () => { DZ.view = "main"; DZ.addTo = null; SH.keepScroll = false; dzRerender(); };
  const foot = h("div", { class: "rf" }, h("div", { class: "wrap" }, h("button", { class: "btn primary", id: "dzAddDone", onclick: back, text: `完成・已選 ${t.items.length} 卷` })));
  return sheetShell("加入書卷", h("div", { class: "body" }, body), { enter, back, foot, onClose: back });
}
function dzEditDay(enter) {
  const p = dzPlan(), d = DZ.editDay, dates = planDates(p);
  const cur = dayFlat(p, d);
  const setList = (list) => { DZ.overrides = { ...DZ.overrides, [d]: list.map(c => [c.bi, c.ci]) }; dzRerender(); };
  const body = h("div", { class: "wrap", style: "display:flex;flex-direction:column;gap:16px" });
  body.append(h("div", {}, h("div", { class: "eyebrow", text: fmtLong(dates[d] || DZ.startDate) }), h("h2", { style: "font-size:1.4rem", text: `第 ${d + 1} 天要讀` })));
  const chips = h("div", { class: "chiplist" });
  cur.forEach((c, i) => chips.append(h("span", {}, `${BIBLE.books[c.bi].name} ${c.ci + 1}`,
    h("button", { "aria-label": "移除", onclick: () => { const l = cur.slice(); l.splice(i, 1); setList(l); } }, "×"))));
  body.append(cur.length ? chips : h("p", { class: "hint", text: "這天目前沒有章節（等於休息）。" }));
  // add chapter: book + chapter selects
  const bSel = h("select", { id: "dzBook", "aria-label": "書卷" });
  BIBLE.books.forEach((b, i) => bSel.append(h("option", { value: String(i), text: b.name, selected: i === (DZ.addBook ?? (cur[cur.length - 1]?.bi ?? 39)) })));
  const cSel = h("select", { id: "dzChap", "aria-label": "章" });
  const fillC = () => { cSel.replaceChildren(); for (let c = 1; c <= nCh(+bSel.value); c++) cSel.append(h("option", { value: String(c), text: "第 " + c + " " + unitOf(+bSel.value) })); };
  fillC(); bSel.addEventListener("change", () => { DZ.addBook = +bSel.value; fillC(); });
  body.append(h("div", { class: "dz-sec" }, h("h3", { text: "加入章節" }),
    h("div", { class: "addrow" }, bSel, cSel, h("button", { class: "btn", id: "dzAddChap", onclick: () => { setList([...cur, { bi: +bSel.value, ci: +cSel.value - 1 }]); } }, "加入"))));
  if (DZ.overrides[d]) body.append(h("div", { class: "row" }, h("button", { class: "btn ghost", onclick: () => { const o = { ...DZ.overrides }; delete o[d]; DZ.overrides = o; dzRerender(); }, text: "還原成自動排的內容" })));
  body.append(h("p", { class: "muted small", style: "margin:0", text: "手動調整只影響這一天，其他天不會自動重新分配。" }));
  const back = () => { DZ.view = "main"; DZ.editDay = null; SH.keepScroll = false; dzRerender(); };
  return sheetShell(`第 ${d + 1} 天`, h("div", { class: "body" }, body), { enter, back, onClose: back,
    foot: h("div", { class: "rf" }, h("div", { class: "wrap" }, h("button", { class: "btn primary", id: "dzDayDone", onclick: back, text: "完成" }))) });
}
function commitDesigner() {
  const p = dzPlan();
  const N = planDates(p).length, overrides = {};
  for (const [k, v] of Object.entries(DZ.overrides)) if (+k < N) overrides[k] = v;
  const isNew = !DZ.editId;
  const old = (DZ.editId && allPlans()[DZ.editId]) || {};   // the designer does not edit the notice or meeting time
  const plan = { ...p, notice: old.notice || "", meet: old.meet || null, extra: old.extra || null, id: DZ.editId || ("p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)), name: (DZ.name || "").trim() || "讀經計劃",
    tracks: DZ.tracks.filter(t => t.items.length).map((t, i) => ({ name: (t.name || "").trim() || (DZ.tracks.length > 1 ? `第 ${i + 1} 線` : "讀經"), items: t.items.map(it => ({ b: it.b, from: it.from, to: it.to })) })),
    overrides, createdBy: DZ.createdBy || S.meId, createdAt: DZ.createdAt || new Date().toISOString() };
  closeDesigner();
  savePlanDoc(plan).then(() => { if (isNew) joinPlan(plan.id); });
  if (isNew) { S.tab = "today"; S.detail = null; } else S.detail = plan.id;
  render(); window.scrollTo(0, 0);
  toast(isNew ? "計劃已建立" : "計劃已更新");
}

/* ---------- main views ---------- */
// Live updates can arrive in bursts (several collections at once): redraw once per frame for those.
let renderQueued = false;
function scheduleRender() { if (renderQueued) return; renderQueued = true; requestAnimationFrame(() => { renderQueued = false; render(); }); }
// If drawing a view ever fails, show a way out instead of a blank page.
function render() {
  try { renderInner(); }
  catch (e) {
    console.error(e);
    const v = $("view");
    v.replaceChildren(h("section", { class: "card", style: "align-items:flex-start" },
      h("h3", { text: "畫面出了點問題" }), h("p", { class: "muted small", style: "margin:0", text: "你的資料沒有遺失。可以換到別的分頁，或重新整理頁面。" }),
      h("div", { class: "row" }, h("button", { class: "btn primary", onclick: () => location.reload(), text: "重新整理" }), h("button", { class: "btn", onclick: () => { S.detail = null; S.tab = "today"; render(); }, text: "回到今天" }))));
  }
}
function renderInner() {
  for (const b of document.querySelectorAll("nav.tabs button")) b.setAttribute("aria-selected", String(b.dataset.tab === S.tab));
  renderHeader();
  const v = $("view"), keepY = window.scrollY;
  const ae = document.activeElement, focusId = ae && ae.tagName === "TEXTAREA" && ae.id.startsWith("compose") ? ae.id : null;
  const sel = focusId ? [ae.selectionStart, ae.selectionEnd] : null;
  setTimeout(() => {
    if (!focusId) return;
    const el = $(focusId);
    if (el && el !== document.activeElement) { el.focus({ preventScroll: true }); try { el.setSelectionRange(sel[0], sel[1]); } catch {} }
  }, 0);
  v.replaceChildren();
  if (!BIBLE) { v.append(h("div", { class: "skeleton", text: "載入經文中…" })); return; }
  refreshReaderThread();
  if (S.tab === "bible") { viewBible(v); window.scrollTo(0, keepY); return; }
  if (!S.plansLoaded) { v.append(h("div", { class: "skeleton", text: "載入中…" })); return; }
  if (S.mode === "local") v.append(h("div", { class: "banner", text: "本機模式：目前沒有連上共享資料，進度只存在這台裝置上。" }));
  if (S.stale) v.append(h("div", { class: "banner", text: "暫時連不上共享資料，畫面上的進度可能不是最新的。" }));
  if (S.tab === "today") viewToday(v);
  else if (S.tab === "plan") (S.detail && allPlans()[S.detail] ? viewPlanDetail(v, allPlans()[S.detail]) : viewPlans(v));
  else if (S.tab === "tools" && typeof viewTools === "function") viewTools(v);
  else viewFriends(v);
  window.scrollTo(0, keepY);
}

function heroCard(p) {
  const s = stats(p), st = s.st, done = doneOf(p.id), joined = isJoined(p.id) || S.mode === "local";
  const card = h("section", { class: "card today" });
  const lines = (d) => h("div", { class: "lines" }, ...dayLines(p, d).map(l => h("div", { class: "ln" }, l.tag ? h("small", { text: l.tag }) : null, h("span", { text: l.text }))));
  let main, sub = [], buttons = [];
  if (st.phase === "before") {
    main = h("div", {}, h("div", { class: "ref", text: `${st.wait} 天後開始` }), h("div", { class: "muted small", text: "第一天：" }), lines(0));
    buttons.push(h("button", { class: "btn", onclick: () => openReader(p.id, 0), text: "先看看" }));
  } else if (st.phase === "ended" && s.behind === 0) {
    main = h("div", { class: "ref", text: s.count === st.N ? "全部讀完了！" : "計劃已結束" });
    sub.push(h("span", { text: `完成 ${s.count} / ${st.N} 天` }));
  } else if (st.phase === "rest" || st.phase === "ended") {
    const nx = st.phase === "rest" ? st.next : null;
    main = h("div", {}, h("div", { class: "ref", text: st.phase === "rest" ? "今天休息" : "計劃已結束" }),
      nx != null ? h("div", { class: "muted small", text: `下次 ${fmtMDW(planDates(p)[nx])}：` }) : null, nx != null ? lines(nx) : null);
    if (s.behind) { const first = nextMissed(p, -1); buttons.push(h("button", { class: "btn primary", onclick: () => { R.catchup = true; openReader(p.id, first); }, text: s.behind > 1 ? `連續補讀 ${s.behind} 天` : `補讀第 ${first + 1} 天` })); }
  } else {
    const t = st.t;
    main = h("div", { class: "ref-lines" }, lines(t));
    main.querySelectorAll(".ln span").forEach(sp => { sp.style.fontFamily = "var(--font-display)"; sp.style.fontSize = dayLines(p, t).length > 1 ? "1.2rem" : "1.7rem"; sp.style.lineHeight = "1.4"; sp.style.letterSpacing = ".04em"; });
    buttons.push(h("button", { class: "btn primary", onclick: () => openReader(p.id, t), text: done[t] ? "再讀一次" : "開始讀經" }));
    if (joined) buttons.push(h("button", { class: "btn" + (done[t] ? " done" : ""), disabled: !S.canWrite, onclick: () => toggleDone(p.id, t, !done[t]), text: done[t] ? "已完成 ✓" : "標記完成" }));
    if (done[t]) buttons.push(h("button", { class: "btn ghost", id: "shareToday", onclick: () => shareCheckin(p, t), text: "分享" }));
  }
  if (st.phase === "read") sub.push(h("span", { text: `第 ${st.t + 1} 天 / ${st.N}` }));
  if (st.phase === "read") sub.push(h("span", { text: `約 ${readMinutes(dayFlat(p, st.t))} 分鐘` }));
  if (st.phase === "read" && st.t + 1 < st.N) { const nd = planDates(p)[st.t + 1]; card.dataset.next = `${nd === addDays(S.today, 1) ? "明天" : fmtMDW(nd)}：${dayLines(p, st.t + 1).map(l => l.text).join("；")}`; }
  if (s.streak) sub.push(h("span", { text: `連續 ${s.streak} 天` }));
  if (s.behind) sub.push(h("button", { style: "background:none;border:none;padding:0;color:inherit;text-decoration:underline;text-underline-offset:3px", onclick: () => { S.tab = "plan"; S.detail = p.id; render(); window.scrollTo(0, 0); }, text: `要補 ${s.behind} 天` }));
  card.append(h("div", { class: "hero-top" },
    h("div", {}, h("div", { class: "eyebrow tone-" + p.tone, text: p.name }), main, sub.length ? h("div", { class: "meta" }, ...sub) : null),
    h("div", { class: "ring", "aria-label": `已完成 ${s.pct}%` }, ringSvg(s.pct), h("b", { text: s.pct + "%" }))));
  if (buttons.length) card.append(h("div", { class: "row" }, ...buttons));
  if (card.dataset.next) card.append(h("div", { class: "muted small", style: "border-top:1px solid var(--line);padding-top:10px", text: card.dataset.next }));
  return card;
}
function viewToday(v) {
  const plans = sortedPlans(), mine = plans.filter(p => isJoined(p.id) || S.mode === "local"), others = plans.filter(p => !mine.includes(p));
  if (!plans.length) {
    v.append(h("section", { class: "card", style: "gap:14px" },
      h("div", { class: "eyebrow", text: "開始" }),
      h("h2", { text: "設計你們的讀經計劃" }),
      h("p", { class: "muted", style: "margin:0", text: "選範圍、天數、哪幾天讀，也可以分好幾條讀經線同時進行。朋友打開這個網頁就能加入。" }),
      h("div", { class: "row" }, h("button", { class: "btn primary", id: "newPlanCta", disabled: !S.canWrite, onclick: () => openDesigner(), text: "＋ 設計讀經計劃" }))));
  }
  const hour = new Date().getHours();
  const undone = mine.filter(p => { const st = planStatus(p); return st.phase === "read" && !doneOf(p.id)[st.t]; });
  if (hour >= 19 && undone.length && (isJoined(undone[0].id) || S.mode === "local")) v.append(h("div", { class: "nudge" },
    h("span", { text: hour >= 22 ? "夜深了，" : "晚安，" }), `今天的「${undone[0].name}」還沒讀完，`, h("b", { text: `約 ${readMinutes(dayFlat(undone[0], planStatus(undone[0]).t))} 分鐘` }), "就能讀完。"));
  const dueToday = mine.filter(p => planStatus(p).phase === "read");
  if (dueToday.length && dueToday.every(p => doneOf(p.id)[planStatus(p).t]) && (S.mode === "local" || dueToday.every(p => isJoined(p.id))))
    v.append(h("div", { class: "nudge", style: "text-align:center" }, h("b", { text: "今天的經文都讀完了。" }), " 願神的話在你心裡發光。"));
  for (const p of planOrder(mine)) {
    v.append(heroCard(p));
    const st = planStatus(p);
    if (st.phase === "read") {
      const n = notesForDay(p.id, st.t).length, open = S.openThread[p.id] ?? (mine.length === 1 && n > 0);
      if (open) v.append(threadCard(p, st.t, { title: mine.length > 1 ? `今天的分享・${p.name}` : "今天的分享" }));
      else v.append(h("section", { class: "card", style: "padding:12px 18px" }, h("button", { class: "threadbtn", onclick: () => { S.openThread[p.id] = true; render(); } }, h("span", { text: `今天的分享・${p.name}` }), h("span", { text: unreadCount(p.id) ? `${unreadCount(p.id)} 則新留言 ›` : n ? `${n} 則 ›` : "寫心得 ›" }))));
    }
  }
  if (S.mode === "shared" && mine.length) {
    const ids = [...new Set(mine.flatMap(p => membersOf(p.id)))];
    if (ids.length) {
      const faces = h("div", { class: "faces" });
      let n = 0;
      for (const id of ids.sort((a, b) => (b === S.meId) - (a === S.meId))) {
        const ok = mine.filter(p => isJoined(p.id, id) && planStatus(p).phase === "read").every(p => stats(p, id).todayDone) && mine.some(p => isJoined(p.id, id) && planStatus(p).phase === "read");
        if (ok) n++;
        faces.append(h("div", { class: "face" + (ok ? " ok" : "") }, h("div", { class: "ring" }, avatar(id), ok && h("span", { class: "tick", text: "✓" })), h("span", { text: id === S.meId ? "你" : displayName(id) })));
      }
      const wk = weekSummary();
      const openPrayers = mine.reduce((n2, p) => n2 + prayersOf(p.id).filter(x => !x.answered && x.author !== S.meId && !whoMarked("prayed", x.author, x.id).includes(S.meId)).length, 0);
      if (openPrayers) v.append(h("button", { class: "nudge", style: "text-align:left;border:none;width:100%", onclick: () => { S.tab = "plan"; S.detail = mine.find(p => prayersOf(p.id).some(x => !x.answered && x.author !== S.meId))?.id || null; render(); setTimeout(() => { const t = [...document.querySelectorAll(".thread h3")].find(x => x.textContent === "代禱事項"); if (t) t.scrollIntoView({ block: "start" }); }, 80); } },
        `朋友有 `, h("b", { text: openPrayers }), ` 項代禱事項還在等你的禱告 ›`));
      v.append(h("section", { class: "card" }, h("div", { class: "eyebrow", text: `今天 ${n} / ${ids.length} 人讀完` }), faces,
        wk.checks ? h("div", { class: "muted small", style: "border-top:1px solid var(--line);padding-top:10px" }, `這週（${fmtMD(wk.monday)} 起）${wk.people} 人一起讀了 `, h("b", { style: "color:var(--ink)", text: wk.chapters }), ` 章・打卡 ${wk.checks} 次`) : null));
    }
  }
  if (others.length) {
    const list = h("div", { class: "list" });
    for (const p of others) list.append(h("div", { class: "item" },
      h("button", { class: "grow", style: "text-align:left;background:none;border:none;padding:0", onclick: () => { S.tab = "plan"; S.detail = p.id; render(); window.scrollTo(0, 0); } },
        h("div", { class: "t", text: p.name }), h("div", { class: "s", text: `${planSummary(p)}・${membersOf(p.id).length} 人參加` })),
      h("button", { class: "btn sm primary", disabled: !S.canWrite, onclick: () => joinPlan(p.id), text: "加入" })));
    v.append(h("section", { class: "card" }, h("h3", { text: "其他計劃" }), list));
  }
  const vd = S.votdPick || verseOfDay();
  if (vd) {
    const [vb, vc, vv] = vd, verse = BIBLE.books[vb].chapters[vc][vv], en = S.en && KJV ? kjvFor(vb, vc, verse[0]) : null;
    v.append(h("section", { class: "card", id: "votd" },
      h("div", { class: "toprow" }, h("div", { class: "eyebrow", text: S.votdPick ? "隨機經文" : "今日經文" }),
        h("button", { class: "btn ghost sm", id: "votdShuffle", style: "min-height:28px;padding:2px 6px", onclick: () => { S.votdPick = randomVerse(S.votdPick || vd); render(); }, text: "換一節" })),
      h("div", { class: "votd-text", text: verse[1].replace(/^（[^）]*）/, "") }),
      en && en.length ? h("div", { class: "en", lang: "en", style: "font-size:1.05rem;margin-top:-4px", text: en.map(x => x[1]).join(" ") }) : null,
      h("div", { class: "toprow" }, h("span", { class: "muted small", text: "——" + refStr(vb, vc, [vv]) }),
        h("div", { class: "row", style: "gap:4px" },
          h("button", { class: "btn ghost sm", onclick: () => { const t = selText(vb, vc, [vv]); try { navigator.clipboard.writeText(t).then(() => toast("已複製今日經文"), () => showCopyDialog(t)); } catch { showCopyDialog(t); } }, text: "複製" }),
          h("button", { class: "btn ghost sm", id: "votdCard", onclick: () => openCard(vb, vc, [vv]), text: "圖卡" }),
          h("button", { class: "btn ghost sm", onclick: () => goTo(vb, vc, vv), text: "讀上下文 →" })))));
  }
  const hlKeys = Object.keys(MARKS.hl).map(unmk).filter(([b, c, x]) => BIBLE.books[b] && BIBLE.books[b].chapters[c] && BIBLE.books[b].chapters[c][x]);
  if (hlKeys.length >= 3) {
    const [hb, hc, hv] = hlKeys.sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2])[Math.floor(parseYmd(S.today) / 864e5) % hlKeys.length];
    v.append(h("section", { class: "card", id: "lookback" },
      h("div", { class: "eyebrow", text: "回顧你畫過的重點" }),
      h("div", { class: "votd-text hl-" + MARKS.hl[mk(hb, hc, hv)], style: "border-radius:6px;padding:2px 6px;margin:0 -6px", text: BIBLE.books[hb].chapters[hc][hv][1] }),
      h("div", { class: "toprow" }, h("span", { class: "muted small", text: "——" + refStr(hb, hc, [hv]) + "・" + hlName(MARKS.hl[mk(hb, hc, hv)]) }),
        h("button", { class: "btn ghost sm", onclick: () => goTo(hb, hc, hv), text: "打開 →" }))));
  }
  const { bi, ci } = S.pos;
  v.append(h("button", { class: "card plan-card", onclick: () => switchTab("bible") },
    h("div", { class: "eyebrow", text: "自由讀經" }),
    h("div", { class: "toprow" }, h("span", { style: "font-family:var(--font-display);font-size:1.2rem", text: `繼續讀 ${BIBLE.books[bi].name} ${ci + 1}` }), h("span", { class: "muted", text: "→" })),
    h("div", { class: "muted small", text: (readingStreak() > 1 ? `連續讀經 ${readingStreak()} 天・` : "") + (readTotal() ? `整本聖經已讀 ${readTotal()} / 1189 章・點這裡看閱讀紀錄 ›` : "閱讀紀錄：標記你讀過哪些章 ›"), onclick: (e) => { e.stopPropagation(); openRecord(); }, style: "cursor:pointer" })));
  for (const f of EXT.today) f(v, mine);
}

function dayRow(p, i, done) {
  const st = planStatus(p), date = planDates(p)[i];
  const isToday = st.phase === "read" && st.t === i, late = i < st.past && !done[i];
  const talk = notesForDay(p.id, i).length;
  return h("button", { class: "item", onclick: () => openReader(p.id, i) },
    h("span", { class: "dot " + (done[i] ? "on" : late ? "late" : isToday ? "now" : ""), text: done[i] ? "✓" : "" }),
    h("span", { class: "daynum", text: `第${i + 1}天` }),
    h("span", { class: "grow" }, ...dayLines(p, i).map(l => h("div", { class: "t" }, l.tag ? h("small", { class: "muted", style: "font-weight:400;margin-right:6px", text: l.tag }) : null, l.text)),
      h("div", { class: "s", text: fmtMDW(date) + (p.overrides && p.overrides[i] ? "・已調整" : "") })),
    talk ? h("span", { class: "chip talk", "aria-label": `${talk} 則留言`, text: `留言 ${talk}` }) : null,
    isToday ? h("span", { class: "chip", text: "今天" }) : (late ? h("span", { class: "chip warn", text: "未讀" }) : null));
}
function viewPlans(v) {
  const plans = sortedPlans();
  v.append(h("div", { class: "toprow" }, h("h2", { style: "font-size:1.5rem", text: "讀經計劃" }),
    h("div", { class: "row", style: "gap:4px" }, h("button", { class: "btn ghost sm", id: "importCode", disabled: !S.canWrite, onclick: importPlanCode, text: "匯入代碼" }),
      h("button", { class: "btn primary", id: "newPlan", disabled: !S.canWrite, onclick: () => openDesigner() }, "＋ 設計新計劃"))));
  if (!plans.length) v.append(h("section", { class: "card" }, h("p", { class: "muted", style: "margin:0", text: "還沒有計劃。按「設計新計劃」開始，可以從範本挑一個再改。" })));
  const ended = plans.filter(p => planStatus(p).phase === "ended" && !stats(p).behind), active = plans.filter(p => !ended.includes(p));
  const card = (p) => {
    const joined = isJoined(p.id) || S.mode === "local", s = stats(p), dates = planDates(p);
    return h("button", { class: "card plan-card tone-" + p.tone, onclick: () => { S.detail = p.id; render(); window.scrollTo(0, 0); } },
      h("div", { class: "toprow" }, h("span", { class: "nm" }, h("i", { class: "tdot" }), p.name), h("span", { class: "row", style: "gap:6px" }, unreadCount(p.id) ? h("span", { class: "chip warn", text: `${unreadCount(p.id)} 則新留言` }) : null, joined ? h("span", { class: "chip", text: "已加入" }) : h("span", { class: "chip talk", text: "未加入" }))),
      h("div", { class: "muted small", text: planSummary(p) }),
      h("div", { class: "muted small", text: `${fmtMD(p.startDate)} – ${fmtMD(dates[dates.length - 1] || p.startDate)}・${readDaysText(p.readDays)}・${membersOf(p.id).length} 人參加` }),
      joined ? h("div", { class: "bar" }, h("i", { style: `width:${s.pct}%` })) : null);
  };
  for (const p of active) v.append(card(p));
  if (ended.length) {
    v.append(h("button", { class: "threadbtn", style: "padding:8px 4px", onclick: () => { S.showEnded = !S.showEnded; render(); } }, h("span", { text: `已結束的計劃（${ended.length}）` }), h("span", { text: S.showEnded ? "收起" : "展開 ›" })));
    if (S.showEnded) for (const p of ended) v.append(card(p));
  }
}
// A month calendar of the plan: read days filled, missed days marked, rest days faded; tap a reading day to open it.
S.cal = {};
function calendarCard(p) {
  const dates = planDates(p), N = dates.length, done = doneOf(p.id), idx = new Map(dates.map((d, i) => [d, i]));
  const first = dates[0].slice(0, 7), lastM = dates[N - 1].slice(0, 7);
  let month = S.cal[p.id];
  if (!month) { month = S.today.slice(0, 7); if (month < first) month = first; if (month > lastM) month = lastM; }
  const [y, m] = month.split("-").map(Number);
  const shift = (n) => { const d = new Date(Date.UTC(y, m - 1 + n, 1)); S.cal[p.id] = d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0"); render(); };
  const grid = h("div", { class: "cal", role: "grid" });
  const sun = store("bp.weekStart") === "sun";
  for (const w of (sun ? ["日", "一", "二", "三", "四", "五", "六"] : ["一", "二", "三", "四", "五", "六", "日"])) grid.append(h("span", { class: "wk", text: w }));
  const startW = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + (sun ? 0 : 6)) % 7, daysIn = new Date(Date.UTC(y, m, 0)).getUTCDate();
  for (let i = 0; i < startW; i++) grid.append(h("span"));
  let doneN = 0, dueN = 0;
  for (let d = 1; d <= daysIn; d++) {
    const ds = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`, k = idx.get(ds);
    if (k == null) { grid.append(h("span", { class: "c off", text: d, "aria-label": `${m}/${d} 沒有排讀經` })); continue; }
    const isDone = !!done[k], past = ds < S.today && k >= fromOf(p.id), isToday = ds === S.today;
    if (ds <= S.today) { dueN++; if (isDone) doneN++; }
    grid.append(h("button", { class: "c" + (isDone ? " done" : past ? " miss" : "") + (isToday ? " today" : ""), "aria-label": `${m}/${d}・第 ${k + 1} 天・${isDone ? "已讀" : past ? "未讀" : "還沒到"}`, onclick: () => openReader(p.id, k), text: d }));
  }
  return h("section", { class: "card" },
    h("div", { class: "toprow" },
      h("button", { class: "icon", "aria-label": "上個月", disabled: month <= first, onclick: () => shift(-1) }, svg(ICON.back)),
      h("div", { style: "text-align:center" }, h("div", { style: "font-family:var(--font-display);font-size:1.08rem;letter-spacing:.06em", text: `${y} 年 ${m} 月` }),
        dueN ? h("div", { class: "muted small", text: `這個月讀了 ${doneN} / ${dueN} 天` }) : null),
      h("button", { class: "icon", "aria-label": "下個月", disabled: month >= lastM, onclick: () => shift(1) }, svg(ICON.chev))),
    grid);
}
function viewPlanDetail(v, p) {
  const joined = isJoined(p.id) || S.mode === "local", s = stats(p), done = doneOf(p.id), dates = planDates(p), N = dates.length;
  v.append(h("button", { class: "btn ghost", style: "align-self:flex-start;padding-left:0", onclick: () => { S.detail = null; S.confirm = null; render(); window.scrollTo(0, 0); } }, "← 全部計劃"));
  const actions = h("div", { class: "row" });
  if (!joined && S.mode === "shared") actions.append(h("button", { class: "btn primary", disabled: !S.canWrite, onclick: () => joinPlan(p.id), text: "加入這個計劃" }));
  if (S.canWrite) actions.append(h("button", { class: "btn", id: "editPlan", onclick: () => openDesigner(p), text: "編輯計劃" }));
  if (S.canWrite) actions.append(h("button", { class: "btn ghost", id: "copyPlan", onclick: () => openDesigner(p, { copy: true }), text: "複製成新計劃" }));
  actions.append(h("button", { class: "btn ghost", id: "calPlan", onclick: () => exportCalendar(p), text: "匯出到行事曆" }));
  actions.append(h("button", { class: "btn ghost", id: "codePlan", onclick: () => sharePlanCode(p), text: "分享計劃代碼" }));
  if (joined) actions.append(h("button", { class: "btn ghost", id: "progressCard", onclick: () => openProgressCard(p), text: "進度圖卡" }));
  if (joined && S.mode === "shared") actions.append(h("button", { class: "btn ghost", onclick: () => { S.confirm = "leave:" + p.id; render(); }, text: "退出" }));
  if (canManage(p)) actions.append(h("button", { class: "btn ghost", style: "color:var(--warn)", onclick: () => { S.confirm = "del:" + p.id; render(); }, text: "刪除計劃" }));
  const card = h("section", { class: "card" },
    h("div", { class: "eyebrow", text: `${fmtFull(p.startDate)} 開始・${readDaysText(p.readDays)}` }),
    h("h2", { class: "tone-" + p.tone }, h("i", { class: "tdot", style: "width:10px;height:10px;margin-right:10px;vertical-align:.12em" }), p.name),
    p.desc ? h("p", { style: "margin:0;color:var(--ink-2);line-height:1.8;white-space:pre-wrap", text: p.desc }) : null,
    h("div", { class: "muted small", text: `${planSummary(p)}・到 ${fmtFull(dates[N - 1] || p.startDate)}` }),
    p.tracks.length > 1 ? h("div", { class: "muted small", text: "讀經線：" + p.tracks.map(t => `${t.name}（${t.items.map(it => BIBLE.books[it.b]?.name).filter(Boolean).slice(0, 3).join("、")}${t.items.length > 3 ? "…" : ""}）`).join("；") }) : null,
    joined ? h("div", {},
      h("div", { style: "display:flex;justify-content:space-between;align-items:baseline;font-variant-numeric:tabular-nums;margin-bottom:6px" },
        h("span", { style: "font-family:var(--font-display);font-size:1.4rem", text: `${s.count} / ${N} 天` }), h("span", { class: "muted", text: s.pct + "%" + (s.behind ? `・要補 ${s.behind} 天` : "") })),
      h("div", { class: "bar" }, h("i", { style: `width:${s.pct}%` })),
      s.behind && S.canWrite ? h("button", { class: "btn ghost sm", style: "padding-left:0;margin-top:4px", onclick: () => { S.confirm = "markall:" + p.id; render(); }, text: `我在別處讀過了，把落後的 ${s.behind} 天標記完成` }) : null) : null,
    actions);
  if (S.confirm === "markall:" + p.id) card.append(h("div", { class: "confirm" }, h("div", { text: `把第 1 天到昨天還沒打卡的 ${s.behind} 天都標記為已完成？` }),
    h("div", { class: "row" }, h("button", { class: "btn primary", id: "confirmMarkAll", onclick: () => markAllMissed(p), text: "標記完成" }), h("button", { class: "btn", onclick: () => { S.confirm = null; render(); }, text: "取消" }))));
  if (S.confirm === "leave:" + p.id) card.append(h("div", { class: "confirm" }, h("div", { text: "退出後你在這個計劃的打卡紀錄會刪除。確定嗎？" }),
    h("div", { class: "row" }, h("button", { class: "btn danger", onclick: () => leavePlan(p.id), text: "確定退出" }), h("button", { class: "btn", onclick: () => { S.confirm = null; render(); }, text: "取消" }))));
  if (S.confirm === "del:" + p.id) card.append(h("div", { class: "confirm" }, h("div", { text: `刪除「${p.name}」後，所有人都看不到這個計劃，無法復原。確定嗎？` }),
    h("div", { class: "row" }, h("button", { class: "btn danger", id: "confirmDelPlan", onclick: () => deletePlan(p), text: "確定刪除" }), h("button", { class: "btn", onclick: () => { S.confirm = null; render(); }, text: "取消" }))));
  v.append(card);
  if (joined) {
    const pace = paceForecast(p);
    if (pace) card.append(h("div", { class: "muted small", text: pace }));
  }
  const allMsgs = planMsgs(p.id).length;
  if (allMsgs) card.append(h("button", { class: "btn ghost sm", style: "align-self:flex-start;padding-left:0", id: "allComments", onclick: () => { SH.kind = "comments"; SH.cPlan = p.id; renderSheet(true); }, text: `全部留言（${allMsgs}）›` }));
  if (joined) v.append(calendarCard(p));
  v.append(prayerCard(p));
  if (S.mode === "shared") {
    const ids = membersOf(p.id).sort((a, b) => (b === S.meId) - (a === S.meId) || stats(p, b).count - stats(p, a).count);
    const list = h("div", { class: "list" });
    for (const id of ids) {
      const ms = stats(p, id);
      list.append(h("button", { class: "item", onclick: () => openFriend(id) }, avatar(id, 32), h("div", { class: "grow" }, h("div", { class: "t", text: displayName(id) + (id === S.meId ? "（你）" : "") }),
        h("div", { class: "bar", style: "margin-top:6px" }, h("i", { style: `width:${ms.pct}%` }))),
        h("span", { class: "s", style: "font-variant-numeric:tabular-nums", text: `${ms.pct}%` })));
    }
    let chapters = 0, days = 0, best = null;
    for (const id of ids) { const dn = doneOf(p.id, id); for (const k of Object.keys(dn)) if (+k < N) { days++; chapters += dayFlat(p, +k).length; } const sk = stats(p, id).streak; if (!best || sk > best.sk) best = { id, sk }; }
    const statRow = ids.length ? h("div", { class: "stats" },
      h("div", {}, h("b", { text: chapters }), h("span", { text: "一起讀了（章）" })),
      h("div", {}, h("b", { text: days }), h("span", { text: "打卡（天次）" })),
      best && best.sk ? h("div", {}, h("b", { text: best.sk }), h("span", { text: `最長連續・${best.id === S.meId ? "你" : displayName(best.id)}` })) : null) : null;
    v.append(h("section", { class: "card" }, h("h3", { text: `參加的人（${ids.length}）` }), statRow, ids.length ? list : h("p", { class: "muted", style: "margin:0", text: "還沒有人加入。" })));
  }
  // day list: the days around today, everything on demand (a one-year plan is 365 rows)
  const st = planStatus(p), focus = Math.min(N - 1, st.phase === "read" ? st.t : st.past);
  S.allDays = S.allDays || {};
  const showAll = S.allDays[p.id] || N <= 24, from = showAll ? 0 : Math.max(0, focus - 3), to = showAll ? N : Math.min(N, focus + 14);
  const list = h("div", { class: "list" });
  for (let i = from; i < to; i++) { const row = dayRow(p, i, done); row.id = "day-" + i; list.append(row); }
  const more = (n, text) => h("button", { class: "btn ghost sm", style: "align-self:center", onclick: () => { S.allDays[p.id] = true; render(); }, text });
  v.append(h("section", { class: "card", style: "padding-block:14px 8px", id: "dayList" },
    h("div", { class: "toprow" }, h("h3", { text: "每天的進度" }),
      h("div", { class: "row", style: "gap:2px" },
        h("button", { class: "btn ghost sm", id: "copySchedule", onclick: () => copySchedule(p), text: "複製進度表" }),
        st.phase !== "before" ? h("button", { class: "btn ghost sm", id: "jumpToday", onclick: () => { const el = $("day-" + focus); if (el) { el.scrollIntoView({ block: "center", behavior: "smooth" }); el.classList.add("flashrow"); setTimeout(() => el.classList.remove("flashrow"), 1600); } }, text: "跳到今天" }) : null)),
    from > 0 ? more(from, `顯示前面 ${from} 天`) : null, list, to < N ? more(N - to, `顯示全部 ${N} 天`) : null));
  for (const f of EXT.planDetail) f(v, p);
}

function viewFriends(v) {
  for (const f of EXT.friends) f(v);
  if (S.mode === "local") {
    v.append(h("section", { class: "card" }, h("h3", { text: "朋友進度" }), h("p", { class: "muted", style: "margin:0", text: "本機模式下看不到朋友。架設伺服器版並邀請朋友加入，大家就會看到彼此的進度。" })));
    return;
  }
  const plans = sortedPlans();
  const sortBy = store("bp.friendSort") || "progress";
  const score = (id) => { let pct = 0, sk = 0; for (const p of plans) if (isJoined(p.id, id)) { const s = stats(p, id); pct += s.pct; sk = Math.max(sk, s.streak); } return { pct, sk }; };
  const ids = Object.keys(S.members).filter(id => plans.some(p => isJoined(p.id, id))).sort((a, b) =>
    sortBy === "name" ? displayName(a).localeCompare(displayName(b), "zh-Hant") : sortBy === "streak" ? score(b).sk - score(a).sk : score(b).pct - score(a).pct);
  if (ids.length > 1) v.append(h("div", { class: "filters", style: "justify-content:flex-end" }, h("span", { class: "muted small", style: "align-self:center", text: "排序" }),
    ...[["progress", "進度"], ["streak", "連續天數"], ["name", "名字"]].map(([k, label]) => h("button", { "aria-pressed": String(sortBy === k), onclick: () => { store("bp.friendSort", k); render(); }, text: label }))));
  const list = h("div", { class: "list" });
  for (const id of ids) {
    const rows = plans.filter(p => isJoined(p.id, id)).map(p => {
      const s = stats(p, id);
      return h("div", { style: "margin-top:6px" },
        h("div", { class: "s", style: "display:flex;justify-content:space-between;gap:8px" }, h("span", { text: p.name }), h("span", { text: `${s.pct}%` + (s.st.phase === "read" ? (s.todayDone ? "・今天讀了" : "・今天還沒") : "") + (s.behind ? `・落後 ${s.behind}` : "") })),
        h("div", { class: "bar", style: "margin-top:4px" }, h("i", { style: `width:${s.pct}%` })));
    });
    list.append(h("button", { class: "item", style: "align-items:flex-start", onclick: () => openFriend(id) }, avatar(id),
      h("div", { class: "grow" }, h("div", { class: "t" }, displayName(id) + (id === S.meId ? "（你）" : ""), lastActive(id) ? h("span", { class: "muted", style: "font-weight:400;font-size:.74rem;margin-left:8px", text: lastActive(id) }) : null), ...rows)));
  }
  v.append(h("section", { class: "card" }, h("h3", { text: `一起讀的人（${ids.length}）` }), ids.length ? list : h("p", { class: "muted", style: "margin:0", text: "還沒有人加入任何計劃。" })));
  const me = M(S.meId);
  const input = h("input", { type: "text", id: "rename", maxlength: "20", value: (me && me.nickname) || "", placeholder: (S.profiles[S.meId] && S.profiles[S.meId].name) || "你的名字" });
  v.append(h("section", { class: "card" },
    h("label", { class: "f" }, "你的名字（朋友看到的）", input),
    h("div", { class: "row" }, h("button", { class: "btn", disabled: !S.canWrite, onclick: () => { saveMe(m => { m.nickname = input.value.trim().slice(0, 20); return m; }); toast("已更新名字"); }, text: "更新" }))));
  v.append(h("section", { class: "card" },
    h("h3", { text: "邀請朋友" }),
    h("p", { class: "muted small", style: "margin:0", text: window.__selfhost ? "把網址和邀請碼傳給朋友就可以一起讀。" : "要和朋友一起讀，需要用伺服器版（見專案的 README）。" }),
    h("div", { class: "row" },
      h("button", { class: "btn", id: "copyInvite", onclick: () => { const t = inviteText(); try { navigator.clipboard.writeText(t).then(() => toast("已複製邀請訊息"), () => showCopyDialog(t)); } catch { showCopyDialog(t); } }, text: "複製邀請訊息" }),
      h("button", { class: "btn ghost", onclick: openHelp, text: "使用說明" }))));
}

/* ---------- plan reader (one day of one plan) ---------- */
const R = { pid: null, day: 0, idx: 0 };
function readerPlan() { return allPlans()[R.pid]; }
function openReader(pid, day, idx = null) {
  const p = allPlans()[pid]; if (!p) return;
  if (!dayFlat(p, day).length) { toast("這天沒有排章節"); return; }
  if (idx == null) { const saved = objOr(store("bp.rpos"))[pid]; idx = saved && saved.day === day ? saved.idx | 0 : 0; }
  clearSel(); R.pid = pid; R.day = day; R.idx = idx; renderReader(); $("reader").firstChild.classList.add("enter"); $("reader").hidden = false; lockScroll();
}
function closeReader(quiet) { clearSel(); R.catchup = false; $("reader").hidden = true; $("reader").replaceChildren(); lockScroll(); if (!quiet) render(); }
function renderReader(keep) {
  const p = readerPlan(); if (!p) { closeReader(); return; }
  const chs = dayFlat(p, R.day); if (!chs.length) { closeReader(); return; }
  R.idx = Math.min(R.idx, chs.length - 1);
  { const rp = objOr(store("bp.rpos")); rp[p.id] = { day: R.day, idx: R.idx }; store("bp.rpos", rp); }
  const oldBody = keep && $("reader").querySelector(".body"), y = oldBody ? oldBody.scrollTop : 0;
  const c = chs[R.idx], done = doneOf(p.id), last = R.idx === chs.length - 1;
  const canMark = (isJoined(p.id) || S.mode === "local") && S.canWrite;
  const go = (i) => { clearSel(); R.idx = i; renderReader(); };
  const nextBtn = last
    ? (done[R.day] ? (R.day + 1 < planDates(p).length ? h("button", { class: "btn done", id: "readNextDay", onclick: () => openReader(p.id, R.day + 1, 0), text: `已完成 ✓ 讀第 ${R.day + 2} 天 →` }) : h("button", { class: "btn done", onclick: () => closeReader(), text: "已完成 ✓ 返回" }))
       : canMark ? h("button", { class: "btn primary", id: "finishDay", onclick: () => finishDay(p), text: R.catchup && nextMissed(p, R.day) != null ? `完成，接著補第 ${nextMissed(p, R.day) + 1} 天` : `完成第 ${R.day + 1} 天` })
       : h("button", { class: "btn", onclick: () => closeReader(), text: "返回" }))
    : h("button", { class: "btn primary", id: "nextChap", onclick: () => go(R.idx + 1), text: "下一章 →" });
  const body = h("div", { class: "body" }, h("div", { class: "wrap" },
    chapHead(c.bi, c.ci), chapterEl(c.bi, c.ci),
    chapterNoteCard(c.bi, c.ci),
    h("p", { class: "source", text: "經文：和合本（1919）" + (S.en && KJV ? "、King James Version" : "") + "，皆為公有領域" }),
    last ? h("div", { id: "readerThread" }, threadCard(p, R.day, { bare: true })) : null));
  $("reader").replaceChildren(h("div", { class: "layer", role: "dialog", "aria-label": "讀經" },
    h("div", { class: "rh" }, h("div", { class: "wrap" },
      h("button", { class: "icon", "aria-label": "關閉", id: "closeReader", onclick: () => closeReader() }, svg(ICON.close)),
      h("div", { class: "ttl" }, h("b", { text: refLabel(chs) }), h("small", { text: `${p.name}・第 ${R.day + 1} 天・${R.idx + 1} / ${chs.length}` })),
      speakBtn("speakBtnR"), langBtn(), displayBtn())),
    body,
    h("div", { class: "rf" }, h("div", { class: "wrap" },
      h("button", { class: "btn", disabled: R.idx === 0, onclick: () => go(R.idx - 1), text: "← 上一章" }), nextBtn))));
  for (const f of EXT.readerEnd) f(body, p, c, last);
  body.scrollTop = y;
  const prog = h("i", { class: "readprog" }); $("reader").querySelector(".rh").append(prog);
  const upd = () => { const max = body.scrollHeight - body.clientHeight; prog.style.width = (max > 0 ? Math.min(100, body.scrollTop / max * 100) : 0) + "%"; };
  body.addEventListener("scroll", upd, { passive: true }); upd();
  swipeable(body, () => { if (R.idx < chs.length - 1) go(R.idx + 1); }, () => { if (R.idx > 0) go(R.idx - 1); });
}
function copySchedule(p) {
  const dates = planDates(p), done = doneOf(p.id);
  const lines = [`${p.name}（${fmtMD(dates[0])}–${fmtMD(dates[dates.length - 1])}）`, ""];
  dates.forEach((d, i) => lines.push(`${done[i] ? "✓" : "□"} 第${i + 1}天 ${fmtMDW(d)}：${dayLines(p, i).map(l => (l.tag ? l.tag + " " : "") + l.text).join("；")}`));
  const t = lines.join("\n");
  try { navigator.clipboard.writeText(t).then(() => toast("已複製進度表"), () => showCopyDialog(t)); } catch { showCopyDialog(t); }
}
function markAllMissed(p) {
  const st = planStatus(p);
  saveMe(m => { if (!m.plans[p.id]) m.plans[p.id] = { done: {}, joinedAt: new Date().toISOString() }; const dn = m.plans[p.id].done; for (let i = 0; i < st.past; i++) if (!dn[i]) dn[i] = new Date().toISOString(); return m; });
  const list = []; for (let i = 0; i < st.past; i++) list.push(...dayFlat(p, i));
  setRead(list, true); S.confirm = null; toast("已把落後的天數標記完成");
}
function nextMissed(p, after) {
  const st = planStatus(p), done = doneOf(p.id);
  for (let i = fromOf(p.id); i < st.past; i++) if (i !== after && !done[i]) return i;
  return null;
}
function finishDay(p) {
  toggleDone(p.id, R.day, true);
  const nx = R.catchup ? nextMissed(p, R.day) : null;
  if (nx != null) { openReader(p.id, nx); toast(`接著補讀第 ${nx + 1} 天`); }
  else { if (R.catchup) toast("落後的天數都補完了！"); R.catchup = false; closeReader(); }
}
function refreshReaderThread() {
  const box = $("readerThread"), p = readerPlan();
  if (!box || $("reader").hidden || !p) return;
  box.replaceChildren(threadCard(p, R.day, { bare: true }));
}

/* ---------- misc ---------- */
let toastTimer;
function toast(msg, action) {
  const t = $("toast"); t.replaceChildren(msg);
  if (action) t.append(h("button", { class: "toast-act", onclick: () => { t.hidden = true; action.run(); }, text: action.label }));
  t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, action ? 5000 : 2400);
}
function switchTab(tab) {
  clearSel();
  if (S.tab === "bible") S.bibleY = window.scrollY;
  if (tab === "plan" && S.tab === "plan") S.detail = null;
  S.tab = tab; S._scrolledFor = null; S.confirm = null; render();
  window.scrollTo(0, tab === "bible" ? (S.bibleY || 0) : 0);
}
// remember where in the chapter the reader was, across tab switches and visits
S.bibleY = store("bp.posY") || 0;
let scrollSaveTimer;
window.addEventListener("scroll", () => {
  const bar = $("topProg");
  if (bar) { const max = document.documentElement.scrollHeight - innerHeight; bar.style.width = (S.tab === "bible" && max > 0 ? Math.min(100, scrollY / max * 100) : 0) + "%"; }
  if (S.tab !== "bible") return;
  clearTimeout(scrollSaveTimer);
  scrollSaveTimer = setTimeout(() => { S.bibleY = window.scrollY; store("bp.posY", Math.round(S.bibleY)); }, 400);
}, { passive: true });
function swipeable(el, onLeft, onRight) {
  let sx = 0, sy = 0, ok = false;
  el.addEventListener("touchstart", (e) => { if (e.touches.length !== 1) { ok = false; return; } ok = true; sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  el.addEventListener("touchend", (e) => {
    if (!ok || (window.getSelection && String(window.getSelection()).length)) return;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 70 && Math.abs(dy) < 50) (dx < 0 ? onLeft : onRight)();
  }, { passive: true });
}
for (const b of document.querySelectorAll("nav.tabs button")) b.addEventListener("click", () => switchTab(b.dataset.tab));
document.addEventListener("visibilitychange", () => { if (!document.hidden && todayStr() !== S.today) { S.today = todayStr(); render(); } });
// desktop shortcuts: ← → change chapter, / search; never while typing
document.addEventListener("keydown", (e) => {
  const tag = (e.target && e.target.tagName) || "";
  if (/INPUT|TEXTAREA|SELECT/.test(tag) || e.metaKey || e.ctrlKey || e.altKey || !BIBLE) return;
  if (!$("dialog").hidden || !$("sheet").hidden) return;
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    const dir = e.key === "ArrowRight" ? 1 : -1;
    if (!$("reader").hidden) { const p = readerPlan(), n = p ? dayFlat(p, R.day).length : 0, i = R.idx + dir; if (i >= 0 && i < n) { clearSel(); R.idx = i; renderReader(); } }
    else if (S.tab === "bible") stepChapter(dir);
    else return;
    e.preventDefault();
  } else if (e.key === "/" && $("reader").hidden) { e.preventDefault(); openSearch(); }
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!$("dialog").hidden) closeDialog();
  else if (SEL.set.size) clearSel();
  else if (!$("sheet").hidden) (SH.kind === "designer" ? closeDesigner() : closeSheet());
  else if (!$("reader").hidden) closeReader();
});
{ const fs = store("bp.fs"); if (fs) document.documentElement.style.setProperty("--rs", fs + "rem"); }
function applyUiScale() { const k = parseFloat(store("bp.ui") || "1"); document.documentElement.style.fontSize = (k > 1 && k < 1.5 ? 16 * k : 16) + "px"; }
applyTheme(); applyUiScale();

// The Bible text is ~3.4 MB: stream it so a slow phone connection shows progress instead of a frozen page.
const BIBLE_BYTES = 3407308;
// keep the big text files on this device so later visits open instantly (and survive a flaky network)
function idb() {
  return new Promise((ok, no) => { try { const r = indexedDB.open("bible-table", 1); r.onupgradeneeded = () => r.result.createObjectStore("files"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); } catch (e) { no(e); } });
}
async function idbGet(key) { try { const d = await idb(); return await new Promise((ok) => { const q = d.transaction("files").objectStore("files").get(key); q.onsuccess = () => ok(q.result || null); q.onerror = () => ok(null); }); } catch { return null; } }
async function idbSet(key, val) { try { const d = await idb(); d.transaction("files", "readwrite").objectStore("files").put(val, key); } catch {} }
const DATA_VER = "v1";   // bump when bible.json / kjv.json are rebuilt
async function cachedJSON(name, total, onPct) {
  const key = name + ":" + DATA_VER, hit = await idbGet(key);
  if (hit && typeof hit === "object") return hit;
  const data = total ? await fetchWithProgress(name, total, onPct) : await fetch(name).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
  idbSet(key, data);
  return data;
}
async function fetchWithProgress(url, total, onPct) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(r.status);
  if (!r.body || !r.body.getReader) return r.json();
  const reader = r.body.getReader(), chunks = []; let got = 0, last = -1;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); got += value.length;
    const pct = Math.min(99, Math.floor(got / total * 100));
    if (pct !== last) { last = pct; onPct(pct); }
  }
  const all = new Uint8Array(got); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
  return JSON.parse(new TextDecoder().decode(all));
}
function loadBible() {
  const show = (pct) => { if (BIBLE) return; const sk = $("view").querySelector(".skeleton"); if (sk) sk.textContent = `載入經文中… ${pct}%`; };
  cachedJSON("bible.json", BIBLE_BYTES, show).then(data => {
    BIBLE = data; BIBLE_T = data; INTRO_T = INTRO.slice();
    if (S.script === "simp") applyScript();
    if (!BIBLE.books[S.pos.bi] || !BIBLE.books[S.pos.bi].chapters[S.pos.ci]) S.pos = { bi: 42, ci: 2 };
    render();
    if (S.tab === "bible" && S.bibleY) window.scrollTo(0, S.bibleY);
    if (S.en) setLang(S.lang);
  }).catch(() => {
    $("view").replaceChildren(h("div", { class: "card", style: "align-items:flex-start" },
      h("div", { text: "經文載入失敗，可能是網路不穩。" }),
      h("button", { class: "btn primary", onclick: () => { $("view").replaceChildren(h("div", { class: "skeleton", text: "載入經文中…" })); loadBible(); }, text: "重新載入" })));
  });
}
// 48: a short welcome the first time someone opens the app
function maybeWelcome() {
  if (store("bp.welcomed")) return;
  store("bp.welcomed", true);
  const tip = (t, d) => h("div", { style: "display:flex;flex-direction:column;gap:2px" }, h("b", { style: "font-weight:500", text: t }), h("span", { class: "muted small", style: "line-height:1.7", text: d }));
  openDialog(h("div", { class: "eyebrow", text: "歡迎" }), h("h2", { style: "font-size:1.5rem", text: "同讀聖經" }),
    tip("每天讀一點", "「今天」會告訴你要讀哪幾章，讀完按「標記完成」。"),
    tip("跟朋友一起", "加入同一個計劃，看得到彼此的進度，還能留言分享、互相代禱。"),
    tip("點經文", "可以畫重點、加書籤、寫筆記，或做成圖卡分享。右上角 Aa 可以調字體和日夜模式。"),
    h("div", { class: "row" }, h("button", { class: "btn primary", style: "flex:1", onclick: closeDialog, text: "開始" }), h("button", { class: "btn ghost", onclick: () => { closeDialog(); openHelp(); }, text: "完整說明" })));
}
