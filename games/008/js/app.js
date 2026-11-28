(function (A) {
  "use strict";
  const { terrain: T, sim: S, art, weather: W, survey: Q } = A;
  const byId = id => document.getElementById(id);
  const canvas = byId("world"), survey = byId("survey"), viewer = byId("viewer");
  const seed = byId("seed"), slider = byId("hour"), guide = byId("guide");
  const presets = [...document.querySelectorAll("[data-preset]")];
  const weatherButtons = [...document.querySelectorAll("[data-weather]")];
  const modes = ["orbit", "fly", "skiff", "tour"];
  const graphicsControls = [seed, slider, ...presets, ...weatherButtons, ...["generate", "dice", "cycle", "water", "trees", "shadows",
    ...modes, "tour-play", "quick-harbour", "quick-eastdam"].map(byId)];
  const layers = { water: true, trees: true, shadows: true, level: T.WATER };
  const weather = W.create();
  let renderer = null, landscape = null, uploadedSurface = null, camera = null, pending = null, preset = "alpine";
  let hour = S.START_HOUR, cycling = true, displayedMinute = -1, playing = false;
  let frame = null, previousTime = null, elapsed = 0, lastHud = -Infinity;
  let frames = 0, sampleSeconds = 0, quality = 1, fastSamples = 0;
  let blurred = false, syncMotionClock = false;
  let pendingLaunch = false, userPaused = false;
  const probe = A.flightPanel.bindProbe(byId);
  const relay = A.flightPanel.bindRelay(byId, flyToPose);
  const expedition = A.expedition.bind(byId, { launch: flyToPose, stopMotion: () => navigation.clear() });
  const basin = A.basinPanel.bind(byId, changeWeathering);
  const panel = A.surveyPanel.bind(byId, {
    pause: pauseTour, courseChanged: relay.configure,
    annotations: () => ({ hit: probe.hit, flight: relay.flight, expedition: expedition.run }),
    travel(mode) { changeMode(mode); viewer.scrollIntoView({ block: "nearest" }); }
  });
  const study = A.observatoryPanel.bind(byId, {
    scene: () => ({ world: landscape.world, grid: landscape.grid, camera, hour, level: layers.water ? layers.level : null,
      route: panel.route, distance: panel.distance, site: landscape.world.site }),
    holdMinute, visit: flyToPose, clearInput: pauseForDialog
  });
  const dialogOpen = () => guide.open || study.open;
  const canPlay = () => !!renderer && !pending && !userPaused && !blurred && !document.hidden && !dialogOpen();
  function startFieldGame(mode, level) {
    relay.stop();
    expedition.stop();
    tutorial.close();
    pendingLaunch = false;
    setPaused(false);
    generate("eastdam", { mode, level });
  }
  function visitStation(mode, position, station) {
    changeMode(mode);
    camera.position = position.slice();
    camera.yaw = camera.targetYaw = station.yaw;
    camera.pitch = camera.targetPitch = station.pitch;
    holdMinute(station.minute);
    byId("scene").scrollIntoView({ block: "nearest" });
  }
  const trail = A.trailPanel.bind(byId, {
    canPlay, start: level => startFieldGame("locate", level), leave: () => changeMode("fly"),
    visit: station => visitStation("locate", station.eye, station)
  });
  const photo = A.photoPanel.bind(byId, {
    camera: () => camera,
    canPlay,
    clearInput: () => navigation.clear(), leave: () => changeMode("fly"),
    start: level => startFieldGame("photo", level),
    visit(station) {
      visitStation("photo", station.eye, station);
      camera.lens = station.startLens;
      if (panel.onDefaultRoute) panel.seek(station.metres);
    }
  });
  const navigation = A.navigation.bindNavigation(canvas, byId("touch-flight"), {
    getCamera: () => camera, enabled: () => renderer && !document.hidden && !blurred && !userPaused && !dialogOpen() && !panel.plotting &&
      (camera?.mode !== "photo" || photo.aiming),
    switchMode: changeMode, resetView, togglePlayback, shutter: photo.press
  });
  const tutorial = A.onboarding.bind(byId, {
    fly() { setPaused(false); changeMode("fly"); return camera; },
    clearInput() { navigation.clear(); relay.stop(); expedition.stop(); }
  });
  byId("quick-relay").addEventListener("click", () => {
    if (!renderer) return;
    tutorial.close();
    expedition.stop();
    relay.requestStart();
  });
  byId("quick-reset").addEventListener("click", resetView);
  byId("quick-harbour").addEventListener("click", () => {
    if (!renderer) return;
    tutorial.close();
    setPaused(false);
    generate("harbour");
  });
  byId("quick-eastdam").addEventListener("click", () => {
    if (!renderer) return;
    tutorial.close();
    setPaused(false);
    generate("eastdam");
    viewer.scrollIntoView({ block: "nearest" });
  });
  let siteFact = 0;
  function showSiteFact() {
    const facts = A.eastdamData.facts, fact = facts[siteFact % facts.length];
    byId("site-fact-title").textContent = fact.title;
    byId("site-fact-text").textContent = fact.text;
    byId("site-fact-number").textContent = String(siteFact % facts.length + 1).padStart(2, "0") + " / " + facts.length + " · 東壩地質筆記";
  }
  byId("site-fact-next").addEventListener("click", () => { siteFact++; showSiteFact(); });
  function updateSiteContext() {
    const site = landscape?.world.site, real = !!site?.real;
    viewer.dataset.real = String(real);
    for (const id of ["real-context", "site-credit", "site-time", "site-weather"]) byId(id).hidden = !real;
    byId("basin-card").hidden = real;
    basin.setEnabled(!!renderer && !real);
    byId("footer-place").textContent = real ? "萬宜水庫東壩 · 香港特別行政區政府 / CSDI 路線資料" : "九龍塘山野站 · 虛構地形";
    byId("seed").title = real ? "東壩地理位置固定；seed 只改變植被同碎石擺位" : "Terrain seed";
    byId("site-pin").hidden = true;
    if (real) {
      const events = A.hkSun.solarEvents(site);
      const time = value => S.formatHour(Math.round(value) / 60);
      byId("site-sun-times").textContent = "東壩估算：日出 " + time(events.sunriseMinutes) + " · 日落 " + time(events.sunsetMinutes);
      showSiteFact();
    }
    displayedMinute = -1;
  }
  function updateSitePosition() {
    const site = landscape.world.site, pin = byId("site-pin");
    if (!site?.real) { pin.hidden = true; return; }
    const [x, , z] = camera.position, geographic = A.eastdamData.unproject(x, z);
    byId("eastdam-coordinates").textContent = geographic.lat.toFixed(5) + "°N  " + geographic.lon.toFixed(5) + "°E";
    if (camera.mode === "photo") { pin.hidden = true; return; }
    const rect = canvas.getBoundingClientRect(), aspect = rect.width / Math.max(1, rect.height);
    let selected = null;
    for (const landmark of site.landmarks || []) {
      if (!landmark.position) continue;
      const point = landmark.position.slice(); point[1] += 8;
      const delta = A.math.subtract(point, camera.position), distance = Math.hypot(...delta);
      if (distance > 230 || (selected && distance >= selected.distance)) continue;
      const screen = A.expedition.markerPosition(camera, point, aspect);
      if (screen.behind || screen.edge || screen.y < 23 || screen.y > 69) continue;
      const blocker = A.probe.cast(landscape.grid, camera.position, delta, null);
      if (blocker && blocker.distance < distance - 5) continue;
      selected = { landmark, screen, distance };
    }
    pin.hidden = !selected;
    if (selected) {
      pin.style.left = selected.screen.x + "%"; pin.style.top = selected.screen.y + "%";
      byId("site-pin-name").textContent = selected.landmark.label || selected.landmark.name;
      byId("site-pin-en").textContent = (selected.landmark.labelEn || "EAST DAM") + " · " + Math.round(selected.distance) + " m";
    }
  }
  function setPaused(value) {
    userPaused = value;
    photo.cancel();
    navigation.clear();
    syncMotionClock = true;
    previousTime = null;
    byId("quick-pause").textContent = value ? "繼續遊玩" : "暫停";
    byId("quick-pause").setAttribute("aria-pressed", String(value));
    viewer.dataset.paused = String(value);
    byId("announcement").textContent = value ? "已暫停。再按繼續遊玩返回。" : "繼續遊玩。";
    lastHud = -Infinity;
  }
  byId("quick-pause").addEventListener("click", () => setPaused(!userPaused));

  function updateSkiffButton() {
    const skiff = byId("skiff");
    skiff.disabled = !renderer || !landscape || !layers.water;
    skiff.title = layers.water ? "Launch the survey skiff" : "Show water to launch the skiff";
  }
  function updateMode() {
    const mode = camera?.mode || "orbit", touring = mode === "tour";
    const touch = window.matchMedia("(any-pointer: coarse)").matches;
    viewer.dataset.mode = mode;
    document.body.classList.toggle("on-trail", mode === "locate");
    byId("field-launch").hidden = mode === "locate" || mode === "photo";
    for (const id of modes) byId(id).setAttribute("aria-pressed", String(mode === id));
    updateSkiffButton();
    const pad = byId("touch-flight");
    pad.hidden = (mode !== "fly" && mode !== "skiff") || !renderer;
    for (const button of pad.querySelectorAll("[data-key]")) {
      if (button.dataset.key === "KeyA") button.setAttribute("aria-label", mode === "skiff" ? "Steer left" : "Move left");
      if (button.dataset.key === "KeyD") button.setAttribute("aria-label", mode === "skiff" ? "Steer right" : "Move right");
    }
    byId("tour-play").hidden = !touring;
    byId("tour-progress").hidden = !touring;
    if (!touring && renderer) byId("live-label").textContent = "Live view";
    const finished = panel.route && panel.distance >= panel.route.length;
    const action = playing ? "Pause" : finished ? "Replay" : "Resume";
    byId("tour-play").textContent = action;
    const hints = {
      locate: "拖曳或方向鍵環視 · Drag or use arrows to look",
      photo: "拖曳轉鏡 · 滾輪變焦 · 空白鍵快門",
      orbit: touch ? "Drag to orbit · Pinch to zoom" : "Drag to orbit · Scroll to zoom",
      fly: touch ? "Drag to look · Arrows to fly" : "Drag to look · WASD to fly",
      skiff: touch ? "Arrows to steer and power" : "W/S power · A/D steer",
      tour: touch ? "Tap Fly to take over" : "Space to " + action.toLowerCase() + " · F to take over"
    };
    byId("camera-hint").textContent = hints[mode];
  }
  function changeMode(mode) {
    if (!camera || !renderer) return;
    pendingLaunch = false;
    if (mode === "skiff") {
      if (!layers.water) return;
      if (pending || (!landscape.world.site?.real && basin.level !== layers.level)) { pendingLaunch = true; return; }
      if (!S.boardSkiff(camera, landscape.grid, layers.level, panel.passage?.points)) {
        const message = landscape.world.site?.real ? "小艇需要最少 " + A.waterways.DRAFT + " 米模型水深；可以繼續飛行再揀水域。" :
          "Skiff needs " + A.waterways.DRAFT + " m of water. Raise the lake level.";
        byId("live-label").textContent = byId("announcement").textContent = message;
        return;
      }
    }
    relay.stop();
    expedition.stop();
    if (mode !== "photo") photo.stop();
    if (mode !== "locate") trail.stop();
    probe.setEnabled(mode !== "photo" && mode !== "locate");
    panel.cancelPlot();
    navigation.clear();
    S.setMode(camera, mode);
    playing = mode === "tour";
    if (playing) {
      if (panel.distance >= panel.route.length) panel.seek(0);
      followRoute(0);
    }
    lastHud = -Infinity;
    updateMode();
    canvas.focus({ preventScroll: true });
  }
  function pauseTour() {
    if (camera?.mode === "photo" || camera?.mode === "locate") changeMode("fly");
    relay.stop();
    expedition.stop();
    navigation.clear();
    playing = false;
    lastHud = -Infinity;
    updateMode();
  }
  function flyToPose(pose) {
    changeMode("fly");
    camera.position = pose.position.slice();
    camera.yaw = camera.targetYaw = pose.yaw;
    camera.pitch = camera.targetPitch = pose.pitch;
    syncMotionClock = true;
    viewer.scrollIntoView({ block: "nearest" });
  }
  function togglePlayback() {
    if (camera?.mode !== "tour") return;
    if (playing) pauseTour();
    else changeMode("tour");
  }
  function followRoute(dt) {
    if (playing && !dialogOpen()) panel.seek(panel.distance + Q.FLIGHT_SPEED * dt);
    const pose = Q.flightPose(panel.route, panel.distance);
    camera.position = pose.position;
    camera.yaw = camera.targetYaw = pose.yaw;
    camera.pitch = camera.targetPitch = pose.pitch;
    if (playing && panel.distance >= panel.route.length) {
      playing = false;
      updateMode();
    }
  }
  function resetView() {
    if (!landscape) return;
    relay.stop();
    expedition.stop();
    photo.stop();
    trail.stop();
    probe.setEnabled(!!renderer);
    tutorial.close();
    navigation.clear();
    playing = false;
    panel.cancelPlot();
    panel.seek(0);
    camera = S.homeCamera(landscape.world.style);
    pendingLaunch = false;
    lastHud = -Infinity;
    updateMode();
  }
  for (const id of modes) byId(id).addEventListener("click", () => changeMode(id));
  byId("tour-play").addEventListener("click", togglePlayback);
  for (const button of weatherButtons) {
    button.addEventListener("click", () => {
      W.select(weather, button.dataset.weather);
      for (const option of weatherButtons) option.setAttribute("aria-pressed", String(button === option));
    });
  }

  function updateClock() {
    const minute = S.minuteOfDay(hour);
    if (minute === displayedMinute) return;
    displayedMinute = minute;
    const formatted = S.formatHour(hour);
    slider.value = String(minute);
    slider.style.setProperty("--progress", (minute / 1439 * 100) + "%");
    slider.setAttribute("aria-valuetext", formatted);
    byId("clock").textContent = formatted;
    const site = landscape?.world.site;
    const daylight = site?.real ? S.sunDirection(hour, site)[1] > -0.01454 : minute >= 360 && minute < 1080;
    byId("light-icon").setAttribute("href", daylight ? "#i-sun" : "#i-moon");
  }
  function setCycle(enabled) {
    cycling = enabled;
    byId("cycle").setAttribute("aria-checked", String(enabled));
  }
  function holdMinute(minute) {
    hour = minute / 60;
    setCycle(false);
    updateClock();
  }
  slider.addEventListener("input", () => holdMinute(Number(slider.value)));
  byId("cycle").addEventListener("click", () => setCycle(!cycling));
  for (const name of ["water", "trees", "shadows"]) {
    byId(name).addEventListener("click", () => {
      if (byId(name).disabled) return;
      layers[name] = !layers[name];
      byId(name).setAttribute("aria-checked", String(layers[name]));
      if (name === "water") {
        panel.setWaterVisible(layers.water);
        if (!layers.water && camera?.mode === "skiff") changeMode("fly");
        updateSkiffButton();
      }
    });
  }

  function resize() {
    if (!renderer) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width), h = Math.max(1, rect.height);
    const dpr = window.devicePixelRatio || 1;
    const ratio = quality * Math.min(dpr, 1.5, Math.sqrt(1440000 / (w * h)));
    renderer.resize(w * ratio, h * ratio);
    panel.resize(dpr);
    lastHud = -Infinity;
  }
  window.addEventListener("resize", resize);
  if (window.ResizeObserver) {
    const observer = new ResizeObserver(resize);
    observer.observe(byId("scene"));
    observer.observe(byId("map-view"));
  }
  function updateHud(time) {
    if (time - lastHud < 90) return;
    lastHud = time;
    const [x, y, z] = camera.position, bearing = S.heading(camera.yaw);
    byId("compass-needle").setAttribute("transform", "rotate(" + bearing.degrees + " 26 26)");
    byId("compass").setAttribute("aria-label", "Camera heading " + bearing.degrees + "° " + bearing.cardinal);
    if (camera.mode === "locate") {
      trail.refresh(bearing, S.formatHour(hour));
      return;
    }
    const coord = value => (Math.round(value) < 0 ? "−" : "+") + String(Math.abs(Math.round(value))).padStart(3, "0");
    byId("map-x").textContent = coord(x);
    byId("map-z").textContent = coord(z);
    byId("map-alt").textContent = Math.round(y) + " m";
    if (camera.mode === "tour") {
      const covered = Math.round(panel.distance) + " / " + Math.round(panel.route.length) + " m";
      byId("live-label").textContent = (playing && !dialogOpen() ? "Tour · " : "Tour paused · ") + covered;
      const progress = byId("tour-progress");
      progress.value = panel.distance / panel.route.length;
      progress.setAttribute("aria-valuetext", covered);
    } else if (camera.mode === "skiff") {
      const water = landscape.grid.waterAt ? landscape.grid.waterAt(x, z) : layers.level;
      const depth = (water - landscape.grid.surfaceAt(x, z)).toFixed(1);
      const speed = Math.round(3.6 * camera.skiffSpeed) + " km/h";
      const limit = landscape.world.site?.real ? ({ "Water boundary": "水域邊界", "Draft limit": "水深不足", "Survey edge": "核心區邊界", "Braking": "煞停中" }[camera.skiffLimit] || camera.skiffLimit) : camera.skiffLimit;
      byId("live-label").textContent = "Skiff · " + (limit || speed) + " · " + depth + " m deep";
    } else if (camera.mode === "fly") {
      const limits = { terrain: "山坡擋住咗 · 按 E 升高", brake: "煞停中 · 放開 X 繼續",
        edge: "到咗地圖邊界 · 轉返入山海", ceiling: "到達飛行高度上限", floor: "已保持地面安全高度" };
      byId("live-label").textContent = limits[camera.flightLimit] || "飛行 · " + Math.round(Math.hypot(...camera.velocity) * 3.6) + " km/h";
    }
    if (userPaused) byId("live-label").textContent = "已暫停";
    probe.read(camera, landscape.grid, layers.water ? layers.level : null);
    relay.refresh(camera);
    expedition.refresh(camera);
    if (!userPaused && !dialogOpen() && !blurred) tutorial.update(camera);
    panel.refresh(camera, bearing.degrees);
    updateSitePosition();
  }
  function updateFrameRate(dt) {
    if (dt <= 0) return;
    sampleSeconds += dt;
    frames++;
    if (sampleSeconds < 1.25) return;
    const fps = frames / sampleSeconds;
    byId("fps").textContent = Math.round(fps) + " fps";
    fastSamples = fps >= 58 ? fastSamples + 1 : 0;
    const oldQuality = quality;
    if (fps < 49) quality = Math.max(0.56, quality - 0.12);
    else if (fastSamples >= 6) {
      quality = Math.min(1, quality + 0.06);
      fastSamples = 0;
    }
    if (quality !== oldQuality) resize();
    frames = sampleSeconds = 0;
  }
  function requestFrame() {
    if (frame === null && renderer && !document.hidden) frame = window.requestAnimationFrame(tick);
  }
  function stopFrames() {
    if (frame !== null) window.cancelAnimationFrame(frame);
    frame = previousTime = null;
    frames = sampleSeconds = fastSamples = 0;
    navigation.clear();
    photo.cancel();
  }
  function queueWorld(request) {
    pending = request;
    study.setEnabled(false);
    tutorial.setEnabled(false);
    byId("loading").hidden = false;
    byId("scene").setAttribute("aria-busy", "true");
    requestFrame();
  }
  function generate(id, fieldGame = null) {
    if (!renderer) return;
    preset = id;
    seed.value = T.cleanSeed(seed.value);
    queueWorld({ id, seed: seed.value, weathering: id === "eastdam" ? "fresh" : basin.weathering, reset: true, fieldGame });
  }
  function changeWeathering() {
    if (pending) pending.weathering = basin.weathering;
    else if (landscape) {
      const { world } = landscape;
      queueWorld({ id: world.id, seed: world.seed, weathering: basin.weathering, reset: false });
    }
  }
  function matchesWorld(request) {
    return landscape && landscape.world.id === request.id && landscape.world.seed === request.seed;
  }
  function matchesSurface(request) {
    return matchesWorld(request) && landscape.weathering === request.weathering;
  }
  function uploadSurface(surface) {
    if (uploadedSurface === surface) return;
    renderer.loadWorld(surface.world, surface.grid, surface.items);
    uploadedSurface = surface;
  }
  function surveySurface(surface, keepCourse) {
    layers.level = surface.world.site?.real ? T.WATER : basin.level;
    const flood = art.floodMap(surface.contours, surface.grid, layers.level, surface.floodSheet);
    surface.floodSheet = flood.sheet;
    if (!surface.world.site?.real) basin.showFlood(flood);
    panel.setSurface(surface.world, surface.grid, flood.sheet, layers.level, keepCourse);
    expedition.configure(surface.world, surface.grid, layers.level, surface.weathering);
    updateMode();
    lastHud = -Infinity;
  }
  function applyWorld() {
    const next = pending;
    if (!matchesSurface(next)) {
      const sameWorld = matchesWorld(next);
      const world = sameWorld ? landscape.world : T.createWorld(next.seed, next.id);
      const original = sameWorld ? landscape.original : T.buildGrid(world);
      const grid = A.erosion.weatherGrid(original, next.weathering);
      const items = T.scatter(world, grid);
      const contours = survey.getContext("2d") ? art.atlas(world, grid) : null;
      const surface = { world, original, grid, items, contours, weathering: next.weathering };
      uploadSurface(surface);
      landscape = surface;
      surveySurface(landscape, sameWorld);
    }
    if (next.reset) resetView();
    const style = landscape.world.style;
    updateSiteContext();
    if (next.reset && landscape.world.site?.real) holdMinute(990);
    byId("place-name").textContent = style.name;
    byId("region-name").textContent = style.region;
    for (const button of presets) button.setAttribute("aria-pressed", String(button.dataset.preset === next.id));
    byId("loading").hidden = true;
    byId("scene").setAttribute("aria-busy", "false");
    if (next.reset) byId("announcement").textContent = style.name + " ready. Seed " + next.seed + ".";
    pending = null;
    study.setEnabled(true);
    tutorial.setEnabled(true);
    if (next.fieldGame) {
      const game = next.fieldGame.mode === "locate" ? trail : photo;
      game.begin(landscape.world.site, landscape.grid, next.fieldGame.level, next.seed);
    }
    previousTime = null;
    frames = sampleSeconds = 0;
  }
  function tick(time) {
    frame = null;
    if (!renderer || document.hidden) return;
    try {
      const startRelay = relay.takeRequest();
      const startExpedition = expedition.takeRequest();
      const board = pendingLaunch;
      if (pending) applyWorld();
      uploadSurface(landscape);
      if (!landscape.world.site?.real && layers.level !== basin.level) surveySurface(landscape, true);
      if (board) changeMode("skiff");
      if (startRelay) { tutorial.close(); expedition.stop(); setPaused(false); relay.begin(); }
      if (startExpedition) { tutorial.close(); setPaused(false); expedition.begin(); }
      const dt = previousTime === null ? 0 : Math.max(0, (time - previousTime) / 1000);
      previousTime = time;
      const worldDt = userPaused ? 0 : dt;
      elapsed += worldDt;
      hour = S.advanceClock(hour, worldDt, cycling);
      W.advance(weather, worldDt);
      if (camera.mode === "tour") followRoute(syncMotionClock || blurred || userPaused ? 0 : dt);
      else {
        const run = relay.flight;
        const from = run && camera.position.slice(), passed = run?.splits.length;
        // Physics, checkpoint dwell and relay timing must consume the same time.
        // Discard a stalled frame's excess rather than charge time with no movement.
        const flightDt = dialogOpen() || blurred || syncMotionClock || userPaused ? 0 : Math.min(dt, S.MAX_FRAME_DT);
        const afloat = camera.mode === "skiff";
        S.stepCamera(camera, navigation.keys, flightDt, landscape.grid, layers.water, layers.level);
        if (afloat && camera.mode === "fly") {
          navigation.clear();
          updateMode();
          byId("announcement").textContent = "The skiff ran out of depth. Fly controls are active.";
        }
        if (run) {
          relay.advance(from, camera.position, flightDt);
          if (run.finished || run.splits.length !== passed) lastHud = -Infinity;
        }
        expedition.step(camera, flightDt);
      }
      syncMotionClock = dialogOpen();
      layers.probe = probe.active;
      layers.chart = panel.chart;
      layers.nextGate = expedition.active ? expedition.next : relay.flight?.splits.length ?? 0;
      renderer.setRunoff(landscape.grid, panel.runoffPoints);
      renderer.setGates(expedition.gates ?? relay.flight?.course.gates ?? null);
      renderer.setPassage(panel.passage);
      renderer.render(camera, hour, elapsed, layers, weather.weights);
      if (camera.mode === "photo") photo.afterRender(camera, S.minuteOfDay(hour));
      expedition.placeMarker(camera);
      if (!renderer.shadowsAvailable && !byId("shadows").disabled) {
        const toggle = byId("shadows");
        toggle.disabled = true;
        toggle.title = "Ridge shadows are unavailable on this graphics device";
        toggle.setAttribute("aria-checked", "false");
        byId("shadows-unavailable").hidden = false;
      }
      updateClock();
      study.refresh();
      updateHud(time);
      updateFrameRate(dt);
      requestFrame();
    } catch (error) {
      showError("3D view unavailable", error.message);
    }
  }
  byId("seed-form").addEventListener("submit", event => { event.preventDefault(); generate(preset); });
  function limitInput(event) {
    if (event.isComposing) return;
    const limited = T.limitSeed(seed.value);
    if (seed.value !== limited) seed.value = limited;
  }
  seed.addEventListener("input", limitInput);
  seed.addEventListener("compositionend", limitInput);
  byId("dice").addEventListener("click", () => {
    const prefix = (T.SITES[preset] || T.PRESETS[preset]).seedPrefix + "-";
    const roll = Math.floor(Math.random() * 1000000);
    const label = number => prefix + String(number).padStart(6, "0");
    seed.value = label(roll) === seed.value ? label((roll + 1) % 1000000) : label(roll);
    generate(preset);
  });
  for (const button of presets) {
    button.addEventListener("click", () => generate(button.dataset.preset));
    const thumb = button.querySelector("canvas");
    if (thumb.getContext("2d")) art.poster(thumb, button.dataset.preset);
  }

  function pauseForDialog() {
    navigation.clear();
    photo.cancel();
    syncMotionClock = true;
  }
  function showGuide() {
    pauseForDialog();
    guide.showModal();
    byId("guide-close").focus();
  }
  window.addEventListener("blur", () => { blurred = true; photo.cancel(); });
  window.addEventListener("focus", () => { blurred = false; syncMotionClock = true; });
  byId("probe").addEventListener("click", () => { lastHud = -Infinity; });
  byId("guide-open").addEventListener("click", showGuide);
  byId("guide-close").addEventListener("click", () => guide.close());
  guide.addEventListener("click", event => {
    if (event.target !== guide) return;
    const r = guide.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) guide.close();
  });
  const fullscreen = byId("fullscreen");
  function syncFullscreen() {
    const expanded = document.fullscreenElement === viewer || viewer.classList.contains("expanded");
    fullscreen.title = expanded ? "Exit fullscreen" : "Enter fullscreen";
    fullscreen.setAttribute("aria-label", fullscreen.title);
    fullscreen.setAttribute("aria-pressed", String(expanded));
    document.body.classList.toggle("expanded-view", viewer.classList.contains("expanded"));
    resize();
  }
  fullscreen.addEventListener("click", async () => {
    if (viewer.classList.contains("expanded")) viewer.classList.remove("expanded");
    else if (document.fullscreenElement) await document.exitFullscreen();
    else {
      try { await viewer.requestFullscreen(); }
      catch { viewer.classList.add("expanded"); }
    }
    syncFullscreen();
    canvas.focus({ preventScroll: true });
  });
  document.addEventListener("fullscreenchange", syncFullscreen);
  document.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;
    if (event.key === "Escape" && dialogOpen()) {
      event.preventDefault();
      if (study.open) study.close(); else guide.close();
      return;
    }
    if (A.navigation.editing(event.target) || study.open) return;
    if (event.key === "?" && !event.repeat) {
      event.preventDefault();
      if (guide.open) guide.close();
      else showGuide();
    } else if (event.key === "Escape") {
      if (panel.plotting) {
        panel.cancelPlot(true);
      } else if (viewer.classList.contains("expanded")) {
        viewer.classList.remove("expanded");
        syncFullscreen();
      }
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopFrames();
    else requestFrame();
  });

  function showError(title, detail) {
    stopFrames();
    renderer?.dispose();
    renderer = null;
    uploadedSurface = null;
    for (const control of graphicsControls) control.disabled = true;
    panel.setEnabled(false);
    study.setEnabled(false);
    probe.setEnabled(false);
    basin.setEnabled(false);
    expedition.setEnabled(false);
    photo.setEnabled(false);
    trail.setEnabled(false);
    tutorial.setEnabled(false);
    byId("quick-relay").disabled = byId("quick-pause").disabled = byId("quick-reset").disabled = true;
    byId("scene-error").hidden = false;
    byId("error-title").textContent = title;
    byId("error-detail").textContent = detail;
    byId("scene").setAttribute("aria-busy", "false");
    byId("loading").hidden = true;
    byId("touch-flight").hidden = true;
    byId("tour-progress").hidden = true;
    byId("live-label").textContent = "View paused";
    byId("fps").textContent = "Paused";
  }
  function startGraphics() {
    if (renderer) return;
    try {
      renderer = A.createRenderer(canvas);
      resize();
      if (!landscape && !pending) generate(preset);
      for (const control of graphicsControls) control.disabled = false;
      byId("shadows").setAttribute("aria-checked", String(layers.shadows));
      byId("shadows").title = "Show shadows cast by the survey terrain";
      byId("shadows-unavailable").hidden = true;
      study.setEnabled(!!landscape && !pending);
      panel.setEnabled(true);
      probe.setEnabled(camera?.mode !== "photo" && camera?.mode !== "locate");
      basin.setEnabled(!landscape?.world.site?.real);
      expedition.setEnabled(true);
      photo.setEnabled(true);
      trail.setEnabled(true);
      tutorial.setEnabled(!!landscape && !pending);
      byId("quick-relay").disabled = byId("quick-pause").disabled = byId("quick-reset").disabled = false;
      byId("scene-error").hidden = true;
      byId("live-label").textContent = "Live view";
      byId("fps").textContent = "— fps";
      updateMode();
      requestFrame();
    } catch (error) {
      showError("3D view unavailable", error.message);
    }
  }
  canvas.addEventListener("webglcontextlost", event => {
    event.preventDefault();
    showError("Graphics paused", "The browser lost its WebGL context. Your flight will resume when graphics return.");
  });
  canvas.addEventListener("webglcontextrestored", startGraphics);
  updateClock();
  startGraphics();
})(globalThis.FieldAtlas);
