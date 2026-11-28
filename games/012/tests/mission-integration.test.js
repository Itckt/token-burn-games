"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { application, MemoryStorage } = require("./fixtures.js");
const { byId, planets } = require("../js/catalog.js");
const { parseUTCMinute } = require("../js/time.js");
const { CLUES, NIGHT_JOBS, verifyNight, STORAGE_KEY } = require("../js/expedition.js");

function walk(node) { return [node, ...(node.children || []).flatMap(walk)]; }
function find(node, predicate) {
  const found = walk(node).find(predicate);
  assert.ok(found, "Expected interface control was not mounted");
  return found;
}
const button = (node, text) => find(node, el => el.tagName === "BUTTON" && el.textContent === text);
const withClass = (node, name) => find(node, el => el.classList.contains(name));
function follow(page, id) {
  page.key(String(byId[id].order));
  if (page.get("follow").getAttribute("aria-pressed") !== "true") page.get("follow").click();
  assert.equal(page.get("view-name").textContent, "Following " + byId[id].name);
}

test("a complete courier route works through actual atlas selection and follow callbacks, then resumes after reload", () => {
  const storage = new MemoryStorage(), p = application({ storage });
  const host = p.get("expedition-host");
  button(host, "星際速遞").click();
  for (let round = 0; round < 5; round++) {
    const clue = withClass(host, "exp-clue").textContent;
    const target = Object.keys(CLUES).find(id => CLUES[id] === clue);
    assert.ok(target);
    if (round === 0) {
      const wrong = planets.find(body => body.id !== target).id;
      follow(p, wrong); button(host, "交件").click();
      assert.match(withClass(host, "exp-feedback").textContent, /唔係/);
    }
    follow(p, target); button(host, "交件").click();
    const metadata = withClass(host, "exp-meta").textContent;
    assert.match(metadata, new RegExp((round + 1) + " / 5"));
    // A repeated event cannot award points even if a stale UI click arrives.
    button(host, "交件").emit("click");
    assert.equal(withClass(host, "exp-meta").textContent, metadata);
    if (round < 4) button(host, "下一站 →").click();
  }
  assert.match(withClass(host, "exp-summary").textContent, /護照 5\/8/);
  assert.match(withClass(host, "exp-meta").textContent, /700 \/ 750/);
  const q = application({ storage }), reopened = q.get("expedition-host");
  button(reopened, "星際速遞").click();
  assert.match(withClass(reopened, "exp-meta").textContent, /5 \/ 5.*700 \/ 750/);
  button(reopened, "再開一條路線").click();
  assert.match(withClass(reopened, "exp-meta").textContent, /0 \/ 5.*0 \/ 750/);
  assert.match(withClass(reopened, "exp-summary").textContent, /最高 700/);
});

test("all three night jobs use the real observatory slider and submissions without changing the main paused clock", () => {
  const storage = new MemoryStorage(), p = application({ storage });
  p.get("play").click();
  const clock = [p.get("sim-date").textContent, p.get("sim-hour").textContent];
  const host = p.get("expedition-host"), mission = p.get("sky-mission-host");
  button(host, "九龍塘夜更").click();
  button(host, "去觀測台開始").click();
  for (let index = 0; index < NIGHT_JOBS.length; index++) {
    const job = NIGHT_JOBS[index];
    assert.equal(p.get("observatory-dialog").open, true);
    assert.equal(p.get("sky-site").value, "kowloon");
    assert.equal(p.get("sky-target").value, job.target);
    const midnight = parseUTCMinute(job.date + "T00:00") - 8 / 24;
    let winningMinute = -1;
    for (let minute = 0; minute < 1440; minute++) {
      if (verifyNight(job, { siteId: "kowloon", target: job.target, day: midnight + minute / 1440 }).okay) {
        winningMinute = minute; break;
      }
    }
    assert.ok(winningMinute >= 0);
    p.get("sky-minute").value = String(winningMinute);
    p.get("sky-minute").emit("input");
    assert.equal(walk(mission).filter(node => node.classList.contains("is-good")).length, 2);
    button(mission, "提交觀測").click();
    assert.match(withClass(mission, "exp-feedback").textContent, /觀測成功/);
    assert.equal(Object.keys(JSON.parse(storage.getItem(STORAGE_KEY)).nightScores).length, index + 1);
    assert.deepEqual([p.get("sim-date").textContent, p.get("sim-hour").textContent], clock);
    if (index < 2) button(mission, "下一晚 →").click();
  }
  assert.match(withClass(mission, "exp-feedback").textContent, /三晚夜更全部完成/);
  assert.match(withClass(host, "exp-summary").textContent, /夜更 3\/3/);
  assert.equal(p.get("status-text").textContent, "Paused");
});

test("a paused courier's mobile dock returns immediately when an observing dialog closes", () => {
  const p = application();
  p.doc.querySelector = () => ["controls-dialog", "time-dialog", "observatory-dialog", "encounter-dialog"]
    .map(p.get).find(node => node.open) || null;
  const host = p.get("expedition-host"), dock = withClass(p.doc.body, "exp-dock");
  p.get("play").click();
  button(host, "星際速遞").click();
  assert.equal(dock.hidden, false);
  p.get("sky-open").click();
  assert.equal(dock.hidden, true);
  p.get("sky-close").click();
  assert.equal(dock.hidden, false);
  p.get("expand").click();
  assert.equal(dock.hidden, true);
  p.key("Escape");
  assert.equal(dock.hidden, false);
});
