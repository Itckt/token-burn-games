(function () {
  "use strict";
  const M = FoundryMath, T = FoundryTrack, P = FoundryPhysics;
  const {Renderer, FINISHES} = FoundryRender;
  const {byId, setText, finishFor} = FoundryPanels;
  const canvas = byId("scene"), help = byId("help"), speed = byId("speed");
  let storage;
  try { storage = window.localStorage; } catch { /* Restricted file/private mode remains playable. */ }
  const saves = new FoundryStreet.Store(storage), arcade = new FoundryStreet.Session(saves);
  const editor = new T.Editor(saves.layout() || T.PRESETS.switchback), camera = new FoundryCamera.Orbit();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let course = T.build(editor.layout), world = new P.World(course);
  let renderer = null, frameId = null, lastTime = null, lastVisibleCount = 0;
  let axisYaw, axisPitch, drawnView;
  let color = 0, toastTimer, openMenu, playbackRate = 1, orbitName = "Isometric";
  let street = null, challengeLoading = false;
  let district = null, districtScene = null, districtRoute = null, districtEnvironment = null, districtReturn = null;
  let postRun = null, postPanel = null, collectionPanel = null, collectionService = "local";
  camera.setCourse(course);
  const builder = FoundryBuildPanel.mount({editor, rebuild, requestFrame, toast});
  builder.setCourse(course);
  const player = new FoundryReplay.Player();
  const review = FoundryReplayPanel.mount(player, {toggle: toggleReplay, play: pause, seek: seekReplay});
  const timing = FoundryPanels.timing(() => world, requestFrame);
  const heatPanel = FoundryPanels.paceHeat(startHeat);
  const tabs = FoundryPanels.benchTabs(refreshTrials);
  const blueprints = FoundryPanels.blueprints(() => editor.layout, layout => {
    if (districtRoute) leaveDistrict(false);
    if (FoundryBlueprint.encode(editor.layout) === FoundryBlueprint.encode(layout)) {
      toast("呢條路線已經開緊，今次運行會保留");
      return;
    }
    editor.commit(layout);
    rebuild(layout.name + " opened");
  });

  function toast(message) {
    const el = byId("toast");
    el.textContent = message;
    el.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("visible"), 2000);
  }

  const swatches = FINISHES.map((finish, index) => {
    const button = document.createElement("button");
    button.className = "swatch";
    button.title = finish.name;
    button.setAttribute("aria-label", (finish.label || finish.name) + " · " + finish.name);
    button.setAttribute("aria-pressed", String(index === color));
    const bead = document.createElement("span");
    bead.className = "bead";
    bead.style.setProperty("--ball", "#" + finish.hex);
    button.append(bead);
    button.addEventListener("click", () => {
      swatches[color].setAttribute("aria-pressed", "false");
      color = index;
      button.setAttribute("aria-pressed", "true");
      setText("color-name", finish.name);
      refreshTrials();
      requestFrame();
    });
    byId("swatches").append(button);
    return button;
  });
  document.querySelectorAll("[data-icon]").forEach(FoundryIcons.draw);

  const rateButtons = Array.from(document.querySelectorAll("[data-rate]"));
  for (const button of rateButtons) button.addEventListener("click", () => {
    playbackRate = Number(button.dataset.rate);
    for (const item of rateButtons) item.setAttribute("aria-pressed", String(item === button));
    updateControls();
    requestFrame();
  });
  function refreshTrials() {
    if (byId("trials-panel").hidden || districtRoute?.collection) return;
    const reviewing = Boolean(player.record);
    timing.refresh(reviewing);
    const speedUnit = districtRoute ? "模型單位/s" : "m/s";
    heatPanel.refresh(world, Number(speed.value), color, Boolean(renderer) && !districtRoute?.collection && postRun?.state !== "rolling", reviewing, speedUnit);
    review.refresh(world.timing.lastReplay, Boolean(renderer), speedUnit);
  }
  function updateCounts() {
    setText("in-play", world.balls.filter(ball => !ball.finished).length);
    setText("finished", world.completed);
    byId("clear").disabled = !renderer || (world.dropped === 0 && !world.heat);
    const canStep = player.record ? !player.playing && player.time < player.record.time : world.paused && world.hasWork;
    byId("step-frame").disabled = !renderer || !canStep;
    refreshTrials();
    if (!districtRoute) street?.refresh();
    district?.refresh();
    refreshPost();
  }
  function updateControls() {
    const count = editor.layout.pieces.length;
    const title = districtRoute ? districtRoute.name + " · 深水埗" : editor.layout.name;
    setText("track-name", title);
    setText("stage-place", districtRoute ? "九龍 · SHAM SHUI PO" : "香港 · 彈珠工房");
    byId("track-name").title = title;
    setText("piece-count", districtRoute ? "真實街網 · 架空彈珠軌" : count + (count === 1 ? " piece" : " pieces"));
    setText("track-length", districtRoute ? Math.round(districtRoute.distanceMetres) + " m 街道中心線" : course.length.toFixed(1) + " m");
    setText("speed-unit", districtRoute ? "模型單位/s" : "m/s");
    setText("speed-min-label", districtRoute ? "0 模型單位/s" : "0 m/s");
    setText("speed-max-label", districtRoute ? "16 模型單位/s" : "16 m/s");
    speed.setAttribute("aria-label", districtRoute ? "出閘速度，模型單位每秒" : "出閘速度，每秒米數");
    builder.refresh(Boolean(renderer) && !districtRoute);
    setText("build-mode-note", districtRoute ? "實景路線固定。下面保留咗原本嘅工房設計；按「返回工房」先可以改路軌。" :
      "按零件加路軌；點場景揀插入位置。改路軌會重開今次運行，Undo 可以還原路線。");
    if (districtRoute) setText("build-hint", "返回工房，就可以繼續砌你原本條路線。");
    for (const button of rateButtons) button.disabled = !renderer;
    byId("undo").disabled = !renderer || Boolean(districtRoute) || editor.past.length === 0;
    byId("redo").disabled = !renderer || Boolean(districtRoute) || editor.future.length === 0;
    byId("district-open").disabled = !renderer;
    byId("post-feature").disabled = !renderer || Boolean(districtRoute);
    byId("collection-feature").disabled = !renderer || Boolean(districtRoute);
    byId("district-open").setAttribute("aria-pressed", String(Boolean(districtRoute)));
    for (const id of ["drop", "pause", "fit", "zoom-in", "zoom-out", "view-toggle"]) byId(id).disabled = !renderer;
    const pause = byId("pause"), icon = pause.querySelector("[data-icon]");
    const action = world.paused ? "Resume" : "Pause";
    pause.setAttribute("aria-pressed", String(world.paused));
    pause.setAttribute("aria-label", action + " simulation");
    pause.title = action + " simulation (P)";
    const glyph = world.paused ? "play" : "pause";
    if (icon.dataset.icon !== glyph) {
      icon.dataset.icon = glyph;
      FoundryIcons.draw(icon);
    }
    const live = playbackRate === 1 ? "Physics live" : "Physics live · " + playbackRate + "×";
    let state = world.paused ? "Physics paused" : live;
    if (player.record) state = player.playing ? "Replay playing" : "Replay paused";
    setText("sim-state", renderer ? state : "3D offline");
    review.transport(Boolean(renderer));
    updateViewLabel();
    byId("status-dot").classList.toggle("paused", player.record ? !player.playing : world.paused);
    byId("status-dot").classList.toggle("offline", !renderer);
    updateCounts();
    street?.refresh(true);
    if (districtRoute) byId("quick-follow").disabled = !renderer;
    district?.refresh(true);
  }
  function updateSpeed() {
    setText("speed-value", speed.value);
    speed.style.setProperty("--fill", (Number(speed.value) / Number(speed.max) * 100) + "%");
    refreshTrials();
  }
  speed.addEventListener("input", updateSpeed);
  for (const button of document.querySelectorAll("[data-speed-delta]")) button.addEventListener("click", () => {
    speed.value = String(Math.round(M.clamp(Number(speed.value) + Number(button.dataset.speedDelta), 0, 16)*10)/10);
    updateSpeed();
  });
  updateSpeed();

  function requestFrame() {
    if (renderer && !document.hidden && frameId === null) frameId = requestAnimationFrame(frame);
  }
  function stopFrames() {
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null;
    lastTime = null;
  }
  function liveScene(dt) {
    const previousScore = world.completed, previousCount = world.balls.length, previousDrops = world.dropped;
    advanceSimulation(dt);
    if (camera.following) followRunner();
    const balls = world.balls.map(ball => ({p: world.position(ball), q: world.orientation(ball), color: ball.color}));
    if (world.collection) {
      if (!balls.length && world.collection.state === "finished") {
        const ball = world.collection.ball;
        balls.push({p:ball.p, q:ball.q, color:ball.color});
      }
    } else if (world.canSpawn()) {
      const queued = world.heat?.entries[world.heat.next];
      balls.push({p: world.launchPosition, color: queued?.color ?? color});
    }
    const running = world.hasWork && !world.paused;
    const rosterChanged = previousCount !== world.balls.length || previousDrops !== world.dropped;
    if (rosterChanged) renderer.dirty = true;
    if (previousScore !== world.completed || rosterChanged) updateCounts();
    else if (running) refreshTrials();
    announceFinish(previousScore);
    if (!districtRoute) street?.refresh();
    district?.refresh();
    if (districtRoute) refreshPost();
    return {balls, running, moving: running && world.balls.length > 0, ghost: timing.ghostEnabled ? world.ghost() : null};
  }
  function replayScene(dt) {
    const playing = player.playing;
    player.advance(Math.min(dt, 0.1) * playbackRate);
    const ball = FoundryReplay.pose(player.record, player.time);
    if (camera.following) camera.follow(ball.p);
    runnerReadout(ball, ball.p, ball.speed);
    review.cursor();
    if (player.playing !== playing) {
      renderer.dirty = true;
      updateControls();
    }
    return {balls: [ball], running: player.playing, moving: player.playing, ghost: null};
  }
  function frame(now) {
    frameId = null;
    if (!renderer || document.hidden) return;
    const mail = world.collection || postRun;
    if (mail?.state === "rolling" && (help.open || byId("blueprints").open)) { lastTime = null; return; }
    const dt = lastTime === null ? 0 : Math.max(0, (now - lastTime) / 1000);
    lastTime = now;
    const scene = player.record ? replayScene(dt) : liveScene(dt);
    const view = camera.update(dt, reducedMotion.matches);
    if (scene.balls.length !== lastVisibleCount) renderer.dirty = true;
    lastVisibleCount = scene.balls.length;
    const livePost = mail?.state === "rolling" && !player.record ? mail : null;
    const focus = districtRoute?.collection ? scene.balls[0]?.p : livePost?.ball.p;
    renderer.render(view, scene.balls, now, scene.moving, scene.ghost, districtRoute ? -1 : builder.selectedSection, livePost, focus);
    if (districtRoute) district?.project(view, canvas.clientWidth, canvas.clientHeight,
      player.record || world.collection ? scene.balls[0] : world.followBall ? {p:world.position(world.followBall)} : null);
    if (livePost) postPanel.project(livePost,view,canvas.clientWidth,canvas.clientHeight);
    drawnView = view;
    if (axisYaw !== camera.yaw || axisPitch !== camera.pitch) {
      FoundryIcons.axis(byId("axis"), view);
      axisYaw = camera.yaw;
      axisPitch = camera.pitch;
    }
    if (scene.running || camera.moving()) requestFrame();
    else lastTime = null;
  }
  function announceFinish(previousScore) {
    if (postRun || world.collection) return;
    if (world.completed !== previousScore) {
      const result = world.timing.recent[0];
      toast("#" + result.number + " finished in " + result.time.toFixed(3) + " s" +
        (world.completed === 3 ? " · Milk tea break?" : ""));
    }
  }
  function resizeScene(immediate = false) {
    if (!renderer) return;
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
    // Limit fragment work on large HiDPI displays while retaining crisp edges.
    const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(1800000 / (w * h)));
    const width = Math.max(1, Math.round(w * ratio)), height = Math.max(1, Math.round(h * ratio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    if (immediate || w !== camera.width || h !== camera.height) camera.resize(w, h, immediate);
    requestFrame();
  }
  function graphicsError(title, detail) {
    stopFrames();
    sceneInput.reset();
    drawnView = null;
    renderer = null;
    setText("error-title", title);
    setText("error-detail", detail);
    byId("gl-error").hidden = false;
    updateControls();
  }
  function startGraphics() {
    if (renderer) return;
    try {
      renderer = new Renderer(canvas);
      renderer.previews(builder.cards);
      renderer.course(course);
      if (districtRoute) {
        renderer.setEnvironment(districtScene);
        renderer.setAtmosphere(districtEnvironment);
      }
      byId("gl-error").hidden = true;
      resizeScene(camera.width === 1 && camera.height === 1);
      updateControls();
    } catch (error) {
      if (error.message === "WebGL is unavailable") {
        graphicsError(error.message, "Enable hardware acceleration in your browser settings, then retry the 3D view.");
      } else {
        graphicsError("3D view could not start", "The graphics driver could not prepare the workshop. " + error.message);
      }
    }
  }
  canvas.addEventListener("webglcontextlost", event => {
    event.preventDefault();
    graphicsError("3D view interrupted", "Your track and marbles are held here while the graphics connection recovers.");
  });
  canvas.addEventListener("webglcontextrestored", startGraphics);
  byId("retry").addEventListener("click", startGraphics);
  window.addEventListener("resize", () => resizeScene());
  if (typeof ResizeObserver === "function") new ResizeObserver(() => resizeScene()).observe(canvas);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { stopFrames(); sceneInput.reset(); }
    else requestFrame();
  });

  function rebuild(message, selected = -1) {
    if (districtRoute) leaveDistrict(false);
    const resetRun = world.dropped > 0 || Boolean(world.heat), paused = world.paused;
    const leftChallenge = !challengeLoading && arcade.mode !== "free";
    if (!challengeLoading) {
      arcade.cancel();
      saves.saveLayout(editor.layout);
    }
    course = T.build(editor.layout);
    player.close();
    drawnView = null;
    world = new P.World(course);
    world.paused = paused;
    lastTime = null;
    camera.setCourse(course);
    if (!camera.following) camera.fit();
    if (renderer) renderer.course(course);
    builder.setCourse(course, selected);
    updateControls();
    street?.reset();
    toast(message + (leftChallenge ? " · 已返回自由工房" : resetRun ? " · run reset" : ""));
    requestFrame();
  }
  function undo() { if (renderer && !districtRoute && editor.undo()) rebuild("Edit undone"); }
  function redo() { if (renderer && !districtRoute && editor.redo()) rebuild("Edit restored"); }
  byId("undo").addEventListener("click", undo);
  byId("redo").addEventListener("click", redo);

  function drop(asPost = false) {
    if (!renderer || player.record) return;
    if (districtRoute?.collection) return collectionAction();
    if (postRun?.state === "rolling") return toast("今程郵袋已出閘，按 J 蓋印");
    if (!districtRoute && arcade.mode !== "free") {
      if (arcade.pending) return toast("一單一粒，等今次送完先；想重試可按清除");
      if (Number(speed.value) > arcade.challenge.cap) return toast("本站出閘上限係 " + arcade.challenge.cap + " m/s，請調低速度");
    }
    const idle = !world.hasWork;
    if (!world.spawn(Number(speed.value), color)) {
      return toast(world.balls.length >= P.MAX_BALLS ? "All marble slots are in play" : "Launch gate occupied");
    }
    if (idle) lastTime = null;
    renderer.dirty = true;
    if (!districtRoute) {
      arcade.launch(world.timing.latest, Number(speed.value), editor.layout);
      street?.launched();
    } else {
      postRun = asPost === true ? new FoundryPost.Run(districtRoute, world.timing.latest) : null;
      street?.beep("drop");
      district?.refresh(true);
    }
    if (world.paused) toast("Marble staged · resume to roll");
    updateCounts();
    requestFrame();
  }
  function startHeat() {
    if (!renderer || player.record || districtRoute?.collection) return;
    if (postRun?.state === "rolling") return toast("送完今程郵袋，就可以開三珠賽");
    if (!districtRoute && arcade.mode !== "free") return toast("三珠競速喺自由工房玩；先按「返回自由工房」");
    const idle = !world.hasWork;
    if (!world.startHeat(Number(speed.value), color, FINISHES.length)) return;
    postRun = null;
    if (idle) lastTime = null;
    renderer.dirty = true;
    tabs.showTrials();
    updateCounts();
    requestFrame();
  }
  function stepFrame() {
    if (player.record) {
      if (!player.playing) seekReplay(player.time + 1/60);
      return;
    }
    const score = world.completed;
    if (!renderer || !advanceSimulation(0, true)) return;
    renderer.dirty = true;
    announceFinish(score);
    updateCounts();
    requestFrame();
  }
  function pause() {
    if (!renderer) return;
    if (player.record) player.toggle();
    else world.paused = !world.paused;
    playbackChanged();
  }
  function playbackChanged() {
    lastTime = null;
    if (renderer) renderer.dirty = true;
    updateControls();
    requestFrame();
  }
  function toggleReplay() {
    if (player.record) {
      const restoreFocus = byId("replay-transport").contains(document.activeElement);
      player.close();
      playbackChanged();
      if (restoreFocus) (districtRoute?.collection ? byId("collection-replay") : byId("trials-panel").hidden ? canvas : byId("review-run")).focus();
    } else if (renderer && world.timing.lastReplay) {
      player.open(world.timing.lastReplay);
      tabs.showTrials();
      playbackChanged();
      const play = byId("replay-play");
      (play.disabled ? byId("replay-exit") : play).focus();
    }
  }
  function seekReplay(time) {
    if (!renderer || !player.record) return;
    player.seek(time);
    playbackChanged();
  }
  function clear() {
    if (!renderer) return;
    postRun = null;
    world.clear();
    player.close();
    if (!districtRoute) { arcade.reset(); street?.reset(); }
    else district?.reset();
    playbackChanged();
    toast("Marbles and scores cleared");
  }
  byId("drop").addEventListener("click", drop);
  byId("pause").addEventListener("click", pause);
  byId("clear").addEventListener("click", clear);
  byId("step-frame").addEventListener("click", stepFrame);

  function chooseChallenge(mode, id) {
    if (!renderer) return false;
    if (districtRoute) leaveDistrict(false);
    const items = mode === "delivery" ? FoundryStreet.MISSIONS : FoundryStreet.PRECISION;
    const challenge = items.find(item => item.id === id);
    if (!challenge) return false;
    if (arcade.mode === "free") saves.keepWorkshop(editor.layout);
    if (!arcade.select(mode, id, T.PRESETS[challenge.layout])) return false;
    challengeLoading = true;
    editor.load(challenge.layout);
    rebuild(challenge.area + " · " + challenge.name);
    challengeLoading = false;
    speed.value = String(challenge.speed);
    world.paused = false;
    updateSpeed();
    fit();
    tabs.showPlay();
    updateControls();
    requestFrame();
    return true;
  }
  function freePlay() {
    if (districtRoute) leaveDistrict(false);
    if (!renderer || arcade.mode === "free") return;
    const saved = saves.backupLayout() || saves.layout();
    arcade.cancel();
    if (saved) editor.commit(saved);
    rebuild("返回自由工房，原本路線已還原");
    tabs.showBuild();
  }
  function restoreWorkshop() {
    if (districtRoute) leaveDistrict(false);
    const saved = saves.backupLayout();
    if (!renderer || !saved) return;
    arcade.cancel();
    editor.commit(saved);
    rebuild("挑戰前嘅路線已還原；Undo 可以返回剛才版本");
    tabs.showBuild();
  }
  function retryRun() {
    if (!renderer) return;
    if (districtRoute?.collection) {
      world.clear();
      player.close();
      return collectionAction();
    }
    const launchSpeed = Number(speed.value);
    if (!Number.isFinite(launchSpeed) || launchSpeed < 0 || launchSpeed > T.MAX_LAUNCH_SPEED) return toast("請先設定有效嘅出閘速度");
    if (!districtRoute && arcade.mode !== "free" && launchSpeed > arcade.challenge.cap) {
      return toast("本站出閘上限係 " + arcade.challenge.cap + " m/s，請調低速度");
    }
    const repeatPost = Boolean(postRun);
    postRun = null;
    world.clear();
    player.close();
    if (!districtRoute) arcade.reset();
    world.paused = false;
    lastTime = null;
    renderer.dirty = true;
    if (!districtRoute) street.reset(); else district?.reset();
    updateControls();
    if (repeatPost) startPost(); else drop();
  }

  function updateViewLabel() {
    setText("view-name", camera.following ? "Follow marble" : orbitName);
    byId("follow-readout").hidden = !renderer || (!camera.following && !player.record);
  }
  function runnerReadout(ball, position, speed) {
    setText("follow-runner", ball ? "#" + ball.number + " " + finishFor(ball.color).name : "Release gate");
    setText("follow-speed", speed.toFixed(1) + (districtRoute ? " 模型單位/s" : " m/s"));
    setText("follow-height", districtRoute ? (position[1]*districtScene.metresPerUnit).toFixed(1) + " m 模型離地高度" : position[1].toFixed(1) + " m high");
  }
  function followRunner() {
    const ball = world.followBall || world.collection?.ball;
    const position = ball ? world.position(ball) : world.launchPosition;
    camera.follow(position, ball?.v);
    runnerReadout(ball, position, ball ? M.length(ball.v) : 0);
  }
  function follow() {
    if (player.record) camera.follow(FoundryReplay.position(player.record, player.time));
    else followRunner();
    updateViewLabel();
    requestFrame();
  }
  function zoom(factor) { camera.zoom(factor); requestFrame(); }
  function fit() {
    if (districtRoute) camera.setCourse(course);
    camera.fit(); updateViewLabel(); requestFrame();
  }
  function orbit(dx, dy) {
    camera.orbit(dx, dy);
    orbitName = "Free orbit";
    updateViewLabel();
    requestFrame();
  }
  byId("zoom-in").addEventListener("click", () => zoom(0.82));
  byId("zoom-out").addEventListener("click", () => zoom(1 / 0.82));
  byId("fit").addEventListener("click", fit);
  const sceneInput = FoundrySceneInput.bind(canvas, {
    available: () => Boolean(renderer), orbit, zoom,
    pick(x, y) {
      if (!drawnView || districtRoute) return;
      const section = renderer.pick(drawnView, x, y);
      builder.selectSection(section);
      if (section >= 0) tabs.showBuild();
    }
  });

  function closeMenu(restoreFocus = false) {
    if (!openMenu) return;
    const {menu, toggle} = openMenu;
    openMenu = null;
    menu.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    if (restoreFocus) toggle.focus();
  }
  for (const name of ["layouts", "view"]) {
    const toggle = byId(name + "-toggle"), menu = byId(name + "-menu");
    toggle.addEventListener("click", () => {
      const opening = menu.hidden;
      closeMenu();
      if (opening) {
        openMenu = {toggle, menu};
        menu.hidden = false;
        toggle.setAttribute("aria-expanded", "true");
        menu.querySelector("button").focus();
      }
    });
    for (const option of menu.querySelectorAll("button")) {
      option.addEventListener("click", () => {
        closeMenu(true);
        if (option.dataset.layout && editor.load(option.dataset.layout)) {
          rebuild(editor.layout.name + " opened");
        } else if (option === byId("blueprint-open")) {
          blueprints.open();
        } else if (option.dataset.view === "follow") {
          follow();
        } else if (camera.preset(option.dataset.view)) {
          orbitName = option.textContent;
          updateViewLabel();
          requestFrame();
        }
      });
    }
  }
  function dismissOutside(event) {
    if (openMenu && !openMenu.menu.contains(event.target) && !openMenu.toggle.contains(event.target)) closeMenu();
  }
  document.addEventListener("pointerdown", dismissOutside);
  document.addEventListener("focusin", dismissOutside);
  function showHelp() { closeMenu(); if (!help.open) help.showModal(); }
  byId("help-open").addEventListener("click", showHelp);
  byId("help-close").addEventListener("click", () => help.close());
  help.addEventListener("click", event => { if (event.target === help) help.close(); });
  for (const dialog of [help,byId("blueprints")]) dialog.addEventListener("close", () => {
    if ((world.collection || postRun)?.state === "rolling") { lastTime=null; requestFrame(); }
  });

  const hotkeys = {
    " ": () => player.record ? pause() : drop(), p: pause, c: clear, r: toggleReplay,
    g: timing.toggleGhost, backspace: builder.remove, f: fit,
    h: startHeat, ".": stepFrame, v: () => camera.following ? fit() : follow(),
    "+": () => zoom(0.82), "=": () => zoom(0.82), "-": () => zoom(1 / 0.82),
    arrowleft: () => orbit(-12, 0), arrowright: () => orbit(12, 0),
    arrowup: () => orbit(0, 10), arrowdown: () => orbit(0, -10)
  };
  document.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.isComposing || help.open || byId("blueprints").open) return;
    const key = event.key.toLowerCase();
    if (openMenu) {
      if (key === "escape") { event.preventDefault(); closeMenu(true); }
      if (key === "arrowup" || key === "arrowdown") {
        event.preventDefault();
        const options = Array.from(openMenu.menu.querySelectorAll("button"));
        const next = options.indexOf(document.activeElement) + (key === "arrowup" ? -1 : 1);
        options[(next + options.length) % options.length].focus();
      }
      return;
    }
    const target = event.target;
    if (key === "escape" && player.record) { event.preventDefault(); toggleReplay(); return; }
    if (target === byId("replay-scrub") && player.record && [" ", "p", "r", "."].includes(key) &&
        !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      if (!event.repeat) hotkeys[key]();
      return;
    }
    if (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || event.altKey) return;
    if (event.ctrlKey || event.metaKey) {
      if (key === "z" || key === "y") {
        event.preventDefault();
        if (key === "y" || event.shiftKey) redo(); else undo();
      }
      return;
    }
    if (key === "?") { event.preventDefault(); showHelp(); return; }
    if (!renderer || (key === " " && target.closest && target.closest("button"))) return;
    if ((key === "b" || key === "x" && world.collection?.state === "rolling") && districtRoute?.collection && !player.record && !document.hidden) {
      event.preventDefault();
      if (!event.repeat) {
        if (key === "x") boostCollection(); else collectionAction();
      }
      return;
    }
    if (key === "j" && districtRoute && !districtRoute.collection && !player.record && !document.hidden) {
      event.preventDefault();
      if (!event.repeat) postAction();
      return;
    }
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(event.code) || /^([1-9])$/.exec(key);
    if (digit && Number(digit[1]) <= T.LIBRARY.length) {
      event.preventDefault();
      if (!event.repeat) builder.insert(Number(digit[1]) - 1, event.shiftKey);
    } else if (Object.hasOwn(hotkeys, key)) {
      event.preventDefault();
      if (!event.repeat || key.startsWith("arrow") || ["+", "=", "-"].includes(key)) hotkeys[key]();
    }
  });
  function setDistrictAtmosphere(id, hour) {
    if (!districtRoute) return;
    districtEnvironment = FoundryAtmosphere.environment(id, hour, FoundryDistrict.LOCATION);
    renderer?.setAtmosphere(districtEnvironment);
    district?.refresh(true);
    requestFrame();
  }
  function postBusy() {
    return Boolean(world.heat?.active || world.balls.some(ball => ball.run.state === "rolling"));
  }
  function refreshPost() {
    byId("stage").classList.toggle("posting",(world.collection || postRun)?.state === "rolling" && !player.record);
    postPanel?.refresh({route: districtRoute?.collection ? null : districtRoute, run: postRun, best: saves.data.postBest[districtRoute?.id],
      online: Boolean(renderer), reviewing: Boolean(player.record), paused: world.paused, busy: districtRoute && postBusy()});
    collectionPanel?.refresh(districtRoute, world.collection, collectionService, saves.data.collectionBest[collectionService],
      Boolean(renderer), world.paused, Boolean(player.record));
  }
  function advanceSimulation(dt, step = false) {
    const run = world.collection, live = run?.state === "rolling";
    const count = run?.marks.length, cue = run?.brakeNow;
    const advanced = step ? world.stepFrame() : world.advance(dt, playbackRate);
    advancePost();
    if (live && run.state !== "rolling") {
      saves.recordCollection(run);
      street.beep(run.delivered ? "finish" : "fail");
    } else if (live && run.marks.length !== count) street.beep(run.marks.at(-1).collected ? "perfect" : "fail");
    else if (live && !cue && run.brakeNow && !run.braking) street.beep("ready");
    return advanced;
  }
  function collectionAction() {
    if (!renderer || !districtRoute?.collection || player.record || document.hidden || help.open || byId("blueprints").open) return;
    if (world.collection?.state === "rolling") {
      if (world.paused) return;
      world.collection.toggleBrake();
      refreshPost();
    } else {
      world.clear();
      world.paused = false;
      world.spawn(districtRoute.speed, color);
      world.collection = new FoundryCollection.Run(districtRoute, world.timing.latest, collectionService);
      camera.wantPitch = 0.96;
      followRunner();
      camera.wantHalf = camera.followHalf * 1.85;
      lastTime = null;
      renderer.dirty = true;
      street.beep("drop");
      byId("collection-action").focus();
      updateControls();
    }
    requestFrame();
  }
  function selectCollection(id) {
    if (!renderer || !districtRoute?.collection || player.record || world.collection?.state === "rolling" ||
        id === collectionService || !Object.hasOwn(FoundryCollection.SERVICES,id)) return;
    collectionService = id;
    world.clear();
    world.paused = false;
    playbackChanged();
    byId("collection-action").focus();
  }
  function boostCollection() {
    if (!renderer || player.record || world.paused || document.hidden || help.open || byId("blueprints").open) return;
    if (world.collection?.boost()) {
      street.beep("boost");
      refreshPost();
      requestFrame();
    }
  }
  function advancePost() {
    if (postRun?.state !== "rolling") return;
    const before = postRun.marks.length, wasOpen = postRun.inWindow;
    if (postRun.update()) {
      if (postRun.state === "finished") saves.recordPost(districtRoute.id, postRun.score);
      street.beep(postRun.delivered ? "finish" : "fail");
    } else if (postRun.marks.length > before) street.beep("fail");
    else if (!wasOpen && postRun.inWindow) street.beep("ready");
  }
  function startPost() {
    if (!renderer || !districtRoute || player.record || postBusy()) return;
    world.paused = false;
    drop(true);
    if (postRun?.state !== "rolling") return;
    camera.wantPitch = 1.13;
    followRunner();
    camera.wantHalf = camera.followHalf * 2;
    byId("post-action").focus();
    updateControls();
    requestFrame();
  }
  function postAction() {
    if (!renderer || !districtRoute || districtRoute.collection || player.record || document.hidden || help.open || byId("blueprints").open) return;
    if (postRun?.state !== "rolling") return startPost();
    if (world.paused || !postRun.next) return;
    const mark = postRun.stamp();
    if (mark) street.beep(FoundryPost.POINTS[mark.kind] ? mark.kind : "fail");
    else toast("仲有 "+Math.ceil(postRun.remaining)+" m，等白針入綠格");
    refreshPost();
    requestFrame();
  }
  function districtOverview(north = false) {
    if (!districtRoute) return;
    camera.points = FoundryDistrict.overviewPoints(districtScene);
    camera.reach = M.length(M.sub(districtScene.bounds.max,districtScene.bounds.min));
    camera.wantYaw = north ? 0 : -0.38;
    camera.wantPitch = north ? Math.PI/2-0.015 : 1.10;
    camera.fit();
    orbitName = north ? "北向俯視 · N ↑" : "深水埗街區全景";
    updateViewLabel();
    requestFrame();
  }
  function enterDistrict(id = "apliu") {
    if (!renderer) return false;
    const next = FoundryDistrict.route(id);
    const nextScene = districtScene || FoundryDistrict.scene();
    // Prepare before changing state: a failed mesh leaves the current game intact.
    renderer.setEnvironment(nextScene);
    if (!districtRoute) districtReturn = {course,world,speed:speed.value,playbackRate,scroll:byId("district-panel").parentNode.scrollTop,
      replay:{record:player.record,time:player.time,playing:player.playing},tab:
        ["build-tab","trials-tab","play-tab"].find(id=>byId(id).getAttribute("aria-selected")==="true")};
    districtScene = nextScene;
    districtRoute = next;
    postRun = null;
    course = next.course;
    world = new P.World(course);
    player.close();
    drawnView = null;
    lastTime = null;
    camera.setCourse(course);
    renderer.course(course);
    byId("stage").classList.add("district-active");
    document.body.classList.add("district-mode");
    document.body.classList.toggle("collection-mode",Boolean(next.collection));
    byId("district-panel").parentNode.scrollTop = 0;
    speed.value = String(next.speed);
    updateSpeed();
    if (next.collection) {
      collectionService = "local";
      districtEnvironment = FoundryAtmosphere.environment("night", undefined, FoundryDistrict.LOCATION);
    } else if (!districtEnvironment) districtEnvironment = FoundryAtmosphere.environment("nov-afternoon", undefined, FoundryDistrict.LOCATION);
    renderer.setAtmosphere(districtEnvironment);
    tabs.showTrials();
    district?.reset();
    updateControls();
    if (next.collection) {
      camera.following = false;
      camera.wantYaw = Math.atan2(-course.launch.t[0],-course.launch.t[2]) + 0.52;
      camera.wantPitch = 0.80;
      camera.wantTarget = M.lerp(course.launch.p,next.checkpoints[0].frame.p,0.58);
      camera.wantHalf = 10.5 * Math.max(1,camera.height/camera.width);
      orbitName = "福華街 · 起點";
      byId("toast").classList.remove("visible");
      byId("collection-action").focus();
      updateViewLabel();
    } else {
      districtOverview(false);
      toast(next.name + " · 建議 " + next.speed + " 模型單位/s 出閘；F 睇路線，V 跟隨");
    }
    requestFrame();
    return true;
  }
  function leaveDistrict(announce = true) {
    if (!districtRoute) return;
    const previous = districtReturn;
    postRun = null;
    districtRoute = null;
    districtReturn = null;
    course = previous.course;
    world = previous.world;
    playbackRate = previous.playbackRate;
    for (const button of rateButtons) button.setAttribute("aria-pressed", String(Number(button.dataset.rate) === playbackRate));
    speed.value = previous.speed;
    player.close();
    if (previous.replay.record) {
      player.open(previous.replay.record);
      player.seek(previous.replay.time);
      player.playing = previous.replay.playing;
    }
    drawnView = null;
    lastTime = null;
    renderer?.setEnvironment(null);
    renderer?.setAtmosphere(null);
    renderer?.course(course);
    camera.setCourse(course);
    camera.preset("isometric");
    orbitName = "Isometric";
    byId("stage").classList.remove("district-active");
    document.body.classList.remove("district-mode");
    document.body.classList.remove("collection-mode");
    builder.setCourse(course);
    updateSpeed();
    if (previous.tab === "play-tab") tabs.showPlay();
    else if (previous.tab === "trials-tab") tabs.showTrials();
    else tabs.showBuild();
    updateControls();
    if (player.record) review.cursor();
    district?.reset();
    if (announce) {
      byId("district-open").focus();
      toast("已返回原本路線；進度、速度同工房設計保留咗");
    }
    byId("district-panel").parentNode.scrollTop = previous.scroll;
    requestFrame();
  }
  street = FoundryStreetPanel.mount({session: arcade, store: saves, online: () => Boolean(renderer) && !districtRoute,
    world: () => districtReturn ? districtReturn.world : world, layout: () => editor.layout, reviewing: () => Boolean(player.record),
    choose: chooseChallenge, free: freePlay, restore: restoreWorkshop, drop, retry: retryRun, follow, replay: toggleReplay,
    showPlay: () => { if (districtRoute) leaveDistrict(false); tabs.showPlay(); }});
  district = FoundryDistrictPanel.mount({active:()=>Boolean(districtRoute),scene:()=>districtScene,route:()=>districtRoute,
    environment:()=>districtEnvironment,online:()=>Boolean(renderer),enter:enterDistrict,leave:leaveDistrict,
    atmosphere:setDistrictAtmosphere,overview:districtOverview,drop,retry:retryRun,follow,world:()=>world,reviewing:()=>Boolean(player.record),
    posting:()=>(world.collection || postRun)?.state==="rolling",collection:()=>world.collection});
  postPanel = FoundryPostPanel.mount(postAction, () => {
    if (postRun?.delivered && enterDistrict(districtRoute.id === "apliu" ? "fukwa" : "apliu")) byId("post-action").focus();
  });
  collectionPanel = FoundryCollectionPanel.mount({drive:collectionAction, boost:boostCollection, select:selectCollection,
    open:()=>enterDistrict(FoundryDistrict.COLLECTION.id), post:()=>{
      if (enterDistrict("apliu")) byId("post-action").focus();
    }, leave:()=>leaveDistrict(), replay:toggleReplay});
  byId("post-feature").addEventListener("click", () => {
    if (!enterDistrict()) return;
    setDistrictAtmosphere("nov-dusk");
    byId("post-action").focus();
  });
  byId("district-open").addEventListener("click", () => {
    if (districtRoute) districtOverview(false); else enterDistrict();
  });
  startGraphics();
})();
