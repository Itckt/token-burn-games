"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Site = require("../src/site-data.js");
const Env = require("../src/environment.js");
const Guide = require("../src/site-guide.js");
const {boot} = require("./offline-page.js");

const selections = ["yard", "shing", "fung", "sai", "market", "tram", "pool", "island"];
const location = {latitude:Site.origin[1], longitude:Site.origin[0], axisBearing:Site.axisBearing};
function near(a, b, tolerance=1e-8) { assert.ok(Math.abs(a-b)<=tolerance, `${a} differs from ${b}`); }
function nearArray(a, b, tolerance=1e-8) {
  assert.equal(a.length, b.length);
  a.forEach((value, i) => near(value, b[i], tolerance));
}
function selectedButtons(page, className) {
  const group = page.id("dialog-content").querySelector(`.${className}`);
  assert.ok(group, className);
  return group.querySelectorAll("button");
}
function chooseLight(page, time) {
  const button = selectedButtons(page, "site-light-picker").find(button => button.textContent.includes(time));
  assert.ok(button, time);
  button.emit("click");
}
function expectPreset(page, id, view=page.views.at(-1)) {
  const expected = Env.getPreset(id, location);
  assert.equal(page.id("scene-time").textContent, `${expected.localTime} HKT`);
  assert.equal(page.id("scene-noon").getAttribute("aria-pressed"), String(id==="nov-noon"));
  assert.equal(page.id("scene-golden").getAttribute("aria-pressed"), String(id==="nov-golden"));
  nearArray(view.environment.sunDirection, expected.render.sunDirection);
  nearArray(view.environment.windDirection, expected.render.windDirection);
  nearArray(view.environment.skyColor, expected.render.skyColor);
}
function mapCanvas() {
  const commands = [], ctx = {};
  for (const name of ["beginPath", "closePath", "fill", "stroke", "moveTo", "lineTo", "arc", "fillRect", "fillText"]) {
    ctx[name] = (...args) => {
      for (const value of args) if (typeof value === "number") assert.ok(Number.isFinite(value), `${name} stays finite`);
      commands.push({name, args});
    };
  }
  return {commands, getContext(type) { assert.equal(type, "2d"); return ctx; }};
}

test("north-up map uses one metre scale and correct longitude length at Hong Kong latitude", () => {
  const map = Guide.mapProjection([114.10, 22.27, 114.14, 22.31], 1040, 500, 52);
  const centre = map.point(map.longitude, map.latitude);
  near(centre.x, 520); near(centre.y, 250);
  const east = map.point(map.longitude+0.001, map.latitude);
  const north = map.point(map.longitude, map.latitude+0.001);
  assert.ok(east.x>centre.x && north.y<centre.y);
  near((east.x-centre.x)/(centre.y-north.y), Math.cos(map.latitude*Math.PI/180), 1e-9);
  const northMetres = 6371008.8*Math.PI/180*0.001;
  near((centre.y-north.y)/northMetres, map.scale, 1e-9);
  const westSouth = map.point(114.10, 22.27), eastNorth = map.point(114.14, 22.31);
  assert.ok(westSouth.x>=52 && westSouth.y<=448 && eastNorth.x<=988 && eastNorth.y>=52-1e-8);
});

test("map projection rejects empty, reversed, non-finite or unusable geographic viewports", () => {
  const bounds = [114.10, 22.27, 114.14, 22.31];
  for (const bad of [null, [], [1,2,3], [0,0,0,1], [1,0,0,1], [0,1,1,0], [0,0,NaN,1], [0,0,1,Infinity], [114,95,115,96], [-181,0,-180,1]]) {
    assert.throws(() => Guide.mapProjection(bad, 1040, 500), RangeError);
  }
  for (const [width,height,padding] of [[0,500,32], [1040,0,32], [NaN,500,32], [1040,Infinity,32], [64,64,32], [1040,500,-1], [1040,500,NaN], [1040,500,Infinity]]) {
    assert.throws(() => Guide.mapProjection(bounds, width, height, padding), RangeError);
  }
});

test("the eight map choices resolve real named features instead of silently falling back to the yard", () => {
  const expected = [
    ["yard", "原創對戰位置", "authored-crop"], ["shing", "城西道", null], ["fung", "豐物道", null],
    ["sai", "西祥街北", null], ["market", "西區副食品批發市場", "way/184798478"],
    ["tram", "屈地街電車廠", "way/343405532"], ["pool", "堅尼地城游泳池", "way/557525860"],
    ["island", "青洲", "relation/16171714"]
  ];
  for (const [id, name, sourceId] of expected) {
    const feature = Guide.selectedFeature(id);
    assert.equal(feature.nameZh, name);
    if (sourceId) assert.equal(feature.id, sourceId);
    else assert.match(feature.id, /^way\/\d+$/);
    assert.ok(feature.labelPosition.every(Number.isFinite));
    const map = Guide.mapProjection(id==="island" ? Site.overviewBounds : Site.siteBounds, 1040, 500, 52);
    const p = map.point(...feature.labelPosition);
    assert.ok(p.x>0 && p.x<1040 && p.y>0 && p.y<500, `${id} is in the chosen viewport`);
  }
  assert.equal(Guide.selectedFeature("unknown").id, "authored-crop");
  near(Guide.distanceFromOrigin(Site.origin), 0);
});

test("all map selections draw finite vectors, retain attribution and switch to the island distance scale", () => {
  const preset = Env.getPreset("nov-golden", location);
  for (const selection of selections) {
    const canvas = mapCanvas(), result = Guide.paintMap(canvas, preset, selection);
    assert.equal(canvas.width, 1040); assert.equal(canvas.height, 500);
    assert.equal(result.selection.id, Guide.selectedFeature(selection).id);
    assert.equal(result.wide, selection==="island");
    assert.equal(result.scaleMetres, selection==="island" ? 500 : 100);
    assert.ok(canvas.commands.some(command => command.name==="fillText" && command.args[0]==="© OpenStreetMap contributors · ODbL 1.0"));
    assert.ok(canvas.commands.some(command => command.name==="fillText" && command.args[0]==="N"));
    assert.ok(canvas.commands.some(command => command.name==="fillText" && command.args[0]===`${result.scaleMetres} m`));
  }
  assert.equal(Guide.paintMap({getContext:()=>null}, preset), null);
});

test("ready-state light buttons update the scene and both pressed states without rebuilding the match", () => {
  const p = boot(), match = p.matches[0], view = p.views[0], stage = view.stage;
  expectPreset(p, "nov-noon");
  p.id("scene-golden").emit("click"); p.frame();
  expectPreset(p, "nov-golden");
  assert.equal(p.matches.length, 1); assert.equal(p.matches[0], match);
  assert.equal(match.phase, "ready"); assert.equal(match.elapsed, 0);
  assert.equal(view.stage, stage, "a light preset reuses the uploaded static scene");
  p.id("scene-noon").emit("click"); p.frame();
  expectPreset(p, "nov-noon");
});

test("an unsuccessful light change leaves the last working scene and UI selected", () => {
  const p = boot(), view = p.views[0], before = view.environment;
  view.setEnvironment = () => { throw new Error("simulated unavailable shadow allocation"); };
  p.id("scene-golden").emit("click");
  assert.equal(view.environment, before);
  expectPreset(p, "nov-noon");
  assert.match(p.id("announcer").textContent, /保留原本設定/);
  assert.equal(p.matches.length, 1);
});

test("the selected light survives mode reset, practice and WebGL restoration", () => {
  const p = boot();
  p.id("scene-golden").emit("click");
  p.id("pick-relay").emit("click"); p.frame();
  assert.equal(p.matches.at(-1).mode, "relay"); expectPreset(p, "nov-golden");
  p.id("practice-start").emit("click"); p.frame(3);
  const practice = p.matches.at(-1), elapsed = practice.elapsed;
  assert.equal(practice.phase, "playing"); expectPreset(p, "nov-golden");
  p.id("arena").emit("webglcontextlost"); p.frame(1, 10000);
  assert.equal(practice.elapsed, elapsed);
  p.id("arena").emit("webglcontextrestored"); p.frame();
  assert.equal(p.views.length, 2); assert.equal(p.matches.at(-1), practice);
  assert.equal(practice.phase, "paused"); expectPreset(p, "nov-golden");
  p.action("Return to yard"); p.id("coach-exit").emit("click"); p.frame();
  assert.equal(p.matches.at(-1).mode, "relay");
  assert.equal(p.matches.at(-1).phase, "ready"); expectPreset(p, "nov-golden");
});

test("G freezes the round and discards held movement, mouse fire and queued abilities", () => {
  const p = boot(), g = p.matches[0], player = g.actors[0];
  p.key("Enter"); p.key("KeyD"); p.pointer("pointerdown", 800, 300); p.frame(8);
  player.dashCd = player.pulseCd = 0.07;
  p.key("Space"); p.key("KeyE"); p.key("KeyG");
  assert.equal(g.phase, "paused"); assert.equal(p.id("game").inert, true);
  assert.equal(p.id("dialog-title").textContent, "西環實景手冊");
  assert.equal(p.id("arena").captured, null);
  const frozen = [g.elapsed, g.remaining, player.x, player.z, player.shots];
  const actions = g.events.filter(event => event.type==="dash" || event.type==="pulse").length;
  p.frame(30, 250);
  assert.deepEqual([g.elapsed,g.remaining,player.x,player.z,player.shots], frozen);
  p.key("KeyG"); p.frame(30);
  assert.equal(g.phase, "playing"); assert.equal(p.id("game").inert, false);
  assert.equal(p.doc.activeElement, p.id("site-open"));
  near(player.x, frozen[2]); near(player.z, frozen[3]);
  assert.equal(player.shots, frozen[4]);
  assert.equal(g.events.filter(event => event.type==="dash" || event.type==="pulse").length, actions);
  assert.ok(g.elapsed>frozen[0]);
});

test("changing light inside the handbook preserves score, loadout, actors and match time", () => {
  const p = boot(), g = p.matches[0];
  p.key("Enter"); p.frame(6); g.scores[0]=3; g.scores[1]=2;
  p.key("KeyG");
  const saved = JSON.stringify(g), deck = g.deck, count = p.matches.length;
  chooseLight(p, "16:30"); p.frame(20, 100);
  assert.equal(JSON.stringify(g), saved);
  assert.equal(g.deck, deck); assert.equal(p.matches.length, count);
  expectPreset(p, "nov-golden");
  const buttons = selectedButtons(p, "site-light-picker");
  assert.equal(buttons.filter(button => button.getAttribute("aria-pressed")==="true").length, 1);
  assert.ok(buttons.find(button => button.textContent.includes("16:30")).getAttribute("aria-pressed")==="true");
  assert.match(p.id("dialog-content").querySelector(".site-sun").textContent, /高度 .*方位 .*真北/);
  p.action("返回球場");
  assert.equal(g.phase, "playing"); assert.equal(p.doc.activeElement, p.id("site-open"));
});

test("the handbook returns to its pause caller and cannot replace editor, result or graphics-error dialogs", () => {
  const p = boot(), g = p.matches[0];
  p.id("edit-deck").emit("click"); p.key("KeyG");
  assert.equal(p.id("dialog-title").textContent, "Build your deck");
  p.id("scene-golden").emit("click"); expectPreset(p, "nov-noon");
  p.action("Cancel"); p.id("deploy").emit("click"); p.frame(3);
  p.id("scene-golden").emit("click"); expectPreset(p, "nov-noon");
  p.key("Escape"); p.key("KeyG");
  assert.equal(p.id("dialog-title").textContent, "西環實景手冊");
  const modalButtons = p.id("dialog").querySelectorAll("button,input,a").filter(button => !button.disabled);
  assert.equal(p.doc.activeElement, modalButtons.at(-1));
  p.key("Tab", {key:"Tab"}); assert.equal(p.doc.activeElement, modalButtons[0]);
  p.key("Tab", {key:"Tab", shiftKey:true}); assert.equal(p.doc.activeElement, modalButtons.at(-1));
  p.key("Escape");
  assert.equal(p.id("dialog-title").textContent, "Round paused"); assert.equal(g.phase, "paused");
  assert.equal(p.doc.activeElement, p.id("dialog-actions").children[0]);
  p.action("Return to yard"); g.remaining=1/60; p.frame(3);
  assert.equal(g.phase, "ended");
  const resultTitle = p.id("dialog-title").textContent;
  p.key("KeyG"); p.id("site-open").emit("click");
  assert.equal(p.id("dialog-title").textContent, resultTitle);
  const unavailable = boot({noWebGL:true}); unavailable.key("KeyG"); unavailable.id("site-open").emit("click");
  assert.equal(unavailable.id("dialog-title").textContent, "WebGL unavailable");
});

test("overview is ready-only and a deployment click uses the restored close-view projection", () => {
  const p = boot(), view = p.views[0]; p.frame();
  const closeView = Array.from(view.vp), target = [3.6,0,-1.4], screen = view.locate(...target);
  p.id("scene-overview").emit("click");
  assert.equal(view.sceneOverview, true);
  assert.equal(p.id("scene-overview").getAttribute("aria-pressed"), "true");
  assert.equal(p.id("scene-overview-note").hidden, false);
  assert.notDeepEqual(Array.from(view.vp), closeView);
  const originalPick = view.pick.bind(view); let picked;
  view.pick = (...args) => {
    const point = originalPick(...args);
    picked = {point, overview:view.sceneOverview};
    return point;
  };
  p.pointer("pointerdown", screen.x, screen.y);
  assert.equal(view.sceneOverview, false); assert.equal(picked.overview, false);
  nearArray(picked.point, target, 1e-4);
  assert.equal(p.id("scene-overview-note").hidden, true);
  assert.equal(p.id("scene-overview").getAttribute("aria-pressed"), "false");
  p.pointer("pointerup", screen.x, screen.y); p.frame(2);
  assert.equal(p.matches[0].actors[0].shots, 1);
  p.id("scene-overview").emit("click"); assert.equal(view.sceneOverview, false);
  p.key("Escape"); p.action("Choose mode"); p.id("scene-overview").emit("click");
  assert.equal(view.sceneOverview, true);
  p.key("KeyW"); assert.equal(view.sceneOverview, false);
  assert.equal(p.matches.at(-1).phase, "playing");
});

test("all eight handbook buttons update one selection, source coordinates, date and visible OSM credit", () => {
  const p = boot(); p.id("site-open").emit("click");
  const content = p.id("dialog-content"), buttons = selectedButtons(p, "site-choices");
  assert.equal(buttons.length, 8);
  assert.equal(content.querySelector(".site-date").textContent, `實景資料快照 · ${Site.meta.retrievedDate}`);
  assert.equal(content.querySelector(".site-credit").textContent, "© OpenStreetMap contributors · ODbL 1.0");
  const source = content.querySelector(".site-source-link");
  assert.equal(source.getAttribute("href"), "SOURCES.html");
  assert.equal(source.getAttribute("target"), "_blank");
  assert.equal(source.getAttribute("rel"), "noopener");
  const map = content.querySelector(".site-map"); let calls = map.ink.calls;
  selections.forEach((selection, index) => {
    buttons[index].emit("click");
    assert.ok(map.ink.calls>calls); calls=map.ink.calls;
    assert.equal(buttons.filter(button => button.getAttribute("aria-pressed")==="true").length, 1);
    assert.equal(buttons[index].getAttribute("aria-pressed"), "true");
    const feature = Guide.selectedFeature(selection), [lon,lat] = feature.labelPosition;
    const detail = content.querySelector(".site-detail");
    assert.equal(detail.querySelector("h3").textContent, feature.nameZh);
    assert.ok(detail.textContent.includes(`${lat.toFixed(6)}°N, ${lon.toFixed(6)}°E`));
    if (selection!=="yard") assert.ok(detail.textContent.includes(feature.id));
  });
  assert.match(content.querySelector(".site-detail").textContent, /89 m.*17.5 m/);
  assert.equal(map.getAttribute("aria-label"), "西環真實座標地圖，北向上，附比例尺。可用下方地點按鈕選擇內容。");
});

test("map zoom preserves geographic selection, sources and light while paused, and its top close resumes play", () => {
  const p = boot({width:390,height:740}), g = p.matches[0];
  p.id("scene-golden").emit("click"); p.id("deploy").emit("click"); p.frame(4);
  p.key("KeyG");
  const content = p.id("dialog-content"), choices = selectedButtons(p, "site-choices");
  const frame = content.querySelector(".site-map-frame"), map = content.querySelector(".site-map");
  const zoom = content.querySelector(".site-map-zoom"), close = content.querySelector(".site-close");
  assert.equal(frame.getAttribute("tabindex"), "0");
  assert.match(frame.getAttribute("aria-label"), /鍵盤.*方向鍵/);
  assert.equal(zoom.getAttribute("aria-pressed"), "false");
  // Give the layout-free DOM harness explicit CSS viewport measurements. This
  // checks scroll centring while the native-browser QA checks the actual CSS.
  Object.defineProperty(frame, "clientWidth", {get:()=>330});
  Object.defineProperty(frame, "clientHeight", {get:()=>280});
  Object.defineProperty(map, "clientWidth", {get:()=>frame.className.split(/\s+/).includes("zoomed") ? 1040 : 330});
  choices[4].emit("click");
  const detail = content.querySelector(".site-detail").textContent;
  const source = content.querySelector(".site-source-link").getAttribute("href");
  const credit = content.querySelector(".site-credit").textContent;
  const snapshot = JSON.stringify(g), fixedSize = [map.width,map.height];
  zoom.emit("click"); p.frame(10, 100);
  assert.equal(zoom.getAttribute("aria-pressed"), "true");
  assert.ok(frame.className.split(/\s+/).includes("zoomed"));
  assert.deepEqual([map.width,map.height], fixedSize, "zoom changes presentation, not geographic map coordinates");
  assert.equal(content.querySelector(".site-detail").textContent, detail);
  assert.equal(choices[4].getAttribute("aria-pressed"), "true");
  assert.ok(Number.isFinite(frame.scrollLeft) && Number.isFinite(frame.scrollTop));
  assert.ok(frame.scrollLeft>0, "the eastern market is brought into the narrow viewport");
  assert.equal(JSON.stringify(g), snapshot); expectPreset(p, "nov-golden");
  frame.focus();
  const arrow = p.key("ArrowRight", {key:"ArrowRight"});
  assert.equal(arrow.defaultPrevented, false, "native arrow-key scrolling remains available inside the modal");
  frame.scrollLeft=frame.scrollTop=999;
  choices[7].emit("click");
  assert.notEqual(frame.scrollLeft, 999); assert.notEqual(frame.scrollTop, 999);
  assert.equal(choices[7].getAttribute("aria-pressed"), "true");
  const islandDetail = content.querySelector(".site-detail").textContent;
  assert.ok(islandDetail.includes("relation/16171714"));
  zoom.emit("click");
  assert.equal(zoom.getAttribute("aria-pressed"), "false");
  assert.equal(frame.className.split(/\s+/).includes("zoomed"), false);
  assert.equal(content.querySelector(".site-detail").textContent, islandDetail);
  assert.equal(content.querySelector(".site-source-link").getAttribute("href"), source);
  assert.equal(content.querySelector(".site-credit").textContent, credit);
  assert.equal(JSON.stringify(g), snapshot); expectPreset(p, "nov-golden");
  const controls = p.id("dialog").querySelectorAll("button,input,a").filter(control=>!control.disabled);
  assert.equal(controls[0], close, "the new top close button participates in the existing focus loop");
  close.focus(); p.key("Tab", {key:"Tab",shiftKey:true});
  assert.equal(p.doc.activeElement, controls.at(-1));
  p.key("Tab", {key:"Tab"}); assert.equal(p.doc.activeElement, close);
  close.emit("click");
  assert.equal(g.phase, "playing"); assert.equal(p.id("game").inert, false);
  assert.equal(p.id("overlay").hidden, true);
  assert.equal(p.doc.activeElement, p.id("site-open"));
  const elapsed = g.elapsed, position = [g.actors[0].x,g.actors[0].z];
  p.frame(4); assert.ok(g.elapsed>elapsed);
  nearArray([g.actors[0].x,g.actors[0].z], position);
});
