"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const history = require("../js/history");
const close = (a, b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) <= tolerance, a + " differs from " + b);

test("history preserves official UTC fixes and converts to HKT across midnight without host timezone", () => {
  assert.equal(history.formatHKT(0), "16/9 00:00 HKT");
  assert.equal(history.formatHKT(808), "16/9 13:28 HKT");
  assert.equal(history.formatHKT(1440), "17/9 00:00 HKT");
  assert.equal(history.formatHKT(-1540), "14/9 22:20 HKT");
  assert.equal(history.formatHKT(882, false), "14:42 HKT");
  const fix = history.TRACK.find(row => row.utc === "2018-09-16T00:00:00Z");
  assert.equal(fix.minute, 480); assert.equal(fix.hkt, "16/9 08:00 HKT");
  assert.equal(fix.lat, 20.7); assert.equal(fix.lon, 115.1);
  assert.equal(fix.centralPressureHpa, 950); assert.equal(fix.maxWindMS, 49);
  close(fix.maxWindKmh, 176.4); assert.equal(fix.windAveragingMinutes, 10);
  assert.equal(history.formatHKT(NaN), "—");
});

test("best-track interpolation is explicit, brackets the whole replay and never invents a measured fix", () => {
  assert.ok(history.TRACK[0].minute < history.REPLAY_START);
  assert.ok(history.TRACK.at(-1).minute > history.REPLAY_END);
  const exact = history.at(840);
  assert.equal(exact.interpolated, false); assert.equal(exact.kind, "best-track-estimate");
  assert.equal(exact.lat, 21.5); assert.equal(exact.lon, 113.5);
  assert.equal(exact.maxWindMS, 49); assert.equal(exact.centralPressureHpa, 950);
  const middle = history.at(1020);
  close(middle.lat, 21.75); close(middle.lon, 112.6);
  close(middle.maxWindMS, 44); close(middle.maxWindKmh, 158.4);
  close(middle.centralPressureHpa, 957.5);
  assert.equal(middle.interpolated, true); assert.equal(middle.kind, "best-track-interpolation");
  assert.equal(middle.fromMinute, 840); assert.equal(middle.toMinute, 1200);
  assert.equal(middle.category, null, "a changed categorical class has no precise interpolated transition time");
  for (const minute of [0, 780, 1440]) {
    const pose = history.at(minute);
    assert.equal(pose.minute, minute); assert.equal(pose.clamped, false);
    assert.equal(pose.interpolated, true);
    assert.ok([pose.lat, pose.lon, pose.maxWindMS, pose.centralPressureHpa].every(Number.isFinite));
  }
  assert.equal(history.TRACK.some(fix => fix.minute === 780), false, "the approximate closest-approach event is not a fabricated fix");
});

test("track endpoints clamp safely and nonnumeric time does not produce guessed data", () => {
  const first = history.at(-1e6), last = history.at(1e6);
  assert.equal(first.minute, history.TRACK[0].minute); assert.equal(first.clamped, true);
  assert.equal(last.minute, history.TRACK.at(-1).minute); assert.equal(last.clamped, true);
  assert.equal(first.interpolated, false); assert.equal(last.interpolated, false);
  for (const value of [NaN, Infinity, -Infinity, null, "808", undefined]) {
    assert.equal(history.at(value), null);
    assert.equal(history.signalAt(value), null);
  }
});

test("warning transitions are exact HKT boundaries rather than a numeric 1–10 game scale", () => {
  for (const [minute, before, after] of [[-1540, "0", "1"], [-460, "1", "3"], [70, "3", "8NE"],
    [460, "8NE", "9"], [580, "9", "10"], [1180, "10", "8SE"], [1760, "8SE", "3"],
    [2320, "3", "1"], [2590, "1", "0"]]) {
    assert.equal(history.signalAt(minute - 0.001).code, before);
    assert.equal(history.signalAt(minute).code, after);
    assert.equal(history.signalAt(minute + 0.001).code, after);
  }
  const ten = history.signalAt(580);
  assert.equal(ten.effectiveUntil - ten.minute, 600);
  assert.equal(history.signalAt(1440).code, "8SE");
  assert.equal(history.signalAt(2590).effectiveUntil, null);
  assert.equal(history.signalAt(70).direction, "NE");
  assert.equal(history.signalAt(1180).direction, "SE");
});

test("observed extrema retain averaging windows and water-level datums, without filling missing readings", () => {
  const pressure = history.recordById("hko-pressure");
  assert.equal(pressure.value, 977); assert.equal(pressure.minute, 808);
  assert.equal(pressure.aggregation, "instantaneous"); assert.equal(history.formatObservation(pressure), "977.0 hPa");
  const [gust, hourly] = history.recordsForStation("waglan");
  assert.equal(gust.value, 220); assert.equal(gust.minute, 614); assert.equal(gust.aggregation, "gust-peak");
  assert.equal(hourly.value, 158); assert.equal(hourly.minute, 660); assert.equal(hourly.averagingMinutes, 60);
  assert.notEqual(hourly.value, 161, "rolling 60-minute maximum must not replace the hourly table value");
  const level = history.recordById("quarry-level"), surge = history.recordById("quarry-surge");
  assert.equal(level.value, 3.88); assert.equal(level.minute, 882); assert.equal(level.datum, "chart-datum");
  assert.equal(surge.value, 2.35); assert.equal(surge.minute, 882); assert.equal(surge.datum, "astronomical-tide");
  assert.equal(history.formatObservation(level), "3.88 m CD");
  assert.equal(history.formatObservation(history.recordById("taipo-surge")), "3.40 m");
  assert.equal(history.recordById("taipo-level").value, 4.71);
  assert.equal(history.recordById("taipo-level").minute, 754);
  assert.equal(history.recordById("hko-wind"), null);
  assert.deepEqual(history.recordsForStation("unknown"), []);
  assert.deepEqual(history.readingsAt("hko", 807), []);
  assert.deepEqual(history.readingsAt("hko", 809), []);
  assert.deepEqual(history.readingsAt("hko", 808), [pressure]);
  assert.equal(history.recordsForStation("hko").length, 1);
  assert.ok(history.OBSERVATIONS.every(row => row.kind === "historical-station-extremum" && row.isTimeSeries === false));
});

test("every fact has official provenance, events keep approximation qualifiers and daylight is astronomical", () => {
  for (const row of [...history.TRACK, ...history.SIGNALS, ...history.OBSERVATIONS, ...history.EVENTS, history.DAYLIGHT]) {
    const source = history.SOURCES[row.sourceId];
    assert.ok(source, "missing source for " + JSON.stringify(row));
    assert.match(source.url, /^https:\/\/www\.(hko\.gov\.hk|info\.gov\.hk)\//);
  }
  const closest = history.EVENTS.find(event => event.id === "closest");
  assert.equal(closest.approximate, true); assert.match(closest.title, /約/);
  assert.equal(history.DAYLIGHT.sunrise, 370); assert.equal(history.DAYLIGHT.sunset, 1106);
  assert.equal(history.DAYLIGHT.kind, "astronomical-prediction");
  assert.match(history.DAYLIGHT.note, /唔代表/);
  assert.ok(history.EVENTS.every((event, i, events) => !i || event.minute >= events[i - 1].minute));
  assert.equal(new Set(history.OBSERVATIONS.map(record => record.id)).size, history.OBSERVATIONS.length);
});

test("history missions reject wrong or missing stations and time and require explicit feedback advancement", () => {
  const session = history.createMission();
  assert.equal(history.nextMission(session), false);
  for (const station of [null, undefined, "", "unknown", "toString"]) {
    assert.equal(history.submitMission(session, station, 808).code, "invalid-station");
  }
  for (const minute of [NaN, Infinity, -1, 1441, "808", null]) {
    assert.equal(history.submitMission(session, "hko", minute).code, "invalid-time");
  }
  assert.equal(history.submitMission(session, "waglan", 808).code, "wrong-station");
  assert.equal(history.submitMission(session, "hko", 802.99).code, "wrong-time");
  assert.equal(history.submitMission(session, "hko", 813.01).code, "wrong-time");
  assert.equal(session.score, 0); assert.deepEqual(session.results, []);
  for (const [round, station, minute] of [[0, "hko", 803], [1, "waglan", 619], [2, "quarry-bay", 882]]) {
    assert.equal(session.round, round);
    const result = history.submitMission(session, station, minute);
    assert.equal(result.passed, true); assert.equal(result.advanceable, true);
    assert.equal(result.points, 100); assert.equal(session.status, "feedback");
    assert.equal(history.submitMission(session, station, minute).code, "inactive");
    assert.equal(session.score, 100 * (round + 1));
    assert.equal(session.results[round].minute, result.record.minute, "saved observation time remains the exact official time");
    assert.equal(history.nextMission(session), true);
  }
  assert.equal(session.status, "complete"); assert.equal(history.currentTask(session), null);
  const report = history.missionSummary(session);
  assert.equal(report.score, 300); assert.equal(report.completed, 3); assert.equal(report.finished, true);
  assert.equal(history.nextMission(session), false);
  assert.equal(history.submitMission(session, "quarry-bay", 882).accepted, false);
});

test("archive facts are immutable and mission summaries and replays do not share mutable progress", () => {
  assert.throws(() => { history.TRACK[0].lat = 0; }, TypeError);
  assert.throws(() => { history.OBSERVATIONS[0].value = 0; }, TypeError);
  const pose = history.at(780); pose.lat = 0;
  assert.notEqual(history.at(780).lat, 0);
  const first = history.createMission(), second = history.createMission();
  history.submitMission(first, "hko", 808);
  const report = history.missionSummary(first);
  report.results[0].recordId = "changed";
  assert.equal(first.results[0].recordId, "hko-pressure");
  assert.equal(second.score, 0); assert.equal(second.results.length, 0);
});

test("history works as one offline classic script and does not overwrite the browser history object", () => {
  const nativeHistory = { native: true }, context = vm.createContext({ history: nativeHistory });
  const code = fs.readFileSync(path.join(__dirname, "../js/history.js"), "utf8");
  vm.runInContext(code, context, { filename: "history.js" });
  assert.equal(context.history, nativeHistory);
  assert.equal(context.Isobar.historyCase.recordById("waglan-gust").value, 220);
  assert.equal(context.Isobar.historyCase.signalAt(580).code, "10");
  assert.match(context.Isobar.historyCase.TRACK_NOTE, /插值/);
});
