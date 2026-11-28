(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.FoundryDistrictPanel = api;
})(globalThis, function (root) {
  "use strict";
  const MAX_LABELS = 12, MAX_CANDIDATES = 44;
  const finitePoint = p => Array.isArray(p) && p.length >= 3 && p.slice(0, 3).every(Number.isFinite);
  const formatTime = hour => {
    if (!Number.isFinite(hour)) return "--:--";
    const minutes = ((Math.round(hour * 60) % 1440) + 1440) % 1440;
    return String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0");
  };
  // Projection uses CSS-pixel viewport dimensions, never the HiDPI backing size.
  function projectPoint(matrix, point, width, height) {
    if (!matrix || matrix.length !== 16 || !finitePoint(point) || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;
    const [x, y, z] = point;
    const w = matrix[3] * x + matrix[7] * y + matrix[11] * z + matrix[15];
    if (!Number.isFinite(w) || w <= 1e-8) return null;
    const nx = (matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12]) / w;
    const ny = (matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13]) / w;
    const depth = (matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14]) / w;
    if (![nx, ny, depth].every(Number.isFinite) || Math.abs(nx) > 1 || Math.abs(ny) > 1 || Math.abs(depth) > 1) return null;
    return {x: (nx + 1) * width / 2, y: (1 - ny) * height / 2, depth};
  }
  const overlaps = (a, b) => a.left < b.right + 7 && a.right + 7 > b.left && a.top < b.bottom + 6 && a.bottom + 6 > b.top;
  function visibleLabels(candidates, matrix, width, height, blocked = []) {
    const top = width < 500 ? 143 : 150, bottom = height - (width < 500 ? 92 : 106);
    const occupied = blocked.slice(), visible = [];
    const sorted = candidates.slice(0, MAX_CANDIDATES).sort((a, b) => (a.priority || 0) - (b.priority || 0));
    for (const item of sorted) {
      if (visible.length >= MAX_LABELS) break;
      const projected = projectPoint(matrix, item.p, width, height);
      if (!projected) continue;
      const labelWidth = item.width || 130, labelHeight = item.height || 42;
      const box = {left: projected.x - labelWidth / 2, right: projected.x + labelWidth / 2,
        top: projected.y - labelHeight, bottom: projected.y};
      if (box.left < 10 || box.right > width - 10 || box.top < top || box.bottom > bottom || occupied.some(other => overlaps(box, other))) continue;
      occupied.push(box);
      visible.push({item, x: projected.x, y: projected.y, box});
    }
    return visible;
  }

  function footprints(ctx, buildings, project) {
    for (const building of buildings) {
      ctx.beginPath();
      for (const ring of building.rings) {
        ring.forEach((point,i) => {
          const at=project(point);
          if (i) ctx.lineTo(...at); else ctx.moveTo(...at);
        });
      }
      ctx.fillStyle = building.topHeight-building.baseHeight > 30 ? "#396262" : "#2d5151";
      ctx.fill("evenodd");
    }
  }
  function mount(options) {
    const document = root.document;
    const panel = document.getElementById("district-panel"), overlay = document.getElementById("district-overlay"), credit = document.getElementById("district-credit");
    if (!panel || !overlay || !credit) return {refresh() {}, project() {}, reset() {}};
    const A = root.FoundryAtmosphere, D = root.FoundryDistrict;
    const routes = Array.isArray(D?.ROUTES) ? D.ROUTES : [];
    const noop = () => {};
    const element = (tag, className, text, id) => {
      const el = document.createElement(tag);
      if (className) el.className = className;
      if (text !== undefined) el.textContent = text;
      if (id) el.setAttribute("id", id);
      return el;
    };
    const write = (el, text) => { if (el.textContent !== String(text)) el.textContent = String(text); };
    const attr = (el, name, value) => { if (el.getAttribute(name) !== String(value)) el.setAttribute(name, String(value)); };
    const style = (el, name, value) => { if (el.style.getPropertyValue(name) !== value) el.style.setProperty(name, value); };
    const button = (label, id, callback, className = "district-button") => {
      const el = element("button", className, label, id);
      el.setAttribute("type", "button");
      el.addEventListener("click", callback || noop);
      return el;
    };
    panel.textContent = ""; overlay.textContent = ""; credit.textContent = "";
    panel.classList.add("district-panel"); overlay.classList.add("district-overlay"); credit.classList.add("district-credit");
    overlay.setAttribute("aria-hidden", "true");

    const heading = element("header", "district-heading");
    const headingText = element("div");
    headingText.append(element("span", "district-kicker", "SHAM SHUI PO · KOWLOON"), element("h2", "", "深水埗郵路"));
    const leaveWorkshop = () => { options.leave(); refresh(true); };
    const headingActions = element("div", "district-heading-actions");
    const headingLeave = button("返回工房", "district-heading-leave", leaveWorkshop, "district-button district-heading-leave");
    headingActions.append(headingLeave);
    heading.append(headingText, headingActions);
    const intro = element("p", "district-intro", "揀郵路，按 J 出閘集印。想自由試跑，可以用「出閘行街」。", "district-intro");
    const collectionLink = button("", "district-collection", () => options.enter(D.COLLECTION.id), "district-collection-link");
    collectionLink.append(element("strong","","夜更收件 →"), element("small","","LAST COLLECTION"));
    const list = element("div", "district-route-list", undefined, "district-route-list");
    list.setAttribute("role", "group"); list.setAttribute("aria-label", "實景彈珠路線");
    const routeButtons = routes.map((route, index) => {
      const b = button("", undefined, () => {
        if (options.online() && options.enter(route.id)) refresh(true);
      }, "district-route");
      b.dataset.districtRoute = route.id;
      const text = element("span", "district-route-copy");
      text.append(element("strong", "", route.name), element("small", "", (index ? "進階" : "普通")+" · 印區 ±"+route.windowMetres+" m · "+route.streets.join(" → ")));
      b.append(element("span", "district-route-number", String(index + 1).padStart(2, "0")), text, element("span", "district-route-arrow", "↗"));
      list.append(b);
      return b;
    });
    const info = element("section", "district-route-info");
    const distance = element("strong", "", "", "district-distance"), suggested = element("span", "", "", "district-suggested-speed");
    const infoLine = element("div", "district-info-line"); infoLine.append(distance, suggested);
    const streets = element("p", "district-streets", "", "district-streets");
    const live = element("p", "district-run-state", "準備出閘", "district-run-state"); live.setAttribute("role", "status");
    const actions = element("div", "district-play-actions");
    const launch = button("出閘行街", "district-launch", options.drop, "district-button district-primary");
    const retry = button("重新試跑", "district-retry", options.retry);
    const follow = button("跟住粒珠", "district-follow", options.follow);
    actions.append(launch, retry, follow); info.append(infoLine, streets, live, actions);

    const mapBox = element("section", "district-map-box");
    const map = element("canvas", "district-minimap", undefined, "district-minimap");
    map.width = 520; map.height = 300;
    map.setAttribute("aria-label", "北向上的街道小地圖；橙線係彈珠路線，數字係四個印站，橙點係目前彈珠位置");
    const mapCaption = element("div", "district-map-caption");
    const mapScale = element("span", "", "", "district-map-scale");
    const mapKey=element("span", "", "北向上 · ①–④ 集印站");
    mapCaption.append(mapKey, mapScale);
    const views = element("div", "district-view-actions");
    const overview = button("街區全景", "district-overview", () => options.overview(false));
    const north = button("正北鳥瞰 ↑", "district-north", () => options.overview(true));
    views.append(overview, north); mapBox.append(map, mapCaption, views);

    const atmosphere = element("section", "district-atmosphere");
    const atmosphereHead = element("div", "district-section-heading");
    atmosphereHead.append(element("h3", "", "同一條街，另一個時刻"), element("span", "district-small-tag", "離線場景"));
    const weather = element("div", "district-weather", undefined, "district-weather");
    weather.setAttribute("role", "group"); weather.setAttribute("aria-label", "天氣與日照場景預設");
    const shortLabels = {"nov-afternoon": "秋日下午", "nov-dusk": "日落前", "july-rain": "七月雨景", night: "夜色"};
    const weatherButtons = A.PRESETS.map(preset => {
      const b = button(shortLabels[preset.id] || preset.label, undefined, () => {
        if (options.online()) { options.atmosphere(preset.id); refresh(true); }
      }, "district-weather-button");
      b.dataset.districtWeather = preset.id;
      b.title = preset.label;
      weather.append(b);
      return b;
    });
    const clockRow = element("div", "district-clock-row");
    const clockLabel = element("label", "", "香港時間"); clockLabel.setAttribute("for", "district-clock");
    const clockValue = element("output", "", "", "district-clock-value"); clockValue.setAttribute("for", "district-clock");
    clockRow.append(clockLabel, clockValue);
    const clock = element("input", "district-clock", undefined, "district-clock");
    for (const [key, value] of Object.entries({type: "range", min: "6", max: "22", step: "0.1", "aria-label": "香港場景時間，早上六點到晚上十點"})) clock.setAttribute(key, value);
    clock.addEventListener("input", () => {
      const hour = Number(clock.value), env = options.environment();
      if (options.online() && env && Number.isFinite(hour) && hour >= 6 && hour <= 22) {
        options.atmosphere(env.id, hour); refresh();
      }
    });
    const clockEnds = element("div", "district-clock-ends"); clockEnds.append(element("span", "", "06:00"), element("span", "", "HKT · UTC+8"), element("span", "", "22:00"));
    const solar = element("p", "district-solar", "", "district-solar");
    solar.title = "方位角由正北順時針量度；夜間月色補光屬遊戲設計。";
    const climateHeading = element("p", "district-climate-heading", "", "district-climate-heading");
    const climate = element("div", "district-climate", undefined, "district-climate");
    function metric(label, id) {
      const item = element("div"), value = element("strong", "", "—", id);
      item.append(value, element("span", "", label)); climate.append(item); return value;
    }
    const temperature = metric("平均氣溫", "district-climate-temperature");
    const humidity = metric("平均濕度", "district-climate-humidity");
    const rain = metric("平均每月雨量", "district-climate-rain");
    atmosphere.append(atmosphereHead, weather, clockRow, clock, clockEnds, solar, climateHeading, climate,
      element("p", "district-data-note", "氣候平均只供季節參考；雨景同濕地係預設效果，唔係即時天氣。"));

    const sources = element("details", "district-sources");
    const sourceCounts = element("p", "", "", "district-source-counts");
    const geometryNote = element("p", "", "", "district-geometry-note");
    sources.append(element("summary", "", "資料來源同製作範圍"), sourceCounts,
      element("p", "", "街道及建築底圖來自香港特別行政區政府地政總署 CSDI 資料；彈珠路軌係架空遊戲裝置，材質同天氣效果屬設計。"),
      geometryNote,
      element("p", "", "地標圖釘只標約略地點，唔代表實際入口。街牌採香港白底黑字、中英雙語嘅排列。"));
    const links = element("div", "district-source-links");
    for (const [name, href] of [["街網及樓宇資料", "docs/GEODATA-SOURCES.md"], ["氣候、日照及街牌來源", "docs/ATMOSPHERE-SOURCES.md"]]) {
      const a = element("a", "", name); a.setAttribute("href", href); a.setAttribute("target", "_blank"); a.setAttribute("rel", "noopener noreferrer"); links.append(a);
    }
    sources.append(links);
    const leave = button("返回原本工房", "district-leave", leaveWorkshop, "district-button district-leave");
    panel.append(heading, intro, collectionLink, list, info, mapBox, atmosphere, sources, leave);
    credit.append(element("span","","街網及樓宇 © 香港特別行政區政府地政總署 · CSDI"),
      element("span","","鳴謝 (c) OpenStreetMap contributors"));
    credit.title = "官方街道及建築底圖；彈珠裝置、材質及天氣效果屬遊戲設計。地標位置不代表實際入口。";

    const cache = document.createElement("canvas"); cache.width = map.width; cache.height = map.height;
    let mapScene = null, mapCourse = null, mapTransform = null, lastDot = "";
    let labelScene = null, candidates = [], lastMatrix = null, lastWidth = 0, lastHeight = 0, lastBlocked = "";
    let lastRouteId = null, active = false;
    const pointXZ = p => Array.isArray(p) && p.length >= 2 ? [p[0], p.length >= 3 ? p[2] : p[1]] : null;
    function cacheMap(scene, route) {
      const ctx = cache.getContext("2d");
      if (!ctx || !scene?.bounds?.min || !scene?.bounds?.max) return;
      const lo = scene.bounds.min, hi = scene.bounds.max, padding = 28;
      const spanX = Math.max(1, hi[0] - lo[0]), spanZ = Math.max(1, hi[2] - lo[2]);
      const scale = Math.min((map.width - 2 * padding) / spanX, (map.height - 2 * padding) / spanZ);
      const ox = (map.width - spanX * scale) / 2, oz = (map.height - spanZ * scale) / 2;
      mapTransform = p => { const at = pointXZ(p); return at && [ox + (at[0] - lo[0]) * scale, oz + (at[1] - lo[2]) * scale]; };
      ctx.clearRect(0, 0, map.width, map.height); ctx.fillStyle = "#17313e"; ctx.fillRect(0, 0, map.width, map.height);
      const line = (points, color, weight) => {
        if (!Array.isArray(points) || points.length < 2) return;
        ctx.beginPath();
        let begun = false;
        for (const point of points.slice(0, 4000)) {
          const at = mapTransform(point.p || point);
          if (!at || !at.every(Number.isFinite)) continue;
          if (!begun) { ctx.moveTo(...at); begun = true; } else ctx.lineTo(...at);
        }
        ctx.strokeStyle = color; ctx.lineWidth = weight; ctx.stroke();
      };
      footprints(ctx,scene.buildings || [],mapTransform);
      for (const road of (scene.roads || []).slice(0, 1600)) line(road.points, "#758a8b", Math.max(1.5, Math.min(4, (road.width || 1) * scale * 0.35)));
      const course = route?.course;
      const collection=Boolean(route?.collection);
      if (course?.path) line(course.path,collection ? "#7de3c0" : "#ffb575",4);
      for (const [frame, color] of [[course?.launch, "#f8efd7"], [course?.finish, "#df6f51"]]) {
        const at = frame?.p && mapTransform(frame.p);
        if (at) { ctx.beginPath(); ctx.arc(...at, 5, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); }
      }
      ctx.font="bold 12px sans-serif"; ctx.textAlign="center";
      for (const stop of route?.checkpoints || []) {
        const [x,y]=mapTransform(stop.frame.p);
        if (stop.anchor) {
          const [ax,ay]=mapTransform(stop.anchor);
          ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(ax,ay); ctx.strokeStyle="#ffcd86"; ctx.lineWidth=1.5; ctx.stroke();
          ctx.fillStyle="#ffcd86"; ctx.fillRect(ax-2.5,ay-2.5,5,5);
        }
        ctx.beginPath(); ctx.arc(x,y,8.5,0,Math.PI*2); ctx.fillStyle=collection ? "#ffcd86" : "#c7efce"; ctx.fill();
        ctx.fillStyle="#173c39"; ctx.fillText(String(stop.index+1),x,y+4);
      }
      ctx.textAlign="left";
      ctx.fillStyle = "#f8f1df"; ctx.font = "bold 15px sans-serif"; ctx.fillText("N ↑", 15, 22);
      const metresPerUnit = Number.isFinite(scene.metresPerUnit) && scene.metresPerUnit > 0 ? scene.metresPerUnit : 1;
      let metres = 10;
      for (const value of [10, 20, 50, 100, 200, 500]) if (value / metresPerUnit * scale <= map.width * 0.23) metres = value;
      const bar = metres / metresPerUnit * scale;
      ctx.fillRect(16, map.height - 19, bar, 2); ctx.fillRect(16, map.height - 22, 2, 7); ctx.fillRect(16 + bar - 2, map.height - 22, 2, 7);
      ctx.font = "11px sans-serif"; ctx.fillText(metres + " m", 16, map.height - 28);
      write(mapScale, "1 單位 = " + metresPerUnit + " 米");
      write(mapKey, collection ? "北向上 · ①–④ 收件站 · ▪ 地點" : "北向上 · ①–④ 集印站");
      attr(map,"aria-label",collection ? "北向上的收件路線圖。綠線係彈珠路軌，數字係收件站，方點係地點參考位置。" :
        "北向上的街道小地圖。橙線係彈珠路線，數字係四個印站，橙點係目前彈珠位置。");
      mapScene = scene; mapCourse = course; lastDot = "";
      paintMap(null);
    }
    function paintMap(ball) {
      const ctx = map.getContext("2d");
      if (!ctx || !mapTransform) return;
      const position = ball?.p || (Array.isArray(ball) ? ball : null), at = position && mapTransform(position);
      const run=options.collection?.();
      const dot = (at && at.every(Number.isFinite) ? at.map(n => Math.round(n)).join(",") : "none") +
        "/" + (options.reviewing() ? "replay" : run?.marks.length ?? "-");
      if (dot === lastDot) return;
      lastDot = dot;
      ctx.clearRect(0, 0, map.width, map.height); ctx.drawImage(cache, 0, 0);
      if (run && !options.reviewing()) {
        ctx.font="bold 13px sans-serif"; ctx.textAlign="center";
        for (const mark of run.marks) {
          const [x,y]=mapTransform(mark.gate.frame.p);
          ctx.beginPath(); ctx.arc(x,y,8.5,0,Math.PI*2); ctx.fillStyle=mark.collected ? "#b4f4cb" : "#efb499"; ctx.fill();
          ctx.fillStyle="#173c39"; ctx.fillText(mark.collected ? "✓" : "×",x,y+4);
        }
        ctx.textAlign="left";
      }
      if (at && at.every(Number.isFinite) && at[0] >= 0 && at[0] <= map.width && at[1] >= 0 && at[1] <= map.height) {
        ctx.beginPath(); ctx.arc(...at, 6, 0, Math.PI * 2); ctx.fillStyle = "#fff8df"; ctx.fill();
        ctx.beginPath(); ctx.arc(...at, 3.8, 0, Math.PI * 2); ctx.fillStyle = "#e26e43"; ctx.fill();
      }
    }
    function labelsFor(scene) {
      overlay.textContent = ""; candidates = []; labelScene = scene; lastMatrix = null;
      const seen = new Set();
      const add = (source, landmark) => {
        if (candidates.length >= MAX_CANDIDATES || !finitePoint(source.p)) return;
        const english = String(source.name || ""), chinese = String(source.zh || source.name || "");
        const key = (landmark ? "landmark:" : "street:") + chinese;
        if (!chinese || seen.has(key)) return;
        seen.add(key);
        const label = element("div", "district-map-label" + (landmark ? " district-landmark-label" : ""));
        const width = Math.max(108, Math.min(174, Math.max(english.length * 5.3, chinese.length * 12) + 22));
        style(label, "width", width + "px");
        label.append(element("span", "district-label-en", english), element("strong", "district-label-zh", chinese));
        if (landmark) label.append(element("small", "district-label-note", "地標 · 約略位置"));
        label.hidden = true; overlay.append(label);
        candidates.push({el: label, p: [source.p[0], source.p[1] + (landmark ? 1.4 : 0.65), source.p[2]], zh: chinese,
          landmark, width, height: landmark ? 55 : 42, priority: landmark ? 1 : 2});
      };
      for (const landmark of (scene?.landmarks || []).slice(0, 8)) add(landmark, true);
      for (const label of scene?.labelPoints || []) add(label, false);
    }
    let detailsScene, detailsRoute, detailsEnvironment, detailsOnline;
    function refresh(force = false) {
      active = Boolean(options.active());
      panel.hidden = overlay.hidden = credit.hidden = !active;
      if (!active) return;
      const online = Boolean(options.online()), scene = options.scene(), route = options.route(), env = options.environment();
      const world = options.world(), run = world?.timing?.latest?.run;
      const reviewing = Boolean(options.reviewing());
      let state = "準備出閘 · 可以先揀全景睇清條街";
      if (!online) state = "畫面暫停，等 3D 恢復";
      else if (reviewing) state = "重播中 · 現場已暫停";
      else if (run?.state === "rolling") state = (world.paused ? "已暫停" : "滾動中") + " · " + run.time.toFixed(1) + " s";
      else if (run?.state === "finished") state = "到站！ " + run.time.toFixed(3) + " s";
      else if (run?.state === "stalled") state = "粒珠停低咗，試加少少力度";
      else if (run) state = "未到終點，調整力度再試一次";
      attr(live, "aria-live", run?.state === "rolling" ? "off" : "polite");
      write(live, state);
      const posting=options.posting?.();
      collectionLink.disabled=!online;
      launch.disabled = !online || reviewing || posting; retry.disabled = follow.disabled = overview.disabled = north.disabled = leave.disabled = !online;
      write(launch, posting ? "集印途中" : run?.state === "rolling" ? "再加一粒" : "出閘行街");
      if (!force && scene===detailsScene && route===detailsRoute && env===detailsEnvironment && online===detailsOnline) return;
      const changedRoute = route?.id !== lastRouteId;
      lastRouteId = route?.id;
      detailsScene=scene; detailsRoute=route; detailsEnvironment=env; detailsOnline=online;
      for (const b of routeButtons) { b.disabled = !online; attr(b, "aria-pressed", b.dataset.districtRoute === route?.id); }
      if (route) {
        const rawDistance = Number.isFinite(route.distanceMetres) ? "街道原線 " + Math.round(route.distanceMetres) + " m" : "沿街道線位跑一轉";
        write(distance, rawDistance + (Number.isFinite(route.playableMetres) ? " / 圓角賽道 " + Math.round(route.playableMetres) + " m" : ""));
        write(suggested, Number.isFinite(route.speed) ? "建議 " + route.speed + " 模型單位/s 出閘" : "調整力度再試跑");
        write(streets, (route.streets || []).join(" → "));
      }
      clock.disabled = !online;
      if (env) {
        overlay.classList.toggle("district-rainy", env.rain > 0);
        style(overlay, "--district-rain", String(Math.max(0, Math.min(1, env.rain || 0))));
        for (const b of weatherButtons) { b.disabled = !online; attr(b, "aria-pressed", b.dataset.districtWeather === env.id); }
        if (Number(clock.value) !== env.hour) clock.value = String(env.hour);
        const date = env.year + "-" + String(env.month).padStart(2, "0") + "-" + String(env.day).padStart(2, "0");
        write(clockValue, date + " · " + formatTime(env.hour));
        attr(clock, "aria-valuetext", formatTime(env.hour) + " 香港時間");
        style(clock, "--fill", ((env.hour - 6) / 16 * 100).toFixed(2) + "%");
        const sun = env.sun;
        if (sun) write(solar, "太陽高度 " + sun.altitude.toFixed(1) + "° · 方位 " + sun.azimuth.toFixed(0) + "°" + (env.lightSource === "night-fill" ? " · 月色補光（示意）" : ""));
        const c = env.climate;
        if (c) {
          write(climateHeading, c.period + " · " + c.month + " 月氣候平均");
          write(temperature, c.meanC.toFixed(1) + "°C"); write(humidity, c.rhPercent + "%"); write(rain, c.monthlyRainMm.toFixed(1) + " mm");
        }
      }
      if (scene && (mapScene !== scene || mapCourse !== route?.course)) cacheMap(scene, route);
      if (scene && labelScene !== scene) labelsFor(scene);
      if (changedRoute || force) {
        const routeStreets = new Set(route?.streets || []);
        for (const candidate of candidates) candidate.priority = !candidate.landmark && routeStreets.has(candidate.zh) ? 0 : candidate.landmark ? 1 : 2;
        lastMatrix = null;
      }
      const counts = scene?.sourceCounts;
      write(sourceCounts, counts ? "本區離線資料：街道路段 " + (counts.roads || 0) + " · 建築物部分／輪廓 " + (counts.buildings || 0) : "本區採用已整理嘅官方空間數據。");
      write(geometryNote, "地面用香港主水平基準 HKPD +" + (Number.isFinite(scene?.groundDatum) ? scene.groundDatum : 4) +
        " m 平面表示，唔係實測地形；建築物按資料可用嘅底高／頂高分段重建，保留基座同塔樓嘅高度關係。");
    }
    function project(view, width, height, ball) {
      if (!active || !options.active()) return;
      paintMap(ball);
      if (options.posting?.() && !options.reviewing()) return;
      const matrix = view?.vp;
      if (!matrix || matrix.length !== 16) return;
      const blocked = [];
      const feedback = document.getElementById("run-feedback");
      if (feedback && !feedback.hidden && !document.body.classList.contains("district-mode")) {
        const origin = overlay.getBoundingClientRect(), rect = feedback.getBoundingClientRect();
        blocked.push({left: rect.left - origin.left, right: rect.left - origin.left + rect.width,
          top: rect.top - origin.top, bottom: rect.top - origin.top + rect.height});
      }
      const blockedKey = blocked.length ? [blocked[0].left, blocked[0].right, blocked[0].top, blocked[0].bottom].join(",") : "";
      if (lastMatrix && lastWidth === width && lastHeight === height && blockedKey === lastBlocked && Array.from(matrix).every((value, i) => value === lastMatrix[i])) return;
      lastMatrix = Array.from(matrix); lastWidth = width; lastHeight = height; lastBlocked = blockedKey;
      const visible = visibleLabels(candidates, matrix, width, height, blocked), displayed = new Set(visible.map(item => item.item));
      for (const candidate of candidates) candidate.el.hidden = !displayed.has(candidate);
      for (const entry of visible) { style(entry.item.el, "left", entry.x.toFixed(1) + "px"); style(entry.item.el, "top", entry.y.toFixed(1) + "px"); }
    }
    function reset() { lastMatrix = null; lastDot = ""; refresh(true); }
    refresh(true);
    return {refresh, project, reset};
  }
  return {mount, footprints, projectPoint, visibleLabels, formatTime, MAX_LABELS};
});
