"use strict";

function bindTwistTimeline(session, byId, changed) {
  const faceNames = { U: "上", R: "右", F: "前", D: "下", L: "左", B: "後" };
  const sourceNames = { "Starter mix": "熱身開局", "Free play": "自由練習", "Scramble": "打亂方塊",
    "Time trial": "計時挑戰", "Algorithm": "公式練習", "Auto-solve": "自動還原" };
  const sequence = byId("sequence"), slider = byId("review-position");
  const back = byId("back-step"), step = byId("step"), replay = byId("replay");
  const tokens = [], empty = document.createElement("span");
  empty.className = "sequence-empty";
  empty.textContent = "轉一面，或者撳「打亂」開始。";
  let shownMoves = null, selected = null;

  slider.addEventListener("input", () => { if (session.seek(slider.valueAsNumber)) changed(); });
  back.addEventListener("click", () => {
    const previous = session.active?.progress ? session.cursor : Math.max(0, session.cursor - 1);
    if (session.seek(previous)) changed();
  });
  step.addEventListener("click", () => { if (session.stepOnce()) changed(); });
  replay.addEventListener("click", () => {
    if (session.seek(0)) { session.togglePause(); changed(); }
  });
  byId("end-review").addEventListener("click", () => { if (session.endPlayback()) changed(); });

  function updateTokens(moves, planned) {
    if (moves !== shownMoves) {
      sequence.replaceChildren(empty);
      tokens.length = 0;
      selected = null;
      shownMoves = moves;
    }
    empty.hidden = moves.length > 0;
    while (tokens.length > moves.length) tokens.pop().remove();
    while (tokens.length < moves.length) {
      const move = moves[tokens.length], token = document.createElement("span");
      token.className = "move-token";
      token.textContent = TwistNotation.formatMove(move);
      const { face, turns } = TwistCube.describe(move);
      const direction = turns === 2 ? "半轉 180°" : turns < 0 ? "逆時針 90°" : "順時針 90°";
      token.title = "第 " + (tokens.length + 1) + " 步：" + TwistNotation.formatMove(move) +
        "（" + faceNames[face] + "面" + direction + "）";
      token.style.setProperty("--face", TwistCube.FACE[move[0]].color);
      sequence.append(token);
      tokens.push(token);
    }
    if (selected) {
      selected.classList.remove("current", "finished");
      selected.removeAttribute("aria-current");
    }
    if (planned) tokens.forEach((token, i) => token.classList.toggle("future", i > session.cursor));
    selected = planned ? tokens[Math.min(session.cursor, moves.length - 1)] : tokens.at(-1);
    if (!selected) return;
    const finished = planned && session.cursor === moves.length;
    selected.classList.add(finished ? "finished" : "current");
    if (!finished) selected.setAttribute("aria-current", planned ? "step" : "true");
    const left = selected.offsetLeft, right = left + selected.offsetWidth;
    if (left < sequence.scrollLeft) sequence.scrollLeft = left;
    else if (right > sequence.scrollLeft + sequence.clientWidth) sequence.scrollLeft = right - sequence.clientWidth;
  }

  return function refreshTimeline() {
    const review = session.playback, planned = !!review || session.mode === "scrambling";
    const moves = planned ? session.plan : session.history;
    const titles = { solving: "還原步驟", algorithm: "公式步驟", scrambling: "打亂次序" };
    byId("timeline-title").textContent = titles[review || session.mode] || "轉動記錄";
    byId("sequence-label").textContent = planned ? session.cursor + " / " + moves.length : sourceNames[session.source] || session.source;
    sequence.setAttribute("aria-label", planned ? "已完成 " + session.cursor + " / " + moves.length + " 步" : "轉動記錄");
    step.hidden = !session.playing || !(session.paused || session.singleStep);
    step.disabled = !session.paused;
    back.hidden = !review || (session.playing && !session.paused);
    back.disabled = session.cursor === 0 && !session.active?.progress;
    replay.hidden = !review || session.playing;
    byId("review-bar").hidden = !review;
    if (review) {
      slider.max = moves.length;
      slider.value = session.cursor;
      slider.setAttribute("aria-valuetext", "已完成 " + session.cursor + " / " + moves.length + " 步");
    }
    updateTokens(moves, planned);
  };
}
