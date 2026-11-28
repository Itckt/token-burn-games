"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { boot, html, root } = require("./page-harness.js");
const fs = require("node:fs");
const path = require("node:path");
const geo = require("../js/geography.js");
const env = require("../js/environment.js");

const epoch = Date.UTC(2026, 10, 26, 8, 15, 0); // Hong Kong 16:15.
const input = (page, id, value) => { page.get(id).value = value; page.get(id).emit("change"); };
const place = (page, id) => page.get("landmark-list").children.find(node => node.getAttribute("data-landmark") === id);
const pin = (page, id) => page.get("world-map-pins").children.find(node => node.getAttribute("data-landmark") === id);

function sceneSnapshot(page) {
  return { moves: page.moves(), turns: page.text("turn-count"), facelets: page.get("cube-net").children.map(face => face.children.map(tile => tile.textContent)) };
}

test("real-world map boots offline with government provenance, all seven accessible landmarks and metre scale", () => {
  const page = boot({ epoch, gl: null });
  assert.equal(page.get("stage").getAttribute("data-scene"), "tst");
  assert.equal(page.text("place-name"), "尖沙咀海旁");
  assert.match(page.text("world-map-caption"), /2026-11-26/);
  assert.equal(page.get("landmark-list").children.length, 5);
  assert.equal(page.get("world-roads").children.length, 8);
  assert.match(page.text("world-roads"), /彌敦道 · NATHAN ROAD/);
  const g = page.get("world-map-guide").children;
  assert.equal(g[1].textContent, "100 m");
  const scaleWidth = Number(g[0].getAttribute("d").match(/h([\d.]+)/)[1]);
  const scene = geo.getScene("tst"), [a,b] = [geo.project(scene, [0,0]),geo.project(scene,[100,0])];
  assert.ok(Math.abs(scaleWidth - (b[0]-a[0])) < .01, "display scale measures the same grid metres as the geometry");
  const dataPaths = page.get("world-map-features").children.filter(node => node.tag === "path");
  assert.equal(dataPaths.length, scene.buildings.length + scene.roads.length);
  for (const node of dataPaths) {
    assert.equal(node.namespaceURI, "http://www.w3.org/2000/svg");
    assert.doesNotMatch(node.getAttribute("d"), /NaN|undefined|Infinity/);
  }
  const clock = pin(page, "clocktower");
  assert.equal(clock.getAttribute("role"), "button");
  assert.equal(clock.getAttribute("tabindex"), "0");
  assert.match(clock.getAttribute("aria-label"), /鐘樓/);
  page.click("world-ymt");
  assert.equal(page.get("landmark-list").children.length, 2);
  assert.equal(page.get("world-roads").children.length, 10);
  assert.match(page.text("world-roads"), /上海街 · SHANGHAI STREET/);
  place(page,"redbrick").click();
  assert.match(page.text("landmark-distance"), /約 48 米/);
  assert.match(page.text("landmark-distance"), /唔係步行距離/);
  assert.match(page.text("landmark-facts"), /1895/);
  assert.match(html, /香港特別行政區政府.*CSDI/);
});

test("map, climate, lighting, weather and field stamps cannot change an active cube challenge", () => {
  const page = boot({ epoch, gl: null });
  page.click("mode-route"); page.click("challenge-start"); page.settle();
  const before = sceneSnapshot(page);
  page.click("world-ymt"); place(page,"redbrick").click();
  input(page,"world-date","2026-06-21"); input(page,"world-time","21:30"); input(page,"world-weather","rain");
  page.click("field-start"); place(page,"clocktower").click();
  page.settle();
  assert.deepEqual(sceneSnapshot(page), before);
  assert.equal(page.text("challenge-turns"), "0");
  assert.equal(page.get("challenge-result").hidden, true);
  assert.equal(page.get("stage").getAttribute("data-weather"), "rain");
});

test("the field game handles wrong answers, keyboard map answers, four verified clues and restart", () => {
  const page = boot({ epoch, gl: null });
  page.click("field-start");
  assert.match(page.text("field-clue"), /44 米/);
  place(page,"starferry").click();
  assert.match(page.text("field-result"), /未啱/);
  assert.equal(page.get("field-next").hidden, true);
  page.key("Enter", pin(page,"clocktower"));
  assert.match(page.text("field-result"), /印章 1 \/ 4/);
  page.key(" ", pin(page,"clocktower"));
  assert.match(page.text("field-result"), /印章 1 \/ 4/, "repeated answers cannot duplicate a stamp");
  for (const [id, count, scene] of [["spacemuseum",2,"tst"],["theatre",3,"ymt"],["redbrick",4,"ymt"]]) {
    page.click("field-next");
    assert.equal(page.get("stage").getAttribute("data-scene"),scene);
    place(page,id).click();
    assert.match(page.text("field-result"), new RegExp("印章 " + count + " / 4"));
  }
  assert.match(page.text("field-title"), /四張齊晒/);
  assert.equal(page.get("field-next").hidden, true);
  assert.equal(page.get("field-start").hidden, false);
  page.click("field-start");
  assert.match(page.text("field-result"), /0 \/ 4/);
  assert.equal(page.get("stage").getAttribute("data-scene"),"tst");
});

test("pausing a field task retains earned stamps only within this opening and resumes the first missing clue", () => {
  const page = boot({ epoch, gl: null });
  page.click("field-start"); place(page,"clocktower").click(); page.click("field-next");
  page.click("world-ymt");
  assert.equal(page.get("field-start").hidden,false);
  assert.match(page.text("field-result"), /1 \/ 4/);
  place(page,"redbrick").click();
  assert.match(page.text("field-result"), /1 \/ 4/);
  page.click("field-start");
  assert.match(page.text("field-title"), /第二張/);
  assert.equal(page.get("stage").getAttribute("data-scene"),"tst");
  page.click("field-exit");
  assert.match(page.text("field-clue"), /今次開啟/);
});

test("Hong Kong clock uses UTC+8, crosses midnight, sleeps while hidden and never adds cube frames", () => {
  const page = boot({ epoch: Date.UTC(2026,11,31,15,59,30) });
  page.settle();
  assert.equal(page.text("place-clock"), "香港 23:59");
  const drawCount = page.getGL().draws.length;
  assert.equal(page.frames.size,0);
  assert.equal(page.timeouts.size,1);
  page.frame(30000);
  assert.equal(page.text("place-clock"), "香港 00:00");
  assert.match(page.text("place-clock-note"), /2027-01-01/);
  assert.equal(page.get("world-date").value, "2027-01-01");
  assert.match(page.text("world-solar"), /未附日出日落表/);
  assert.equal(page.getGL().draws.length,drawCount);
  assert.equal(page.frames.size,0);
  page.document.hidden = true; page.document.emit("visibilitychange");
  assert.equal(page.timeouts.size,0);
  page.frame(120000);
  assert.equal(page.text("place-clock"),"香港 00:00");
  page.document.hidden = false; page.document.emit("visibilitychange"); page.settle();
  assert.equal(page.text("place-clock"),"香港 00:02");
  assert.equal(page.timeouts.size,1);
  assert.equal(page.frames.size,0);
});

test("date and time drive the exact HKO solar table, climate remains monthly and weather is explicitly selected", () => {
  const page = boot({ epoch, gl: null });
  assert.equal(page.text("place-clock"),"香港 16:15");
  assert.equal(page.text("climate-temperature"),"22.2 °C");
  assert.equal(page.text("climate-rain"),"39.3 mm");
  input(page,"world-date","2026-06-21");
  input(page,"world-time","12:00");
  const june = env.getSolar(6,21);
  const hhmm = minute => String(Math.floor(minute/60)).padStart(2,"0") + ":" + String(minute%60).padStart(2,"0");
  assert.match(page.text("world-solar"),new RegExp("日出 " + hhmm(june.rise)));
  assert.match(page.text("world-solar"),new RegExp("日落 " + hhmm(june.set)));
  assert.equal(page.text("climate-rain"),"491.5 mm");
  assert.equal(page.get("stage").getAttribute("data-weather"),"clear", "rainfall total is not converted into rain probability or intensity");
  assert.equal(page.get("stage").getAttribute("data-light"),"day");
  input(page,"world-time","23:00");
  assert.equal(page.get("stage").getAttribute("data-light"),"night");
  assert.match(page.text("world-time-note"), /自訂場景/);
  input(page,"world-weather","rain");
  assert.equal(page.get("stage").getAttribute("data-weather"),"rain");
  assert.match(page.get("place-scenery").innerHTML,/rotate\(/);
  page.frame(60000);
  assert.equal(page.get("world-time").value,"23:00", "manual time survives a live clock tick");
  assert.equal(page.text("place-clock"),"香港 16:16");
  page.click("world-now");
  assert.equal(page.get("world-date").value,"2026-11-26");
  assert.equal(page.get("world-time").value,"16:16");
  assert.equal(page.get("stage").getAttribute("data-weather"),"rain");
});

test("partial and impossible date/time inputs preserve a valid scene instead of creating NaN or exceptions", () => {
  const page = boot({ epoch, gl: null });
  for (const value of ["", "2026-02-29", "2026-13-01", "1900-02-29", "1899-12-31", "2101-01-01", "2026-04-31"]) {
    input(page,"world-date",value);
    assert.equal(page.get("world-date").value,"2026-11-26");
  }
  for (const value of ["", "24:00", "12:60", "NaN", "<svg>"]) {
    input(page,"world-time",value);
    assert.equal(page.get("world-time").value,"16:15");
  }
  input(page,"world-date","2000-02-29");
  assert.equal(page.get("world-date").value,"2000-02-29");
  assert.match(page.text("world-solar"), /未附日出日落表/);
  input(page,"world-weather","storm");
  assert.equal(page.get("world-weather").value,"clear");
});

test("only explicit scene challenge action loads a stage; route4/5 select the right backdrop and trials stay guarded", () => {
  const page = boot({ epoch, gl: null });
  const before = sceneSnapshot(page);
  page.click("world-ymt");
  assert.deepEqual(sceneSnapshot(page),before);
  page.click("world-challenge");
  assert.equal(page.get("challenge-level").value,"route-4");
  assert.equal(page.get("challenge-start").hidden,false);
  assert.equal(page.get("stage").getAttribute("data-scene"),"ymt");
  input(page,"challenge-level","route-5");
  assert.equal(page.get("stage").getAttribute("data-scene"),"tst");
  page.click("mode-free"); page.click("trial-start");
  const trial = sceneSnapshot(page);
  assert.equal(page.get("world-challenge").disabled,true);
  page.get("world-challenge").emit("click");
  assert.deepEqual(sceneSnapshot(page),trial);
  page.click("world-ymt"); place(page,"redbrick").click();
  assert.deepEqual(sceneSnapshot(page),trial);
});

test("geographic clues are supported by the preserved coordinates and source facts, not arbitrary labels", () => {
  const tst = geo.getScene("tst");
  const get = id => tst.landmarks.find(item => item.id === id).point;
  assert.ok(get("spacemuseum")[0] > get("culturalcentre")[0]);
  assert.ok(get("spacemuseum")[1] > get("artmuseum")[1]);
  const ymt = geo.getScene("ymt");
  assert.ok(ymt.landmarks[1].point[0] > ymt.landmarks[0].point[0]);
  assert.equal(Math.round(geo.distance(...ymt.landmarks.map(item=>item.point))),48);
  const sources = fs.readFileSync(path.join(root,"js/worldpanel.js"),"utf8");
  assert.doesNotMatch(sources,/fetch\s*\(|new\s+(?:Image|Audio|WebSocket)\s*\(/);
  assert.match(html,/歷史氣候平均值，唔係即時天氣或預報/);
});

test("a Hong Kong minute tick preserves partial date/time edits while the field has focus", () => {
  for (const [id, partial] of [["world-date","2026-06-"],["world-time",""]]) {
    const page = boot({epoch: Date.UTC(2026,10,26,8,15,59),gl:null});
    const field = page.get(id); field.focus(); field.value = partial;
    page.frame(1000);
    assert.equal(field.value,partial,"a minute tick must not replace an edit in progress");
    assert.equal(page.text("place-clock"),"香港 16:16");
    assert.equal(page.frames.size,0);
    page.canvas.focus(); page.frame(0);
    assert.equal(page.get("world-time").value,"16:16");
    assert.equal(page.get("world-date").value,"2026-11-26");
  }
});

test("Space on a disclosure summary keeps its native toggle and cannot start the cube solver", () => {
  const page = boot({epoch,gl:null});
  const summary = page.document.createElement("summary");
  page.document.body.append(summary); summary.focus();
  const before = sceneSnapshot(page);
  const event = page.key(" ",summary);
  assert.equal(event.defaultPrevented,false);
  assert.deepEqual(sceneSnapshot(page),before);
  assert.equal(page.workers.length,0);
  assert.equal(page.text("puzzle-state"),"未還原");
  const nestedLabel = page.document.createElement("span"); summary.append(nestedLabel);
  assert.equal(page.key(" ",nestedLabel).defaultPrevented,false);
  assert.equal(page.workers.length,0);
});
