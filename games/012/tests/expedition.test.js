"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { parseUTCMinute, dateAt } = require("../js/time");
const { sites, observerAt, observe, degrees } = require("../js/sky");
const { environment, MemoryStorage } = require("./fixtures");
const { STORAGE_KEY, HK_SITE, PLANET_IDS, COURIER_IDS, NIGHT_JOBS, buildRoute, CourierRun,
  verifyNight, localDay, readProgress, ExpeditionLog, mountExpedition } = require("../js/expedition");

const ROUTE = ["mercury", "venus", "mars", "jupiter", "saturn"];
const delivery = (id, extras = {}) => ({ selected: id, following: id, paused: false, available: true, ...extras });
const skyPreview = (job, day) => ({ target: job.target, siteId: HK_SITE.id, day });
const midnight = job => parseUTCMinute(job.date + "T00:00") - HK_SITE.hours / 24;
const stored = storage => JSON.parse(storage.getItem(STORAGE_KEY));

// Search actual model positions instead of hard-coding expected winning times.
const solutions = new Map();
function winningMinutes(job) {
  if (solutions.has(job.id)) return solutions.get(job.id);
  const result = [];
  for (let minute = 0; minute < 1440; minute++) {
    const day = midnight(job) + minute / 1440;
    const observer = observerAt(day, HK_SITE);
    const sun = degrees(observe("sun", observer).altitude), target = degrees(observe(job.target, observer).altitude);
    if (sun <= -6 && target >= 25) result.push({ minute, day, sun, target });
  }
  solutions.set(job.id, result);
  return result;
}

test("every courier route contains five distinct non-Earth planets, including either end of the shuffled list", () => {
  const visited = new Set();
  for (let seed = 1; seed <= 30; seed++) {
    let state = Math.imul(seed, 2654435761) >>> 0;
    const random = () => ((state = Math.imul(state, 1664525) + 1013904223 >>> 0) / 4294967296);
    const route = buildRoute(random);
    assert.equal(route.length, 5);
    assert.equal(new Set(route).size, 5);
    assert.ok(route.every(id => COURIER_IDS.includes(id) && id !== "earth"));
    route.forEach(id => visited.add(id));
  }
  assert.deepEqual([...visited].sort(), [...COURIER_IDS].sort());
  for (const random of [() => 0, () => 1, () => NaN]) assert.equal(new Set(buildRoute(random)).size, 5);
  assert.throws(() => new CourierRun(["earth", ...ROUTE.slice(1)]), RangeError);
  assert.throws(() => new CourierRun(["mars", "mars", "venus", "jupiter", "saturn"]), RangeError);
});

test("courier handoffs require a live followed body, count a wrong delivery only once and cannot double-score", () => {
  const run = new CourierRun(ROUTE);
  assert.equal(run.next(), false);
  assert.equal(run.submit(delivery("mercury", { available: false })).kind, "offline");
  assert.equal(run.submit(delivery("mercury", { following: null })).kind, "follow");
  assert.equal(run.firstTry, true);
  assert.equal(run.submit(delivery("earth")).kind, "wrong");
  assert.equal(run.submit(delivery("sun")).kind, "wrong");
  assert.equal(run.score, 0);
  const correct = run.submit(delivery("mercury"));
  assert.equal(correct.points, 100);
  assert.equal(correct.ok, true);
  assert.equal(run.completed, 1);
  assert.equal(run.submit(delivery("mercury")).kind, "resolved");
  assert.equal(run.score, 100);
  assert.equal(run.next(), true);
  assert.equal(run.firstTry, true);
  assert.equal(run.target, "venus");
  assert.equal(run.submit(delivery("venus")).points, 150);
  assert.equal(run.score, 250);
});

test("five first-try deliveries finish at 750, further clicks do nothing, and a replay begins cleanly", () => {
  const run = new CourierRun(ROUTE);
  for (let i = 0; i < 5; i++) {
    assert.equal(run.target, ROUTE[i]);
    assert.equal(run.submit(delivery(ROUTE[i])).points, 150);
    assert.equal(run.completed, i + 1);
    assert.equal(run.next(), i < 4);
  }
  assert.equal(run.done, true);
  assert.equal(run.score, 750);
  for (let i = 0; i < 10; i++) run.submit(delivery("saturn"));
  assert.equal(run.score, 750);
  const replay = new CourierRun([...ROUTE].reverse());
  assert.equal(replay.score, 0);
  assert.equal(replay.completed, 0);
  assert.equal(replay.firstTry, true);
  assert.equal(replay.done, false);
});

test("saved courier state resumes after a mistake and rejects corrupt routes, impossible scores and invalid flags", () => {
  const run = new CourierRun(ROUTE);
  run.submit(delivery("mercury")); run.next(); run.submit(delivery("mars"));
  const resumed = CourierRun.restore(JSON.parse(JSON.stringify(run)));
  assert.ok(resumed);
  assert.equal(resumed.firstTry, false);
  assert.equal(resumed.submit(delivery("venus")).points, 100);
  assert.equal(resumed.score, 250);
  for (const invalid of [null, {}, { ...run.toJSON(), route: ["venus"] },
    { ...run.toJSON(), route: ["mercury", "mercury", "mars", "jupiter", "saturn"] },
    { ...run.toJSON(), index: 5 }, { ...run.toJSON(), index: -1 }, { ...run.toJSON(), index: 1.5 },
    { ...run.toJSON(), score: 750 }, { ...run.toJSON(), score: 125 },
    { ...run.toJSON(), firstTry: "true" }, { ...run.toJSON(), resolved: 1 }]) {
    assert.equal(CourierRun.restore(invalid), null);
  }
});

test("the passport only adds a followed, paused planet once and can collect all eight without a courier run", () => {
  const log = new ExpeditionLog();
  assert.equal(log.collect(delivery("earth")).kind, "pause");
  assert.equal(log.collect(delivery("earth", { following: "mars", paused: true })).kind, "follow");
  assert.equal(log.collect(delivery("sun", { paused: true })).kind, "choose");
  assert.equal(log.collect(delivery("earth", { paused: true, available: false })).kind, "offline");
  assert.deepEqual(log.state.stamps, []);
  for (const id of PLANET_IDS) {
    assert.equal(log.collect(delivery(id, { paused: true })).ok, true);
    assert.equal(log.collect(delivery(id, { paused: true })).kind, "duplicate");
  }
  assert.equal(log.state.stamps.length, 8);
  assert.deepEqual(log.state.stamps, PLANET_IDS);
  assert.equal(log.state.bestCourier, 0);
});

test("reloads keep passport stamps, active route state and completed best scores without touching field notes", () => {
  const storage = new MemoryStorage();
  storage.setItem("orbit-atlas.observation.v1/earth/mars/0", "Existing observation");
  const log = new ExpeditionLog(storage), run = new CourierRun(ROUTE);
  run.submit(delivery("mercury"));
  log.stamp("mercury"); log.rememberRun(run);
  const reopened = new ExpeditionLog(storage), resumed = CourierRun.restore(reopened.state.courier);
  assert.equal(resumed.resolved, true);
  assert.equal(resumed.score, 150);
  assert.equal(reopened.state.bestCourier, 0);
  for (let i = 1; i < 5; i++) { resumed.next(); resumed.submit(delivery(ROUTE[i])); }
  reopened.rememberRun(resumed);
  assert.equal(new ExpeditionLog(storage).state.bestCourier, 750);
  reopened.rememberRun(new CourierRun(ROUTE));
  assert.equal(new ExpeditionLog(storage).state.bestCourier, 750);
  assert.equal(storage.getItem("orbit-atlas.observation.v1/earth/mars/0"), "Existing observation");
  assert.throws(() => log.rememberRun({ score: 750 }), RangeError);
});

test("malformed, stale and hostile storage data is validated without creating phantom progress", () => {
  for (const raw of ["not JSON", "null", "[]", "42", '{"version":2,"stamps":["earth"]}']) {
    const parsed = readProgress(raw);
    assert.deepEqual(parsed.stamps, []);
    assert.equal(parsed.bestCourier, 0);
    assert.equal(parsed.courier, null);
  }
  const raw = JSON.stringify({ version: 1, stamps: ["earth", "earth", "__proto__", "moon", null, "mars"],
    bestCourier: 1000000, courier: { route: ROUTE, index: 0, score: 750, firstTry: true, resolved: false },
    nightScores: { "moon-night": 200, "jupiter-night": "200", "venus-dawn": 9000, injected: 180 }, nightIndex: -1 });
  const parsed = readProgress(raw);
  assert.deepEqual(parsed.stamps, ["earth", "mars"]);
  assert.equal(parsed.bestCourier, 0);
  assert.equal(parsed.courier, null);
  assert.deepEqual(parsed.nightScores, { "moon-night": 200 });
  assert.equal(parsed.nightIndex, 1);
});

test("denied and quota-limited storage keep working session progress, while independent tabs merge collections", () => {
  const denied = new ExpeditionLog({ getItem() { throw new Error("Denied"); } });
  assert.equal(denied.storage, null);
  assert.equal(denied.collect(delivery("earth", { paused: true })).ok, true);
  const storage = new MemoryStorage(), a = new ExpeditionLog(storage), b = new ExpeditionLog(storage);
  a.stamp("earth"); b.stamp("mars");
  assert.deepEqual(new ExpeditionLog(storage).state.stamps, ["earth", "mars"]);
  storage.setItem = () => { throw new Error("Quota exceeded"); };
  b.stamp("neptune");
  assert.equal(b.storage, null);
  assert.deepEqual(b.state.stamps, ["earth", "mars", "neptune"]);
  const run = new CourierRun(ROUTE); run.submit(delivery("mercury")); b.rememberRun(run);
  assert.equal(b.state.courier.score, 150);
});

test("every fixed Hong Kong night mission has a generous winning window in the actual sky model", () => {
  for (const job of NIGHT_JOBS) {
    const found = winningMinutes(job);
    assert.ok(found.length >= 30, job.id + " needs more than an accidental one-minute opportunity");
    assert.equal(localDay(job.day), job.date);
    for (const point of [found[0], found[Math.floor(found.length / 2)], found.at(-1)]) {
      const assessment = verifyNight(job, skyPreview(job, point.day));
      assert.equal(assessment.okay, true, job.id);
      assert.ok(assessment.score >= 100 && assessment.score <= 200);
      assert.ok(Math.abs(assessment.altitude - point.target) < 1e-10);
      assert.ok(Math.abs(assessment.sunAltitude - point.sun) < 1e-10);
    }
  }
});

test("night submissions require the exact station, target and Hong Kong day as well as both physical conditions", () => {
  const job = NIGHT_JOBS[0], first = winningMinutes(job)[0], correct = skyPreview(job, first.day);
  // A winning local-midnight observation belongs to the previous UTC date.
  assert.notEqual(dateAt(first.day).toISOString().slice(0, 10), job.date);
  assert.equal(verifyNight(job, correct).okay, true);
  for (const [patch, kind] of [[{ siteId: sites[1].id }, "site"], [{ target: "sun" }, "target"],
    [{ day: first.day + 1 }, "date"]]) {
    const result = verifyNight(job, { ...correct, ...patch });
    assert.equal(result.okay, false);
    assert.equal(result.score, 0);
    assert.equal(result.kind, kind);
  }
  const midday = verifyNight(job, skyPreview(job, midnight(job) + 12 / 24));
  assert.equal(midday.nightOkay, false);
  assert.equal(midday.okay, false);
  const venus = NIGHT_JOBS[2], tooEarly = verifyNight(venus, skyPreview(venus, midnight(venus)));
  assert.equal(tooEarly.nightOkay, true);
  assert.equal(tooEarly.heightOkay, false);
  assert.equal(tooEarly.okay, false);
});

test("night rewards keep each mission's best score, do not duplicate completions and reject unavailable previews", () => {
  const log = new ExpeditionLog(new MemoryStorage()), job = NIGHT_JOBS[0], found = winningMinutes(job);
  let best = 0;
  for (const point of found.filter((_, i) => i % 30 === 0)) {
    const result = log.rememberNight(job, skyPreview(job, point.day));
    best = Math.max(best, result.score);
  }
  assert.equal(log.state.nightScores[job.id], best);
  assert.equal(Object.keys(log.state.nightScores).length, 1);
  const low = found.map(point => ({ point, score: verifyNight(job, skyPreview(job, point.day)).score }))
    .sort((a, b) => a.score - b.score)[0];
  log.rememberNight(job, skyPreview(job, low.point.day));
  assert.equal(log.state.nightScores[job.id], best);
  for (const preview of [null, {}, { ...skyPreview(job, firstDay()), day: Infinity },
    { target: "constructor", siteId: "bad", day: job.day }]) {
    const result = log.rememberNight(job, preview);
    assert.equal(result.okay, false);
    assert.equal(result.score, 0);
  }
  assert.equal(Object.keys(log.state.nightScores).length, 1);
  assert.throws(() => verifyNight("unknown-job", null), RangeError);
  assert.equal(log.setNightIndex(-1), false);
  assert.equal(log.setNightIndex(3), false);
  assert.equal(log.setNightIndex(2), true);
  function firstDay() { return found[0].day; }
});

test("expedition UI calls the supplied camera and sky APIs, keeps stable buttons, and hides its dock in expanded mode", () => {
  const storage = new MemoryStorage(), p = environment({ storage });
  let current = delivery("earth", { following: null, paused: false, expanded: false }), sky = null, mounted;
  const calls = { follow: 0, pause: 0, focus: 0, opens: [] };
  const api = {
    snapshot: () => current,
    skySnapshot: () => sky,
    followSelected() { calls.follow++; current = { ...current, following: current.selected }; mounted?.update(); },
    pause() { calls.pause++; current = { ...current, paused: true }; mounted?.update(); },
    focusMap() { calls.focus++; },
    openSky(settings) { calls.opens.push(settings); sky = { ...settings }; mounted?.update(); }
  };
  const find = (node, predicate) => predicate(node) ? node : node.children.map(child => find(child, predicate)).find(Boolean);
  const namedButton = (node, name) => {
    const result = find(node, element => element.tagName === "BUTTON" && element.textContent === name);
    assert.ok(result, "Missing button " + name); return result;
  };
  mounted = mountExpedition(p.doc, p.win, api);
  const host = p.get("expedition-host"), skyHost = p.get("sky-mission-host");
  const details = find(host, node => node.className === "exp-details");
  assert.equal(details.hidden, true);
  namedButton(host, "星際速遞").click();
  const run = stored(storage).courier;
  current.selected = run.route[0]; mounted.update();
  const courier = find(host, node => node.tagName === "SECTION" && node.hidden === false && node.className === "exp-mode");
  const follow = namedButton(courier, "跟住已選星球");
  follow.click(); assert.equal(calls.follow, 1);
  const handoff = namedButton(courier, "交件");
  mounted.update(); mounted.update();
  assert.equal(namedButton(courier, "交件"), handoff);
  handoff.click();
  assert.equal(stored(storage).courier.score, 150);
  assert.ok(stored(storage).stamps.includes(run.route[0]));
  const dock = find(p.doc.body, node => node.className === "exp-dock");
  assert.equal(dock.hidden, false);
  current.expanded = true; mounted.update();
  assert.equal(dock.hidden, true);
  assert.equal(p.doc.body.classList.contains("exp-courier-dock"), false);
  current.expanded = false; mounted.update();
  assert.equal(dock.hidden, false);
  namedButton(host, "九龍塘夜更").click();
  assert.equal(dock.hidden, true);
  namedButton(host, "去觀測台開始").click();
  assert.equal(calls.opens.length, 1);
  assert.deepEqual(calls.opens[0], { target: NIGHT_JOBS[0].target, day: NIGHT_JOBS[0].day, siteId: "kowloon" });
  assert.equal(skyHost.hidden, false);
  sky.day = winningMinutes(NIGHT_JOBS[0])[0].day; mounted.update();
  namedButton(skyHost, "提交觀測").click();
  assert.ok(stored(storage).nightScores["moon-night"] >= 100);
  namedButton(skyHost, "下一晚 →").click();
  assert.equal(calls.opens.at(-1).target, "jupiter");
  assert.equal(localDay(calls.opens.at(-1).day), NIGHT_JOBS[1].date);
});
