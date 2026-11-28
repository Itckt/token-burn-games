(function (root) {
  "use strict";
  const common = typeof module === "object" && module.exports;
  const math = common ? require("./math.js") : root.Isobar.math;
  const storm = common ? require("./storm.js") : root.Isobar.storm;
  const cycle = common ? require("./lifecycle.js") : root.Isobar.lifecycle;
  const renderer = common ? require("./renderer.js") : root.Isobar.renderer;
  const ui = common ? require("./ui.js") : root.Isobar.ui;
  const gestures = common ? require("./gestures.js") : root.Isobar.gestures;
  const instruments = common ? require("./instruments.js") : root.Isobar.instruments;
  const stationPanel = common ? require("./station-panel.js") : root.Isobar.stationPanel;
  const sectionPanel = common ? require("./section-panel.js") : root.Isobar.sectionPanel;
  const notebook = common ? require("./notebook.js") : root.Isobar.notebook;
  const notebookPanel = common ? require("./notebook-panel.js") : root.Isobar.notebookPanel;
  const playPanel = common ? require("./play-panel.js") : root.Isobar.playPanel;
  const realityPanel = common ? require("./reality-panel.js") : root.Isobar.realityPanel;
  const harbourPanel = common ? require("./harbour-panel.js") : root.Isobar.harbourPanel;
  const STAGE_NAMES = { Formation: "形成期", Deepening: "增強期", Peak: "最強期", Decay: "減弱期" };
  const LEVEL_NAMES = ["微弱", "漸起", "增強", "清勁", "強勁", "猛烈", "強烈", "非常強烈", "暴烈", "極強"];

  function mount(doc, win) {
    const get = id => doc.getElementById(id);
    const all = selector => Array.from(doc.querySelectorAll(selector));
    const canvas = get("storm-canvas"), stage = get("stage"), viewport = get("viewport");
    const viewportSlider = get("viewport-signal"), signalSliders = [get("signal"), viewportSlider];
    const dialog = get("help-dialog"), pause = get("pause"), expand = get("expand");
    const viewButtons = all("[data-view]"), speedButtons = all("[data-speed]"), icons = all("[data-icon]");
    const stageButtons = all("[data-stage]"), cycleSlider = get("cycle-time");
    const state = storm.makeState(), camera = math.makeCamera();
    if (win.matchMedia("(prefers-reduced-motion: reduce)").matches) state.playing = false;
    let history = ui.makeHistory(state.strength), cycleStage = null;
    const listeners = [];
    let graphics = null, raf = null, lastTimestamp = null, lastMetrics = -Infinity;
    let width = 1, height = 1, pixelRatio = 1, lastYaw = NaN, lastPitch = NaN;
    let suspended = false, destroyed = false, previousFocus = null, resizeObserver = null;
    let fullscreenPending = false;
    let play = null, reality = null, harbour = null, archivePlaying = false;

    function listen(target, type, handler, options) {
      target.addEventListener(type, handler, options);
      listeners.push(() => target.removeEventListener(type, handler, options));
    }

    const tools = instruments.mount({ doc, get, all, listen, state, schedule, resize,
      canInteract: () => (!play || !play.inputBlocked()) && (!reality || !reality.active()) });
    const station = stationPanel.mount({ get, listen, state, probe: tools });
    const section = sectionPanel.mount({ doc, get, all, listen, state, schedule, resize, openProbe: tools.openAt });
    notebookPanel.mount({ win, get, all, listen,
      capture: () => notebook.capture(state, tools.observationPoint(), Boolean(cycleStage)),
      inspect(pose, point) { loadPose(pose); tools.openAt(point); }
    });
    get("cycle-chapters").style.gridTemplateColumns = cycle.STAGES.map(s => (s.end - s.start) + "fr").join(" ");

    function schedule() {
      if (!destroyed && graphics && !doc.hidden && !suspended && !harbour?.inVoyage() && (!reality || !reality.active()) && raf === null) raf = win.requestAnimationFrame(frame);
    }

    function stopFrames() {
      if (raf !== null) win.cancelAnimationFrame(raf);
      raf = null;
      lastTimestamp = null;
    }

    function updateMetrics() {
      ui.record(history, state.strength, state.time, cycleStage ? cycle.readingsAt : undefined);
      const current = storm.readings(state.strength, state.time);
      for (const key of ["wind", "rain", "pressure"]) {
        get(key + "-value").textContent = current[key].toFixed(key === "rain" ? 1 : 0);
        const series = history.samples.map(sample => sample[key]);
        series[series.length - 1] = current[key];
        ui.sparkline(get(key + "-chart"), series, key === "wind" ? 4.0 : 1.35);
      }
      tools.readings(current);
      section.readings();
      if (cycleStage) syncCyclePosition();
    }

    function syncCyclePosition() {
      const time = cycleStage ? state.time : 0;
      const name = cycleStage ? STAGE_NAMES[cycleStage.name] || cycleStage.name : "手動控制";
      cycleSlider.value = time.toFixed(1);
      cycleSlider.setAttribute("aria-valuetext", time.toFixed(1) + " 秒，" + (STAGE_NAMES[(cycleStage || cycle.STAGES[0]).name] || name));
      get("cycle-stage").textContent = name;
      get("cycle-position").textContent = ui.clock(time) + " / " + ui.clock(cycle.DURATION);
      get("cycle-plot").dataset.active = String(Boolean(cycleStage));
      get("cycle-plot").style.setProperty("--cursor", (time / cycle.DURATION * 100) + "%");
      for (const button of stageButtons) {
        button.setAttribute("aria-current", cycle.STAGES[Number(button.dataset.stage)] === cycleStage ? "step" : "false");
      }
    }

    function applyPose(pose) {
      const signalChanged = state.signal !== pose.signal;
      cycleStage = pose.stage || null;
      state.time = pose.time;
      state.signal = pose.signal;
      state.strength = pose.strength;
      state.phase = pose.phase;
      state.rainTravel = pose.rainTravel;
      if (signalChanged) syncSignal();
    }

    function loadPose(pose, playing = false, force = false) {
      if (!pose || (play && play.locked() && !force)) return;
      station.finish("Finished before time change");
      applyPose(pose);
      state.playing = playing && Boolean(graphics);
      history = ui.makeHistory(state.strength, state.time, cycleStage ? cycle.readingsAt : undefined);
      lastTimestamp = null;
      if (!cycleStage) syncCyclePosition();
      syncPlayback(); updateMetrics(); syncClock(); schedule();
    }

    function seekCycle(seconds, play = false) { loadPose(cycle.at(seconds), play); }

    function leaveCycle() {
      if (play && play.locked()) return;
      cycleStage = null;
      if (doc.activeElement === get("cycle-exit")) get("cycle-play").focus({ preventScroll: true });
      syncCyclePosition();
      syncPlayback();
    }

    function syncClock() {
      const time = "T+ " + ui.clock(state.time);
      if (get("model-time").textContent !== time) get("model-time").textContent = time;
    }

    function stepStorm(dt) {
      if (!state.playing) return false;
      const until = state.time + dt * state.speed;
      if (!cycleStage) {
        station.advance(until, false);
        storm.advance(state, dt);
        return false;
      }
      const pose = cycle.at(until);
      station.advance(pose.time, true);
      applyPose(pose);
      if (pose.time < cycle.DURATION) return false;
      state.playing = false;
      station.finish("Life cycle finished");
      syncPlayback();
      return true;
    }

    function frame(timestamp) {
      raf = null;
      if (!graphics || doc.hidden || suspended || destroyed || harbour?.inVoyage()) return;
      const elapsed = lastTimestamp === null ? 0 : Math.max(0, (timestamp - lastTimestamp) / 1000);
      const dt = math.clamp(elapsed, 0, 0.08);
      lastTimestamp = timestamp;
      if (play) play.update(elapsed);
      const ended = stepStorm(dt);
      math.easeCamera(camera, dt);
      if ((win.devicePixelRatio || 1) !== pixelRatio) resize();
      const view = math.cameraFrame(camera, width / height);
      graphics.render(state, view);
      tools.project(view, width, height);
      if (lastYaw !== camera.yaw || lastPitch !== camera.pitch) {
        ui.compass(get("compass"), camera);
        lastYaw = camera.yaw; lastPitch = camera.pitch;
      }
      syncClock();
      if (ended || timestamp - lastMetrics >= 160) { updateMetrics(); lastMetrics = timestamp; }
      const moving = ["yaw", "pitch", "distance"].some(key => Math.abs(camera[key] - camera.target[key]) > 0.0001);
      if (state.playing || moving || (play && play.running())) schedule(); else lastTimestamp = null;
    }

    function resize() {
      const bounds = stage.getBoundingClientRect();
      width = Math.max(1, bounds.width); height = Math.max(1, bounds.height);
      pixelRatio = win.devicePixelRatio || 1;
      if (graphics) graphics.resize(width, height, pixelRatio);
      lastYaw = NaN;
      icons.forEach(ui.drawIcon);
      ui.cycleCurve(get("cycle-curve"));
      station.controls(); station.chart();
      updateMetrics();
      if (reality) reality.resize();
      schedule();
    }

    function buttonIcon(button, name, label, shortcut) {
      const icon = button.querySelector("[data-icon]");
      icon.dataset.icon = name;
      button.setAttribute("aria-label", label);
      button.title = label + " (" + shortcut + ")";
      ui.drawIcon(icon);
    }

    function syncPlayback() {
      station.controls(Boolean(graphics));
      const locked = play && play.locked(), running = locked ? play.running() : state.playing;
      const status = graphics ? (running ? "running" : "paused") : "offline";
      get("system-state").dataset.state = status;
      get("status-text").textContent = locked && graphics ? (running ? "追雨挑戰進行中" : "任務快照已定格") :
        { running: "模擬運行中", paused: "模擬已暫停", offline: "圖像暫時未能顯示" }[status];
      pause.disabled = !graphics || (locked && !play.hasTimer());
      const labelPause = locked ? (running ? "暫停挑戰計時" : "繼續挑戰計時") : state.playing ? "暫停模擬" : "繼續模擬";
      buttonIcon(pause, running ? "pause" : "play", labelPause, "Space");
      const cyclePlaying = cycleStage && state.playing;
      const label = !cycleStage ? "播放颱風一生" : cyclePlaying ? "暫停颱風一生" :
        state.time === cycle.DURATION ? "重播颱風一生" : "繼續颱風一生";
      const cyclePlay = get("cycle-play"), icon = cyclePlay.querySelector("[data-icon]");
      cyclePlay.disabled = !graphics || locked;
      get("cycle-play-label").textContent = label;
      icon.dataset.icon = cyclePlaying ? "pause" : "play";
      ui.drawIcon(icon);
      get("cycle-exit").hidden = !cycleStage;
      for (const button of speedButtons) {
        button.setAttribute("aria-pressed", String(Number(button.dataset.speed) === state.speed));
        button.disabled = Boolean(locked);
      }
      for (const control of [cycleSlider, ...stageButtons, ...signalSliders, ...all("[data-recall]")]) control.disabled = Boolean(locked);
      get("signal-down").disabled = Boolean(locked) || state.signal === 1;
      get("signal-up").disabled = Boolean(locked) || state.signal === 10;
      if (play) play.render();
      if (reality) {
        reality.render();
        if (reality.active()) {
          get("system-state").dataset.state = "paused";
          get("status-text").textContent = "香港歷史檔案 · 離線資料";
        }
      }
    }

    function syncSignal() {
      const name = LEVEL_NAMES[state.signal - 1];
      for (const slider of signalSliders) {
        slider.value = String(state.signal);
        slider.style.setProperty("--fill", storm.normalized(state.signal) * 100 + "%");
        slider.setAttribute("aria-valuetext", "模擬強度 " + state.signal + " / 10，" + name);
      }
      const digits = String(state.signal).padStart(2, "0");
      get("signal-output").textContent = digits;
      get("viewport-signal-output").textContent = digits + " / 10";
      get("level-name").textContent = name;
      get("signal-down").disabled = Boolean(play && play.locked()) || state.signal === 1;
      get("signal-up").disabled = Boolean(play && play.locked()) || state.signal === 10;
    }

    function changeSignal(value) {
      if (play && play.locked()) { syncSignal(); return; }
      if (!Number.isFinite(Number(value))) return;
      const takeover = Boolean(cycleStage);
      if (!storm.setSignal(state, value) && !takeover) return;
      if (takeover) leaveCycle();
      if (!graphics || (takeover && !state.playing)) state.strength = storm.normalized(state.signal);
      syncSignal();
      updateMetrics();
      schedule();
    }

    function togglePlayback() {
      if (!graphics) return;
      if (play && play.locked()) { play.togglePause(); return; }
      if (cycleStage && state.time === cycle.DURATION) { seekCycle(0, true); return; }
      state.playing = !state.playing;
      lastTimestamp = null;
      syncPlayback(); updateMetrics(); schedule();
    }

    function syncView() {
      for (const button of viewButtons) {
        button.setAttribute("aria-pressed", String(button.dataset.view === camera.mode));
        ui.drawIcon(button.querySelector("[data-icon]"));
      }
    }

    function chooseView(mode) { math.aim(camera, mode); syncView(); schedule(); }
    function turn(dx, dy) {
      const previous = camera.mode;
      math.orbit(camera, dx, dy);
      if (camera.mode !== previous) syncView();
      schedule();
    }
    function magnify(factor) { math.zoom(camera, factor); schedule(); }

    function syncExpanded() {
      const expanded = doc.fullscreenElement === viewport || viewport.classList.contains("is-expanded");
      if (!expanded && doc.activeElement === viewportSlider) expand.focus({ preventScroll: true });
      get("viewport-signal-control").hidden = !expanded;
      buttonIcon(expand, expanded ? "shrink" : "expand", expanded ? "退出放大畫面" : "放大畫面", "F");
      expand.setAttribute("aria-pressed", String(expanded));
      get("reality-fullscreen").setAttribute("aria-pressed", String(expanded));
      get("reality-fullscreen").setAttribute("aria-label", expanded ? "退出放大實景畫面" : "放大實景地圖畫面");
      resize();
    }

    async function toggleExpanded() {
      if (fullscreenPending) return;
      fullscreenPending = true;
      const exitingNative = doc.fullscreenElement === viewport;
      try {
        if (exitingNative) await doc.exitFullscreen();
        else if (viewport.classList.contains("is-expanded")) viewport.classList.remove("is-expanded");
        else if (viewport.requestFullscreen) await viewport.requestFullscreen();
        else viewport.classList.add("is-expanded");
      } catch {
        if (!exitingNative && !destroyed && !doc.fullscreenElement) viewport.classList.add("is-expanded");
      } finally {
        fullscreenPending = false;
        if (!destroyed) syncExpanded();
      }
    }

    function openHelp() {
      if (dialog.open) return;
      previousFocus = doc.activeElement;
      dialog.showModal();
      get("help-close").focus();
      icons.forEach(ui.drawIcon);
      lastTimestamp = null;
      if (play) { play.render(); syncPlayback(); }
    }

    function reportGraphics(title, detail) {
      get("graphics-title").textContent = title;
      get("graphics-detail").textContent = detail;
      get("graphics-message").hidden = false;
      tools.availability(false);
      syncPlayback();
    }

    function startGraphics() {
      if (graphics || destroyed) return;
      try {
        graphics = renderer.makeRenderer(canvas);
      } catch (error) {
        const missing = error.message === "WebGL is unavailable";
        reportGraphics(missing ? "WebGL 暫時未能使用" : "3D 畫面未能啟動",
          "請用支援 WebGL 嘅瀏覽器開啟呢個檔案，啟用硬件加速後重新載入。");
        if (!missing) win.console.warn("Isobar graphics initialization:", error.message);
        return;
      }
      get("graphics-message").hidden = true;
      tools.availability(true);
      lastTimestamp = null;
      syncPlayback(); resize();
    }

    for (const slider of signalSliders) listen(slider, "input", () => changeSignal(slider.value));
    listen(get("signal-down"), "click", () => changeSignal(state.signal - 1));
    listen(get("signal-up"), "click", () => changeSignal(state.signal + 1));
    for (const checkbox of all("[data-layer]")) {
      listen(checkbox, "change", () => {
        state.layers[checkbox.dataset.layer] = checkbox.checked;
        tools.syncImagery(); schedule();
      });
    }
    for (const button of speedButtons) {
      listen(button, "click", () => { if (play && play.locked()) return; state.speed = Number(button.dataset.speed); syncPlayback(); schedule(); });
    }
    for (const button of viewButtons) listen(button, "click", () => chooseView(button.dataset.view));
    listen(get("reset-view"), "click", () => chooseView("orbit"));
    listen(pause, "click", togglePlayback);
    listen(get("cycle-play"), "click", () => { if (play && play.locked()) return; if (cycleStage) togglePlayback(); else seekCycle(0, true); });
    listen(get("cycle-exit"), "click", leaveCycle);
    listen(cycleSlider, "input", () => seekCycle(Number(cycleSlider.value)));
    for (const button of stageButtons) {
      listen(button, "click", () => seekCycle(cycle.STAGES[Number(button.dataset.stage)].start));
    }
    listen(expand, "click", toggleExpanded);
    listen(doc, "fullscreenchange", syncExpanded);
    listen(get("help-open"), "click", openHelp);
    listen(get("help-close"), "click", () => dialog.close());
    listen(dialog, "close", () => {
      if (previousFocus) previousFocus.focus({ preventScroll: true });
      lastTimestamp = null; syncPlayback(); schedule();
    });
    listen(dialog, "click", event => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    });

    listen(doc, "keydown", event => {
      if (event.altKey || event.metaKey || event.ctrlKey) return;
      const key = event.key.toLowerCase();
      if (get("welcome-dialog").open) {
        if (harbour && harbour.keydown(event)) return;
        if (key === "escape" && !event.repeat) { event.preventDefault(); get("welcome-dialog").close(); }
        return;
      }
      if (dialog.open) {
        if (key === "escape" || key === "?") { event.preventDefault(); if (!event.repeat) dialog.close(); }
        return;
      }
      if (reality && reality.active() && !["f", "?", "escape"].includes(key)) return;
      const target = event.target;
      if (play && play.inputBlocked() && ![" ", "escape", "?", "f"].includes(key)) return;
      if (target.isContentEditable || target.tagName === "TEXTAREA" || (target.tagName === "INPUT" && !["range", "checkbox"].includes(target.type))) return;
      if (target.tagName === "INPUT" && (key.startsWith("arrow") || key === " ")) return;
      if (key === " " && target.tagName === "BUTTON") return;
      if (event.repeat && [" ", "f", "?", "p", "v", "g", "i", "x", "b", "c"].includes(key)) { event.preventDefault(); return; }
      if (tools.probing() && target === canvas && event.shiftKey && key.startsWith("arrow")) {
        const east = Number(key === "arrowright") - Number(key === "arrowleft");
        const north = Number(key === "arrowup") - Number(key === "arrowdown");
        tools.nudge(east, north); event.preventDefault(); return;
      }
      switch (key) {
        case "arrowup": changeSignal(state.signal + 1); break;
        case "arrowdown": changeSignal(state.signal - 1); break;
        case " ": togglePlayback(); break;
        case "a": turn(-12, 0); break;
        case "d": turn(12, 0); break;
        case "w": turn(0, 12); break;
        case "s": turn(0, -12); break;
        case "+": case "=": magnify(0.89); break;
        case "-": magnify(1 / 0.89); break;
        case "o": case "r": chooseView("orbit"); break;
        case "t": chooseView("overhead"); break;
        case "p": tools.toggleProbe(); break;
        case "v": tools.imagery(state.imagery === "radar" ? "cloud" : "radar"); break;
        case "g": tools.imagery(state.imagery === "wind" ? "cloud" : "wind"); break;
        case "i": tools.imagery(state.imagery === "pressure" ? "cloud" : "pressure"); break;
        case "b": if (play) play.setWorkspace(true); tools.imagery(state.imagery === "doppler" ? "cloud" : "doppler"); break;
        case "c": if (play) play.setWorkspace(true); tools.toggleCompare(); break;
        case "x": if (play) play.setWorkspace(true); section.toggle(); break;
        case "f": toggleExpanded(); break;
        case "?": openHelp(); break;
        case "escape":
          if (!viewport.classList.contains("is-expanded")) return;
          viewport.classList.remove("is-expanded"); syncExpanded(); break;
        default: return;
      }
      event.preventDefault();
    });

    const cancelGestures = gestures.bind(canvas, listen, {
      available: () => Boolean(graphics) && (!play || !play.inputBlocked()) && (!reality || !reality.active()), probing: tools.probing, turn, magnify, pageHeight: () => height,
      pick(x, y) {
        const rect = stage.getBoundingClientRect();
        const view = math.cameraFrame(camera, width / height);
        tools.pick(view, x - rect.left, y - rect.top, rect.width, rect.height);
      }
    });

    listen(canvas, "webglcontextlost", event => {
      event.preventDefault();
      stopFrames();
      cancelGestures();
      if (graphics) graphics.dispose();
      graphics = null;
      reportGraphics("圖像連線暫時中斷", "瀏覽器恢復 WebGL 後，風暴同任務會由原位繼續。");
    });
    listen(canvas, "webglcontextrestored", startGraphics);
    listen(doc, "visibilitychange", () => { if (doc.hidden) { cancelGestures(); stopFrames(); } else schedule(); });
    listen(win, "blur", cancelGestures);
    listen(win, "resize", resize);
    if (win.ResizeObserver) {
      resizeObserver = new win.ResizeObserver(resize);
      resizeObserver.observe(stage);
    }

    function destroy() {
      destroyed = true;
      stopFrames();
      if (reality) reality.cancelPointers();
      if (harbour) harbour.destroy();
      if (resizeObserver) resizeObserver.disconnect();
      listeners.forEach(remove => remove());
      if (graphics) graphics.dispose();
      graphics = null;
    }
    listen(win, "pagehide", event => {
      if (!event.persisted) { destroy(); return; }
      suspended = true; cancelGestures(); stopFrames();
    });
    listen(win, "pageshow", () => { suspended = false; schedule(); });
    play = playPanel.mount({ doc, win, get, all, listen, state, probe: tools,
      online: () => Boolean(graphics), resize,
      onWelcome: () => harbour.open(),
      changed() { lastTimestamp = null; if (play && play.inputBlocked()) cancelGestures(); syncPlayback(); schedule(); },
      workspaceChanged(advanced) {
        if (advanced) return;
        if (state.section.enabled) section.toggle();
        if (state.comparing) tools.toggleCompare();
        if (state.imagery === "doppler") tools.imagery("radar");
      },
      capture() {
        if (reality && reality.active()) reality.close();
        return { pose: { time: state.time, signal: state.signal, strength: state.strength, phase: state.phase,
          rainTravel: state.rainTravel, stage: cycleStage }, playing: state.playing, imagery: state.imagery,
          comparing: state.comparing, cloudPercent: state.cloudPercent, speed: state.speed,
          layers: { ...state.layers }, lightMinutes: state.lightMinutes,
          radarSite: state.radarSite && { ...state.radarSite }, workspace: doc.body.dataset.workspace,
          section: { ...state.section }, drift: state.drift, point: { ...tools.observationPoint() }, probing: tools.probing(),
          driftSummary: get("drift-summary").textContent,
          driftHorizon: tools.driftHorizon(),
          camera: { yaw: camera.yaw, pitch: camera.pitch, distance: camera.distance, mode: camera.mode, target: { ...camera.target } } };
      },
      prepare(task) {
        station.finish("任務開始前結束記錄");
        if (state.section.enabled) section.toggle();
        state.comparing = false;
        state.drift = null; get("drift-result").hidden = true;
        loadPose(task.pose, false, true);
        tools.imagery(task.imagery); tools.syncImagery();
        chooseView(task.camera);
        tools.openAt(task.point);
      },
      restore(saved) {
        state.comparing = saved.comparing; state.cloudPercent = saved.cloudPercent; state.speed = saved.speed;
        Object.assign(state.layers, saved.layers);
        for (const input of all("[data-layer]")) input.checked = state.layers[input.dataset.layer];
        state.lightMinutes = saved.lightMinutes;
        state.radarSite = saved.radarSite && { ...saved.radarSite };
        state.section.bearing = saved.section.bearing; state.section.distance = saved.section.distance;
        if (state.section.enabled !== saved.section.enabled) section.toggle();
        tools.imagery(saved.imagery); tools.syncImagery();
        if (saved.probing) tools.openAt(saved.point); else if (tools.probing()) tools.toggleProbe();
        tools.restoreDrift(saved.drift, saved.driftHorizon);
        get("drift-summary").textContent = saved.driftSummary;
        Object.assign(camera, saved.camera, { target: { ...saved.camera.target } });
        play.setWorkspace(saved.workspace === "advanced" || saved.comparing || saved.section.enabled || saved.imagery === "doppler");
        loadPose(saved.pose, saved.playing, true); syncView();
      }
    });
    reality = realityPanel.mount({ doc, win, get, all, listen,
      canOpen: () => !play || !play.locked(),
      onEnter() {
        archivePlaying = state.playing;
        state.playing = false;
        cancelGestures(); stopFrames(); syncPlayback();
      },
      onLeave() {
        state.playing = archivePlaying && Boolean(graphics);
        lastTimestamp = null;
        syncPlayback(); resize(); schedule();
      },
      onExpand: toggleExpanded
    });
    harbour = harbourPanel.mount({ doc, win, get, all, listen, canSail: () => !play.locked() });
    syncSignal(); syncCyclePosition(); resize(); startGraphics();
    play.initialize();
    return { state, camera, destroy, play, reality };
  }

  if (common) module.exports = { mount };
  else { root.Isobar.app = { mount }; mount(root.document, root); }
})(globalThis);
