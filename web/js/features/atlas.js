"use strict";
/* 聖經地圖: hand-drawn sketch maps. Coordinates are [longitude, latitude]; coastlines are rough on purpose. */

const COAST_MED = [
  [[10.3,43.5],[11.8,42.1],[12.6,41.4],[13.6,41.2],[14.3,40.8],[15.6,40],[15.9,38.7],[15.65,37.95],[16.5,38.4],[17.1,39],[16.5,39.7],[17.2,40.5],[18.4,39.8],[18,40.65],[16.9,41.1],[15.9,41.9],[14.7,42.1],[13.5,43.6],[12.3,44.2]],
  [[14.5,45.3],[16.4,43.5],[18.1,42.65],[19.4,41.8],[19.4,40.4],[20.7,39],[21.1,38.3],[21.7,36.8],[22.5,36.4],[23.2,36.4],[22.8,37.5],[23.5,38],[24,37.65],[22.9,38.9],[23,39.3],[22.6,40.5],[23.4,40.2],[24.4,40.9],[26,40.8],[26.2,40.05],[27.5,40.95],[29,41.2],[28,42],[27.9,43.2]],
  [[29.1,41.2],[31.4,41.3],[33.3,42],[35.2,42],[36.5,41.3],[38.4,40.9]],
  [[29.1,41.2],[27.5,40.3],[26.2,39.9],[26.8,39.3],[26.4,38.4],[27.2,37.9],[27.4,37],[28.3,36.8],[29.1,36.6],[30.4,36.2],[30.7,36.85],[32,36.5],[32.9,36.05],[34,36.3],[34.9,36.75],[36.2,36.6],[35.9,35.9],[35.9,34.7],[35.5,33.9],[35.2,33.3],[35,32.8],[34.75,32.05],[34.45,31.5],[34,31.15],[32.3,31.25],[31,31.55],[29.9,31.2],[27.2,31.35],[25,31.6],[23,32.6],[21,32.8],[20,31.9],[19,30.3],[15.5,31.5],[13.2,32.9],[11.1,33.2]],
  [[32.3,34.75],[32.9,34.65],[34,34.95],[34.6,35.7],[33,35.35],[32.3,35.1],[32.3,34.75]],
  [[23.5,35.3],[24,35.5],[25.7,35.35],[26.3,35.3],[26,35],[24.7,34.95],[23.6,35.25],[23.5,35.3]],
  [[12.4,38],[13.4,38.2],[15.6,38.3],[15.1,37.1],[15.1,36.7],[14.3,37],[12.4,37.7],[12.4,38]],
  [[14.2,36],[14.55,35.95],[14.5,35.82],[14.2,36]],
];
const COAST_SINAI = [
  [[29,31],[29.9,31.2],[31,31.55],[32.3,31.25],[34,31.15],[34.45,31.5],[34.75,32.05],[35,32.8],[35.2,33.3]],
  [[33.8,27.4],[32.9,28.6],[32.4,29.4],[32.55,29.95],[32.7,29.4],[33.2,28.6],[34.25,27.75],[34.5,28.4],[34.95,29.5],[34.8,28],[35.2,27.4]],
];
const RIVERS = {
  nile: [[31.2,30.05],[31.1,29],[30.8,28],[31.2,27.4]],
  jordan: [[35.62,33.25],[35.61,32.9]], jordan2: [[35.57,32.71],[35.56,32.4],[35.54,32.1],[35.55,31.76]],
  euphrates: [[38.5,37.5],[38,36.8],[39,35.9],[41,34.4],[43,33.5],[44.4,32.5],[46,31],[47.5,30.5]],
  tigris: [[40.2,37.9],[43.1,36.3],[44.4,33.3],[46,32],[47.5,31]],
};
const GALILEE = [[35.6,32.89],[35.65,32.84],[35.64,32.73],[35.57,32.71],[35.52,32.8],[35.55,32.86],[35.6,32.89]];
const DEADSEA = [[35.55,31.76],[35.59,31.5],[35.47,31.2],[35.4,31.05],[35.38,31.3],[35.46,31.6],[35.47,31.76],[35.55,31.76]];

// [name, lon, lat]
const PLACE = {
  ur: ["吾珥",46.1,30.96], haran: ["哈蘭",39.03,36.87], shechem: ["示劍",35.28,32.21], bethel: ["伯特利",35.22,31.93], hebron: ["希伯崙",35.1,31.53], beersheba: ["別是巴",34.84,31.24], egypt: ["埃及",31.2,30],
  rameses: ["蘭塞",31.83,30.8], succoth: ["疏割",32.1,30.55], marah: ["瑪拉",32.95,29.5], elim: ["以琳",33.1,29.15], sinai: ["西奈山",33.97,28.54], kadesh: ["加低斯",34.43,30.69], ezion: ["以旬迦別",34.98,29.55], nebo: ["尼波山",35.73,31.77], jericho: ["耶利哥",35.45,31.86],
  nazareth: ["拿撒勒",35.3,32.7], cana: ["迦拿",35.34,32.75], capernaum: ["迦百農",35.575,32.88], bethsaida: ["伯賽大",35.63,32.91], philippiC: ["該撒利亞腓立比",35.69,33.25], sychar: ["敘加",35.28,32.21], bethany: ["伯大尼",35.27,31.77], jerusalem: ["耶路撒冷",35.23,31.78], bethlehem: ["伯利恆",35.2,31.7], caesarea: ["該撒利亞",34.89,32.5],
  antioch: ["安提阿",36.16,36.2], salamis: ["撒拉米",33.9,35.18], paphos: ["帕弗",32.41,34.76], perga: ["別加",30.85,36.96], antiochP: ["彼西底的安提阿",31.19,38.3], iconium: ["以哥念",32.49,37.87], lystra: ["路司得",32.34,37.58], derbe: ["特庇",33.36,37.35], tarsus: ["大數",34.9,36.92],
  troas: ["特羅亞",26.16,39.75], philippi: ["腓立比",24.28,41.01], thessalonica: ["帖撒羅尼迦",22.94,40.64], berea: ["庇哩亞",22.2,40.52], athens: ["雅典",23.73,37.98], corinth: ["哥林多",22.88,37.91], ephesus: ["以弗所",27.34,37.94], miletus: ["米利都",27.28,37.53], tyre: ["推羅",35.2,33.27],
  sidon: ["西頓",35.37,33.56], myra: ["每拉",29.98,36.26], fairhavens: ["佳澳",24.8,34.93], malta: ["米利大",14.4,35.9], syracuse: ["敘拉古",15.29,37.07], puteoli: ["部丟利",14.12,40.82], rome: ["羅馬",12.48,41.89],
  smyrna: ["士每拿",27.14,38.42], pergamum: ["別迦摩",27.18,39.12], thyatira: ["推雅推喇",27.84,38.92], sardis: ["撒狄",28.04,38.49], philadelphia: ["非拉鐵非",28.52,38.35], laodicea: ["老底嘉",29.11,37.84], patmos: ["拔摩島",26.55,37.31],
};

// stops: [place key, what happened, reference]; chapters: [book, first, last] (1-based) where the map is offered
const ATLAS = [
  { id: "abraham", labels: [["地中海",31.6,34.2],["幼發拉底河",41.6,34.9],["尼羅河",31.9,28.9],["迦南",36.4,32.4]], name: "亞伯拉罕的遷移", box: [29, 48.5, 28.5, 38.5], coast: [...COAST_SINAI, COAST_MED[3]], rivers: ["nile", "euphrates", "tigris", "jordan", "jordan2"], route: true, chapters: [[0, 11, 25]],
    stops: [["ur", "本地", "創11:31"], ["haran", "父親他拉死在這裡", "創11:32"], ["shechem", "神應許賜這地", "創12:6-7"], ["bethel", "築壇求告耶和華", "創12:8"], ["egypt", "因饑荒下埃及", "創12:10"], ["hebron", "住在幔利橡樹那裡", "創13:18"], ["beersheba", "與亞比米勒立約", "創21:31"]] },
  { id: "exodus", labels: [["地中海",31.2,32.1],["紅海",34.1,27.85],["西奈半島",33.7,29.4],["埃及",30.4,29.4],["死海",36,31.3]], name: "出埃及到迦南", box: [29.8, 36.4, 27.6, 32.6], coast: COAST_SINAI, rivers: ["nile", "jordan2"], seas: [DEADSEA], route: true, chapters: [[1, 1, 19], [3, 1, 36], [4, 34, 34]],
    note: "路線和西奈山的位置學者看法不一，這裡畫的是傳統說法。",
    stops: [["rameses", "起行", "出12:37"], ["succoth", "第一站", "出13:20"], ["marah", "苦水變甜", "出15:23-25"], ["elim", "十二股水泉", "出15:27"], ["sinai", "領受十誡", "出19:1-3"], ["kadesh", "探子回報", "民13:26"], ["ezion", "繞行曠野", "申2:8"], ["nebo", "摩西遠望應許地", "申34:1-4"], ["jericho", "進迦南第一座城", "書6:20"]] },
  { id: "jesus", labels: [["地中海",34.5,32.6],["加利利海",35.9,32.8],["死海",35.85,31.35],["約旦河",35.85,32.2],["加利利",35.2,32.95],["撒瑪利亞",35.15,32.35],["猶太",34.85,31.5]], name: "耶穌的腳蹤", box: [34.2, 36.3, 31.15, 33.4], coast: [[[34.35,31.4],[34.55,31.67],[34.75,32.05],[34.89,32.5],[34.96,32.83],[35.07,32.92],[35.1,33.1],[35.2,33.27],[35.4,33.45]]], rivers: ["jordan", "jordan2"], seas: [GALILEE, DEADSEA], chapters: [[39, 1, 28], [40, 1, 16], [41, 1, 24], [42, 1, 21]],
    stops: [["bethlehem", "降生", "路2:4-7"], ["nazareth", "長大的地方", "路2:51-52"], ["cana", "水變酒", "約2:1-11"], ["capernaum", "傳道的中心", "太4:13"], ["bethsaida", "醫治瞎子", "可8:22-25"], ["philippiC", "彼得認基督", "太16:13-16"], ["sychar", "井旁的婦人", "約4:5-7"], ["jericho", "撒該", "路19:1-5"], ["bethany", "拉撒路復活", "約11:43-44"], ["jerusalem", "受死與復活", "路24:46"]] },
  { id: "paul1", labels: [["地中海",31,34],["亞細亞地區",31,37.1],["敘利亞",36.4,35.1]], name: "保羅第一次宣教", box: [29.5, 37, 33.8, 39], coast: COAST_MED, route: true, chapters: [[43, 13, 14]],
    stops: [["antioch", "教會差遣出發", "徒13:2-3"], ["salamis", "在居比路傳道", "徒13:5"], ["paphos", "方伯信主", "徒13:12"], ["perga", "約翰馬可離開", "徒13:13"], ["antiochP", "轉向外邦人", "徒13:46"], ["iconium", "許多人信了", "徒14:1"], ["lystra", "被石頭打", "徒14:19"], ["derbe", "回程堅固門徒", "徒14:20-22"]] },
  { id: "paul2", labels: [["地中海",29,34],["亞細亞",29,38.9],["馬其頓",21.8,41.5],["敘利亞",36.3,35]], name: "保羅第二次宣教", box: [20.5, 37.5, 31, 42.3], coast: COAST_MED, route: true, chapters: [[43, 15, 18], [49, 1, 4], [51, 1, 5], [52, 1, 3]],
    stops: [["antioch", "和西拉出發", "徒15:40"], ["derbe", "堅固各教會", "徒15:41"], ["lystra", "提摩太加入", "徒16:1-3"], ["troas", "馬其頓異象", "徒16:9"], ["philippi", "監裡唱詩", "徒16:25"], ["thessalonica", "攪亂天下的人", "徒17:6"], ["berea", "天天考查聖經", "徒17:11"], ["athens", "未識之神", "徒17:23"], ["corinth", "住了一年半", "徒18:11"], ["ephesus", "短暫停留", "徒18:19"], ["caesarea", "上岸回程", "徒18:22"]] },
  { id: "paul3", labels: [["地中海",29,34],["亞細亞",29,38.9],["馬其頓",21.8,41.5],["敘利亞",36.3,35]], name: "保羅第三次宣教", box: [20.5, 37.5, 31, 42.3], coast: COAST_MED, route: true, chapters: [[43, 19, 21]],
    stops: [["antioch", "再次出發", "徒18:23"], ["ephesus", "三年事奉", "徒19:10"], ["philippi", "走遍馬其頓", "徒20:1-2"], ["corinth", "住三個月", "徒20:2-3"], ["troas", "猶推古墜樓", "徒20:9-10"], ["miletus", "向長老告別", "徒20:36-37"], ["tyre", "門徒勸阻", "徒21:4"], ["caesarea", "亞迦布的預言", "徒21:10-11"], ["jerusalem", "在聖殿被捉拿", "徒21:30"]] },
  { id: "rome", labels: [["地中海",21,33.8],["義大利",13.2,42.4],["希臘",21.7,39.6],["革哩底",24.9,35.75],["居比路",33.2,34.2],["非洲",21,31.2]], name: "保羅往羅馬", box: [11, 37, 30.8, 43], coast: COAST_MED, route: true, chapters: [[43, 27, 28]],
    stops: [["caesarea", "上船", "徒27:1-2"], ["sidon", "探望朋友", "徒27:3"], ["myra", "換船", "徒27:5-6"], ["fairhavens", "勸眾人停留", "徒27:8-10"], ["malta", "船破得救", "徒28:1"], ["syracuse", "停三天", "徒28:12"], ["puteoli", "遇見弟兄", "徒28:13-14"], ["rome", "放膽傳講", "徒28:30-31"]] },
  { id: "churches", labels: [["愛琴海",25.9,38.9],["亞細亞",28.8,39.2]], name: "啟示錄七教會", box: [25.8, 29.8, 37, 39.6], coast: [COAST_MED[3]], chapters: [[65, 1, 3]],
    stops: [["patmos", "約翰看見異象", "啟1:9"], ["ephesus", "起初的愛心", "啟2:4"], ["smyrna", "至死忠心", "啟2:10"], ["pergamum", "持守主名", "啟2:13"], ["thyatira", "持守已有的", "啟2:25"], ["sardis", "要儆醒", "啟3:2"], ["philadelphia", "敞開的門", "啟3:8"], ["laodicea", "不冷不熱", "啟3:15-16"]] },
];
const mapsFor = (bi, ci) => ATLAS.filter(m => m.chapters.some(([b, a, z]) => b === bi && ci + 1 >= a && ci + 1 <= z));

function svgEl(tag, attrs, ...kids) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  el.append(...kids);
  return el;
}
function drawMap(m) {
  const [west, east, south, north] = m.box, squeeze = Math.cos((south + north) / 2 * Math.PI / 180);
  const W = 360, scale = W / ((east - west) * squeeze), H = Math.round((north - south) * scale);
  const xy = (lon, lat) => [+((lon - west) * squeeze * scale).toFixed(1), +((north - lat) * scale).toFixed(1)];
  const line = (pts, cls) => svgEl("polyline", { points: pts.map(p => xy(p[0], p[1]).join(",")).join(" "), class: cls });
  const root = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "atlas", role: "img", "aria-label": zh(m.name) + "示意圖，地點依序列在下方" });
  root.append(...m.coast.map(c => line(c, "coast")), ...(m.rivers || []).map(r => line(RIVERS[r], "river")), ...(m.seas || []).map(s => line(s, "lake")));
  for (const [name, lon, lat] of m.labels || []) {
    const [x, y] = xy(lon, lat), t = svgEl("text", { x, y, class: "area" });
    t.textContent = zh(name);
    root.append(t);
  }
  const pts = m.stops.map(([k]) => xy(PLACE[k][1], PLACE[k][2]));
  if (m.route) root.append(svgEl("polyline", { points: pts.map(p => p.join(",")).join(" "), class: "route" }));
  // numbered dots; ones that would sit on top of each other are nudged apart so every number can be read
  const placed = [];
  pts.forEach(([x, y], i) => {
    let px = x, py = y;
    for (let tries = 0; tries < 12 && placed.some(([a, b]) => Math.hypot(a - px, b - py) < 17); tries++) {
      const angle = tries * 2.1, r = 17 + tries;
      px = +(x + Math.cos(angle) * r).toFixed(1); py = +(y + Math.sin(angle) * r).toFixed(1);
    }
    placed.push([px, py]);
    if (px !== x || py !== y) root.append(svgEl("line", { x1: x, y1: y, x2: px, y2: py, class: "lead" }), svgEl("circle", { cx: x, cy: y, r: 2, class: "pin" }));
    const num = svgEl("text", { x: px, y: py, class: "num" }); num.textContent = i + 1;
    root.append(svgEl("circle", { cx: px, cy: py, r: 8, class: "dot" }), num);
  });
  return root;
}
EXT.pages.atlas = {
  title: (a) => (a.id ? zh(ATLAS.find(m => m.id === a.id).name) : "聖經地圖"),
  build(body, a) {
    const m = ATLAS.find(x => x.id === a.id);
    if (!m) {
      body.append(h("p", { class: "muted small", style: "margin:0", text: "簡化的示意圖，幫助想像相對位置。" }),
        pageList(ATLAS.map(x => h("button", { class: "item", onclick: () => openPage("atlas", { id: x.id }) }, h("span", { class: "grow" }, h("div", { class: "t", text: zh(x.name) }), h("div", { class: "s", text: x.stops.slice(0, 4).map(([k]) => zh(PLACE[k][0])).join("・") + "…" })), h("span", { class: "muted", text: "›" })))));
      return;
    }
    body.append(h("button", { class: "btn ghost sm", style: "align-self:flex-start;padding-left:0", onclick: () => openPage("atlas"), text: "← 所有地圖" }), drawMap(m),
      m.note ? h("p", { class: "muted small", style: "margin:0", text: zh(m.note) }) : null,
      pageList(m.stops.map(([k, what, ref], i) => h("button", { class: "item", onclick: () => previewRef(zh(ref)) }, h("span", { class: "atlas-n", text: i + 1 }),
        h("span", { class: "grow" }, h("div", { class: "t", text: zh(PLACE[k][0]) }), h("div", { class: "s", text: zh(what) + "・" + zh(ref) })), h("span", { class: "muted", text: "›" })))));
  },
};
