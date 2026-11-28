"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { application, MemoryStorage } = require("./fixtures.js");
const { FIELD_JOBS, STORAGE_KEY } = require("../js/fieldwork.js");
const { SITES } = require("../js/hk-geography.js");
const { observerAt, observe, degrees } = require("../js/sky.js");

const text = (page, id) => page.get(id).textContent;
const mainTime = page => page.get("sim-date").getAttribute("datetime") + "T" + text(page, "sim-hour");
const clockText = minute => String(Math.floor(minute / 60)).padStart(2, "0") + ":" + String(minute % 60).padStart(2, "0");
const page = options => application({ classic: true, offline: true, ...options });

function change(p, id, value, event = "change") {
  const node = p.get(id);
  node.value = String(value);
  node.emit(event);
}
function setMainTime(p, value) {
  p.get("time-open").click();
  change(p, "time-input", value);
  p.get("time-form").emit("submit");
  assert.equal(p.get("time-dialog").open, false);
}
function openField(p) {
  const opener = p.get("field-open");
  opener.focus(); opener.click();
  assert.equal(p.get("observatory-dialog").open, true);
  assert.equal(p.get("field-scene").hidden, false);
}
function card(p, job) {
  const button = p.get("field-mission-cards").children.find(node => node.children[0]?.textContent === job.name);
  assert.ok(button, "Missing actual mission button: " + job.id);
  return button;
}
function aimAt(p, job) {
  const sight = observe(job.target, observerAt(job.day, SITES[job.siteId]));
  const bearing = (Math.round(degrees(sight.azimuth) * 2) / 2) % 360;
  const elevation = Math.min(90, Math.round(degrees(sight.altitude) * 2) / 2);
  assert.ok(bearing >= 0 && bearing <= 359.5 && Number.isInteger(bearing * 2));
  assert.ok(elevation >= -10 && elevation <= 90 && Number.isInteger(elevation * 2));
  change(p, "field-bearing", bearing, "input");
  change(p, "field-elevation", elevation, "input");
  return { bearing, elevation };
}
function capture(p, job) {
  card(p, job).click();
  aimAt(p, job);
  p.get("field-capture").click();
}
function officialButton(p, label) {
  const button = p.get("hk-reference-events").children.find(node => node.children[0]?.textContent === label);
  assert.ok(button, "Missing actual official-time button: " + label);
  return button;
}
function walk(node) { return [node, ...node.children.flatMap(walk)]; }
function assertFiniteScene(p) {
  // Static HTML nodes are independently registered by the fixture; dynamic
  // children retain their real parent/child structure and SVG attributes.
  const roots = ["field-svg", "field-grid", "field-clouds", "field-water-lines", "field-buildings",
    "field-targets", "field-shadow-line", "field-horizon", "field-ground"];
  const numeric = /^(?:x|y|x1|y1|x2|y2|cx|cy|r|rx|ry|width|height|opacity|fill-opacity|stroke-opacity|stroke-width)$/;
  let attributes = 0;
  for (const id of roots) for (const node of walk(p.get(id))) for (const [name, value] of node.attrs) {
    assert.doesNotMatch(value, /NaN|Infinity|undefined/, id + " " + name);
    if (numeric.test(name)) {
      assert.ok(Number.isFinite(Number(value)), id + " " + name + "=" + value);
      attributes++;
    }
    if (name === "d" || name === "viewBox") {
      const values = value.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) || [];
      assert.ok(values.every(number => Number.isFinite(Number(number))));
    }
  }
  assert.ok(attributes > 100, "The test must inspect the generated scene, not only an empty SVG element");
  assert.doesNotMatch(p.get("altitude-fill").style.clipPath, /NaN|Infinity|undefined/);
  for (const id of ["sky-alt", "sky-az", "field-aim-status", "field-shadow-readout"]) {
    assert.doesNotMatch(text(p, id), /NaN|Infinity|undefined/);
  }
}

test("the homepage field opener previews harbour sunset at 17:36 HKT, preserves the main clock and restores focus", () => {
  const p = page({ offline: false });
  setMainTime(p, "2026-03-04T05:06");
  const before = mainTime(p);
  openField(p);
  assert.equal(p.get("sky-site").value, "harbour");
  assert.equal(p.get("sky-target").value, "sun");
  assert.equal(text(p, "sky-date"), "01 Jan 2026");
  assert.equal(text(p, "sky-time"), "17:36 UTC+8");
  assert.equal(text(p, "field-clock"), "2026-01-01\n17:36 HKT");
  assert.equal(p.get("field-minute").value, "1056");
  assert.equal(p.get("sky-minute").value, "1056");
  assert.equal(p.doc.activeElement, p.get("sky-target"));
  assert.ok(p.get("eyepiece").gl);
  assert.equal(mainTime(p), before);
  assert.equal(p.get("field-align").disabled, false);
  p.get("sky-close").click();
  assert.equal(p.get("observatory-dialog").open, false);
  assert.equal(p.doc.activeElement, p.get("field-open"));
  assert.equal(mainTime(p), before);
});

test("all three actual mission cards require manual half-degree aiming and award each capture only once", () => {
  const p = page(); openField(p);
  const before = mainTime(p);
  assert.equal(p.get("field-mission-cards").children.length, 3);
  for (const [index, job] of FIELD_JOBS.entries()) {
    const button = card(p, job); button.click();
    assert.equal(button.getAttribute("aria-pressed"), "true");
    assert.equal(p.get("sky-site").value, job.siteId);
    assert.equal(p.get("sky-target").value, job.target);
    assert.ok(text(p, "field-clock").startsWith(job.date + "\n"));
    assert.equal(p.get("field-align").disabled, true);
    assert.equal(p.get("field-capture").disabled, false);
    assert.equal(p.get("field-weather").value, "clear");
    p.get("field-capture").click();
    assert.equal(text(p, "field-mission-count"), index + " / 3");
    assert.match(text(p, "field-mission-feedback"), /再校準/);
    const aim = aimAt(p, job);
    assert.equal(Number(p.get("field-bearing").value), aim.bearing);
    assert.equal(Number(p.get("field-elevation").value), aim.elevation);
    p.get("field-capture").click();
    assert.equal(text(p, "field-mission-count"), (index + 1) + " / 3");
    assert.match(text(p, "field-mission-feedback"), /收錄成功/);
    assert.equal(button.classList.contains("completed"), true);
    p.get("field-capture").click();
    assert.equal(text(p, "field-mission-count"), (index + 1) + " / 3");
    assert.match(text(p, "field-mission-feedback"), /已經/);
    assert.equal(mainTime(p), before);
  }
  assert.match(text(p, "field-save-status"), /只保留喺今次頁面/);
  assert.equal(p.get("eyepiece").hidden, true);
  assertFiniteScene(p);
});

test("completed field cards reload from their own storage key and repeated captures cannot add duplicate badges", () => {
  const storage = new MemoryStorage();
  storage.setItem("orbit-atlas.observation.v1/earth/mars/0", "Existing observation");
  const p = page({ storage }); openField(p); capture(p, FIELD_JOBS[0]);
  assert.match(text(p, "field-save-status"), /儲喺瀏覽器/);
  assert.deepEqual(JSON.parse(storage.getItem(STORAGE_KEY)), { version: 1, captured: [FIELD_JOBS[0].id] });
  const q = page({ storage }); openField(q);
  assert.equal(text(q, "field-mission-count"), "1 / 3");
  assert.equal(card(q, FIELD_JOBS[0]).classList.contains("completed"), true);
  assert.equal(card(q, FIELD_JOBS[1]).classList.contains("completed"), false);
  capture(q, FIELD_JOBS[0]);
  assert.equal(text(q, "field-mission-count"), "1 / 3");
  assert.match(text(q, "field-mission-feedback"), /已經/);
  capture(q, FIELD_JOBS[1]);
  assert.equal(text(q, "field-mission-count"), "2 / 3");
  assert.deepEqual(JSON.parse(storage.getItem(STORAGE_KEY)).captured, FIELD_JOBS.slice(0, 2).map(job => job.id));
  assert.equal(storage.getItem("orbit-atlas.observation.v1/earth/mars/0"), "Existing observation");
});

test("denied storage and quota failures show the session-only message while successive captures remain playable", () => {
  const quota = new MemoryStorage();
  quota.setItem = () => { throw new Error("Quota exceeded"); };
  for (const options of [{ denyStorage: true }, { storage: quota }]) {
    const p = page(options); openField(p);
    for (let i = 0; i < 2; i++) {
      capture(p, FIELD_JOBS[i]);
      assert.equal(text(p, "field-mission-count"), (i + 1) + " / 3");
      assert.match(text(p, "field-mission-feedback"), /收錄成功/);
      assert.match(text(p, "field-save-status"), /只保留喺今次頁面/);
    }
    p.get("sky-close").click(); openField(p);
    assert.equal(text(p, "field-mission-count"), "2 / 3");
    assert.equal(card(p, FIELD_JOBS[0]).classList.contains("completed"), true);
    capture(p, FIELD_JOBS[2]);
    assert.equal(text(p, "field-mission-count"), "3 / 3");
    assert.equal(p.frames.size, 0);
  }
});

test("all six January 1 official event buttons preview their exact HKT minute without moving morning moonset to tomorrow", () => {
  const p = page(); openField(p);
  const before = mainTime(p);
  const expected = [["日出", "sun", "07:03"], ["日上中天", "sun", "12:27"], ["日落", "sun", "17:51"],
    ["月出", "moon", "15:28"], ["月上中天", "moon", "22:34"], ["月落", "moon", "04:33"]];
  assert.equal(p.get("hk-reference-events").children.length, 6);
  for (const [label, target, time] of expected) {
    const button = officialButton(p, label);
    assert.equal(button.disabled, false);
    assert.equal(button.children[1].textContent, time);
    button.click();
    assert.equal(p.get("sky-target").value, target);
    assert.equal(text(p, "sky-time"), time + " UTC+8");
    assert.equal(text(p, "sky-date"), "01 Jan 2026");
    assert.equal(text(p, "field-clock"), "2026-01-01\n" + time + " HKT");
    assert.equal(button.getAttribute("aria-pressed"), "true");
    assert.equal(p.get("hk-reference-events").children.filter(node => node.getAttribute("aria-pressed") === "true").length, 1);
    assert.equal(p.get("field-minute").value, p.get("sky-minute").value);
    assert.equal(mainTime(p), before);
  }
  p.get("sky-apply").click();
  assert.equal(mainTime(p), "2025-12-31T20:33");
});

test("January 3 has a disabled official lunar-transit button instead of a fabricated midnight event", () => {
  const p = page(); openField(p);
  p.get("sky-next").click(); p.get("sky-next").click();
  assert.match(text(p, "hk-reference-date"), /^2026-01-03/);
  const button = officialButton(p, "月上中天");
  assert.equal(button.disabled, true);
  assert.equal(button.children[1].textContent, "—");
  assert.match(button.getAttribute("aria-label"), /當日未列事件/);
  assert.equal(p.get("hk-reference-events").children.filter(node => node.disabled).length, 1);
  const before = [text(p, "field-clock"), p.get("sky-target").value, p.get("sky-minute").value, mainTime(p)];
  button.click();
  assert.deepEqual([text(p, "field-clock"), p.get("sky-target").value, p.get("sky-minute").value, mainTime(p)], before);
});

test("moving into 2027 removes stale official times while the harbour scene and model planner keep working", () => {
  const p = page(); openField(p);
  assert.equal(p.get("hk-reference-events").children.length, 6);
  p.get("sky-close").click(); setMainTime(p, "2027-01-01T12:00");
  p.get("sky-open").click();
  assert.equal(p.get("sky-site").value, "harbour");
  assert.equal(p.get("hk-reference-panel").hidden, false);
  assert.equal(p.get("hk-reference-events").children.length, 0);
  assert.match(text(p, "hk-reference-status"), /未收錄官方資料/);
  assert.match(text(p, "hk-reference-comparison"), /冇官方表/);
  assert.equal(p.get("field-scene").hidden, false);
  assert.equal(text(p, "field-clock"), "2027-01-01\n20:00 HKT");
  assert.ok(p.get("sky-events").children.length > 0);
  assertFiniteScene(p);
});

test("overseas stations hide Hong Kong scenes and tables, and local site buttons restore the appropriate views", () => {
  const p = page(); openField(p);
  const before = mainTime(p);
  for (const site of ["cape", "dome"]) {
    change(p, "sky-site", site);
    assert.equal(p.get("field-scene").hidden, true);
    assert.equal(p.get("hk-reference-panel").hidden, true);
    assert.ok(p.get("sky-events").children.length > 0);
  }
  p.get("field-astropark").click();
  assert.equal(p.get("sky-site").value, "astropark");
  assert.equal(p.get("field-scene").hidden, false);
  assert.equal(p.get("field-park").hidden, false);
  assert.equal(p.get("field-landmarks").hidden, true);
  assert.equal(p.get("hk-reference-panel").hidden, false);
  assert.equal(p.get("hk-reference-events").children.length, 6);
  p.get("field-hko").click();
  assert.equal(p.get("sky-site").value, "hko");
  assert.equal(p.get("field-scene").hidden, true);
  assert.equal(p.get("hk-reference-panel").hidden, false);
  assert.equal(p.get("field-hko").getAttribute("aria-pressed"), "true");
  p.get("field-harbour").click();
  assert.equal(p.get("field-scene").hidden, false);
  assert.equal(p.get("field-landmarks").hidden, false);
  assert.equal(p.get("field-park").hidden, true);
  assert.equal(mainTime(p), before);
});

test("the field and observatory minute sliders synchronize in both directions across midnight and day navigation", () => {
  const p = page(); openField(p);
  const before = mainTime(p);
  for (const [control, minutes] of [["field-minute", [0, 273, 1439]], ["sky-minute", [1, 1056, 1200]]]) {
    for (const minute of minutes) {
      change(p, control, minute, "input");
      assert.equal(p.get("sky-minute").value, String(minute));
      assert.equal(p.get("field-minute").value, String(minute));
      assert.equal(text(p, "sky-time"), clockText(minute) + " UTC+8");
      assert.equal(text(p, "field-time-value"), clockText(minute) + " HKT");
      assert.equal(text(p, "field-clock"), "2026-01-01\n" + clockText(minute) + " HKT");
      assert.equal(p.get("field-minute").getAttribute("aria-valuetext"), clockText(minute) + " 香港時間");
      assert.equal(mainTime(p), before);
    }
  }
  p.get("sky-next").click();
  assert.equal(text(p, "field-clock"), "2026-01-02\n20:00 HKT");
  assert.equal(p.get("field-minute").value, p.get("sky-minute").value);
  assert.equal(mainTime(p), before);
});

test("reopening from the homepage clears an active exercise and reenables free alignment without losing captures", () => {
  const p = page(); openField(p); capture(p, FIELD_JOBS[0]);
  card(p, FIELD_JOBS[1]).click();
  assert.equal(p.get("field-align").disabled, true);
  assert.equal(p.get("field-capture").disabled, false);
  p.get("sky-close").click(); openField(p);
  assert.equal(p.get("sky-site").value, "harbour");
  assert.equal(text(p, "field-clock"), "2026-01-01\n17:36 HKT");
  assert.equal(p.get("field-align").disabled, false);
  assert.equal(p.get("field-capture").disabled, true);
  assert.equal(p.get("field-end-mission").disabled, true);
  assert.equal(text(p, "field-mission-count"), "1 / 3");
  assert.equal(p.get("field-mission-cards").children.every(node => node.getAttribute("aria-pressed") === "false"), true);
  p.get("field-align").click();
  const sight = observe("sun", observerAt(FIELD_JOBS[0].day, SITES.harbour));
  assert.equal(Number(p.get("field-bearing").value), Math.round(degrees(sight.azimuth) * 2) / 2);
  assert.equal(Number(p.get("field-elevation").value), Math.round(degrees(sight.altitude) * 2) / 2);
  assert.match(text(p, "field-aim-status"), /喺取景框入面/);
});

test("year 10000 local previews retain their full date, bounded time sliders and finite SVG geometry", () => {
  const p = page();
  setMainTime(p, "9999-12-31T23:59");
  const before = mainTime(p);
  p.get("sky-open").click(); p.get("field-harbour").click();
  assert.equal(text(p, "field-clock"), "+010000-01-01\n07:59 HKT");
  assert.match(text(p, "field-view-title"), /\+010000-01-01/);
  assert.equal(p.get("hk-reference-events").children.length, 0);
  assert.equal(p.get("sky-next").disabled, true);
  for (const id of ["field-minute", "sky-minute"]) {
    assert.equal(p.get(id).min, "0"); assert.equal(p.get(id).max, "479");
    assert.equal(p.get(id).value, "479");
  }
  assertFiniteScene(p);
  change(p, "field-minute", 0, "input");
  assert.equal(text(p, "field-clock"), "+010000-01-01\n00:00 HKT");
  assert.equal(p.get("sky-minute").value, "0");
  p.get("field-astropark").click();
  assert.equal(p.get("field-park").hidden, false);
  assertFiniteScene(p);
  change(p, "sky-minute", 479, "input");
  assert.equal(text(p, "field-clock"), "+010000-01-01\n07:59 HKT");
  assert.equal(p.get("field-minute").value, "479");
  assertFiniteScene(p);
  assert.equal(mainTime(p), before);
});
