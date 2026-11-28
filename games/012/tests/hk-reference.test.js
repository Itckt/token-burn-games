"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto"), vm = require("node:vm");
const { J2000, DAY_MS, dateAt } = require("../js/time.js");
const reference = require("../js/hk-reference.js");
const { metadata, HKO_SITE, rows, normals, lookupByDate, lookupByDay, officialEventDay,
  normalForMonth, validateRows, validateNormals } = reference;
const project = path.resolve(__dirname, "..");
const read = name => fs.readFileSync(path.join(project, name), "utf8");
const original = body => JSON.parse(read("data/hko/" + body + "-2026-original.json"));
const clone = value => JSON.parse(JSON.stringify(value));
const dayForUTC = iso => (Date.parse(iso) - J2000) / DAY_MS;
const events = ["rise", "transit", "set"];

test("all 365 official Sun and Moon rows exactly preserve the downloaded values and their source hashes", () => {
  for (const body of ["sun", "moon"]) {
    const source = original(body);
    assert.deepEqual(source.fields, ["YYYY-MM-DD", "RISE", "TRAN.", "SET"]);
    assert.equal(source.data.length, 365);
    for (const [index, entry] of source.data.entries()) {
      assert.equal(entry.length, 4);
      assert.equal(rows[index].date, entry[0]);
      for (let i = 0; i < events.length; i++) assert.equal(rows[index][body][events[i]], entry[i + 1] === "" ? null : entry[i + 1]);
    }
  }
  for (const source of metadata.rawFiles) {
    const bytes = fs.readFileSync(path.join(project, source.path));
    assert.equal(crypto.createHash("sha256").update(bytes).digest("hex"), source.sha256, source.path);
  }
  const manifest = JSON.parse(read("data/hko/manifest.json"));
  assert.equal(manifest.snapshotDate, metadata.snapshotDate);
  for (const source of manifest.files) {
    const bytes = fs.readFileSync(path.join(project, source.path));
    assert.equal(bytes.length, source.bytes);
    assert.equal(crypto.createHash("sha256").update(bytes).digest("hex"), source.sha256, source.path);
  }
});

test("the almanac covers every date of 2026 exactly once and returns its immutable row", () => {
  assert.equal(rows.length, 365);
  assert.equal(new Set(rows.map(row => row.date)).size, 365);
  for (let i = 0; i < rows.length; i++) {
    const date = new Date(Date.UTC(2026, 0, 1) + i * DAY_MS).toISOString().slice(0, 10);
    assert.equal(rows[i].date, date);
    assert.equal(lookupByDate(date), rows[i]);
    assert.equal(lookupByDay(officialEventDay(date, "12:00")), rows[i]);
  }
  for (const date of ["2025-12-31", "2027-01-01", "2026-02-29", "2026-1-01", "2026-04-31", "toString", null, 20260101]) {
    assert.equal(lookupByDate(date), null);
  }
});

test("the three existing Hong Kong missions have the independently checked official times", () => {
  assert.deepEqual(lookupByDate("2026-01-01"), { date: "2026-01-01",
    sun: { rise: "07:03", transit: "12:27", set: "17:51" }, moon: { rise: "15:28", transit: "22:34", set: "04:33" } });
  assert.deepEqual(lookupByDate("2026-01-15"), { date: "2026-01-15",
    sun: { rise: "07:05", transit: "12:33", set: "18:00" }, moon: { rise: "04:06", transit: "09:28", set: "14:49" } });
  assert.deepEqual(lookupByDate("2026-12-26"), { date: "2026-12-26",
    sun: { rise: "07:00", transit: "12:24", set: "17:47" }, moon: { rise: "20:20", transit: "02:09", set: "09:01" } });
});

test("the 38 absent lunar events remain null, including days with no transit or no rise", () => {
  const absent = Object.fromEntries(events.map(event => [event, rows.filter(row => row.moon[event] === null).length]));
  assert.deepEqual(absent, { rise: 13, transit: 13, set: 12 });
  assert.equal(lookupByDate("2026-01-03").moon.transit, null);
  assert.equal(lookupByDate("2026-01-10").moon.rise, null);
  assert.equal(lookupByDate("2026-01-25").moon.set, null);
  for (const row of rows) for (const event of events) {
    assert.notEqual(row.sun[event], null);
    if (row.moon[event] === null) assert.equal(officialEventDay(row.date, row.moon[event]), null);
  }
});

test("HKT lookup uses local midnight, including the UTC year boundary and the final available minute", () => {
  assert.equal(lookupByDay(dayForUTC("2025-12-31T15:59:59.999Z")), null);
  assert.equal(lookupByDay(dayForUTC("2025-12-31T16:00:00.000Z")), rows[0]);
  assert.equal(lookupByDay(dayForUTC("2026-01-01T15:59:59.999Z")), rows[0]);
  assert.equal(lookupByDay(dayForUTC("2026-01-01T16:00:00.000Z")), rows[1]);
  assert.equal(lookupByDay(dayForUTC("2026-12-31T15:59:59.999Z")), rows.at(-1));
  assert.equal(lookupByDay(dayForUTC("2026-12-31T16:00:00.000Z")), null);
  for (const invalid of [NaN, Infinity, -Infinity, null, undefined, "9496", {}, 1e100, -1e100]) {
    assert.equal(lookupByDay(invalid), null);
  }
});

test("an official clock time stays on its named HKT date even when Moon set precedes rise", () => {
  const row = lookupByDate("2026-01-01");
  const rise = officialEventDay(row.date, row.moon.rise), set = officialEventDay(row.date, row.moon.set);
  assert.equal(dateAt(rise).toISOString(), "2026-01-01T07:28:00.000Z");
  assert.equal(dateAt(set).toISOString(), "2025-12-31T20:33:00.000Z");
  assert.ok(set < rise, "a set time in the morning must not be moved to tomorrow");
  assert.equal(dateAt(officialEventDay(row.date, "00:00")).toISOString(), "2025-12-31T16:00:00.000Z");
  assert.equal(dateAt(officialEventDay(row.date, "23:59")).toISOString(), "2026-01-01T15:59:00.000Z");
});

test("every nonmissing official event round-trips its exact local date and minute", () => {
  let count = 0;
  for (const row of rows) for (const body of ["sun", "moon"]) for (const event of events) {
    const time = row[body][event];
    if (time === null) continue;
    const day = officialEventDay(row.date, time);
    const local = new Date(dateAt(day).valueOf() + 8 * 3600000).toISOString();
    assert.equal(local.slice(0, 16), row.date + "T" + time);
    assert.equal(local.slice(16), ":00.000Z");
    assert.equal(lookupByDay(day), row);
    count++;
  }
  assert.equal(count, 2152);
});

test("official-event conversion rejects malformed dates and times without coercing or guessing", () => {
  for (const time of [null, undefined, "", "--:--", "24:00", "7:03", "00:60", "12:00:00", " 12:00", "12:00Z", 0, NaN, {}]) {
    assert.equal(officialEventDay("2026-01-01", time), null);
  }
  for (const date of [null, undefined, "", "2026-02-29", "2026-04-31", "2026-00-01", "2026-13-01", "2026-01-00",
    "2026-1-01", "26-01-01", "0000-01-01", "10000-01-01", "2026-01-01T00:00", 20260101]) {
    assert.equal(officialEventDay(date, "12:00"), null);
  }
  assert.equal(officialEventDay("0001-01-01", "00:00"), null, "HKT conversion must not leave the simulation calendar");
  assert.equal(dateAt(officialEventDay("2024-02-29", "08:00")).toISOString(), "2024-02-29T00:00:00.000Z");
  assert.equal(lookupByDate("2024-02-29"), null, "a valid civil-time conversion does not invent a missing annual table");
});

test("event conversion and date lookup are independent of the computer's timezone", () => {
  const previous = process.env.TZ;
  const scripts = ["math", "time", "hk-reference"].map(name => new vm.Script(read("js/" + name + ".js")));
  try {
    for (const [timezone, offset] of [["Asia/Hong_Kong", -480], ["America/New_York", 300], ["Pacific/Honolulu", 600]]) {
      process.env.TZ = timezone;
      const context = vm.createContext({});
      for (const script of scripts) script.runInContext(context);
      const { hkReference, time } = context.OrbitAtlas;
      const d = hkReference.officialEventDay("2026-01-01", "07:03"), date = time.dateAt(d);
      assert.equal(date.getTimezoneOffset(), offset, timezone);
      assert.deepEqual([date.toISOString(), hkReference.lookupByDay(d).date], ["2025-12-31T23:03:00.000Z", "2026-01-01"]);
    }
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});

test("all twelve climate normals match the corresponding cells of the saved HKO source tables", () => {
  const html = read("data/hko/normals-1991-2020-original.html.txt");
  const tables = [...html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)].map(match => match[1]);
  const names = ["一月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"];
  const tableRows = index => [...tables[index].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)]
    .map(match => [...match[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)]
      .map(cell => cell[1].replace(/<[^>]*>/g, "").replace(/\s/g, "")))
    .filter(row => names.includes(row[0]));
  const [rain, temperature, humidity, cloud] = [1, 3, 4, 5].map(tableRows);
  for (const table of [rain, temperature, humidity, cloud]) assert.deepEqual(table.map(row => row[0]), names);
  for (let i = 0; i < 12; i++) assert.deepEqual(normalForMonth(i + 1), { month: i + 1,
    cloudPct: Number(cloud[i][1]), meanTempC: Number(temperature[i][2]),
    meanRHPct: Number(humidity[i][1]), rainfallMm: Number(rain[i][1]) });
  const snapshot = JSON.parse(read("data/hko/normals-1991-2020.json"));
  assert.deepEqual(normals, snapshot.rows);
  assert.equal(snapshot.period, "1991–2020");
  assert.equal(normalForMonth(6).rainfallMm, 491.5);
  assert.equal(normalForMonth(12).cloudPct, 57);
  for (const month of [0, 13, -1, 1.5, "1", null, undefined, NaN, Infinity, {}]) assert.equal(normalForMonth(month), null);
});

test("strict almanac validation rejects missing, duplicate, reordered, sparse and malformed official records", () => {
  assert.equal(validateRows(rows), true);
  for (const invalid of [null, {}, [], rows.slice(1), [...rows, rows[0]], Array(365)]) assert.equal(validateRows(invalid), false);
  const mutations = [
    data => { data[1] = data[0]; }, data => { [data[0], data[1]] = [data[1], data[0]]; },
    data => { delete data[5]; }, data => { data[0].date = "2026-01-32"; },
    data => { data[0].sun.rise = null; }, data => { data[0].sun.transit = "24:00"; },
    data => { data[0].moon.set = ""; }, data => { data[0].moon.rise = undefined; },
    data => { data[0].moon.transit = 12; }, data => { delete data[0].moon.set; },
    data => { data[0].moon.extra = "20:00"; }, data => { data[0].extra = true; },
    data => { data[0].sun = ["07:03", "12:27", "17:51"]; }
  ];
  for (const mutate of mutations) { const copy = clone(rows); mutate(copy); assert.equal(validateRows(copy), false); }
});

test("climate validation rejects incomplete months, impossible percentages and nonnumeric weather values", () => {
  assert.equal(validateNormals(normals), true);
  for (const invalid of [null, {}, [], normals.slice(1), [...normals, normals[0]], Array(12)]) assert.equal(validateNormals(invalid), false);
  for (const patch of [{ month: 2 }, { month: "1" }, { cloudPct: 101 }, { cloudPct: -1 }, { cloudPct: 62.5 },
    { meanRHPct: NaN }, { meanRHPct: 101 }, { meanTempC: Infinity }, { meanTempC: "16.5" },
    { rainfallMm: -1 }, { rainfallMm: null }, { rainfallMm: 2001 }, { extra: true }]) {
    const copy = clone(normals); Object.assign(copy[0], patch); assert.equal(validateNormals(copy), false);
  }
});

test("reference data, observer coordinates and provenance remain deeply immutable and explicitly static", () => {
  for (const value of [reference, metadata, metadata.sourceIds, metadata.rawFiles, metadata.rawFiles[0], HKO_SITE,
    rows, rows[0], rows[0].sun, rows[0].moon, normals, normals[0]]) assert.ok(Object.isFrozen(value));
  assert.throws(() => { rows[0].sun.rise = "00:00"; }, TypeError);
  assert.throws(() => { normals[0].cloudPct = 0; }, TypeError);
  assert.throws(() => { rows.push(rows[0]); }, TypeError);
  assert.equal(HKO_SITE.latitude, 22 + 18 / 60 + 7.3 / 3600);
  assert.equal(HKO_SITE.longitude, 114 + 10 / 60 + 27.6 / 3600);
  assert.equal(HKO_SITE.hours, 8);
  assert.equal(metadata.snapshotDate, "2026-11-26");
  assert.equal(metadata.live, false);
  assert.equal(metadata.sourcePublicationDate, null);
  assert.equal(metadata.climateAnnouncementDate, "2021-02-04");
  assert.match(metadata.climateNotice, /非即時/);
  assert.match(metadata.climateNotice, /非預報/);
  assert.deepEqual(Object.keys(normals[0]).sort(), ["month", "cloudPct", "meanTempC", "meanRHPct", "rainfallMm"].sort());
});

test("the classic browser script exposes the same local API without a loader or a network request", () => {
  let calls = 0;
  const context = vm.createContext({ fetch() { calls++; throw new Error("Network is unavailable"); } });
  for (const name of ["math", "time", "hk-reference"]) vm.runInContext(read("js/" + name + ".js"), context, { filename: name + ".js" });
  const api = context.OrbitAtlas.hkReference;
  assert.equal(calls, 0);
  assert.equal(api.rows.length, 365);
  assert.equal(api.lookupByDate("2026-01-01").sun.rise, "07:03");
  assert.equal(api.lookupByDay(api.officialEventDay("2026-12-26", "23:59")).date, "2026-12-26");
  assert.equal(api.normalForMonth(12).rainfallMm, 28.8);
  assert.equal(api.validateRows(api.rows), true);
});
