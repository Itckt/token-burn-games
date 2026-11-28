"use strict";

function bindTwistTrials(session, byId, changed, focusPuzzle, storage) {
  const input = byId("trial-code"), start = byId("trial-start"), end = byId("trial-end");
  const status = byId("trial-status"), daily = byId("trial-daily");
  const clock = byId("trial-time"), stageClock = byId("trial-stage-time");
  const records = new TwistTrials.Records(storage);
  let draft, best, message, recorded = null, interval = null;

  function updateClock() {
    const elapsed = session.trial?.code === draft?.code ? session.trialElapsed() : 0;
    const value = TwistTrials.formatTime(elapsed);
    if (clock.textContent !== value) clock.textContent = stageClock.textContent = value;
  }
  function syncClock() {
    updateClock();
    const running = session.trialActive && session.trial.startedAt !== null && !document.hidden;
    if (running && interval === null) interval = window.setInterval(updateClock, 50);
    if (!running && interval !== null) {
      window.clearInterval(interval);
      interval = null;
    }
  }

  function refresh() {
    const trial = session.trial && session.trial.code === draft?.code ? session.trial : null;
    const active = session.trialActive, finished = trial && trial.finishedAt !== null;
    if (finished && trial !== recorded) {
      best = records.record(trial.code, session.trialElapsed(), trial.turns);
      recorded = trial;
    }
    input.disabled = daily.disabled = active || session.exerciseActive;
    start.hidden = active;
    start.disabled = !draft || !session.canStartSequence;
    start.textContent = finished ? "再挑戰一次" : "開始計時賽";
    end.hidden = !active;
    byId("trial-stage").hidden = !trial;
    byId("view-label").hidden = !!trial;
    if (trial) byId("trial-stage-code").textContent = trial.code;
    byId("trial-turns").textContent = trial?.turns ?? 0;
    byId("trial-best").textContent = best ? TwistTrials.formatTime(best.ms) : "—";
    byId("trial-best-turns").textContent = best ? best.turns + " 步" : "";
    let note = message;
    if (session.exerciseActive) note = "先完成或離開目前嘅教學／挑戰，再開始計時賽。";
    else if (finished) note = "六面還原！再玩同一代碼，挑戰自己個紀錄。";
    else if (active) note = trial.startedAt === null ? "慢慢觀察；你手動轉第一步先開始計時。" :
      "計緊時間。結束計時賽會保留最後完成嘅一轉，返回自由練習。";
    if (status.textContent !== note) status.textContent = note;
    syncClock();
  }

  function readCode() {
    if (session.trialActive || session.exerciseActive) return;
    try {
      draft = TwistTrials.parseCode(input.value);
      message = "用 " + draft.length + " 步打亂嘅固定開局。";
    } catch {
      draft = null;
      message = "格式：1–20 步數、連字號，再加 1–16 個英文字母或數字，例如 3-HKBU。";
    }
    best = draft ? records.best(draft.code) : null;
    input.setAttribute("aria-invalid", String(!draft));
    refresh();
  }
  input.addEventListener("input", readCode);
  daily.addEventListener("click", () => {
    if (session.trialActive || session.exerciseActive) return;
    input.value = TwistTrials.dailyCode();
    readCode();
  });
  function begin() {
    if (!session.canStartSequence) return;
    readCode();
    if (!draft || !session.startTrial(draft.code)) return;
    input.value = draft.code;
    changed();
    focusPuzzle();
  }
  start.addEventListener("click", begin);
  input.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.isComposing && !event.ctrlKey && !event.altKey && !event.metaKey) {
      event.preventDefault();
      begin();
    }
  });
  end.addEventListener("click", () => {
    if (session.endTrial()) {
      message = "計時賽已結束，可以由而家嘅位置繼續練習。";
      changed();
      start.focus();
    }
  });
  document.addEventListener("visibilitychange", syncClock);
  readCode();
  return refresh;
}
