"use strict";

(function () {
  const cube = TwistCube;
  const session = new TwistSession.Session();
  const orbit = new TwistMath.Orbit();
  const byId = id => document.getElementById(id);
  const canvas = byId("cube-canvas"), stage = byId("stage"), guide = byId("guide");
  const speed = byId("speed"), solveButton = byId("solve");
  const { formatMove } = TwistNotation;
  const faceNames = { U: "上", R: "右", F: "前", D: "下", L: "左", B: "後" };
  const faceButtons = new Map();
  let turnSuffix = "";
  let stickerLetters = false;
  let renderer = null;
  let cubeSky = [1,0,0], cubeSun;
  let frameId = null, previousTime = null, sizeChanged = true, dirty = true;
  let shownRevision = -1;
  let playroom = null, world = null;
  let storage;
  try { storage = window.localStorage; } catch { /* Local-file storage can be restricted. */ }
  const planner = createTwistPlanner(session, changed);
  const updateTimeline = bindTwistTimeline(session, byId, changed);
  const updateEditor = bindTwistEditor(session, byId, changed, focusPuzzle);
  const net = bindTwistNet(session, byId, turnFace, invalidate, () => !playroom || playroom.acceptsTurns);
  const updateTrials = bindTwistTrials(session, byId, changed, focusPuzzle, storage);
  const updateCoach = bindTwistCoach(session, byId, changed, focusPuzzle, net.selectPiece);
  const updateCheckpoints = bindTwistCheckpoints(session, byId, storage, (moves, name) => {
    replacePosition(moves, name);
    focusPuzzle();
  });
  const feedback = createTwistFeedback(byId, storage);
  const rollDialog = byId("roll-dialog");
  const streetRoll = bindTwistRoll(byId, {
    storage, turn: feedback.turn, stamp: feedback.stamp, chime: feedback.chime, trialActive: () => session.trialActive,
    onOpen() {
      if (frameId !== null) window.cancelAnimationFrame(frameId);
      frameId = previousTime = null;
    },
    onClose: resized
  });
  playroom = bindTwistPlayroom(session, byId, {
    storage, changed, focusPuzzle, feedback, loadPosition, setModifier, playMove,
    getModifier: () => turnSuffix,
    cancelPlanning: () => planner.release(),
    onLevelChange: id => world?.followLevel(id)
  });
  world = bindTwistWorld(byId, {
    openLevel: id => playroom.selectLevel(id),
    isTrialActive: () => session.trialActive,
    onSky(sky, repaint) {
      cubeSky = [sky.daylight, sky.warmth, sky.cloud];
      cubeSun = sky.sun || undefined;
      streetRoll.setSky(sky);
      if (repaint && renderer) invalidate();
    },
    notify: message => feedback.notify(message)
  });

  function focusPuzzle() {
    const target = byId("render-error").hidden ? canvas : byId("cube-net");
    target.focus();
  }

  function makeSwatch() {
    const swatch = document.createElement("span");
    swatch.className = "swatch";
    swatch.setAttribute("aria-hidden", "true");
    return swatch;
  }

  function playMove(move) {
    if (playroom && !playroom.beforeTurn(move)) return;
    if (session.manual(move)) {
      feedback.turn();
      changed();
    } else if (session.mode === "manual") feedback.notify("排隊已滿，等一陣再扭；最多保留 4 步。");
  }
  function turnFace(face, reverse) {
    playMove(face + (turnSuffix || (reverse ? "'" : "")));
  }

  function updateTurnButtons() {
    byId("prime").setAttribute("aria-pressed", String(turnSuffix === "'"));
    byId("half").setAttribute("aria-pressed", String(turnSuffix === "2"));
    for (const [face, button] of faceButtons) {
      const move = face + turnSuffix;
      button.lastElementChild.textContent = formatMove(move);
      button.title = face + " · " + faceNames[face] + "面 · " +
        (turnSuffix === "2" ? "半轉 180°" : turnSuffix === "'" ? "逆時針 90°" : "順時針 90°");
      button.setAttribute("aria-label", button.title);
    }
  }
  function setModifier(suffix) {
    turnSuffix = suffix;
    updateTurnButtons();
    net.refresh(turnSuffix);
  }
  function toggleModifier(suffix) { setModifier(turnSuffix === suffix ? "" : suffix); }

  for (const face of cube.FACES) {
    const spec = cube.FACE[face], button = document.createElement("button");
    button.className = "face-button";
    button.setAttribute("data-face", face);
    button.style.setProperty("--face", spec.color);
    const direction = document.createElement("small");
    direction.className = "face-direction";
    direction.textContent = faceNames[face];
    button.append(makeSwatch(), direction, document.createElement("span"));
    button.addEventListener("click", event => turnFace(face, event.shiftKey));
    byId("face-grid").append(button);
    faceButtons.set(face, button);

    const entry = document.createElement("span"), letter = document.createElement("b");
    entry.className = "guide-face";
    entry.style.setProperty("--face", spec.color);
    letter.textContent = face;
    entry.append(makeSwatch(), letter, faceNames[face] + "面");
    byId("guide-faces").append(entry);
  }
  updateTurnButtons();

  function refresh() {
    if (shownRevision === session.revision) return;
    shownRevision = session.revision;
    const mode = session.mode, playing = session.playing;
    const idleState = playroom?.label || (session.trialActive ? (session.trial.startedAt === null ? "觀察中" : "計時中") :
      (session.solved ? "已還原" : "未還原"));
    const state = { idle: idleState, planning: "計算中", manual: "轉動中",
      undo: "撤銷中", scrambling: "打亂中", solving: session.paused ? "已暫停" : "還原中",
      algorithm: session.paused ? "已暫停" : "示範中" }[mode];
    byId("puzzle-state").textContent = state;
    byId("state-dot").className = "state-dot" + (mode !== "idle" || session.trialActive ? " working" : session.solved ? " solved" : "");
    byId("turn-count").textContent = String(session.history.length).padStart(2, "0");
    byId("last-turn").textContent = session.history.length ? formatMove(session.history.at(-1)) : "—";
    byId("solve-label").textContent = playing ? (session.paused ? "繼續" : "暫停") : mode === "planning" ? "搵緊路線…" : "自動還原";
    byId("solve-icon").setAttribute("href", playing && !session.paused ? "#i-pause" : "#i-play");
    solveButton.disabled = !playing && (!session.canStartSequence || session.solved);
    byId("scramble").disabled = !session.canStartSequence;
    byId("undo").disabled = !session.canStartSequence || !session.history.length;
    speed.disabled = session.trialActive || session.exerciseActive;
    byId("speed-value").textContent = session.trialActive ? "比賽固定速度" : session.exerciseActive ? "手動固定速度" : session.speed + "×";
    const acceptsTurns = (mode === "idle" || mode === "manual") && (!playroom || playroom.acceptsTurns);
    for (const [face, button] of faceButtons) {
      button.disabled = !acceptsTurns;
      button.classList.toggle("suggested", playroom?.suggestedMove?.[0] === face);
      button.classList.toggle("turning", session.active?.face === face && mode === "manual");
    }
    updateTimeline();
    updateEditor();
    net.refresh(turnSuffix);
    updateTrials();
    updateCoach();
    updateCheckpoints();
    playroom?.refresh();
    world?.refresh();
    streetRoll.refresh();
    updateCue();
    for (const button of byId("cube-net").children) button.disabled = !acceptsTurns;
    const pending = mode === "manual" ? session.plan.length - session.cursor : 0;
    byId("pending-turns").textContent = pending ? "轉緊 " + formatMove(session.active.move) + " · 排隊 " + (pending - 1) + " 步" : "準備好";
    const announcement = "方塊狀態：" + state + "。";
    if (byId("announcement").textContent !== announcement) byId("announcement").textContent = announcement;
  }
  function updateCue() {
    const cue = playroom?.suggestedMove, el = byId("cube-cue");
    el.hidden = !cue || session.mode !== "idle" || !byId("render-error").hidden;
    if (el.hidden) return;
    byId("cube-cue-move").textContent = formatMove(cue);
    byId("cube-cue-action").textContent = faceNames[cue[0]] + "面 " +
      (cue.endsWith("2") ? "半轉 180°" : cue.endsWith("'") ? "逆時針 ↺" : "順時針 ↻");
  }

  const axes = ["x", "y", "z"].map(axis => {
    const group = byId("axis-" + axis);
    return { line: group.querySelector("line"), label: group.querySelector("text") };
  });
  function updateAxes(view) {
    axes.forEach(({ line, label }, index) => {
      const x = view[index * 4], y = -view[index * 4 + 1];
      line.setAttribute("x1", 31);
      line.setAttribute("y1", 32);
      line.setAttribute("x2", 31 + x * 18);
      line.setAttribute("y2", 32 + y * 18);
      label.setAttribute("x", 31 + x * 26);
      label.setAttribute("y", 32 + y * 26);
    });
  }

  function schedule() {
    if (frameId === null && !document.hidden && !rollDialog.open) frameId = window.requestAnimationFrame(frame);
  }
  function invalidate() {
    dirty = true;
    schedule();
  }
  function changed() {
    refresh();
    invalidate();
  }
  function frame(time) {
    frameId = null;
    const elapsed = previousTime === null ? 0 : Math.min(80, Math.max(0, time - previousTime));
    previousTime = time;
    const wasSolved = session.solved, wasMode = session.mode;
    const turning = session.tick(elapsed), orbiting = orbit.step(elapsed);
    playroom?.observe();
    if (!wasSolved && session.solved && wasMode === "manual" && session.mode === "idle" && !session.exerciseActive && !session.trial) {
      feedback.celebrate("六面都對齊！試吓街站闖關，或者再挑戰一局。");
    }
    if (renderer && (dirty || sizeChanged || turning || orbiting)) {
      if (sizeChanged) renderer.resize(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio);
      const camera = orbit.frame(canvas.width / canvas.height);
      const suggested = playroom?.suggestedMove;
      renderer.draw(session.pieces, session.active, camera, stickerLetters, net.trackedPiece,
        suggested && cube.FACE[suggested[0]], cubeSky, cubeSun);
      if (dirty || sizeChanged || orbiting) updateAxes(camera.view);
    }
    dirty = false;
    sizeChanged = false;
    refresh();
    if ((session.active && !session.paused) || orbiting) schedule();
    else previousTime = null;
  }
  function resized() {
    sizeChanged = true;
    invalidate();
  }
  window.addEventListener("resize", resized);
  if ("ResizeObserver" in window) new ResizeObserver(resized).observe(stage);
  document.addEventListener("visibilitychange", () => {
    if (frameId !== null) window.cancelAnimationFrame(frameId);
    frameId = previousTime = null;
    if (!document.hidden) resized();
  });

  function renderError(message) {
    renderer = null;
    byId("sticker-letters").disabled = byId("explode-view").disabled = true;
    byId("render-error-text").textContent = message;
    byId("render-error").hidden = false;
    updateCue();
    byId("advanced-tools").open = true;
  }
  function initializeGraphics() {
    try {
      renderer = new TwistRenderer(canvas, session.pieces);
      byId("sticker-letters").disabled = byId("explode-view").disabled = false;
      byId("render-error").hidden = true;
      updateCue();
      resized();
    } catch {
      renderError("WebGL 未能啟動。請開啟瀏覽器嘅硬件加速（hardware acceleration）再重開；亦可以用六面圖同轉面按鈕繼續教學、闖關同拼色。");
    }
  }
  canvas.addEventListener("webglcontextlost", event => {
    event.preventDefault();
    renderError("3D 畫面暫時斷開，正在重新連接（reconnect）。方塊位置仍然保留；可以用六面圖繼續玩。");
  });
  canvas.addEventListener("webglcontextrestored", initializeGraphics);
  byId("explode-view").addEventListener("click", () => {
    const expanded = !orbit.goal.spread;
    orbit.setExploded(expanded, window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
    byId("explode-view").setAttribute("aria-pressed", String(expanded));
    invalidate();
  });
  byId("sticker-letters").addEventListener("click", () => {
    stickerLetters = !stickerLetters;
    byId("sticker-letters").setAttribute("aria-pressed", String(stickerLetters));
    invalidate();
  });
  bindTwistViewport(canvas, orbit, (face, reverse) => {
    if (renderer) turnFace(face, reverse);
  }, invalidate, hit => {
    if (renderer && !session.active?.progress) net.trackHit(hit);
  });

  function toggleSolve() {
    if (session.playing) {
      session.togglePause();
      changed();
    } else if (!playroom.locked) planner.request();
  }
  function scramble() { if (session.scramble()) changed(); }
  function undo() { if (session.undo()) changed(); }
  byId("scramble").addEventListener("click", scramble);
  solveButton.addEventListener("click", toggleSolve);
  byId("undo").addEventListener("click", undo);
  function loadPosition(moves, label) {
    planner.release();
    session.load(moves, label);
  }
  function replacePosition(moves, label) {
    playroom?.leave(false);
    loadPosition(moves, label);
    changed();
  }
  byId("reset-cube").addEventListener("click", () => replacePosition([], "Free play"));
  byId("prime").addEventListener("click", () => toggleModifier("'"));
  byId("half").addEventListener("click", () => toggleModifier("2"));
  speed.addEventListener("input", () => {
    const index = Number(speed.value), value = TwistSession.SPEEDS[index];
    session.setSpeed(value);
    speed.setAttribute("aria-valuetext", value + " 倍");
    speed.style.setProperty("--fill", 100 * index / (TwistSession.SPEEDS.length - 1) + "%");
    changed();
  });

  function resetView() { orbit.reset(); invalidate(); }
  byId("reset-view").addEventListener("click", resetView);
  function expandView(expanded) {
    stage.classList.toggle("expanded", expanded);
    document.body.classList.toggle("expanded-view", expanded);
    const button = byId("expand-view");
    button.setAttribute("aria-pressed", String(expanded));
    button.setAttribute("aria-label", expanded ? "縮返遊戲畫面" : "放大遊戲畫面");
    button.title = expanded ? "縮返遊戲畫面（Esc）" : "放大遊戲畫面";
    byId("expand-icon").setAttribute("href", expanded ? "#i-shrink" : "#i-expand");
    if (expanded) canvas.focus({ preventScroll: true });
    else button.focus({ preventScroll: true });
    resized();
  }
  byId("expand-view").addEventListener("click", () => expandView(!stage.classList.contains("expanded")));
  byId("net-shortcut").addEventListener("click", event => {
    event.preventDefault();
    if (stage.classList.contains("expanded")) expandView(false);
    byId("advanced-tools").open = true;
    byId("cube-net").focus();
  });
  byId("show-net").addEventListener("click", () => {
    byId("advanced-tools").open = true;
    byId("cube-net").focus();
  });
  byId("nav-practice").addEventListener("click", () => { byId("advanced-tools").open = true; });
  byId("nav-simulator").addEventListener("click", () => focusPuzzle());
  byId("guide-open").addEventListener("click", () => guide.showModal());
  byId("guide-close").addEventListener("click", () => guide.close());
  guide.addEventListener("click", event => {
    if (event.target !== guide) return;
    const box = guide.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) guide.close();
  });

  document.addEventListener("keydown", event => {
    if (guide.open || rollDialog.open || event.defaultPrevented || event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return;
    if (stage.classList.contains("expanded")) {
      if (event.key === "Escape") { event.preventDefault(); expandView(false); return; }
      if (event.key === "Tab") {
        const end = byId(byId("render-error").hidden ? "expand-view" : "net-shortcut");
        if (event.shiftKey && event.target === canvas) { event.preventDefault(); end.focus(); }
        if (!event.shiftKey && event.target === end) { event.preventDefault(); canvas.focus(); }
        return;
      }
    }
    if (event.target.isContentEditable || event.target.closest("input, textarea, select")) return;
    const key = event.key.toUpperCase();
    let action;
    if (cube.FACES.includes(key)) action = () => turnFace(key, event.shiftKey);
    else if (key === "2") action = () => toggleModifier("2");
    else if (key === "S") action = scramble;
    else if (key === "Z") action = undo;
    else if (key === "HOME") action = resetView;
    else if (key === " " && !event.target.closest("button, a, summary")) action = toggleSolve;
    else return;
    event.preventDefault();
    if (!event.repeat) action();
  });

  initializeGraphics();
  playroom.initialize();
  changed();
})();
