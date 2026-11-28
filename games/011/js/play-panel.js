(function (root) {
  "use strict";
  const common = typeof module === "object" && module.exports;
  const challenges = common ? require("./challenges.js") : root.Isobar.challenges;
  const field = common ? require("./field.js") : root.Isobar.field;
  const BEST_KEY = "isobar.challenges.v1", WELCOME_KEY = "isobar.welcome.v1";

  function mount({ doc, win, get, all, listen, state, probe, capture, prepare, restore, online, changed, resize, onWelcome = () => {}, workspaceChanged = () => {} }) {
    let session = null, task = null, snapshot = null, paused = false, focused = true;
    let storage = null, best = { training: 0, rain: 0 }, persistent = true;
    let previousFocus = null, welcomePlaying = false, saved = false;
    const welcome = get("welcome-dialog"), help = get("help-dialog");
    const menu = get("play-menu"), panel = get("play-session"), hud = get("play-hud");
    const locked = () => Boolean(session && ["active", "feedback"].includes(session.status));
    const hasTimer = () => Boolean(session && session.mode === "rain" && session.status === "active");
    const blocked = () => !online() || !focused || doc.hidden || welcome.open || help.open;
    const running = () => hasTimer() && !paused && !blocked();
    const inputBlocked = () => hasTimer() && (paused || blocked());
    const text = (id, value) => { const el = get(id); if (el.textContent !== String(value)) el.textContent = String(value); };

    try {
      storage = win.localStorage;
      const data = JSON.parse(storage && storage.getItem(BEST_KEY));
      if (data && data.version === 1) {
        for (const mode of Object.keys(best)) {
          if (Number.isInteger(data[mode]) && data[mode] >= 0 && data[mode] <= challenges.MAX_SCORE) best[mode] = data[mode];
        }
      }
      persistent = Boolean(storage);
    } catch { persistent = false; }

    function showBest() {
      text("play-best", "最高紀錄 · 觀測任務 " + best.training + " / 300 · 追雨挑戰 " + best.rain + " / 300" +
        (persistent ? " · 儲存喺呢個瀏覽器" : " · 今次頁面有效，瀏覽器未能保存"));
    }

    function saveResult() {
      if (!session || saved || !["complete", "expired"].includes(session.status)) return;
      saved = true;
      best[session.mode] = Math.max(best[session.mode], session.score);
      try {
        if (!storage) throw new Error("No storage");
        storage.setItem(BEST_KEY, JSON.stringify({ version: 1, ...best }));
        persistent = true;
      } catch { persistent = false; }
      showBest();
    }

    function observe() {
      if (!session || !probe.probing()) return null;
      const point = probe.observationPoint();
      return field.inRange(point) ? field.sample(state, point) : null;
    }

    function render() {
      const active = Boolean(session), ready = online();
      const frozen = inputBlocked();
      // A timed pause must stop aiming as well as the clock. Presets, keyboard
      // moves and side-panel sampling follow the same rule as canvas picking.
      for (const control of [...all("[data-probe]"), ...all("[data-horizon]"), ...all("[data-metric]"),
        ...["probe-toggle", "section-toggle", "section-bearing", "section-distance", "section-probe", "drift-release", "drift-inspect"].map(get)]) {
        control.disabled = frozen;
      }
      get("play-pause-cover").hidden = !frozen || !ready;
      get("play-pause-resume").hidden = !paused;
      menu.hidden = active;
      panel.hidden = !active;
      hud.hidden = !active;
      get("play-training").disabled = get("play-rain").disabled = !ready;
      get("welcome-start").disabled = !ready;
      text("play-menu-status", ready ? "沿岸揸艇測候，或者入風場用探針追蹤風眼同雨帶。" :
        "3D 圖像未能啟動。維港測候艇有航海圖視野，香港實景檔案亦可照常使用。");
      if (!active) return;
      const final = ["complete", "expired"].includes(session.status), feedback = session.status === "feedback";
      const report = challenges.summary(session), local = observe();
      const time = session.remaining === null ? "唔限時" : (session.remaining > 0 && session.remaining < 10 ?
        session.remaining.toFixed(1) : String(Math.ceil(session.remaining))) + " 秒";
      text("play-mode", challenges.MODES[session.mode].title);
      text("play-round", final ? "已完成 " + report.completed + " / 3" : "第 " + (session.round + 1) + " / 3 關");
      text("play-score", session.score + " / 300");
      text("play-time", time);
      get("play-time").dataset.urgent = String(session.remaining !== null && session.remaining <= 10 && !final);
      text("play-title", final ? report.badge : task.title);
      text("play-goal", final ? report.description : task.goal + (task.target ?
        "（目標 ≥ " + task.target.value.toFixed(task.target.metric === "rain" ? 1 : 0) + " " + task.target.unit + "）" : ""));
      text("play-feedback", session.feedback || "先移動探針，比較讀數；準備好再確認。快照已定格，可以慢慢睇清楚。");
      get("play-feedback").dataset.kind = final ? "result" : feedback ? "success" : session.feedback ? "retry" : "hint";
      text("play-hint", task.hint);
      get("play-progress").setAttribute("aria-valuenow", report.completed);
      get("play-progress").style.setProperty("--progress", report.completed / 3 * 100 + "%");
      for (const mark of all("[data-progress-step]")) {
        const i = Number(mark.dataset["progress-step"] ?? mark.dataset.progressStep);
        mark.dataset.state = i < report.completed ? "done" : i === session.round && !final ? "current" : "future";
      }
      const disabled = !ready || paused || blocked() || session.status !== "active";
      for (const id of ["play-submit", "play-hud-submit"]) {
        get(id).disabled = disabled;
        get(id).hidden = feedback || final;
        text(id, task.actionLabel);
      }
      for (const id of ["play-next", "play-hud-next"]) {
        get(id).hidden = !feedback;
        get(id).disabled = !ready || blocked();
        text(id, session.round === 2 ? "睇結算 →" : "下一關 →");
      }
      get("play-pause").hidden = get("play-hud-pause").hidden = session.mode !== "rain" || final;
      get("play-pause").disabled = get("play-hud-pause").disabled = feedback || !ready;
      text("play-pause", paused ? "繼續計時" : "暫停計時");
      text("play-hud-pause", paused ? "繼續" : "暫停");
      get("play-pause").setAttribute("aria-pressed", String(paused));
      get("play-hud-pause").setAttribute("aria-pressed", String(paused));
      get("play-retry").hidden = get("play-hud-retry").hidden = !final;
      get("play-results").hidden = !final;
      get("play-hint-toggle").hidden = final;
      if (final) get("play-hint").hidden = true;
      for (let i = 0; i < 3; i++) {
        const result = report.results[i];
        text("play-result-" + i, result ? result.title + " · " + result.points + " / 100" : "第 " + (i + 1) + " 關 · 未完成");
      }
      const waiting = session.mode === "rain" && !final && !feedback && (paused || blocked());
      text("play-timer-note", final ? "今次觀測已結束" : feedback ? "睇回饋期間唔扣時間" :
        session.mode === "training" ? "唔限時 · 重試唔扣分" : waiting ? "計時已暫停" : "按實際操作時間計時 · 模擬速度唔影響分數");
      text("play-hud-title", final ? report.badge + " · " + session.score + " 分" : task.title);
      text("play-hud-time", time + (waiting ? " · 已暫停" : feedback ? " · 等下一關" : ""));
      const reading = local ? "距風眼 " + local.km.toFixed(1) + " km · 風 " + local.wind.toFixed(0) +
        " km/h · 雨 " + local.rain.toFixed(1) + " mm/h · " + local.pressure.toFixed(0) + " hPa" : "開探針，再點圖量度";
      text("play-sample", reading);
      text("play-hud-sample", final ? report.description : reading);
      text("play-hud-goal", final ? "可以重玩，或者返回自由探索。" : feedback ? session.feedback : task.goal);
      get("play-hud-exit").hidden = false;
      get("play-panel").dataset.mode = session.mode;
      get("play-panel").dataset.status = session.status;
      saveResult();
    }

    function setupRound() {
      task = challenges.setup(session);
      if (!task) return;
      paused = false;
      get("play-hint").hidden = true;
      get("play-hint-toggle").setAttribute("aria-expanded", "false");
      prepare(task);
      render(); changed();
      get("storm-canvas").focus({ preventScroll: true });
    }

    function start(mode) {
      if (!online()) return false;
      // A replay or mode switch retains the original sandbox return point.
      if (!snapshot) snapshot = capture();
      session = challenges.create(mode); saved = false;
      setupRound();
      return true;
    }

    function stop() {
      session = null; task = null; paused = false;
      const previous = snapshot; snapshot = null;
      if (previous) restore(previous);
      render(); changed(); resize();
      const viewport = get("viewport"), expanded = doc.fullscreenElement === viewport || viewport.classList.contains("is-expanded");
      get(expanded ? "storm-canvas" : "play-training").focus({ preventScroll: true });
    }

    function submit() {
      if (!session || session.status !== "active" || paused || blocked()) return;
      const result = challenges.submit(session, state, probe.probing() ? probe.observationPoint() : null);
      if (result.code === "state-changed") prepare(task);
      render(); changed();
      if (result.advanceable) get("play-hud-next").focus({ preventScroll: true });
    }

    function next() {
      if (!online() || blocked() || !challenges.advance(session)) return;
      if (session.status === "active") setupRound();
      else { render(); changed(); get("play-hud-retry").focus({ preventScroll: true }); }
    }

    function togglePause() {
      if (!hasTimer() || !online()) return;
      paused = !paused;
      render(); changed();
    }

    function update(seconds) {
      const expired = challenges.tick(session, seconds, running());
      render();
      if (expired) changed();
    }

    function setWorkspace(advanced) {
      doc.body.dataset.workspace = advanced ? "advanced" : "basic";
      get("workspace-toggle").setAttribute("aria-expanded", String(advanced));
      text("workspace-toggle", advanced ? "收起進階儀器 ↑" : "探索進階儀器 ↗");
      workspaceChanged(advanced);
      resize();
    }

    function markWelcome() {
      try { if (storage) storage.setItem(WELCOME_KEY, "seen"); } catch { /* Tutorial always remains available. */ }
    }

    function openWelcome() {
      if (welcome.open) return;
      if (help.open) help.close();
      previousFocus = doc.activeElement;
      welcomePlaying = state.playing;
      state.playing = false;
      text("welcome-start", locked() ? "繼續目前任務 →" : "開始觀測員任務 →");
      welcome.showModal();
      get("welcome-start").focus();
      onWelcome();
      changed(); render();
    }

    listen(get("play-training"), "click", () => start("training"));
    listen(get("play-rain"), "click", () => start("rain"));
    for (const id of ["play-retry", "play-hud-retry"]) listen(get(id), "click", () => start(session.mode));
    for (const id of ["play-submit", "play-hud-submit"]) listen(get(id), "click", submit);
    for (const id of ["play-next", "play-hud-next"]) listen(get(id), "click", next);
    for (const id of ["play-pause", "play-hud-pause"]) listen(get(id), "click", togglePause);
    listen(get("play-pause-resume"), "click", togglePause);
    for (const id of ["play-exit", "play-hud-exit"]) listen(get(id), "click", stop);
    listen(get("play-hint-toggle"), "click", () => {
      get("play-hint").hidden = !get("play-hint").hidden;
      get("play-hint-toggle").setAttribute("aria-expanded", String(!get("play-hint").hidden));
    });
    listen(get("workspace-toggle"), "click", () => setWorkspace(doc.body.dataset.workspace !== "advanced"));
    listen(get("tutorial-open"), "click", openWelcome);
    listen(get("harbour-open"), "click", () => { openWelcome(); get("harbour-start").focus({ preventScroll: true }); });
    listen(get("welcome-close"), "click", () => welcome.close());
    listen(get("welcome-explore"), "click", () => { welcome.close(); if (session) stop(); });
    listen(get("welcome-start"), "click", () => {
      const resume = locked(); welcome.close(); if (!resume) start("training");
    });
    listen(welcome, "close", () => {
      markWelcome();
      if (!locked()) state.playing = welcomePlaying && online();
      if (previousFocus) previousFocus.focus({ preventScroll: true });
      changed(); render();
    });
    listen(win, "blur", () => { focused = false; changed(); render(); });
    listen(win, "focus", () => { focused = true; changed(); render(); });

    function initialize() {
      showBest(); render(); setWorkspace(false);
      let seen = false;
      try { seen = storage && storage.getItem(WELCOME_KEY) === "seen"; } catch { /* Treat blocked storage as first visit. */ }
      if (!seen) openWelcome();
    }

    return { initialize, start, stop, update, render, running, locked, hasTimer, inputBlocked, togglePause, openWelcome,
      isPaused: () => paused || blocked(), session: () => session, setWorkspace };
  }

  const api = { mount, BEST_KEY, WELCOME_KEY };
  if (common) module.exports = api;
  else (root.Isobar ||= {}).playPanel = api;
})(globalThis);
