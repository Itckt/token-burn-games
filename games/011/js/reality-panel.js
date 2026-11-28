(function (root) {
  "use strict";
  const common = typeof module === "object" && module.exports;
  const geo = common ? require("./geography.js") : root.Isobar.geography;
  const history = common ? require("./history.js") : root.Isobar.historyCase;
  const map = common ? require("./reality-map.js") : root.Isobar.realityMap;
  const STATIONS = new Set(Object.keys(history.STATION_NAMES));
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

  function mount({ doc, win, get, all, listen, canOpen = () => true, onEnter = () => {}, onLeave = () => {}, onExpand = () => {} }) {
    const canvas = get("reality-canvas"), scene = get("reality-scene"), panel = get("reality-panel");
    const ctx = canvas.getContext("2d");
    let enabled = false, minute = 780, selectedId = "hko", view = null, mission = null;
    let pixelRatio = 1, pointerMoved = false, previousFocus = null, pinchDistance = 0, drawFrame = null;
    const pointers = new Map();
    const text = (id, value) => { const node = get(id); if (node && node.textContent !== String(value)) node.textContent = String(value); };
    const getPlace = id => (geo.PLACES || []).find(p => p.id === id) || null;

    function draw() {
      if (drawFrame !== null) win.cancelAnimationFrame(drawFrame);
      drawFrame = null;
      if (!enabled || !view || !ctx) return;
      const result = map.draw(ctx, view, { minute, selectedId, pixelRatio });
      text("reality-map-title", result.title);
      text("reality-scale", result.scale.label + " · 正北向上");
      const subtitles = { city: "真實道路中線 · 地標符號放大", local: "真實測站位置 · 點選讀歷史紀錄", region: "六小時最佳路徑 · 虛線為資料點連線" };
      text("reality-map-subtitle", subtitles[view.kind]);
      canvas.setAttribute("aria-label", result.title + "地圖。方向鍵平移，加減鍵縮放；亦可用下方測站按鈕選地點。" +
        "目前選擇" + (getPlace(selectedId)?.name || "未選地點") + "，" + history.formatHKT(minute));
    }

    function requestDraw() {
      if (!enabled || doc.hidden || drawFrame !== null) return;
      // High-rate pointer/wheel events update the view immediately, but paint
      // only the latest view once per display frame instead of queueing work.
      drawFrame = win.requestAnimationFrame(() => { drawFrame = null; draw(); });
    }

    function resize() {
      if (!enabled) return;
      const bounds = get("stage").getBoundingClientRect();
      const width = Math.max(1, bounds.width), height = Math.max(1, bounds.height);
      pixelRatio = Math.min(win.devicePixelRatio || 1, 2, Math.sqrt(1800000 / (width * height)));
      canvas.width = Math.max(1, Math.round(width * pixelRatio));
      canvas.height = Math.max(1, Math.round(height * pixelRatio));
      if (view) map.resize(view, width, height); else view = map.fit("city", width, height);
      draw();
    }

    function syncButtons() {
      for (const kind of ["city", "local", "region"]) get("reality-" + kind).setAttribute("aria-pressed", String(view?.kind === kind));
      for (const button of all("[data-real-site]")) {
        const id = button.dataset.realSite || button.dataset["real-site"];
        button.setAttribute("aria-pressed", String(id === selectedId));
      }
      get("reality-open").setAttribute("aria-pressed", String(enabled));
      get("reality-close").setAttribute("aria-pressed", String(!enabled));
      get("reality-open").disabled = !enabled && !canOpen();
      get("welcome-reality").disabled = !enabled && !canOpen();
    }

    function renderMission() {
      const task = history.currentTask(mission), complete = mission?.status === "complete", feedback = mission?.status === "feedback";
      text("reality-mission-title", task ? task.title : complete ? "山竹歷史觀測員" : "接一單歷史觀測任務");
      text("reality-mission-goal", task ? task.goal : complete ? "三項真實紀錄核對完成。你已分清測站氣壓、陣風同總水位。" :
        "三關搵測站、對時間。可以慢慢睇卡，試錯唔扣分。每關 100 分。" );
      text("reality-feedback", mission?.feedback || (task ? task.hint + "（時間容許前後 5 分鐘）" : "先揀地點，再拖歷史時間軸。"));
      text("reality-score", mission ? mission.score + " / 300 · 已核對 " + mission.results.length + " / 3" : "唔限時 · 0 / 3");
      get("reality-submit").hidden = !task || feedback;
      get("reality-submit").disabled = !enabled || !task || feedback;
      get("reality-next").hidden = !feedback;
      text("reality-next", mission?.round === 2 ? "睇結果 →" : "下一項觀測 →");
      get("reality-mission-start").hidden = Boolean(task);
      text("reality-mission-start", complete ? "再查一次" : "開始歷史任務");
    }

    function render() {
      syncButtons();
      if (!enabled) return;
      const p = getPlace(selectedId), storm = history.at(minute), signal = history.signalAt(minute);
      const records = history.recordsForStation(selectedId);
      text("reality-time-label", history.formatHKT(minute));
      get("reality-time").value = String(minute);
      get("reality-time").style.setProperty("--fill", (minute / history.REPLAY_END * 100) + "%");
      get("reality-time").setAttribute("aria-valuetext", history.formatHKT(minute) + "，歷史" + signal.label);
      text("reality-date", minute === 1440 ? "2018 年 9 月 17 日 · 香港時間 UTC+8" : "2018 年 9 月 16 日 · 香港時間 UTC+8");
      get("reality-date").setAttribute("datetime", minute === 1440 ? "2018-09-17" : "2018-09-16");
      text("reality-signal", "歷史警告：" + signal.label + " · 自 " + history.formatHKT(signal.minute));
      const sourceTime = storm.interpolated ? "線性內插（" + history.formatHKT(storm.fromMinute, false) + " → " + history.formatHKT(storm.toMinute, false) + "）" : "天文台六小時最佳路徑資料點";
      text("reality-track", sourceTime + "\n中心 " + storm.lat.toFixed(2) + "° N, " + storm.lon.toFixed(2) + "° E · 中心氣壓 " +
        storm.centralPressureHpa.toFixed(0) + " hPa · 近中心最高持續風 " + storm.maxWindKmh.toFixed(0) + " km/h（10 分鐘平均）");
      text("reality-weather", "日出 06:10 · 日落 18:26 HKT · " + (map.daylight(minute) > .5 ? "日間" : "夜間／晨昏") + "配色\n日出日落係天文預算；風雨、海色同光影係原創示意。" );
      const event = history.EVENTS.find(e => e.minute === minute);
      const closest = event?.id === "closest" ? "官方報告：大約 13:00 喺天文台西南偏南約 100 km。稀疏路徑內插距離會有差異。\n" : event ? event.title + "\n" : "";
      text("reality-legend", closest + history.TRACK_NOTE + " 100 km 圓圈只係距離輔助，唔係風圈邊界。" );
      text("reality-place", p ? p.name : "選擇一個地點");
      text("reality-coordinates", p ? p.lat.toFixed(5) + "° N · " + p.lon.toFixed(5) + "° E" : "—");
      text("reality-detail", p ? (p.en || "") + "\n" + (p.note || "資料點位置供地理觀察；地標圖示並非建築測量圖。") +
        (p.sourceLabel ? "\n位置來源：" + p.sourceLabel : "") : "用地圖標記或者測站按鈕選擇位置。" );
      text("reality-observation", records.length ? records.map(record => record.hkt + " · " + record.label + " " + history.formatObservation(record) +
        "\n" + record.aggregationLabel + (record.datumLabel ? " · " + record.datumLabel : "") + "\n" + record.note).join("\n\n") + "\n\n" + history.ARCHIVE_NOTE :
        "呢個地標冇收錄山竹測站觀測值。請揀香港天文台、橫瀾島、鰂魚涌或者大埔滘核對實測。" );
      get("reality-jump").hidden = !records.length;
      get("reality-jump").disabled = !enabled || !records.length;
      if (records.length) text("reality-jump", "跳到 " + history.formatHKT(records[0].minute, false) + " 記錄時刻");
      for (const button of all("[data-history-minute]")) {
        const value = Number(button.dataset.historyMinute || button.dataset["history-minute"]);
        button.setAttribute("aria-pressed", String(value === minute));
      }
      renderMission(); draw();
    }

    function setTime(value) {
      const n = Number(value);
      if (!Number.isFinite(n)) return false;
      minute = Math.round(clamp(n, history.REPLAY_START, history.REPLAY_END));
      render(); return true;
    }

    function chooseView(kind) {
      if (!map.TITLES[kind]) return false;
      const rect = get("stage").getBoundingClientRect();
      view = map.fit(kind, rect.width, rect.height);
      render(); return true;
    }

    function selectPlace(id) {
      const place = getPlace(id);
      if (!place) return false;
      selectedId = id;
      if (view) {
        const p = map.toScreen(view, place);
        const hiddenAtScale = !map.places(view.kind).some(item => item.id === id);
        if (hiddenAtScale || p.x < 35 || p.y < 85 || p.x > view.width - 35 || p.y > view.height - 70) {
          if (STATIONS.has(id)) chooseView(id === "hko" ? "city" : "local"); else chooseView("city");
        }
      }
      render(); return true;
    }

    function cancelPointers() {
      for (const id of pointers.keys()) {
        try { if (canvas.hasPointerCapture?.(id)) canvas.releasePointerCapture(id); } catch { /* Lost capture is already cancelled. */ }
      }
      pointers.clear(); pinchDistance = 0; pointerMoved = false;
      if (drawFrame !== null) win.cancelAnimationFrame(drawFrame);
      drawFrame = null;
    }

    function open() {
      if (enabled) return true;
      if (!canOpen()) { text("reality-mode-note", "先完成或者退出目前嘅觀測任務，再進入香港檔案。"); return false; }
      previousFocus = doc.activeElement === doc.body ? get("reality-open") : doc.activeElement;
      enabled = true; doc.body.dataset.scene = "reality"; get("viewport").dataset.reality = "true";
      scene.hidden = false; panel.hidden = false;
      onEnter(); resize(); render();
      text("reality-mode-note", "真實地理 + 2018 歷史觀測 · 原有教學風場已暫停");
      canvas.focus({ preventScroll: true }); return true;
    }

    function close() {
      if (!enabled) return false;
      cancelPointers(); enabled = false;
      doc.body.dataset.scene = "lab"; get("viewport").dataset.reality = "false";
      scene.hidden = true; panel.hidden = true;
      onLeave(); syncButtons();
      text("reality-mode-note", "原有 3D 教學風場 · 可以隨時開香港實景檔案");
      (previousFocus || get("reality-open")).focus({ preventScroll: true }); return true;
    }

    function zoom(factor) { if (view) { map.zoom(view, factor); draw(); } }
    listen(get("reality-open"), "click", open);
    listen(get("reality-close"), "click", close);
    listen(get("welcome-reality"), "click", () => {
      if (!canOpen()) return;
      get("welcome-dialog").close(); open();
    });
    listen(get("reality-time"), "input", () => setTime(get("reality-time").value));
    for (const kind of ["city", "local", "region"]) listen(get("reality-" + kind), "click", () => chooseView(kind));
    for (const button of all("[data-history-minute]")) listen(button, "click", () => setTime(button.dataset.historyMinute || button.dataset["history-minute"]));
    for (const button of all("[data-real-site]")) listen(button, "click", () => selectPlace(button.dataset.realSite || button.dataset["real-site"]));
    listen(get("reality-zoom-in"), "click", () => zoom(.75));
    listen(get("reality-zoom-out"), "click", () => zoom(1 / .75));
    listen(get("reality-reset"), "click", () => chooseView(view?.kind || "city"));
    listen(get("reality-fullscreen"), "click", onExpand);
    listen(get("reality-jump"), "click", () => { const record = history.recordsForStation(selectedId)[0]; if (record) setTime(record.minute); });
    listen(get("reality-mission-start"), "click", () => {
      if (!enabled && !open()) return;
      mission = history.createMission(); chooseView("local"); render();
      get("reality-mission-title").focus?.({ preventScroll: true });
    });
    listen(get("reality-submit"), "click", () => {
      if (!enabled) return;
      const answer = history.submitMission(mission, selectedId, minute); render();
      if (answer.advanceable) get("reality-next").focus({ preventScroll: true });
    });
    listen(get("reality-next"), "click", () => {
      if (!enabled || !history.nextMission(mission)) return;
      if (mission.status === "active") chooseView("local"); render();
      get(mission.status === "complete" ? "reality-mission-start" : "reality-mission-title").focus({ preventScroll: true });
    });

    function local(event) {
      const box = canvas.getBoundingClientRect();
      return { x: event.clientX - box.left, y: event.clientY - box.top };
    }
    listen(canvas, "pointerdown", event => {
      if (!enabled || event.button > 0) return;
      const p = local(event); pointers.set(event.pointerId, { ...p, sx: p.x, sy: p.y });
      if (pointers.size === 1) pointerMoved = false;
      else { pointerMoved = true; const a = [...pointers.values()]; pinchDistance = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); }
      canvas.setPointerCapture?.(event.pointerId); canvas.focus({ preventScroll: true }); event.preventDefault();
    });
    listen(canvas, "pointermove", event => {
      if (!enabled || !view || !pointers.has(event.pointerId)) return;
      const old = pointers.get(event.pointerId), p = local(event);
      pointers.set(event.pointerId, { ...p, sx: old.sx, sy: old.sy });
      if (pointers.size > 1) {
        const a = [...pointers.values()], d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
        if (d > 1 && pinchDistance > 1) map.zoom(view, pinchDistance / d, (a[0].x + a[1].x) / 2, (a[0].y + a[1].y) / 2);
        pinchDistance = d; pointerMoved = true; requestDraw();
      } else if (pointerMoved || Math.hypot(p.x - old.sx, p.y - old.sy) > 5) {
        map.pan(view, p.x - (pointerMoved ? old.x : old.sx), p.y - (pointerMoved ? old.y : old.sy));
        pointerMoved = true; requestDraw();
      }
      event.preventDefault();
    });
    listen(canvas, "pointerup", event => {
      if (!pointers.has(event.pointerId)) return;
      const p = local(event), tap = !pointerMoved && pointers.size === 1;
      try { if (canvas.hasPointerCapture?.(event.pointerId)) canvas.releasePointerCapture(event.pointerId); } catch { /* Browser may already have released it. */ }
      pointers.delete(event.pointerId);
      if (tap && view) { const place = map.pick(view, p.x, p.y); if (place) selectPlace(place.id); }
      if (!pointers.size) { pinchDistance = 0; pointerMoved = false; } else { pointerMoved = true; pinchDistance = 0; }
    });
    listen(canvas, "pointercancel", cancelPointers);
    listen(canvas, "lostpointercapture", event => {
      if (pointers.has(event.pointerId)) cancelPointers();
    });
    listen(win, "blur", cancelPointers);
    listen(doc, "visibilitychange", () => { if (doc.hidden) cancelPointers(); else if (enabled) draw(); });
    listen(win, "pagehide", cancelPointers);
    listen(win, "pageshow", () => { if (enabled) resize(); });
    listen(canvas, "wheel", event => {
      if (!enabled || !view || !event.deltaY) return;
      event.preventDefault();
      const p = local(event), multiplier = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? view.height : 1;
      map.zoom(view, Math.exp(clamp(event.deltaY * multiplier, -500, 500) * .0015), p.x, p.y); requestDraw();
    }, { passive: false });
    listen(canvas, "keydown", event => {
      if (!enabled || !view || event.altKey || event.ctrlKey || event.metaKey) return;
      const key = event.key.toLowerCase();
      if (key === "+" || key === "=") zoom(.8);
      else if (key === "-") zoom(1.25);
      else if (key === "r" || key === "home") chooseView(view.kind);
      else if (key.startsWith("arrow")) { map.pan(view, (Number(key === "arrowleft") - Number(key === "arrowright")) * 36,
        (Number(key === "arrowup") - Number(key === "arrowdown")) * 36); draw(); }
      else return;
      event.preventDefault();
    });
    syncButtons();
    return { open, close, render, resize, chooseView, selectPlace, setTime, cancelPointers,
      active: () => enabled, snapshot: () => ({ enabled, minute, selectedId, view: view && { ...view }, mission }) };
  }

  const api = { mount };
  if (common) module.exports = api;
  else (root.Isobar ||= {}).realityPanel = api;
})(globalThis);
