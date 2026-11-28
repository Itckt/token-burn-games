"use strict";

// Owns learning/challenge state. The cube remains the single source of truth;
// goals are evaluated after integer turns commit, never from animation angles.
function bindTwistPlayroom(session, byId, options) {
  const { storage, changed, focusPuzzle, loadPosition, setModifier, getModifier, playMove, feedback } = options;
  const arcade = TwistArcade, progress = new arcade.Progress(storage);
  const selector = byId("challenge-level");
  const faces = { U: "上", R: "右", F: "前", D: "下", L: "左", B: "後" };
  const lessons = [
    { move: "R", title: "先試右面 R", text: "R 係右面。正對嗰一面睇，順時針轉 90 度。撳下面亮起嘅 R，或者直接按鍵盤 R。" },
    { move: "R'", title: "逆轉就返到原位", text: "R′ 係反方向 90 度。已幫你揀好「逆時針」；再撳 R，睇吓六面係咪對返齊。" },
    { move: "U2", title: "一次半轉 U2", text: "U 係上面，2 代表 180 度。已揀好「半轉 2」；撳 U2。轉半圈都只計一步。" },
    { move: "U2", title: "再半轉，完成！", text: "再做一次 U2 就返原位。想睇下面？拖曳方塊只會轉視角，唔會整亂個局。" }
  ];
  let mode = "free", selected = arcade.LEVELS.route[0], attempt = null, tour = null;
  let remembered = { route: arcade.LEVELS.route[0].id, pattern: arcade.LEVELS.pattern[0].id };

  const starText = number => "★".repeat(number) + "☆".repeat(3 - number);
  function announceChange() { session.revision++; changed(); }
  function markTourSeen() {
    try { storage?.setItem("twistlab.tour.v1", "done"); } catch { /* Replay remains available. */ }
  }
  function moveText(move) {
    const { face, turns } = TwistCube.describe(move);
    return faces[face] + "面" + (turns === 2 ? "半轉 180°" : turns < 0 ? "逆時針 90°" : "順時針 90°");
  }

  function clearExercise() {
    options.cancelPlanning?.();
    session.exercise = null;
    session.clearPlan();
    session.revision++;
  }
  // Returning to free play restores the position borrowed for the lesson.
  // Leaving a challenge keeps the last completed turn and drops pending input.
  function leave(restore = true) {
    if (tour) {
      markTourSeen();
      if (restore) {
        loadPosition(tour.saved.moves, tour.saved.source);
        setModifier(tour.saved.modifier);
      } else setModifier("");
    } else setModifier("");
    tour = null;
    attempt = null;
    mode = "free";
    clearExercise();
  }

  function renderOptions() {
    selector.replaceChildren();
    for (const level of arcade.LEVELS[mode] || []) {
      const option = document.createElement("option");
      const best = progress.get(level.id);
      option.value = level.id;
      option.textContent = level.title + (best ? "  " + starText(best.stars) : "");
      selector.append(option);
    }
    selector.value = selected.id;
  }
  function renderTarget() {
    const target = arcade.targetFacelets(selected), net = byId("target-net");
    net.replaceChildren();
    if (mode !== "pattern" || !target) return;
    for (const face of ["U", "L", "F", "R", "B", "D"]) {
      const group = document.createElement("div");
      group.className = "target-face";
      group.style.gridArea = face;
      group.setAttribute("data-face", face);
      group.title = face + " · " + faces[face] + "面";
      for (const letter of target[face]) {
        const tile = document.createElement("span");
        tile.textContent = letter;
        tile.style.setProperty("--face", TwistCube.FACE[letter].color);
        group.append(tile);
      }
      net.append(group);
    }
    net.setAttribute("aria-label", "目標六面圖。" + TwistCube.FACES.map(face =>
      face + "面由上至下：" + target[face].join(" ")).join("；"));
  }

  function selectMode(next, id) {
    if (session.trialActive) { feedback.notify("先結束計時賽，再揀另一種玩法。"); return; }
    leave(true);
    if (next === "free") { announceChange(); focusPuzzle(); return; }
    mode = next;
    selected = arcade.getLevel(id || remembered[next]);
    remembered[next] = selected.id;
    loadPosition(selected.setup, selected.title);
    session.exercise = { kind: "preview" };
    renderOptions();
    renderTarget();
    options.onLevelChange?.(selected.id);
    announceChange();
  }
  function begin(id = selected.id) {
    if (session.trialActive) return;
    const level = arcade.getLevel(id);
    leave(false);
    mode = level.mode;
    selected = level;
    remembered[mode] = level.id;
    loadPosition(level.setup, level.title);
    const lock = { kind: "arcade" };
    session.exercise = lock;
    attempt = { lock, turns: 0, hints: 0, lastLength: session.history.length, hint: null, won: false, earned: 0 };
    renderOptions();
    renderTarget();
    options.onLevelChange?.(selected.id);
    announceChange();
    focusPuzzle();
  }

  function startTour() {
    if (session.trialActive) { feedback.notify("先結束計時賽，再開始新手教學。"); return; }
    const saved = tour?.saved || { moves: session.history.slice(), source: session.source, modifier: getModifier() };
    leave(false);
    loadPosition([], "新手教學");
    const lock = { kind: "tutorial" };
    session.exercise = lock;
    tour = { saved, lock, step: 0, lastLength: 0, done: false };
    setModifier("");
    announceChange();
    focusPuzzle();
  }

  function observe() {
    if (tour && !tour.done && session.exercise === tour.lock && session.history.length > tour.lastLength) {
      tour.lastLength = session.history.length;
      tour.step++;
      session.clearPlan();
      if (tour.step === lessons.length) {
        tour.done = true;
        setModifier("");
        markTourSeen();
        feedback.celebrate("四步完成！你識讀 R、R′ 同 U2 啦。");
      } else setModifier(lessons[tour.step].move.slice(1));
      session.revision++;
    }
    if (!attempt || attempt.won || session.exercise !== attempt.lock) return;
    const completed = session.history.length - attempt.lastLength;
    if (completed <= 0) return;
    attempt.turns += completed;
    attempt.lastLength = session.history.length;
    attempt.hint = null;
    if (arcade.evaluate(session.pieces, selected).won) {
      attempt.won = true;
      attempt.earned = arcade.stars(selected, attempt.turns, attempt.hints);
      progress.record(selected.id, attempt.earned, attempt.turns);
      // Discard queued inputs at the first winning committed position.
      session.clearPlan();
      session.revision++;
      renderOptions();
      feedback.celebrate(selected.title + "過關！ " + starText(attempt.earned));
    }
  }

  function beforeTurn(move) {
    if (tour) {
      if (tour.done) { feedback.notify("教學完成！撳「去第一關」繼續玩。"); return false; }
      if (session.mode !== "idle") return false;
      const expected = lessons[tour.step].move;
      if (move !== expected) {
        feedback.notify("呢一步試 " + TwistNotation.formatMove(expected) + "：" + moveText(expected) + "。");
        return false;
      }
      return true;
    }
    if (mode === "free") return true;
    if (!attempt || attempt.won) {
      feedback.notify(attempt?.won ? "過關啦！去下一站，或者再試呢關。" : "撳「開檔挑戰」，先開始計步。");
      return false;
    }
    return true;
  }

  function showHint() {
    if (!attempt || attempt.won || session.mode !== "idle") return;
    try {
      const route = arcade.hint(session.pieces, selected, session.history);
      if (!route.length) return;
      attempt.hint = route[0];
      attempt.hints++;
      setModifier(route[0].slice(1));
      announceChange();
    } catch { feedback.notify("提示暫時用唔到，可以再試呢關。"); }
  }

  function refresh() {
    const hasTour = !!tour;
    byId("tour-card").hidden = !hasTour;
    byId("tour-start").disabled = session.trialActive;
    for (const name of ["free", "route", "pattern"]) {
      byId("mode-" + name).setAttribute("aria-pressed", String(mode === name));
      byId("mode-" + name).disabled = session.trialActive;
    }
    if (hasTour) {
      const lesson = lessons[Math.min(tour.step, lessons.length - 1)];
      byId("tour-step").textContent = tour.done ? "新手跟住做 · 4 / 4 完成" : "新手跟住做 · " + (tour.step + 1) + " / 4";
      byId("tour-title").textContent = tour.done ? "識扭啦，去街站試身手。" : lesson.title;
      byId("tour-copy").textContent = tour.done ? "記住：面名跟中心格，方向要正對嗰一面睇。第一關只需要一轉，試吓自己做。" : lesson.text;
      byId("tour-action").textContent = tour.done ? "去第一關 →" : "試吓 " + TwistNotation.formatMove(lesson.move);
      byId("tour-action").disabled = session.mode !== "idle";
      byId("tour-exit").textContent = tour.done ? "返回原位練習" : "略過，返回原位";
    }
    const isGame = mode !== "free";
    byId("challenge-toolbar").hidden = !isGame;
    byId("pattern-preview").hidden = mode !== "pattern";
    byId("challenge-result").hidden = !attempt?.won;
    byId("challenge-hint-text").hidden = !attempt?.hint;
    if (!isGame) {
      byId("challenge-eyebrow").textContent = hasTour ? "四小步 · 跟住做就識" : "慢慢扭，冇時間限制";
      byId("challenge-title").textContent = hasTour ? "第一次玩？由四小步開始。" : "自由練習，想點扭都得。";
      byId("challenge-description").textContent = hasTour ? "睇操作台嘅提示，試做順轉、逆轉同半轉。唔啱嘅動作會提醒你，唔會整亂個局。" :
        "點一面轉一格；拖曳只轉視角。打亂再試，或者慢播自動還原，睇清楚每一步。";
      byId("challenge-progress").textContent = hasTour ? "完成後試「街站闖關」；略過會返回教學前嘅位置。" : "想有個小目標？揀「街站闖關」或者「霓虹拼色」。";
      return;
    }
    const result = arcade.evaluate(session.pieces, selected), best = progress.get(selected.id);
    const completed = arcade.LEVELS[mode].filter(level => progress.get(level.id)).length;
    byId("challenge-eyebrow").textContent = selected.eyebrow + " · 已完成 " + completed + " / " + arcade.LEVELS[mode].length;
    byId("challenge-title").textContent = selected.title;
    byId("challenge-description").textContent = selected.description;
    const units = result.total === 4 ? "條邊連同側色" : "格";
    byId("challenge-progress").textContent = "已對齊 " + result.matched + " / " + result.total + " " + units +
      " · 三星參考 ≤ " + selected.par + " 步 · 用提示仍可過關，今局最多一星";
    byId("challenge-turns").textContent = attempt?.turns ?? 0;
    byId("challenge-stars").textContent = best ? starText(best.stars) : "☆☆☆";
    byId("challenge-stars").setAttribute("aria-label", best ? "最佳 " + best.stars + " 星，" + best.turns + " 步" : "未完成呢一站");
    byId("challenge-start").hidden = !!attempt;
    byId("challenge-retry").hidden = !attempt;
    byId("challenge-hint").hidden = !attempt || attempt.won;
    byId("challenge-hint").disabled = session.mode !== "idle";
    byId("challenge-apply").hidden = !attempt?.hint || attempt.won;
    byId("challenge-apply").disabled = session.mode !== "idle";
    const index = arcade.LEVELS[mode].indexOf(selected), hasNext = index < arcade.LEVELS[mode].length - 1;
    byId("challenge-next").hidden = !attempt?.won || !hasNext;
    if (attempt?.hint) {
      const move = TwistNotation.formatMove(attempt.hint);
      byId("challenge-hint-text").textContent = "下一步 " + move + "：" + moveText(attempt.hint) + "。方向已幫你揀好，撳亮起嘅面或者「試 " + move + "」。";
      byId("challenge-apply").textContent = "試 " + move;
    }
    if (attempt?.won) {
      byId("challenge-result").textContent = starText(attempt.earned) + " 過關！用了 " + attempt.turns + " 步" +
        (attempt.hints ? "，用過提示。" : "，冇用提示。") + (hasNext ? " 下一站等緊你。" : " 呢條路線完成，可以重玩衝三星！") +
        (progress.memoryOnly ? " 紀錄暫時只留喺今次開啟。" : " 最佳紀錄已留喺呢部裝置。");
    }
  }

  for (const name of ["free", "route", "pattern"]) byId("mode-" + name).addEventListener("click", () => selectMode(name));
  selector.addEventListener("change", () => selectMode(mode, selector.value));
  byId("challenge-start").addEventListener("click", () => begin());
  byId("challenge-retry").addEventListener("click", () => begin());
  byId("challenge-exit").addEventListener("click", () => selectMode("free"));
  byId("challenge-hint").addEventListener("click", showHint);
  byId("challenge-apply").addEventListener("click", () => { if (attempt?.hint) playMove(attempt.hint); });
  byId("challenge-next").addEventListener("click", () => {
    if (!attempt?.won) return;
    const next = arcade.LEVELS[mode][arcade.LEVELS[mode].indexOf(selected) + 1];
    if (next) begin(next.id);
  });
  byId("tour-start").addEventListener("click", startTour);
  byId("tour-retry").addEventListener("click", startTour);
  byId("tour-action").addEventListener("click", () => {
    if (!tour) return;
    if (tour.done) begin(arcade.LEVELS.route[0].id);
    else playMove(lessons[tour.step].move);
  });
  byId("tour-exit").addEventListener("click", () => { leave(true); announceChange(); focusPuzzle(); });
  window.addEventListener("storage", event => {
    if (progress.sync(event.key).length) { if (mode !== "free") renderOptions(); announceChange(); }
  });
  return {
    refresh, observe, beforeTurn, leave,
    selectLevel(id) {
      if (session.trialActive) return false;
      const level = arcade.getLevel(id);
      selectMode(level.mode, level.id);
      focusPuzzle();
      return true;
    },
    get locked() { return !!tour || mode !== "free"; },
    get acceptsTurns() { return tour ? !tour.done : mode === "free" || !!attempt && !attempt.won; },
    get suggestedMove() { return tour && !tour.done ? lessons[tour.step].move : attempt?.hint ?? null; },
    get label() { return tour ? "新手練習" : mode !== "free" ? attempt?.won ? "過關！" : attempt ? "挑戰中" : "準備開檔" : null; },
    initialize() {
      let seen = false;
      try { seen = storage?.getItem("twistlab.tour.v1") === "done"; } catch { /* First-time tutorial still works. */ }
      if (!seen) startTour();
      else refresh();
    }
  };
}
