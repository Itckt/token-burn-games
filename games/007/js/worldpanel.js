"use strict";

// This view owns exploration only. Inspecting the map, changing the weather or
// earning a field stamp never writes to the cube session or arcade records.
function bindTwistWorld(byId, options) {
  const geo = TwistGeography, env = TwistEnvironment;
  const stage = byId("stage"), scenery = byId("place-scenery");
  const featureLayer = byId("world-map-features"), pinLayer = byId("world-map-pins");
  const list = byId("landmark-list"), buttons = new Map(), pins = new Map(), footprints = new Map();
  const clues = [
    { scene: "tst", answer: "clocktower", title: "第一張 · 紅磚報時", text: "塔身 44 米，頂上另有 7 米避雷針；紅磚配花崗石。喺海旁搵返呢座舊鐵路地標。", result: "鐘樓喺 1915 年建成。留意插畫嘅長塔身、白色線腳同八角鐘亭。" },
    { scene: "tst", answer: "spacemuseum", title: "第二張 · 向東睇個蛋", text: "睇北箭咀：搵文化中心以東、藝術館以北，嗰座有蛋形穹頂嘅地標。", result: "係香港太空館！圖上嘅東西、南北關係來自實際建築輪廓中心。" },
    { scene: "ymt", answer: "theatre", title: "第三張 · 一笑一喊", text: "1930 年落成，入口兩支柱刻住哭笑面具；有中式斜瓦頂，同 Art Deco 立面。呢個粵劇街角喺邊？", result: "係油麻地戲院。入口面具柱、山牆同中式瓦頂都有官方歷史資料作參考。" },
    { scene: "ymt", answer: "redbrick", title: "第四張 · 水務舊時光", text: "1895 年起好，前身係抽水站工程師辦公室。紅磚、拱廊同鑄鐵雨水管，喺戲院東面附近。", result: "係紅磚屋！兩座建築嘅輪廓中心相距約 48 米；呢個係直線量度，唔係步行路程。" }
  ];
  let scene = geo.getScene("tst"), landmark = scene.landmarks[0];
  let hk = env.hongKongParts(), date = { year: hk.year, month: hk.month, day: hk.day };
  let minutes = hk.hour * 60 + hk.minute, weather = "clear", live = true;
  let clockTimer = null, artKey = "", hunt = null;
  const stamps = new Set();
  const pad = value => String(value).padStart(2, "0");
  const dateText = value => value.year + "-" + pad(value.month) + "-" + pad(value.day);
  const timeText = value => env.formatTime({ hour: Math.floor(value / 60), minute: value % 60 });

  function svg(tag, attributes = {}, text) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function pathData(paths, closed = false) {
    return paths.map(path => path.map((point, index) => {
      const [x, y] = geo.project(scene, point);
      return (index ? "L" : "M") + x.toFixed(2) + "," + y.toFixed(2);
    }).join(" ") + (closed ? " Z" : "")).join(" ");
  }
  function link(source) {
    const a = document.createElement("a");
    a.textContent = source.zh;
    a.setAttribute("href", source.url);
    a.setAttribute("target", "_blank");
    a.setAttribute("rel", "noopener noreferrer");
    return a;
  }

  function drawMap() {
    featureLayer.replaceChildren(); pinLayer.replaceChildren();
    pins.clear(); footprints.clear(); buttons.clear(); list.replaceChildren();
    byId("world-map-title").textContent = scene.zh + "：政府道路中心線及建築物輪廓節錄";
    byId("world-map-caption").textContent = "政府道路及建築輪廓節錄 · " + geo.SNAPSHOT_DATE + " 下載。北向上，比例尺按米計；部分建築省略，線寬同標記大小經調整。";
    const roadList = byId("world-roads"); roadList.replaceChildren();
    for (const road of scene.roads) {
      const row = document.createElement("li");
      row.textContent = road.zh + " · " + road.en;
      roadList.append(row);
    }
    for (const building of scene.buildings) {
      const path = svg("path", { d: pathData(building.rings, true), class: "map-building" + (building.landmarkId ? " landmark" : ""),
        "fill-rule": "evenodd", "data-building": building.id, "aria-hidden": "true" });
      featureLayer.append(path);
      if (building.landmarkId) {
        if (!footprints.has(building.landmarkId)) footprints.set(building.landmarkId, []);
        footprints.get(building.landmarkId).push(path);
      }
    }
    for (const road of scene.roads) featureLayer.append(svg("path", { d: pathData(road.paths), class: "map-road", "aria-hidden": "true" }));
    // A few bilingual labels keep the compact map readable. Label anchors come
    // from the actual centreline, with a small screen-space offset for type.
    const labels = scene.id === "tst" ? ["SALISBURY ROAD", "NATHAN ROAD", "CANTON ROAD", "PEKING ROAD"] :
      ["WATERLOO ROAD", "SHANGHAI STREET", "RECLAMATION STREET", "NATHAN ROAD"];
    for (const road of scene.roads.filter(item => labels.includes(item.en))) {
      const [x, y] = geo.project(scene, road.labelPoint);
      const label = svg("text", { x: Math.max(75, Math.min(525, x)), y: Math.max(32, y - 9), class: "map-road-label", "text-anchor": "middle", "aria-hidden": "true" });
      label.append(svg("tspan", {}, road.zh), svg("tspan", { x: Math.max(75, Math.min(525, x)), dy: 13 }, road.en));
      featureLayer.append(label);
    }
    scene.landmarks.forEach((place, index) => {
      const [x, y] = geo.project(scene, place.point);
      const pin = svg("g", { class: "map-pin", transform: "translate(" + x.toFixed(2) + " " + y.toFixed(2) + ")",
        role: "button", tabindex: "0", "aria-label": (index + 1) + "：" + place.zh, "aria-pressed": "false", "data-landmark": place.id });
      pin.append(svg("circle", { r: 22, class: "map-pin-hit" }), svg("circle", { r: 13 }), svg("text", { y: 4, "text-anchor": "middle" }, index + 1));
      pin.addEventListener("click", () => selectLandmark(place.id, true));
      pin.addEventListener("keydown", event => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        if (!event.repeat) selectLandmark(place.id, true);
      });
      pinLayer.append(pin); pins.set(place.id, pin);
      const button = document.createElement("button"), number = document.createElement("b"), name = document.createElement("span"), english = document.createElement("small");
      button.className = "landmark-button";
      button.setAttribute("data-landmark", place.id);
      button.setAttribute("aria-pressed", "false");
      number.textContent = index + 1; name.textContent = place.zh; english.textContent = place.en;
      name.append(english); button.append(number, name);
      button.addEventListener("click", () => selectLandmark(place.id, true));
      list.append(button); buttons.set(place.id, button);
    });
    const guide = byId("world-map-guide"), metres = 100;
    const start = geo.project(scene, [scene.bounds[0], scene.bounds[1]]);
    const end = geo.project(scene, [scene.bounds[0] + metres, scene.bounds[1]]);
    const length = end[0] - start[0];
    guide.replaceChildren(
      svg("path", { d: "M30 367v7h" + length.toFixed(2) + "v-7", class: "map-scale", "aria-hidden": "true" }),
      svg("text", { x: 30 + length / 2, y: 360, class: "map-scale-label", "text-anchor": "middle" }, "100 m"),
      svg("path", { d: "M566 68V36m-7 10 7-10 7 10", class: "map-north", "aria-hidden": "true" }),
      svg("text", { x: 566, y: 27, class: "map-scale-label", "text-anchor": "middle" }, "N 北")
    );
  }

  function selectLandmark(id, answer = false) {
    const next = scene.landmarks.find(item => item.id === id);
    if (!next) return;
    landmark = next;
    for (const [key, node] of buttons) node.setAttribute("aria-pressed", String(key === id));
    for (const [key, node] of pins) {
      node.setAttribute("class", "map-pin" + (key === id ? " selected" : ""));
      node.setAttribute("aria-pressed", String(key === id));
    }
    for (const [key, paths] of footprints) for (const path of paths) path.setAttribute("class", "map-building landmark" + (key === id ? " selected" : ""));
    byId("landmark-kicker").textContent = scene.zh + " · 地標 " + (scene.landmarks.indexOf(next) + 1);
    byId("landmark-title").textContent = next.zh;
    byId("landmark-en").textContent = next.en;
    const facts = byId("landmark-facts"); facts.replaceChildren();
    for (const fact of next.facts) { const li = document.createElement("li"); li.textContent = fact; facts.append(li); }
    const other = scene.landmarks.filter(item => item.id !== id).reduce((best, item) =>
      !best || geo.distance(next.point, item.point) < geo.distance(next.point, best.point) ? item : best, null);
    byId("landmark-distance").textContent = "圖中最近地標係「" + other.zh + "」；輪廓中心直線約 " + Math.round(geo.distance(next.point, other.point)) + " 米。按實際座標量度，唔係步行距離。";
    const sources = byId("landmark-sources"); sources.replaceChildren("資料：");
    for (const [index, sourceId] of next.sourceIds.entries()) {
      const source = geo.SOURCES.find(item => item.id === sourceId);
      if (!source) continue;
      if (index) sources.append(" · ");
      sources.append(link(source));
    }
    if (answer && hunt && !hunt.solved) {
      const clue = clues[hunt.index];
      if (scene.id === clue.scene && id === clue.answer) {
        stamps.add(hunt.index); hunt.solved = true;
        byId("field-result").textContent = "✓ " + clue.result + " 印章 " + stamps.size + " / " + clues.length + "。";
        byId("field-next").hidden = stamps.size === clues.length;
        if (stamps.size === clues.length) {
          byId("field-title").textContent = "四張齊晒！香港街角觀察員。";
          byId("field-start").textContent = "再搵一轉";
          byId("field-start").hidden = false;
        }
      } else {
        byId("field-result").textContent = "未啱，試吓再對照方向同建築細節。已集 " + stamps.size + " / " + clues.length + "；可以繼續試。";
      }
    }
  }

  function chooseScene(id, keepHunt = false) {
    const next = geo.getScene(id);
    if (!next) return;
    if (!keepHunt && hunt) pauseHunt();
    scene = next; landmark = scene.landmarks[0];
    stage.setAttribute("data-scene", scene.id);
    byId("place-name").textContent = scene.zh;
    byId("place-name-en").textContent = scene.en.toUpperCase();
    for (const name of ["tst", "ymt"]) byId("world-" + name).setAttribute("aria-pressed", String(name === id));
    byId("world-challenge").textContent = "去" + (id === "tst" ? "尖沙咀" : "油麻地") + "街站挑戰 →";
    drawMap(); selectLandmark(landmark.id); updateEnvironment();
  }
  function startClue(index) {
    hunt = { index, solved: false };
    const clue = clues[index];
    chooseScene(clue.scene, true);
    byId("field-title").textContent = clue.title;
    byId("field-clue").textContent = clue.text;
    byId("field-result").textContent = "喺地圖或者地標列表揀一個答案。已集 " + stamps.size + " / " + clues.length + "。";
    byId("field-start").hidden = true;
    byId("field-next").hidden = true;
    byId("field-exit").hidden = false;
  }
  function pauseHunt() {
    hunt = null;
    byId("field-title").textContent = "四張地標印章";
    byId("field-clue").textContent = "睇材料、方向同歷史線索，再點地圖上嘅地標。印章留喺今次開啟，隨時繼續。";
    byId("field-result").textContent = "今次探索：" + stamps.size + " / " + clues.length;
    byId("field-start").textContent = stamps.size === clues.length ? "再搵一轉" : stamps.size ? "繼續尋寶" : "開始尋寶";
    byId("field-start").hidden = false;
    byId("field-next").hidden = byId("field-exit").hidden = true;
  }

  function updateEnvironment(repaintPuzzle = false) {
    const solar = env.getSolar(date.month, date.day, date.year);
    const climate = env.getClimate(date.month), light = env.sceneLight(Math.floor(minutes / 60), minutes % 60, solar);
    stage.setAttribute("data-light", light.phase); stage.setAttribute("data-weather", weather);
    options.onSky?.({ ...light, weather, time: timeText(minutes), sun: env.sunDirection(minutes, solar),
      cloud: { clear: 0, cloud: 0.55, rain: 1 }[weather] }, repaintPuzzle);
    scenery.style.setProperty("--daylight", light.daylight);
    scenery.style.setProperty("--lamp-glow", light.glow);
    scenery.style.setProperty("--warmth", light.warmth);
    const nextArt = scene.id + ":" + minutes;
    if (nextArt !== artKey) { scenery.innerHTML = TwistScenery.markup(scene.id, minutes); artKey = nextArt; }
    byId("world-date").value = dateText(date);
    byId("world-time").value = timeText(minutes);
    byId("world-weather").value = weather;
    byId("world-now").setAttribute("aria-pressed", String(live));
    byId("world-solar").textContent = solar ? dateText(date) + " · 日出 " + timeText(solar.rise) + " · 日中天 " + timeText(solar.transit) + " · 日落 " + timeText(solar.set) + "（天文台位置／海平面；2026 年資料）" :
      date.year + " 年未附日出日落表；天色改用固定時段示意，唔作天文預測。";
    byId("world-time-note").textContent = (live ? "跟香港此刻" : "自訂場景") + " · " + dateText(date) + " " + timeText(minutes) + " · " + light.label + "。鐘面同步場景時間。裝置時鐘未經網上校時；光色過渡屬插畫效果，唔模擬山勢或大廈遮擋。";
    byId("climate-title").textContent = date.month + " 月 · " + env.CLIMATE_LABEL + " · 觀測站：天文台";
    byId("climate-temperature").textContent = climate.temperatureC.toFixed(1) + " °C";
    byId("climate-humidity").textContent = climate.relativeHumidityPercent + "%";
    byId("climate-rain").textContent = climate.rainfallMm.toFixed(1) + " mm";
    byId("climate-cloud").textContent = climate.cloudPercent + "%";
  }
  function stopClock() {
    if (clockTimer !== null) window.clearTimeout(clockTimer);
    clockTimer = null;
  }
  function updateClock(repaintPuzzle = false) {
    stopClock();
    if (document.hidden) return;
    const now = new Date(); hk = env.hongKongParts(now);
    byId("place-clock").textContent = "香港 " + env.formatTime(hk);
    byId("place-clock-note").textContent = dateText(hk) + " · 裝置時鐘 UTC+8";
    const editing = document.activeElement === byId("world-date") || document.activeElement === byId("world-time");
    if (live && !editing) { date = { year: hk.year, month: hk.month, day: hk.day }; minutes = hk.hour * 60 + hk.minute; updateEnvironment(repaintPuzzle === true); }
    // Cache the light for the next twist. A clock tick never wakes the puzzle's RAF.
    clockTimer = window.setTimeout(updateClock, (60 - hk.second) * 1000 - now.getUTCMilliseconds());
  }
  byId("world-date").addEventListener("change", () => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(byId("world-date").value);
    const next = match && { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
    try {
      if (!next || next.year < 1900 || next.year > 2100) throw new RangeError("date");
      env.getSolar(next.month, next.day, next.year);
      date = next; live = false;
    } catch { options.notify?.("日期未完整或者超出範圍；保留原本嘅場景日期。"); }
    updateEnvironment(true);
  });
  byId("world-time").addEventListener("change", () => {
    const match = /^(\d{2}):(\d{2})(?::00)?$/.exec(byId("world-time").value);
    if (match && Number(match[1]) < 24 && Number(match[2]) < 60) { minutes = Number(match[1]) * 60 + Number(match[2]); live = false; }
    else options.notify?.("時間未完整；保留原本嘅場景時間。");
    updateEnvironment(true);
  });
  byId("world-weather").addEventListener("change", () => {
    if (["clear", "cloud", "rain"].includes(byId("world-weather").value)) weather = byId("world-weather").value;
    updateEnvironment(true);
  });
  byId("world-now").addEventListener("click", () => { live = true; updateClock(true); });
  for (const id of ["world-date", "world-time"]) byId(id).addEventListener("blur", () => {
    // Native date/time inputs can be incomplete while the user is editing.
    // Resume live following only after focus has actually left the field.
    if (live) window.setTimeout(() => { if (live) updateClock(); }, 0);
  });
  for (const id of ["tst", "ymt"]) byId("world-" + id).addEventListener("click", () => chooseScene(id));
  byId("world-challenge").addEventListener("click", () => { if (!options.isTrialActive()) options.openLevel(scene.id === "tst" ? "route-5" : "route-4"); });
  byId("field-start").addEventListener("click", () => {
    if (stamps.size === clues.length) stamps.clear();
    startClue(clues.findIndex((_, index) => !stamps.has(index)));
  });
  byId("field-next").addEventListener("click", () => {
    if (hunt?.solved && stamps.size < clues.length) startClue(clues.findIndex((_, index) => !stamps.has(index)));
  });
  byId("field-exit").addEventListener("click", pauseHunt);
  document.addEventListener("visibilitychange", () => { if (document.hidden) stopClock(); else updateClock(); });
  window.addEventListener("pagehide", stopClock);
  window.addEventListener("pageshow", updateClock);
  chooseScene("tst"); updateClock();
  return {
    refresh() { byId("world-challenge").disabled = options.isTrialActive(); },
    followLevel(id) {
      const next = { "route-4": "ymt", "route-5": "tst" }[id];
      if (next && next !== scene.id) chooseScene(next);
    },
    dispose: stopClock
  };
}
