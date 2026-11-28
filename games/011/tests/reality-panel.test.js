"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createPage } = require("./support/page");

const text = (p, id) => p.get(id).textContent;
const pressed = (p, id) => p.get(id).getAttribute("aria-pressed");
const archiveScore = p => Number.parseInt(text(p, "reality-score"), 10);
const remaining = p => Number.parseFloat(text(p, "play-time"));
function openArchive(p) {
  p.get("reality-open").click();
  assert.equal(p.get("reality-scene").hidden, false);
  assert.equal(p.get("reality-panel").hidden, false);
  assert.equal(p.doc.body.dataset.scene, "reality");
  assert.equal(p.doc.activeElement, p.get("reality-canvas"));
}
function station(p, id) { p.data("real-site", id).click(); }
function finishArchiveRound(p, id) {
  station(p, id);
  p.get("reality-jump").click();
  p.get("reality-submit").click();
  assert.equal(p.get("reality-next").hidden, false);
  p.get("reality-next").click();
}

test("first-visit teaching can enter the historical archive directly even when WebGL is unavailable", () => {
  for (const noWebGL of [false, true]) {
    const p = createPage({ welcome: true, noWebGL, storageDenied: true });
    assert.equal(p.get("welcome-dialog").open, true);
    assert.equal(p.get("welcome-reality").disabled, false);
    if (noWebGL) assert.equal(p.get("welcome-start").disabled, true);
    p.get("welcome-reality").click();
    assert.equal(p.get("welcome-dialog").open, false);
    assert.equal(p.get("reality-scene").hidden, false);
    assert.equal(p.get("reality-panel").hidden, false);
    assert.equal(p.doc.activeElement, p.get("reality-canvas"));
    assert.equal(p.get("play-session").hidden, true);
    assert.equal(p.frames.size, 0);
    assert.match(text(p, "reality-time-label"), /16\/9 13:00 HKT/);
    assert.ok(p.get("reality-canvas").getContext("2d").calls > 0);
    p.step(120000); assert.equal(p.frames.size, 0);
  }
});

test("opening the archive freezes and restores the exact running or paused 3D scene without catching up elapsed time", () => {
  for (const reducedMotion of [false, true]) {
    const p = createPage({ reducedMotion }); p.step();
    p.input("signal", 3); p.input("light-time", 1125); p.data("speed", "0.5").click();
    p.key("d"); p.key("w"); p.key("b"); p.data("site", "campus").click();
    p.key("c"); p.input("compare-position", 31); p.key("x");
    p.input("section-bearing", 55); p.input("section-distance", 24);
    p.key("p"); p.data("probe", "band").click(); p.get("drift-release").click();
    p.data("layer", "grid").click(); p.run(160, 16);
    const before = p.last(), frames = p.log.rendered.length;
    const route = text(p, "drift-summary");
    openArchive(p);
    assert.equal(p.frames.size, 0, "opening the archive cancels the scheduled simulation frame");
    assert.match(text(p, "status-text"), /香港歷史檔案/);
    p.step(120000); p.input("reality-time", 580); p.get("reality-region").click();
    p.get("reality-zoom-in").click(); station(p, "quarry-bay");
    assert.equal(p.log.rendered.length, frames, "the hidden 3D renderer must remain idle");
    p.get("reality-close").click(); p.step();
    assert.equal(p.get("reality-scene").hidden, true);
    assert.equal(p.get("reality-panel").hidden, true);
    assert.equal(p.doc.body.dataset.scene, "lab");
    assert.equal(p.doc.activeElement, p.get("reality-open"));
    assert.deepEqual(p.last(), before, "returning preserves pose, camera, products, light, layers and instrument settings");
    assert.equal(text(p, "drift-summary"), route);
    assert.equal(p.get("compare-position").value, "31");
    assert.equal(p.get("section-bearing").value, "55");
    assert.equal(p.get("section-distance").value, "24");
    p.step(1000);
    if (reducedMotion) {
      assert.equal(p.last().time, before.time);
      assert.equal(p.frames.size, 0, "a previously paused simulation stays paused");
    } else {
      assert.ok(p.last().time > before.time && p.last().time - before.time < .1,
        "a previously playing simulation resumes with a normal frame, not two minutes of catch-up");
    }
  }
});

test("archive keyboard controls pan and zoom its canvas while all laboratory shortcuts stay isolated", () => {
  const p = createPage({ reducedMotion: true }); p.step();
  const before = p.last(); openArchive(p);
  const canvas = p.get("reality-canvas"), ctx = canvas.getContext("2d"), calls = ctx.calls;
  for (const key of ["ArrowUp", "ArrowDown", " ", "a", "d", "w", "s", "+", "-", "o", "t", "p", "v", "g", "i", "b", "c", "x"]) {
    p.key(key, { target: canvas });
  }
  assert.equal(p.get("signal").value, "5");
  assert.equal(p.frames.size, 0);
  assert.equal(ctx.calls, calls, "document-level laboratory shortcuts must not drive either scene");
  for (const key of ["ArrowLeft", "ArrowRight", "+", "-", "Home"]) {
    const event = canvas.fire("keydown", { key });
    assert.equal(event.defaultPrevented, true);
  }
  assert.ok(ctx.calls > calls, "focused map keyboard controls still redraw the archive");
  p.get("reality-close").click(); p.step();
  assert.deepEqual(p.last(), before);
  assert.equal(p.doc.body.dataset.workspace, "basic");
  assert.equal(p.get("probe-tray").hidden, true);
});

test("the historical timeline shows exact warning transitions, next-day rollover and honest observation labels", () => {
  const p = createPage({ reducedMotion: true }); p.step(); openArchive(p);
  assert.equal(text(p, "reality-time-label"), "16/9 13:00 HKT");
  assert.match(text(p, "reality-legend"), /大約 13:00.*約 100 km/);
  assert.match(text(p, "reality-track"), /線性內插/);
  assert.match(text(p, "reality-track"), /10 分鐘平均/);
  assert.match(text(p, "reality-weather"), /日出 06:10.*日落 18:26/);
  assert.match(text(p, "reality-weather"), /天文預算.*原創示意/);
  for (const [minute, label] of [[0, "三號強風"], [69, "三號強風"], [70, "八號東北"],
    [459, "八號東北"], [460, "九號"], [579, "九號"], [580, "十號"],
    [1179, "十號"], [1180, "八號東南"], [1440, "八號東南"]]) {
    p.input("reality-time", minute);
    assert.match(text(p, "reality-signal"), new RegExp("歷史警告：" + label));
    assert.match(p.get("reality-time").getAttribute("aria-valuetext"), new RegExp(label));
  }
  assert.equal(text(p, "reality-time-label"), "17/9 00:00 HKT");
  assert.equal(p.get("reality-date").getAttribute("datetime"), "2018-09-17");
  assert.match(text(p, "reality-observation"), /16\/9 13:28 HKT.*977\.0 hPa/);
  assert.match(text(p, "reality-observation"), /只對應列出時間.*唔係滑桿當刻嘅連續實測/);
  assert.doesNotMatch(text(p, "reality-observation"), /17\/9 00:00/,
    "moving the timeline must not relabel a station extremum as a new observation");
  p.data("history-minute", "580").click();
  assert.equal(p.get("reality-time").value, "580");
  assert.equal(p.get("reality-date").getAttribute("datetime"), "2018-09-16");
  assert.equal(p.data("history-minute", "580").getAttribute("aria-pressed"), "true");
  p.input("reality-time", 840);
  assert.match(text(p, "reality-track"), /天文台六小時最佳路徑資料點/);
  assert.doesNotMatch(text(p, "reality-track"), /線性內插/);
  station(p, "waglan");
  const wind = text(p, "reality-observation");
  assert.match(wind, /10:14 HKT.*最大陣風 220 km\/h/);
  assert.match(wind, /11:00 HKT.*最高小時平均風速 158 km\/h/);
  assert.match(wind, /11:00 結束嘅 60 分鐘平均/);
  p.input("reality-time", 0); assert.equal(text(p, "reality-observation"), wind);
  p.get("reality-jump").click(); assert.equal(p.get("reality-time").value, "614");
  station(p, "quarry-bay");
  assert.match(text(p, "reality-observation"), /最高總水位 3\.88 m CD/);
  assert.match(text(p, "reality-observation"), /最大風暴潮增水 2\.35 m/);
  assert.match(text(p, "reality-observation"), /海圖基準面以上/);
  assert.match(text(p, "reality-observation"), /天文潮水位以上嘅增水/);
  p.get("reality-jump").click(); assert.equal(p.get("reality-time").value, "882");
  station(p, "tai-po-kau");
  assert.match(text(p, "reality-observation"), /4\.71 m CD/);
  assert.match(text(p, "reality-observation"), /3\.40 m/);
  p.get("reality-jump").click(); assert.equal(p.get("reality-time").value, "754");
});

test("accessible station choices move to a map that actually displays the selected station", () => {
  const p = createPage({ reducedMotion: true }); p.step(); openArchive(p);
  assert.equal(pressed(p, "reality-city"), "true");
  for (const id of ["waglan", "quarry-bay", "tai-po-kau"]) {
    p.get("reality-region").click(); assert.equal(pressed(p, "reality-region"), "true");
    station(p, id);
    assert.equal(pressed(p, "reality-local"), "true", id + " is omitted by the regional marker layer and must be shown locally");
    assert.equal(p.data("real-site", id).getAttribute("aria-pressed"), "true");
    assert.match(text(p, "reality-map-title"), /香港觀測站/);
    assert.match(text(p, "reality-coordinates"), /22\.\d+° N · 114\.\d+° E/);
    assert.ok(text(p, "reality-place").trim());
  }
  p.get("reality-city").click(); station(p, "hko");
  assert.equal(pressed(p, "reality-city"), "true");
  assert.equal(p.data("real-site", "hko").getAttribute("aria-pressed"), "true");
  assert.match(text(p, "reality-place"), /天文台/);
  assert.match(p.get("reality-canvas").getAttribute("aria-label"), /目前選擇.*天文台/);
});

test("the complete archive mission permits safe retries, requires explicit feedback advancement and restarts cleanly", () => {
  const p = createPage({ reducedMotion: true }); p.step(); openArchive(p);
  p.get("reality-mission-start").click();
  assert.match(text(p, "reality-mission-title"), /01/);
  assert.equal(p.get("reality-mission-title").getAttribute("tabindex"), "-1",
    "the heading must be programmatically focusable in a real browser");
  assert.equal(p.doc.activeElement, p.get("reality-mission-title"));
  assert.equal(archiveScore(p), 0);
  station(p, "waglan"); p.input("reality-time", 808); p.get("reality-submit").click();
  assert.equal(archiveScore(p), 0); assert.match(text(p, "reality-feedback"), /未符合/);
  station(p, "hko"); p.input("reality-time", 802); p.get("reality-submit").click();
  assert.equal(archiveScore(p), 0); assert.match(text(p, "reality-feedback"), /13:28/);
  p.input("reality-time", 803); p.get("reality-submit").click();
  assert.equal(archiveScore(p), 100); assert.match(text(p, "reality-feedback"), /核對成功.*13:28/);
  assert.equal(p.get("reality-submit").hidden, true); assert.equal(p.get("reality-next").hidden, false);
  assert.equal(p.doc.activeElement, p.get("reality-next"));
  p.get("reality-submit").fire("click"); p.step(120000);
  assert.equal(archiveScore(p), 100); assert.match(text(p, "reality-mission-title"), /01/);
  p.get("reality-close").click(); p.step(); openArchive(p);
  assert.equal(archiveScore(p), 100); assert.equal(p.get("reality-next").hidden, false);
  p.get("reality-next").click();
  assert.match(text(p, "reality-mission-title"), /02/);
  assert.equal(p.doc.activeElement, p.get("reality-mission-title"));
  station(p, "waglan"); p.input("reality-time", 660); p.get("reality-submit").click();
  assert.equal(archiveScore(p), 100); assert.match(text(p, "reality-feedback"), /10:14/,
    "the hourly-average time must not pass the gust task");
  finishArchiveRound(p, "waglan");
  assert.equal(archiveScore(p), 200); assert.match(text(p, "reality-mission-title"), /03/);
  finishArchiveRound(p, "quarry-bay");
  assert.equal(archiveScore(p), 300); assert.match(text(p, "reality-score"), /已核對 3 \/ 3/);
  assert.equal(text(p, "reality-mission-title"), "山竹歷史觀測員");
  assert.match(text(p, "reality-feedback"), /2\.35 m.*唔同基準/);
  assert.equal(p.get("reality-submit").hidden, true); assert.equal(p.get("reality-next").hidden, true);
  assert.equal(p.get("reality-mission-start").hidden, false);
  assert.equal(p.doc.activeElement, p.get("reality-mission-start"));
  p.get("reality-mission-start").click();
  assert.equal(archiveScore(p), 0); assert.match(text(p, "reality-score"), /已核對 0 \/ 3/);
  assert.match(text(p, "reality-mission-title"), /01/);
  assert.equal(p.get("reality-submit").disabled, false);
});

test("an active or feedback-stage simulation challenge blocks archive entry without stealing its clock", () => {
  const p = createPage({ reducedMotion: true }); p.get("play-rain").click(); p.step();
  p.step(2000); assert.equal(remaining(p), 58);
  assert.equal(p.get("reality-open").disabled, true);
  p.get("tutorial-open").click();
  assert.equal(p.get("welcome-reality").disabled, true);
  p.get("welcome-start").click(); p.step();
  p.get("reality-open").click(); p.step(1000);
  assert.equal(p.get("reality-scene").hidden, true);
  assert.equal(p.get("play-panel").dataset.status, "active");
  assert.equal(remaining(p), 57, "a blocked archive button must not pause or reset the existing challenge");
  p.data("probe", "band").click(); p.get("play-submit").click();
  assert.equal(p.get("play-panel").dataset.status, "feedback");
  const held = remaining(p);
  assert.equal(p.get("reality-open").disabled, true);
  p.get("reality-open").click(); p.step(60000);
  assert.equal(p.get("reality-scene").hidden, true); assert.equal(remaining(p), held);
  p.get("play-exit").click(); p.step();
  assert.equal(p.get("reality-open").disabled, false);
  openArchive(p);
});

test("the historical map and all three archive rounds remain usable without WebGL or local storage", () => {
  const p = createPage({ noWebGL: true, storageDenied: true });
  assert.equal(p.get("graphics-message").hidden, false);
  assert.equal(p.get("play-training").disabled, true);
  assert.equal(p.get("reality-open").disabled, false);
  openArchive(p);
  assert.ok(p.get("reality-canvas").getContext("2d").calls > 0);
  assert.equal(p.get("reality-canvas").width, 900);
  assert.equal(p.get("reality-canvas").height, 420);
  p.get("reality-region").click(); p.input("reality-time", 70);
  assert.match(text(p, "reality-signal"), /八號東北/);
  p.get("reality-mission-start").click();
  for (const id of ["hko", "waglan", "quarry-bay"]) finishArchiveRound(p, id);
  assert.equal(archiveScore(p), 300);
  assert.equal(text(p, "reality-mission-title"), "山竹歷史觀測員");
  assert.equal(p.log.rendered.length, 0); assert.equal(p.frames.size, 0);
  p.get("reality-close").click();
  assert.equal(p.get("pause").disabled, true); assert.equal(p.frames.size, 0);
  openArchive(p); assert.equal(archiveScore(p), 300);
});

test("cancelled, lost and closed map gestures release all pointers and cannot leak into the next visit", () => {
  const p = createPage({ reducedMotion: true }); p.step(); openArchive(p);
  const canvas = p.get("reality-canvas"), ctx = canvas.getContext("2d");
  const point = (pointerId, clientX, clientY) => ({ pointerId, clientX, clientY, button: 0 });
  for (const cancel of ["pointercancel", "lostpointercapture", "close"]) {
    canvas.fire("pointerdown", point(51, 330, 180));
    canvas.fire("pointerdown", point(52, 560, 240));
    assert.equal(canvas.hasPointerCapture(51), true); assert.equal(canvas.hasPointerCapture(52), true);
    const before = ctx.calls;
    canvas.fire("pointermove", point(52, 650, 280));
    p.step();
    assert.ok(ctx.calls > before, "a live pinch must still zoom the map");
    if (cancel === "close") { p.get("reality-close").click(); p.step(); openArchive(p); }
    else canvas.fire(cancel, point(51, 330, 180));
    assert.equal(canvas.hasPointerCapture(51), false); assert.equal(canvas.hasPointerCapture(52), false);
    const cancelled = ctx.calls;
    canvas.fire("pointermove", point(51, 20, 40));
    canvas.fire("pointermove", point(52, 850, 390));
    canvas.fire("pointerup", point(51, 20, 40)); canvas.fire("pointerup", point(52, 850, 390));
    assert.equal(ctx.calls, cancelled, "events from cancelled fingers must not pan, zoom or select a marker");
  }
  canvas.fire("pointerdown", point(61, 5, 5));
  const start = ctx.calls;
  canvas.fire("pointermove", point(61, 8, 9));
  assert.equal(ctx.calls, start, "five CSS pixels of touch jitter do not move the map");
  canvas.fire("pointermove", point(61, 11, 10));
  p.step();
  assert.ok(ctx.calls > start, "a fresh intentional drag still works after cancellation");
  canvas.fire("pointercancel", point(61, 11, 10));
});

test("native and fallback fullscreen keep the historical map, time and mission controls in the viewport", async () => {
  for (const fullscreen of ["native", "reject"]) {
    const p = createPage({ reducedMotion: true, fullscreen }); p.step(); openArchive(p);
    const viewport = p.get("viewport");
    await p.get("reality-fullscreen").click().done;
    assert.ok(p.doc.fullscreenElement === viewport || viewport.classList.contains("is-expanded"));
    assert.equal(pressed(p, "reality-fullscreen"), "true");
    for (const id of ["reality-canvas", "reality-time", "reality-submit", "reality-next", "reality-mission-start"]) {
      assert.ok(viewport.contains(p.get(id)), id + " must remain in the fullscreen subtree");
    }
    p.get("reality-mission-start").click(); finishArchiveRound(p, "hko");
    assert.equal(archiveScore(p), 100);
    await p.get("reality-fullscreen").click().done;
    assert.equal(p.doc.fullscreenElement, null); assert.equal(viewport.classList.contains("is-expanded"), false);
    assert.equal(pressed(p, "reality-fullscreen"), "false");
    assert.equal(p.get("reality-panel").hidden, false); assert.equal(p.frames.size, 0);
  }
});

test("repeated regional panning at maximum zoom-out stays drawable and can be reset", () => {
  const p = createPage({ reducedMotion: true }); p.step(); openArchive(p);
  p.get("reality-region").click();
  for (let i = 0; i < 6; i++) p.get("reality-zoom-out").click();
  const canvas = p.get("reality-canvas"), ctx = canvas.getContext("2d"), before = ctx.calls;
  assert.doesNotThrow(() => {
    for (let i = 0; i < 10; i++) {
      canvas.fire("pointerdown", { pointerId: 71, button: 0, clientX: 50, clientY: 200 });
      canvas.fire("pointermove", { pointerId: 71, button: 0, clientX: 850, clientY: 200 });
      canvas.fire("pointerup", { pointerId: 71, button: 0, clientX: 850, clientY: 200 });
      p.step();
    }
    p.get("reality-reset").click(); p.input("reality-time", 1180);
  });
  assert.ok(ctx.calls > before);
  assert.match(text(p, "reality-map-title"), /華南路徑/);
  assert.match(text(p, "reality-signal"), /八號東南/);
});

test("dense pointer and wheel events share one paint frame and page suspension cancels pending map work", () => {
  const p = createPage({ reducedMotion: true }); p.step(); openArchive(p);
  const canvas = p.get("reality-canvas"), ctx = canvas.getContext("2d");
  const point = (x, y) => ({ pointerId: 91, button: 0, clientX: x, clientY: y });
  canvas.fire("pointerdown", point(300, 200));
  const before = ctx.calls;
  for (let i = 1; i <= 20; i++) canvas.fire("pointermove", point(300 + i * 4, 200 + i));
  assert.equal(ctx.calls, before, "input events do not perform twenty full map paints");
  assert.equal(p.frames.size, 1, "only the latest map view waits for the next display frame");
  canvas.fire("pointerup", point(380, 220));
  p.step(); assert.ok(ctx.calls > before); assert.equal(p.frames.size, 0);
  for (let i = 0; i < 10; i++) canvas.fire("wheel", { clientX: 400, clientY: 200, deltaY: 5, deltaMode: 0 });
  assert.equal(p.frames.size, 1);
  p.win.fire("pagehide", { persisted: true });
  assert.equal(p.frames.size, 0, "page cache suspension must cancel a pending map frame");
  p.win.fire("pageshow", { persisted: true });
  const resumed = ctx.calls;
  canvas.fire("pointermove", point(20, 20));
  p.step(); assert.equal(ctx.calls, resumed, "a cached page cannot resume an old finger drag");
  canvas.fire("wheel", { clientX: 400, clientY: 200, deltaY: 5, deltaMode: 0 });
  p.get("reality-close").click(); p.step();
  assert.equal(p.frames.size, 0);
});
