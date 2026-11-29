"use strict";
/* Reading aloud with the device's own speech (Web Speech API). Loaded before boot.js. */

// short pieces: some browsers cut off a long utterance part-way
function speechPieces(text) {
  const out = [];
  for (const part of String(text).match(/[^。！？；.!?;]+[。！？；.!?;」』]*|[。！？；.!?;」』]+/g) || []) {
    let rest = part;
    while (rest.length > 120) { let cut = Math.max(rest.lastIndexOf("，", 120), rest.lastIndexOf(" ", 120)); if (cut < 40) cut = 119; out.push(rest.slice(0, cut + 1)); rest = rest.slice(cut + 1); }
    if (out.length && out[out.length - 1].length + rest.length <= 80) out[out.length - 1] += rest; else out.push(rest);
  }
  return out.filter(x => x.trim());
}

function deviceVoice(synth, Utterance) {
  const stateFns = [], lineFns = [];
  let job = null, pace = 1;
  const emit = (state) => stateFns.forEach(f => f({ state }));
  const pick = (language) => {
    const voices = synth.getVoices() || [];
    const norm = (v) => String(v.lang).replace("_", "-").toLowerCase();
    const chosen = language !== "en" && voices.find(v => v.voiceURI && v.voiceURI === store("bp.deviceVoice"));
    if (chosen) return chosen;
    const order = language === "en" ? ["en-us", "en-gb", "en"] : ["zh-tw", "zh-hk", "zh-cn", "zh", "cmn", "yue"];
    for (const want of order) { const v = voices.find(x => norm(x).startsWith(want)); if (v) return v; }
    return null;
  };
  // end the current reading; `error` rejects it
  function finish(j, error) {
    if (job !== j) return;
    job = null; clearTimeout(j.watch); emit("idle");
    if (error) j.reject(error); else j.resolve({ playedMs: 0 });
  }
  function fail(j, message) { toast(message); finish(j, { code: "stopped" }); }
  function sayNext(j) {
    if (job !== j || j.paused) return;
    const piece = j.pieces[j.at];
    if (!piece) return finish(j);
    const turn = ++j.turn, u = new Utterance(piece.text), voice = pick(piece.language);
    // voices can load late; only give up when the list is there and truly has none for this language
    if (!voice && (synth.getVoices() || []).length) return fail(j, piece.language === "en" ? "這台裝置沒有英文語音" : "這台裝置沒有中文語音，請到系統的「語音／文字轉語音」下載中文");
    if (voice) u.voice = voice;
    u.lang = voice ? voice.lang : piece.language === "en" ? "en-US" : "zh-TW";
    u.rate = pace;
    const current = () => job === j && j.turn === turn;
    u.onstart = () => { if (!current()) return; clearTimeout(j.watch); j.heard = true; emit("speaking"); if (piece.first) lineFns.forEach(f => f({ line: piece.line, id: piece.id })); };
    u.onend = () => { if (!current()) return; clearTimeout(j.watch); j.at++; sayNext(j); };
    u.onerror = (e) => { if (!current() || e.error === "canceled" || e.error === "interrupted") return; fail(j, e.error === "not-allowed" ? "瀏覽器擋住了聲音，請再按一次朗讀" : "裝置語音播放失敗"); };
    j.keep = u;   // some browsers drop the events of an utterance nobody holds
    // a framed page may be silently muted: nothing starts and no error is given
    clearTimeout(j.watch);
    if (!j.heard) j.watch = setTimeout(() => { if (current() && !j.heard && !j.paused) { synth.cancel(); fail(j, "放不出聲音。請檢查音量和靜音鍵，或改用電腦的 Chrome／Edge"); } }, 6000);
    synth.speak(u);
  }
  return {
    local: true,
    speak(what, options = {}) {
      if (job) { const old = job; synth.cancel(); finish(old, { code: "stopped" }); }
      if (options.rate) pace = options.rate;
      const lines = typeof what === "string" ? [{ text: what }] : what;
      const pieces = lines.flatMap((l, line) => speechPieces(l.text).map((text, i) => ({ text, line, id: l.id, language: l.language || (/[一-鿿]/.test(text) ? "zh" : "en"), first: i === 0 })));
      return new Promise((resolve, reject) => {
        job = { pieces, at: 0, turn: 0, paused: false, heard: false, resolve, reject };
        emit("starting");
        sayNext(job);   // synchronous on purpose: phones only allow speech started directly by a tap
      });
    },
    // pause/resume repeat the current piece: the built-in pause is unreliable on several phones
    async pause() { if (!job || job.paused) return; job.paused = true; job.turn++; clearTimeout(job.watch); synth.cancel(); emit("paused"); },
    async resume() { if (!job || !job.paused) return; job.paused = false; emit("speaking"); sayNext(job); },
    async stop() { if (!job) return; const j = job; j.turn++; synth.cancel(); finish(j, { code: "stopped" }); },
    async setRate(r) { pace = r; },
    onState(f) { stateFns.push(f); return () => {}; },
    onLine(f) { lineFns.push(f); return () => {}; },
  };
}

/* ---------- set up the voice, and let the person pick which one ---------- */
const SPEECH = { synth: null };
function addDeviceVoice(synth, Utterance) {
  SPEECH.synth = synth;
  ttsCap = deviceVoice(synth, Utterance);
  ttsState = "idle";
  ttsCap.onState(({ state }) => { ttsState = state; renderHeader(); if (!$("reader").hidden) { const b = $("speakBtnR"); if (b) b.replaceWith(speakBtn("speakBtnR")); } });
  try { synth.getVoices(); } catch {}   // asks the browser to load its voice list early
}
const _initExtras = initExtras;
initExtras = async function () {
  await _initExtras();
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
  addDeviceVoice(window.speechSynthesis, window.SpeechSynthesisUtterance);
  render();
  if (!$("reader").hidden) renderReader(true);
};
window.addEventListener("pagehide", () => { if (ttsCap) ttsCap.stop(); });

function deviceVoiceRow() {
  const list = (SPEECH.synth ? SPEECH.synth.getVoices() || [] : []).filter(v => /^(zh|cmn|yue)/i.test(v.lang) && v.voiceURI);
  if (!list.length) return h("p", { class: "muted small", style: "margin:0", text: "用這台裝置的中文語音。想增加聲音，到系統的語音設定下載。" });
  const sel = h("select", { id: "deviceVoiceSel", "aria-label": "裝置的聲音" }, h("option", { value: "", text: "自動挑選" }),
    ...list.map(v => h("option", { value: v.voiceURI, text: `${v.name}（${v.lang}）`, selected: store("bp.deviceVoice") === v.voiceURI })));
  sel.addEventListener("change", () => store("bp.deviceVoice", sel.value || null));
  return h("div", { class: "setrow" }, h("span", { text: "裝置的聲音（下一句起生效）" }), sel);
}
const _playerSettings = playerSettings;
playerSettings = function () {
  _playerSettings();
  $("dialog").querySelector(".dialog h3").after(deviceVoiceRow());
};

/* ---------- say why, when there is no voice at all ---------- */
function whyNoVoice() {
  openDialog(h("h3", { text: "這裡不能朗讀" }),
    h("p", { style: "margin:0;line-height:1.85", text: "這個瀏覽器或 app 沒有提供語音功能。可以改用電腦的 Chrome 或 Edge，或手機的系統瀏覽器；也可以用手機內建的「朗讀螢幕內容」。" }),
    h("div", { class: "row" }, h("button", { class: "btn primary", style: "flex:1", onclick: closeDialog, text: "知道了" })));
}
HELP.push(["朗讀", "聖經頁右上角的喇叭，用這台裝置內建的語音。在「本章工具 → 朗讀設定」可以挑聲音和速度。聽不到時先檢查音量和靜音鍵。"]);
