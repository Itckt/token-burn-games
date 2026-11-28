"use strict";

function bindTwistCoach(session, byId, changed, focusPuzzle, trackPiece) {
  const faceNames = { U: "上", R: "右", F: "前", D: "下", L: "左", B: "後" };
  const face = byId("cross-face"), show = byId("cross-show"), play = byId("cross-play");
  const progress = byId("cross-progress"), note = byId("cross-note");
  const cards = [];
  let hint = null;

  for (const letter of TwistCube.FACES) {
    const option = document.createElement("option");
    option.value = letter;
    option.textContent = letter + " · " + faceNames[letter] + "面";
    face.append(option);
  }
  face.value = "U";
  for (let i = 0; i < 4; i++) {
    const item = document.createElement("li"), card = document.createElement("button");
    const name = document.createElement("b"), detail = document.createElement("span");
    card.append(name, detail);
    card.addEventListener("click", () => { trackPiece(name.textContent); focusPuzzle(); });
    item.append(card);
    byId("cross-edges").append(item);
    cards.push({ card, name, detail });
  }

  function refresh() {
    const report = TwistCross.inspect(session.pieces, face.value);
    if (hint && (!session.canStartSequence || hint.face !== face.value || hint.key !== report.key)) hint = null;
    report.edges.forEach((edge, i) => {
      const { card, name, detail } = cards[i];
      const other = Array.from(edge.name).find(f => f !== face.value);
      card.style.setProperty("--edge-color", TwistCube.FACE[other].color);
      card.classList.toggle("aligned", edge.aligned);
      name.textContent = edge.name;
      detail.textContent = edge.aligned ? "已對齊" : edge.slot === edge.name ? "反咗面" : "喺 " + edge.slot;
      card.title = "追蹤 " + edge.name + " · " + detail.textContent;
      card.setAttribute("aria-label", card.title);
    });
    byId("cross-edges").style.setProperty("--cross-color", TwistCube.FACE[face.value].color);
    progress.textContent = report.aligned + " / 4 對齊";
    show.hidden = !!hint;
    show.disabled = !session.canStartSequence || report.aligned === 4;
    play.hidden = !hint;
    play.disabled = !hint;
    let message = "每條邊嘅兩隻色都要對準各自中心。點一條邊，就可以跟住佢睇。";
    if (session.exerciseActive) message = "而家係教學／挑戰模式。返回自由練習，就可以用十字教練提示。";
    else if (session.trialActive) message = "結束計時賽後，就可以再睇提示。";
    else if (report.aligned === 4) message = "十字完成！四條邊嘅側面顏色都對準中心。";
    else if (hint) {
      const { face: letter, turns } = TwistCube.describe(hint.move);
      const direction = turns === 2 ? "半轉 180°" : turns < 0 ? "逆時針 90°" : "順時針 90°";
      play.textContent = "試 " + TwistNotation.formatMove(hint.move);
      message = "下一步 " + TwistNotation.formatMove(hint.move) + "：" + faceNames[letter] + "面" + direction +
        "。最短仲有 " + hint.distance + " 步完成十字。";
    }
    if (note.textContent !== message) note.textContent = message;
  }
  face.addEventListener("change", refresh);
  show.addEventListener("click", () => {
    if (!session.canStartSequence) return;
    const moves = TwistCross.route(session.pieces, face.value);
    if (!moves.length) return;
    hint = { face: face.value, key: TwistCross.inspect(session.pieces, face.value).key,
      move: moves[0], distance: moves.length };
    refresh();
    play.focus({ preventScroll: true });
  });
  play.addEventListener("click", () => {
    if (hint && session.canStartSequence && session.manual(hint.move)) {
      changed();
      focusPuzzle();
    }
  });
  return refresh;
}
