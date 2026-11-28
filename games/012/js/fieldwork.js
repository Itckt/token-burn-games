(function (root) {
  "use strict";
  const common = typeof module === "object" && module.exports;
  const dep = name => common ? require("./" + name + ".js") : root.OrbitAtlas[name];
  const reference = common ? require("./hk-reference.js") : root.OrbitAtlas.hkReference;
  const geography = common ? require("./hk-geography.js") : root.OrbitAtlas.hkGeography;
  const { clamp, radians } = dep("math"), { byId } = dep("catalog");
  const { sites, targets, observerAt, observe, degrees, localDate, dayWindow, dayPlan } = dep("sky");
  const { HKO_SITE, lookupByDate, lookupByDay, officialEventDay, normalForMonth } = reference;
  const { SITES, LANDMARKS, ASTROPARK_FACILITIES, landmarkProjection } = geography;
  const WIDTH = 960, HEIGHT = 360, FOV = 90, PIXELS_PER_DEGREE = WIDTH / FOV;
  const STORAGE_KEY = "orbit-atlas.fieldwork.v1";
  const wrapDegrees = angle => ((angle % 360) + 360) % 360;
  const angleDifference = (angle, center) => wrapDegrees(angle - center + 180) - 180;
  const compass = angle => ["北 N", "東北 NE", "東 E", "東南 SE", "南 S", "西南 SW", "西 W", "西北 NW"][Math.round(wrapDegrees(angle) / 45) % 8];

  // An angular chart, not a pinhole photograph: one degree has the same number
  // of SVG units on both axes. No invented terrain is used as an occlusion mask.
  function projectHorizontal(azimuthDeg, altitudeDeg, bearingDeg, elevationDeg) {
    if (![azimuthDeg, altitudeDeg, bearingDeg, elevationDeg].every(Number.isFinite)) return null;
    const dx = angleDifference(azimuthDeg, bearingDeg);
    const x = WIDTH / 2 + dx * PIXELS_PER_DEGREE;
    const y = HEIGHT / 2 + (elevationDeg - altitudeDeg) * PIXELS_PER_DEGREE;
    return { x, y, visible: x >= 0 && x <= WIDTH && y >= 0 && y <= HEIGHT, deltaAzimuth: dx,
      deltaAltitude: altitudeDeg - elevationDeg };
  }

  function shadowAt(altitudeDeg, azimuthDeg, heightM = 1) {
    if (![altitudeDeg, azimuthDeg, heightM].every(Number.isFinite) || heightM <= 0 || altitudeDeg <= 0 || altitudeDeg > 90) return null;
    const lengthM = heightM / Math.tan(radians(altitudeDeg));
    const directionDeg = wrapDegrees(azimuthDeg + 180);
    return { lengthM, directionDeg, eastM: Math.sin(radians(directionDeg)) * lengthM,
      northM: Math.cos(radians(directionDeg)) * lengthM };
  }

  function skyPalette(sunAltitudeDeg) {
    const stops = [
      [-18, [7, 19, 37], [24, 45, 61], "夜晚"],
      [-6, [33, 53, 81], [151, 110, 104], "暮光"],
      [0, [67, 102, 129], [227, 158, 112], "日出／日落附近"],
      [12, [82, 151, 186], [184, 211, 205], "日間"]
    ];
    const altitude = Number.isFinite(sunAltitudeDeg) ? sunAltitudeDeg : -18;
    let a = stops[0], b = a;
    for (const stop of stops) { if (stop[0] <= altitude) a = stop; if (stop[0] >= altitude) { b = stop; break; } b = stop; }
    const f = a === b ? 0 : clamp((altitude - a[0]) / (b[0] - a[0]), 0, 1);
    const blend = index => "rgb(" + a[index].map((v, i) => Math.round(v + (b[index][i] - v) * f)).join(",") + ")";
    return { top: blend(1), bottom: blend(2), name: altitude >= 0 ? "日間" : altitude >= -6 ? "民用暮光" : altitude >= -18 ? "暮光" : "夜晚" };
  }

  const winter = lookupByDate("2026-01-01"), summer = lookupByDate("2026-06-21");
  const FIELD_JOBS = Object.freeze([
    Object.freeze({ id: "harbour-sunset", name: "維港冬日斜陽", siteId: "harbour", target: "sun",
      date: winter.date, day: officialEventDay(winter.date, winter.sun.set) - 15 / 1440,
      detail: "官方日落前 15 分鐘，喺文化中心海旁搵西南方嘅太陽。", stamp: "維港夕照" }),
    Object.freeze({ id: "astropark-moon", name: "西貢月夜", siteId: "astropark", target: "moon",
      date: "2026-01-01", day: officialEventDay("2026-01-01", "20:00"),
      detail: "香港時間晚上八點，喺天文公園用方位同仰角搵月球。", stamp: "西貢月夜" }),
    Object.freeze({ id: "astropark-summer", name: "夏日短影", siteId: "astropark", target: "sun",
      date: summer.date, day: officialEventDay(summer.date, summer.sun.transit),
      detail: "用夏至當日官方上中天時刻，觀察接近頭頂嘅太陽同一米杆嘅短影。", stamp: "夏日短影" })
  ]);
  const jobIds = new Set(FIELD_JOBS.map(job => job.id));
  const openingScene = () => ({ siteId: FIELD_JOBS[0].siteId, target: "sun", day: FIELD_JOBS[0].day });

  function assessCapture(jobId, snapshot, bearingDeg, elevationDeg) {
    const job = FIELD_JOBS.find(item => item.id === jobId);
    if (!job || !snapshot || ![snapshot.day, bearingDeg, elevationDeg].every(Number.isFinite)) return { ok: false, reason: "先揀一張實習卡。" };
    if (snapshot.siteId !== job.siteId) return { ok: false, reason: "地點唔啱；撳返呢張實習卡，返回指定觀測站。" };
    if (snapshot.target !== job.target) return { ok: false, reason: "今次要搵「" + byId[job.target].nameZH + "」；請先轉返指定目標。" };
    if (Math.abs(snapshot.day - job.day) * 1440 > 5 + 1e-7) return { ok: false, reason: "時間離開咗練習窗口；撳返張卡可重設。容許前後 5 分鐘。" };
    const sight = observe(job.target, observerAt(snapshot.day, SITES[job.siteId]));
    const azimuth = degrees(sight.azimuth), altitude = degrees(sight.altitude);
    const da = Math.abs(angleDifference(azimuth, bearingDeg)), de = Math.abs(altitude - elevationDeg);
    const ok = altitude > 0 && da <= 4 + 1e-9 && de <= 3 + 1e-9;
    return { ok, azimuth, altitude, azimuthError: da, altitudeError: de,
      reason: ok ? "收錄成功：「" + job.stamp + "」。真實地點，留低一張模擬觀測紀錄。"
        : "再校準少少：方位差 " + da.toFixed(1) + "°、仰角差 " + de.toFixed(1) + "°。準星容許方位 4°、仰角 3°。" };
  }

  function readJournal(raw) {
    try {
      const value = JSON.parse(raw);
      if (!value || value.version !== 1 || !Array.isArray(value.captured)) return [];
      return [...new Set(value.captured.filter(id => typeof id === "string" && jobIds.has(id)))];
    } catch { return []; }
  }
  class FieldJournal {
    constructor(storage) {
      this.storage = storage; this.captured = []; this.persistent = false;
      try { if (storage) { this.captured = readJournal(storage.getItem(STORAGE_KEY)); this.persistent = true; } } catch { /* The session remains playable. */ }
    }
    record(id) {
      if (!jobIds.has(id)) return false;
      const added = !this.captured.includes(id);
      if (added) this.captured.push(id);
      try {
        if (!this.storage) throw new Error("Session only");
        this.captured = [...new Set([...this.captured, ...readJournal(this.storage.getItem(STORAGE_KEY))])];
        this.storage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, captured: this.captured }));
        this.persistent = true;
      } catch { this.persistent = false; }
      return added;
    }
  }

  const HARBOUR_SHOTS = Object.freeze([
    { id: "ifc2", short: "國金二期", light: "金色餘暉", clue: "西南面最高嘅銀色大樓，樓冠逐級收窄。",
      offset: -15, aimTolerance: 4, timeTolerance: 3, fov: 82 },
    { id: "cheungKong", short: "長江中心", light: "日落一刻", clue: "轉向中環，搵玻璃方塔平頂嘅正中央。",
      offset: 0, aimTolerance: 2.5, timeTolerance: 2, fov: 66 },
    { id: "centralPlaza", short: "中環廣場", light: "藍調華燈", clue: "向左轉去灣仔，將三角樓冠上面嘅尖塔放入準星。",
      offset: 20, aimTolerance: 1.25, timeTolerance: 1, fov: 54 }
  ].map(shot => {
    const landmark = LANDMARKS.find(item => item.id === shot.id);
    const roof = geography.localMetres(SITES.harbour, landmark, landmark.baseElevationM + landmark.heightM);
    return Object.freeze({ ...shot, landmark, ...landmarkProjection(SITES.harbour, landmark),
      roof: Object.freeze([roof.east, roof.up, -roof.north]) });
  }));

  const FERRY_SPEED_MPS = 8 * 1852 / 3600; // Scenic run at eight knots.
  const FERRY_DECK_Y = 4.5 - SITES.harbour.elevationM;
  const FERRY_SHOTS = Object.freeze(HARBOUR_SHOTS.map((tower, i) => {
    const gateM = [16, 10, 6][i];
    const crossingM = geography.ferryCrossing(tower.bearingDeg);
    const position = geography.ferryPosition(crossingM);
    const deckAngle = degrees(Math.atan2(FERRY_DECK_Y, Math.hypot(position.east, position.north)));
    return Object.freeze({ id: tower.id, short: tower.short, landmark: tower.landmark, roof: tower.roof,
      bearingDeg: tower.bearingDeg, elevationDeg: (tower.elevationDeg + deckAngle) / 2,
      gateM, crossingM, entryM: geography.ferryCrossing(tower.bearingDeg, gateM),
      exitM: geography.ferryCrossing(tower.bearingDeg, -gateM),
      fov: [84, 74, 66][i], aimTolerance: [3.5, 2.5, 1.5][i], pace: [1.4, 1.9, 2.5][i] });
  }));

  function assessFraming(roll) {
    const { bearingDeg, elevationDeg, aimTolerance } = roll.shot;
    const dx = angleDifference(bearingDeg, roll.bearing), dy = elevationDeg - roll.elevation;
    const h = Math.sin(radians(dy / 2)) ** 2 + Math.cos(radians(roll.elevation))
      * Math.cos(radians(elevationDeg)) * Math.sin(radians(dx / 2)) ** 2;
    const error = 2 * degrees(Math.asin(Math.sqrt(clamp(h, 0, 1))));
    return { dx, dy, error, framed: error <= aimTolerance + 1e-9 };
  }

  class HarbourRoll {
    constructor(date = "2026-01-01") {
      const row = lookupByDate(date);
      if (!row) throw new RangeError("Choose a date in the 2026 HKO almanac");
      this.date = row.date;
      const [hour, minute] = row.sun.set.split(":").map(Number);
      this.sunset = hour * 60 + minute;
      this.midnight = officialEventDay(row.date, "00:00");
      this.climate = normalForMonth(Number(date.slice(5, 7)));
      this.index = 0;
      this.photos = [];
      this.phase = "ready";
      this.playing = false;
      this.bearing = 201;
      this.elevation = 5;
      this.cursor = this.targetMinute;
    }
    get shots() { return HARBOUR_SHOTS; }
    get shot() { return this.shots[this.index]; }
    get minute() { return Math.floor(this.cursor); }
    get targetMinute() { return this.sunset + this.shot.offset; }
    get firstMinute() { return this.targetMinute - 8; }
    get lastMinute() { return this.targetMinute + 8; }
    get score() { return this.photos.reduce((total, photo) => total + photo.score, 0); }
    begin() {
      if (!["ready", "proof", "missed"].includes(this.phase)) return false;
      this.index = this.photos.length;
      this.cursor = this.firstMinute;
      this.phase = "shooting";
      this.playing = true;
      return true;
    }
    aim(bearing, elevation) {
      if (this.phase !== "shooting" || ![bearing,elevation].every(Number.isFinite)) return;
      this.bearing = clamp(bearing, 120, 276);
      this.elevation = clamp(elevation, -9, 32);
    }
    setMinute(minute) {
      if (this.phase !== "shooting" || !Number.isFinite(minute)) return;
      this.cursor = clamp(Math.round(minute), this.firstMinute, this.lastMinute);
      this.playing = false;
    }
    advance(seconds) {
      if (!this.playing || this.phase !== "shooting" || !Number.isFinite(seconds) || seconds <= 0) return;
      const span = this.lastMinute - this.firstMinute + 1;
      this.cursor = this.firstMinute + (this.cursor - this.firstMinute + seconds * (1 + this.index * 0.25)) % span;
    }
    ferryAt(cursor) {
      const length = geography.FERRY_LENGTH_M;
      const distance = (cursor - this.sunset + 15) * 60 * FERRY_SPEED_MPS + FERRY_SHOTS[1].crossingM;
      const loop = ((distance % (2 * length)) + 2 * length) % (2 * length);
      return geography.ferryPosition(loop <= length ? loop : 2 * length - loop, loop > length);
    }
    assess() {
      const { aimTolerance, timeTolerance } = this.shot, aim = assessFraming(this);
      const minutes = this.minute - this.targetMinute;
      const timed = Math.abs(minutes) <= timeTolerance;
      const score = aim.framed && timed ? 50 + Math.round(35 * (1 - Math.min(1, aim.error / aimTolerance))
        + 15 * (1 - Math.abs(minutes) / timeTolerance)) : 0;
      return { ...aim, minutes, timed, score };
    }
    expose() {
      if (this.phase !== "shooting") return null;
      const result = this.assess();
      if (result.score) {
        this.photos.push({ id: this.shot.id, minute: this.minute, cursor: this.cursor, bearing: this.bearing,
          elevation: this.elevation, score: result.score });
        this.playing = false;
        this.phase = this.photos.length === this.shots.length ? "complete" : "proof";
      }
      return result;
    }
  }

  class FerryRoll extends HarbourRoll {
    get shots() { return FERRY_SHOTS; }
    get departure() { return this.sunset + 8; }
    get targetMinute() { return this.departure + this.shot.crossingM / (60 * FERRY_SPEED_MPS); }
    get firstMinute() {
      const previousExit = this.shots[this.index - 1]?.exitM ?? 0;
      const startM = Math.max(previousExit, this.shot.entryM - 20 * FERRY_SPEED_MPS);
      return this.departure + startM / (60 * FERRY_SPEED_MPS);
    }
    get lastMinute() { return this.departure + this.shot.exitM / (60 * FERRY_SPEED_MPS); }
    ferryAt(cursor) {
      return geography.ferryPosition((cursor - this.departure) * 60 * FERRY_SPEED_MPS);
    }
    setMinute() { /* A passage runs forwards; the pause control offers single steps. */ }
    advance(seconds) {
      if (this.playing) this.move(seconds * this.shot.pace);
    }
    step() {
      if (!this.playing) this.move(1);
    }
    move(seconds) {
      if (this.phase !== "shooting" || !Number.isFinite(seconds) || seconds <= 0) return;
      this.cursor = Math.min(this.cursor + seconds / 60, this.lastMinute + 1 / 60);
      if (this.cursor > this.lastMinute + 1e-9) {
        this.phase = "missed";
        this.playing = false;
      }
    }
    assess() {
      const aim = assessFraming(this);
      const offsetM = geography.sightlineOffset(this.ferryAt(this.cursor), this.shot.bearingDeg);
      const aligned = Math.abs(offsetM) <= this.shot.gateM + 1e-7;
      const score = aim.framed && aligned ? 50 + Math.round(
        25 * (1 - Math.min(1, aim.error / this.shot.aimTolerance))
        + 25 * (1 - Math.min(1, Math.abs(offsetM) / this.shot.gateM))) : 0;
      return { ...aim, offsetM, aligned, score };
    }
  }

  function mountFieldwork(doc, win, setPreview) {
    const get = id => doc.getElementById(id), svg = get("field-svg");
    const svgNode = (tag, attributes = {}, text) => {
      const node = doc.createElementNS(svg.namespaceURI, tag);
      for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
      if (text !== undefined) node.textContent = text;
      return node;
    };
    let storage;
    try { storage = win.localStorage; } catch { /* Local files may deny storage. */ }
    const journal = new FieldJournal(storage);
    let context = null, activeJob = null, bearing = 200, elevation = 5, cloudMode = "normal";
    let sceneSite = null, referenceKey = null, referenceButtons = [], comparisonKey = null, comparison = "";
    const buildingNodes = [], targetNodes = [], gridNodes = [], cloudNodes = [], waterNodes = [];
    const landCards = [], missionButtons = new Map();
    const siteButtons = ["harbour", "astropark", "hko"].map(id => ({ id, node: get("field-" + id) }));
    const isHongKong = site => ["kowloon", "harbour", "astropark", "hko"].includes(site.id);
    const minuteText = date => String(date.getUTCHours()).padStart(2, "0") + ":" + String(date.getUTCMinutes()).padStart(2, "0");
    const hktText = day => { const local = localDate(day, HKO_SITE); return local.toISOString().split("T")[0] + " " + minuteText(local) + " HKT"; };
    const set = (id, text) => { const el = get(id); if (el.textContent !== text) el.textContent = text; };

    for (let index = 0; index < 19; index++) {
      const group = svgNode("g"), line = svgNode("line", { stroke: "#d2e2df", "stroke-opacity": ".18", "stroke-dasharray": "3 8" });
      const text = svgNode("text", { class: "field-bearing-label", fill: "#f6f1d8", "font-size": 15, "text-anchor": "middle" });
      group.append(line, text); get("field-grid").append(group); gridNodes.push({ group, line, text });
    }
    for (let index = 0; index < 10; index++) {
      const ellipse = svgNode("ellipse", { fill: "#d7ddd9", "fill-opacity": ".45", cx: (index * 191 + 89) % 1060 - 50,
        cy: 55 + index % 3 * 47, rx: 80 + index % 4 * 25, ry: 13 + index % 3 * 7 });
      get("field-clouds").append(ellipse); cloudNodes.push(ellipse);
    }
    for (let index = 0; index < 11; index++) {
      const line = svgNode("path", { fill: "none", stroke: "#b3d2c8", "stroke-width": 1.3, "stroke-opacity": ".24" });
      get("field-water-lines").append(line); waterNodes.push(line);
    }
    for (const landmark of LANDMARKS) {
      const group = svgNode("g"), silhouette = svgNode("path", { fill: "#23434f", stroke: "#9aaea4", "stroke-width": 1.2 });
      const detail = svgNode("path", { fill: "none", stroke: "#d3d7ba", "stroke-opacity": ".55", "stroke-width": 1 });
      const title = svgNode("text", { class: "field-building-name", fill: "#f2e9d0", "text-anchor": "middle" });
      const name = svgNode("title", {}, landmark.name);
      group.append(name, silhouette, detail, title); get("field-buildings").append(group);
      buildingNodes.push({ landmark, group, silhouette, detail, title });
      const button = doc.createElement("button"), label = doc.createElement("strong"), summary = doc.createElement("span");
      button.type = "button"; label.textContent = landmark.name; button.append(label, summary);
      button.addEventListener("click", () => {
        if (!context || context.site.id !== "harbour") return;
        const projection = landmarkProjection(context.site, landmark);
        bearing = projection.bearingDeg; elevation = Math.max(4, projection.elevationDeg / 2); drawScene();
      });
      get("field-landmarks").append(button); landCards.push({ landmark, button, summary });
    }
    for (const body of targets) {
      const group = svgNode("g"), halo = svgNode("circle", { fill: "none", stroke: "#f2bd82", "stroke-width": 1.4 });
      const disk = svgNode("circle", { fill: body.tint }), title = svgNode("text", { class: "field-target-name", fill: "#fff5de", "font-size": 17 });
      group.append(halo, disk, title); get("field-targets").append(group); targetNodes.push({ body, group, halo, disk, title });
    }
    for (const job of FIELD_JOBS) {
      const button = doc.createElement("button"), label = doc.createElement("strong"), time = doc.createElement("span");
      button.type = "button"; label.textContent = job.name; time.textContent = hktText(job.day); button.append(label, time);
      button.addEventListener("click", () => {
        activeJob = job.id; bearing = 180; elevation = 5; cloudMode = "clear"; get("field-weather").value = "clear";
        set("field-mission-feedback", "準備好就用兩個滑桿校準；今次用假設晴空練習。");
        setPreview({ siteId: job.siteId, target: job.target, day: job.day });
      });
      get("field-mission-cards").append(button); missionButtons.set(job.id, button);
    }
    for (const item of siteButtons) item.node.addEventListener("click", () => setPreview({ siteId: item.id }));

    function updateJournal() {
      for (const job of FIELD_JOBS) {
        const button = missionButtons.get(job.id);
        button.setAttribute("aria-pressed", String(activeJob === job.id));
        button.classList.toggle("completed", journal.captured.includes(job.id));
      }
      set("field-mission-count", journal.captured.length + " / " + FIELD_JOBS.length);
      const job = FIELD_JOBS.find(item => item.id === activeJob);
      set("field-mission-instruction", job ? job.detail + " 指定時刻：" + hktText(job.day) + "（前後 5 分鐘）。" : "三張卡會自動設定地點、日期同目標；主星圖時間會保持。");
      get("field-capture").disabled = !job;
      get("field-end-mission").disabled = !job;
      get("field-align").disabled = Boolean(job);
      get("field-align").title = job ? "實習期間請用面向同仰角滑桿校準" : "將取景中心移到目前目標";
      set("field-save-status", journal.persistent ? "取景冊儲喺瀏覽器" : "取景冊只保留喺今次頁面");
    }

    function drawScene() {
      if (!context || !Object.hasOwn(SITES, context.site.id)) return;
      const { site, day, target, observation } = context;
      bearing = wrapDegrees(bearing); elevation = clamp(elevation, -10, 90);
      const observer = observerAt(day, site), sun = observe("sun", observer), palette = skyPalette(degrees(sun.altitude));
      const normal = normalForMonth(localDate(day, site).getUTCMonth() + 1);
      const horizon = HEIGHT / 2 + elevation * PIXELS_PER_DEGREE;
      get("field-sky-top").setAttribute("stop-color", palette.top); get("field-sky-bottom").setAttribute("stop-color", palette.bottom);
      get("field-horizon").setAttribute("y1", horizon); get("field-horizon").setAttribute("y2", horizon);
      get("field-ground").setAttribute("y", clamp(horizon, 0, HEIGHT));
      get("field-ground").setAttribute("fill", site.id === "harbour" ? (degrees(sun.altitude) < -6 ? "#152f3c" : "#32646b") : "#263e35");
      for (let index = 0; index < waterNodes.length; index++) {
        const y = horizon + 8 + index * index * 1.4;
        const x = (index * 109) % 720;
        waterNodes[index].setAttribute("d", "M" + x + " " + y + "h" + (110 + index * 9));
        waterNodes[index].setAttribute("display", site.id === "harbour" && y > 0 && y < HEIGHT ? "inline" : "none");
      }
      for (let index = 0; index < gridNodes.length; index++) {
        const angle = Math.floor(bearing / 10) * 10 + (index - 9) * 10;
        const point = projectHorizontal(angle, 0, bearing, elevation), node = gridNodes[index];
        node.group.setAttribute("display", point.x >= 0 && point.x <= WIDTH ? "inline" : "none");
        node.line.setAttribute("x1", point.x); node.line.setAttribute("x2", point.x);
        node.line.setAttribute("y1", 42); node.line.setAttribute("y2", clamp(horizon, 44, HEIGHT - 22));
        node.text.setAttribute("x", point.x); node.text.setAttribute("y", HEIGHT - 13); node.text.textContent = Math.round(wrapDegrees(angle)) + "°";
      }
      for (let index = 0; index < cloudNodes.length; index++) {
        cloudNodes[index].setAttribute("display", cloudMode === "normal" && index < Math.round(normal.cloudPct / 10) ? "inline" : "none");
        cloudNodes[index].setAttribute("opacity", degrees(sun.altitude) < -6 ? ".17" : ".52");
      }
      for (const node of buildingNodes) {
        const p = landmarkProjection(SITES.harbour, node.landmark);
        const top = projectHorizontal(p.bearingDeg, p.elevationDeg, bearing, elevation);
        const bottom = projectHorizontal(p.bearingDeg, p.baseElevationDeg, bearing, elevation);
        const visible = site.id === "harbour" && top.x > -65 && top.x < WIDTH + 65 && bottom.y > 0 && top.y < HEIGHT;
        node.group.setAttribute("display", visible ? "inline" : "none");
        if (!visible) continue;
        // The published heights determine the vertical extent. Width and facade
        // are deliberately original silhouettes, not surveyed building footprints.
        const x = top.x, y = top.y, base = bottom.y, height = Math.max(1, base - y), w = node.landmark.shape === "box" ? 29 : 25;
        let path;
        if (node.landmark.shape === "ifc") path = "M" + (x-w) + " " + base + "V" + (y+height*.15) + "L" + (x-w*.65) + " " + (y+height*.06) + "V" + y + "H" + (x+w*.65) + "V" + (y+height*.06) + "L" + (x+w) + " " + (y+height*.15) + "V" + base + "Z";
        else if (node.landmark.shape === "spire") path = "M" + (x-w) + " " + base + "V" + (y+height*.26) + "L" + (x-7) + " " + (y+height*.16) + "L" + x + " " + y + "L" + (x+7) + " " + (y+height*.16) + "L" + (x+w) + " " + (y+height*.26) + "V" + base + "Z";
        else path = "M" + (x-w) + " " + base + "V" + y + "H" + (x+w) + "V" + base + "Z";
        node.silhouette.setAttribute("d", path);
        let ribs = "";
        for (let k = -2; k <= 2; k++) ribs += "M" + (x + k*w/3) + " " + (y+height*.3) + "V" + base;
        node.detail.setAttribute("d", ribs);
        node.title.setAttribute("x", x); node.title.setAttribute("y", Math.max(52, y - 10));
        node.title.textContent = node.landmark.id === "ifc2" ? "IFC 2" : node.landmark.id === "centralPlaza" ? "中環廣場" : "長江中心";
      }
      for (const node of targetNodes) {
        const sight = node.body.id === target ? observation : observe(node.body.id, observer);
        const point = projectHorizontal(degrees(sight.azimuth), degrees(sight.altitude), bearing, elevation);
        const visible = sight.altitude >= 0 && point.visible && (node.body.id === target || node.body.id === "sun");
        node.group.setAttribute("display", visible ? "inline" : "none");
        if (!visible) continue;
        const actualRadius = degrees(sight.diameter) * PIXELS_PER_DEGREE / 2;
        const radius = Math.max(node.body.id === "sun" || node.body.id === "moon" ? 0 : 3, actualRadius);
        node.disk.setAttribute("cx", point.x); node.disk.setAttribute("cy", point.y); node.disk.setAttribute("r", radius);
        node.disk.setAttribute("fill", node.body.id === "sun" ? "#ffe4a2" : node.body.id === "moon" ? "none" : node.body.tint);
        node.disk.setAttribute("stroke", node.body.id === "moon" ? "#f0eee0" : "none");
        node.disk.setAttribute("stroke-width", node.body.id === "moon" ? 1.2 : 0);
        node.halo.setAttribute("cx", point.x); node.halo.setAttribute("cy", point.y); node.halo.setAttribute("r", Math.max(9, radius+5));
        node.halo.setAttribute("display", node.body.id === target ? "inline" : "none");
        const leftLabel = point.x > WIDTH - 120;
        node.title.setAttribute("text-anchor", leftLabel ? "end" : "start");
        node.title.setAttribute("x", point.x + (leftLabel ? -1 : 1) * (radius + 8)); node.title.setAttribute("y", Math.max(75, point.y - 8));
        node.title.textContent = node.body.nameZH;
        node.title.setAttribute("display", node.body.id === target ? "inline" : "none");
      }
      const point = projectHorizontal(degrees(observation.azimuth), degrees(observation.altitude), bearing, elevation);
      const status = observation.altitude < 0 ? "低於理想地平線" : point.visible ? "喺取景框入面" : "喺取景框外；調面向／仰角去搵佢";
      set("field-aim-status", byId[target].nameZH + "：方位 " + degrees(observation.azimuth).toFixed(1) + "° " + compass(degrees(observation.azimuth))
        + "，仰角 " + degrees(observation.altitude).toFixed(1) + "° · " + status);
      get("field-bearing").value = String(Math.round(bearing * 2) / 2); get("field-elevation").value = String(Math.round(elevation * 2) / 2);
      set("field-bearing-value", bearing.toFixed(1) + "°"); set("field-elevation-value", elevation.toFixed(1) + "°");
      get("field-bearing").setAttribute("aria-valuetext", bearing.toFixed(1) + " 度，" + compass(bearing));
      get("field-elevation").setAttribute("aria-valuetext", elevation.toFixed(1) + " 度");
      set("field-direction", "面向 " + compass(bearing) + " ／ " + palette.name);
      set("field-clock", hktText(day).replace(" ", "\n"));
      const local = localDate(day, site), window = dayWindow(day, site);
      get("field-minute").min = String(window.firstMinute); get("field-minute").max = String(window.lastMinute);
      get("field-minute").value = String(local.getUTCHours() * 60 + local.getUTCMinutes());
      get("field-minute").setAttribute("aria-valuetext", minuteText(local) + " 香港時間");
      set("field-time-value", minuteText(local) + " HKT");
      set("field-weather-summary", normal.month + " 月常態：" + normal.meanTempC.toFixed(1) + " °C · 濕度 " + normal.meanRHPct + "% · 雲量 " + normal.cloudPct + "% · 月雨量 " + normal.rainfallMm.toFixed(1) + " mm");
      set("field-view-title", site.name + "，" + hktText(day) + "，面向 " + bearing.toFixed(1) + " 度，仰角 " + elevation.toFixed(1) + " 度。");
      set("field-view-description", get("field-aim-status").textContent + "。橫軸係方位角，縱軸係仰角；地標為代表點方位及近似頂部高度。日月圈係位置符號，詳細月相請睇目鏡。");
      const shadow = shadowAt(degrees(sun.altitude), degrees(sun.azimuth));
      if (shadow) {
        const range = Math.max(1, shadow.lengthM), scale = 52 / range;
        get("field-shadow-line").setAttribute("x2", 110 + shadow.eastM * scale); get("field-shadow-line").setAttribute("y2", 76 - shadow.northM * scale);
        set("field-shadow-readout", "影長 " + (shadow.lengthM < .1 ? (shadow.lengthM*100).toFixed(1) + " cm" : shadow.lengthM.toFixed(2) + " m")
          + "，指向 " + shadow.directionDeg.toFixed(1) + "° " + compass(shadow.directionDeg) + "。圓圈半徑代表 " + range.toFixed(2) + " m。");
      } else {
        get("field-shadow-line").setAttribute("x2", 110); get("field-shadow-line").setAttribute("y2", 76);
        set("field-shadow-readout", "太陽喺地平線以下，呢刻冇直接日光影子。日間實地練習只觀察地上日影。");
      }
    }

    function updateReference() {
      if (!context) return;
      const { site, day, target } = context;
      const hongKong = isHongKong(site), row = lookupByDay(day);
      get("hk-reference-panel").hidden = !hongKong;
      if (!hongKong) return;
      set("hk-reference-date", row ? row.date + " · HKT / UTC+8" : "只收錄 2026 全年");
      set("hk-reference-status", row ? "官方離線資料 · 每日六個時刻。撳時間可預覽；「—」代表嗰個香港曆日冇列出該事件。"
        : "呢個日期未收錄官方資料；下方只保留本遊戲模型計算，唔會借用其他年份嘅時間。");
      const key = row?.date || "none";
      if (key !== referenceKey) {
        referenceKey = key; referenceButtons = [];
        if (row) for (const bodyId of ["sun", "moon"]) for (const [kind, label] of [["rise", "出"], ["transit", "上中天"], ["set", "落"]]) {
          const button = doc.createElement("button"), name = doc.createElement("span"), clock = doc.createElement("strong");
          const time = row[bodyId][kind], eventDay = officialEventDay(row.date, time);
          button.type = "button"; button.disabled = eventDay === null;
          name.textContent = (bodyId === "sun" ? "日" : "月") + label; clock.textContent = time || "—";
          button.setAttribute("aria-label", "天文台官方 " + name.textContent + " " + (time || "當日未列事件"));
          button.append(name, clock);
          button.addEventListener("click", () => { if (eventDay !== null) setPreview({ day: eventDay, target: bodyId }); });
          referenceButtons.push({ button, bodyId, day: eventDay });
        }
        get("hk-reference-events").replaceChildren(...referenceButtons.map(item => item.button));
      }
      for (const item of referenceButtons) item.button.setAttribute("aria-pressed", String(item.day !== null && target === item.bodyId && Math.abs(day-item.day) < 1e-9));
      const modelKey = key + "/" + target;
      if (modelKey !== comparisonKey) {
        comparisonKey = modelKey;
        if (!row) comparison = "模型仍然可預覽，但冇官方表作本日對照。";
        else if (target !== "sun" && target !== "moon") comparison = "每日官方表收錄太陽同月球；目前行星位置屬遊戲近似模型。";
        else {
          const plan = dayPlan(target, HKO_SITE, dayWindow(day, HKO_SITE));
          const parts = [];
          for (const [kind, modelKind, label] of [["rise", "Rise", "升"], ["transit", "Transit", "中天"], ["set", "Set", "落"]]) {
            const official = officialEventDay(row.date, row[target][kind]);
            if (official === null) { parts.push(label + "：官方當日冇列事件"); continue; }
            const candidates = plan.events.filter(event => event.kind === modelKind).sort((a,b) => Math.abs(a.day-official)-Math.abs(b.day-official));
            if (!candidates.length) { parts.push(label + "：模型本日冇事件"); continue; }
            const minutes = (candidates[0].day - official) * 1440;
            parts.push(label + " " + (minutes >= 0 ? "+" : "−") + Math.abs(minutes).toFixed(1) + " 分鐘");
          }
          comparison = "同一天文台座標比對，模型減官方（＋較遲／−較早）：" + parts.join("；") + "。";
        }
      }
      set("hk-reference-comparison", comparison);
    }

    get("field-bearing").addEventListener("input", () => { const value = Number(get("field-bearing").value); if (Number.isFinite(value)) bearing = wrapDegrees(value); drawScene(); });
    get("field-elevation").addEventListener("input", () => { const value = Number(get("field-elevation").value); if (Number.isFinite(value)) elevation = clamp(value, -10, 90); drawScene(); });
    get("field-weather").addEventListener("change", () => { cloudMode = get("field-weather").value === "clear" ? "clear" : "normal"; drawScene(); });
    for (const [id, db, de] of [["field-left", -1, 0], ["field-right", 1, 0], ["field-down", 0, -1], ["field-up", 0, 1]]) {
      get(id).addEventListener("click", () => { bearing = wrapDegrees(bearing + db); elevation = clamp(elevation + de, -10, 90); drawScene(); });
    }
    get("field-minute").addEventListener("input", () => {
      if (!context) return;
      const minute = Number(get("field-minute").value), window = dayWindow(context.day, context.site);
      if (Number.isFinite(minute)) setPreview({ day: clamp(window.midnight + minute / 1440, window.start, window.end) });
    });
    get("field-align").addEventListener("click", () => {
      if (!context || activeJob) return;
      bearing = degrees(context.observation.azimuth); elevation = clamp(degrees(context.observation.altitude), -10, 90); drawScene();
    });
    get("field-capture").addEventListener("click", () => {
      const result = assessCapture(activeJob, context && { siteId: context.site.id, target: context.target, day: context.day }, bearing, elevation);
      if (result.ok) {
        const added = journal.record(activeJob);
        set("field-mission-feedback", added ? result.reason : "呢張已經喺取景冊入面；可以揀另一張卡繼續。");
      } else set("field-mission-feedback", result.reason);
      updateJournal();
    });
    get("field-end-mission").addEventListener("click", () => { activeJob = null; updateJournal(); set("field-mission-feedback", "已返回自由觀測，可以對準任何目標。"); });
    updateJournal();

    return { update(next) {
      context = next;
      const realScene = Object.hasOwn(SITES, context.site.id);
      get("field-scene").hidden = !realScene;
      for (const item of siteButtons) item.node.setAttribute("aria-pressed", String(item.id === context.site.id));
      set("field-intro", realScene ? context.site.note : context.site.id === "hko"
        ? "天文台年曆基準點：22°18′7.3″N、114°10′27.6″E，平均海平面。下面可逐日比較官方表同遊戲模型。"
        : "原有觀星站照常使用。揀上面嘅海旁或天文公園，可開有真實座標同本地尺度嘅取景圖。");
      if (realScene) {
        set("field-place", context.site.name);
        set("field-coordinate", context.site.latitude.toFixed(6) + "° N · " + context.site.longitude.toFixed(6) + "° E · " + (context.site.id === "harbour" ? "HKO T6 / 2018" : "香港太空館官方座標"));
        get("field-landmarks").hidden = context.site.id !== "harbour"; get("field-park").hidden = context.site.id !== "astropark";
        set("field-facilities", "約 " + ASTROPARK_FACILITIES.parkAreaM2.toLocaleString("en-GB") + " m²，" + ASTROPARK_FACILITIES.zoneCount + " 個分區；"
          + ASTROPARK_FACILITIES.telescopePierCount + " 個望遠鏡柱墩、" + ASTROPARK_FACILITIES.binocularCount + " 台 "
          + ASTROPARK_FACILITIES.binocularMagnification + " × " + ASTROPARK_FACILITIES.binocularApertureMm + " 雙筒望遠鏡。園內渾儀複製品高 " + ASTROPARK_FACILITIES.armillaryHeightM + " m。");
        set("field-geometry-note", context.site.id === "harbour"
          ? "地標代表點方位同頂部仰角由公開座標／高度計算；塔底海拔假設 0 m。闊度、立面同海面為原創示意，未模擬山地／建築遮擋。日月符號以視直徑作大小參考，唔係天空攝影投影，未畫月相或圓面跨地平線；月相請睇下面目鏡。細行星點放大方便睇。"
          : "方位同日影按公園官方座標計；天空用理想地平線，未重建附近山勢。儀器係原創尺度示意，唔係園區平面圖。日月符號以視直徑作大小參考，唔係天空攝影投影；月相請睇下面目鏡。日間實地練習只觀察地上日影。");
        if (sceneSite !== context.site.id) {
          sceneSite = context.site.id;
          if (!activeJob) { bearing = context.site.id === "harbour" ? 200 : degrees(context.observation.azimuth); elevation = context.site.id === "harbour" ? 5 : clamp(degrees(context.observation.altitude), 0, 75); }
          for (const card of landCards) {
            const p = landmarkProjection(SITES.harbour, card.landmark);
            card.summary.textContent = p.bearingDeg.toFixed(1) + "° · " + (p.distanceM/1000).toFixed(2) + " km · 約 " + card.landmark.heightM + " m；頂部 ≈ " + p.elevationDeg.toFixed(1) + "°";
            card.button.setAttribute("aria-label", card.landmark.name + "，" + card.summary.textContent + "；轉向呢座地標");
          }
        }
        drawScene();
      }
      updateReference(); updateJournal();
    }, resetOpening() {
      activeJob = null; bearing = 200; elevation = 5; sceneSite = null;
      set("field-mission-feedback", ""); updateJournal();
    }, get journal() { return journal; } };
  }

  const api = { WIDTH, HEIGHT, FOV, PIXELS_PER_DEGREE, STORAGE_KEY, FIELD_JOBS, projectHorizontal,
    angleDifference, shadowAt, skyPalette, assessCapture, readJournal, FieldJournal, openingScene, mountFieldwork,
    HARBOUR_SHOTS, HarbourRoll, FERRY_SHOTS, FerryRoll, FERRY_DECK_Y, FERRY_SPEED_MPS };
  if (common) module.exports = api;
  else (root.OrbitAtlas ||= {}).fieldwork = api;
})(globalThis);
