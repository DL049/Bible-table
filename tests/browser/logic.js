// TEST ONLY: checks of the app's logic. Load into a running test page, then `await runTests()`.
window.runTests = async function () {
  const fails = [], ran = [];
  const ok = (cond, label) => { if (!cond) fails.push(label); };
  const eq = (a, b, label) => ok(JSON.stringify(a) === JSON.stringify(b), `${label}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
  const test = async (name, fn) => { ran.push(name); try { await fn(); } catch (e) { fails.push(`${name} threw ${e.message}`); } };
  let seed = 7;
  const rnd = (n) => { seed = (seed * 16807) % 2147483647; return seed % n; };

  const randomPlan = (i) => {
    const readDays = [0, 1, 2, 3, 4, 5, 6].filter(() => rnd(3)); if (!readDays.length) readDays.push(1);
    const tracks = Array.from({ length: 1 + rnd(3) }, (_, t) => ({ name: "t" + t, items: Array.from({ length: 1 + rnd(4) }, () => { const b = rnd(66), from = 1 + rnd(nCh(b)); return { b, from, to: from + rnd(nCh(b) - from + 1) }; }) }));
    const start = addDays("2026-01-01", rnd(700));
    return normPlan({ id: "r" + i, name: "r", startDate: start, days: 1 + rnd(400), readDays, tracks, balance: rnd(2) ? "time" : "chapters", skip: [addDays(start, rnd(20)), addDays(start, rnd(20))] }, "r" + i);
  };

  await test("schedule: every chapter once, in order", () => {
    for (let i = 0; i < 150; i++) {
      const p = randomPlan(i);
      const want = planTracks(p).map(t => t.list.map(c => c.bi + "." + c.ci));
      const got = planTracks(p).map(() => []);
      for (let d = 0; d < p.days; d++) {
        const parts = dayParts(p, d);
        planTracks(p).forEach((t, ti) => { for (const part of parts) if (part.name === t.name) got[ti].push(...part.list.map(c => c.bi + "." + c.ci)); });
      }
      eq(got, want, `plan ${i} (${p.balance}, ${p.days} days)`);
      if (fails.length > 3) return;
    }
  });
  await test("schedule: dates follow reading days and skips", () => {
    for (let i = 0; i < 150; i++) {
      const p = randomPlan(i), dates = planDates(p);
      eq(dates.length, p.days, "date count " + i);
      ok(dates.every((d, k) => p.readDays.includes(wday(d)) && !p.skip.includes(d) && (!k || d > dates[k - 1])), "date rules " + i);
      if (fails.length > 3) return;
    }
  });
  await test("schedule: no empty day when chapters outnumber days", () => {
    for (let i = 0; i < 150; i++) {
      const p = randomPlan(i);
      if (planTracks(p).some(t => t.list.length >= p.days)) for (let d = 0; d < p.days; d++) if (!dayFlat(p, d).length) { fails.push(`empty day ${d} in plan ${i} ${p.balance}`); return; }
    }
  });
  await test("plan survives a share code", () => {
    for (let i = 0; i < 30; i++) {
      const p = randomPlan(i), code = planCode(p).replace(/^同讀聖經計劃:/, "");
      const back = normPlan({ ...JSON.parse(decodeURIComponent(escape(atob(code)))), id: p.id, startDate: p.startDate });
      eq([back.tracks, back.days, back.readDays, back.balance, back.skip], [p.tracks, p.days, p.readDays, p.balance, p.skip], "code " + i);
    }
  });
  await test("bad shared data is rejected or repaired", () => {
    for (const raw of [null, 5, "x", {}, { startDate: "nope" }, { startDate: "2026-01-01", tracks: "x" }, { startDate: "2026-01-01", tracks: [null, { items: [{ b: 99 }] }], days: -4, overrides: { x: 1, 0: [[1, "a"]] }, meet: { wd: 9 }, extra: "z", notice: 7 }, { startDate: "2026-01-01", range: { type: "custom", books: [200] } }]) {
      const p = normPlan(raw, "bad");
      if (p) { ok(p.days >= 1 && p.tracks.length >= 1, "repaired " + JSON.stringify(raw)); dayFlat(p, 0); planDates(p); }
    }
  });
  await test("references: every chapter, by name and abbreviation", () => {
    BIBLE.books.forEach((b, bi) => { for (const name of [b.name, b.abbr]) { const r = parseRef(name + nCh(bi) + ":1"); ok(r && r.bi === bi && r.ci === nCh(bi) - 1 && r.vi === 0, "parseRef " + name); } ok(refOf(b.abbr + "1:1") && refOf(b.abbr + "1:1").bi === bi, "refOf " + b.abbr); });
  });
  await test("references: English names and awkward input", () => {
    EN_BOOKS.forEach((n, bi) => { const r = parseRef(n + " 1:1"); ok(r && r.bi === bi, "english " + n); });
    for (const bad of ["", "xyz 3", "約99", "創0", "約3:999", ":::", "((("]) ok(!parseRef(bad), "should not parse " + bad);
  });
  await test("tappable references match what they name", () => {
    const m = "看約翰一書4:8和約壹 4:19，還有詩篇119:105。".match(refPattern());
    eq(m, ["約翰一書4:8", "約壹 4:19", "詩篇119:105"], "found refs");
  });
  await test("reading record import", () => {
    eq(parseRecord("創1-3").list.length, 3, "range");
    eq(parseRecord("太, 可 1-2").list.length, 30, "whole book then range");
    eq(parseRecord("詩1,3,5").list.map(c => c.ci), [0, 2, 4], "list");
    eq(parseRecord("創999、xx").list.length, 0, "bad");
    eq(parseRecord("John 3").list.map(c => [c.bi, c.ci]), [[42, 2]], "english");
  });
  await test("large private data splits and rejoins without loss", () => {
    const m = normMarks({});
    for (let i = 0; i < 400; i++) m.sn["s" + i] = { date: "2026-01-01", title: "t", body: "字".repeat(rnd(1500)) };
    for (let i = 0; i < 3000; i++) m.nt[`1_${i}_0`] = { text: "註".repeat(rnd(80)) };
    const { main, parts } = packMarks(JSON.parse(JSON.stringify(m)));
    ok(byteSize(main) <= DOC_LIMIT, "main small");
    ok(parts.every(([, body]) => byteSize(body) <= 256 * 1024), "parts under the store limit");
    for (const [key, n] of Object.entries(main.split || {})) for (let i = 0; i < n; i++) Object.assign(main[key], parts.find(x => x[0] === `${key}_${i}`)[1].items);
    eq(Object.keys(main.sn).length, 400, "sermons kept"); eq(Object.keys(main.nt).length, 3000, "notes kept");
  });
  await test("church calendar", () => {
    eq([2024, 2025, 2026, 2027, 2028, 2030].map(easter), ["2024-03-31", "2025-04-20", "2026-04-05", "2027-03-28", "2028-04-16", "2030-04-21"], "easter");
    for (let y = 2024; y < 2040; y++) { const a = churchDays(y)[7][1]; ok(wday(a) === 0 && a >= `${y}-11-27` && a <= `${y}-12-03`, "advent " + y + " " + a); }
  });
  await test("date helpers across month and year ends", () => {
    eq(addDays("2026-12-31", 1), "2027-01-01", "new year"); eq(addDays("2028-02-28", 1), "2028-02-29", "leap"); eq(diffDays("2026-01-01", "2027-01-01"), 365, "diff");
  });
  await test("every template builds a usable plan", () => {
    for (const t of TEMPLATES) { const m = t.make(); if (t.key === "blank") continue; const p = normPlan({ ...m, id: "t", startDate: "2026-01-01", readDays: ALL_DAYS }); ok(p && planTracks(p).every(x => x.list.length), "template " + t.key); }
  });
  await test("copy formats keep the text and reference", () => {
    const t = selText(42, 2, [15]); ok(t.includes("神愛世人") && t.includes("3:16"), "default");
  });
  await test("scripture data is complete", async () => {
    eq(BIBLE.books.length, 66, "books"); eq(BIBLE.books.reduce((n, b) => n + b.chapters.length, 0), 1189, "chapters");
    ok(BIBLE.books.every(b => b.chapters.every(c => c.length && c.every(([n, t]) => String(n) && typeof t === "string"))), "every verse has a number and text");
    const k = await loadKJV(); eq(k.books.flat(2).length, 31102, "KJV verses");
  });
  await test("reading aloud loses no text, in any chapter", () => {
    const strip = (s) => s.replace(/\s/g, "");
    BIBLE.books.forEach((b, bi) => b.chapters.forEach((ch, ci) => {
      if (fails.length > 3) return;
      const lines = verseLines(bi, ci), want = strip(ch.map(([, t]) => t.replace(/（[^）]*）/g, "")).join(""));
      ok(lines.length > 0 && lines.every(l => l.text.length <= 2000), `limits ${bi}.${ci}`);
      eq(strip(lines.map(l => l.text).join("")) === want, true, `lines ${bi}.${ci}`);
      const pieces = lines.flatMap(l => speechPieces(l.text));
      eq(strip(pieces.join("")) === want, true, `pieces ${bi}.${ci}`);
      ok(pieces.every(p => p.length <= 220), `piece length ${bi}.${ci}`);
    }));
  });
  await test("every verse of the day and topic reference exists", () => {
    ok(VOTD.every(([b, c, v]) => findVi(b, c - 1, v) >= 0), "daily verses");
    ok([...TOPICS.flatMap(t => t[1]), ...PEOPLE.flatMap(p => p[2]), ...MEM_SETS.flatMap(m => m[1])].every(r => refOf(r)), "topic refs");
  });
  await test("Today copes with every kind of plan at once", () => {
    const keep = [S.rawPlans, S.members, S.legacyPlan];
    try {
      const mk2 = (id, offset, days, extra) => ({ id, name: id, startDate: addDays(S.today, offset), days, readDays: ALL_DAYS, tracks: [{ name: "a", items: [{ b: 40, from: 1, to: 16 }] }], ...extra });
      S.legacyPlan = null;
      S.rawPlans = { future: mk2("future", 9, 5), past: mk2("past", -30, 5), now: mk2("now", -2, 16, { notice: "n".repeat(200), meet: { wd: wday(S.today), info: "" } }), rest: mk2("rest", -1, 5, { readDays: [(wday(S.today) + 3) % 7] }), empty: { ...mk2("empty", 0, 3), tracks: [{ name: "a", items: [] }] } };
      S.members = { [S.meId]: { nickname: "", plans: Object.fromEntries(Object.keys(S.rawPlans).map(id => [id, { done: {}, joinedAt: "" }])) } };
      plansCache = { raw: null, legacy: null, out: null };
      S.tab = "today"; render();
      ok($("view").querySelectorAll(".today, .compact").length >= 4, "a card per plan");
      ok(!$("view").textContent.includes("畫面出了點問題"), "no error card");
      for (const id of Object.keys(S.rawPlans)) { S.tab = "plan"; S.detail = id; render(); ok(!$("view").textContent.includes("畫面出了點問題"), "plan page " + id); }
    } finally { [S.rawPlans, S.members, S.legacyPlan] = keep; plansCache = { raw: null, legacy: null, out: null }; S.detail = null; S.tab = "today"; render(); }
  });
  return JSON.stringify({ ran: ran.length, fails: fails.slice(0, 15) });
};
